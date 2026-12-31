// Shopping assistant: answers a customer question about the demo store catalog.

import { getCatalog, Product } from "./catalog";
import { complete, LlmResult } from "./llm";

// The large model spends about 600 ms before it reads any input: it cannot give a first token in
// 800 ms with the catalog in the prompt.
const MODEL_TIER = "small" as const;

// Hard stop on the answer length. The prompt asks for less, so answers should not be cut.
const MAX_OUTPUT_TOKENS = 200;

export interface AssistantAnswer {
  answer: string;
  llm: LlmResult;
}

export async function answerQuestion(question: string): Promise<AssistantAnswer> {
  const system = buildSystemPrompt(await getCatalog());
  const llm = await complete({ tier: MODEL_TIER, system, prompt: question, maxTokens: MAX_OUTPUT_TOKENS });
  return { answer: llm.text, llm };
}

// Every product stays in the prompt, one short line each, so the model never misses one.
// Descriptions only differ by color inside a product type: they are listed once per type.
export function buildSystemPrompt(products: Product[]): string {
  return [
    "You are the shopping assistant of the Gatling demo store.",
    "Answer the customer's question using only the products below.",
    "Mention product names and prices. Answer in 80 words or less.",
    "",
    "Product types:",
    ...describeTypes(products),
    "",
    "Products:",
    ...products.map((p) => `- ${p.name} ($${p.price}, ${p.quantity} in stock)`),
  ].join("\n");
}

// "Stuff Satchel: front of satchel with [color] canvas body, ..."
// Takes the most common description of each type, because a few products of the store have a wrong one.
function describeTypes(products: Product[]): string[] {
  const types = new Map<string, { label: string; counts: Map<string, number> }>();
  for (const { name, color, imageAlt } of products) {
    const label = name.startsWith(`${color} `) ? name.slice(color.length + 1) : name;
    const description = imageAlt.toLowerCase().replaceAll(color.toLowerCase(), "[color]");
    const type = types.get(label.toLowerCase()) ?? { label, counts: new Map<string, number>() };
    type.counts.set(description, (type.counts.get(description) ?? 0) + 1);
    types.set(label.toLowerCase(), type);
  }
  return Array.from(types.values(), ({ label, counts }) => {
    const [description] = [...counts].sort((a, b) => b[1] - a[1])[0];
    return `${label}: ${description}`;
  });
}
