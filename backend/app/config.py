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
    # Console logging: DEBUG | INFO | WARNING | ERROR (see app/core/logging_config.py)
    LOG_LEVEL: str = "INFO"
    # If True, emit JSON lines to stdout instead of colored console (for log aggregators).
    LOG_JSON: bool = False

    # Database Mode: "local" for local PostgreSQL, "supabase" for Supabase cloud
    DB_MODE: str = "supabase"

    # Local PostgreSQL (used when DB_MODE=local)
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/salesnest"

    # SQLAlchemy pool — keep (DB_POOL_SIZE + DB_MAX_OVERFLOW) * uvicorn workers small.
    # Supabase session pooler (pooler:5432) is capped (~15 per project), so a single
    # process with 5+10=15 can exhaust the pool. Defaults stay conservative; use
    # transaction mode (port 6543) in DIRECT_URL to raise the limit for busy APIs.
    DB_POOL_SIZE: int = 2
    DB_MAX_OVERFLOW: int = 2

    # Supabase (used when DB_MODE=supabase)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_DB_PASSWORD: Optional[str] = None  # Database password for direct PostgreSQL connection
    DIRECT_URL: Optional[str] = None  # Direct connection URL from Supabase (connection pooler)
    SUPABASE_JWT_SECRET: Optional[str] = None

    # AWS (optional: SQS for async DNA → Hatch module generation)
    AWS_REGION: str = "us-east-1"
    DNA_MODULE_GENERATION_SQS_QUEUE_URL: Optional[str] = None
    # SQS visibility timeout (seconds) while worker runs OpenAI + DB work
    DNA_MODULE_GENERATION_VISIBILITY_TIMEOUT_SECONDS: int = 360

    # AI/LLM APIs
    OPENAI_API_KEY: str = ""
    PERPLEXITY_API_KEY: str = ""
    GEMINI_API_KEY: str = ""  # For research orchestrator
    # OpenAI model IDs (override in .env). Voice/realtime/audio/TTS are configured separately.
    ENRICHMENT_MODEL: str = "gpt-4o-mini"
    DEFAULT_CHAT_MODEL: str = "gpt-4o-mini"

    # Search Providers
    SERPER_API_KEY: str = ""  # Primary search provider (serper.dev)
    ZENSERP_API_KEY: str = ""  # Fallback search provider
    BRAVE_API_KEY: str = ""  # Fallback search provider

    # CRM Integrations - OAuth Credentials
    HUBSPOT_CLIENT_ID: str = ""
    HUBSPOT_CLIENT_SECRET: str = ""
    SALESFORCE_CLIENT_ID: str = ""
    SALESFORCE_CLIENT_SECRET: str = ""
    SLACK_CLIENT_ID: str = ""
    SLACK_CLIENT_SECRET: str = ""
    SLACK_REDIRECT_URI: str = "http://localhost:8000/api/workplace/oauth/callback/slack"

    # Workplace — Google (Gmail / Google Workspace)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/workplace/oauth/callback/gmail"
    GOOGLE_GMAIL_REDIRECT_URI: str = ""
    GOOGLE_WORKSPACE_REDIRECT_URI: str = ""

    # Workplace — Microsoft (Outlook / Teams)
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = "common"
    MICROSOFT_REDIRECT_URI: str = "http://localhost:8000/api/workplace/oauth/callback/outlook"
    MICROSOFT_OUTLOOK_REDIRECT_URI: str = ""
    MICROSOFT_TEAMS_REDIRECT_URI: str = ""

    # CRM Security
    CREDENTIALS_ENCRYPTION_KEY: str = ""  # Fernet key for encrypting OAuth tokens

    # Feature Flags
    CACHE_MODE: str = "memory"  # 'memory' for dev, 'supabase' for prod
    RESEARCH_CACHE_TTL_HOURS: int = 168  # 7 days
    WORKPLACE_INGESTION_SQS_QUEUE_URL: Optional[str] = None
    WORKPLACE_INGESTION_DLQ_QUEUE_URL: Optional[str] = None
    WORKPLACE_INGESTION_VISIBILITY_TIMEOUT_SECONDS: int = 240
    WORKPLACE_INGESTION_MAX_RECEIVE_COUNT: int = 5
    # Service token for /api/internal/workplace/* (MCP server, workers)
    WORKPLACE_INTERNAL_SERVICE_TOKEN: str = ""
    WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL: Optional[str] = None
    WORKPLACE_INTELLIGENCE_DLQ_QUEUE_URL: Optional[str] = None
    WORKPLACE_INTELLIGENCE_VISIBILITY_TIMEOUT_SECONDS: int = 600
    WORKPLACE_INTELLIGENCE_MAX_RECEIVE_COUNT: int = 5
    # HTTP base for HITL resume (Docker: http://ai-orchestrator:8080)
    AI_ORCHESTRATOR_URL: Optional[str] = None

    # Optional Redis (social scrape TTL cache). If unset, in-memory TTL cache is used.
    REDIS_URL: Optional[str] = None

    # Social scrapers
    NITTER_BASE_URL: str = "https://nitter.net"
    SOCIAL_SCRAPE_CACHE_TTL_HOURS: int = 24
    SOCIAL_SCRAPE_CONCURRENCY: int = 3
    PLAYWRIGHT_HEADLESS: bool = True
    FACEBOOK_SCRAPE_ENABLED: bool = True
    INSTAGRAM_SCRAPE_ENABLED: bool = True

    # Emotion extraction (transformers; lazy-loaded)
    SENTIMENT_MODEL: str = "cardiffnlp/twitter-roberta-base-sentiment-latest"
    SENTIMENT_MODEL_FALLBACK: str = "distilbert-base-uncased-finetuned-sst-2-english"
    EMOTION_MODEL: str = "j-hartmann/emotion-english-distilroberta-base"
    EMOTION_EXTRACTION_MAX_SENTENCES: int = 200

    GENDER_VISION_FALLBACK_ENABLED: bool = False

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"
    # Shown in transactional emails and user-facing copy (not the Supabase API URL).
    PUBLIC_APP_DISPLAY_NAME: str = "SalesNest.org"
    # Hour (0–23, UTC) after which we may email “streak at risk” if enabled in notification prefs.
    STREAK_RISK_EMAIL_HOUR_UTC: int = 20

    # Transactional email (Resend). If RESEND_API_KEY is unset, invite emails are only logged.
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "SalesNest Team <noreply@resend.dev>"
    # CRM "Request integration" form — replace with your real SalesNest inbox before production
    INTEGRATION_REQUEST_TO_EMAIL: str = "SalesNest Team <jaya@aiowl.org>"
    # Post-call feedback / skip notifications (Resend)
    POST_CALL_NOTIFY_EMAIL: str = "info@salesnest.org"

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
