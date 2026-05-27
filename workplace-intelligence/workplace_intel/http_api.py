"""HTTP API for HITL resume (admin portal → core backend → orchestrator)."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from workplace_intel.agents.orchestrator import (
    init_compiled_graph,
    is_graph_paused_for_review,
    run_intelligence_graph,
)
from workplace_intel.config import database_url
from workplace_intel.logging_config import configure_logging, get_logger
from workplace_intel.worker import BackendClient, _summary_payload

logger = get_logger(__name__)
app = FastAPI(title="SalesNest AI Orchestrator", version="0.1.0")
_initialized = False


class ResumeRequest(BaseModel):
    thread_id: str
    run_id: str
    organization_id: str
    resume: Dict[str, Any] = Field(
        description='e.g. {"admin_decision": "approved", "modified_curriculum_drafts": [...]}'
    )


class ResumeResponse(BaseModel):
    thread_id: str
    status: str
    final_state: Dict[str, Any] = Field(default_factory=dict)


async def _ensure_graph() -> None:
    global _initialized
    if not _initialized:
        await init_compiled_graph(database_url())
        _initialized = True


@app.on_event("startup")
async def startup() -> None:
    configure_logging()
    await _ensure_graph()


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/resume", response_model=ResumeResponse)
async def resume_graph(body: ResumeRequest) -> ResumeResponse:
    await _ensure_graph()
    thread_id = body.thread_id

    try:
        result = await run_intelligence_graph(resume=body.resume, thread_id=thread_id)
    except Exception as exc:
        logger.exception("resume_failed", thread_id=thread_id, error=str(exc))
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    backend = BackendClient()
    if await is_graph_paused_for_review(thread_id):
        await backend.post_callback(
            {
                "run_id": body.run_id,
                "organization_id": body.organization_id,
                "status": "pending_review",
                "summary_signals": _summary_payload(result),
                "coaching_patterns": {
                    "proposals": result.get("curriculum") or [],
                    "refusal_message": result.get("refusal_message"),
                    "verification_report": result.get("verification_report") or {},
                },
            }
        )
        return ResumeResponse(
            thread_id=thread_id,
            status="pending_review",
            final_state=dict(result),
        )

    final_status = (result.get("final_status") or "").lower()
    if final_status == "discarded":
        status = "discarded"
    elif final_status in ("completed", "skipped"):
        status = "completed"
    else:
        status = "failed"

    coaching: Dict[str, Any] = {
        "proposals": result.get("curriculum") or [],
        "admin_decision": result.get("admin_decision"),
        "final_status": final_status,
        "refusal_message": result.get("refusal_message"),
        "verification_report": result.get("verification_report") or {},
    }
    await backend.post_callback(
        {
            "run_id": body.run_id,
            "organization_id": body.organization_id,
            "status": status,
            "summary_signals": _summary_payload(result),
            "coaching_patterns": coaching,
            "error_log": "; ".join(result.get("errors") or []) or None,
        }
    )
    logger.info("resume_complete", thread_id=thread_id, status=status)
    return ResumeResponse(thread_id=thread_id, status=status, final_state=dict(result))


def main() -> int:
    import uvicorn

    configure_logging()
    uvicorn.run("workplace_intel.http_api:app", host="0.0.0.0", port=8080, reload=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
