"""
Authentication API Routes
"""

import logging
from typing import Any, Optional
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query
from jose import JWTError, jwt
from sqlalchemy import text

from app.config import settings
from app.database import get_db_session, get_supabase, get_supabase_admin
from app.models import Lead, Organization, Profile
from app.services.email_service import send_password_reset_email

from .dev_auth import dev_user_from_token
from .dto import (
    AuthResponse,
    ConvertAnonRequest,
    ForgotPasswordRequest,
    SignInRequest,
    SignUpRequest,
    UpdateMeProfileBody,
)
from .role_model import default_role_for_signup, normalize_role, org_creator_role

logger = logging.getLogger(__name__)
router = APIRouter()

_VALID_TRAINING_DIFFICULTY = frozenset({"beginner", "intermediate", "advanced"})


def _default_training_difficulty_for_client(
    onboarding_data: Any, top_level_fallback: Any = None
) -> Optional[str]:
    od = onboarding_data if isinstance(onboarding_data, dict) else {}
    raw = od.get("default_training_difficulty") or od.get("default_difficulty")
    if isinstance(raw, str) and raw in _VALID_TRAINING_DIFFICULTY:
        return raw
    tl = top_level_fallback
    if isinstance(tl, str) and tl in _VALID_TRAINING_DIFFICULTY:
        return tl
    return None


def _must_change_password_from_onboarding(onboarding_data: Any) -> bool:
    if not isinstance(onboarding_data, dict):
        return False
    return bool(onboarding_data.get("must_change_password"))


def _app_tour_seen_from_onboarding(onboarding_data: Any) -> bool:
    if not isinstance(onboarding_data, dict):
        return False
    return bool(onboarding_data.get("app_tour_seen"))


def _client_profile_extras(onboarding_data: Any, top_level_fallback: Any = None) -> dict:
    dd = _default_training_difficulty_for_client(onboarding_data, top_level_fallback)
    extras: dict = {
        "must_change_password": _must_change_password_from_onboarding(onboarding_data),
        "app_tour_seen": _app_tour_seen_from_onboarding(onboarding_data),
    }
    if dd is not None:
        extras["default_difficulty"] = dd
    return extras


def _slim_profile_for_session(profile: Optional[dict]) -> Optional[dict]:
    """Post-login bootstrap: only fields routing and gates need."""
    if not profile:
        return None
    od = profile.get("onboarding_data")
    slim_od: dict[str, Any] = {}
    if isinstance(od, dict):
        if od.get("must_change_password"):
            slim_od["must_change_password"] = True
        if od.get("dna_review_pending"):
            slim_od["dna_review_pending"] = od["dna_review_pending"]
        if od.get("app_tour_seen"):
            slim_od["app_tour_seen"] = True
    out: dict[str, Any] = {
        "id": profile.get("id"),
        "email": profile.get("email"),
        "full_name": profile.get("full_name") or "",
        "first_name": profile.get("first_name") or "",
        "last_name": profile.get("last_name") or "",
        "organization_id": profile.get("organization_id"),
        "organization_name": profile.get("organization_name") or "",
        "role": profile.get("role"),
        "onboarding_completed": profile.get("onboarding_completed", False),
        "onboarding_path": profile.get("onboarding_path"),
        "created_at": profile.get("created_at"),
        "must_change_password": bool(
            profile.get("must_change_password") or slim_od.get("must_change_password")
        ),
        "app_tour_seen": bool(profile.get("app_tour_seen") or slim_od.get("app_tour_seen")),
    }
    if slim_od:
        out["onboarding_data"] = slim_od
    return out


class JWTUser:
    """Lightweight user object from a locally-decoded JWT."""

    __slots__ = ("id", "email", "full_name")

    def __init__(self, id: str, email: str, full_name: str = ""):
        self.id = id
        self.email = email
        self.full_name = full_name or ""


def ensure_default_lead_exists(user_id: str) -> None:
    """
    Ensure the user has at least the default 'John Doe' lead.
    This is called on first login to give new users something to start with.
    """
    try:
        with get_db_session() as db:
            existing_lead = db.query(Lead).filter(Lead.user_id == user_id).first()
            if existing_lead:
                return

            default_lead = Lead(
                user_id=user_id,
                first_name="John",
                last_name="Doe",
                email="john.doe@example.com",
                phone="+1 (555) 123-4567",
                company_name="Acme Corporation",
                job_title="VP of Sales",
                linkedin_url="https://linkedin.com/in/johndoe",
                source="manual",
                enrichment_status="pending",
            )
            db.add(default_lead)
            logger.info(f"Created default lead for user {user_id}")
    except Exception as e:
        logger.error(f"Error creating default lead for user {user_id}: {e}")


def _organization_name_for_profile(db, organization_id) -> str:
    if db is None or organization_id is None:
        return ""
    org = db.query(Organization).filter(Organization.id == organization_id).first()
    return str(org.name).strip() if org is not None and org.name else ""


def _profile_to_dict_inside_session(p: Profile, db=None) -> dict:
    """
    Extract ALL Profile fields as plain Python primitives while the DB
    session is still open. Must be called before the session closes to
    avoid DetachedInstanceError (SQLAlchemy expires attributes on
    session close / commit).
    """
    from app.features.invitations.invite_auth import names_from_profile

    from .store_access import active_org_id

    first_name, last_name = names_from_profile(p)
    org_id = active_org_id(p, db)
    return {
        "id": str(p.id),
        "email": str(p.email) if p.email is not None else "",
        "full_name": str(p.full_name) if p.full_name is not None else "",
        "first_name": first_name,
        "last_name": last_name,
        "organization_id": str(org_id) if org_id is not None else None,
        "organization_name": _organization_name_for_profile(db, org_id),
        "role": str(p.role) if p.role is not None else "salesrep",
        "onboarding_completed": (
            bool(p.onboarding_completed) if p.onboarding_completed is not None else False
        ),
        "account_type": str(p.account_type) if p.account_type is not None else None,
        "onboarding_path": str(p.onboarding_path) if p.onboarding_path is not None else None,
        "onboarding_data": p.onboarding_data if p.onboarding_data is not None else None,
        "hatch_required": bool(p.hatch_required) if p.hatch_required is not None else False,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def profile_to_client_dict(p) -> dict:
    """
    JSON shape close to PostgREST `profiles` for the web client.
    Accepts either a Profile ORM object (when called from within an open
    session) or a plain dict (when called after the session has closed).
    Preferred over the Supabase JS `from('profiles')` read, which can mirror
    a trigger-inserted row before the API updates role/org.
    """
    if isinstance(p, dict):
        od = p.get("onboarding_data")
        return {
            "id": p.get("id", ""),
            "email": p.get("email", ""),
            "full_name": p.get("full_name", ""),
            "first_name": p.get("first_name", ""),
            "last_name": p.get("last_name", ""),
            "organization_id": p.get("organization_id"),
            "organization_name": p.get("organization_name", ""),
            "role": p.get("role", "salesrep"),
            "onboarding_completed": p.get("onboarding_completed", False),
            "account_type": p.get("account_type"),
            "onboarding_path": p.get("onboarding_path"),
            "onboarding_data": od,
            "hatch_required": p.get("hatch_required", False),
            "created_at": p.get("created_at"),
            "updated_at": p.get("updated_at"),
            **_client_profile_extras(od, p.get("default_difficulty")),
        }
    od = getattr(p, "onboarding_data", None)
    # ORM object path — caller must ensure session is still open
    return {
        "id": str(p.id),
        "email": p.email,
        "full_name": p.full_name,
        "organization_id": str(p.organization_id) if p.organization_id is not None else None,
        "organization_name": "",
        "role": p.role,
        "onboarding_completed": p.onboarding_completed,
        "account_type": p.account_type,
        "onboarding_path": p.onboarding_path,
        "onboarding_data": od,
        "hatch_required": p.hatch_required,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        **_client_profile_extras(od),
    }


async def get_token(authorization: Optional[str] = Header(None, alias="Authorization")) -> str:
    """
    Dependency to extract JWT token from Authorization header.
    """
    if not authorization:
        logger.warning("[Auth] Missing authorization header")
        raise HTTPException(status_code=401, detail="Missing authorization header")

    try:
        scheme, token = authorization.split(" ", 1)
        if scheme.lower() != "bearer":
            logger.warning(f"[Auth] Invalid authentication scheme: {scheme}")
            raise HTTPException(status_code=401, detail="Invalid authentication scheme")
        return token
    except ValueError:
        logger.warning(
            f"[Auth] Invalid authorization header format: {authorization[:50] if authorization else 'None'}"
        )
        raise HTTPException(status_code=401, detail="Invalid authorization header format")


async def get_current_user(authorization: Optional[str] = Header(None, alias="Authorization")):
    """
    Dependency to get current authenticated user from JWT token.
    Decodes the JWT locally using the Supabase JWT secret (no network call).
    In DEBUG mode, accepts the frontend local dev bearer (`dev-token`).
    """
    token = await get_token(authorization)

    dev_user = dev_user_from_token(token)
    if dev_user is not None:
        return dev_user

    jwt_secret = settings.SUPABASE_JWT_SECRET
    if not jwt_secret:
        raise HTTPException(status_code=500, detail="JWT secret not configured")

    try:
        payload = jwt.decode(token, jwt_secret, algorithms=["HS256"], audience="authenticated")
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token: missing sub claim")
        user_meta = payload.get("user_metadata") or {}
        full_name = user_meta.get("full_name") or user_meta.get("name") or ""
        return JWTUser(id=user_id, email=payload.get("email", ""), full_name=full_name)
    except JWTError as e:
        logger.error(f"[Auth] JWT decode failed: {e}")
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@router.post("/signup", response_model=AuthResponse)
def sign_up(request: SignUpRequest):
    """Register a new user."""
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        response = supabase.auth.sign_up(
            {
                "email": request.email,
                "password": request.password,
                "options": {"data": {"full_name": request.full_name}},
            }
        )

        if not response.user:
            raise HTTPException(status_code=400, detail="Sign up failed")

        user_id = response.user.id

        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(user_id)
            logger.info(f"Gamification initialized for new user {user_id}")
        except Exception as e:
            logger.warning(f"Failed to initialize gamification for new user {user_id}: {e}")

        return AuthResponse(
            access_token=response.session.access_token if response.session else "",
            user={
                "id": user_id,
                "email": response.user.email,
                "full_name": request.full_name,
            },
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/signin", response_model=AuthResponse)
def sign_in(request: SignInRequest):
    """Sign in existing user."""
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        response = supabase.auth.sign_in_with_password(
            {"email": request.email, "password": request.password}
        )

        if not response.user or not response.session:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        user_id = response.user.id

        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(user_id)
            logger.info(f"Gamification login registered for user {user_id}")
        except Exception as e:
            logger.warning(f"Failed to register gamification login for user {user_id}: {e}")

        # Invited reps often sign in with the emailed temp password instead of the invite link.
        try:
            from uuid import UUID

            from app.features.invitations.service import auto_accept_pending_email_invite_for_user

            with get_db_session() as db:
                auto_accept_pending_email_invite_for_user(
                    db,
                    UUID(str(user_id)),
                    jwt_email=response.user.email or request.email,
                )
        except Exception as accept_err:
            logger.debug(
                "[Auth] auto-accept pending invite on sign-in failed (non-fatal) for %s: %s",
                user_id,
                accept_err,
            )

        return AuthResponse(
            access_token=response.session.access_token,
            user={"id": user_id, "email": response.user.email},
        )
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/signout")
def sign_out(user=Depends(get_current_user)):
    """Sign out current user"""
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        supabase.auth.sign_out()
        return {"message": "Signed out successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/me")
def get_me(
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
    fields: Optional[str] = Query(
        None,
        description="Comma-separated scopes. Use `session` for post-login bootstrap (smaller payload).",
    ),
):
    """
    Get current user profile. Reads from SQLAlchemy (source of truth).

    KEY FIX: All Profile ORM attribute access happens INSIDE the session
    context manager. We extract primitives to a plain dict before the
    session closes, then pass the dict to profile_to_client_dict.
    This prevents DetachedInstanceError which was causing /api/auth/me
    to return 500 and the frontend to redirect users back to onboarding.
    """
    from supabase import Client

    user_id = str(user.id)
    profile_data: Optional[dict] = None

    # ── Primary path: SQLAlchemy ─────────────────────────────────────────────
    # Extract ALL fields as plain primitives INSIDE the session block.
    # Do NOT pass the ORM object out of the `with` block.
    with get_db_session() as db:
        row = db.query(Profile).filter(Profile.id == user_id).first()
        if row is not None:
            try:
                from app.features.invitations.service import (
                    auto_accept_pending_email_invite_for_user,
                )

                auto_accept_pending_email_invite_for_user(
                    db,
                    row.id,
                    jwt_email=getattr(user, "email", None),
                    jwt_full_name=getattr(user, "full_name", None),
                )
                row = db.query(Profile).filter(Profile.id == user_id).first()
            except Exception as accept_err:
                logger.debug(
                    "[Auth] auto-accept pending invite failed (non-fatal) for %s: %s",
                    user_id,
                    accept_err,
                )
            if row is not None:
                try:
                    from app.features.invitations.service import repair_logged_in_profile

                    repair_logged_in_profile(db, row)
                except Exception as repair_err:
                    logger.debug(
                        "[Auth] profile repair failed (non-fatal) for %s: %s",
                        user_id,
                        repair_err,
                    )
                profile_data = _profile_to_dict_inside_session(row, db)

    # ── Fallback: Supabase direct read ───────────────────────────────────────
    if profile_data is None:
        supabase: Client = get_supabase()
        if supabase:
            try:
                pr = supabase.table("profiles").select("*").eq("id", user_id).single().execute()
                profile_data = pr.data if pr.data else None
            except Exception:
                profile_data = None

    # ── Last resort: create a new profile row ────────────────────────────────
    if profile_data is None:
        try:
            with get_db_session() as db:
                existing = db.query(Profile).filter(Profile.id == user_id).first()
                if not existing:
                    full_name = getattr(user, "full_name", None) or user.email or "User"
                    new_profile = Profile(
                        id=user_id,
                        email=user.email or "",
                        full_name=full_name,
                        role=default_role_for_signup(email=user.email or "", full_name=full_name),
                        organization_id=None,
                    )
                    db.add(new_profile)
                    db.flush()
                    logger.info(f"[Auth] Created profile for user {user_id} (OAuth / missing row)")
                # Re-query and serialize inside the same session
                row2 = db.query(Profile).filter(Profile.id == user_id).first()
                if row2 is not None:
                    profile_data = _profile_to_dict_inside_session(row2, db)
        except Exception as e:
            logger.warning(f"[Auth] Could not create profile for {user_id}: {e}")

    background_tasks.add_task(ensure_default_lead_exists, user_id)

    profile = profile_to_client_dict(profile_data) if profile_data else None
    field_set = {f.strip().lower() for f in (fields or "").split(",") if f.strip()}
    if "session" in field_set:
        profile = _slim_profile_for_session(profile)

    return {
        "id": user.id,
        "email": user.email,
        "profile": profile,
    }


@router.post("/me/complete-password-change")
def complete_password_change(user=Depends(get_current_user)):
    """
    Clear the must_change_password flag after the user sets a new password
    (invite provisioning sets this on first login).
    """
    user_id = str(user.id)
    profile_data_after: Optional[dict] = None

    try:
        with get_db_session() as db:
            row = db.query(Profile).filter(Profile.id == user_id).first()
            if row is None:
                raise HTTPException(status_code=404, detail="Profile not found")

            od = dict(row.onboarding_data) if isinstance(row.onboarding_data, dict) else {}
            od.pop("must_change_password", None)
            row.onboarding_data = od or None

            try:
                from app.features.invitations.service import (
                    auto_accept_pending_email_invite_for_user,
                )

                auto_accept_pending_email_invite_for_user(
                    db,
                    row.id,
                    jwt_email=getattr(user, "email", None),
                    jwt_full_name=getattr(user, "full_name", None),
                )
            except Exception as accept_err:
                logger.debug(
                    "[Auth] auto-accept pending invite after password change failed (non-fatal) for %s: %s",
                    user_id,
                    accept_err,
                )

            db.commit()

            refreshed = db.query(Profile).filter(Profile.id == user_id).first()
            if refreshed is not None:
                profile_data_after = _profile_to_dict_inside_session(refreshed, db)
                try:
                    from app.bootstrap_paths import ensure_hatch_importable

                    ensure_hatch_importable()
                    from hatch.notifications.admin_inbox import notify_admin_password_changed

                    notify_admin_password_changed(db, profile=refreshed)
                    db.commit()
                except Exception as notify_err:
                    logger.debug(
                        "[Auth] password-change notify failed (non-fatal) for %s: %s",
                        user_id,
                        notify_err,
                    )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[Auth] complete_password_change failed for {user_id}: {e}")
        raise HTTPException(status_code=400, detail="Could not update profile")

    supabase_admin = get_supabase_admin()
    if supabase_admin:
        try:
            user_resp = supabase_admin.auth.admin.get_user_by_id(user_id)
            meta = dict(getattr(user_resp.user, "user_metadata", None) or {})
            meta.pop("must_change_password", None)
            meta["must_change_password"] = False
            supabase_admin.auth.admin.update_user_by_id(
                user_id,
                {"user_metadata": meta},
            )
        except Exception as e:
            logger.warning(
                f"[Auth] complete_password_change: auth metadata sync failed for {user_id}: {e}"
            )

    return {
        "profile": profile_to_client_dict(profile_data_after) if profile_data_after else None,
    }


@router.post("/me/app-tour-seen")
def mark_app_tour_seen(user=Depends(get_current_user)):
    """Record that the in-app product tour was shown (or skipped). First join only."""
    user_id = str(user.id)
    profile_data_after: Optional[dict] = None
    try:
        with get_db_session() as db:
            row = db.query(Profile).filter(Profile.id == user_id).first()
            if row is None:
                raise HTTPException(status_code=404, detail="Profile not found")
            od: dict[str, Any] = (
                dict(row.onboarding_data) if isinstance(row.onboarding_data, dict) else {}
            )
            od["app_tour_seen"] = True
            row.onboarding_data = od
            from sqlalchemy.orm.attributes import flag_modified

            flag_modified(row, "onboarding_data")
            db.commit()
        with get_db_session() as db:
            refreshed = db.query(Profile).filter(Profile.id == user_id).first()
            if refreshed is not None:
                profile_data_after = _profile_to_dict_inside_session(refreshed, db)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[Auth] mark_app_tour_seen failed for {user_id}: {e}")
        raise HTTPException(status_code=400, detail="Could not update tour status")
    return {
        "ok": True,
        "profile": profile_to_client_dict(profile_data_after) if profile_data_after else None,
    }


@router.patch("/me/profile")
def patch_me_profile(body: UpdateMeProfileBody, user=Depends(get_current_user)):
    """
    Update the signed-in user's `profiles` row (SQLAlchemy source of truth).
    Mirrors onboarding fields under `onboarding_data` JSONB and optionally
    syncs display name into Supabase auth metadata when admin is configured.
    """
    user_id = str(user.id)
    full_name = body.full_name

    profile_data_after: Optional[dict] = None
    try:
        with get_db_session() as db:
            row = db.query(Profile).filter(Profile.id == user_id).first()
            if row is None:
                row = Profile(
                    id=user_id,
                    email=(user.email or "")[:255],
                    full_name=full_name[:500],
                    role="salesrep",
                    organization_id=None,
                )
                db.add(row)
            else:
                row.full_name = full_name[:500]

            od: dict[str, Any] = (
                dict(row.onboarding_data) if isinstance(row.onboarding_data, dict) else {}
            )
            od["job_title"] = body.job_title[:255]
            od["phone"] = body.phone[:128]
            od["timezone"] = body.timezone[:128]
            od["language"] = body.language[:32] if body.language else "en"
            od["default_training_difficulty"] = body.default_difficulty

            row.onboarding_data = od
            if user.email:
                row.email = user.email[:255]

            db.commit()

        with get_db_session() as db:
            refreshed = db.query(Profile).filter(Profile.id == user_id).first()
            if refreshed is not None:
                profile_data_after = _profile_to_dict_inside_session(refreshed, db)
    except Exception as e:
        logger.error(f"[Auth] patch_me_profile failed for {user_id}: {e}")
        raise HTTPException(status_code=400, detail="Could not update profile")

    supabase_admin = get_supabase_admin()
    if supabase_admin:
        try:
            supabase_admin.auth.admin.update_user_by_id(
                user_id,
                {"user_metadata": {"full_name": full_name}},
            )
        except Exception as e:
            logger.warning(f"[Auth] patch_me_profile: auth metadata sync failed for {user_id}: {e}")

    return {
        "id": user.id,
        "email": user.email,
        "profile": profile_to_client_dict(profile_data_after) if profile_data_after else None,
    }


@router.post("/convert-anonymous")
def convert_anonymous(request: ConvertAnonRequest, user=Depends(get_current_user)):
    """
    Convert an anonymous user to a permanent user.
    Uses the admin API to set email, password, and confirm email in one step
    (bypassing the email confirmation flow).
    """
    user_id = str(user.id)

    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Supabase admin client not configured")

    try:
        supabase_admin.auth.admin.update_user_by_id(
            user_id,
            {
                "email": request.email,
                "password": request.password,
                "email_confirm": True,
                "user_metadata": {"full_name": request.full_name},
            },
        )
        logger.info(f"[Auth] Converted anonymous user {user_id} to permanent user {request.email}")
    except Exception as e:
        logger.error(f"[Auth] Failed to convert anonymous user {user_id}: {e}")
        raise HTTPException(status_code=400, detail=f"Failed to convert user: {str(e)}")

    try:
        with get_db_session() as db:
            existing = db.query(Profile).filter(Profile.id == user_id).first()
            if not existing:
                db.add(
                    Profile(
                        id=user_id,
                        email=request.email,
                        full_name=request.full_name,
                        role=org_creator_role(),
                    )
                )
                logger.info(f"[Auth] Created profile for converted user {user_id}")
            else:
                existing.email = request.email
                existing.full_name = request.full_name
                existing.role = org_creator_role()
                logger.info(f"[Auth] Reset profile to team-owner signup defaults for {user_id}")
            db.flush()
    except Exception as e:
        logger.error(f"[Auth] Failed to create/update profile for user {user_id}: {e}")

    return {"success": True, "user_id": user_id}


@router.get("/my-permissions")
def get_my_permissions(user=Depends(get_current_user)):
    """
    Get the current user's permissions from the RBAC database table.
    Returns a list of permission keys that the user's role has been granted.
    """
    from app.models.rbac_role_permissions import RbacRolePermission

    user_id = str(user.id)

    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        try:
            from app.features.invitations.service import repair_logged_in_profile

            repair_logged_in_profile(db, profile)
        except Exception as repair_err:
            logger.debug(
                "[Auth] permission profile repair failed (non-fatal) for %s: %s",
                user_id,
                repair_err,
            )

        role = normalize_role(profile.role)

        permissions = (
            db.query(RbacRolePermission.permission_key)
            .filter(RbacRolePermission.role == role)
            .all()
        )

        return {
            "role": role,
            "permissions": [p[0] for p in permissions],
        }


@router.get("/check-email")
def check_email(email: Optional[str] = Query(None)):
    """
    Check if an account exists for the given email.
    No auth required. Returns { "exists": true/false }.
    """
    if not email or not email.strip():
        return {"exists": False}
    email_clean = email.strip().lower()
    try:
        with get_db_session() as db:
            if settings.DB_MODE == "supabase":
                try:
                    row = db.execute(
                        text("SELECT 1 FROM auth.users WHERE LOWER(email) = :email LIMIT 1"),
                        {"email": email_clean},
                    ).fetchone()
                    return {"exists": row is not None}
                except Exception as auth_err:
                    logger.warning(
                        f"[Auth] check-email auth.users query failed: {auth_err}, falling back to profiles"
                    )
            profile = db.query(Profile).filter(Profile.email.ilike(email_clean)).first()
            return {"exists": profile is not None}
    except Exception as e:
        logger.warning(f"[Auth] check-email failed: {e}")
        return {"exists": False}


def _auth_user_exists(db, email_clean: str) -> bool:
    """True only when auth.users has a row (required for Supabase recovery links)."""
    try:
        row = db.execute(
            text("SELECT 1 FROM auth.users WHERE LOWER(email) = :email LIMIT 1"),
            {"email": email_clean},
        ).fetchone()
        return row is not None
    except Exception as auth_err:
        logger.warning("[Auth] auth.users lookup failed: %s", auth_err)
        return False


def _recovery_reset_url(supabase_admin, email: str) -> str:
    """Build a SalesNest-only reset URL (no *.supabase.co links in user emails)."""
    base = (settings.FRONTEND_URL or "").strip().rstrip("/")
    if not base:
        raise ValueError("FRONTEND_URL is not configured")

    link_resp = supabase_admin.auth.admin.generate_link(
        {
            "type": "recovery",
            "email": email,
            "options": {"redirect_to": f"{base}/auth/reset-password"},
        }
    )
    props = getattr(link_resp, "properties", None)
    if props is None and isinstance(link_resp, dict):
        props = link_resp.get("properties")
    hashed_token = getattr(props, "hashed_token", None) if props is not None else None
    if not hashed_token and isinstance(props, dict):
        hashed_token = props.get("hashed_token")
    if not hashed_token:
        raise ValueError("Could not create a password reset link")

    query = urlencode({"token_hash": str(hashed_token), "type": "recovery"})
    return f"{base}/auth/reset-password?{query}"


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordRequest):
    """
    Send a SalesNest-branded password reset email via Resend.
    Always returns { "sent": true } for valid emails to avoid account enumeration.
    """
    email_clean = body.email.strip().lower()
    if not email_clean:
        return {"sent": True}

    if not (settings.RESEND_API_KEY or "").strip():
        raise HTTPException(
            status_code=503,
            detail="Password reset email is not configured. Please contact support.",
        )

    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        raise HTTPException(status_code=503, detail="Password reset is not available")

    try:
        with get_db_session() as db:
            if not _auth_user_exists(db, email_clean):
                logger.info("[Auth] forgot-password skipped (no account): %s", email_clean)
                return {"sent": True}

            profile = db.query(Profile).filter(Profile.email.ilike(email_clean)).first()
            recipient_name = (profile.full_name or "").strip() if profile else ""

        reset_url = _recovery_reset_url(supabase_admin, email_clean)
        email_error = send_password_reset_email(
            to_email=email_clean,
            reset_url=reset_url,
            recipient_name=recipient_name,
        )
        if email_error:
            raise HTTPException(status_code=400, detail="Could not send reset email")
        return {"sent": True}
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("[Auth] forgot-password failed for %s: %s", email_clean, e)
        raise HTTPException(status_code=400, detail="Could not send reset email")


@router.post("/register")
def register_user(request: ConvertAnonRequest):
    """
    Create a new user account with email auto-confirmed.
    Uses the admin API so no email confirmation is needed.
    No auth required — used by the onboarding signup step.
    """
    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Supabase admin client not configured")

    try:
        result = supabase_admin.auth.admin.create_user(
            {
                "email": request.email,
                "password": request.password,
                "email_confirm": True,
                "user_metadata": {"full_name": request.full_name},
            }
        )
        user_id = str(result.user.id)
        logger.info(f"[Auth] Created user {user_id} via register endpoint")
    except Exception as e:
        error_msg = str(e)
        logger.error(f"[Auth] Failed to create user: {error_msg}")
        if "already been registered" in error_msg or "duplicate" in error_msg.lower():
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        raise HTTPException(status_code=400, detail=f"Failed to create account: {error_msg}")

    try:
        with get_db_session() as db:
            existing = db.query(Profile).filter(Profile.id == user_id).first()
            if not existing:
                db.add(
                    Profile(
                        id=user_id,
                        email=request.email,
                        full_name=request.full_name,
                        role=org_creator_role(),
                    )
                )
                logger.info(f"[Auth] Created profile for user {user_id}")
            else:
                existing.email = request.email
                existing.full_name = request.full_name
                existing.role = org_creator_role()
                logger.info(f"[Auth] Updated trigger-created profile for {user_id}")
            db.flush()
    except Exception as e:
        logger.error(f"[Auth] Failed to create/update profile for user {user_id}: {e}")

    return {"success": True, "user_id": user_id}
