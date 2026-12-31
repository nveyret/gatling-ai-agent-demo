// Functional tests: one question at a time. They check what the assistant answers, not how it holds under traffic.
import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "../api/assistant";
import fallback from "../data/catalog-fallback.json";
import { buildSystemPrompt } from "../lib/assistant";
import { getCatalog } from "../lib/catalog";

async function call(method: string, body?: unknown): Promise<{ status: number; body: any }> {
  const result = { status: 200, body: undefined as any };
  const res: any = {
    setHeader: () => res,
    status: (code: number) => ((result.status = code), res),
    json: (value: unknown) => ((result.body = value), res),
  };
  await handler({ method, body } as any, res);
  return result;
}

test("answers a question with products of the catalog", async () => {
  const { status, body } = await call("POST", { question: "Which bags do you sell and how much are they?" });
  assert.equal(status, 200);
  const names = (await getCatalog()).map((p) => p.name);
  assert.ok(names.some((name) => body.answer.includes(name)), `no product in: ${body.answer}`);
});

test("reports the model and the tokens used", async () => {
  const { body } = await call("POST", { question: "What can I buy for less than 20 dollars?" });
  assert.ok(body.model);
  assert.ok(body.usage.input_tokens > 0);
  assert.ok(body.usage.output_tokens > 0);
});

test("rejects an empty question", async () => {
  assert.equal((await call("POST", { question: " " })).status, 400);
});

test("rejects other methods", async () => {
  assert.equal((await call("GET")).status, 405);
});

test("gives the model every product with its price", async () => {
  for (const products of [await getCatalog(), fallback]) {
    const prompt = buildSystemPrompt(products);
    for (const p of products) assert.ok(prompt.includes(`- ${p.name} ($${p.price}, `), `missing: ${p.name}`);
  }
});
