"""Adaptive Review practice service — sessions, grading, hub, progress."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db_session
from app.models.adaptive_review import (
    ArAttempt,
    ArConcept,
    ArKnowledgeItem,
    ArQuestion,
    ArReviewSession,
    ArUserConceptMastery,
    ArUserItemState,
)
from app.models.hatch_enrollments import HatchEnrollment

from .schemas import (
    AnswerIn,
    AnswerOut,
    ConceptMasteryOut,
    ConceptProgressOut,
    CourseRetentionOut,
    LoginEventOut,
    MistakeItemOut,
    PracticeHubOut,
    PrerequisiteGapOut,
    QuestionOut,
    RetentionPoint,
    SessionCompleteOut,
    SessionCreate,
    SessionOut,
)
from .srs.config import get_srs_config
from .srs.graders import grade_answer, public_payload
from .srs.scheduler import ItemMemoryState, ReviewOutcome, p_recall, update_memory
from .srs.session_builder import (
    CandidateItem,
    PlannedQuestion,
    build_session,
    concept_mastery,
    requeue_after_wrong,
)

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _enabled() -> bool:
    return bool(getattr(settings, "ADAPTIVE_REVIEW_ENABLED", False))


def _require_enabled() -> None:
    if not _enabled():
        raise PermissionError("Adaptive review is disabled")


def _state_to_memory(row: Optional[ArUserItemState]) -> ItemMemoryState:
    if row is None:
        cfg = get_srs_config()
        return ItemMemoryState(
            half_life_hours=cfg.initial_half_life_hours,
            last_reviewed_at=None,
            next_due_at=None,
            status="new",
            algo_version=cfg.algo_version,
        )
    return ItemMemoryState(
        half_life_hours=float(row.half_life_hours),
        last_reviewed_at=row.last_reviewed_at,
        next_due_at=row.next_due_at,
        correct_count=int(row.correct_count or 0),
        wrong_count=int(row.wrong_count or 0),
        streak=int(row.streak or 0),
        lapses=int(row.lapses or 0),
        avg_response_ms=row.avg_response_ms,
        status=row.status or "new",
        algo_version=int(row.algo_version or 1),
    )


def _apply_memory_to_row(row: ArUserItemState, mem: ItemMemoryState) -> None:
    row.half_life_hours = mem.half_life_hours
    row.last_reviewed_at = mem.last_reviewed_at
    row.next_due_at = mem.next_due_at
    row.correct_count = mem.correct_count
    row.wrong_count = mem.wrong_count
    row.streak = mem.streak
    row.lapses = mem.lapses
    row.avg_response_ms = mem.avg_response_ms
    row.status = mem.status
    row.algo_version = mem.algo_version
    row.updated_at = _now()


def _question_out(q: ArQuestion, item: Optional[ArKnowledgeItem] = None) -> QuestionOut:
    payload = public_payload(q.format, q.payload or {})
    hints = bool((q.payload or {}).get("hints"))
    return QuestionOut(
        id=q.id,
        item_id=q.item_id,
        format=q.format,
        prompt=q.prompt,
        payload=payload,
        hints_available=hints,
        difficulty=int(q.difficulty or 3),
        item_title=item.title if item else None,
    )


class AdaptiveReviewService:
    def hub(self, org_id: str, user_id: str) -> PracticeHubOut:
        if not _enabled():
            return PracticeHubOut(
                due=0,
                weak=0,
                mistakes=0,
                predicted_forgetting=0,
                mastery_tests_available=0,
                backlog_estimate_days=0,
                backlog_items=0,
                enabled=False,
            )
        cfg = get_srs_config()
        with get_db_session() as db:
            due = (
                db.execute(
                    text("SELECT count(*) FROM ar_due_items(:u, 500)"),
                    {"u": user_id},
                ).scalar()
                or 0
            )
            weak = (
                db.execute(
                    text("SELECT count(*) FROM ar_weak_items(:u, 500)"),
                    {"u": user_id},
                ).scalar()
                or 0
            )
            mistakes = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.organization_id == org_id,
                    ArUserItemState.wrong_count > 0,
                )
                .count()
            )
            # Predicted forgetting: due in next 24h but not yet due
            soon = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.next_due_at.isnot(None),
                    ArUserItemState.next_due_at > _now(),
                    ArUserItemState.next_due_at <= _now() + timedelta(hours=24),
                )
                .count()
            )
            mastery_tests = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.organization_id == org_id,
                    HatchEnrollment.completed_at.isnot(None),
                )
                .count()
            )
            backlog_days = (
                max(1, (int(due) + cfg.max_session_items - 1) // cfg.max_session_items)
                if due
                else 0
            )
            return PracticeHubOut(
                due=int(due),
                weak=int(weak),
                mistakes=int(mistakes),
                predicted_forgetting=int(soon),
                mastery_tests_available=int(mastery_tests),
                backlog_estimate_days=int(backlog_days),
                backlog_items=int(due),
                enabled=True,
            )

    def create_session(self, org_id: str, user_id: str, payload: SessionCreate) -> SessionOut:
        _require_enabled()
        cfg = get_srs_config()
        with get_db_session() as db:
            due_c = self._candidates_from_due(db, org_id, user_id)
            weak_c = self._candidates_from_weak(db, org_id, user_id)
            new_c = self._candidates_new(db, org_id, user_id, payload.lesson_id)
            cross_c = self._candidates_cross(db, org_id, user_id)
            mistakes_c = [c for c in weak_c if c.lapses >= 1] or weak_c
            course_c = self._candidates_course(db, org_id, user_id, payload.course_id)

            plan = build_session(
                payload.kind,
                due=due_c,
                weak=weak_c,
                new=new_c,
                cross=cross_c,
                mistakes=mistakes_c,
                course_items=course_c,
                cfg=cfg,
            )
            if not plan.items:
                # Bootstrap: ensure states exist for published items and retry due_review
                self._ensure_states_for_org(db, org_id, user_id)
                due_c = self._candidates_from_due(
                    db, org_id, user_id
                ) or self._candidates_published(db, org_id, user_id)
                plan = build_session(
                    payload.kind if payload.kind != "warmup" else "due_review",
                    due=due_c,
                    weak=weak_c,
                    new=new_c,
                    cross=cross_c,
                    mistakes=mistakes_c,
                    course_items=course_c or due_c,
                    cfg=cfg,
                )
            if not plan.items:
                raise ValueError("No review items available")

            session = ArReviewSession(
                id=uuid4(),
                user_id=UUID(user_id),
                organization_id=UUID(org_id),
                kind=payload.kind,
                course_id=payload.course_id,
                lesson_id=payload.lesson_id,
                started_at=_now(),
                queue_state={
                    "queue": [pq.__dict__ for pq in plan.items],
                    "cursor": 0,
                    "requeues": {},
                    "session_wrongs": {},
                    "backlog_estimate_days": plan.backlog_days_estimate,
                },
            )
            db.add(session)
            db.flush()

            questions = self._materialize_questions(db, plan.items)
            return SessionOut(
                id=session.id,
                kind=payload.kind,
                course_id=payload.course_id,
                lesson_id=payload.lesson_id,
                started_at=session.started_at,
                questions=questions,
                backlog_estimate_days=plan.backlog_days_estimate,
                total=len(questions),
            )

    def submit_answer(
        self,
        org_id: str,
        user_id: str,
        session_id: UUID,
        payload: AnswerIn,
    ) -> AnswerOut:
        _require_enabled()
        cfg = get_srs_config()
        with get_db_session() as db:
            session = (
                db.query(ArReviewSession)
                .filter(
                    ArReviewSession.id == session_id,
                    ArReviewSession.user_id == user_id,
                    ArReviewSession.organization_id == org_id,
                )
                .first()
            )
            if not session:
                raise ValueError("Session not found")
            if session.completed_at:
                raise ValueError("Session already completed")

            if payload.idempotency_key:
                existing = (
                    db.query(ArAttempt)
                    .filter(
                        ArAttempt.session_id == session_id,
                        ArAttempt.idempotency_key == payload.idempotency_key,
                    )
                    .first()
                )
                if existing:
                    q = db.get(ArQuestion, existing.question_id)
                    return AnswerOut(
                        correct=bool(existing.correct),
                        score=float(existing.score or 0),
                        explanation=q.explanation if q else None,
                        feedback=(
                            (existing.llm_feedback or {}).get("feedback")
                            if existing.llm_feedback
                            else None
                        ),
                        requeue=False,
                        attempt_id=existing.id,
                    )

            question = db.get(ArQuestion, payload.question_id)
            if not question or question.review_status != "approved":
                raise ValueError("Question not found")
            item = db.get(ArKnowledgeItem, question.item_id)
            if not item:
                raise ValueError("Item not found")

            grade = grade_answer(
                format_name=question.format,
                payload=question.payload or {},
                user_answer=payload.answer,
                explanation=question.explanation,
            )
            if grade.needs_llm:
                from .srs.graders import GradeResult

                llm_grade = None
                if getattr(settings, "LLM_GRADING_ENABLED", True):
                    try:
                        from .llm.client import grade_free_text

                        text_ans = (
                            payload.answer.get("text")
                            if isinstance(payload.answer, dict)
                            else payload.answer
                        )
                        llm_grade = grade_free_text(
                            source_text=item.source_text or "",
                            answer_key=(question.payload or {}).get("answer_key")
                            or (question.payload or {}).get("answer"),
                            rubric=(question.payload or {}).get("rubric"),
                            learner_answer=str(text_ans or ""),
                            user_id=user_id,
                            org_id=org_id,
                        )
                    except Exception:
                        logger.exception("LLM grading failed; falling back")
                if llm_grade is not None:
                    grade = GradeResult(
                        correct=bool(llm_grade.is_correct),
                        score=float(llm_grade.score),
                        explanation=question.explanation,
                        feedback=llm_grade.feedback,
                        missing_points=list(llm_grade.missing_points or []),
                        needs_llm=False,
                    )
                else:
                    grade = GradeResult(
                        correct=False,
                        score=0.0,
                        explanation=question.explanation,
                        feedback="We couldn't auto-score that answer — check the explanation and try again.",
                        needs_llm=False,
                    )

            state_row = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.item_id == question.item_id,
                )
                .first()
            )
            mem_before = _state_to_memory(state_row)
            pr_before = p_recall(
                now=_now(),
                last_reviewed_at=mem_before.last_reviewed_at,
                half_life_hours=mem_before.half_life_hours,
            )

            queue_state = dict(session.queue_state or {})
            session_wrongs: dict[str, int] = dict(queue_state.get("session_wrongs") or {})
            requeues: dict[str, int] = dict(queue_state.get("requeues") or {})
            item_key = str(question.item_id)
            # immediate_retry if this presentation was a requeue and answer correct
            was_requeue = int(requeues.get(item_key, 0)) > 0

            outcome = ReviewOutcome(
                correct=grade.correct,
                format=question.format,
                response_ms=payload.response_ms,
                hint_used=payload.hint_used,
                confidence=payload.confidence,
                score=grade.score,
                immediate_retry=was_requeue and grade.correct,
            )
            mem_after = update_memory(mem_before, outcome, now=_now(), cfg=cfg)

            if state_row is None:
                state_row = ArUserItemState(
                    user_id=UUID(user_id),
                    item_id=question.item_id,
                    organization_id=UUID(org_id),
                )
                db.add(state_row)
            _apply_memory_to_row(state_row, mem_after)
            state_row.last_format = question.format

            attempt = ArAttempt(
                id=uuid4(),
                session_id=session.id,
                user_id=UUID(user_id),
                item_id=question.item_id,
                question_id=question.id,
                format=question.format,
                correct=grade.correct,
                score=grade.score,
                response_ms=payload.response_ms,
                hint_used=payload.hint_used,
                user_answer=(
                    payload.answer
                    if not isinstance(payload.answer, (str,)) or len(str(payload.answer)) < 2000
                    else {"truncated": True}
                ),
                llm_feedback={"feedback": grade.feedback} if grade.feedback else None,
                p_recall_before=pr_before,
                idempotency_key=payload.idempotency_key,
                created_at=_now(),
            )
            db.add(attempt)

            requeue = False
            lesson_link = None
            next_q: Optional[QuestionOut] = None
            queue = [
                PlannedQuestion(**q) if isinstance(q, dict) else q
                for q in (queue_state.get("queue") or [])
            ]
            # Find cursor by question
            cursor = int(queue_state.get("cursor") or 0)

            if not grade.correct:
                session_wrongs[item_key] = int(session_wrongs.get(item_key, 0)) + 1
                if session_wrongs[item_key] >= 2:
                    lesson_link = (
                        f"/hatch/learn/modules/{item.lesson_id}" if item.lesson_id else None
                    )
                    state_row.status = "relearning"
                else:
                    avail = self._formats_for_item(db, question.item_id)
                    queue = requeue_after_wrong(
                        queue,
                        item_id=item_key,
                        previous_format=question.format,
                        available_formats=avail,
                        position=cursor,
                        requeue_count=int(requeues.get(item_key, 0)),
                    )
                    requeues[item_key] = int(requeues.get(item_key, 0)) + 1
                    requeue = True

            cursor = cursor + 1
            queue_state["queue"] = [
                {"item_id": str(pq.item_id), "format": pq.format, "requeue_depth": pq.requeue_depth}
                for pq in queue
            ]
            queue_state["cursor"] = cursor
            queue_state["requeues"] = requeues
            queue_state["session_wrongs"] = session_wrongs
            session.queue_state = queue_state

            # Materialize next requeued question if present beyond original list
            if requeue and cursor < len(queue):
                # Prefer showing the newly inserted requeue when we reach it; for UX return it as next_question hint
                inserted = None
                for pq in queue[cursor:]:
                    if str(pq.item_id) == item_key and pq.requeue_depth > 0:
                        inserted = pq
                        break
                if inserted:
                    nq = self._pick_question(db, UUID(str(inserted.item_id)), inserted.format)
                    if nq:
                        next_q = _question_out(nq, item)

            self._recompute_concepts_for_item(db, org_id, user_id, question.item_id)

            return AnswerOut(
                correct=grade.correct,
                score=float(grade.score),
                explanation=grade.explanation or question.explanation,
                feedback=grade.feedback,
                requeue=requeue,
                next_question=next_q,
                lesson_deep_link=lesson_link,
                attempt_id=attempt.id,
            )

    def complete_session(self, org_id: str, user_id: str, session_id: UUID) -> SessionCompleteOut:
        _require_enabled()
        with get_db_session() as db:
            session = (
                db.query(ArReviewSession)
                .filter(
                    ArReviewSession.id == session_id,
                    ArReviewSession.user_id == user_id,
                )
                .first()
            )
            if not session:
                raise ValueError("Session not found")
            attempts = (
                db.query(ArAttempt)
                .filter(ArAttempt.session_id == session_id)
                .order_by(ArAttempt.created_at)
                .all()
            )
            total = len(attempts)
            correct_n = sum(1 for a in attempts if a.correct)
            accuracy = (correct_n / total) if total else 0.0
            strengthened = sum(1 for a in attempts if a.correct)
            revisit_ids = {a.item_id for a in attempts if not a.correct}
            revisit = []
            for iid in revisit_ids:
                item = db.get(ArKnowledgeItem, iid)
                if item:
                    revisit.append(
                        {
                            "item_id": str(item.id),
                            "title": item.title,
                            "lesson_id": str(item.lesson_id) if item.lesson_id else None,
                            "lesson_path": (
                                f"/hatch/learn/modules/{item.lesson_id}" if item.lesson_id else None
                            ),
                        }
                    )
            next_due = (
                db.query(ArUserItemState.next_due_at)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.next_due_at.isnot(None),
                )
                .order_by(ArUserItemState.next_due_at.asc())
                .limit(1)
                .scalar()
            )
            xp = int(10 + round(accuracy * 40) + strengthened * 2)
            summary = {
                "accuracy": accuracy,
                "attempts": total,
                "correct": correct_n,
                "xp": xp,
            }
            session.completed_at = _now()
            session.summary = summary
            # XP ledger wiring lands with gamification event_type extension (Phase 5/8).

            return SessionCompleteOut(
                session_id=session.id,
                accuracy=accuracy,
                items_strengthened=strengthened,
                items_to_revisit=revisit,
                next_review_at=next_due,
                xp=xp,
                summary=summary,
            )

    def login_event(self, org_id: str, user_id: str) -> LoginEventOut:
        if not _enabled():
            return LoginEventOut(days_inactive=0, suggested_session_kind=None)
        cfg = get_srs_config()
        with get_db_session() as db:
            last = (
                db.query(ArAttempt.created_at)
                .filter(ArAttempt.user_id == user_id)
                .order_by(ArAttempt.created_at.desc())
                .limit(1)
                .scalar()
            )
            if last is None:
                # Fall back to enrollment activity
                last = (
                    db.query(HatchEnrollment.updated_at)
                    .filter(HatchEnrollment.user_id == user_id)
                    .order_by(HatchEnrollment.updated_at.desc())
                    .limit(1)
                    .scalar()
                )
            if last is None:
                return LoginEventOut(days_inactive=0, suggested_session_kind=None)
            if last.tzinfo is None:
                last = last.replace(tzinfo=timezone.utc)
            days = max(0, (_now() - last).days)
            if days >= cfg.warmup_inactive_days:
                return LoginEventOut(
                    days_inactive=days,
                    suggested_session_kind="warmup",
                    message="Welcome back — 2-minute warm-up?",
                )
            return LoginEventOut(days_inactive=days, suggested_session_kind=None)

    def list_mistakes(self, org_id: str, user_id: str) -> list[MistakeItemOut]:
        _require_enabled()
        with get_db_session() as db:
            rows = (
                db.query(ArUserItemState, ArKnowledgeItem)
                .join(ArKnowledgeItem, ArKnowledgeItem.id == ArUserItemState.item_id)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.organization_id == org_id,
                    ArUserItemState.wrong_count > 0,
                )
                .order_by(ArUserItemState.lapses.desc(), ArUserItemState.wrong_count.desc())
                .limit(50)
                .all()
            )
            return [
                MistakeItemOut(
                    item_id=item.id,
                    title=item.title,
                    wrong_count=state.wrong_count,
                    lapses=state.lapses,
                    last_format=state.last_format,
                )
                for state, item in rows
            ]

    def concept_progress(self, org_id: str, user_id: str) -> ConceptProgressOut:
        _require_enabled()
        with get_db_session() as db:
            rows = (
                db.query(ArUserConceptMastery, ArConcept)
                .join(ArConcept, ArConcept.id == ArUserConceptMastery.concept_id)
                .filter(ArUserConceptMastery.user_id == user_id)
                .all()
            )
            concepts = [
                ConceptMasteryOut(
                    concept_id=c.id,
                    name=c.name,
                    mastery=float(m.mastery),
                    course_id=c.course_id,
                )
                for m, c in rows
            ]
            weak = [c for c in concepts if c.mastery < 0.6]
            strong = [c for c in concepts if c.mastery >= 0.8]
            return ConceptProgressOut(concepts=concepts, weak=weak, strong=strong)

    def course_retention(self, org_id: str, user_id: str, course_id: UUID) -> CourseRetentionOut:
        _require_enabled()
        with get_db_session() as db:
            states = (
                db.query(ArUserItemState, ArKnowledgeItem)
                .join(ArKnowledgeItem, ArKnowledgeItem.id == ArUserItemState.item_id)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArKnowledgeItem.course_id == course_id,
                )
                .all()
            )
            points: list[RetentionPoint] = []
            now = _now()
            for day in (1, 7, 30):
                future = now + timedelta(days=day)
                vals = [
                    p_recall(
                        now=future,
                        last_reviewed_at=st.last_reviewed_at,
                        half_life_hours=float(st.half_life_hours),
                    )
                    for st, _ in states
                    if st.last_reviewed_at is not None
                ]
                points.append(
                    RetentionPoint(day=day, mean_p_recall=(sum(vals) / len(vals)) if vals else 0.0)
                )
            forgetting = sorted(
                [st.next_due_at for st, _ in states if st.next_due_at and st.next_due_at > now]
            )[:10]
            return CourseRetentionOut(
                course_id=course_id,
                points=points,
                predicted_forgetting_dates=forgetting,
            )

    def prerequisite_check(self, org_id: str, user_id: str, course_id: UUID) -> PrerequisiteGapOut:
        _require_enabled()
        with get_db_session() as db:
            # Concepts for this course that have prerequisites with low mastery
            rows = (
                db.execute(
                    text(
                        """
                    SELECT c.id, c.name, c.course_id, COALESCE(m.mastery, 0) AS mastery
                    FROM ar_concept_prerequisites cp
                    JOIN ar_concepts c ON c.id = cp.prerequisite_id
                    JOIN ar_concepts child ON child.id = cp.concept_id
                    LEFT JOIN ar_user_concept_mastery m
                      ON m.concept_id = c.id AND m.user_id = :uid
                    WHERE child.course_id = :cid
                      AND COALESCE(m.mastery, 0) < 0.6
                    """
                    ),
                    {"uid": user_id, "cid": str(course_id)},
                )
                .mappings()
                .all()
            )
            gaps = [
                ConceptMasteryOut(
                    concept_id=r["id"],
                    name=r["name"],
                    mastery=float(r["mastery"]),
                    course_id=r["course_id"],
                )
                for r in rows
            ]
            # unique by concept_id
            seen: set[str] = set()
            uniq: list[ConceptMasteryOut] = []
            for g in gaps:
                k = str(g.concept_id)
                if k in seen:
                    continue
                seen.add(k)
                uniq.append(g)
            return PrerequisiteGapOut(
                has_gaps=bool(uniq),
                gaps=uniq,
                suggested_kind="due_review",
                estimated_minutes=3 if uniq else 0,
            )

    # ----- internals -----

    def _formats_for_item(self, db: Session, item_id: UUID) -> list[str]:
        rows = (
            db.query(ArQuestion.format)
            .filter(ArQuestion.item_id == item_id, ArQuestion.review_status == "approved")
            .distinct()
            .all()
        )
        return [r[0] for r in rows]

    def _pick_question(self, db: Session, item_id: UUID, fmt: str) -> Optional[ArQuestion]:
        q = (
            db.query(ArQuestion)
            .filter(
                ArQuestion.item_id == item_id,
                ArQuestion.format == fmt,
                ArQuestion.review_status == "approved",
            )
            .order_by(ArQuestion.created_at.asc())
            .first()
        )
        if q:
            return q
        return (
            db.query(ArQuestion)
            .filter(ArQuestion.item_id == item_id, ArQuestion.review_status == "approved")
            .first()
        )

    def _materialize_questions(
        self, db: Session, planned: list[PlannedQuestion]
    ) -> list[QuestionOut]:
        out: list[QuestionOut] = []
        for pq in planned:
            iid = UUID(str(pq.item_id))
            q = self._pick_question(db, iid, pq.format)
            if not q:
                continue
            item = db.get(ArKnowledgeItem, iid)
            out.append(_question_out(q, item))
        return out

    def _ensure_states_for_org(self, db: Session, org_id: str, user_id: str) -> None:
        items = (
            db.query(ArKnowledgeItem)
            .filter(
                ArKnowledgeItem.organization_id == org_id,
                ArKnowledgeItem.status == "published",
            )
            .limit(200)
            .all()
        )
        cfg = get_srs_config()
        for item in items:
            exists = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.item_id == item.id,
                )
                .first()
            )
            if exists:
                continue
            db.add(
                ArUserItemState(
                    user_id=UUID(user_id),
                    item_id=item.id,
                    organization_id=UUID(org_id),
                    half_life_hours=cfg.initial_half_life_hours,
                    next_due_at=_now(),
                    status="new",
                    algo_version=cfg.algo_version,
                )
            )
        db.flush()

    def _candidate_from_state(
        self,
        db: Session,
        state: ArUserItemState,
        item: ArKnowledgeItem,
        now: datetime,
    ) -> CandidateItem:
        pr = p_recall(
            now=now,
            last_reviewed_at=state.last_reviewed_at,
            half_life_hours=float(state.half_life_hours),
        )
        fmts = tuple(self._formats_for_item(db, item.id))
        return CandidateItem(
            item_id=str(item.id),
            p_recall=pr,
            lapses=int(state.lapses or 0),
            streak=int(state.streak or 0),
            status=state.status or "new",
            last_format=state.last_format,
            difficulty=int(item.difficulty or 3),
            course_id=str(item.course_id) if item.course_id else None,
            available_formats=fmts,
            importance=float(item.difficulty or 3),
        )

    def _candidates_from_due(self, db: Session, org_id: str, user_id: str) -> list[CandidateItem]:
        now = _now()
        rows = db.execute(text("SELECT item_id FROM ar_due_items(:u, 200)"), {"u": user_id}).all()
        out: list[CandidateItem] = []
        for (item_id,) in rows:
            state = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.item_id == item_id,
                )
                .first()
            )
            item = db.get(ArKnowledgeItem, item_id)
            if not state or not item:
                continue
            if str(item.organization_id) != str(org_id):
                continue
            out.append(self._candidate_from_state(db, state, item, now))
        return out

    def _candidates_from_weak(self, db: Session, org_id: str, user_id: str) -> list[CandidateItem]:
        now = _now()
        rows = db.execute(text("SELECT item_id FROM ar_weak_items(:u, 100)"), {"u": user_id}).all()
        out: list[CandidateItem] = []
        for (item_id,) in rows:
            state = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.item_id == item_id,
                )
                .first()
            )
            item = db.get(ArKnowledgeItem, item_id)
            if state and item and str(item.organization_id) == str(org_id):
                out.append(self._candidate_from_state(db, state, item, now))
        return out

    def _candidates_new(
        self, db: Session, org_id: str, user_id: str, lesson_id: Optional[UUID]
    ) -> list[CandidateItem]:
        now = _now()
        q = db.query(ArKnowledgeItem).filter(
            ArKnowledgeItem.organization_id == org_id,
            ArKnowledgeItem.status == "published",
        )
        if lesson_id:
            q = q.filter(ArKnowledgeItem.lesson_id == lesson_id)
        items = q.limit(50).all()
        out: list[CandidateItem] = []
        for item in items:
            state = (
                db.query(ArUserItemState)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.item_id == item.id,
                )
                .first()
            )
            if state and state.last_reviewed_at is not None:
                continue
            if state is None:
                # treat as new candidate without persisting yet
                out.append(
                    CandidateItem(
                        item_id=str(item.id),
                        p_recall=0.0,
                        status="new",
                        difficulty=int(item.difficulty or 3),
                        course_id=str(item.course_id) if item.course_id else None,
                        available_formats=tuple(self._formats_for_item(db, item.id)),
                    )
                )
            else:
                out.append(self._candidate_from_state(db, state, item, now))
        return out

    def _candidates_cross(self, db: Session, org_id: str, user_id: str) -> list[CandidateItem]:
        # Items tagged with concepts from 2+ courses the user touched — approximate via item_concepts
        now = _now()
        rows = db.execute(
            text(
                """
                SELECT ki.id
                FROM ar_knowledge_items ki
                JOIN ar_item_concepts ic ON ic.item_id = ki.id
                JOIN ar_concepts c ON c.id = ic.concept_id
                WHERE ki.organization_id = :org AND ki.status = 'published'
                GROUP BY ki.id
                HAVING COUNT(DISTINCT c.course_id) FILTER (WHERE c.course_id IS NOT NULL) >= 1
                LIMIT 40
                """
            ),
            {"org": org_id},
        ).all()
        out: list[CandidateItem] = []
        for (item_id,) in rows:
            item = db.get(ArKnowledgeItem, item_id)
            state = (
                db.query(ArUserItemState)
                .filter(ArUserItemState.user_id == user_id, ArUserItemState.item_id == item_id)
                .first()
            )
            if not item:
                continue
            if state:
                out.append(self._candidate_from_state(db, state, item, now))
            else:
                out.append(
                    CandidateItem(
                        item_id=str(item.id),
                        p_recall=0.5,
                        difficulty=int(item.difficulty or 3),
                        course_id=str(item.course_id) if item.course_id else None,
                        available_formats=tuple(self._formats_for_item(db, item.id)),
                    )
                )
        return out

    def _candidates_course(
        self, db: Session, org_id: str, user_id: str, course_id: Optional[UUID]
    ) -> list[CandidateItem]:
        if not course_id:
            return []
        now = _now()
        items = (
            db.query(ArKnowledgeItem)
            .filter(
                ArKnowledgeItem.organization_id == org_id,
                ArKnowledgeItem.course_id == course_id,
                ArKnowledgeItem.status == "published",
            )
            .all()
        )
        out: list[CandidateItem] = []
        for item in items:
            state = (
                db.query(ArUserItemState)
                .filter(ArUserItemState.user_id == user_id, ArUserItemState.item_id == item.id)
                .first()
            )
            if state:
                out.append(self._candidate_from_state(db, state, item, now))
            else:
                out.append(
                    CandidateItem(
                        item_id=str(item.id),
                        p_recall=0.0,
                        status="new",
                        difficulty=int(item.difficulty or 3),
                        course_id=str(course_id),
                        available_formats=tuple(self._formats_for_item(db, item.id)),
                    )
                )
        return out

    def _candidates_published(self, db: Session, org_id: str, user_id: str) -> list[CandidateItem]:
        self._ensure_states_for_org(db, org_id, user_id)
        return self._candidates_from_due(db, org_id, user_id) or [
            self._candidate_from_state(db, st, item, _now())
            for st, item in (
                db.query(ArUserItemState, ArKnowledgeItem)
                .join(ArKnowledgeItem, ArKnowledgeItem.id == ArUserItemState.item_id)
                .filter(
                    ArUserItemState.user_id == user_id,
                    ArUserItemState.organization_id == org_id,
                )
                .limit(30)
                .all()
            )
        ]

    def _recompute_concepts_for_item(
        self, db: Session, org_id: str, user_id: str, item_id: UUID
    ) -> None:
        concept_ids = db.execute(
            text("SELECT concept_id FROM ar_item_concepts WHERE item_id = :i"),
            {"i": str(item_id)},
        ).all()
        now = _now()
        for (concept_id,) in concept_ids:
            pairs = db.execute(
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
                {"uid": user_id, "cid": str(concept_id)},
            ).all()
            weighted: list[tuple[float, int]] = []
            for half, last, diff in pairs:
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
                        user_id=UUID(user_id),
                        concept_id=concept_id,
                        organization_id=UUID(org_id),
                        mastery=mastery,
                        updated_at=now,
                    )
                )
            else:
                row.mastery = mastery
                row.updated_at = now
