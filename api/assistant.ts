import type { VercelRequest, VercelResponse } from "@vercel/node";
import { answerQuestion } from "../lib/assistant";

// POST /api/assistant  { "question": "Do you have a black bottle under $30?" }
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST with a JSON body: { \"question\": \"...\" }" });
  }

  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question || question.length > 500) {
    return res.status(400).json({ error: "question must be a non-empty string (max 500 chars)" });
  }

  try {
    const { answer, llm } = await answerQuestion(question);
    res.setHeader("x-llm-model", llm.model);
    res.setHeader("x-llm-ttft-ms", String(llm.ttftMs));
    res.setHeader("x-llm-input-tokens", String(llm.usage.input_tokens));
    res.setHeader("x-llm-output-tokens", String(llm.usage.output_tokens));
    return res.status(200).json({
      answer,
      model: llm.model,
      provider: llm.provider,
      usage: llm.usage,
      timings: { ttft_ms: llm.ttftMs, llm_total_ms: llm.totalMs },
    });
  } catch (err) {
    return res.status(502).json({ error: "LLM call failed", detail: String(err) });
  }
}
