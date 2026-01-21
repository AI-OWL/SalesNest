"""
Authentication API Routes
"""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException

from app.config import settings
from app.database import get_db_session, get_supabase
from app.models import Lead, Profile

from .dto import AuthResponse, SignInRequest, SignUpRequest
from .rbac import UserRole

logger = logging.getLogger(__name__)
router = APIRouter()

# Mock user for local development (bypasses Supabase auth)
DEV_USER_ID = "00000000-0000-0000-0000-000000000001"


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


class MockUser:
    """Mock user object for local development"""

    def __init__(self):
        self.id = DEV_USER_ID
        self.email = "dev@localhost"
        self.user_metadata = {"full_name": "Dev User"}


async def get_token(authorization: Optional[str] = Header(None, alias="Authorization")) -> str:
    """
    Dependency to extract JWT token from Authorization header.
    In local mode, accepts any token or no token.
    """
    if settings.DB_MODE == "local":
        return "dev-token"

    if not authorization:
        logger.warning("[Auth] Missing authorization header")
        raise HTTPException(status_code=401, detail="Missing authorization header")

    try:
        scheme, token = authorization.split(" ", 1)
        if scheme.lower() != "bearer":
            logger.warning(f"[Auth] Invalid authentication scheme: {scheme}")
            raise HTTPException(status_code=401, detail="Invalid authentication scheme")

        # Debug logging
        logger.info(f"[Auth] Token received: {token[:20]}... (length: {len(token)})")
        return token
    except ValueError as e:
        logger.warning(
            f"[Auth] Invalid authorization header format: {authorization[:50] if authorization else 'None'}"
        )
        raise HTTPException(status_code=401, detail="Invalid authorization header format")


async def get_current_user(authorization: Optional[str] = Header(None, alias="Authorization")):
    """
    Dependency to get current authenticated user from JWT token.
    In local mode, returns a mock dev user (bypasses auth).
    """
    # Local mode: bypass auth, return mock user
    if settings.DB_MODE == "local":
        return MockUser()

    # Supabase mode: validate JWT token
    token = await get_token(authorization)

    from supabase import Client

    from app.database import get_supabase_admin

    # Debug: log token info
    logger.info(f"[Auth] Token length: {len(token) if token else 0}")
    logger.info(f"[Auth] Token starts with: {token[:20] if token else 'None'}...")

    # Use admin client (service role key) to validate user tokens
    supabase_admin: Client = get_supabase_admin()
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Supabase admin client not configured")

    try:
        user_response = supabase_admin.auth.get_user(token)
        if not user_response.user:
            raise HTTPException(status_code=401, detail="Invalid token")
        logger.info(f"[Auth] User validated: {user_response.user.id}")
        return user_response.user
    except Exception as e:
        logger.error(f"[Auth] Validation failed: {str(e)}")
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")


@router.post("/signup", response_model=AuthResponse)
async def sign_up(request: SignUpRequest):
    """Register a new user. In local mode, returns mock auth response."""
    # Local mode: return mock response
    if settings.DB_MODE == "local":
        user_id = DEV_USER_ID
        # Initialize gamification for new user (local mode)
        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(user_id)  # This will create user_gamification record
        except Exception as e:
            logger.warning(f"Failed to initialize gamification for new user (local mode): {e}")

        return AuthResponse(
            access_token="dev-token",
            user={
                "id": user_id,
                "email": request.email,
                "full_name": request.full_name,
                "role": UserRole.SUPERADMIN.value,
            },
        )

    # Supabase mode: real signup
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

        # Create profile with default SALESREP role
        from app.database import get_db_session
        from app.models import Profile

        try:
            with get_db_session() as db:
                # Convert user_id to UUID
                user_uuid = UUID(str(user_id)) if isinstance(user_id, str) else user_id
                # Check if profile already exists
                existing_profile = db.query(Profile).filter(Profile.id == user_uuid).first()
                if not existing_profile:
                    profile = Profile(
                        id=user_uuid,
                        email=response.user.email,
                        full_name=request.full_name,
                        role=UserRole.SALESREP.value,  # Default role for new users
                    )
                    db.add(profile)
                    db.flush()
                    logger.info(
                        f"Created profile for new user {user_id} with role {UserRole.SALESREP.value}"
                    )
        except Exception as e:
            logger.error(f"Error creating profile for user {user_id}: {e}")
            # Continue even if profile creation fails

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

        # Get user role for response
        user_role = UserRole.SALESREP.value
        try:
            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == user_id).first()
                if profile:
                    user_role = profile.role or UserRole.SALESREP.value
        except Exception:
            pass

        return AuthResponse(
            access_token=response.session.access_token if response.session else "",
            user={
                "id": user_id,
                "email": response.user.email,
                "full_name": request.full_name,
                "role": user_role,
            },
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/signin", response_model=AuthResponse)
async def sign_in(request: SignInRequest):
    """Sign in existing user. In local mode, returns mock auth response."""
    # Local mode: return mock response
    if settings.DB_MODE == "local":
        user_id = DEV_USER_ID
        # Award gamification XP on login (local mode)
        try:
            from app.features.gamification.engine import GamificationEngine

            engine = GamificationEngine()
            engine.register_login(user_id)
        except Exception as e:
            logger.warning(f"Failed to register gamification login (local mode): {e}")

        return AuthResponse(
            access_token="dev-token",
            user={"id": user_id, "email": request.email, "role": UserRole.SUPERADMIN.value},
        )

    # Supabase mode: real signin
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        response = supabase.auth.sign_in_with_password(
            {"email": request.email, "password": request.password}
        )

        if not response.user or not response.session:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        user_id = response.user.id

        # Get user role from profile
        from app.database import get_db_session
        from app.models import Profile

        user_role = UserRole.SALESREP.value
        try:
            with get_db_session() as db:
                # Convert user_id to UUID
                user_uuid = UUID(str(user_id)) if isinstance(user_id, str) else user_id
                profile = db.query(Profile).filter(Profile.id == user_uuid).first()
                if profile:
                    user_role = profile.role or UserRole.SALESREP.value
                else:
                    # Create profile if it doesn't exist (backward compatibility)
                    profile = Profile(
                        id=user_uuid,
                        email=response.user.email,
                        role=UserRole.SALESREP.value,
                    )
                    db.add(profile)
                    db.flush()
                    logger.info(f"Created profile for existing user {user_id} with default role")
        except Exception as e:
            logger.error(f"Error fetching/creating profile for user {user_id}: {e}")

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
            user={"id": user_id, "email": response.user.email, "role": user_role},
        )
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/signout")
async def sign_out(user=Depends(get_current_user)):
    """Sign out current user"""
    # Local mode: just return success
    if settings.DB_MODE == "local":
        return {"message": "Signed out successfully"}

    # Supabase mode: real signout
    from supabase import Client

    supabase: Client = get_supabase()

    try:
        supabase.auth.sign_out()
        return {"message": "Signed out successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/me")
async def get_me(user=Depends(get_current_user)):
    """Get current user profile"""
    # Ensure user has a default lead (creates John Doe if no leads exist)
    ensure_default_lead_exists(str(user.id))

    # Local mode: return mock profile
    if settings.DB_MODE == "local":
        return {
            "id": user.id,
            "email": user.email,
            "profile": {
                "id": user.id,
                "full_name": "Dev User",
                "role": UserRole.SUPERADMIN.value,
            },
            "role": UserRole.SUPERADMIN.value,
        }

    # Supabase mode: fetch real profile
    from app.database import get_db_session
    from app.models import Profile

    try:
        with get_db_session() as db:
            # Convert user.id to UUID (handle both string and UUID types)
            user_uuid = UUID(str(user.id)) if isinstance(user.id, str) else user.id
            profile = db.query(Profile).filter(Profile.id == user_uuid).first()
            if profile:
                return {
                    "id": user.id,
                    "email": user.email,
                    "profile": {
                        "id": str(profile.id),
                        "full_name": profile.full_name,
                        "role": profile.role or UserRole.SALESREP.value,
                        "email": profile.email,
                    },
                    "role": profile.role or UserRole.SALESREP.value,
                }
            else:
                # Create default profile if missing
                profile = Profile(
                    id=user.id,
                    email=user.email,
                    role=UserRole.SALESREP.value,
                )
                db.add(profile)
                db.flush()
                return {
                    "id": user.id,
                    "email": user.email,
                    "profile": {
                        "id": str(profile.id),
                        "full_name": profile.full_name,
                        "role": profile.role,
                        "email": profile.email,
                    },
                    "role": profile.role,
                }
    except Exception as e:
        logger.error(f"Error fetching profile for user {user.id}: {e}")
        return {
            "id": user.id,
            "email": user.email,
            "profile": None,
            "role": UserRole.SALESREP.value,
        }
