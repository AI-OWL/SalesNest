#!/usr/bin/env bash
# Delete every digest/tag for one Artifact Registry image path so the next
# push is a clean deploy (no accumulated SHA tags or stale layers).
#
# Usage: wipe-artifact-image.sh IMAGE_REPO
#   IMAGE_REPO = us-east4-docker.pkg.dev/PROJECT/REPO/IMAGE
set -euo pipefail

IMAGE_REPO="${1:?usage: wipe-artifact-image.sh IMAGE_REPO}"
PROJECT="${GCP_PROJECT:-salesnest-f1d64}"

log() { printf '[wipe-images] %s\n' "$*"; }

DIGESTS="$(
  gcloud artifacts docker images list "${IMAGE_REPO}" \
    --project="${PROJECT}" \
    --format='get(version)' 2>/dev/null \
    | sort -u \
    || true
)"

if [[ -z "${DIGESTS}" ]]; then
  log "none at ${IMAGE_REPO}"
  exit 0
fi

n=0
while IFS= read -r digest; do
  [[ -z "${digest}" ]] && continue
  log "delete ${IMAGE_REPO}@${digest}"
  gcloud artifacts docker images delete "${IMAGE_REPO}@${digest}" \
    --project="${PROJECT}" \
    --quiet \
    --delete-tags
  n=$((n + 1))
done <<< "${DIGESTS}"

log "removed ${n} digest(s) from ${IMAGE_REPO}"
