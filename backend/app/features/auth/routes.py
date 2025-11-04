"""
Authentication API Routes
"""
from fastapi import APIRouter, HTTPException, Depends, Header
from typing import Optional
from supabase import Client
from app.database import get_supabase
from .dto import SignUpRequest, SignInRequest, AuthResponse


router = APIRouter()


async def get_token(authorization: str = Header(None)) -> str:
    """
    Dependency to extract JWT token from Authorization header.
    """
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")

    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer":
            raise HTTPException(status_code=401, detail="Invalid authentication scheme")
        return token
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid authorization header format")


async def get_current_user(authorization: str = Header(None)):
    """
    Dependency to get current authenticated user from JWT token.
    """
    token = await get_token(authorization)

    supabase: Client = get_supabase()
    try:
        user_response = supabase.auth.get_user(token)
        if not user_response.user:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_response.user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")


@router.post("/signup", response_model=AuthResponse)
async def sign_up(request: SignUpRequest):
    """Register a new user"""
    supabase: Client = get_supabase()

    try:
        response = supabase.auth.sign_up({
            "email": request.email,
            "password": request.password,
            "options": {
                "data": {
                    "full_name": request.full_name
                }
            }
        })

        if not response.user:
            raise HTTPException(status_code=400, detail="Sign up failed")

        return AuthResponse(
            access_token=response.session.access_token if response.session else "",
            user={
                "id": response.user.id,
                "email": response.user.email,
                "full_name": request.full_name
            }
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/signin", response_model=AuthResponse)
async def sign_in(request: SignInRequest):
    """Sign in existing user"""
    supabase: Client = get_supabase()

    try:
        response = supabase.auth.sign_in_with_password({
            "email": request.email,
            "password": request.password
        })

        if not response.user or not response.session:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        return AuthResponse(
            access_token=response.session.access_token,
            user={
                "id": response.user.id,
                "email": response.user.email
            }
        )
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/signout")
async def sign_out(user=Depends(get_current_user)):
    """Sign out current user"""
    supabase: Client = get_supabase()

    try:
        supabase.auth.sign_out()
        return {"message": "Signed out successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/me")
async def get_me(user=Depends(get_current_user)):
    """Get current user profile"""
    supabase: Client = get_supabase()

    try:
        profile = supabase.table("profiles").select("*").eq("id", user.id).single().execute()
        return {
            "id": user.id,
            "email": user.email,
            "profile": profile.data if profile.data else None
        }
    except Exception as e:
        return {
            "id": user.id,
            "email": user.email,
            "profile": None
        }
