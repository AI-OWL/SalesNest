#!/usr/bin/env bash
# Delete the Artifact Registry Docker package so the next push is a clean deploy.
# Prefer package delete over per-digest delete: child manifests are referenced by
# parent indexes and fail with "manifest is referenced by parent manifests".
#
# Usage: wipe-artifact-image.sh IMAGE_REPO
#   IMAGE_REPO = LOCATION-docker.pkg.dev/PROJECT/REPOSITORY/PACKAGE
set -euo pipefail

IMAGE_REPO="${1:?usage: wipe-artifact-image.sh IMAGE_REPO}"
PROJECT="${GCP_PROJECT:-salesnest-f1d64}"

log() { printf '[wipe-images] %s\n' "$*"; }

# us-east4-docker.pkg.dev/salesnest-f1d64/salesnest-dev-backend/backend
host="${IMAGE_REPO%%/*}"
rest="${IMAGE_REPO#*/}"
proj="${rest%%/*}"
rest2="${rest#*/}"
repository="${rest2%%/*}"
package="${rest2#*/}"
location="${host%%-docker.pkg.dev*}"

if [[ -z "${location}" || -z "${repository}" || -z "${package}" || "${package}" == "${rest2}" ]]; then
  log "ERROR: could not parse IMAGE_REPO=${IMAGE_REPO}"
  exit 1
fi

# Prefer explicit project from the image path when present.
[[ -n "${proj}" ]] && PROJECT="${proj}"

if ! gcloud artifacts packages describe "${package}" \
  --project="${PROJECT}" \
  --location="${location}" \
  --repository="${repository}" >/dev/null 2>&1; then
  log "none at ${IMAGE_REPO}"
  exit 0
fi

log "delete package ${package} in ${location}/${repository}"
gcloud artifacts packages delete "${package}" \
  --project="${PROJECT}" \
  --location="${location}" \
  --repository="${repository}" \
  --quiet

log "wiped ${IMAGE_REPO}"
