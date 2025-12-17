"""
Profile Engine - Business Logic Layer
"""
from typing import Optional
from .data import ProfileData
from .schemas import ProfileResponse, ProfilePreferencesUpdate


class ProfileEngine:
    """Business logic layer for profiles"""

    def __init__(self):
        self.data = ProfileData()

    async def get_profile(self, profile_id: str, create_if_missing: bool = True) -> Optional[ProfileResponse]:
        """Get profile by ID, optionally creating if missing"""
        profile = await self.data.get_profile_by_id(profile_id)
        
        # If profile doesn't exist and we should create it, create a default one
        if not profile and create_if_missing:
            profile = await self.data.create_profile_if_not_exists(profile_id)
        
        return profile

    async def update_preferences(
        self, profile_id: str, preferences: ProfilePreferencesUpdate
    ) -> Optional[ProfileResponse]:
        """Update profile preferences"""
        return await self.data.update_preferences(profile_id, preferences)

