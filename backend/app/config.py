"""
Application Configuration
"""

from typing import Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""

    # API Configuration
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    DEBUG: bool = True

    # Database Mode: "local" for local PostgreSQL, "supabase" for Supabase cloud
    DB_MODE: str = "supabase"

    # Local PostgreSQL (used when DB_MODE=local)
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/salesnest"

    # Supabase (used when DB_MODE=supabase)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_DB_PASSWORD: Optional[str] = None  # Database password for direct PostgreSQL connection
    DIRECT_URL: Optional[str] = None  # Direct connection URL from Supabase (connection pooler)
    SUPABASE_JWT_SECRET: Optional[str] = None

    # AI/LLM APIs
    OPENAI_API_KEY: str = ""
    PERPLEXITY_API_KEY: str = ""
    GEMINI_API_KEY: str = ""  # For research orchestrator

    # Search Providers
    SERPER_API_KEY: str = ""  # Primary search provider (serper.dev)
    ZENSERP_API_KEY: str = ""  # Fallback search provider
    BRAVE_API_KEY: str = ""  # Fallback search provider

    # CRM Integrations - OAuth Credentials
    HUBSPOT_CLIENT_ID: str = ""
    HUBSPOT_CLIENT_SECRET: str = ""
    SALESFORCE_CLIENT_ID: str = ""
    SALESFORCE_CLIENT_SECRET: str = ""

    # CRM Security
    CREDENTIALS_ENCRYPTION_KEY: str = ""  # Fernet key for encrypting OAuth tokens

    # Feature Flags
    CACHE_MODE: str = "memory"  # 'memory' for dev, 'supabase' for prod
    RESEARCH_CACHE_TTL_HOURS: int = 168  # 7 days

    # Redis / Cache
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_MAX_CONNECTIONS: int = 50
    REDIS_SOCKET_CONNECT_TIMEOUT: int = 5

    # Celery
    CELERY_BROKER_URL: Optional[str] = None
    CELERY_RESULT_BACKEND: Optional[str] = None
    CELERY_WORKER_CONCURRENCY: int = 4
    CELERY_TASK_TIME_LIMIT_SEC: int = 600
    CELERY_TASK_SOFT_TIME_LIMIT_SEC: int = 540
    CELERY_RESULT_EXPIRES_SEC: int = 3600

    # DB Pooling
    DB_POOL_MIN_SIZE: int = 5
    DB_POOL_MAX_SIZE: int = 20
    DB_POOL_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT_SEC: int = 30

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"

    # Transactional email (Resend). If RESEND_API_KEY is unset, invite emails are only logged.
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "SalesNest Team <noreply@resend.dev>"

    @field_validator("SUPABASE_JWT_SECRET")
    @classmethod
    def validate_jwt_secret(cls, v: Optional[str], info) -> Optional[str]:
        """
        Validate that JWT secret is set when using Supabase mode.
        Required for production authentication and token verification.
        """
        db_mode = info.data.get("DB_MODE", "supabase")
        debug = info.data.get("DEBUG", True)

        # Only require JWT secret when using Supabase mode in production
        if db_mode == "supabase" and not debug and not v:
            raise ValueError(
                "SUPABASE_JWT_SECRET must be set when DB_MODE=supabase and DEBUG=False. "
                "This is required for JWT token verification in production."
            )

        return v

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"  # Ignore extra fields in .env that aren't defined in Settings


settings = Settings()
