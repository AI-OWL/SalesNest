# SalesNest monorepo — common dev commands
# Usage: make <target>

.PHONY: help install-workplace workplace-api workplace-ingestion-worker \
	workplace-intelligence-worker workplace-intelligence-api workplace-mcp \
	workplace-graph-local

help:
	@echo "Workplace intelligence dev targets:"
	@echo "  install-workplace          pip install -e workplace-data, intelligence, mcp"
	@echo "  workplace-api              uvicorn backend (port 8000)"
	@echo "  workplace-ingestion-worker backend SQS ingestion consumer"
	@echo "  workplace-intelligence-worker  Phase 2 SQS consumer"
	@echo "  workplace-intelligence-api     HITL POST /resume (port 8080)"
	@echo "  workplace-mcp              MCP stdio server"
	@echo "  workplace-graph-local      run graph once (needs ORG_ID, JOB_ID)"

install-workplace:
	pip install -e workplace-data
	pip install -e workplace-intelligence
	pip install -e mcp-server

workplace-api:
	cd backend && PYTHONPATH=. uvicorn main:app --reload --port 8000

workplace-ingestion-worker:
	cd backend && PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker

workplace-intelligence-worker:
	workplace-intelligence-worker

workplace-intelligence-api:
	workplace-intelligence-api

workplace-mcp:
	salesnest-mcp

workplace-graph-local:
	@test -n "$(ORG_ID)" || (echo "Set ORG_ID=<uuid>"; exit 1)
	@test -n "$(JOB_ID)" || (echo "Set JOB_ID=<uuid> (used as LangGraph thread_id)"; exit 1)
	python workplace-intelligence/scripts/run_local_graph.py --org-id $(ORG_ID) --job-id $(JOB_ID)
