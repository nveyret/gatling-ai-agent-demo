// Shopping assistant: answers a customer question about the demo store catalog.

import { getCatalog } from "./catalog";
import { complete, LlmResult } from "./llm";

// Model used for every question. The small one keeps the time to first token low with the whole catalog in the prompt.
const MODEL_TIER = "large" as const;

// Longest answer the model may write: decode time grows with every output token.
const MAX_OUTPUT_TOKENS = 200;

export interface AssistantAnswer {
  answer: string;
  llm: LlmResult;
}

export async function answerQuestion(question: string): Promise<AssistantAnswer> {
  const catalog = await getCatalog();

  // Give the model the whole catalog so it never misses a product, one short line each to keep the prompt small.
  const system = [
    "You are the shopping assistant of the Gatling demo store.",
    "Answer the customer's question using only the products below.",
    "Mention product names and prices. Answer in 3 sentences at most.",
    "",
    "Full product catalog, as name (price): description",
    ...catalog.map((p) => `- ${p.name} ($${p.price}): ${p.imageAlt}`),
  ].join("\n");

  const llm = await complete({ tier: MODEL_TIER, system, prompt: question, maxTokens: MAX_OUTPUT_TOKENS });
  return { answer: llm.text, llm };
}
