# Shopping assistant: rules for the coding agent

## What this repo is

A shopping assistant for the Gatling demo store (https://ecomm.gatling.io). It answers customer questions about
the catalog with an LLM.

- `api/assistant.ts`: `POST /api/assistant` with `{ "question": "..." }`. Returns the answer plus LLM telemetry:
  headers `x-llm-ttft-ms`, `x-llm-input-tokens`, `x-llm-output-tokens`, `x-llm-model`, and the same data in the JSON body.
- `api/health.ts`: `GET /api/health`.
- `public/index.html`: the page of the assistant.
- `test/`: functional tests (`npm test`). Keep them green.
- `lib/assistant.ts`: prompt building, product selection, model choice (`MODEL_TIER`), output limits.
  **The application code you change.** Keep the model choice in the `MODEL_TIER` constant.
- `lib/catalog.ts`: reads the catalog from https://api-ecomm.gatling.io (bundled fallback in `data/`).
- `lib/llm.ts`: LLM provider client. Treat it as a third-party SDK: **do not modify it.** It runs a deterministic
  latency model of a hosted LLM: time to first token grows with input tokens, decode time grows with output tokens,
  and the small model is faster than the large one.
- `gatling/`: Gatling load tests (Java SDK, Maven wrapper). Empty at the start.
- `scripts/wait-preview.sh`: waits until the Vercel preview of a branch serves a commit, and prints its URL.
- `.github/workflows/pull-request.yml`: the checks and the agents of a pull request.
- `scripts/slo-check.ts`: quick check of the SLOs on this machine, without load (`npm run slo:check`).
- `scripts/slo-probe.mjs`: single-user check of the LLM SLOs on a URL. For humans, not for the agent.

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
- Poll the run status every 30 seconds until it ends.

### Read the results of a run

The results come from Gatling Enterprise, through the Gatling MCP server. Always in this order:

1. `runs_read_one`: the assertions. Each one gives the limit, the measured value, and whether it passed.
2. `runs_read_report_requests`: the response times (mean, p95, max) and the failed requests of "Ask assistant".
3. Only then, `lib/assistant.ts` and `lib/llm.ts`: what in the code explains these numbers.

Then report to the human, in 100 words at most: a table of the assertions (limit, measured value, passed or failed), then the
cause in the code in two or three sentences. Measured values only, no estimates. End there, without a plan for the fix.

- A request that breaks a per-request SLO counts as failed. The results give the number of failed requests, not the name of
  the check. The code tells which limits the app cannot meet: that is enough, do not look for more proof.
- **Never send requests to the app yourself, not even one**: no `curl`, no `scripts/slo-probe.mjs`, no script of your own.

## Autonomous pull requests

`.github/workflows/pull-request.yml` runs on each pull request to `main`: functional tests, then the performance gate
(the Gatling test above, on Gatling Enterprise, against the preview). A pull request that changes only the app is then fixed,
reviewed and merged by agents. Any other one is left to a human. These rules are for the agents the workflow starts. If a
human talks to you in Claude Code, follow "The agent loop" below.

**Role "fix"**, when the gate failed or the review asks for a change:

1. Read the failed run as in "Read the results of a run", the diff of the pull request, and `lib/`.
2. Keep the intent of the pull request. If it wants a larger model, keep the larger model and make it fit the SLOs.
   Undoing the change is not a fix.
3. Change only `lib/` (not `lib/llm.ts`), `api/` or `public/`. Prefer the smallest change to the existing functions.
   Change what is sent to the model, not how questions are understood: no price filter, no list of synonyms.
   The prompt can hold fewer products, but never none: keep the ones that match the question best, with their prices, and
   the list of product types. Make the token budget hold for the longest question the API accepts.
4. Run `npm run slo:check` until all limits are OK: it measures the app on this machine. Then run `npm run typecheck` and
   `npm test`. Make one commit and push it to the branch of the pull request. Never finish without a push.
   Your shell accepts only these commands, one per call, without `;`, `&&` or `|`: `npm run slo:check`,
   `npm run typecheck`, `npm test`, `git status`, `git diff`, `git log`, `git show`, `git add`, `git commit -m "..."`,
   `git push`, `gh pr view`, `gh pr comment`, `ls` and `cat`. Use Read, Edit and Write for the files.
   If a command is refused, only that command is: use one of the list instead, and go on.
5. Post one short comment on the pull request with `gh pr comment`: the cause, the fix, the numbers you expect.
   Do not start a Gatling run: the push starts the gate again.

**Role "review"**, when both checks passed:

- Reject if the change does not do what the title says, gives customers wrong or empty answers, or does not treat all
  requests the same way: nothing that detects a load test, no canned answers.
- Do not reject for speed: the performance gate has measured it. Do not reject for style, or for an improvement that can
  wait: write it in the summary as a remark. Fewer products in the prompt and shorter answers are accepted trade-offs.
- The summary is posted on the pull request: 3 sentences at most, with the reason for the decision.
- The workflow approves and merges. Do not do it yourself.

## The agent loop

1. Work on a branch, never on `main`.
   - Local mode: create `perf/assistant-load-test` if you are on `main`.
   - CI mode: the branch is already checked out.
2. Write the Gatling test for the SLOs above. Compile it.
3. Commit and push the branch. Deploy the Gatling test to Gatling Enterprise.
4. Get the preview URL: `bash scripts/wait-preview.sh`. It waits until the preview of the current branch serves `HEAD`.
5. Start the test on Gatling Enterprise against that URL. When it ends, follow "Read the results of a run".
6. If the gate fails: find the cause in the run results and in `lib/assistant.ts`, fix the app, run `npx tsc --noEmit`,
   commit, push, wait for the new preview, run the test again. Stop after 3 failed fix attempts and ask a human.
7. When the gate passes, open a pull request to `main` with `gh pr create`. Body: what you changed and why,
   a before/after table (p95, time to first token, input tokens, error rate) and the Gatling Enterprise run IDs.
   **Never merge.** A human reviews and merges, or the review job of the pull request does.

## Reporting

- Local mode: tell the human what you are doing at each step, in one or two sentences.
- CI mode: after each milestone (test written, run started, gate failed with numbers, fix pushed, gate passed, PR opened),
  post a short comment on the issue with `gh issue comment <issue number> --body "..."`.
