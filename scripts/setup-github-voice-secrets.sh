#!/usr/bin/env bash
# Push LiveKit / voice secrets to GitHub Actions (run once after cloning).
# Requires: gh auth login with admin access to the repo.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

REPO="${GITHUB_REPO:-}"
if [[ -z "$REPO" ]]; then
  REPO=$(git remote get-url origin | sed -E 's#.*github.com[:/](.+)(\.git)?$#\1#')
fi

API_ENV="$ROOT/apps/api/.env"
if [[ ! -f "$API_ENV" ]]; then
  echo "Missing $API_ENV — copy from apps/api/.env.example first."
  exit 1
fi

get_env() {
  local key="$1"
  grep -E "^${key}=" "$API_ENV" | tail -1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

LIVEKIT_URL=$(get_env LIVEKIT_URL)
LIVEKIT_API_KEY=$(get_env LIVEKIT_API_KEY)
LIVEKIT_API_SECRET=$(get_env LIVEKIT_API_SECRET)
LIVEKIT_AGENT_NAME=$(get_env LIVEKIT_AGENT_NAME)
VOICE_AGENT_INTERNAL_SECRET=$(get_env VOICE_AGENT_INTERNAL_SECRET)
DEEPGRAM_API_KEY=$(get_env DEEPGRAM_API_KEY)

for v in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET VOICE_AGENT_INTERNAL_SECRET DEEPGRAM_API_KEY; do
  if [[ -z "${!v:-}" ]]; then
    echo "Missing $v in $API_ENV"
    exit 1
  fi
done

LIVEKIT_AGENT_NAME="${LIVEKIT_AGENT_NAME:-salesnest-voice}"
ECR_VOICE="${ECR_VOICE_AGENT_REPO_NAME:-salesnest-dev-voice-agent}"

echo "Setting GitHub secrets/variables on $REPO …"

gh secret set LIVEKIT_API_KEY --body "$LIVEKIT_API_KEY" --repo "$REPO"
gh secret set LIVEKIT_API_SECRET --body "$LIVEKIT_API_SECRET" --repo "$REPO"
gh secret set VOICE_AGENT_INTERNAL_SECRET --body "$VOICE_AGENT_INTERNAL_SECRET" --repo "$REPO"
gh secret set DEEPGRAM_API_KEY --body "$DEEPGRAM_API_KEY" --repo "$REPO"

gh variable set LIVEKIT_URL --body "$LIVEKIT_URL" --repo "$REPO"
gh variable set LIVEKIT_AGENT_NAME --body "$LIVEKIT_AGENT_NAME" --repo "$REPO"
gh variable set ECR_VOICE_AGENT_REPO_NAME --body "$ECR_VOICE" --repo "$REPO"

echo "Done. Verify: gh secret list --repo $REPO && gh variable list --repo $REPO"
