#!/usr/bin/env bash
# Install LiveKit voice worker deps (needs ~1.5GB free disk).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

MIN_FREE_MB=1800
free_mb="$(df -m . | awk 'NR==2 {print $4}')"
if [[ "${free_mb}" -lt "${MIN_FREE_MB}" ]]; then
  echo "⚠️  Only ${free_mb}MB free — need ~${MIN_FREE_MB}MB for livekit-agents."
  echo "   Free space first, e.g.:"
  echo "     pip cache purge"
  echo "     rm -rf ~/Library/Caches/pip ~/.cache/pip"
  echo "     rm -rf ~/.cache/huggingface/hub/models--nvidia--personaplex-7b-v1  # 16GB if unused"
  echo ""
fi

PY="${PYTHON:-python3.13}"
if ! command -v "${PY}" >/dev/null 2>&1; then
  PY=python3
fi

echo "→ Using ${PY} ($("${PY}" --version))"
"${PY}" -m venv venv
# shellcheck disable=SC1091
source venv/bin/activate

pip install --upgrade pip
pip cache purge 2>/dev/null || true

echo "→ Installing livekit-agents + plugins (no pip cache)…"
pip install --no-cache-dir -r requirements.txt

echo "→ Verifying import…"
python -c "from livekit.agents import AgentServer; from livekit.agents.inference import TurnDetector; print('livekit.agents OK, TurnDetector OK')"

echo "→ Downloading turn-detector model files (v1-mini for local dev)…"
python -m livekit.agents download-files 2>/dev/null || echo "  (download-files skipped — uses LiveKit Cloud inference when configured)"

echo ""
echo "✓ Done. Run the worker:"
echo "  source venv/bin/activate"
echo "  python -m salesnest_agent.main dev"
