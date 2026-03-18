"""
Base AI Provider Interface

This abstract class defines the interface for AI voice providers.
Allows easy switching between OpenAI, ElevenLabs, or other providers.
"""

from abc import ABC, abstractmethod
from enum import Enum
from typing import Any, AsyncIterator, Dict, Optional


class AIProviderType(str, Enum):
    """Supported AI provider types"""

    OPENAI = "openai"
    ELEVENLABS = "elevenlabs"


class AIProvider(ABC):
    """
    Abstract base class for AI voice providers.

    All providers must implement these methods to ensure
    consistent interface across different AI services.
    """

    def __init__(self, api_key: str):
        """
        Initialize the AI provider with API credentials.

        Args:
            api_key: API key for the provider
        """
        self.api_key = api_key
        self.is_connected = False

    @abstractmethod
    async def connect(
        self,
        system_prompt: str,
        voice: Optional[str] = None,
        model: Optional[str] = None,
        **kwargs,
    ) -> None:
        """
        Establish connection to the AI service.

        Args:
            system_prompt: Instructions for the AI persona
            voice: Voice ID/name to use
            model: Model identifier
            **kwargs: Additional provider-specific parameters
        """
        pass

    @abstractmethod
    async def send_audio(self, audio_chunk: bytes) -> None:
        """
        Send audio data to the AI for processing.

        Args:
            audio_chunk: Raw audio bytes (PCM16 recommended)
        """
        pass

    @abstractmethod
    async def receive_audio(self) -> AsyncIterator[Dict[str, Any]]:
        """
        Receive audio and transcript responses from AI.

        Yields:
            Dict containing:
                - type: "audio" | "transcript" | "error"
                - data: Audio bytes or text
                - metadata: Additional info (timestamps, etc.)
        """
        pass

    @abstractmethod
    async def send_text(self, text: str) -> None:
        """
        Send text input to the AI (for interruptions or commands).

        Args:
            text: Text to send to the AI
        """
        pass

    @abstractmethod
    async def disconnect(self) -> None:
        """
        Close connection and cleanup resources.
        """
        pass

    @abstractmethod
    async def interrupt(self) -> None:
        """
        Interrupt the AI's current response (for realistic conversation flow).
        """
        pass

    @property
    @abstractmethod
    def latency_ms(self) -> Optional[int]:
        """
        Get the current latency in milliseconds.

        Returns:
            Current latency or None if not available
        """
        pass
