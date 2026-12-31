// Functional test of the prompt: reads what the app really sends to the LLM, whatever the way it is built.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import products from "../data/catalog-fallback.json";

let sent = "";
let answerQuestion: (question: string) => Promise<unknown>;

before(async () => {
  process.env.LLM_PROVIDER = "anthropic";
  process.env.ANTHROPIC_API_KEY = "test";
  // No network: the LLM call is recorded, and the catalog comes from the bundled snapshot.
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://api.anthropic.com/")) throw new Error("offline");
    sent = JSON.parse(String(init?.body)).system;
    return new Response("data: {}\n\n");
  };
  ({ answerQuestion } = await import("../lib/assistant"));
});

test("gives the LLM the product the customer asks about, with its price", async () => {
  for (const { name, price } of products) {
    await answerQuestion(`How much is the ${name}?`);
    const at = sent.indexOf(name);
    assert.ok(at >= 0, `missing: ${name}`);
    assert.match(sent.slice(at + name.length, at + name.length + 80), new RegExp(`\\b${price}\\b`), `no price: ${name}`);
  }
});
