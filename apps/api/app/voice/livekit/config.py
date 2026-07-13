"""LiveKit voice configuration."""

from pydantic_settings import BaseSettings


class LiveKitVoiceSettings(BaseSettings):
    LIVEKIT_URL: str = ""
    LIVEKIT_API_KEY: str = ""
    LIVEKIT_API_SECRET: str = ""
    VOICE_ROOM_PREFIX: str = "salesnest"
    LIVEKIT_AGENT_NAME: str = "salesnest-voice"
    VOICE_AGENT_INTERNAL_SECRET: str = ""
    LIVEKIT_TOKEN_TTL_SEC: int = 3600

    class Config:
        env_file = ".env"
        extra = "ignore"


livekit_settings = LiveKitVoiceSettings()
