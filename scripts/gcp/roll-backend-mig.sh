#!/usr/bin/env bash
# Roll salesnest-dev-backend one instance at a time so the LB always keeps
# at least one healthy backend (avoids full-site 503 during cold starts).
#
# Regional MIG + SSD_TOTAL_GB=300 cannot absorb max-surge=3 with 80GB disks.
# In-place replace with max-unavailable>=zones takes every VM down at once.
# This script recreates instances sequentially and waits for LB health.
set -euo pipefail

PROJECT="${GCP_PROJECT:-salesnest-f1d64}"
REGION="${GCP_REGION:-us-east4}"
MIG="${MIG_NAME:-salesnest-dev-backend}"
BACKEND_SERVICE="${BACKEND_SERVICE_NAME:-salesnest-dev-backend}"
TIMEOUT_SEC="${ROLL_TIMEOUT_SEC:-1500}"
SLEEP_SEC="${ROLL_POLL_SEC:-15}"

log() { printf '[roll-backend] %s\n' "$*"; }

healthy_count() {
  gcloud compute backend-services get-health "${BACKEND_SERVICE}" \
    --project="${PROJECT}" \
    --global \
    --format='value(status.healthStatus.healthState)' 2>/dev/null \
    | grep -c '^HEALTHY$' || true
}

instance_action() {
  local name="$1"
  gcloud compute instance-groups managed list-instances "${MIG}" \
    --project="${PROJECT}" \
    --region="${REGION}" \
    --format='csv[no-heading](instance.basename(),currentAction)' 2>/dev/null \
    | awk -F, -v n="${name}" '$1==n {print $2; exit}'
}

instance_lb_state() {
  local name="$1"
  gcloud compute backend-services get-health "${BACKEND_SERVICE}" \
    --project="${PROJECT}" \
    --global \
    --format='json' 2>/dev/null \
    | python3 -c "
import json, sys
name = sys.argv[1]
data = json.load(sys.stdin)
for group in data:
    for hs in group.get('status', {}).get('healthStatus', []) or []:
        inst = hs.get('instance', '')
        if inst.rstrip('/').endswith('/' + name):
            print(hs.get('healthState', 'UNKNOWN'))
            raise SystemExit
print('MISSING')
" "${name}"
}

wait_instance_healthy() {
  local name="$1"
  local deadline=$((SECONDS + TIMEOUT_SEC))
  log "waiting for ${name} to become HEALTHY (timeout ${TIMEOUT_SEC}s)"
  while (( SECONDS < deadline )); do
    local action state others
    action="$(instance_action "${name}")"
    state="$(instance_lb_state "${name}")"
    others="$(healthy_count)"
    log "  ${name}: action=${action:-?} lb=${state} healthy_total=${others}"
    if [[ "${action}" == "NONE" && "${state}" == "HEALTHY" ]]; then
      return 0
    fi
    if [[ "${others}" -lt 1 ]]; then
      log "ERROR: zero healthy backends while rolling ${name}"
      return 1
    fi
    sleep "${SLEEP_SEC}"
  done
  log "ERROR: timed out waiting for ${name}"
  return 1
}

# Full instance URLs → zone + name (portable; no mapfile / bash-4-only features)
URLS="$(
  gcloud compute instance-groups managed list-instances "${MIG}" \
    --project="${PROJECT}" \
    --region="${REGION}" \
    --format='value(instance)' \
    | sort
)"

if [[ -z "${URLS}" ]]; then
  log "ERROR: no instances in ${MIG}"
  exit 1
fi

COUNT="$(printf '%s\n' "${URLS}" | grep -c . || true)"
START_HEALTHY="$(healthy_count)"
log "rolling ${COUNT} instance(s); healthy_before=${START_HEALTHY}"
if [[ "${START_HEALTHY}" -lt 1 ]]; then
  log "ERROR: need at least one healthy backend before rolling"
  exit 1
fi

while IFS= read -r url; do
  [[ -z "${url}" ]] && continue
  name="$(basename "${url}")"
  zone="$(echo "${url}" | sed -n 's#.*/zones/\([^/]*\)/instances/.*#\1#p')"
  if [[ -z "${name}" || -z "${zone}" ]]; then
    log "ERROR: could not parse instance URL: ${url}"
    exit 1
  fi

  before="$(healthy_count)"
  if [[ "${before}" -lt 1 ]]; then
    log "ERROR: refusing to recreate ${name}; healthy_total=${before}"
    exit 1
  fi

  log "recreate ${zone}/${name} (healthy_total=${before})"
  gcloud compute instance-groups managed recreate-instances "${MIG}" \
    --project="${PROJECT}" \
    --region="${REGION}" \
    --instances="${zone}/${name}"

  wait_instance_healthy "${name}"
done <<EOF
${URLS}
EOF

gcloud compute instance-groups managed wait-until "${MIG}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --stable \
  --timeout="${TIMEOUT_SEC}"

log "done; healthy_after=$(healthy_count)"
