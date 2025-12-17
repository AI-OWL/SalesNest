"""
Profile Data Transfer Objects (DTOs)
"""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from uuid import UUID


class ProfilePreferencesUpdate(BaseModel):
    """Schema for updating profile preferences"""
    show_on_leaderboard: Optional[bool] = None
    profile_visibility: Optional[str] = Field(None, pattern="^(public|private)$")
    share_statistics: Optional[bool] = None
    default_difficulty: Optional[str] = Field(None, pattern="^(beginner|intermediate|advanced)$")
    preferred_industries: Optional[List[str]] = None
    session_duration_preference: Optional[int] = Field(None, ge=5, le=120)
    daily_reminders: Optional[bool] = None
    achievement_notifications: Optional[bool] = None
    milestone_alerts: Optional[bool] = None
    theme: Optional[str] = Field(None, pattern="^(light|dark|system)$")
    show_streak: Optional[bool] = None
    show_success_rate: Optional[bool] = None


class ProfileResponse(BaseModel):
    """Schema for profile response"""
    id: UUID
    full_name: Optional[str] = None
    organization_id: Optional[UUID] = None
    role: str
    created_at: datetime
    updated_at: datetime
    
    # Preferences
    show_on_leaderboard: bool = True
    profile_visibility: str = "public"
    share_statistics: bool = True
    default_difficulty: str = "intermediate"
    preferred_industries: List[str] = []
    session_duration_preference: int = 15
    daily_reminders: bool = True
    achievement_notifications: bool = True
    milestone_alerts: bool = True
    theme: str = "system"
    show_streak: bool = True
    show_success_rate: bool = True

    class Config:
        from_attributes = True


class PublicProfileResponse(BaseModel):
    """Schema for public profile (respects privacy settings)"""
    id: UUID
    full_name: Optional[str] = None
    role: str
    show_on_leaderboard: bool
    # Only include statistics if share_statistics is True
    # Add other public fields as needed

    class Config:
        from_attributes = True


