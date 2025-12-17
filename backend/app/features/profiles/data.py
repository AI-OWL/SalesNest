"""
Profile Data Layer (Database Operations using SQLAlchemy)
"""
from typing import Optional
from uuid import UUID
import logging
from sqlalchemy.orm import Session
from app.database import get_db_session
from app.models import Profile
from .schemas import ProfileResponse, ProfilePreferencesUpdate

logger = logging.getLogger(__name__)


class ProfileData:
    """Data access layer for profiles using SQLAlchemy"""

    def _model_to_response(self, profile: Profile) -> ProfileResponse:
        """Convert SQLAlchemy model to response DTO"""
        # Handle JSONB field - convert to list if it's not already
        preferred_industries = profile.preferred_industries
        if preferred_industries is None:
            preferred_industries = []
        elif not isinstance(preferred_industries, list):
            preferred_industries = list(preferred_industries) if preferred_industries else []
        
        return ProfileResponse(
            id=profile.id,
            full_name=profile.full_name,
            organization_id=profile.organization_id,
            role=profile.role,
            created_at=profile.created_at,
            updated_at=profile.updated_at,
            show_on_leaderboard=getattr(profile, 'show_on_leaderboard', True),
            profile_visibility=getattr(profile, 'profile_visibility', 'public'),
            share_statistics=getattr(profile, 'share_statistics', True),
            default_difficulty=getattr(profile, 'default_difficulty', 'intermediate'),
            preferred_industries=preferred_industries,
            session_duration_preference=getattr(profile, 'session_duration_preference', 15),
            daily_reminders=getattr(profile, 'daily_reminders', True),
            achievement_notifications=getattr(profile, 'achievement_notifications', True),
            milestone_alerts=getattr(profile, 'milestone_alerts', True),
            theme=getattr(profile, 'theme', 'system'),
            show_streak=getattr(profile, 'show_streak', True),
            show_success_rate=getattr(profile, 'show_success_rate', True),
        )

    async def get_profile_by_id(self, profile_id: str) -> Optional[ProfileResponse]:
        """Fetch profile by ID from database"""
        try:
            # Convert string to UUID for proper comparison
            profile_uuid = UUID(profile_id)
            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == profile_uuid).first()
                if profile:
                    return self._model_to_response(profile)
                logger.warning(f"Profile not found for ID: {profile_id}")
                return None
        except ValueError as e:
            logger.error(f"Invalid UUID format for profile_id {profile_id}: {e}")
            return None
        except Exception as e:
            logger.error(f"Error fetching profile {profile_id}: {e}", exc_info=True)
            return None

    async def create_profile_if_not_exists(self, user_id: str, email: str = None, full_name: str = None) -> Optional[ProfileResponse]:
        """Create a profile if it doesn't exist"""
        try:
            profile_uuid = UUID(user_id)
            with get_db_session() as db:
                # Check if profile already exists
                existing = db.query(Profile).filter(Profile.id == profile_uuid).first()
                if existing:
                    return self._model_to_response(existing)
                
                # Create new profile with defaults
                new_profile = Profile(
                    id=profile_uuid,
                    full_name=full_name,
                    role="rep",
                )
                db.add(new_profile)
                db.flush()
                logger.info(f"Created new profile for user {user_id}")
                return self._model_to_response(new_profile)
        except ValueError as e:
            logger.error(f"Invalid UUID format for user_id {user_id}: {e}")
            return None
        except Exception as e:
            logger.error(f"Error creating profile for user {user_id}: {e}", exc_info=True)
            return None

    async def update_preferences(
        self, profile_id: str, preferences: ProfilePreferencesUpdate
    ) -> Optional[ProfileResponse]:
        """Update profile preferences"""
        try:
            profile_uuid = UUID(profile_id)
            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == profile_uuid).first()
                if not profile:
                    logger.warning(f"Profile not found for update: {profile_id}")
                    return None

                update_dict = preferences.model_dump(exclude_unset=True)
                for key, value in update_dict.items():
                    if hasattr(profile, key):
                        setattr(profile, key, value)

                db.flush()
                return self._model_to_response(profile)
        except ValueError as e:
            logger.error(f"Invalid UUID format for profile_id {profile_id}: {e}")
            return None
        except Exception as e:
            logger.error(f"Error updating preferences for profile {profile_id}: {e}", exc_info=True)
            return None

