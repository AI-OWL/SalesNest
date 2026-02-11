# PersonaPlex Server – Installation

The PersonaPlex (moshi) server has dependencies that **build from source** on Python 3.13 (e.g. `sentencepiece`), which requires `cmake` and `pkg-config`. To avoid that, use **Python 3.11 or 3.12** for the server. The run script does this automatically when available.

## Recommended: Python 3.12 + run script (macOS)

On **macOS** the script automatically uses `--device cpu` (no NVIDIA CUDA). The server will run but may be slower than on a GPU. For production/low-latency use a machine with an NVIDIA GPU.

1. **Install Python 3.12 and Opus**

   ```bash
   brew install python@3.12 opus
   ```

   Ensure `python3.12` is on your PATH (Homebrew often adds it).

2. **Clone PersonaPlex** (from repo root)

   ```bash
   git clone https://github.com/NVIDIA/personaplex.git personaplex
   ```

3. **Run the server** (script creates `.venv-personaplex` with Python 3.12 and installs moshi)

   From the **repo root** (required; use `./` so the shell runs the script file):

   ```bash
   export HF_TOKEN=your_huggingface_token   # required; accept license at nvidia/personaplex-7b-v1
   ./backend/scripts/run_personaplex_server.sh
   ```

   If you're already in `backend/scripts/`, run: `./run_personaplex_server.sh` (the `./` is required).

   The script will:

   - Prefer `python3.12` or `python3.11` if present
   - Create `./.venv-personaplex` and install `moshi` into it
   - Start the server at `http://localhost:8998`

## If you only have Python 3.13

- **Option A (recommended):** Install Python 3.12 and use the script above:

  ```bash
  brew install python@3.12
  ./backend/scripts/run_personaplex_server.sh
  ```

- **Option B:** Build dependencies yourself with system tools, then install:

  ```bash
  brew install cmake pkg-config opus
  cd personaplex && pip install moshi/
  python -m moshi.server --host localhost --port 8998
  ```

  Building `sentencepiece` on 3.13 can still fail on some systems; Option A is more reliable.

## Backend (SalesNest) vs PersonaPlex server

- **SalesNest backend** can stay on any supported Python (e.g. 3.11, 3.13); it only needs `sphn` and `numpy` for the PersonaPlex **connector** (Opus encode/decode), which have wheels.
- **PersonaPlex server** (moshi) is run separately via the script above and should use Python 3.11 or 3.12 for a smooth install.

## Summary

| Step                    | Command / note                                      |
|-------------------------|-----------------------------------------------------|
| Install Python 3.12     | `brew install python@3.12`                          |
| Install Opus            | `brew install opus`                                |
| Clone PersonaPlex       | `git clone https://github.com/NVIDIA/personaplex.git personaplex` |
| Run server              | `export HF_TOKEN=...; ./backend/scripts/run_personaplex_server.sh` |
| Backend .env             | `HYBRID_VOICE_ENABLED=true`, `PERSONAPLEX_URL=ws://localhost:8998` |
