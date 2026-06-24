# SalesNest API — FastAPI backend (apps/api)
#
# Quick start:
#   make install   # uv (preferred) or venv + pip
#   make dev       # http://localhost:8000

API_DIR := $(CURDIR)
TRAINING_HUB := $(API_DIR)/../training-hub
AI_ORCHESTRATOR := $(API_DIR)/../ai-orchestrator
PYTHONPATH := $(AI_ORCHESTRATOR):$(TRAINING_HUB):$(API_DIR)
export PYTHONPATH

.PHONY: install dev test lint migrate run-dev

install:
	@if command -v uv >/dev/null 2>&1; then \
		echo "→ Installing with uv..."; \
		uv venv --python 3.11 2>/dev/null || uv venv; \
		uv pip install -r requirements.txt; \
	else \
		echo "→ Installing with pip (venv)..."; \
		test -d venv || python3 -m venv venv; \
		. venv/bin/activate && pip install -U pip && pip install -r requirements.txt; \
	fi

dev:
	@echo "API: http://localhost:8000  docs: http://localhost:8000/docs"
	@if command -v uv >/dev/null 2>&1; then \
		uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000; \
	else \
		. venv/bin/activate && uvicorn main:app --reload --host 0.0.0.0 --port 8000; \
	fi

test:
	@if command -v uv >/dev/null 2>&1; then \
		uv run pytest; \
	else \
		. venv/bin/activate && pytest; \
	fi

lint:
	@if command -v uv >/dev/null 2>&1; then \
		uv run black . && uv run isort .; \
	else \
		. venv/bin/activate && black . && isort .; \
	fi

migrate:
	@echo "Apply SQL from migrations/ and sql/ via Supabase SQL editor or psql."

run-dev: dev
