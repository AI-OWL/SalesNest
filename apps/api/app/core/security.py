"""
Encryption and decryption utilities for storing OAuth tokens and API keys.

Used by CRM integrations, workspace connectors, and any feature that persists
third-party credentials in the database.
"""

import json
import logging
from typing import Optional

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

logger = logging.getLogger(__name__)


def get_fernet() -> Optional[Fernet]:
    """Return a Fernet cipher using ``CREDENTIALS_ENCRYPTION_KEY``, or None if unset."""
    key = getattr(settings, "CREDENTIALS_ENCRYPTION_KEY", None)
    if not key:
        logger.warning(
            "CREDENTIALS_ENCRYPTION_KEY not configured - credentials will not be encrypted"
        )
        return None
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception as e:
        logger.error("Invalid encryption key: %s", e)
        return None


def encrypt_credentials(credentials_dict: dict) -> Optional[str]:
    """Encrypt a credentials dict to a base64-encoded string for DB storage."""
    fernet = get_fernet()
    if not fernet:
        logger.warning("Storing credentials without encryption!")
        return json.dumps(credentials_dict)

    try:
        json_bytes = json.dumps(credentials_dict).encode("utf-8")
        encrypted_bytes = fernet.encrypt(json_bytes)
        return encrypted_bytes.decode("utf-8")
    except Exception as e:
        logger.error("Failed to encrypt credentials: %s", e)
        return None


def decrypt_credentials(encrypted_text: str) -> Optional[dict]:
    """Decrypt a stored credential string back to a dict."""
    if not encrypted_text:
        return None

    fernet = get_fernet()
    if fernet:
        try:
            encrypted_bytes = encrypted_text.encode("utf-8")
            decrypted = fernet.decrypt(encrypted_bytes)
            return json.loads(decrypted.decode("utf-8"))
        except InvalidToken:
            pass
        except Exception as e:
            logger.error("Failed to decrypt credentials: %s", e)
            return None

    try:
        return json.loads(encrypted_text)
    except Exception as e:
        logger.error("Failed to parse credentials: %s", e)
        return None


def generate_encryption_key() -> str:
    """Generate a new Fernet key for ``CREDENTIALS_ENCRYPTION_KEY``."""
    return Fernet.generate_key().decode("utf-8")
