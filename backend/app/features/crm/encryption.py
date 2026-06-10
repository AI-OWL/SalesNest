"""
Credential Encryption Utilities

Uses Fernet symmetric encryption for storing OAuth tokens and API keys securely.
Credentials are stored as base64-encoded text strings in the database.
"""

import base64
import json
import logging
from typing import Optional

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

logger = logging.getLogger(__name__)


def get_fernet() -> Optional[Fernet]:
    """
    Get Fernet cipher instance using the configured encryption key.

    Returns:
        Fernet instance or None if not configured
    """
    key = getattr(settings, "CREDENTIALS_ENCRYPTION_KEY", None)
    if not key:
        logger.warning(
            "CREDENTIALS_ENCRYPTION_KEY not configured - credentials will not be encrypted"
        )
        return None
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception as e:
        logger.error(f"Invalid encryption key: {e}")
        return None


def encrypt_credentials(credentials_dict: dict) -> Optional[str]:
    """
    Encrypt credentials dictionary to base64-encoded string.

    Args:
        credentials_dict: Dictionary of credentials to encrypt

    Returns:
        Base64-encoded encrypted string or plain JSON if encryption not configured
    """
    fernet = get_fernet()
    if not fernet:
        # Fallback: store as plain JSON (NOT recommended for production)
        logger.warning("Storing credentials without encryption!")
        return json.dumps(credentials_dict)

    try:
        json_bytes = json.dumps(credentials_dict).encode("utf-8")
        encrypted_bytes = fernet.encrypt(json_bytes)
        # Return as base64 string for text column storage
        return encrypted_bytes.decode("utf-8")
    except Exception as e:
        logger.error(f"Failed to encrypt credentials: {e}")
        return None


def decrypt_credentials(encrypted_text: str) -> Optional[dict]:
    """
    Decrypt credentials from base64-encoded string to dictionary.

    Args:
        encrypted_text: Encrypted credential string

    Returns:
        Decrypted dictionary or None on failure
    """
    if not encrypted_text:
        return None

    fernet = get_fernet()

    # Try to decrypt with Fernet
    if fernet:
        try:
            # Fernet tokens are already base64, just encode to bytes
            encrypted_bytes = encrypted_text.encode("utf-8")
            decrypted = fernet.decrypt(encrypted_bytes)
            return json.loads(decrypted.decode("utf-8"))
        except InvalidToken:
            # Might be unencrypted fallback data
            pass
        except Exception as e:
            logger.error(f"Failed to decrypt credentials: {e}")
            return None

    # Fallback: try parsing as plain JSON
    try:
        return json.loads(encrypted_text)
    except Exception as e:
        logger.error(f"Failed to parse credentials: {e}")
        return None


def generate_encryption_key() -> str:
    """
    Generate a new Fernet encryption key.

    Use this to generate a key for CREDENTIALS_ENCRYPTION_KEY.

    Returns:
        Base64-encoded encryption key string
    """
    return Fernet.generate_key().decode("utf-8")
