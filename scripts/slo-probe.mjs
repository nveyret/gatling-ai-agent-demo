// Quick, single-user probe of the LLM SLOs on one environment, run in CI next to the load test.
// It explains a gate failure in plain numbers (TTFT, input tokens, model) so that a human
// or a coding agent reading the CI logs knows where to look.
//
// Usage: BASE_URL=https://... [BYPASS_TOKEN=...] node scripts/slo-probe.mjs [out.md]

import { writeFileSync } from "node:fs";

const BASE_URL = process.env.BASE_URL;
if (!BASE_URL) {
  console.error("BASE_URL is required");
  process.exit(2);
}
const headers = { "content-type": "application/json" };
if (process.env.BYPASS_TOKEN) headers["x-vercel-protection-bypass"] = process.env.BYPASS_TOKEN;

const SLO = { ttftMs: 800, inputTokens: 1500 };
const questions = [
  "Do you have a black bottle under 30 dollars?",
  "Which bags do you sell and how much are they?",
  "What is the most expensive item you sell?",
];

const rows = [];
for (const question of questions) {
  const start = Date.now();
  try {
    const res = await fetch(`${BASE_URL}/api/assistant`, {
      method: "POST",
      headers,
      body: JSON.stringify({ question }),
    });
    const ms = Date.now() - start;
    const ttft = Number(res.headers.get("x-llm-ttft-ms"));
    const input = Number(res.headers.get("x-llm-input-tokens"));
    const output = Number(res.headers.get("x-llm-output-tokens"));
    rows.push({
      question,
      status: res.status,
      ms,
      ttft,
      input,
      output,
      model: res.headers.get("x-llm-model") ?? "?",
    });
  } catch (err) {
    rows.push({ question, status: "error", ms: Date.now() - start, ttft: NaN, input: NaN, output: NaN, model: String(err) });
  }
}

const mark = (ok) => (ok ? "✅" : "❌");
const lines = [
  `### LLM SLO probe on ${BASE_URL}`,
  "",
  "| Question | Status | Model | Time to first token | Input tokens | Output tokens | End-to-end |",
  "|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.question} | ${r.status} | ${r.model} | ${mark(r.ttft <= SLO.ttftMs)} ${r.ttft} ms | ${mark(r.input <= SLO.inputTokens)} ${r.input} | ${r.output} | ${r.ms} ms |`,
  ),
  "",
  `SLOs: time to first token <= ${SLO.ttftMs} ms, input tokens <= ${SLO.inputTokens}, p95 end-to-end < 3,000 ms under load (checked by the Gatling run).`,
];
const md = lines.join("\n");
console.log(md);
if (process.argv[2]) writeFileSync(process.argv[2], md + "\n");
