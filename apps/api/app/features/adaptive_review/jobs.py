"""Internal job handlers for adaptive review (also called by in-process scheduler)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import text

from app.core.database import get_db_session
from app.models.adaptive_review import ArNotificationQueue

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def schedule_notifications() -> dict[str, Any]:
    """Enqueue at most one forgetting nudge per eligible user."""
    enqueued = 0
    with get_db_session() as db:
        rows = db.execute(
            text(
                """
                SELECT s.user_id, COUNT(*) AS due_soon
                FROM ar_user_item_state s
                LEFT JOIN ar_notification_preferences p ON p.user_id = s.user_id
                WHERE s.next_due_at IS NOT NULL
                  AND s.next_due_at <= now() + interval '24 hours'
                  AND COALESCE(p.enabled, TRUE) = TRUE
                  AND COALESCE(p.frequency, 'daily') <> 'off'
                  AND NOT EXISTS (
                    SELECT 1 FROM ar_notification_queue n
                    WHERE n.user_id = s.user_id
                      AND n.kind = 'forgetting_nudge'
                      AND n.created_at > now() - interval '48 hours'
                  )
                GROUP BY s.user_id
                HAVING COUNT(*) >= 1
                LIMIT 200
                """
            )
        ).all()
        for user_id, due_soon in rows:
            db.add(
                ArNotificationQueue(
                    id=uuid4(),
                    user_id=user_id,
                    kind="forgetting_nudge",
                    payload={
                        "message": f"You're about to forget {int(due_soon)} concept(s) — a short review helps.",
                        "due_soon": int(due_soon),
                    },
                    send_after=_now(),
                    status="pending",
                )
            )
            enqueued += 1
    return {"enqueued": enqueued}


def recompute_mastery() -> dict[str, Any]:
    """Refresh concept mastery from current item states (batch)."""
    updated = 0
    with get_db_session() as db:
        pairs = db.execute(
            text(
                """
                SELECT DISTINCT s.user_id, ic.concept_id, s.organization_id
                FROM ar_user_item_state s
                JOIN ar_item_concepts ic ON ic.item_id = s.item_id
                LIMIT 2000
                """
            )
        ).all()
        from app.features.adaptive_review.srs.scheduler import p_recall
        from app.features.adaptive_review.srs.session_builder import concept_mastery
        from app.models.adaptive_review import ArUserConceptMastery

        for user_id, concept_id, org_id in pairs:
            item_rows = db.execute(
                text(
                    """
                    SELECT s.half_life_hours, s.last_reviewed_at, ki.difficulty
                    FROM ar_item_concepts ic
                    JOIN ar_knowledge_items ki ON ki.id = ic.item_id
                    LEFT JOIN ar_user_item_state s
                      ON s.item_id = ki.id AND s.user_id = :uid
                    WHERE ic.concept_id = :cid
                    """
                ),
                {"uid": str(user_id), "cid": str(concept_id)},
            ).all()
            weighted = []
            now = _now()
            for half, last, diff in item_rows:
                if half is None or last is None:
                    weighted.append((0.0, int(diff or 3)))
                else:
                    weighted.append(
                        (
                            p_recall(now=now, last_reviewed_at=last, half_life_hours=float(half)),
                            int(diff or 3),
                        )
                    )
            mastery = concept_mastery(weighted)
            row = (
                db.query(ArUserConceptMastery)
                .filter(
                    ArUserConceptMastery.user_id == user_id,
                    ArUserConceptMastery.concept_id == concept_id,
                )
                .first()
            )
            if row is None:
                db.add(
                    ArUserConceptMastery(
                        user_id=user_id,
                        concept_id=concept_id,
                        organization_id=org_id,
                        mastery=mastery,
                        updated_at=now,
                    )
                )
            else:
                row.mastery = mastery
                row.updated_at = now
            updated += 1
    return {"updated": updated}


def generate_missing_questions() -> dict[str, Any]:
    """Ensure published items have ≥3 approved questions in ≥2 formats (best-effort)."""
    from app.features.adaptive_review.admin_service import AdaptiveReviewAdminService

    created_total = 0
    with get_db_session() as db:
        rows = db.execute(
            text(
                """
                SELECT ki.id, ki.organization_id
                FROM ar_knowledge_items ki
                WHERE ki.status = 'published'
                  AND (
                    SELECT COUNT(*) FROM ar_questions q
                    WHERE q.item_id = ki.id AND q.review_status = 'approved'
                  ) < 3
                LIMIT 20
                """
            )
        ).all()
    admin = AdaptiveReviewAdminService()
    for item_id, org_id in rows:
        try:
            result = admin.generate_questions(str(org_id), str(org_id), item_id)
            created_total += int(result.get("created") or 0)
        except Exception:
            logger.exception("generate_missing_questions failed item=%s", item_id)
    return {"items_processed": len(rows), "questions_created": created_total}


def course_checkin_scheduler() -> dict[str, Any]:
    """Mark completed-course users who need a check-in (queue notification)."""
    queued = 0
    with get_db_session() as db:
        rows = db.execute(
            text(
                """
                SELECT e.user_id, e.course_id, e.completed_at
                FROM hatch_enrollments e
                WHERE e.completed_at IS NOT NULL
                  AND e.completed_at > now() - interval '45 days'
                  AND EXISTS (
                    SELECT 1 FROM ar_user_item_state s
                    JOIN ar_knowledge_items ki ON ki.id = s.item_id
                    WHERE s.user_id = e.user_id
                      AND ki.course_id = e.course_id
                      AND (s.next_due_at IS NULL OR s.next_due_at <= now())
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM ar_notification_queue n
                    WHERE n.user_id = e.user_id
                      AND n.kind = 'course_checkin'
                      AND n.payload->>'course_id' = e.course_id::text
                      AND n.created_at > now() - interval '3 days'
                  )
                LIMIT 100
                """
            )
        ).all()
        for user_id, course_id, completed_at in rows:
            db.add(
                ArNotificationQueue(
                    id=uuid4(),
                    user_id=user_id,
                    kind="course_checkin",
                    payload={"course_id": str(course_id), "completed_at": str(completed_at)},
                    send_after=_now(),
                    status="pending",
                )
            )
            queued += 1
    return {"queued": queued}


def dispatch_pending_notifications() -> dict[str, Any]:
    """Mark due queue rows as sent (inbox provider pluggable later)."""
    sent = 0
    with get_db_session() as db:
        rows = (
            db.query(ArNotificationQueue)
            .filter(
                ArNotificationQueue.status == "pending",
                ArNotificationQueue.send_after <= _now(),
            )
            .limit(100)
            .all()
        )
        for row in rows:
            row.status = "sent"
            row.sent_at = _now()
            sent += 1
            # Soft-write into app_notifications when table exists
            try:
                db.execute(
                    text(
                        """
                        INSERT INTO app_notifications (id, user_id, type, title, body, payload, created_at)
                        VALUES (:id, :uid, :type, :title, :body, CAST(:payload AS jsonb), now())
                        ON CONFLICT DO NOTHING
                        """
                    ),
                    {
                        "id": str(uuid4()),
                        "uid": str(row.user_id),
                        "type": "adaptive_review",
                        "title": "Practice reminder",
                        "body": (row.payload or {}).get("message") or "A short review is ready.",
                        "payload": __import__("json").dumps(row.payload or {}),
                    },
                )
            except Exception:
                logger.debug("app_notifications insert skipped", exc_info=True)
    return {"sent": sent}
