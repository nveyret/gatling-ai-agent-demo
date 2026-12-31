#!/usr/bin/env bash
# Waits until the Vercel preview of a branch serves a commit, then prints its URL.
# Usage: bash scripts/wait-preview.sh [commit-sha] [branch]   (defaults to HEAD and the current branch)
#
# Vercel gives each branch a fixed address: <project>-git-<branch>-<team>.vercel.app.
# /api/health returns the commit that is live there, so no GitHub or Vercel token is needed.
set -euo pipefail
PROJECT="gatling-ai-agent-demo"
TEAM="gatling"
SHA="$(git rev-parse "${1:-HEAD}" 2>/dev/null || echo "${1:-}")"
BRANCH="${2:-$(git branch --show-current)}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-600}"

if [ -z "$BRANCH" ]; then echo "No current branch: pass its name as the second argument" >&2; exit 1; fi
SLUG=$(printf '%s' "$BRANCH" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//')
NAME="$PROJECT-git-$SLUG-$TEAM"
if [ "${#NAME}" -gt 63 ]; then echo "Branch name too long: Vercel shortens the address. Use a shorter name than $BRANCH" >&2; exit 1; fi
URL="https://$NAME.vercel.app"

echo "Waiting for $URL to serve ${SHA:0:7}..." >&2
LAST="no answer"
END=$((SECONDS + TIMEOUT_SECONDS))
while [ "$SECONDS" -lt "$END" ]; do
  RESPONSE=$(curl -s -m 10 -w '\n%{http_code}' "$URL/api/health" || true)
  CODE="${RESPONSE##*$'\n'}"
  COMMIT=$(printf '%s' "$RESPONSE" | sed -nE 's/.*"commit": *"([^"]+)".*/\1/p')
  if [ "$CODE" = "200" ] && [ "$COMMIT" = "$SHA" ]; then echo "$URL"; exit 0; fi
  LAST="HTTP $CODE, commit ${COMMIT:-unknown}"
  sleep 5
done
echo "$URL does not serve $SHA after $TIMEOUT_SECONDS seconds (last answer: $LAST)." >&2
echo "HTTP 302 or 401: Vercel Authentication is on for previews. HTTP 404: the branch is not deployed, check the Vercel build." >&2
exit 1
