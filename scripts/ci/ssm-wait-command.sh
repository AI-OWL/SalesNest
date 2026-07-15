#!/usr/bin/env bash
# Poll SSM Run Command until terminal state or timeout.
set -euo pipefail

COMMAND_ID="${1:?command id required}"
INSTANCE_ID="${2:?instance id required}"
REGION="${3:-us-east-2}"
MAX_WAIT_SECONDS="${4:-2100}"
POLL_INTERVAL="${5:-10}"
LABEL="${6:-SSM deploy}"

deadline=$((SECONDS + MAX_WAIT_SECONDS))
last_log=0

print_invocation() {
  local inv="$1"
  echo "$inv" | jq '{Status: .Status, ResponseCode: .ResponseCode}'
  echo "$inv" | jq -r '.StandardOutputContent // ""' | tail -c 12000
  echo "$inv" | jq -r '.StandardErrorContent // ""' | tail -c 4000
}

while [ "$SECONDS" -lt "$deadline" ]; do
  inv=$(aws ssm get-command-invocation \
    --region "$REGION" \
    --command-id "$COMMAND_ID" \
    --instance-id "$INSTANCE_ID" \
    --output json 2>/dev/null || echo '{}')

  status=$(echo "$inv" | jq -r '.Status // empty')
  rc=$(echo "$inv" | jq -r '.ResponseCode // -1')

  case "$status" in
    Success)
      print_invocation "$inv"
      if [ "$rc" != "0" ]; then
        echo "::error::${LABEL} finished Success but ResponseCode=$rc"
        exit 1
      fi
      exit 0
      ;;
    Failed|Cancelled|Canceled|TimedOut|Undeliverable|Terminated|DeliveryTimedOut)
      print_invocation "$inv"
      echo "::error::${LABEL} failed (Status=$status ResponseCode=$rc)"
      exit 1
      ;;
    Pending|InProgress|Delayed|"")
      now=$SECONDS
      if [ $((now - last_log)) -ge 60 ]; then
        echo "[${LABEL}] still ${status:-starting} (${now}s elapsed, max ${MAX_WAIT_SECONDS}s)…"
        last_log=$now
      fi
      sleep "$POLL_INTERVAL"
      ;;
    *)
      echo "[${LABEL}] unexpected status=$status"
      sleep "$POLL_INTERVAL"
      ;;
  esac
done

inv=$(aws ssm get-command-invocation \
  --region "$REGION" \
  --command-id "$COMMAND_ID" \
  --instance-id "$INSTANCE_ID" \
  --output json 2>/dev/null || echo '{}')
print_invocation "$inv"
status=$(echo "$inv" | jq -r '.Status // empty')
echo "::error::${LABEL} timed out after ${MAX_WAIT_SECONDS}s (last Status=${status:-unknown})"
exit 1
