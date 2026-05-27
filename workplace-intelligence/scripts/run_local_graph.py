#!/usr/bin/env python3
"""
Run the workplace intelligence graph once (local dev, no SQS).

Requires:
  - backend running (CORE_BACKEND_URL)
  - OPENAI_API_KEY, INTELLIGENCE_DB_URI, SALESNEST_WORKPLACE_SERVICE_TOKEN
  - workplace_events for the org in the DB

Example:
  python workplace-intelligence/scripts/run_local_graph.py \\
    --org-id 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d \\
    --job-id c3b7b92a-1c3d-4e5f-8a1a-2b3c4d5e6f7a
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
async def main() -> int:
    parser = argparse.ArgumentParser(description="Run workplace LangGraph locally")
    parser.add_argument("--org-id", required=True)
    parser.add_argument("--job-id", required=True, help="LangGraph thread_id")
    parser.add_argument("--run-id", default=None)
    parser.add_argument("--time-window", default="last_7d")
    args = parser.parse_args()

    from workplace_intel.agents.graph import init_compiled_graph, run_intelligence_graph
    from workplace_intel.config import database_url
    from workplace_intel.worker import BackendClient

    run_id = args.run_id or args.job_id
    backend = BackendClient()

    from workplace_intel.time_window import resolve_time_window

    window_start, window_end = resolve_time_window(time_window=args.time_window)
    context_pack, org_context = await asyncio.gather(
        backend.fetch_context_pack(
            organization_id=args.org_id,
            window_start=window_start,
            window_end=window_end,
        ),
        backend.fetch_org_context(organization_id=args.org_id),
    )

    await init_compiled_graph(database_url())
    input_state = {
        "organization_id": args.org_id,
        "ingestion_job_id": args.job_id,
        "run_id": run_id,
        "context_pack": context_pack,
        "company_dna_summary": org_context.get("company_dna_summary") or "",
        "coaching_insights": org_context.get("coaching_insights") or {},
        "errors": [],
    }

    result = await run_intelligence_graph(input_state=input_state, thread_id=args.job_id)
    print(json.dumps(result, indent=2, default=str))
    if result.get("__interrupt__"):
        print("\n--- Graph paused for admin review (HITL) ---", file=sys.stderr)
        print("Resume via PATCH /api/workplace/intelligence-runs/{thread_id}/resume", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
