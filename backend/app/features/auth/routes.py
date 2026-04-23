"""
Authentication API Routes
"""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from jose import JWTError, jwt
from sqlalchemy import text

from app.config import settings
from app.database import get_db_session, get_supabase, get_supabase_admin
from app.models import Lead, Profile

from .dto import AuthResponse, ConvertAnonRequest, SignInRequest, SignUpRequest

logger = logging.getLogger(__name__)
router = APIRouter()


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
            # Check if user has any leads
            existing_lead = db.query(Lead).filter(Lead.user_id == user_id).first()
            if existing_lead:
                return  # User already has leads, nothing to do

            # Create default John Doe lead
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


def profile_to_client_dict(p: Profile) -> dict:
    """
    JSON shape close to PostgREST `profiles` for the web client.
    Preferred over the Supabase JS `from('profiles')` read, which can mirror
    a trigger-inserted row before the API updates role/org.
    """
    return {
        "id": str(p.id),
        "email": p.email,
        "full_name": p.full_name,
        "organization_id": str(p.organization_id) if p.organization_id is not None else None,
        "role": p.role,
        "onboarding_completed": p.onboarding_completed,
        "account_type": p.account_type,
        "onboarding_path": p.onboarding_path,
        "onboarding_data": p.onboarding_data,
        "hatch_required": p.hatch_required,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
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
    except ValueError as e:
        logger.warning(
            f"[Auth] Invalid authorization header format: {authorization[:50] if authorization else 'None'}"
        )
        raise HTTPException(status_code=401, detail="Invalid authorization header format")


async def get_current_user(authorization: Optional[str] = Header(None, alias="Authorization")):
    """
    Dependency to get current authenticated user from JWT token.
    Decodes the JWT locally using the Supabase JWT secret (no network call).
    """
    token = await get_token(authorization)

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
async def sign_up(request: SignUpRequest):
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

        # Initialize gamification for new user (automatic)
        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(
                user_id
            )  # This will create user_gamification record and award first login XP
            logger.info(f"Gamification initialized for new user {user_id}")
        except Exception as e:
            # Don't fail signup if gamification fails, just log it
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
async def sign_in(request: SignInRequest):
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

        # Award gamification XP on login (automatic)
        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(user_id)
            logger.info(f"Gamification login registered for user {user_id}")
        except Exception as e:
            # Don't fail auth if gamification fails, just log it
            logger.warning(f"Failed to register gamification login for user {user_id}: {e}")

        return AuthResponse(
            access_token=response.session.access_token,
            user={"id": user_id, "email": response.user.email},
        )
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/signout")
async def sign_out(user=Depends(get_current_user)):
    """Sign out current user"""
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        supabase.auth.sign_out()
        return {"message": "Signed out successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/me")
async def get_me(user=Depends(get_current_user)):
    """Get current user profile. Reads from SQLAlchemy (source of truth); creates if missing."""
    from supabase import Client

    user_id = str(user.id)
    profile_data: Optional[dict] = None

    # Serialize while the session is open — Profile expires on commit/close; lazy loads
    # after detach cause DetachedInstanceError on GET /api/auth/me.
    with get_db_session() as db:
        row = db.query(Profile).filter(Profile.id == user_id).first()
        if row:
            profile_data = profile_to_client_dict(row)

    if profile_data is None:
        supabase: Client = get_supabase()
        if supabase:
            try:
                pr = supabase.table("profiles").select("*").eq("id", user_id).single().execute()
                profile_data = pr.data if pr.data else None
            except Exception:
                profile_data = None
        if not profile_data:
            try:
                with get_db_session() as db:
                    existing = db.query(Profile).filter(Profile.id == user_id).first()
                    if not existing:
                        full_name = getattr(user, "full_name", None) or user.email or "User"
                        new_profile = Profile(
                            id=user_id,
                            email=user.email or "",
                            full_name=full_name,
                            role="owner",
                            organization_id=None,
                        )
                        db.add(new_profile)
                        db.flush()
                        logger.info(f"[Auth] Created profile for user {user_id} (e.g. OAuth / missing row)")
                    row2 = db.query(Profile).filter(Profile.id == user_id).first()
                    if row2:
                        profile_data = profile_to_client_dict(row2)
            except Exception as e:
                logger.warning(f"[Auth] Could not create profile for {user_id}: {e}")

    ensure_default_lead_exists(user_id)

    return {
        "id": user.id,
        "email": user.email,
        "profile": profile_data,
    }


@router.post("/convert-anonymous")
async def convert_anonymous(request: ConvertAnonRequest, user=Depends(get_current_user)):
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
        # Use admin API to update user — bypasses email confirmation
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

    # Create or fix profile: Supabase may have inserted a trigger row (salesrep + placeholder org)
    # before this handler runs, so we always set owner role.
    # organization_id is intentionally NOT set here — it is assigned later during
    # complete_individual / complete_team. Setting it to None here would violate the
    # NOT NULL constraint if the column is still constrained, and would wipe any
    # placeholder the trigger assigned.
    try:
        with get_db_session() as db:
            existing = db.query(Profile).filter(Profile.id == user_id).first()
            if not existing:
                db.add(
                    Profile(
                        id=user_id,
                        email=request.email,
                        full_name=request.full_name,
                        role="owner",
                        # organization_id intentionally omitted — assigned at onboarding completion
                    )
                )
                logger.info(f"[Auth] Created profile for converted user {user_id}")
            else:
                # Only update safe fields — never touch organization_id here
                existing.email = request.email
                existing.full_name = request.full_name
                existing.role = "owner"
                logger.info(f"[Auth] Reset profile to team-owner signup defaults for {user_id}")
            db.flush()
    except Exception as e:
        logger.error(f"[Auth] Failed to create/update profile for user {user_id}: {e}")
        # Don't fail the conversion if profile update fails

    return {"success": True, "user_id": user_id}


@router.get("/my-permissions")
async def get_my_permissions(user=Depends(get_current_user)):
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

        # Normalize role (handle legacy 'superadmin' -> 'owner')
        role = profile.role.lower() if profile.role else "salesrep"
        if role == "superadmin":
            role = "owner"

        # Query permissions for this role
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
    Used by the forgot-password flow to show "no account" and prompt signup.
    No auth required. Returns { "exists": true/false }.
    Uses auth.users (Supabase) when in supabase mode so result matches who can actually log in.
    """
    if not email or not email.strip():
        return {"exists": False}
    email_clean = email.strip().lower()
    try:
        with get_db_session() as db:
            if settings.DB_MODE == "supabase":
                try:
                    # Source of truth for "can log in" is auth.users
                    row = db.execute(
                        text("SELECT 1 FROM auth.users WHERE LOWER(email) = :email LIMIT 1"),
                        {"email": email_clean},
                    ).fetchone()
                    return {"exists": row is not None}
                except Exception as auth_err:
                    logger.warning(
                        f"[Auth] check-email auth.users query failed: {auth_err}, falling back to profiles"
                    )
            # Local mode or fallback: check profiles
            profile = db.query(Profile).filter(Profile.email.ilike(email_clean)).first()
            return {"exists": profile is not None}
    except Exception as e:
        logger.warning(f"[Auth] check-email failed: {e}")
        return {"exists": False}


@router.post("/register")
async def register_user(request: ConvertAnonRequest):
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

    # A Supabase DB trigger may have already inserted a profile row when auth.users
    # was created. We only update fields that are safe to set without an org yet.
    # organization_id is intentionally NOT set here — it is assigned later during
    # complete_individual / complete_team. Setting it to None here would violate the
    # NOT NULL constraint if the column is still constrained, and would wipe any
    # placeholder the trigger assigned.
    try:
        with get_db_session() as db:
            existing = db.query(Profile).filter(Profile.id == user_id).first()
            if not existing:
                db.add(
                    Profile(
                        id=user_id,
                        email=request.email,
                        full_name=request.full_name,
                        role="owner",
                        # organization_id intentionally omitted — assigned at onboarding completion
                    )
                )
                logger.info(f"[Auth] Created profile for user {user_id}")
            else:
                # Trigger already created the row — only update safe fields,
                # never set organization_id=None (violates NOT NULL / wipes trigger value)
                existing.email = request.email
                existing.full_name = request.full_name
                existing.role = "owner"
                logger.info(f"[Auth] Updated trigger-created profile for {user_id}")
            db.flush()
    except Exception as e:
        logger.error(f"[Auth] Failed to create/update profile for user {user_id}: {e}")
        # Don't fail registration if profile step fails — org is assigned at onboarding completion

    return {"success": True, "user_id": user_id}