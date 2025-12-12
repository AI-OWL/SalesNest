"""
Application Configuration
"""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""

    # API Configuration
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    DEBUG: bool = True

    # Supabase
    SUPABASE_URL: str
    SUPABASE_ANON_KEY: str
    SUPABASE_SERVICE_ROLE_KEY: str

    # AI/LLM APIs
    OPENAI_API_KEY: str = ""
    PERPLEXITY_API_KEY: str = ""

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"

    #HUBSPOT
    HUBSPOT_ACCESS_TOKEN: str



    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
