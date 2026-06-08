"""
Token decryption and OAuth refresh helpers for stored integration credentials.
"""

from __future__ import annotations

from typing import Any, Optional

from app.core.security import decrypt_credentials, encrypt_credentials


def load_token_payload(encrypted: str) -> Optional[dict[str, Any]]:
    """Decrypt a stored OAuth token blob from the database."""
    return decrypt_credentials(encrypted)


def store_token_payload(payload: dict[str, Any]) -> Optional[str]:
    """Encrypt an OAuth token payload for database persistence."""
    return encrypt_credentials(payload)
