# SalesNest — local development
#
# Quick start (from repo root):
#   make setup    # first time: install JS + Python deps
#   make dev      # API :8000 + frontend :3000
#
# Or: npm run dev (same as make dev)

.PHONY: setup dev dev-backend dev-frontend install test lint

setup: install
	@echo "✓ Setup complete. Run: make dev"

install:
	npm install
	cd frontend && npm install
	$(MAKE) -C apps/api install

dev:
	@echo "Starting SalesNest — frontend http://localhost:3000  API http://localhost:8000"
	@$(MAKE) -j2 dev-backend dev-frontend

dev-backend:
	$(MAKE) -C apps/api dev

dev-frontend:
	cd frontend && npm run dev

test:
	$(MAKE) -C apps/api test
	cd frontend && npm run lint

lint:
	$(MAKE) -C apps/api lint
	cd frontend && npm run lint
