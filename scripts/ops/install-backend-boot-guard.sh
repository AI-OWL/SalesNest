#!/usr/bin/env bash
# Install on the backend EC2 host (SSH). Prevents Docker from auto-starting heavy
# containers on reboot — avoids OOM on t3.micro before SSM deploy runs.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Re-run with sudo: sudo bash $0"
  exit 1
fi

echo "Installing salesnest-boot-guard.service…"

cat >/etc/systemd/system/salesnest-boot-guard.service <<'UNIT'
[Unit]
Description=SalesNest stop Docker workloads on boot until SSM deploy
After=docker.service
Wants=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash -c 'sleep 2; for id in $(docker ps -aq 2>/dev/null); do docker update --restart=no "$id" 2>/dev/null || true; docker stop -t 8 "$id" 2>/dev/null || true; done; docker system prune -f 2>/dev/null || true; { echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="; free -m; df -h /; } >> /var/log/salesnest-boot-guard.log 2>&1'

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable salesnest-boot-guard.service

echo "Running boot guard now (stops auto-restart containers)…"
systemctl start salesnest-boot-guard.service

echo "Done. Containers will not auto-start on next reboot until GitHub SSM deploy runs."
docker ps -a || true
