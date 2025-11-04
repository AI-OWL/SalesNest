"""
Training Session Data Layer (Database Operations)
"""
from typing import List, Optional
from datetime import datetime
from app.database import get_supabase, get_supabase_admin
from .dto import TrainingSessionCreate, TrainingSessionResponse


class TrainingData:
    """Data access layer for training sessions"""

    def __init__(self, use_admin: bool = False, token: Optional[str] = None):
        """
        Initialize with either user client (RLS) or admin client (bypass RLS)

        Args:
            use_admin: If True, uses admin client that bypasses RLS
            token: JWT token for user authentication (used with RLS)
        """
        if use_admin:
            self.db = get_supabase_admin()
        else:
            self.db = get_supabase(token=token)

    async def get_all_sessions(self) -> List[TrainingSessionResponse]:
        """Fetch all training sessions from database"""
        try:
            result = self.db.table("training_sessions").select(
                "*, personas(name, disc_type)"
            ).order("started_at", desc=True).execute()

            return [self._map_to_response(session) for session in result.data]
        except Exception as e:
            print(f"Error fetching sessions: {e}")
            return []

    async def get_sessions_by_user(self, user_id: str) -> List[TrainingSessionResponse]:
        """Fetch training sessions for a specific user"""
        try:
            result = self.db.table("training_sessions").select(
                "*, personas(name, disc_type)"
            ).eq("user_id", user_id).order("started_at", desc=True).execute()

            return [self._map_to_response(session) for session in result.data]
        except Exception as e:
            print(f"Error fetching sessions for user {user_id}: {e}")
            return []

    async def create_session(self, session: TrainingSessionCreate) -> Optional[TrainingSessionResponse]:
        """Insert new training session into database"""
        try:
            session_dict = {
                "user_id": session.user_id,
                "persona_id": session.persona_id,
                "status": "in_progress",
                "started_at": datetime.now().isoformat()
            }

            print(f"[DEBUG] Creating session with data: {session_dict}")

            result = self.db.table("training_sessions").insert(session_dict).execute()

            print(f"[DEBUG] Insert result: {result}")
            print(f"[DEBUG] Result data: {result.data if hasattr(result, 'data') else 'No data attr'}")

            if result.data:
                return self._map_to_response(result.data[0])
            return None
        except Exception as e:
            import traceback
            print(f"[ERROR] Error creating session: {e}")
            print(f"[ERROR] Error type: {type(e)}")
            print(f"[ERROR] Traceback:")
            traceback.print_exc()
            return None

    async def get_session_by_id(self, session_id: str) -> Optional[TrainingSessionResponse]:
        """Fetch training session by ID from database"""
        try:
            result = self.db.table("training_sessions").select(
                "*, personas(name, disc_type)"
            ).eq("id", session_id).single().execute()

            if result.data:
                return self._map_to_response(result.data)
            return None
        except Exception as e:
            print(f"Error fetching session {session_id}: {e}")
            return None

    async def update_session_status(
        self,
        session_id: str,
        status: str,
        completed_at: Optional[datetime] = None,
        duration_seconds: Optional[int] = None
    ) -> bool:
        """Update training session status"""
        try:
            update_data = {
                "status": status,
                "updated_at": datetime.now().isoformat()
            }

            if completed_at:
                update_data["completed_at"] = completed_at.isoformat()

            if duration_seconds is not None:
                update_data["duration_seconds"] = duration_seconds

            self.db.table("training_sessions").update(
                update_data
            ).eq("id", session_id).execute()

            return True
        except Exception as e:
            print(f"Error updating session status: {e}")
            return False

    async def complete_session(self, session_id: str) -> bool:
        """Update training session status to completed"""
        return await self.update_session_status(
            session_id,
            status="completed",
            completed_at=datetime.now()
        )

    async def get_session_transcript(self, session_id: str) -> Optional[dict]:
        """Get transcript for a session"""
        try:
            result = self.db.table("session_transcripts").select(
                "*"
            ).eq("session_id", session_id).single().execute()

            if result.data:
                return result.data
            return None
        except Exception as e:
            print(f"Error fetching transcript: {e}")
            return None

    def _map_to_response(self, session_data: dict) -> TrainingSessionResponse:
        """Map database row to DTO"""
        return TrainingSessionResponse(
            id=session_data["id"],
            user_id=session_data["user_id"],
            persona_id=session_data["persona_id"],
            session_type="voice",  # For now, all sessions are voice
            transcript=[],  # Will be loaded separately if needed
            scores=None,  # Will be loaded from session_scores if available
            duration_seconds=session_data.get("duration_seconds"),
            status=session_data["status"],
            started_at=datetime.fromisoformat(session_data["started_at"]),
            completed_at=datetime.fromisoformat(session_data["completed_at"]) if session_data.get("completed_at") else None
        )
