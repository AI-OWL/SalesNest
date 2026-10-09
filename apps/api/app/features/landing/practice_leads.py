"""Persist public practice-call leads and the verification session that unlocks the line."""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.features.landing.practice_catalog import find_domain, public_catalog, slugify
from app.features.landing.practice_gate import (
    CODE_TTL_SECONDS,
    SESSION_TTL_SECONDS,
    ContactError,
    hash_secret,
    new_code,
    new_session_token,
    normalize_email,
    normalize_phone,
    phone_from_firebase_token,
    secrets_match,
    send_verification_email,
)
from app.features.landing.scenario_writer import public_scenario, write_scenarios

logger = logging.getLogger(__name__)

MAX_SENDS_PER_HOUR = 5
MAX_VERIFY_ATTEMPTS = 5
MAX_RESENDS = 5
RESEND_COOLDOWN_SECONDS = 20

_SCHEMA_READY = False

_DDL = """
CREATE TABLE IF NOT EXISTS public.landing_voice_leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    phone_e164 text NOT NULL,
    domain_id text NOT NULL,
    domain_label text NOT NULL,
    scenario_id text NOT NULL,
    scenario_label text NOT NULL,
    persona_id text NOT NULL,
    buyer_name text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    email_code_hash text,
    phone_code_hash text,
    code_expires_at timestamptz,
    verify_attempts integer NOT NULL DEFAULT 0,
    resend_count integer NOT NULL DEFAULT 0,
    last_code_sent_at timestamptz,
    email_verified_at timestamptz,
    phone_verified_at timestamptz,
    verified_at timestamptz,
    session_token_hash text,
    session_expires_at timestamptz,
    captured_at timestamptz NOT NULL DEFAULT now(),
    call_started_at timestamptz,
    call_ended_at timestamptz,
    email_delivered boolean NOT NULL DEFAULT false,
    sms_delivered boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
)
"""

_INDEXES = (
    "CREATE INDEX IF NOT EXISTS landing_voice_leads_captured_idx ON public.landing_voice_leads (captured_at DESC)",
    "CREATE INDEX IF NOT EXISTS landing_voice_leads_email_idx ON public.landing_voice_leads (email)",
    "CREATE INDEX IF NOT EXISTS landing_voice_leads_phone_idx ON public.landing_voice_leads (phone_e164)",
    "CREATE INDEX IF NOT EXISTS landing_voice_leads_session_idx ON public.landing_voice_leads (session_token_hash)",
)

_VOICE_COLUMNS = (
    "ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS buyer_title text",
    "ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS buyer_gender text",
    "ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS opening_line text",
    "ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS fallback_line text",
    "ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS system_prompt text",
)

_DRAFTS_DDL = """
CREATE TABLE IF NOT EXISTS public.landing_voice_scenario_drafts (
    id uuid PRIMARY KEY,
    domain_id text NOT NULL,
    domain_label text NOT NULL,
    scenarios jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
)
"""


def ensure_schema(db: Session) -> None:
    global _SCHEMA_READY
    if _SCHEMA_READY:
        return
    db.execute(text(_DDL))
    for statement in _INDEXES:
        db.execute(text(statement))
    for statement in _VOICE_COLUMNS:
        db.execute(text(statement))
    db.execute(text(_DRAFTS_DDL))
    db.commit()
    _SCHEMA_READY = True


def _open() -> Session:
    db = SessionLocal()
    try:
        ensure_schema(db)
    except Exception:
        db.close()
        raise
    return db


def _iso(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
    return str(value)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


async def _deliver_email(email: str, email_code: str) -> tuple[bool, Optional[str]]:
    """Email uses the existing Resend mailer. The mobile code is sent by Firebase in the browser."""
    import asyncio

    email_error = await asyncio.to_thread(send_verification_email, email, email_code)
    if email_error == "email_sender_unverified":
        note = (
            "The text code is on the way. The practice email could not be sent from SalesNest yet."
        )
    elif email_error:
        note = "We could not email a code. Check the address, or resend."
    else:
        note = None
    return email_error is None, note


def _mark_delivery(lead_id: str, email_delivered: bool, sms_delivered: bool) -> None:
    db = _open()
    try:
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET email_delivered = :email_delivered,
                       sms_delivered = :sms_delivered,
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                """
            ),
            {
                "id": lead_id,
                "email_delivered": email_delivered,
                "sms_delivered": sms_delivered,
            },
        )
        db.commit()
    finally:
        db.close()


def _recent_send_count(db: Session, column: str, value: str) -> int:
    if column not in {"email", "phone_e164"}:
        raise ValueError(column)
    row = (
        db.execute(
            text(
                f"""
            SELECT count(*) AS n
              FROM public.landing_voice_leads
             WHERE {column} = :value
               AND created_at > now() - interval '1 hour'
            """
            ),
            {"value": value},
        )
        .mappings()
        .first()
    )
    return int(row["n"] if row else 0)


def _insert_lead(
    db: Session,
    *,
    lead_id: str,
    email: str,
    phone: str,
    domain_id: str,
    domain_label: str,
    scenario_id: str,
    scenario_label: str,
    buyer_name: str,
    buyer_title: str,
    buyer_gender: str,
    opening_line: str,
    fallback_line: str,
    system_prompt: str,
    email_hash: str,
    phone_hash: str,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO public.landing_voice_leads (
                id, email, phone_e164, domain_id, domain_label, scenario_id, scenario_label,
                persona_id, buyer_name, buyer_title, buyer_gender, opening_line, fallback_line,
                system_prompt, status, email_code_hash, phone_code_hash,
                code_expires_at, last_code_sent_at, captured_at, created_at, updated_at
            ) VALUES (
                CAST(:id AS uuid), :email, :phone, :domain_id, :domain_label, :scenario_id, :scenario_label,
                :scenario_id, :buyer_name, :buyer_title, :buyer_gender, :opening_line, :fallback_line,
                :system_prompt, 'pending', :email_hash, :phone_hash,
                now() + (:ttl * interval '1 second'), now(), now(), now(), now()
            )
            """
        ),
        {
            "id": lead_id,
            "email": email,
            "phone": phone,
            "domain_id": domain_id,
            "domain_label": domain_label,
            "scenario_id": scenario_id,
            "scenario_label": scenario_label,
            "buyer_name": buyer_name,
            "buyer_title": buyer_title,
            "buyer_gender": buyer_gender,
            "opening_line": opening_line,
            "fallback_line": fallback_line,
            "system_prompt": system_prompt,
            "email_hash": email_hash,
            "phone_hash": phone_hash,
            "ttl": CODE_TTL_SECONDS,
        },
    )
    db.commit()


def _gate_payload(
    lead_id: str,
    email: str,
    phone: str,
    email_delivered: bool,
    sms_delivered: bool,
    note: Optional[str],
    preview: Optional[dict],
) -> dict:
    return {
        "lead_id": lead_id,
        "email": email,
        "phone_e164": phone,
        "expires_in_seconds": CODE_TTL_SECONDS,
        "email_delivered": email_delivered,
        "sms_delivered": sms_delivered,
        "phone_channel": "firebase",
        "delivery_note": note,
        "preview": preview,
    }


def resolve_domain_choice(domain_id: str | None, domain_name: str | None) -> tuple[str, str]:
    found = find_domain(domain_id or "")
    if found:
        return found
    name = re.sub(r"\s+", " ", (domain_name or "").strip())
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 &/'.,+-]{1,59}", name):
        raise HTTPException(
            status_code=400,
            detail="Enter an industry name using letters and numbers, like Commercial insurance.",
        )
    return slugify(name), name


async def create_scenario_draft(*, domain_id: str | None, domain_name: str | None) -> dict:
    resolved_id, label = resolve_domain_choice(domain_id, domain_name)
    scenarios = await write_scenarios(label)
    draft_id = str(uuid4())
    db = _open()
    try:
        db.execute(
            text(
                """
                INSERT INTO public.landing_voice_scenario_drafts (id, domain_id, domain_label, scenarios)
                VALUES (CAST(:id AS uuid), :domain_id, :domain_label, CAST(:scenarios AS jsonb))
                """
            ),
            {
                "id": draft_id,
                "domain_id": resolved_id,
                "domain_label": label,
                "scenarios": json.dumps(scenarios),
            },
        )
        db.commit()
    finally:
        db.close()
    return {
        "draft_id": draft_id,
        "domain_id": resolved_id,
        "domain_label": label,
        "scenarios": [public_scenario(item) for item in scenarios],
    }


def _scenario_from_draft(db: Session, draft_id: str, scenario_id: str) -> dict | None:
    row = (
        db.execute(
            text(
                """
            SELECT domain_id, domain_label, scenarios
              FROM public.landing_voice_scenario_drafts
             WHERE id = CAST(:id AS uuid)
               AND created_at > now() - interval '6 hours'
            """
            ),
            {"id": draft_id},
        )
        .mappings()
        .first()
    )
    if not row:
        return None
    scenarios = row["scenarios"]
    if isinstance(scenarios, str):
        scenarios = json.loads(scenarios)
    if not isinstance(scenarios, list):
        return None
    chosen = next((item for item in scenarios if item.get("id") == scenario_id), None)
    if not chosen:
        return None
    return {
        "domain_id": row["domain_id"],
        "domain_label": row["domain_label"],
        **chosen,
    }


async def start_verification(*, email: str, phone: str, draft_id: str, scenario_id: str) -> dict:
    try:
        normalized_email = normalize_email(email)
        normalized_phone = normalize_phone(phone)
    except ContactError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    lead_id = str(uuid4())
    email_code = new_code()
    phone_code = new_code()
    db = _open()
    try:
        scenario = _scenario_from_draft(db, draft_id, scenario_id)
        if not scenario:
            raise HTTPException(status_code=400, detail="Choose a domain and one of its scenarios.")
        if _recent_send_count(db, "email", normalized_email) >= MAX_SENDS_PER_HOUR:
            raise HTTPException(
                status_code=429, detail="Too many codes sent to that email. Try again in an hour."
            )
        if _recent_send_count(db, "phone_e164", normalized_phone) >= MAX_SENDS_PER_HOUR:
            raise HTTPException(
                status_code=429,
                detail="Too many codes sent to that mobile number. Try again in an hour.",
            )
        _insert_lead(
            db,
            lead_id=lead_id,
            email=normalized_email,
            phone=normalized_phone,
            domain_id=scenario["domain_id"],
            domain_label=scenario["domain_label"],
            scenario_id=scenario["id"],
            scenario_label=scenario["label"],
            buyer_name=scenario["buyer_name"],
            buyer_title=scenario.get("buyer_title") or "",
            buyer_gender=scenario.get("gender") or "female",
            opening_line=scenario["opening"],
            fallback_line=scenario.get("fallback") or scenario["opening"],
            system_prompt=scenario["system_prompt"],
            email_hash=hash_secret(lead_id, "email", email_code),
            phone_hash=hash_secret(lead_id, "phone", phone_code),
        )
    finally:
        db.close()

    email_delivered, note = await _deliver_email(normalized_email, email_code)
    sms_delivered = False
    preview = None
    _mark_delivery(lead_id, email_delivered, sms_delivered)
    logger.info(
        "practice lead captured id=%s domain=%s scenario=%s email_delivered=%s sms_delivered=%s",
        lead_id,
        scenario["domain_id"],
        scenario["id"],
        email_delivered,
        sms_delivered,
    )
    return _gate_payload(
        lead_id, normalized_email, normalized_phone, email_delivered, sms_delivered, note, preview
    )


def _load_lead(db: Session, lead_id: str) -> Optional[dict]:
    return (
        db.execute(
            text("SELECT * FROM public.landing_voice_leads WHERE id = CAST(:id AS uuid)"),
            {"id": lead_id},
        )
        .mappings()
        .first()
    )


async def resend_codes(lead_id: str) -> dict:
    db = _open()
    try:
        lead = _load_lead(db, lead_id)
        if not lead:
            raise HTTPException(
                status_code=404, detail="Start again with your email and mobile number."
            )
        if lead["verified_at"] is not None:
            raise HTTPException(
                status_code=400, detail="This contact is already verified. Start the practice call."
            )
        if int(lead["resend_count"] or 0) >= MAX_RESENDS:
            raise HTTPException(
                status_code=429, detail="Code limit reached. Start again in a little while."
            )
        sent_at = _aware(lead["last_code_sent_at"])
        if sent_at and datetime.now(timezone.utc) - sent_at < timedelta(
            seconds=RESEND_COOLDOWN_SECONDS
        ):
            raise HTTPException(
                status_code=429, detail="Wait a few seconds before resending the codes."
            )
        email_code = new_code()
        phone_code = new_code()
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET email_code_hash = :email_hash,
                       phone_code_hash = :phone_hash,
                       code_expires_at = now() + (:ttl * interval '1 second'),
                       verify_attempts = 0,
                       resend_count = resend_count + 1,
                       last_code_sent_at = now(),
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                """
            ),
            {
                "id": lead_id,
                "email_hash": hash_secret(lead_id, "email", email_code),
                "phone_hash": hash_secret(lead_id, "phone", phone_code),
                "ttl": CODE_TTL_SECONDS,
            },
        )
        db.commit()
        email = lead["email"]
        phone = lead["phone_e164"]
    finally:
        db.close()

    email_delivered, note = await _deliver_email(email, email_code)
    _mark_delivery(lead_id, email_delivered, False)
    return _gate_payload(lead_id, email, phone, email_delivered, False, note, None)


def _bump_verify_attempt(lead_id: str) -> None:
    db = _open()
    try:
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET verify_attempts = verify_attempts + 1,
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                """
            ),
            {"id": lead_id},
        )
        db.commit()
    finally:
        db.close()


async def verify_codes(*, lead_id: str, email_code: str, firebase_id_token: str = "") -> dict:
    db = _open()
    try:
        lead = _load_lead(db, lead_id)
        if not lead:
            raise HTTPException(
                status_code=404, detail="Start again with your email and mobile number."
            )
        if lead["verified_at"] is not None:
            raise HTTPException(
                status_code=400,
                detail="Already verified. Start the practice call from this browser.",
            )
        expires = _aware(lead["code_expires_at"])
        if expires is None or expires <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=400, detail="Those codes expired. Resend them and try again."
            )
        if int(lead["verify_attempts"] or 0) >= MAX_VERIFY_ATTEMPTS:
            raise HTTPException(
                status_code=429, detail="Too many attempts. Resend the codes and try again."
            )

        email_ok = secrets_match(
            lead["email_code_hash"],
            hash_secret(lead_id, "email", (email_code or "").strip()),
        )
        if not email_ok:
            db.execute(
                text(
                    """
                    UPDATE public.landing_voice_leads
                       SET verify_attempts = verify_attempts + 1,
                           updated_at = now()
                     WHERE id = CAST(:id AS uuid)
                    """
                ),
                {"id": lead_id},
            )
            db.commit()
            raise HTTPException(status_code=400, detail="The email code doesn't match.")
        expected_phone = lead["phone_e164"]
        scenario_id = lead["scenario_id"]
        buyer_name = lead["buyer_name"]
    finally:
        db.close()

    if not (firebase_id_token or "").strip():
        return {"verified": False, "email_ok": True}

    try:
        confirmed_phone = await phone_from_firebase_token(firebase_id_token)
        confirmed_phone = normalize_phone(confirmed_phone)
    except ContactError as exc:
        _bump_verify_attempt(lead_id)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if confirmed_phone != expected_phone:
        logger.warning(
            "Practice phone mismatch lead=%s firebase=%s…%s expected=%s…%s",
            lead_id,
            confirmed_phone[:3],
            confirmed_phone[-2:],
            expected_phone[:3],
            expected_phone[-2:],
        )
        _bump_verify_attempt(lead_id)
        raise HTTPException(status_code=400, detail="That text was for a different mobile number.")

    token = new_session_token()
    db = _open()
    try:
        lead = _load_lead(db, lead_id)
        if not lead or lead["verified_at"] is not None:
            raise HTTPException(
                status_code=400,
                detail="Already verified. Start the practice call from this browser.",
            )
        if not secrets_match(
            lead["email_code_hash"], hash_secret(lead_id, "email", (email_code or "").strip())
        ):
            raise HTTPException(status_code=400, detail="The email code doesn't match.")
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET email_code_hash = NULL,
                       phone_code_hash = NULL,
                       email_verified_at = now(),
                       phone_verified_at = now(),
                       sms_delivered = true,
                       verified_at = now(),
                       status = 'verified',
                       session_token_hash = :token_hash,
                       session_expires_at = now() + (:ttl * interval '1 second'),
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                """
            ),
            {
                "id": lead_id,
                "token_hash": hash_secret("session", "token", token),
                "ttl": SESSION_TTL_SECONDS,
            },
        )
        db.commit()
        return {
            "verified": True,
            "session_token": token,
            "expires_in_seconds": SESSION_TTL_SECONDS,
            "scenario_id": scenario_id,
            "buyer_name": buyer_name,
        }
    finally:
        db.close()


def _lead_for_token(token: str) -> dict:
    cleaned = (token or "").strip()
    if not cleaned:
        raise HTTPException(
            status_code=401,
            detail="Verify your email and mobile number before starting a practice call.",
        )
    db = _open()
    try:
        row = (
            db.execute(
                text(
                    """
                SELECT id::text AS id, scenario_id, buyer_name, buyer_gender,
                       opening_line, fallback_line, system_prompt, session_expires_at
                  FROM public.landing_voice_leads
                 WHERE session_token_hash = :token_hash
                   AND verified_at IS NOT NULL
                   AND session_expires_at > now()
                """
                ),
                {"token_hash": hash_secret("session", "token", cleaned)},
            )
            .mappings()
            .first()
        )
    finally:
        db.close()
    if not row:
        raise HTTPException(
            status_code=401,
            detail="This practice session expired. Verify your email and mobile number again.",
        )
    return dict(row)


def require_call_session(token: str, persona_id: str) -> dict:
    """Reject the practice line unless this token belongs to a verified, unexpired lead."""
    match = _lead_for_token(token)
    expected = (persona_id or "").strip().lower()
    if match["scenario_id"] != expected:
        raise HTTPException(
            status_code=403,
            detail="That buyer is not part of the scenario you verified.",
        )
    return match


def persona_for_call(token: str, persona_id: str) -> dict:
    """Buyer script stored with the verified lead, so the voice matches the chosen scenario."""
    lead = require_call_session(token, persona_id)
    opening = (lead.get("opening_line") or "").strip()
    prompt = (lead.get("system_prompt") or "").strip()
    if not opening or not prompt:
        raise HTTPException(
            status_code=409,
            detail="This scenario has no buyer script. Pick the scenario again.",
        )
    gender = (
        lead.get("buyer_gender") if lead.get("buyer_gender") in ("male", "female") else "female"
    )
    return {
        "id": lead["scenario_id"],
        "name": lead["buyer_name"],
        "gender": gender,
        "opening": opening,
        "fallback": (lead.get("fallback_line") or opening).strip(),
        "system_prompt": prompt,
    }


def mark_call_started(token: str) -> dict:
    lead = _lead_for_token(token)
    db = _open()
    try:
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET call_started_at = COALESCE(call_started_at, now()),
                       call_ended_at = NULL,
                       status = 'in_call',
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                """
            ),
            {"id": lead["id"]},
        )
        db.commit()
    finally:
        db.close()
    return {"ok": True}


def mark_call_ended(token: str) -> dict:
    lead = _lead_for_token(token)
    db = _open()
    try:
        db.execute(
            text(
                """
                UPDATE public.landing_voice_leads
                   SET call_ended_at = now(),
                       status = 'completed',
                       updated_at = now()
                 WHERE id = CAST(:id AS uuid)
                   AND call_started_at IS NOT NULL
                """
            ),
            {"id": lead["id"]},
        )
        db.commit()
    finally:
        db.close()
    return {"ok": True}


def _duration_seconds(started: Any, ended: Any) -> Optional[int]:
    start = _aware(started) if isinstance(started, datetime) else None
    end = _aware(ended) if isinstance(ended, datetime) else None
    if not start or not end:
        return None
    return max(0, int((end - start).total_seconds()))


def _lead_out(row: Any) -> dict:
    now = datetime.now(timezone.utc)
    expires = (
        _aware(row["code_expires_at"]) if isinstance(row["code_expires_at"], datetime) else None
    )
    pending = row["status"] == "pending"
    return {
        "id": str(row["id"]),
        "email": row["email"],
        "phone_e164": row["phone_e164"],
        "domain_id": row["domain_id"],
        "domain_label": row["domain_label"],
        "scenario_id": row["scenario_id"],
        "scenario_label": row["scenario_label"],
        "buyer_name": row["buyer_name"],
        "status": row["status"],
        "code_expired": bool(pending and expires and expires <= now),
        "email_delivered": bool(row["email_delivered"]),
        "sms_delivered": bool(row["sms_delivered"]),
        "captured_at": _iso(row["captured_at"]),
        "email_verified_at": _iso(row["email_verified_at"]),
        "phone_verified_at": _iso(row["phone_verified_at"]),
        "verified_at": _iso(row["verified_at"]),
        "call_started_at": _iso(row["call_started_at"]),
        "call_ended_at": _iso(row["call_ended_at"]),
        "call_duration_seconds": _duration_seconds(row["call_started_at"], row["call_ended_at"]),
        "last_code_sent_at": _iso(row["last_code_sent_at"]),
    }


def list_voice_leads(
    *,
    page: int,
    limit: int,
    domain_id: Optional[str],
    status: Optional[str],
    query: Optional[str],
) -> dict:
    domain = (domain_id or "").strip().lower()
    lead_status = (status or "").strip().lower()
    if lead_status and lead_status not in {"pending", "verified", "in_call", "completed"}:
        lead_status = ""
    raw_query = (query or "").strip()
    escaped_query = (
        raw_query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") if raw_query else ""
    )
    like = f"%{escaped_query}%" if raw_query else ""
    offset = (page - 1) * limit
    params = {
        "domain": domain,
        "status": lead_status,
        "like": like,
        "limit": limit,
        "offset": offset,
    }
    where = """
        WHERE (:domain = '' OR domain_id = :domain)
          AND (:status = '' OR status = :status)
          AND (
                :like = ''
                OR email ILIKE :like ESCAPE '\\'
                OR phone_e164 ILIKE :like ESCAPE '\\'
                OR buyer_name ILIKE :like ESCAPE '\\'
                OR scenario_label ILIKE :like ESCAPE '\\'
                OR domain_label ILIKE :like ESCAPE '\\'
          )
    """
    db = _open()
    try:
        total = (
            db.execute(
                text(f"SELECT count(*) AS n FROM public.landing_voice_leads {where}"),
                params,
            )
            .mappings()
            .first()
        )
        rows = (
            db.execute(
                text(
                    f"""
                SELECT * FROM public.landing_voice_leads
                {where}
                ORDER BY captured_at DESC
                LIMIT :limit OFFSET :offset
                """
                ),
                params,
            )
            .mappings()
            .all()
        )
        summary = (
            db.execute(
                text(
                    """
                SELECT
                    count(*) AS captured,
                    count(*) FILTER (WHERE verified_at IS NOT NULL) AS verified,
                    count(*) FILTER (WHERE call_started_at IS NOT NULL) AS calls_started,
                    count(*) FILTER (WHERE call_ended_at IS NOT NULL) AS calls_completed
                FROM public.landing_voice_leads
                """
                )
            )
            .mappings()
            .first()
        )
    finally:
        db.close()
    summary = summary or {}
    return {
        "items": [_lead_out(row) for row in rows],
        "total": int(total["n"] if total else 0),
        "page": page,
        "limit": limit,
        "summary": {
            "captured": int(summary.get("captured") or 0),
            "verified": int(summary.get("verified") or 0),
            "calls_started": int(summary.get("calls_started") or 0),
            "calls_completed": int(summary.get("calls_completed") or 0),
        },
        "domains": [
            {"id": domain_item["id"], "label": domain_item["label"]}
            for domain_item in public_catalog()["domains"]
        ],
    }
