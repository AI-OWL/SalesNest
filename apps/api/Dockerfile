# ------------------------------------------------------------------------------
# SalesNest Backend (FastAPI) — build from repo root:
#   docker build -f apps/api/Dockerfile -t salesnest-api .
# ------------------------------------------------------------------------------

FROM python:3.11-slim AS builder

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY apps/api/requirements.txt .
# CPU wheels only — default torch is CUDA (~2GB) and fills the backend EC2 disk on docker pull.
RUN grep -vE '^(torch|torchaudio)([=<>!~]|$)' requirements.txt > /tmp/requirements-notorch.txt \
    && pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
      "torch>=2.1.0,<3" "torchaudio>=2.1.0,<3" \
    && pip install --no-cache-dir -r /tmp/requirements-notorch.txt

# ------------------------------------------------------------------------------
# Production stage
# ------------------------------------------------------------------------------
FROM python:3.11-slim AS production

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    PYTHONPATH=/app:/training-hub:/ai-orchestrator

RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

COPY apps/api/ .
COPY apps/training-hub/ /training-hub/
COPY apps/ai-orchestrator/ /ai-orchestrator/

RUN python -c "from app.features.course_video.worker import main; print('course_video ok')" \
    && python -m playwright install-deps chromium 2>/dev/null || true \
    && python -m playwright install chromium 2>/dev/null || true

EXPOSE ${PORT}

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:${PORT}/health || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
