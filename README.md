# Gatling AI agent demo: a coding agent with a performance gate

A shopping assistant for the [Gatling demo store](https://ecomm.gatling.io), used to show a coding agent that
writes a Gatling test, runs it on Gatling Enterprise against a preview deployment, fixes the app until the
LLM performance gate passes, and opens a pull request.

- Human-in-the-loop: Claude Code on a laptop, `claude --settings .claude/settings.hitl.json` (pushes and Gatling actions need approval).
- Fully agentic: label an issue `agent`, `.github/workflows/agent.yml` runs Claude Code in CI.
- SLOs, rules and the agent loop: `CLAUDE.md`.
- App: `api/`, `lib/` (Vercel functions). `npm run dev` runs it locally. LLM: deterministic mock by default.
