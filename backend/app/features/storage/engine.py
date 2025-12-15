"""
Storage Engine

Business logic for file storage operations.
"""
import struct
import wave
import io
from typing import Optional, List

from .data import StorageData


class StorageEngine:
    """
    Business logic for storage operations.

    Handles audio file processing and storage.
    """

    # Audio format settings (must match OpenAI Realtime API)
    SAMPLE_RATE = 24000  # 24kHz
    CHANNELS = 1  # Mono
    SAMPLE_WIDTH = 2  # 16-bit (2 bytes)

    def __init__(self):
        """Initialize storage engine."""
        self.data = StorageData()

    def save_session_audio(
        self,
        session_id: str,
        audio_chunks: List[bytes]
    ) -> Optional[str]:
        """
        Combine audio chunks and save as WAV file.

        Args:
            session_id: UUID of the training session
            audio_chunks: List of raw PCM16 audio chunks

        Returns:
            Path/URL to saved file, or None if no audio
        """
        if not audio_chunks:
            return None

        # Combine all chunks into single PCM buffer
        pcm_data = b"".join(audio_chunks)

        if len(pcm_data) == 0:
            return None

        # Convert PCM to WAV format
        wav_data = self._pcm_to_wav(pcm_data)

        # Save to storage
        return self.data.save_audio(session_id, wav_data)

    def _pcm_to_wav(self, pcm_data: bytes) -> bytes:
        """
        Convert raw PCM16 audio to WAV format.

        Args:
            pcm_data: Raw PCM16 audio bytes (24kHz, mono, 16-bit)

        Returns:
            WAV file bytes
        """
        buffer = io.BytesIO()

        with wave.open(buffer, "wb") as wav_file:
            wav_file.setnchannels(self.CHANNELS)
            wav_file.setsampwidth(self.SAMPLE_WIDTH)
            wav_file.setframerate(self.SAMPLE_RATE)
            wav_file.writeframes(pcm_data)

        buffer.seek(0)
        return buffer.read()

    def get_session_audio(self, session_id: str) -> Optional[bytes]:
        """
        Get audio file for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            WAV audio bytes, or None if not found
        """
        return self.data.load_audio(session_id)

    def get_session_audio_path(self, session_id: str) -> Optional[str]:
        """
        Get path/URL to audio file without loading it.

        Args:
            session_id: UUID of the training session

        Returns:
            Local path or public URL
        """
        return self.data.get_audio_path(session_id)

    def delete_session_audio(self, session_id: str) -> bool:
        """
        Delete audio file for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            True if deleted successfully
        """
        return self.data.delete_audio(session_id)

    def get_audio_duration_seconds(self, audio_data: bytes) -> float:
        """
        Calculate duration of WAV audio in seconds.

        Args:
            audio_data: WAV file bytes

        Returns:
            Duration in seconds
        """
        try:
            buffer = io.BytesIO(audio_data)
            with wave.open(buffer, "rb") as wav_file:
                frames = wav_file.getnframes()
                rate = wav_file.getframerate()
                return frames / float(rate)
        except Exception:
            return 0.0
