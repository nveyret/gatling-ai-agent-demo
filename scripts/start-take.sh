#!/usr/bin/env bash
# Puts the demo back to its starting point before a new take: slow app, no Gatling test, autonomous mode off.
# Run it in a terminal, in the repository:
#   git fetch origin && bash <(git show origin/demo/one-video:scripts/start-take.sh)
# It never pushes to main: it opens a pull request and merges it once the functional tests pass.
set -euo pipefail
REPO="nveyret/gatling-ai-agent-demo"
START="origin/demo/one-video"
PRODUCTION="https://gatling-ai-agent-demo.vercel.app"
RESET_BRANCH="reset/take"
TAKE_BRANCHES="perf/assistant-load-test better-answers nveyret-patch-1 fix/agent-commands"

step() { echo; echo "== $1"; }

step "Checking the setup"
if [ -n "$(git status --porcelain)" ]; then
  git status --short; echo "Uncommitted changes: commit or discard them first." >&2; exit 1
fi
SECRETS=$(gh secret list --repo "$REPO" | cut -f1)
for name in GATLING_ENTERPRISE_API_TOKEN CLAUDE_CODE_OAUTH_TOKEN; do
  grep -qx "$name" <<< "$SECRETS" || { echo "Missing repository secret: $name" >&2; exit 1; }
done
VARIABLES=$(gh variable list --repo "$REPO" | cut -f1)
grep -qx GATLING_SIMULATION_ID <<< "$VARIABLES" || { echo "Missing repository variable: GATLING_SIMULATION_ID" >&2; exit 1; }
echo "OK"

step "Turning the autonomous mode off"
if grep -qx AGENT_LOOP <<< "$VARIABLES"; then gh variable delete AGENT_LOOP --repo "$REPO"; fi

step "Deleting the branches of the previous take"
git switch -q main
git fetch -q --prune origin
for branch in $TAKE_BRANCHES $RESET_BRANCH; do
  if git show-ref -q --verify "refs/remotes/origin/$branch"; then git push -q origin --delete "$branch"; echo "origin/$branch"; fi
  if git show-ref -q --verify "refs/heads/$branch"; then git branch -q -D "$branch"; echo "$branch"; fi
done

step "Resetting main"
if git diff --quiet origin/main "$START"; then
  echo "main is already at the starting point."
else
  COMMIT=$(git commit-tree "$START^{tree}" -p origin/main -m "Reset the demo for a new take")
  git push -q origin "$COMMIT:refs/heads/$RESET_BRANCH"
  URL=$(gh pr create --repo "$REPO" --base main --head "$RESET_BRANCH" --title "Reset the demo for a new take" --body "Slow app, no Gatling test, autonomous pull requests.")
  echo "$URL"
  for _ in $(seq 60); do
    RESULT=$(gh pr checks "$URL" --json name,bucket --jq '.[] | select(.name == "Functional tests") | .bucket' 2>/dev/null || true)
    if [ "$RESULT" = pass ]; then break; fi
    if [ "$RESULT" = fail ]; then echo "The functional tests failed on $URL" >&2; exit 1; fi
    sleep 5
  done
  # GitHub can need a few seconds to see that the checks passed.
  for try in 1 2 3 4 5 6; do
    if gh pr merge "$URL" --squash --delete-branch; then break; fi
    if [ "$try" = 6 ]; then echo "GitHub refuses the merge of $URL. Does the rule on main ask for 0 approvals?" >&2; exit 1; fi
    sleep 10
  done
fi
git fetch -q --prune origin
git merge -q --ff-only origin/main

step "Waiting for production to serve the slow app"
SHA=$(git rev-parse origin/main)
for i in $(seq 60); do
  if curl -s -m 10 "$PRODUCTION/api/health" | grep -q "$SHA"; then break; fi
  if [ "$i" = 60 ]; then echo "$PRODUCTION does not serve $SHA after 5 minutes. Check the Vercel deployment." >&2; exit 1; fi
  sleep 5
done
echo "OK"

step "Ready for a new take"
OTHERS=$(git branch -r --format='%(refname:short)' | grep -vE '^origin(/HEAD|/main|/demo/one-video)?$' || true)
if [ -n "$OTHERS" ]; then echo "Other branches still on GitHub:"; echo "$OTHERS"; fi
echo "The autonomous mode is off: no Gatling run starts from GitHub. Before the autonomous part, turn it on:"
echo "  gh variable set AGENT_LOOP --body on --repo $REPO"
