"""Email and mobile verification for the public practice call."""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
import secrets
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

CODE_TTL_SECONDS = 600
SESSION_TTL_SECONDS = 45 * 60
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ContactError(ValueError):
    """Visitor sent an email or mobile number we cannot verify."""


def normalize_email(raw: str) -> str:
    email = (raw or "").strip().lower()
    if not _EMAIL_RE.match(email) or len(email) > 254:
        raise ContactError("Enter a valid email address.")
    return email


def normalize_email_optional(raw: str | None) -> str:
    """Empty when omitted; otherwise same rules as normalize_email."""
    text = (raw or "").strip()
    if not text:
        return ""
    return normalize_email(text)


def normalize_phone(raw: str) -> str:
    """US 10-digit numbers become +1. Anything else must already include a country code."""
    text = (raw or "").strip()
    if not text:
        raise ContactError("Enter a mobile number.")
    if text.startswith("+"):
        digits = "+" + re.sub(r"\D", "", text)
    else:
        only = re.sub(r"\D", "", text)
        if len(only) == 10:
            digits = "+1" + only
        elif len(only) == 11 and only.startswith("1"):
            digits = "+" + only
        else:
            digits = ""
    if not re.fullmatch(r"\+[1-9]\d{7,14}", digits or ""):
        raise ContactError(
            "Enter a valid mobile number, including the country code if it is outside the US."
        )
    return digits


def new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def _pepper() -> str:
    secret = (settings.SUPABASE_JWT_SECRET or "").strip()
    if secret:
        return secret
    if settings.DEBUG:
        return "dev-landing-voice-pepper"
    raise RuntimeError("SUPABASE_JWT_SECRET is required to store practice verification codes")


def hash_secret(lead_id: str, purpose: str, value: str) -> str:
    material = f"{_pepper()}:{lead_id}:{purpose}:{value}".encode()
    return hashlib.sha256(material).hexdigest()


def secrets_match(expected_hash: str | None, actual_hash: str) -> bool:
    if not expected_hash:
        return False
    return hmac.compare_digest(expected_hash, actual_hash)


async def phone_from_firebase_token(id_token: str) -> str:
    """Return the E.164 number Firebase proved with this sign-in token."""
    token = (id_token or "").strip()
    api_key = (getattr(settings, "FIREBASE_WEB_API_KEY", "") or "").strip()
    if not token or not api_key:
        logger.warning(
            "Firebase phone check skipped token_present=%s FIREBASE_WEB_API_KEY_present=%s",
            bool(token),
            bool(api_key),
        )
        raise ContactError("Phone verification is not configured.")
    try:
        import httpx

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
                params={"key": api_key},
                json={"idToken": token},
            )
    except Exception:
        logger.exception("Firebase phone token lookup failed")
        raise ContactError("The mobile code could not be checked. Enter it again.") from None
    if response.status_code != 200:
        logger.warning(
            "Firebase phone token rejected status=%s body=%s",
            response.status_code,
            response.text[:500],
        )
        raise ContactError("The mobile code doesn't match.")
    users = (response.json() or {}).get("users") or []
    phone = ""
    if users and isinstance(users[0], dict):
        phone = str(users[0].get("phoneNumber") or "")
    if not phone:
        logger.warning("Firebase token valid but no phoneNumber on user users=%s", len(users))
        raise ContactError("The mobile code doesn't match.")
    logger.info("Firebase phone token ok phone=%s…%s", phone[:3], phone[-2:])
    return phone


def send_verification_email(to_email: str, code: str) -> Optional[str]:
    """None when Resend accepted the message. Otherwise a short failure reason."""
    from app.services.email_service import send_practice_verification_email

    return send_practice_verification_email(to_email=to_email, code=code)


def _textbelt_key() -> str:
    """Textbelt's public key sends one SMS per day. A project key lifts that cap."""
    return (getattr(settings, "TEXTBELT_API_KEY", "") or "").strip() or "textbelt"


async def send_verification_sms(phone_e164: str, code: str) -> Optional[str]:
    """None when Textbelt accepted the message. Otherwise a short failure reason."""
    body = f"Your SalesNest practice code is {code}. It expires in 10 minutes."
    key = _textbelt_key()
    try:
        import httpx

        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                "https://textbelt.com/text",
                data={"phone": phone_e164, "message": body, "key": key},
            )
            response.raise_for_status()
            payload = response.json()
    except Exception:
        logger.exception("Practice verification SMS failed to %s", phone_e164)
        return "sms_failed"
    if payload.get("success") is True:
        logger.info(
            "Practice verification SMS sent to %s (quota remaining %s)",
            phone_e164,
            payload.get("quotaRemaining"),
        )
        return None
    error = str(payload.get("error") or "sms_failed")
    logger.warning("Practice verification SMS rejected for %s: %s", phone_e164, error)
    lowered = error.lower()
    if "quota" in lowered:
        return "sms_quota"
    if "disabled for this country" in lowered:
        return "sms_country_blocked"
    return "sms_failed"
