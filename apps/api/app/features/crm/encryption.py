"""
Backward-compatible shim — credential encryption lives in ``app.core.security``.

Prefer: ``from app.core.security import encrypt_credentials, decrypt_credentials``
"""

from app.core.security import (
    decrypt_credentials,
    encrypt_credentials,
    generate_encryption_key,
    get_fernet,
)

__all__ = [
    "decrypt_credentials",
    "encrypt_credentials",
    "generate_encryption_key",
    "get_fernet",
]
