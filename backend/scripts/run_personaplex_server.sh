#!/usr/bin/env bash
# Run PersonaPlex (moshi.server) from the cloned NVIDIA/personaplex repo.
# Prefers Python 3.12 or 3.11 (sentencepiece has wheels; avoids build failures on macOS).
#
# Usage: from repo root:  ./backend/scripts/run_personaplex_server.sh
#        from backend/:   ./scripts/run_personaplex_server.sh
#
# Prerequisites:
#   - PersonaPlex cloned at <repo>/personaplex
#   - macOS: brew install opus
#   - Python 3.11 or 3.12 (recommended): brew install python@3.12
#   - HF_TOKEN set if using HuggingFace model weights (accept license at nvidia/personaplex-7b-v1)

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$BACKEND_DIR/.." && pwd)"
PERSONAPLEX_DIR="$REPO_ROOT/personaplex"
MOSHI_DIR="$PERSONAPLEX_DIR/moshi"
VENV_DIR="$REPO_ROOT/.venv-personaplex"

if [[ ! -d "$MOSHI_DIR" ]]; then
  echo "PersonaPlex moshi not found at $MOSHI_DIR."
  echo "  Clone: git clone https://github.com/NVIDIA/personaplex.git personaplex"
  exit 1
fi

# Prefer Python 3.12 or 3.11 (sentencepiece installs without build on these)
PYTHON=""
for cand in python3.12 python3.11; do
  if command -v "$cand" &>/dev/null; then
    if "$cand" -c "import sys; exit(0 if sys.version_info >= (3, 10) else 1)" 2>/dev/null; then
      PYTHON="$cand"
      break
    fi
  fi
done
if [[ -z "$PYTHON" ]]; then
  PYTHON="python3"
  CUR_VER=$("$PYTHON" -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')" 2>/dev/null || true)
  if [[ "$CUR_VER" == "3.13" ]]; then
    echo "Warning: Python 3.13 can require building sentencepiece from source (needs cmake, pkg-config)."
    echo "  For an easy install, use Python 3.12: brew install python@3.12"
    echo "  Then re-run this script (it will prefer python3.12)."
    echo ""
  fi
fi

# Create venv with preferred Python if missing or wrong version
if [[ ! -d "$VENV_DIR" ]]; then
  echo "Creating PersonaPlex venv at $VENV_DIR with $PYTHON..."
  "$PYTHON" -m venv "$VENV_DIR"
fi
# Ensure venv has same interpreter (recreate if we now have 3.12/3.11)
VENV_PY="$VENV_DIR/bin/python"
if [[ -x "$VENV_PY" ]]; then
  VENV_VER=$("$VENV_PY" -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')" 2>/dev/null || true)
  PREF_VER=$("$PYTHON" -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')" 2>/dev/null || true)
  if [[ -n "$PREF_VER" && "$VENV_VER" != "$PREF_VER" && "$PYTHON" != "python3" ]]; then
    echo "Recreating venv with $PYTHON ($PREF_VER)..."
    rm -rf "$VENV_DIR"
    "$PYTHON" -m venv "$VENV_DIR"
  fi
fi

# Install moshi into venv
echo "Installing moshi into $VENV_DIR..."
"$VENV_DIR/bin/pip" install -q --upgrade pip
"$VENV_DIR/bin/pip" install -q "$MOSHI_DIR"

# Optional: HTTPS (e.g. for wss://)
SSL_DIR="${PERSONAPLEX_SSL_DIR:-}"
if [[ -n "$SSL_DIR" ]]; then
  SSL_ARGS="--ssl $SSL_DIR"
else
  SSL_ARGS=""
fi

# Use CPU on macOS (no CUDA); allow override via PERSONAPLEX_DEVICE
if [[ -n "$PERSONAPLEX_DEVICE" ]]; then
  DEVICE_ARGS="--device $PERSONAPLEX_DEVICE"
elif [[ "$(uname -s)" == "Darwin" ]]; then
  DEVICE_ARGS="--device cpu"
  echo "macOS detected: using CPU (no CUDA). Set PERSONAPLEX_DEVICE=cuda to override if using external GPU."
else
  DEVICE_ARGS=""
fi

echo "Starting PersonaPlex server at http://localhost:8998"
cd "$MOSHI_DIR"
exec "$VENV_DIR/bin/python" -m moshi.server --host localhost --port 8998 $DEVICE_ARGS $SSL_ARGS
