from __future__ import annotations

import secrets
import string
from typing import Optional
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.logging_bridge import get_logger
from app.features.platform_ops.models.profile import Profile
from app.features.platform_ops.services.supabase_client import get_supabase_client

logger = get_logger(__name__)


def generate_password(length: int = 14) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%&*"
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(length))
        if (
            any(c.islower() for c in password)
            and any(c.isupper() for c in password)
            and any(c.isdigit() for c in password)
        ):
            return password


def create_auth_user(email: str, password: str, full_name: str) -> UUID:
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured")

    response = client.auth.admin.create_user(
        {
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"full_name": full_name},
        }
    )

    if response.user is None:
        raise RuntimeError("Failed to create auth user")

    return UUID(str(response.user.id))


def get_auth_user_id_by_email(email: str) -> Optional[UUID]:
    client = get_supabase_client()
    if client is None:
        return None

    normalized = email.strip().lower()
    page = 1
    while True:
        response = client.auth.admin.list_users(page=page, per_page=200)
        users = getattr(response, "users", None) or []
        if not users:
            return None

        for user in users:
            user_email = (getattr(user, "email", None) or "").strip().lower()
            if user_email == normalized and getattr(user, "id", None):
                return UUID(str(user.id))

        if len(users) < 200:
            return None
        page += 1


async def get_auth_user_id_by_email_db(db: AsyncSession, email: str) -> Optional[UUID]:
    normalized = email.strip().lower()

    result = await db.execute(
        text("SELECT id FROM auth.users WHERE lower(email) = :email LIMIT 1"),
        {"email": normalized},
    )
    row = result.first()
    if row:
        return UUID(str(row[0]))

    profile_result = await db.execute(
        select(Profile.id).where(func.lower(Profile.email) == normalized).limit(1)
    )
    profile_id = profile_result.scalar_one_or_none()
    if profile_id:
        return profile_id

    return None


async def _resolve_existing_auth_user_id(
    db: AsyncSession,
    email: str,
) -> Optional[UUID]:
    existing_id = get_auth_user_id_by_email(email)
    if existing_id:
        return existing_id
    return await get_auth_user_id_by_email_db(db, email)


async def get_or_create_auth_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    full_name: str,
) -> UUID:
    existing_id = await _resolve_existing_auth_user_id(db, email)
    if existing_id:
        update_auth_user(existing_id, password=password, full_name=full_name)
        return existing_id

    try:
        return create_auth_user(email, password, full_name)
    except Exception as exc:
        message = str(exc).lower()
        if "already" in message or "registered" in message or "exists" in message:
            existing_id = await _resolve_existing_auth_user_id(db, email)
            if existing_id:
                update_auth_user(existing_id, password=password, full_name=full_name)
                return existing_id
        raise


def update_auth_user_password(user_id: UUID, password: str) -> None:
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured")

    client.auth.admin.update_user_by_id(str(user_id), {"password": password})


def update_auth_user(
    user_id: UUID,
    *,
    email: Optional[str] = None,
    full_name: Optional[str] = None,
    password: Optional[str] = None,
) -> None:
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured")

    attributes: dict = {}
    if email is not None:
        attributes["email"] = email
    if password is not None:
        attributes["password"] = password
    if full_name is not None:
        attributes["user_metadata"] = {"full_name": full_name}

    if attributes:
        client.auth.admin.update_user_by_id(str(user_id), attributes)


def delete_auth_user(user_id: UUID) -> None:
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured")

    client.auth.admin.delete_user(str(user_id))


def set_auth_user_banned(user_id: UUID, banned: bool) -> None:
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured")

    client.auth.admin.update_user_by_id(
        str(user_id),
        {"ban_duration": "876000h" if banned else "none"},
    )
