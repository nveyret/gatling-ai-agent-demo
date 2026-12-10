#!/usr/bin/env bash
# Waits for the Vercel preview deployment of a commit and prints its URL.
# Usage: bash scripts/wait-preview.sh [commit-sha]   (defaults to HEAD; needs the gh CLI, logged in)
set -euo pipefail
SHA="${1:-$(git rev-parse HEAD)}"
REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
echo "Waiting for the Vercel preview of $SHA..." >&2
for _ in $(seq 1 60); do
  DEP=$(gh api "repos/$REPO/deployments?sha=$SHA" --jq '[.[] | select(.environment | startswith("Preview"))][0].id // empty')
  if [ -n "$DEP" ]; then
    LINE=$(gh api "repos/$REPO/deployments/$DEP/statuses" --jq '.[0] | "\(.state) \(.environment_url // .target_url // "")"')
    STATE="${LINE%% *}"; URL="${LINE#* }"
    if [ "$STATE" = "success" ] && [ -n "$URL" ]; then
      for _ in $(seq 1 12); do
        if [ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/health")" = "200" ]; then echo "$URL"; exit 0; fi
        sleep 5
      done
      echo "Preview $URL is deployed but /api/health does not answer 200 (Vercel Authentication on previews?)" >&2; exit 1
    fi
    if [ "$STATE" = "failure" ] || [ "$STATE" = "error" ]; then echo "Vercel deployment failed for $SHA" >&2; exit 1; fi
  fi
  sleep 10
done
echo "No preview for $SHA after 10 minutes" >&2; exit 1
