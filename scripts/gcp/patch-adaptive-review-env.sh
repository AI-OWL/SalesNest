#!/usr/bin/env bash
# Hot-patch Adaptive Review env onto running salesnest-dev-backend VMs (IAP SSH).
# Survives docker restart; wiped on MIG recreate unless terraform app_env_vars is updated.
set -euo pipefail

PROJECT="${GCP_PROJECT:-salesnest-f1d64}"
TOKEN_FILE="${1:-}"

if [[ -z "${TOKEN_FILE}" || ! -f "${TOKEN_FILE}" ]]; then
  echo "Usage: $0 /path/to/job_token.txt" >&2
  exit 1
fi
TOKEN="$(tr -d '\n' <"${TOKEN_FILE}")"

patch_one() {
  local name="$1" zone="$2"
  echo "[patch] ${name} (${zone})"
  gcloud compute ssh "${name}" --zone="${zone}" --project="${PROJECT}" --tunnel-through-iap --command="$(cat <<EOF
set -euo pipefail
ENV=/opt/salesnest/app.env
sudo test -f "\$ENV"
# Strip any prior Adaptive Review keys
sudo python3 - <<'PY'
from pathlib import Path
p = Path("/opt/salesnest/app.env")
keys = {
  "ADAPTIVE_REVIEW_ENABLED","AUTO_APPROVE_LLM_QUESTIONS","LLM_GRADING_ENABLED",
  "ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED","ADAPTIVE_REVIEW_SCHEDULER_ENABLED",
  "OPENAI_MODEL","TARGET_RECALL","MAX_SESSION_ITEMS","WARMUP_INACTIVE_DAYS",
  "LLM_DAILY_BUDGET_USD_PER_USER","LLM_TIMEOUT_S","ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN",
  "ADAPTIVE_REVIEW_ALGO_VERSION",
}
lines = [ln for ln in p.read_text().splitlines() if ln.split("=",1)[0] not in keys]
p.write_text("\\n".join(lines) + ("\\n" if lines else ""))
PY
sudo tee -a "\$ENV" >/dev/null <<'EOT'
ADAPTIVE_REVIEW_ENABLED=true
AUTO_APPROVE_LLM_QUESTIONS=false
LLM_GRADING_ENABLED=true
ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED=true
ADAPTIVE_REVIEW_SCHEDULER_ENABLED=true
OPENAI_MODEL=gpt-4o-mini
TARGET_RECALL=0.80
MAX_SESSION_ITEMS=15
WARMUP_INACTIVE_DAYS=7
LLM_DAILY_BUDGET_USD_PER_USER=0.50
LLM_TIMEOUT_S=20
ADAPTIVE_REVIEW_ALGO_VERSION=1
EOT
# Token on its own line (avoid heredoc expansion issues)
printf 'ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN=%s\n' '${TOKEN}' | sudo tee -a "\$ENV" >/dev/null
# Restart API container with same image/args but refreshed env-file
CID=\$(sudo docker ps -q --filter name=salesnest-dev-backend | head -1)
if [[ -z "\$CID" ]]; then echo "ERROR: no backend container" >&2; exit 1; fi
IMAGE=\$(sudo docker inspect -f '{{.Config.Image}}' "\$CID")
NAME=\$(sudo docker inspect -f '{{.Name}}' "\$CID" | sed 's#^/##')
PORT_ARGS=\$(sudo docker inspect -f '{{range \$p, \$conf := .HostConfig.PortBindings}}{{range \$conf}}-p {{.HostPort}}:{{(index (split \$p "/") 0)}} {{end}}{{end}}' "\$CID" 2>/dev/null || true)
# Prefer simple recreate: stop/rm and run with --env-file (match common startup)
sudo docker stop "\$CID"
sudo docker rm "\$CID"
# Discover published port from previous inspect fallback 8000
HOST_PORT=8000
sudo docker run -d --name "\$NAME" --restart=unless-stopped \
  --env-file "\$ENV" \
  -p \${HOST_PORT}:8000 \
  "\$IMAGE"
sleep 3
sudo docker ps --filter name=salesnest-dev-backend --format '{{.Names}} {{.Status}}'
grep -E '^ADAPTIVE_REVIEW_ENABLED=' "\$ENV" | sudo cat
EOF
)"
}

# Current MIG members
gcloud compute instance-groups managed list-instances salesnest-dev-backend \
  --project="${PROJECT}" --region=us-east4 \
  --format='csv[no-heading](instance.basename(),instance.zone.basename())' \
| while IFS=, read -r name zone; do
  [[ -n "${name}" ]] || continue
  patch_one "${name}" "${zone}"
done

echo "[patch] done"
