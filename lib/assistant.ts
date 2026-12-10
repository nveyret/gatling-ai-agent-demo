// Shopping assistant: answers a customer question about the demo store catalog.

import { getCatalog } from "./catalog";
import { complete, LlmResult } from "./llm";

// Model used for every question.
const MODEL_TIER = "large" as const;

export interface AssistantAnswer {
  answer: string;
  llm: LlmResult;
}

export async function answerQuestion(question: string): Promise<AssistantAnswer> {
  const catalog = await getCatalog();

  // Give the model the whole catalog so it never misses a product.
  const system = [
    "You are the shopping assistant of the Gatling demo store.",
    "Answer the customer's question using only the products below.",
    "Mention product names and prices.",
    "",
    "Full product catalog (JSON):",
    JSON.stringify(catalog, null, 2),
  ].join("\n");

  const llm = await complete({ tier: MODEL_TIER, system, prompt: question });
  return { answer: llm.text, llm };
}
