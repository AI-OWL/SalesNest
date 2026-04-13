"""
Storage Data Layer

Handles file I/O for both local filesystem and Supabase Storage.
"""

import os
from pathlib import Path
from typing import Optional

from app.config import settings
from app.database import get_supabase_admin


class StorageData:
    """
    Data layer for file storage operations.

    Automatically switches between local filesystem and Supabase Storage
    based on DB_MODE setting.
    """

    # Local storage base path (relative to backend directory)
    LOCAL_STORAGE_PATH = Path(__file__).parent.parent.parent.parent / "storage"

    # Supabase storage bucket name
    AUDIO_BUCKET = "audio-files"
    TTS_BUCKET = "hatch-tts"

    def __init__(self):
        """Initialize storage data layer."""
        self.is_local = settings.DB_MODE == "local"

        if self.is_local:
            self._ensure_local_dirs()
        else:
            self.supabase = get_supabase_admin()

    def _ensure_local_dirs(self) -> None:
        """Create local storage directories if they don't exist."""
        audio_dir = self.LOCAL_STORAGE_PATH / "audio"
        audio_dir.mkdir(parents=True, exist_ok=True)

    def local_tts_mp3_path(self, block_id: str) -> Path:
        """Filesystem path for a situation-brief TTS clip (local mode)."""
        return self.LOCAL_STORAGE_PATH / "audio" / "situation-brief" / f"{block_id}.mp3"

    def _local_tts_http_url(self, block_id: str) -> str:
        """URL served by GET /api/hatch/tts/situation-brief/{block_id}.mp3 (browser-playable)."""
        base = (settings.BACKEND_PUBLIC_URL or "").strip().rstrip("/")
        if not base:
            base = f"http://127.0.0.1:{settings.API_PORT}"
        return f"{base}/api/hatch/tts/situation-brief/{block_id}.mp3"

    def save_audio(
        self, session_id: str, audio_data: bytes, content_type: str = "audio/wav"
    ) -> str:
        """
        Save audio file for a session.

        Args:
            session_id: UUID of the training session
            audio_data: Raw audio bytes (WAV format)
            content_type: MIME type of the audio

        Returns:
            Path or URL to the stored audio file
        """
        filename = f"{session_id}.wav"

        if self.is_local:
            return self._save_local(filename, audio_data)
        else:
            return self._save_supabase(filename, audio_data, content_type)

    def save_tts_audio(self, block_id: str, audio_data: bytes) -> str:
        """
        Save TTS audio for a situation brief block.

        Args:
            block_id: UUID of the content block
            audio_data: Raw MP3 bytes

        Returns:
            Local path or public URL to stored audio
        """
        filename = f"situation-brief/{block_id}.mp3"
        content_type = "audio/mpeg"

        if self.is_local:
            file_path = self.LOCAL_STORAGE_PATH / "audio" / filename
            file_path.parent.mkdir(parents=True, exist_ok=True)
            with open(file_path, "wb") as f:
                f.write(audio_data)
            return self._local_tts_http_url(block_id)
        else:
            if not self.supabase:
                raise RuntimeError("Supabase client not initialized")
            self.supabase.storage.from_(self.TTS_BUCKET).upload(
                filename, audio_data, {"content-type": content_type, "upsert": "true"}
            )
            return self.supabase.storage.from_(self.TTS_BUCKET).get_public_url(filename)

    def _save_local(self, filename: str, data: bytes) -> str:
        """Save file to local filesystem."""
        file_path = self.LOCAL_STORAGE_PATH / "audio" / filename

        with open(file_path, "wb") as f:
            f.write(data)

        return str(file_path.absolute())

    def _save_supabase(self, filename: str, data: bytes, content_type: str) -> str:
        """Upload file to Supabase Storage."""
        if not self.supabase:
            raise RuntimeError("Supabase client not initialized")

        self.supabase.storage.from_(self.AUDIO_BUCKET).upload(
            filename, data, {"content-type": content_type, "upsert": "true"}
        )

        return self.supabase.storage.from_(self.AUDIO_BUCKET).get_public_url(filename)

    def load_audio(self, session_id: str) -> Optional[bytes]:
        """
        Load audio file for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            Audio bytes if found, None otherwise
        """
        filename = f"{session_id}.wav"

        if self.is_local:
            return self._load_local(filename)
        else:
            return self._load_supabase(filename)

    def _load_local(self, filename: str) -> Optional[bytes]:
        """Read file from local filesystem."""
        file_path = self.LOCAL_STORAGE_PATH / "audio" / filename

        if not file_path.exists():
            return None

        with open(file_path, "rb") as f:
            return f.read()

    def _load_supabase(self, filename: str) -> Optional[bytes]:
        """Download file from Supabase Storage."""
        if not self.supabase:
            raise RuntimeError("Supabase client not initialized")

        try:
            return self.supabase.storage.from_(self.AUDIO_BUCKET).download(filename)
        except Exception as e:
            print(f"Error downloading from Supabase: {e}")
            return None

    def get_audio_path(self, session_id: str) -> Optional[str]:
        """
        Get the path/URL to an audio file without loading it.

        Args:
            session_id: UUID of the training session

        Returns:
            Local path or public URL, None if not found (local only)
        """
        filename = f"{session_id}.wav"

        if self.is_local:
            file_path = self.LOCAL_STORAGE_PATH / "audio" / filename
            if file_path.exists():
                return str(file_path.absolute())
            return None
        else:
            if not self.supabase:
                return None
            return self.supabase.storage.from_(self.AUDIO_BUCKET).get_public_url(filename)

    def delete_audio(self, session_id: str) -> bool:
        """
        Delete audio file for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            True if deleted successfully, False otherwise
        """
        filename = f"{session_id}.wav"

        if self.is_local:
            return self._delete_local(filename)
        else:
            return self._delete_supabase(filename)

    def _delete_local(self, filename: str) -> bool:
        """Delete file from local filesystem."""
        file_path = self.LOCAL_STORAGE_PATH / "audio" / filename

        if file_path.exists():
            file_path.unlink()
            return True
        return False

    def _delete_supabase(self, filename: str) -> bool:
        """Delete file from Supabase Storage."""
        if not self.supabase:
            return False

        try:
            self.supabase.storage.from_(self.AUDIO_BUCKET).remove([filename])
            return True
        except Exception as e:
            print(f"Error deleting from Supabase: {e}")
            return False
