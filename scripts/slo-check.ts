// Measures the assistant on this machine, without load: one question per product, one general question, and the longest
// question the API accepts. A quick check before a push, not a replacement for the Gatling run. Usage: npm run slo:check
import { answerQuestion } from "../lib/assistant";
import { getCatalog } from "../lib/catalog";

const NETWORK_MARGIN_MS = 300;
const MAX_QUESTION_LENGTH = 500;

async function main() {
  const questions = (await getCatalog()).map((p) => `How much is the ${p.name}, and what goes well with it?`);
  questions.push("What can I buy for less than 20 dollars?", questions.join(" ").slice(0, MAX_QUESTION_LENGTH));
  const results = await Promise.all(questions.map(async (q) => (await answerQuestion(q)).llm));
  const worst = (read: (r: (typeof results)[number]) => number) => Math.max(...results.map(read));
  const checks = [
    { name: "Response time, with 300 ms for the network (ms)", value: worst((r) => r.totalMs) + NETWORK_MARGIN_MS, limit: 3000 },
    { name: "Time to first token (ms)", value: worst((r) => r.ttftMs), limit: 800 },
    { name: "Input tokens", value: worst((r) => r.usage.input_tokens), limit: 1500 },
  ];
  console.log(`Model: ${results[0].model}. Worst of ${results.length} questions:`);
  for (const c of checks) console.log(`${c.value <= c.limit ? "OK  " : "FAIL"} ${c.name}: ${c.value} (limit ${c.limit})`);
  if (checks.some((c) => c.value > c.limit)) process.exitCode = 1;
}

main();
