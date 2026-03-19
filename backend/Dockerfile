# ------------------------------------------------------------------------------
# SalesNest Backend (FastAPI) — production multi-stage build
# Mirrors local dev: voice agent + Silero VAD (PyTorch CPU) + all requirements
# ------------------------------------------------------------------------------

FROM python:3.11-slim AS builder

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
COPY scripts/docker_preload_vad.py ./scripts/
RUN pip install --no-cache-dir -r requirements.txt

# Voice / VAD — same stack as local (CPU wheels; sufficient for Silero VAD)
RUN pip install --no-cache-dir \
    torch torchaudio \
    --index-url https://download.pytorch.org/whl/cpu

# Bake Silero VAD into the image (avoids runtime hub download on locked-down hosts)
ENV TORCH_HOME=/opt/torch-cache
RUN mkdir -p "$TORCH_HOME" && python scripts/docker_preload_vad.py

# ------------------------------------------------------------------------------
# Production stage
# ------------------------------------------------------------------------------
FROM python:3.11-slim AS production

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    TORCH_HOME=/opt/torch-cache

RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    libgomp1 \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin
COPY --from=builder /opt/torch-cache /opt/torch-cache

COPY . .

EXPOSE ${PORT}

# Extra start period: first request may warm imports
HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD curl -f http://localhost:${PORT}/health || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
