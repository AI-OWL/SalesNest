"""Parse an uploaded sales-call transcript into rep and customer turns."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

logger = logging.getLogger(__name__)

MIN_WORDS = 40
MAX_CHARS = 400_000
MAX_FILE_BYTES = 10 * 1024 * 1024
_CHUNK_CHARS = 48_000

_REP_ALIASES = {
    "rep",
    "you",
    "me",
    "i",
    "agent",
    "sales",
    "sales rep",
    "salesrep",
    "salesperson",
    "seller",
    "host",
    "caller",
}

_SPEAKER_LINE = re.compile(
    r"^(?:\[\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\]\s*)?" r"([A-Za-z][\w .'\-]{0,48}?):\s+(.+)$"
)
_TIMESTAMP_LINE = re.compile(r"^\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\s+-->\s+\d{1,2}:\d{2}")
_CUE_INDEX = re.compile(r"^\d+$")
_V_TAG = re.compile(r"<v\s+([^>]+)>", re.IGNORECASE)


class TranscriptUploadError(Exception):
    def __init__(self, message: str, *, status_code: int = 400, payload: Optional[dict] = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.payload = payload or {}


@dataclass
class Turn:
    speaker: str
    text: str


@dataclass
class ParsedTranscript:
    turns: list[Turn] = field(default_factory=list)
    speakers: list[str] = field(default_factory=list)
    labeled: bool = False


def extract_upload_text(filename: str, content: bytes, content_type: str) -> str:
    if len(content) > MAX_FILE_BYTES:
        raise TranscriptUploadError("That file is larger than 10 MB. Export a smaller transcript.")
    name = (filename or "").lower()
    ctype = (content_type or "").lower()
    if name.endswith(".pdf") or ctype == "application/pdf":
        from app.features.hatch_admin.doc_extract import extract_text_from_pdf

        text = extract_text_from_pdf(content)
    elif name.endswith(".docx") or "wordprocessingml" in ctype:
        from app.features.hatch_admin.doc_extract import extract_text_from_docx

        text = extract_text_from_docx(content)
    elif name.endswith((".txt", ".vtt", ".srt", ".md")) or ctype.startswith("text/"):
        text = _decode_text(content)
    else:
        text = _decode_text(content)
        if text is None:
            raise TranscriptUploadError("Use a .txt, .vtt, .srt, .pdf, or .docx transcript.")
    cleaned = (text or "").strip()
    if not cleaned:
        raise TranscriptUploadError("We couldn't read any text from that file.")
    return cleaned[:MAX_CHARS]


def _decode_text(content: bytes) -> Optional[str]:
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    return None


def parse_transcript(raw: str) -> ParsedTranscript:
    text = (raw or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if text.startswith("\ufeff"):
        text = text.lstrip("\ufeff")
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS]
    text = _V_TAG.sub(lambda m: f"{m.group(1).strip()}: ", text)

    kept: list[str] = []
    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            kept.append("")
            continue
        upper = stripped.upper()
        if (
            upper == "WEBVTT"
            or upper.startswith("NOTE ")
            or upper.startswith("KIND:")
            or upper.startswith("LANGUAGE:")
        ):
            continue
        if _TIMESTAMP_LINE.match(stripped) or _CUE_INDEX.match(stripped):
            continue
        kept.append(stripped)

    turns: list[Turn] = []
    labeled_hits = 0
    for line in kept:
        if not line:
            continue
        match = _SPEAKER_LINE.match(line)
        speaker = _clean_speaker(match.group(1)) if match else ""
        if match and _plausible_speaker(speaker):
            labeled_hits += 1
            body = match.group(2).strip()
            if turns and turns[-1].speaker == speaker:
                turns[-1].text = f"{turns[-1].text} {body}".strip()
            else:
                turns.append(Turn(speaker=speaker, text=body))
            continue
        if turns:
            turns[-1].text = f"{turns[-1].text} {line}".strip()
        else:
            turns.append(Turn(speaker="", text=line))

    speakers: list[str] = []
    for turn in turns:
        if turn.speaker and turn.speaker not in speakers:
            speakers.append(turn.speaker)
    labeled = len(speakers) >= 2 and labeled_hits >= 2
    if not labeled:
        blob = "\n".join(part for part in kept if part).strip()
        return ParsedTranscript(
            turns=[Turn(speaker="", text=blob)] if blob else [],
            speakers=[],
            labeled=False,
        )
    return ParsedTranscript(turns=turns, speakers=speakers, labeled=True)


def infer_rep_speaker(speakers: list[str]) -> Optional[str]:
    matches = [name for name in speakers if _is_rep_alias(name)]
    if len(matches) == 1:
        return matches[0]
    return None


def preview_transcript(raw: str) -> dict[str, Any]:
    _require_length(raw)
    parsed = parse_transcript(raw)
    speakers = [
        {
            "name": name,
            "turns": sum(1 for turn in parsed.turns if turn.speaker == name),
            "sample": next((turn.text[:180] for turn in parsed.turns if turn.speaker == name), ""),
        }
        for name in parsed.speakers
    ]
    return {
        "format": "speakers" if parsed.labeled else "unlabeled",
        "speakers": speakers,
        "suggested_rep_speaker": infer_rep_speaker(parsed.speakers),
        "turn_count": len(parsed.turns) if parsed.labeled else 0,
        "word_count": len(raw.split()),
        "preview": [
            {"speaker": turn.speaker or "Transcript", "text": turn.text[:240]}
            for turn in (parsed.turns[:6] if parsed.labeled else [])
        ],
    }


async def turns_for_analysis(
    raw: str, rep_speaker: Optional[str]
) -> tuple[list[dict[str, str]], dict[str, Any]]:
    """Return role-tagged turns, or a preview payload when the rep still needs to be chosen."""
    _require_length(raw)
    parsed = parse_transcript(raw)
    preview = preview_transcript(raw)
    if not parsed.labeled:
        diarized = await _diarize(raw)
        return diarized, preview

    chosen = (rep_speaker or "").strip() or infer_rep_speaker(parsed.speakers)
    if not chosen:
        return [], {**preview, "needs_rep_speaker": True}
    matched = _match_speaker(chosen, parsed.speakers)
    if not matched:
        raise TranscriptUploadError(
            "Pick the speaker name that is you.",
            payload={**preview, "needs_rep_speaker": True},
        )
    assigned: list[dict[str, str]] = []
    for turn in parsed.turns:
        text = turn.text.strip()
        if not text:
            continue
        assigned.append(
            {
                "role": "user" if turn.speaker == matched else "assistant",
                "speaker_name": turn.speaker,
                "text": text,
            }
        )
    if not any(turn["role"] == "user" for turn in assigned):
        raise TranscriptUploadError("We couldn't find any lines for the rep in this transcript.")
    if not any(turn["role"] == "assistant" for turn in assigned):
        raise TranscriptUploadError("We couldn't find any customer lines in this transcript.")
    return assigned, preview


def other_speaker_name(turns: list[dict[str, str]], fallback: str) -> str:
    for turn in turns:
        if turn.get("role") == "assistant" and turn.get("speaker_name"):
            return str(turn["speaker_name"])
    return fallback


def persist_uploaded_call(
    *,
    user_id: str,
    turns: list[dict[str, str]],
    title: str,
    customer_name: str,
    organization_id: Optional[str] = None,
) -> str:
    from app.core.database import get_db_session
    from app.models.session_transcripts import SessionTranscript
    from app.models.training_sessions import TrainingSession

    words = sum(len((turn.get("text") or "").split()) for turn in turns)
    duration = max(45, int(words / 2.3))
    now = datetime.now(timezone.utc)
    started = now - timedelta(seconds=duration)
    step = max(1, duration // max(len(turns), 1))
    clean_title = (title or "").strip() or (
        f"Call with {customer_name}"
        if customer_name and customer_name != "Customer"
        else "Uploaded call"
    )

    with get_db_session() as db:
        session = TrainingSession(
            user_id=UUID(str(user_id)),
            persona_id=None,
            status="completed",
            session_type="transcript",
            started_at=started,
            completed_at=now,
            duration_seconds=duration,
            session_metadata={
                "mode": "uploaded_call",
                "flow": "transcript_upload",
                "scenario_title": clean_title,
                "title": clean_title,
                "prospect_name": customer_name or "Customer",
                "source": "transcript_upload",
                "difficulty": "real_call",
                "organization_id": organization_id or None,
            },
        )
        db.add(session)
        db.flush()
        for index, turn in enumerate(turns):
            db.add(
                SessionTranscript(
                    session_id=session.id,
                    speaker="user" if turn.get("role") == "user" else "ai",
                    message=turn["text"],
                    timestamp=started + timedelta(seconds=index * step),
                    transcript_metadata={"speaker_name": turn.get("speaker_name") or ""},
                )
            )
        return str(session.id)


def _require_length(raw: str) -> None:
    text = (raw or "").strip()
    if len(text.split()) < MIN_WORDS:
        raise TranscriptUploadError(
            "Paste or upload a fuller transcript. We need at least a short back-and-forth to review the call."
        )


def _clean_speaker(name: str) -> str:
    return re.sub(r"\s+", " ", (name or "").strip()).strip(" -")


def _plausible_speaker(name: str) -> bool:
    if not name or len(name) > 48:
        return False
    if name.lower() in {"http", "https", "note"}:
        return False
    letters = sum(ch.isalpha() for ch in name)
    return letters >= 1


def _is_rep_alias(name: str) -> bool:
    key = name.strip().lower()
    return key in _REP_ALIASES or key.startswith("rep ") or key.startswith("sales ")


def _match_speaker(chosen: str, speakers: list[str]) -> Optional[str]:
    wanted = chosen.strip().lower()
    for name in speakers:
        if name.lower() == wanted:
            return name
    return None


def _chunks(text: str, size: int) -> list[str]:
    if len(text) <= size:
        return [text]
    parts: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + size)
        if end < len(text):
            break_at = text.rfind("\n", start, end)
            if break_at > start + size // 2:
                end = break_at
        parts.append(text[start:end].strip())
        start = end
    return [part for part in parts if part]


async def _diarize(raw: str) -> list[dict[str, str]]:
    from openai import AsyncOpenAI

    from app.config import settings

    if not (settings.OPENAI_API_KEY or "").strip():
        raise TranscriptUploadError(
            "This transcript has no speaker names. Label each line as You: and Customer:, then try again."
        )
    client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    assigned: list[dict[str, str]] = []
    for chunk in _chunks(raw, _CHUNK_CHARS):
        try:
            response = await client.chat.completions.create(
                model="gpt-5-mini-2025-08-07",
                response_format={"type": "json_object"},
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Split a sales call transcript into speaker turns. "
                            'The sales rep is speaker "rep". The buyer is speaker "customer". '
                            "Keep every spoken word. Do not summarize, skip, or rewrite. "
                            'Return JSON: {"turns":[{"speaker":"rep"|"customer","text":"verbatim"}]}'
                        ),
                    },
                    {"role": "user", "content": chunk},
                ],
            )
            payload = json.loads(response.choices[0].message.content or "{}")
        except Exception as exc:
            logger.warning("transcript_upload.diarize_failed error=%s", exc)
            raise TranscriptUploadError(
                "We couldn't tell who said what. Label lines as You: and Customer: and upload again."
            ) from exc
        for item in payload.get("turns") or []:
            if not isinstance(item, dict):
                continue
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            speaker = str(item.get("speaker") or "").strip().lower()
            is_rep = speaker in {"rep", "sales", "user", "agent", "you"}
            assigned.append(
                {
                    "role": "user" if is_rep else "assistant",
                    "speaker_name": "You" if is_rep else "Customer",
                    "text": text,
                }
            )
    if not assigned:
        raise TranscriptUploadError(
            "We couldn't split this transcript into speakers. Label lines as You: and Customer:."
        )
    source_words = len(raw.split())
    kept_words = sum(len(turn["text"].split()) for turn in assigned)
    if source_words > 80 and kept_words < int(source_words * 0.45):
        raise TranscriptUploadError(
            "We couldn't keep the full transcript while splitting speakers. Label lines as You: and Customer:."
        )
    if not any(turn["role"] == "user" for turn in assigned) or not any(
        turn["role"] == "assistant" for turn in assigned
    ):
        raise TranscriptUploadError(
            "We need both your lines and the customer's lines. Label them as You: and Customer:."
        )
    return assigned
