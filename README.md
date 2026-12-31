# Gatling AI agent demo: a coding agent with a performance gate

A shopping assistant for the [Gatling demo store](https://ecomm.gatling.io), used to show a coding agent that
writes a Gatling test, runs it on Gatling Enterprise against a preview deployment, fixes the app until the
LLM performance gate passes, and opens a pull request.

- Human-in-the-loop: Claude Code on a laptop, `claude --settings .claude/settings.hitl.json` (pushes and Gatling actions need approval).
- Fully agentic: label an issue `agent`, `.github/workflows/agent.yml` runs Claude Code in CI.
- SLOs, rules and the agent loop: `CLAUDE.md`.
- Functional tests on each pull request: `.github/workflows/tests.yml` (`npm test`).
- Performance gate on each pull request: not there at the start. The agent adds it, see "Performance gate in CI" in `CLAUDE.md`.
- App: `public/` (page), `api/`, `lib/` (Vercel functions). `npm run dev` runs it locally. LLM: deterministic mock by default.

## Set up your own copy

1. Import the repository in Vercel, and turn off Vercel Authentication on previews so that Gatling can reach them.
2. Create a Gatling Enterprise API token with the Configure role. Export it as `GATLING_ENTERPRISE_API_TOKEN`, and add it to
   the repository secrets under the same name.
3. Write and deploy the Gatling test (see `CLAUDE.md`), then save its ID in the repository variable `GATLING_SIMULATION_ID`.
4. Ask the agent to add the performance gate to the pull requests, then make "Functional tests" and "Performance gate" required on `main`.

The response times of the default LLM are simulated. Only run load tests against systems you have permission to test.
