"""SQS worker: workplace intelligence multi-agent pipeline."""

from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, Optional

import boto3
import httpx

from workplace_intel.agents.orchestrator import (
    init_compiled_graph,
    is_graph_paused_for_review,
    run_intelligence_graph,
)
from workplace_intel.config import (
    aws_region,
    database_url,
    intelligence_sqs_queue_url,
    salesnest_api_url,
    sqs_visibility_timeout,
    workplace_service_token,
)
from workplace_intel.logging_config import configure_logging, get_logger
from workplace_intel.message_contract import parse_intelligence_message
from workplace_intel.sqs_utils import (
    backoff_visibility_timeout,
    send_to_dlq,
    should_abandon_message,
    sqs_receive_count,
)

logger = get_logger(__name__)


def _summary_payload(result: Dict[str, Any]) -> Dict[str, Any]:
    """Merge graph outputs for admin review and DNA publish."""
    base = dict(result.get("merged_signals") or {})
    if result.get("practice_links"):
        base["practice_links"] = result["practice_links"]
    if result.get("quality_report"):
        base["quality_report"] = result["quality_report"]
    if result.get("triage") and "triage" not in base:
        base["triage"] = result["triage"]
    return base


class BackendClient:
    def __init__(self) -> None:
        token = workplace_service_token()
        if not token:
            raise RuntimeError("SALESNEST_WORKPLACE_SERVICE_TOKEN is not set")
        self._headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        self._base = salesnest_api_url()

    async def fetch_context_pack(
        self,
        *,
        organization_id: str,
        window_start: Optional[str],
        window_end: Optional[str],
        limit: int = 200,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {"organization_id": organization_id, "limit": limit}
        if window_start:
            params["window_start"] = window_start
        if window_end:
            params["window_end"] = window_end
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.get(
                f"{self._base}/api/internal/workplace/context-pack",
                headers=self._headers,
                params=params,
            )
            response.raise_for_status()
            return response.json()

    async def fetch_org_context(self, *, organization_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.get(
                f"{self._base}/api/internal/workplace/org-context",
                headers=self._headers,
                params={"organization_id": organization_id},
            )
            response.raise_for_status()
            return response.json()

    async def post_callback(self, payload: Dict[str, Any]) -> None:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                f"{self._base}/api/internal/workplace-intelligence/callback",
                headers=self._headers,
                json=payload,
            )
            response.raise_for_status()


async def process_intelligence_message(body: Dict[str, Any]) -> None:
    parsed = parse_intelligence_message(body)
    org_id = parsed["organization_id"]
    job_id = parsed["ingestion_job_id"]
    run_id = parsed["run_id"]
    thread_id = job_id

    backend = BackendClient()
    log = logger.bind(
        organization_id=org_id,
        ingestion_job_id=job_id,
        run_id=run_id,
        time_window=parsed.get("time_window") or None,
    )

    await backend.post_callback(
        {
            "run_id": run_id,
            "organization_id": org_id,
            "ingestion_job_id": job_id,
            "status": "processing",
        }
    )

    window_start = parsed["time_window_start"] or None
    window_end = parsed["time_window_end"] or None
    context_pack, org_context = await asyncio.gather(
        backend.fetch_context_pack(
            organization_id=org_id,
            window_start=window_start,
            window_end=window_end,
        ),
        backend.fetch_org_context(organization_id=org_id),
    )

    input_state: Dict[str, Any] = {
        "organization_id": org_id,
        "ingestion_job_id": job_id,
        "run_id": run_id,
        "context_pack": context_pack,
        "company_dna_summary": org_context.get("company_dna_summary") or "",
        "coaching_insights": org_context.get("coaching_insights") or {},
        "errors": [],
    }

    result = await run_intelligence_graph(input_state=input_state, thread_id=thread_id)

    if result.get("__interrupt__") or await is_graph_paused_for_review(thread_id):
        log.info("graph_interrupted_pending_review", thread_id=thread_id)
        await backend.post_callback(
            {
                "run_id": run_id,
                "organization_id": org_id,
                "ingestion_job_id": job_id,
                "status": "pending_review",
                "summary_signals": _summary_payload(result),
                "coaching_patterns": {"proposals": result.get("curriculum") or []},
            }
        )
        return

    final_status = (result.get("final_status") or "").lower()
    triage = result.get("triage") or {}
    if triage.get("action") == "skip" and not final_status:
        final_status = "skipped"
    if final_status == "skipped":
        status = "completed"
    elif final_status == "discarded":
        status = "discarded"
    elif final_status == "completed":
        status = "completed"
    else:
        status = "failed"
    callback_payload: Dict[str, Any] = {
        "run_id": run_id,
        "organization_id": org_id,
        "ingestion_job_id": job_id,
        "status": status,
        "summary_signals": _summary_payload(result) or result.get("triage") or {},
        "coaching_patterns": {
            "proposals": result.get("curriculum") or [],
            "admin_decision": result.get("admin_decision"),
            "final_status": final_status,
        },
        "error_log": "; ".join(result.get("errors") or []) or None,
    }
    if final_status == "skipped":
        callback_payload["summary_signals"] = {"triage": result.get("triage") or {}}
        callback_payload["coaching_patterns"] = {
            "skipped": True,
            "triage": result.get("triage") or {},
            "refusal_message": result.get("refusal_message"),
            "verification_report": result.get("verification_report") or {},
        }
    await backend.post_callback(callback_payload)
    log.info("graph_complete", status=status)


async def _report_failure(
    *,
    raw_body: str,
    exc: Exception,
    sqs_receive_count: int,
) -> None:
    try:
        body = json.loads(raw_body)
        parsed = parse_intelligence_message(body)
        backend = BackendClient()
        await backend.post_callback(
            {
                "run_id": parsed["run_id"],
                "organization_id": parsed["organization_id"],
                "ingestion_job_id": parsed["ingestion_job_id"],
                "status": "failed",
                "error_log": (
                    f"[sqs_attempt={sqs_receive_count}] {str(exc)[:7800]}"
                ),
            }
        )
    except Exception:
        logger.exception("callback_failure_report_failed")


async def run_worker_loop() -> None:
    queue_url = intelligence_sqs_queue_url()
    if not queue_url:
        raise RuntimeError("WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL is not configured")

    await init_compiled_graph(database_url())
    client = boto3.client("sqs", region_name=aws_region())
    logger.info("worker_started", queue_url=queue_url)

    while True:
        response = client.receive_message(
            QueueUrl=queue_url,
            MaxNumberOfMessages=1,
            WaitTimeSeconds=20,
            VisibilityTimeout=sqs_visibility_timeout(),
            AttributeNames=["ApproximateReceiveCount"],
        )
        messages = response.get("Messages") or []
        if not messages:
            continue

        for message in messages:
            receipt = message.get("ReceiptHandle")
            raw = message.get("Body") or "{}"
            receive_count = sqs_receive_count(message)
            try:
                payload = json.loads(raw)
                await process_intelligence_message(payload)
                client.delete_message(QueueUrl=queue_url, ReceiptHandle=receipt)
                logger.info("intelligence_message_deleted", receive_count=receive_count)
            except Exception as exc:
                logger.exception(
                    "message_processing_failed",
                    error=str(exc),
                    receive_count=receive_count,
                )
                if should_abandon_message(receive_count=receive_count):
                    await _report_failure(
                        raw_body=raw,
                        exc=exc,
                        sqs_receive_count=receive_count,
                    )
                    send_to_dlq(
                        client,
                        body=raw,
                        message_id=message.get("MessageId"),
                    )
                    client.delete_message(QueueUrl=queue_url, ReceiptHandle=receipt)
                    logger.error(
                        "intelligence_message_abandoned",
                        receive_count=receive_count,
                    )
                else:
                    retry_in = backoff_visibility_timeout(receive_count=receive_count)
                    client.change_message_visibility(
                        QueueUrl=queue_url,
                        ReceiptHandle=receipt,
                        VisibilityTimeout=retry_in,
                    )
                    logger.warning(
                        "intelligence_message_left_for_retry",
                        receive_count=receive_count,
                        next_visibility_seconds=retry_in,
                    )


def main() -> int:
    configure_logging()
    asyncio.run(run_worker_loop())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
