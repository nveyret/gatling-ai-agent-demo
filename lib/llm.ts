// LLM client used by the shopping assistant.
//
// Two providers:
//   - "mock" (default): a deterministic latency model of a hosted LLM.
//     Same prompt in, same timings out, so load test results are reproducible.
//   - "anthropic": the real Messages API (streaming), enabled with LLM_PROVIDER=anthropic
//     and ANTHROPIC_API_KEY. Use it for rehearsals, not for the live demo.

export type ModelTier = "large" | "small";

export interface LlmRequest {
  tier: ModelTier;
  system: string;
  prompt: string;
  maxTokens?: number;
}

export interface LlmResult {
  provider: "mock" | "anthropic";
  model: string;
  text: string;
  usage: { input_tokens: number; output_tokens: number };
  ttftMs: number;
  totalMs: number;
}

const PROVIDER = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();

export function provider(): "mock" | "anthropic" {
  return PROVIDER === "anthropic" ? "anthropic" : "mock";
}

export async function complete(req: LlmRequest): Promise<LlmResult> {
  return provider() === "anthropic" ? completeAnthropic(req) : completeMock(req);
}

// ---------------------------------------------------------------------------
// Mock provider: latency model of a hosted LLM
// ---------------------------------------------------------------------------

interface Profile {
  model: string;
  baseTtftMs: number; // fixed queueing + first token cost
  ttftMsPerInputToken: number; // prefill cost, grows with the context size
  outputTokensPerSec: number; // decode speed
}

const PROFILES: Record<ModelTier, Profile> = {
  large: { model: "mock-large", baseTtftMs: 600, ttftMsPerInputToken: 0.5, outputTokensPerSec: 60 },
  small: { model: "mock-small", baseTtftMs: 180, ttftMsPerInputToken: 0.1, outputTokensPerSec: 140 },
};

// Length the model "wants" to write when nothing caps it.
const NATURAL_OUTPUT_TOKENS = 260;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// Deterministic jitter in [0.92, 1.08] derived from the prompt.
function jitter(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 0.92 + ((h >>> 0) % 1000) / 1000 * 0.16;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function completeMock(req: LlmRequest): Promise<LlmResult> {
  const p = PROFILES[req.tier];
  const inputTokens = estimateTokens(req.system) + estimateTokens(req.prompt);
  const outputTokens = Math.min(req.maxTokens ?? NATURAL_OUTPUT_TOKENS, NATURAL_OUTPUT_TOKENS);
  const j = jitter(req.system + req.prompt);

  const ttftMs = Math.round((p.baseTtftMs + inputTokens * p.ttftMsPerInputToken) * j);
  const decodeMs = Math.round((outputTokens / p.outputTokensPerSec) * 1000 * j);

  await sleep(ttftMs + decodeMs);

  return {
    provider: "mock",
    model: p.model,
    text: mockAnswer(req.system, req.prompt),
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    ttftMs,
    totalMs: ttftMs + decodeMs,
  };
}

function mockAnswer(system: string, prompt: string): string {
  const names = Array.from(system.matchAll(/"name":\s*"([^"]+)"|^- ([^(\n]+)/gm))
    .map((m) => (m[1] ?? m[2]).trim())
    .slice(0, 3);
  if (names.length === 0) return `I could not find a matching product for "${prompt}".`;
  return `Based on our catalog, you could look at: ${names.join(", ")}.`;
}

// ---------------------------------------------------------------------------
// Anthropic provider (streaming, to measure the real time to first token)
// ---------------------------------------------------------------------------

const ANTHROPIC_MODELS: Record<ModelTier, string> = {
  large: process.env.ANTHROPIC_MODEL_LARGE ?? "claude-sonnet-5-5",
  small: process.env.ANTHROPIC_MODEL_SMALL ?? "claude-haiku-5-5",
};

async function completeAnthropic(req: LlmRequest): Promise<LlmResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");

  const model = ANTHROPIC_MODELS[req.tier];
  const start = Date.now();
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: req.maxTokens ?? 1024, // the API requires a cap; 1024 stands for "uncapped"
      stream: true,
      system: req.system,
      messages: [{ role: "user", content: req.prompt }],
    }),
  });
  if (!res.ok || !res.body) {
    throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`);
  }

  let ttftMs = -1;
  let text = "";
  let inputTokens = 0;
  let outputTokens = 0;
  const decoder = new TextDecoder();
  let buffer = "";

  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const event = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const dataLine = event.split("\n").find((l) => l.startsWith("data: "));
      if (!dataLine) continue;
      const data = JSON.parse(dataLine.slice(6));
      if (data.type === "message_start") inputTokens = data.message?.usage?.input_tokens ?? 0;
      if (data.type === "content_block_delta" && data.delta?.type === "text_delta") {
        if (ttftMs < 0) ttftMs = Date.now() - start;
        text += data.delta.text;
      }
      if (data.type === "message_delta") outputTokens = data.usage?.output_tokens ?? outputTokens;
    }
  }

  return {
    provider: "anthropic",
    model,
    text,
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    ttftMs: Math.max(ttftMs, 0),
    totalMs: Date.now() - start,
  };
}
