"""Training Hub practice-call recordings and objection replay.

The browser mixes the rep's microphone and the AI customer into one audio file
and uploads it after hang-up. Local API runs keep bytes on disk. The GCP backend
(gcpdev us-east4) stores them in the private salesnest-dev-training-recordings
bucket; the VM service account is the only reader and writer.

Clip times come from the voice worker's per-turn wall-clock times
(``started_at_ms`` / ``ended_at_ms`` on session_transcripts.metadata) minus the
moment the browser started recording (``recording_started_at_ms`` on the session).
Older calls without per-turn times get an estimate spread over the recording length.
"""

from __future__ import annotations

import json
import logging
import re
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import text

from app.database import get_db_session
from app.features.deal_feed.media import on_gcp_vm
from app.models import SessionScore, TrainingSession
from app.models.profiles import Profile
from app.models.session_transcripts import SessionTranscript

logger = logging.getLogger(__name__)

# Matches infrastructure/gcpdev/us-east4/services/backend (environment = dev).
RECORDINGS_GCS_BUCKET = "salesnest-dev-training-recordings"
MAX_RECORDING_BYTES = 80 * 1024 * 1024
LOCAL_RECORDINGS_PATH = Path(__file__).resolve().parents[3] / "storage" / "training-recordings"

_EXT = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
}
_CONTENT_TYPE = {ext: ct for ct, ext in _EXT.items()}
_WORD = re.compile(r"[a-z0-9']+")
_PRE_ROLL_MS = 600
_POST_ROLL_MS = 400
_MIN_TURN_MS = 700


class RecordingError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def content_type_base(content_type: Optional[str]) -> str:
    return (content_type or "").split(";", 1)[0].strip().lower()


def extension_for(content_type: Optional[str]) -> str:
    ext = _EXT.get(content_type_base(content_type))
    if ext is None:
        raise RecordingError(415, "Upload the call as WebM, Ogg, MP4, MP3, or WAV audio.")
    return ext


def resolve_recording_store(configured_bucket: str, on_gcp: bool) -> tuple[str, str]:
    """Pick the GCP bucket or local disk."""
    configured = (configured_bucket or "").strip()
    if configured:
        return "gcs", configured
    if on_gcp:
        return "gcs", RECORDINGS_GCS_BUCKET
    return "local", ""


class RecordingStore:
    """Stores practice-call audio on disk or in Cloud Storage."""

    def __init__(self) -> None:
        self._choice: tuple[str, str] | None = None

    def _store(self) -> tuple[str, str]:
        if self._choice is None:
            from app.core.config import settings

            self._choice = resolve_recording_store(settings.GCS_RECORDINGS_BUCKET, on_gcp_vm())
        return self._choice

    def save(self, key: str, data: bytes, content_type: str) -> None:
        kind, bucket = self._store()
        if kind == "local":
            path = LOCAL_RECORDINGS_PATH / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            return
        try:
            from google.cloud import storage

            blob = storage.Client().bucket(bucket).blob(key)
            blob.upload_from_string(data, content_type=content_type)
        except Exception as exc:
            logger.exception("training_recording.upload_failed bucket=%s key=%s", bucket, key)
            raise RecordingError(502, "The recording could not be saved.") from exc

    def read(self, key: str) -> Optional[bytes]:
        kind, bucket = self._store()
        if kind == "local":
            path = LOCAL_RECORDINGS_PATH / key
            return path.read_bytes() if path.is_file() else None
        try:
            from google.cloud import storage

            blob = storage.Client().bucket(bucket).blob(key)
            if not blob.exists():
                return None
            return blob.download_as_bytes()
        except Exception:
            logger.exception("training_recording.read_failed bucket=%s key=%s", bucket, key)
            return None


recording_store = RecordingStore()


# ── Session access + metadata ─────────────────────────────────────────────────


@dataclass
class RecordingSession:
    session_id: UUID
    owner_id: UUID
    owner_org_id: Optional[UUID]
    metadata: dict[str, Any]
    duration_seconds: int


def load_recording_session(session_id: str) -> Optional[RecordingSession]:
    try:
        sid = UUID(str(session_id).strip())
    except ValueError:
        return None
    with get_db_session() as db:
        row = (
            db.query(
                TrainingSession.id,
                TrainingSession.user_id,
                TrainingSession.session_metadata,
                TrainingSession.duration_seconds,
                Profile.organization_id,
            )
            .outerjoin(Profile, Profile.id == TrainingSession.user_id)
            .filter(TrainingSession.id == sid)
            .first()
        )
    if not row:
        return None
    meta = row[2] if isinstance(row[2], dict) else {}
    return RecordingSession(
        session_id=row[0],
        owner_id=row[1],
        owner_org_id=row[4],
        metadata=meta,
        duration_seconds=int(row[3] or 0),
    )


def can_listen(
    *,
    viewer_id: UUID,
    viewer_is_admin: bool,
    viewer_org_ids: set[UUID],
    session: RecordingSession,
) -> bool:
    """The rep who made the call, or an admin/owner of the rep's dealership."""
    if viewer_id == session.owner_id:
        return True
    return bool(viewer_is_admin and session.owner_org_id and session.owner_org_id in viewer_org_ids)


def merge_session_metadata_atomic(
    session_id: UUID, patch: dict[str, Any], *, only_if_missing: Optional[str] = None
) -> bool:
    """Top-level JSONB merge in one UPDATE so concurrent metadata writers are not clobbered."""
    sql = (
        "UPDATE training_sessions "
        "SET metadata = COALESCE(metadata, '{}'::jsonb) || CAST(:patch AS jsonb), "
        "updated_at = now() "
        "WHERE id = :sid"
    )
    params: dict[str, Any] = {"patch": json.dumps(patch), "sid": str(session_id)}
    if only_if_missing:
        sql += " AND (metadata IS NULL OR metadata->>:missing_key IS NULL)"
        params["missing_key"] = only_if_missing
    with get_db_session() as db:
        result = db.execute(text(sql), params)
        return bool(result.rowcount)


def mark_recording_started(session_id: UUID) -> int:
    """Server-clock anchor for the recording's 0:00. First call wins (reconnects keep it)."""
    now_ms = int(time.time() * 1000)
    merge_session_metadata_atomic(
        session_id,
        {"recording_started_at_ms": now_ms},
        only_if_missing="recording_started_at_ms",
    )
    return now_ms


def save_recording(
    session: RecordingSession,
    data: bytes,
    content_type: str,
    *,
    duration_ms: Optional[int],
    client_started_at_ms: Optional[int],
) -> dict[str, Any]:
    if not data:
        raise RecordingError(400, "The recording is empty.")
    if len(data) > MAX_RECORDING_BYTES:
        raise RecordingError(413, "The recording is too large to save.")
    ext = extension_for(content_type)
    key = f"{session.owner_id}/{session.session_id}.{ext}"
    base_type = content_type_base(content_type)
    recording_store.save(key, data, base_type)
    info = {
        "object_key": key,
        "content_type": base_type,
        "size_bytes": len(data),
        "duration_ms": int(duration_ms) if duration_ms and duration_ms > 0 else None,
        "client_started_at_ms": client_started_at_ms,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
    merge_session_metadata_atomic(session.session_id, {"recording": info})
    logger.info(
        "training_recording.saved session_id=%s bytes=%s duration_ms=%s",
        session.session_id,
        len(data),
        info["duration_ms"],
    )
    return info


def recording_info(metadata: dict[str, Any]) -> Optional[dict[str, Any]]:
    info = metadata.get("recording")
    if isinstance(info, dict) and info.get("object_key"):
        return info
    return None


def read_recording_bytes(info: dict[str, Any]) -> Optional[bytes]:
    key = str(info.get("object_key") or "")
    ext = key.rsplit(".", 1)[-1] if "." in key else ""
    if not key or ext not in _CONTENT_TYPE or ".." in key:
        return None
    return recording_store.read(key)


# ── Timeline + replay moments ─────────────────────────────────────────────────


def _int_or_none(raw: Any) -> Optional[int]:
    try:
        value = int(float(raw))
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def _speaking_ms(text_value: str) -> int:
    words = len(_WORD.findall(text_value.lower()))
    return max(_MIN_TURN_MS, int(words * 380))


def build_timeline(
    rows: list[dict[str, Any]],
    *,
    recording_started_at_ms: Optional[int],
    duration_ms: Optional[int],
) -> tuple[list[dict[str, Any]], bool]:
    """Offsets (ms from recording start) per transcript line. Returns (timeline, approximate)."""
    if not rows:
        return [], False

    timed = [r for r in rows if _int_or_none(r.get("started_at_ms"))]
    exact = bool(recording_started_at_ms) and len(timed) * 2 >= len(rows)
    out: list[dict[str, Any]] = []

    if exact:
        prev_start = 0
        prev_end = 0
        for r in rows:
            started = _int_or_none(r.get("started_at_ms"))
            ended = _int_or_none(r.get("ended_at_ms"))
            if started is not None:
                start = started - int(recording_started_at_ms or 0)
            else:
                start = prev_end + 300
            if ended is not None and started is not None and ended >= started:
                end = ended - int(recording_started_at_ms or 0)
            else:
                end = start + _speaking_ms(r["text"])
            start = max(0, start, prev_start)
            end = max(start + 400, end)
            if duration_ms:
                start = min(start, max(0, duration_ms - 400))
                end = min(end, duration_ms)
            out.append({**r, "start_ms": start, "end_ms": end})
            prev_start = start
            prev_end = end
        return out, False

    gap = 600
    spans = [_speaking_ms(r["text"]) for r in rows]
    total = sum(spans) + gap * (len(rows) + 1)
    scale = (duration_ms / total) if duration_ms and total > 0 else 1.0
    cursor = gap * scale
    for r, span in zip(rows, spans):
        start = int(cursor)
        end = int(cursor + span * scale)
        out.append({**r, "start_ms": start, "end_ms": end})
        cursor = end + gap * scale
    return out, True


def _tokens(value: str) -> set[str]:
    return {w for w in _WORD.findall((value or "").lower()) if len(w) > 2}


def _overlap(a: str, b: str) -> float:
    ta, tb = _tokens(a), _tokens(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / min(len(ta), len(tb))


def _best_row(
    timeline: list[dict[str, Any]],
    needle: str,
    speaker: str,
    *,
    before: Optional[int] = None,
    used: Optional[set[int]] = None,
    threshold: float = 0.5,
) -> Optional[int]:
    best_i, best = None, threshold
    for i, row in enumerate(timeline):
        if row["speaker"] != speaker:
            continue
        if before is not None and i >= before:
            break
        if used and i in used:
            continue
        score = _overlap(needle, row["text"])
        if score > best or (best_i is None and score >= threshold):
            best_i, best = i, score
    return best_i


def _prev_ai(timeline: list[dict[str, Any]], index: int) -> Optional[int]:
    for i in range(index - 1, -1, -1):
        if timeline[i]["speaker"] == "ai":
            return i
    return None


def _next_user(timeline: list[dict[str, Any]], index: int) -> Optional[int]:
    for i in range(index + 1, len(timeline)):
        if timeline[i]["speaker"] == "user":
            return i
    return None


def _first_sentence(value: str, limit: int = 90) -> str:
    s = (value or "").strip()
    cut = re.split(r"(?<=[.!?])\s", s, maxsplit=1)[0]
    return cut if len(cut) <= limit else cut[: limit - 1].rstrip() + "…"


def build_replay_moments(
    timeline: list[dict[str, Any]],
    *,
    objections: list[dict[str, Any]],
    coaching: list[dict[str, Any]],
    duration_ms: Optional[int],
) -> list[dict[str, Any]]:
    """Clips the rep can replay: each buyer objection plus the rep's answer, and coached lines."""
    moments: list[dict[str, Any]] = []
    used_user: dict[int, dict[str, Any]] = {}

    def _clip(buyer_i: Optional[int], rep_i: Optional[int]) -> tuple[int, int]:
        first = buyer_i if buyer_i is not None else rep_i
        last = rep_i if rep_i is not None else buyer_i
        assert first is not None and last is not None
        start = max(0, timeline[first]["start_ms"] - _PRE_ROLL_MS)
        end = timeline[last]["end_ms"] + _POST_ROLL_MS
        if duration_ms:
            end = min(end, duration_ms)
        return start, max(end, start + 1000)

    for d in objections:
        if not isinstance(d, dict):
            continue
        objection = str(d.get("objection") or "").strip()
        rep_said = str(d.get("rep_response") or "").strip()
        rep_i = _best_row(timeline, rep_said, "user", used=set(used_user)) if rep_said else None
        buyer_i: Optional[int] = None
        if objection:
            buyer_i = _best_row(timeline, objection, "ai", before=rep_i, threshold=0.34)
        if buyer_i is None and rep_i is not None:
            buyer_i = _prev_ai(timeline, rep_i)
        if rep_i is None and buyer_i is not None:
            rep_i = _next_user(timeline, buyer_i)
        if rep_i is None and buyer_i is None:
            continue
        start, end = _clip(buyer_i, rep_i)
        moment = {
            "kind": "objection",
            "status": "handled" if d.get("overcome") else "missed",
            "title": _first_sentence(objection) or "Buyer objection",
            "buyer_line": timeline[buyer_i]["text"] if buyer_i is not None else None,
            "rep_line": timeline[rep_i]["text"] if rep_i is not None else rep_said or None,
            "why": None,
            "better_line": (str(d.get("better_response") or "").strip() or None),
            "start_ms": start,
            "end_ms": end,
            "rep_start_ms": (
                max(0, timeline[rep_i]["start_ms"] - 300) if rep_i is not None else None
            ),
        }
        moments.append(moment)
        if rep_i is not None:
            used_user[rep_i] = moment

    for c in coaching:
        if not isinstance(c, dict):
            continue
        said = str(c.get("user_said") or "").strip()
        if not said:
            continue
        why = str(c.get("what_was_wrong") or c.get("coaching") or "").strip() or None
        better = str(c.get("better_approach") or "").strip() or None
        rep_i = _best_row(timeline, said, "user")
        if rep_i is None:
            continue
        existing = used_user.get(rep_i)
        if existing is not None:
            existing["why"] = existing["why"] or why
            existing["better_line"] = existing["better_line"] or better
            continue
        buyer_i = _prev_ai(timeline, rep_i)
        start, end = _clip(buyer_i, rep_i)
        moment = {
            "kind": "coaching",
            "status": "missed",
            "title": _first_sentence(why or "") or "Rework this line",
            "buyer_line": timeline[buyer_i]["text"] if buyer_i is not None else None,
            "rep_line": timeline[rep_i]["text"],
            "why": why,
            "better_line": better,
            "start_ms": start,
            "end_ms": end,
            "rep_start_ms": max(0, timeline[rep_i]["start_ms"] - 300),
        }
        moments.append(moment)
        used_user[rep_i] = moment

    moments.sort(key=lambda m: m["start_ms"])
    for i, m in enumerate(moments, start=1):
        m["id"] = f"m{i}"
    return moments


def load_replay(session: RecordingSession) -> dict[str, Any]:
    """Recording info + per-line timeline + objection moments for the player."""
    meta = session.metadata
    info = recording_info(meta)
    if info is None:
        return {"status": "missing", "recording": None, "timeline": [], "moments": []}

    with get_db_session() as db:
        records = (
            db.query(
                SessionTranscript.speaker,
                SessionTranscript.message,
                SessionTranscript.transcript_metadata,
            )
            .filter(SessionTranscript.session_id == session.session_id)
            .order_by(SessionTranscript.timestamp.asc())
            .all()
        )
        feedback = (
            db.query(SessionScore.feedback)
            .filter(SessionScore.session_id == session.session_id)
            .scalar()
        )

    rows: list[dict[str, Any]] = []
    for speaker, message, tmeta in records:
        body = (message or "").strip()
        if not body:
            continue
        sp = str(speaker or "").strip().lower()
        tm = tmeta if isinstance(tmeta, dict) else {}
        rows.append(
            {
                "speaker": "user" if sp in ("user", "rep", "salesrep") else "ai",
                "text": body,
                "started_at_ms": tm.get("started_at_ms"),
                "ended_at_ms": tm.get("ended_at_ms"),
            }
        )

    duration_ms = _int_or_none(info.get("duration_ms"))
    if not duration_ms and session.duration_seconds:
        duration_ms = session.duration_seconds * 1000
    started = _int_or_none(meta.get("recording_started_at_ms")) or _int_or_none(
        info.get("client_started_at_ms")
    )
    timeline, approximate = build_timeline(
        rows, recording_started_at_ms=started, duration_ms=duration_ms
    )

    fb = feedback if isinstance(feedback, dict) else {}
    objections_block = fb.get("objections") if isinstance(fb.get("objections"), dict) else {}
    metrics = fb.get("metrics") if isinstance(fb.get("metrics"), dict) else {}
    moments = build_replay_moments(
        timeline,
        objections=list(objections_block.get("details") or []),
        coaching=list(metrics.get("user_turn_coaching") or []),
        duration_ms=duration_ms,
    )

    return {
        "status": "ready",
        "recording": {
            "content_type": info.get("content_type"),
            "size_bytes": info.get("size_bytes"),
            "duration_ms": duration_ms,
            "uploaded_at": info.get("uploaded_at"),
        },
        "approximate_timing": approximate,
        "scored": bool(fb),
        "timeline": [
            {
                "speaker": r["speaker"],
                "text": r["text"],
                "start_ms": r["start_ms"],
                "end_ms": r["end_ms"],
            }
            for r in timeline
        ],
        "moments": moments,
    }
