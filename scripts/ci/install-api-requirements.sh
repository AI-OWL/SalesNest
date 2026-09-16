#!/usr/bin/env bash
# Install apps/api deps for CI/local verify without CUDA torch (~3GB+ on default pip index).
# Mirrors apps/api/Dockerfile install order.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
API_DIR="${API_DIR:-$ROOT/apps/api}"

grep -vE '^(torch|torchaudio)([=<>!~]|$)' "$API_DIR/requirements.txt" > /tmp/requirements-notorch.txt

pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
  "torch>=2.1.0,<3" "torchaudio>=2.1.0,<3"

pip install --no-cache-dir -r /tmp/requirements-notorch.txt
