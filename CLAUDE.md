# Shopping assistant: rules for the coding agent

## What this repo is

A shopping assistant for the Gatling demo store (https://ecomm.gatling.io). It answers customer questions about
the catalog with an LLM.

- `api/assistant.ts`: `POST /api/assistant` with `{ "question": "..." }`. Returns the answer plus LLM telemetry:
  headers `x-llm-ttft-ms`, `x-llm-input-tokens`, `x-llm-output-tokens`, `x-llm-model`, and the same data in the JSON body.
- `api/health.ts`: `GET /api/health`.
- `public/index.html`: the page of the assistant.
- `test/`: functional tests (`npm test`). Keep them green.
- `lib/assistant.ts`: prompt building, product selection, model choice, output limits. **The application code you change.**
- `lib/catalog.ts`: reads the catalog from https://api-ecomm.gatling.io (bundled fallback in `data/`).
- `lib/llm.ts`: LLM provider client. Treat it as a third-party SDK: **do not modify it.** It runs a deterministic
  latency model of a hosted LLM: time to first token grows with input tokens, decode time grows with output tokens,
  and the small model is faster than the large one.
- `gatling/`: Gatling load tests (Java SDK, Maven wrapper). Empty at the start.
- `scripts/wait-preview.sh`: waits until the Vercel preview of a branch serves a commit, and prints its URL.
- `.github/workflows/tests.yml`: the "Functional tests" check of a pull request.
- `scripts/slo-probe.mjs`: single-user check of the LLM SLOs on a URL (`BASE_URL=... node scripts/slo-probe.mjs`).

Every pushed branch gets a Vercel preview deployment. `main` is production.

## Performance SLOs for `POST /api/assistant` (the contract)

| SLO | Target |
|---|---|
| p95 end-to-end response time | < 3,000 ms |
| Time to first token (`x-llm-ttft-ms`) | <= 800 ms on every request |
| Prompt context (`usage.input_tokens`) | <= 1,500 tokens on every request |
| Error rate | < 1% |

Load profile: ramp from 1 to 5 new users per second over 20 seconds, then 5 users per second for 40 seconds.
Each user asks one question. Use varied, realistic shopper questions about the catalog.

**Never relax an SLO, a check, an assertion or the load profile to make a run pass. Fix the application.**

## Gatling test conventions

- Java SDK, test class `assistant.AssistantSimulation` in `gatling/src/test/java/assistant/`.
- Target: `System.getProperty("baseUrl", "https://gatling-ai-agent-demo.vercel.app")`.
- Per-request SLOs become checks (status 200, `x-llm-ttft-ms` header, `usage.input_tokens`).
  Global SLOs become assertions (p95 on the "Ask assistant" request, failed requests percentage).
- Test data (questions) in `gatling/src/test/resources/`.
- It must compile: `cd gatling && ./mvnw -q test-compile`.
- Never run the load test from this machine. Gatling Enterprise runs it.

## Gatling Enterprise

- Deploy: `cd gatling && ./mvnw -q gatling:enterpriseDeploy`. It packages the Gatling test and creates or updates the
  test `Shopping assistant load test` on the managed location `Europe - Paris` (see `gatling/.gatling/package.conf`,
  do not change it). The API token comes from the `GATLING_ENTERPRISE_API_TOKEN` environment variable.
- **Deploy again after every change to the Gatling test.** App changes only need a push and a new preview.
- Run: with the Gatling MCP server, find the test `Shopping assistant load test` and start it with the system property
  `baseUrl` set to the preview URL of the commit you just pushed.
- Poll the run status every 30 seconds until it ends. Then read the assertions, the request stats and the run logs
  (check errors).

## Performance gate in CI

Only when a human asks for it. Do not write a new Gatling test and do not run the agent loop for this task.

- One new workflow, `.github/workflows/gate.yml`, on pull requests to `main`, with one job named `Performance gate`.
- Wait for the Vercel preview with `scripts/wait-preview.sh <commit> <branch>`. Give it the head commit of the pull
  request (`github.event.pull_request.head.sha`), not the merge commit, and its branch (`github.head_ref`), both through
  environment variables. It needs no token.
- Run the test with `gatling/enterprise-action@v1`: token in the secret `GATLING_ENTERPRISE_API_TOKEN`, test ID in the
  variable `GATLING_SIMULATION_ID`, and `extra_system_properties` set to a JSON object with the preview URL as `baseUrl`.
- The job fails when the run fails. Give it the smallest permissions that work, and a 20-minute timeout.
- Branch `ci/performance-gate`, then open a pull request. A human makes the check required and merges.

When the gate blocks an existing pull request: work on its branch, read the failed run with the Gatling MCP server,
fix the app, push, and let the checks run. Do not open another pull request.

## The agent loop

1. Work on a branch, never on `main`.
   - Local mode: create `perf/assistant-load-test` if you are on `main`.
   - CI mode: the branch is already checked out.
2. Write the Gatling test for the SLOs above. Compile it.
3. Commit and push the branch. Deploy the Gatling test to Gatling Enterprise.
4. Get the preview URL: `bash scripts/wait-preview.sh`. It waits until the preview of the current branch serves `HEAD`.
5. Start the test on Gatling Enterprise against that URL and read the results.
6. If the gate fails: find the cause in the run results and in `lib/assistant.ts`, fix the app, run `npx tsc --noEmit`,
   commit, push, wait for the new preview, run the test again. Stop after 3 failed fix attempts and ask a human.
7. When the gate passes, open a pull request to `main` with `gh pr create`. Body: what you changed and why,
   a before/after table (p95, time to first token, input tokens, error rate) and the Gatling Enterprise run IDs.
   **Never merge.** A human reviews and merges.

## Reporting

- Local mode: tell the human what you are doing at each step, in one or two sentences.
- CI mode: after each milestone (test written, run started, gate failed with numbers, fix pushed, gate passed, PR opened),
  post a short comment on the issue with `gh issue comment <issue number> --body "..."`.
