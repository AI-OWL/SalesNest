"""
Profile API Routes
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from uuid import UUID

from .schemas import ProfileResponse, ProfilePreferencesUpdate, PublicProfileResponse
from .engine import ProfileEngine
from app.features.auth.routes import get_current_user

router = APIRouter()


@router.get("/me", response_model=ProfileResponse)
async def get_my_profile(user=Depends(get_current_user)):
    """Get current user's profile"""
    engine = ProfileEngine()
    profile = await engine.get_profile(str(user.id))
    
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    
    return profile


@router.patch("/me", response_model=ProfileResponse)
async def update_my_preferences(
    preferences: ProfilePreferencesUpdate,
    user=Depends(get_current_user)
):
    """Update current user's preferences"""
    engine = ProfileEngine()
    updated_profile = await engine.update_preferences(str(user.id), preferences)
    
    if not updated_profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    
    return updated_profile


@router.get("/{profile_id}", response_model=PublicProfileResponse)
async def get_profile(
    profile_id: UUID,
    user=Depends(get_current_user)
):
    """Get a user's public profile (respects privacy settings)"""
    engine = ProfileEngine()
    profile = await engine.get_profile(str(profile_id))
    
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    
    # Check privacy settings
    if profile.profile_visibility == "private" and str(user.id) != str(profile_id):
        raise HTTPException(status_code=403, detail="Profile is private")
    
    # Return public profile (filtered based on share_statistics)
    return PublicProfileResponse(
        id=profile.id,
        full_name=profile.full_name if profile.profile_visibility == "public" else None,
        role=profile.role,
        show_on_leaderboard=profile.show_on_leaderboard,
    )


