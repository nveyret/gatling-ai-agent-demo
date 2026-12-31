# Gatling AI agent demo: a coding agent with a performance gate

A shopping assistant for the [Gatling demo store](https://ecomm.gatling.io), used to show a coding agent that
writes a Gatling test, runs it on Gatling Enterprise against a preview deployment, fixes the app until the
LLM performance gate passes, and opens a pull request.

- Human-in-the-loop: Claude Code on a laptop, `claude --settings .claude/settings.hitl.json` (pushes and Gatling actions need approval).
- Fully agentic: label an issue `agent`, `.github/workflows/agent.yml` runs Claude Code in CI.
- SLOs, rules and the agent loop: `CLAUDE.md`.
- Autonomous pull requests: `.github/workflows/pull-request.yml` runs the functional tests and the performance gate. If the gate
  fails, an agent fixes the app and pushes. When both checks pass, a second agent reviews, approves and merges.
- App: `public/` (page), `api/`, `lib/` (Vercel functions). `npm run dev` runs it locally. LLM: deterministic mock by default.

## Set up your own copy

1. Import the repository in Vercel, and turn off Vercel Authentication on previews so that Gatling can reach them.
2. Create a Gatling Enterprise API token with the Configure role. Export it as `GATLING_ENTERPRISE_API_TOKEN`, and add it to
   the repository secrets under the same name.
3. Write and deploy the Gatling test (see `CLAUDE.md`), then save its ID in the repository variable `GATLING_SIMULATION_ID`.
4. Install the Claude GitHub App and save the secret `CLAUDE_CODE_OAUTH_TOKEN` (`/install-github-app` in Claude Code does both).
5. In Settings, Actions, General, allow GitHub Actions to create and approve pull requests.
6. On `main`, require a pull request (no approval) and the checks "Functional tests" and "Performance gate".
7. Set the repository variable `AGENT_LOOP` to `on`. Delete it to stop the gate and the agents.

The response times of the default LLM are simulated. Only run load tests against systems you have permission to test.
