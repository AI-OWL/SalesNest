#!/usr/bin/env bash
# Recreate salesnest-dev-backend one VM at a time so the LB keeps ≥1 healthy
# backend. If all are already UNHEALTHY, bootstrap the first VM, then continue.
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
    --project="${PROJECT}" --global --format=json 2>/dev/null \
    | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    print(0); raise SystemExit
print(sum(
    1 for g in (data if isinstance(data, list) else [])
    for hs in (g.get("status") or {}).get("healthStatus") or []
    if hs.get("healthState") == "HEALTHY"
))
'
}

instance_action() {
  local name="$1"
  gcloud compute instance-groups managed list-instances "${MIG}" \
    --project="${PROJECT}" --region="${REGION}" \
    --format='csv[no-heading](name,currentAction)' 2>/dev/null \
    | awk -F, -v n="${name}" '$1==n {print $2; exit}'
}

instance_lb_state() {
  local name="$1"
  gcloud compute backend-services get-health "${BACKEND_SERVICE}" \
    --project="${PROJECT}" --global --format=json 2>/dev/null \
    | python3 -c "
import json, sys
name = sys.argv[1]
for group in json.load(sys.stdin):
    for hs in group.get('status', {}).get('healthStatus', []) or []:
        if hs.get('instance', '').rstrip('/').endswith('/' + name):
            print(hs.get('healthState', 'UNKNOWN')); raise SystemExit
print('MISSING')
" "${name}"
}

wait_instance_healthy() {
  local name="$1" allow_zero="${2:-0}"
  local deadline=$((SECONDS + TIMEOUT_SEC))
  log "waiting for ${name} HEALTHY (timeout ${TIMEOUT_SEC}s)"
  while (( SECONDS < deadline )); do
    local action state others
    action="$(instance_action "${name}")"
    state="$(instance_lb_state "${name}")"
    others="$(healthy_count)"
    log "  ${name}: action=${action:-?} lb=${state} healthy_total=${others}"
    if [[ "${action}" == "NONE" && "${state}" == "HEALTHY" ]]; then
      return 0
    fi
    if [[ "${allow_zero}" != "1" && "${others}" -lt 1 ]]; then
      log "ERROR: zero healthy backends while rolling ${name}"
      return 1
    fi
    sleep "${SLEEP_SEC}"
  done
  log "ERROR: timed out waiting for ${name}"
  return 1
}

# gcloud value(instance)/csv(instance) returns only the zone name, not the URL.
# Parse JSON: name + zone from the instance self-link.
INSTANCES="$(
  gcloud compute instance-groups managed list-instances "${MIG}" \
    --project="${PROJECT}" --region="${REGION}" --format=json \
    | python3 -c '
import json, sys
rows = json.load(sys.stdin) or []
out = []
for row in rows:
    name = row.get("name") or ""
    url = row.get("instance") or ""
    zone = ""
    if "/zones/" in url and "/instances/" in url:
        zone = url.split("/zones/", 1)[1].split("/", 1)[0]
    if name and zone:
        out.append(f"{zone} {name}")
out.sort()
print("\n".join(out))
'
)"

[[ -n "${INSTANCES}" ]] || { log "ERROR: no instances in ${MIG}"; exit 1; }

COUNT="$(printf '%s\n' "${INSTANCES}" | grep -c . || true)"
START_HEALTHY="$(healthy_count)"
log "rolling ${COUNT} instance(s); healthy_before=${START_HEALTHY}"

BOOTSTRAP=0
[[ "${START_HEALTHY}" -lt 1 ]] && BOOTSTRAP=1 && log "zero healthy — bootstrap first VM"

FIRST=1
while IFS= read -r line; do
  [[ -z "${line}" ]] && continue
  zone="${line%% *}"
  name="${line#* }"
  [[ -n "${name}" && -n "${zone}" && "${name}" != "${line}" ]] \
    || { log "ERROR: bad instance line: ${line}"; exit 1; }

  before="$(healthy_count)"
  if [[ "${BOOTSTRAP}" -eq 1 && "${FIRST}" -eq 1 ]]; then
    log "recreate ${zone}/${name} (bootstrap, healthy_total=${before})"
    gcloud compute instance-groups managed recreate-instances "${MIG}" \
      --project="${PROJECT}" --region="${REGION}" --instances="${zone}/${name}"
    wait_instance_healthy "${name}" 1
    after="$(healthy_count)"
    [[ "${after}" -ge 1 ]] || { log "ERROR: bootstrap did not restore health"; exit 1; }
    log "bootstrap OK; healthy_total=${after}"
    BOOTSTRAP=0
    FIRST=0
    continue
  fi

  [[ "${before}" -ge 1 ]] || { log "ERROR: refusing ${name}; healthy_total=${before}"; exit 1; }
  log "recreate ${zone}/${name} (healthy_total=${before})"
  gcloud compute instance-groups managed recreate-instances "${MIG}" \
    --project="${PROJECT}" --region="${REGION}" --instances="${zone}/${name}"
  wait_instance_healthy "${name}" 0
  FIRST=0
done <<EOF
${INSTANCES}
EOF

gcloud compute instance-groups managed wait-until "${MIG}" \
  --project="${PROJECT}" --region="${REGION}" --stable --timeout="${TIMEOUT_SEC}"
log "done; healthy_after=$(healthy_count)"
