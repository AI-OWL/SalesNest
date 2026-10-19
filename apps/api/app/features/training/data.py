"""
Training Session Data Layer (Database Operations using SQLAlchemy)
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import or_
from sqlalchemy.orm import joinedload
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.models import Persona, SessionScore, TrainingSession
from app.models.session_transcripts import SessionTranscript

from .dto import TrainingSessionCreate, TrainingSessionResponse
from .session_visibility import is_visible_practice_session


class TrainingData:
    """Data access layer for training sessions using SQLAlchemy"""

    @staticmethod
    def merge_session_metadata(session_id: str, patch: Dict[str, Any]) -> bool:
        """Shallow-merge keys into training_sessions.metadata (JSONB)."""
        try:
            sid = UUID(str(session_id))
        except ValueError:
            return False
        try:
            from sqlalchemy.orm.attributes import flag_modified

            with get_db_session() as db:
                row = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
                if not row:
                    return False
                cur = dict(row.session_metadata or {})
                cur.update(patch)
                row.session_metadata = cur
                flag_modified(row, "session_metadata")
                return True
        except Exception as e:
            print(f"Error merging session metadata: {e}")
            return False

    def __init__(self, use_admin: bool = False, token: Optional[str] = None):
        """
        Initialize data layer.

        Args:
            use_admin: Legacy parameter, no longer used with SQLAlchemy
            token: Legacy parameter, no longer used with SQLAlchemy
        """
        pass

    @staticmethod
    def _lead_enrichment(
        session: TrainingSession,
    ) -> tuple[Optional[str], Optional[str], Optional[str]]:
        """Name, company, source from joined Lead for session list/detail (avoids batch API limits)."""
        lead = getattr(session, "lead", None)
        if not lead:
            return None, None, None
        source = getattr(lead, "source", None) or None
        name: Optional[str] = None
        raw_fn = getattr(lead, "full_name", None)
        if isinstance(raw_fn, str) and raw_fn.strip() and raw_fn.strip() != "Unknown":
            name = raw_fn.strip()
        if not name:
            parts = [getattr(lead, "first_name", None), getattr(lead, "last_name", None)]
            name = " ".join(p for p in parts if p).strip() or None
        company = getattr(lead, "company_name", None)
        if isinstance(company, str):
            company = company.strip() or None
        return name, company, source

    @staticmethod
    def _analysis_status(session: TrainingSession, overall_score: Optional[float]) -> str:
        if overall_score is not None:
            return "completed"
        status = str(session.status or "").lower()
        if status == "abandoned":
            return "skipped"
        ref = session.completed_at or session.started_at or session.created_at
        if ref is None:
            return "unscored"
        if ref.tzinfo is None:
            ref = ref.replace(tzinfo=timezone.utc)
        age = datetime.now(timezone.utc) - ref
        if age <= timedelta(minutes=15):
            return "processing"
        return "unscored"

    def _model_to_response(self, session: TrainingSession) -> TrainingSessionResponse:
        """Convert SQLAlchemy model to response DTO"""
        # Extract scores if available
        overall_score = None
        strengths = []
        improvements = []
        feedback = None

        if session.scores:
            overall_score = session.scores.overall_score
            strengths = session.scores.strengths or []
            improvements = session.scores.improvements or []
            # Get feedback from scores table
            if session.scores.feedback:
                if isinstance(session.scores.feedback, dict):
                    feedback = session.scores.feedback.get("summary")
                elif isinstance(session.scores.feedback, str):
                    feedback = session.scores.feedback
        else:
            card = getattr(session, "report_card", None)
            if card is not None and card.overall_score is not None:
                overall_score = card.overall_score
                if card.headline:
                    strengths = [card.headline]
                    feedback = card.headline
                elif card.summary_paragraph:
                    feedback = card.summary_paragraph

        lead_display_name, lead_company_name, lead_source = self._lead_enrichment(session)
        persona_name = None
        p = getattr(session, "persona", None)
        if p is not None:
            raw = getattr(p, "name", None)
            if isinstance(raw, str) and raw.strip():
                persona_name = raw.strip()

        score_num = None
        if overall_score is not None:
            try:
                score_num = float(overall_score)
            except (TypeError, ValueError):
                score_num = None

        def _str_list(val: object) -> list:
            if not val:
                return []
            if isinstance(val, str):
                text = val.strip()
                return [text] if text else []
            if isinstance(val, (list, tuple)):
                out: list = []
                for item in val:
                    if item is None:
                        continue
                    text = str(item).strip()
                    if text:
                        out.append(text)
                return out
            return []

        return TrainingSessionResponse(
            id=str(session.id),
            session_id=str(session.id),  # Alias for compatibility
            user_id=str(session.user_id),
            persona_id=str(session.persona_id) if session.persona_id else None,
            lead_id=str(session.lead_id) if session.lead_id else None,
            lead_display_name=lead_display_name,
            lead_company_name=lead_company_name,
            lead_source=lead_source,
            persona_name=persona_name,
            session_type=session.session_type or "voice",
            metadata=session.session_metadata if isinstance(session.session_metadata, dict) else {},
            transcript=[],  # Will be loaded separately if needed
            scores=None,  # Will be loaded from session_scores if available
            duration_seconds=int(session.duration_seconds or 0),
            duration=int(session.duration_seconds or 0),  # Alias for compatibility
            status=session.status or "in_progress",
            started_at=session.started_at,
            completed_at=session.completed_at,
            created_at=session.created_at,
            overall_score=score_num,
            score=score_num,
            analysis_status=self._analysis_status(session, overall_score),
            strengths=_str_list(strengths),
            improvements=_str_list(improvements),
            feedback=feedback or (strengths[0] if strengths else None),
            description=feedback or (strengths[0] if strengths else None),  # Alias
        )

    def _get_all_sessions_sync(self) -> List[TrainingSessionResponse]:
        """Fetch all training sessions from database"""
        try:
            with get_db_session() as db:
                sessions = (
                    db.query(TrainingSession)
                    .options(
                        joinedload(TrainingSession.persona),
                        joinedload(TrainingSession.scores),
                        joinedload(TrainingSession.report_card),
                        joinedload(TrainingSession.lead),
                    )
                    .filter(TrainingSession.status != "abandoned")
                    .filter(
                        or_(
                            TrainingSession.status != "in_progress",
                            TrainingSession.duration_seconds > 0,
                        )
                    )
                    .order_by(
                        TrainingSession.started_at.desc(),
                        TrainingSession.created_at.desc(),
                    )
                    .all()
                )

                return [
                    self._model_to_response(s)
                    for s in sessions
                    if is_visible_practice_session(
                        status=s.status,
                        duration_seconds=s.duration_seconds,
                        has_score=bool(
                            (s.scores and s.scores.overall_score is not None)
                            or (
                                getattr(s, "report_card", None) is not None
                                and s.report_card.overall_score is not None
                            )
                        ),
                    )
                ]
        except Exception as e:
            print(f"Error fetching sessions: {e}")
            return []

    def _get_sessions_by_user_sync(
        self, user_id: str, limit: Optional[int] = None
    ) -> List[TrainingSessionResponse]:
        """Fetch training sessions for a specific user, newest first. Optional limit for dashboards."""
        try:
            try:
                uid: object = UUID(str(user_id).strip())
            except ValueError:
                uid = user_id
            with get_db_session() as db:
                q = (
                    db.query(TrainingSession)
                    .options(
                        joinedload(TrainingSession.persona),
                        joinedload(TrainingSession.scores),
                        joinedload(TrainingSession.report_card),
                        joinedload(TrainingSession.lead),
                    )
                    .filter(TrainingSession.user_id == uid)
                    .filter(TrainingSession.status != "abandoned")
                    .filter(
                        or_(
                            TrainingSession.status != "in_progress",
                            TrainingSession.duration_seconds > 0,
                        )
                    )
                    .order_by(
                        TrainingSession.started_at.desc(),
                        TrainingSession.created_at.desc(),
                    )
                )
                if limit is not None and limit > 0:
                    q = q.limit(limit)
                sessions = q.all()

                rows = []
                for s in sessions:
                    if not is_visible_practice_session(
                        status=s.status,
                        duration_seconds=s.duration_seconds,
                        has_score=bool(
                            (s.scores and s.scores.overall_score is not None)
                            or (
                                getattr(s, "report_card", None) is not None
                                and s.report_card.overall_score is not None
                            )
                        ),
                    ):
                        continue
                    try:
                        rows.append(self._model_to_response(s))
                    except Exception as row_err:
                        print(f"Error mapping session {getattr(s, 'id', None)}: {row_err}")
                return rows
        except Exception as e:
            print(f"Error fetching sessions for user {user_id}: {e}")
            return []

    def _create_session_sync(
        self, session: TrainingSessionCreate
    ) -> Optional[TrainingSessionResponse]:
        """Insert new training session into database"""
        try:
            with get_db_session() as db:
                meta = session.metadata if session.metadata is not None else {}
                new_session = TrainingSession(
                    user_id=session.user_id,
                    persona_id=session.persona_id,
                    lead_id=session.lead_id,  # Link to lead for practice tracking
                    status="in_progress",
                    session_type="voice",
                    started_at=datetime.utcnow(),
                    created_at=datetime.utcnow(),  # ← EXPLICITLY SET
                    session_metadata=meta if isinstance(meta, dict) else {},
                )
                db.add(new_session)
                db.flush()

                print(
                    f"[DEBUG] Created session with id: {new_session.id}, lead_id: {session.lead_id}, created_at: {new_session.created_at}"
                )
                return self._model_to_response(new_session)
        except Exception as e:
            import traceback

            print(f"[ERROR] Error creating session: {e}")
            traceback.print_exc()
            return None

    def _get_session_by_id_sync(self, session_id: str) -> Optional[TrainingSessionResponse]:
        """Fetch training session by ID from database"""
        try:
            try:
                sid = UUID(str(session_id).strip())
            except ValueError:
                return None
            with get_db_session() as db:
                session = (
                    db.query(TrainingSession)
                    .options(
                        joinedload(TrainingSession.persona),
                        joinedload(TrainingSession.scores),
                        joinedload(TrainingSession.report_card),
                        joinedload(TrainingSession.lead),
                    )
                    .filter(TrainingSession.id == sid)
                    .first()
                )

                if session:
                    return self._model_to_response(session)
                return None
        except Exception as e:
            print(f"Error fetching session {session_id}: {e}")
            return None

    def _update_session_status_sync(
        self,
        session_id: str,
        status: str,
        completed_at: Optional[datetime] = None,
        duration_seconds: Optional[int] = None,
    ) -> bool:
        """Update training session status"""
        try:
            try:
                sid = UUID(str(session_id).strip())
            except ValueError:
                return False
            with get_db_session() as db:
                session = db.query(TrainingSession).filter(TrainingSession.id == sid).first()

                if not session:
                    return False

                session.status = status
                if completed_at:
                    session.completed_at = completed_at
                if duration_seconds is not None:
                    session.duration_seconds = duration_seconds

                return True
        except Exception as e:
            print(f"Error updating session status: {e}")
            return False

    def _complete_session_sync(
        self, session_id: str, duration_seconds: Optional[int] = None
    ) -> bool:
        """Update training session status to completed. Does not resurrect abandoned rows."""
        try:
            try:
                sid = UUID(str(session_id).strip())
            except ValueError:
                return False
            with get_db_session() as db:
                session = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
                if not session:
                    return False
                if str(session.status or "").lower() == "abandoned":
                    return True
                session.status = "completed"
                session.completed_at = datetime.utcnow()
                if duration_seconds is not None:
                    session.duration_seconds = duration_seconds
                return True
        except Exception as e:
            print(f"Error completing session: {e}")
            return False

    def _abandon_session_sync(self, session_id: str) -> bool:
        """Mark a never-finished session abandoned so it does not appear as practice history."""
        try:
            try:
                sid = UUID(str(session_id).strip())
            except ValueError:
                return False
            with get_db_session() as db:
                session = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
                if not session:
                    return False
                status = str(session.status or "").lower()
                if status != "in_progress":
                    return True
                session.status = "abandoned"
                return True
        except Exception as e:
            print(f"Error abandoning session: {e}")
            return False

    def _get_session_transcript_sync(self, session_id: str) -> Optional[dict]:
        """
        Get all transcript entries for a session.

        Returns transcript in format expected by grading engine:
        {
            "transcript": [
                {"role": "user", "content": "...", "timestamp": "..."},
                {"role": "assistant", "content": "...", "timestamp": "..."},
            ]
        }
        """
        try:
            from app.models import SessionTranscript

            try:
                sid = UUID(str(session_id).strip())
            except ValueError:
                return None

            with get_db_session() as db:
                entries = (
                    db.query(SessionTranscript)
                    .filter(SessionTranscript.session_id == sid)
                    .order_by(SessionTranscript.timestamp.asc())
                    .all()
                )

                if entries:
                    # Convert to grading-compatible format
                    transcript = []
                    for entry in entries:
                        speaker = str(entry.speaker or "").strip().lower()
                        role = "user" if speaker in ("user", "rep", "salesrep") else "assistant"
                        text = (entry.message or "").strip()
                        if not text:
                            continue
                        transcript.append(
                            {
                                "role": role,
                                "speaker": "user" if role == "user" else "ai",
                                "content": text,
                                "message": text,
                                "text": text,
                                "timestamp": (
                                    entry.timestamp.isoformat() if entry.timestamp else None
                                ),
                            }
                        )

                    return {
                        "session_id": session_id,
                        "transcript": transcript,
                        "entry_count": len(entries),
                    }
                return None
        except Exception as e:
            print(f"Error fetching transcript: {e}")
            return None

    # Async entry points. The API runs one uvicorn worker; sync SQLAlchemy work on the
    # event loop stalls every other request, so each call runs in the threadpool.

    async def get_all_sessions(self) -> List[TrainingSessionResponse]:
        return await run_in_threadpool(self._get_all_sessions_sync)

    async def get_sessions_by_user(
        self, user_id: str, limit: Optional[int] = None
    ) -> List[TrainingSessionResponse]:
        return await run_in_threadpool(self._get_sessions_by_user_sync, user_id, limit)

    async def create_session(
        self, session: TrainingSessionCreate
    ) -> Optional[TrainingSessionResponse]:
        return await run_in_threadpool(self._create_session_sync, session)

    async def get_session_by_id(self, session_id: str) -> Optional[TrainingSessionResponse]:
        return await run_in_threadpool(self._get_session_by_id_sync, session_id)

    async def update_session_status(
        self,
        session_id: str,
        status: str,
        completed_at: Optional[datetime] = None,
        duration_seconds: Optional[int] = None,
    ) -> bool:
        return await run_in_threadpool(
            self._update_session_status_sync, session_id, status, completed_at, duration_seconds
        )

    async def complete_session(
        self, session_id: str, duration_seconds: Optional[int] = None
    ) -> bool:
        return await run_in_threadpool(self._complete_session_sync, session_id, duration_seconds)

    async def abandon_session(self, session_id: str) -> bool:
        return await run_in_threadpool(self._abandon_session_sync, session_id)

    async def get_session_transcript(self, session_id: str) -> Optional[dict]:
        return await run_in_threadpool(self._get_session_transcript_sync, session_id)
