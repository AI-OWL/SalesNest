"""Parse Phase 2 intelligence SQS message bodies (supports compact and verbose shapes)."""

from __future__ import annotations

from typing import Any, Dict

from workplace_intel.time_window import resolve_time_window


def parse_intelligence_message(body: Dict[str, Any]) -> Dict[str, str]:
    """
    Accepted shapes:

    Compact::
        {"org_id": "...", "job_id": "...", "time_window": "last_24h"}

    Verbose (from backend auto-enqueue)::
        {
          "run_id": "...",
          "organization_id": "...",
          "ingestion_job_id": "...",
          "job_id": "...",
          "time_window_start": "ISO",
          "time_window_end": "ISO"
        }
    """
    org_id = str(
        body.get("org_id")
        or body.get("organization_id")
        or body.get("orgId")
        or ""
    ).strip()
    if not org_id:
        raise ValueError("Message missing org_id / organization_id")

    job_id = str(
        body.get("job_id")
        or body.get("ingestion_job_id")
        or body.get("ingestionJobId")
        or ""
    ).strip()
    if not job_id:
        raise ValueError("Message missing job_id / ingestion_job_id")

    run_id = str(body.get("run_id") or job_id).strip()

    window_start, window_end = resolve_time_window(
        time_window=body.get("time_window"),
        time_window_start=body.get("time_window_start"),
        time_window_end=body.get("time_window_end"),
    )

    return {
        "organization_id": org_id,
        "ingestion_job_id": job_id,
        "run_id": run_id,
        "time_window_start": window_start or "",
        "time_window_end": window_end or "",
        "time_window": str(body.get("time_window") or ""),
    }
