"""
AI Service Layer - Provider abstraction for voice AI
"""

from .base import AIProvider
from .openai_provider import OpenAIRealtimeProvider

__all__ = ["AIProvider", "OpenAIRealtimeProvider"]
