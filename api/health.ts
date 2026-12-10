import type { VercelRequest, VercelResponse } from "@vercel/node";
import { provider } from "../lib/llm";

// GET /api/health  ->  which commit is live, so the agent can wait for a redeploy before re-testing.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({
    status: "ok",
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.PLATFORM_TREE_ID ?? "local",
    llmProvider: provider(),
  });
}
