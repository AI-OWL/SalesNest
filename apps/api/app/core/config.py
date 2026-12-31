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
    # Supabase session pooler (pooler:5432) is capped (~15 per project). A single
    # API process at 5+5 leaves room for the platform-ops pool and a SQL client.
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    # Fail fast when the pool is exhausted instead of blocking /health for 30s+.
    DB_POOL_TIMEOUT: int = 10
    # Kill runaway SQL (seconds). Prevents one slow billing/analytics query from
    # holding a connection until QueuePool exhaustion takes the VM out of the LB.
    DB_STATEMENT_TIMEOUT_SECONDS: int = 30

    # Supabase (used when DB_MODE=supabase)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_DB_PASSWORD: Optional[str] = None  # Database password for direct PostgreSQL connection
    DIRECT_URL: Optional[str] = None  # Direct connection URL from Supabase (connection pooler)
    SUPABASE_JWT_SECRET: Optional[str] = None

    # Drop photos and videos. Empty keeps local disk when DB_MODE=local.
    # On the GCP VM this is injected by the us-east4 backend stack; if it is
    # still empty there, the API uses salesnest-dev-deal-feed via the VM account.
    GCS_MEDIA_BUCKET: str = ""

    # Training Hub practice-call recordings. Same rules as GCS_MEDIA_BUCKET; on a
    # GCP VM with this empty the API uses salesnest-dev-training-recordings.
    GCS_RECORDINGS_BUCKET: str = ""

    # Pulse. Market cards refresh on this interval. Store cards on the longer one.
    PULSE_MARKET_HOURS: int = 6
    PULSE_STORE_HOURS: int = 12
    # How often the Flock news lenses look for new articles. Seen URLs skip the summarizer.
    PULSE_NEWS_MINUTES: int = 60
    PULSE_RETENTION_DAYS: int = 14
    PULSE_MIN_RELEVANCE: float = 0.4
    PULSE_NUDGE_RELEVANCE: float = 0.6
    PULSE_NUDGE_MAX_AGE_HOURS: int = 48
    PULSE_SCHEDULER_ENABLED: bool = True

    # Work Board weekly digest email cadence (days between digests per profile).
    WORK_BOARD_DIGEST_DAYS: int = 7
    WORK_BOARD_SCHEDULER_ENABLED: bool = True
    MORNING_HUDDLE_SCHEDULER_ENABLED: bool = True
    ADMIN_PORTAL_SCHEDULER_ENABLED: bool = True
    # Daily digests. POST /api/internal/cron/digests answers 503 while CRON_SECRET is unset.
    DIGEST_SCHEDULER_ENABLED: bool = True
    CRON_SECRET: str = ""
    # Server-wide Slack credentials serve only SLACK_ORG_ID; other orgs connect their own.
    SLACK_BOT_TOKEN: str = ""
    SLACK_WEBHOOK_URL: str = ""
    SLACK_ORG_ID: str = ""
    DNA_SYNC_SCHEDULER_ENABLED: bool = True

    # Custom Teams (admin cohorts)
    TEAMS_FEATURE_ENABLED: bool = True
    TEAMS_REMINDER_SCHEDULER_ENABLED: bool = True
    TEAMS_REMINDER_INTERVAL_SECONDS: int = 3600
    TEAM_REMINDERS_JOB_SECRET: str = ""

    # AWS (optional: SQS for async DNA → Hatch module generation)
    AWS_REGION: str = "us-east-1"
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    DNA_MODULE_GENERATION_SQS_QUEUE_URL: Optional[str] = None
    # SQS visibility timeout (seconds) while worker runs OpenAI + DB work
    DNA_MODULE_GENERATION_VISIBILITY_TIMEOUT_SECONDS: int = 360

    # Platform ops — infra cost estimates when live APIs are unavailable
    SUPABASE_PLAN_MONTHLY_USD: float = 25.0
    INFRA_MISC_MONTHLY_USD: float = 15.0
    # Cost Explorer: only ASGs whose names start with this prefix (SalesNest services)
    AWS_COST_ASG_PREFIX: str = "salesnest"

    # Self-hosted Kokoro TTS (landing page audio, optional)
    KOKORO_URL: str = ""
    KOKORO_VOICE: str = "af_heart"

    # AI/LLM APIs
    OPENAI_API_KEY: str = ""
    PERPLEXITY_API_KEY: str = ""
    GEMINI_API_KEY: str = ""  # For research orchestrator
    # OpenAI model IDs (override in .env). Voice/realtime/audio/TTS are configured separately.
    ENRICHMENT_MODEL: str = "gpt-4o-mini"
    DEFAULT_CHAT_MODEL: str = "gpt-4o-mini"

    # LLM-as-a-Judge: gpt-4o evaluates gpt-4o-mini drafts (grounding, relevance, safety).
    FACT_CHECK_ENABLED: bool = True
    FACT_CHECK_MIN_SCORE: float = 0.95
    FACT_CHECK_MODEL: str = "gpt-4o"

    # Library "mixed" courses: one structured lesson_sequence block per lesson
    # (context → core knowledge → why it matters → guided → open practice → check).
    HATCH_LESSON_SEQUENCE_ENABLED: bool = True

    # Inline LLM I/O proxy: PII/credentials always; optional Llama Guard / NeMo / moderation.
    SAFETY_GUARD_ENABLED: bool = True
    SAFETY_GUARD_PROVIDER: str = "inline"
    LLAMA_GUARD_MODEL: str = ""
    NEMO_GUARDRAILS_URL: str = ""

    # --- Onboarding RAG autofill (document-grounded field extraction) ---
    ONBOARDING_RAG_ENABLED: bool = True
    # Embeddings model + dimensions. Must match migrations/onboarding_rag.sql vector(N).
    EMBEDDING_MODEL: str = "text-embedding-3-small"
    EMBEDDING_DIMENSIONS: int = 1536
    # Extraction backend: 'auto' tries Docling then falls back to basic pypdf/docx.
    # 'docling' forces the Docling microservice; 'basic' forces the lightweight reader.
    ONBOARDING_RAG_EXTRACTION_BACKEND: str = "auto"  # auto | docling | basic
    # Path to the local Docling project (sales-nest-document-upload). Used by the docling backend.
    DOCLING_PROJECT_DIR: str = ""
    # Command used to invoke the Docling project's local-file conversion (space-separated).
    DOCLING_RUN_COMMAND: str = "uv run python -m document_analysis"
    # Per-file conversion timeout for Docling (seconds).
    DOCLING_TIMEOUT_SECONDS: int = 600
    # Upload + tier limits.
    ONBOARDING_RAG_MAX_UPLOAD_MB: int = 100
    ONBOARDING_RAG_MAX_FILES: int = 10
    # Tier routing by approximate token count of the combined corpus.
    ONBOARDING_RAG_TIER_SMALL_TOKENS: int = 20000
    ONBOARDING_RAG_TIER_MEDIUM_TOKENS: int = 60000
    # Retrieval: chunks fetched per field before per-group dedup.
    ONBOARDING_RAG_TOP_K: int = 8
    # Chunking window (characters) and overlap for indexed tiers.
    ONBOARDING_RAG_CHUNK_SIZE: int = 1200
    ONBOARDING_RAG_CHUNK_OVERLAP: int = 150
    # Scratch dir for uploaded files + Docling output. Empty = system temp.
    ONBOARDING_RAG_TEMP_DIR: str = ""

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

    # Workspace integrations (Google, Microsoft, Slack)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    SLACK_CLIENT_ID: str = ""
    SLACK_CLIENT_SECRET: str = ""
    NOTION_CLIENT_ID: str = ""  # optional; Notion also connects with an integration secret
    NOTION_CLIENT_SECRET: str = ""
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = "common"
    WORKSPACE_SYNC_INTERVAL_SECONDS: int = 300
    # Local dev Supabase seed user (dev-token / dev@localhost) — DEBUG only
    DEV_AUTH_PASSWORD: str = "DevLocalOnly1!"
    # OAuth 2.1 PKCE state TTL (seconds) — standard 10 minutes
    WORKSPACE_OAUTH_STATE_TTL_SECONDS: int = 600
    # Proactive token refresh buffer before access-token expiry (seconds)
    WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS: int = 300

    # Integrations hub and remote MCP server. Public origin of this API, used for OAuth
    # callbacks, webhook URLs, and the MCP endpoint.
    INTEGRATIONS_PUBLIC_API_URL: str = "http://localhost:8000"
    INTEGRATIONS_SCHEDULER_ENABLED: bool = True
    INTEGRATIONS_SYNC_INTERVAL_SECONDS: int = 900
    INTEGRATIONS_NATIVE_QA_ENABLED: bool = True
    HUBSPOT_OAUTH_SCOPES: str = "oauth crm.objects.contacts.read crm.objects.deals.read"
    HUBSPOT_OAUTH_OPTIONAL_SCOPES: str = "crm.objects.deals.write crm.objects.owners.read"
    SLACK_SIGNING_SECRET: str = ""
    ZOOM_WEBHOOK_SECRET_TOKEN: str = ""
    NOTION_WEBHOOK_VERIFICATION_TOKEN: str = ""
    GONG_CLIENT_ID: str = ""
    GONG_CLIENT_SECRET: str = ""
    AIRCALL_CLIENT_ID: str = ""
    AIRCALL_CLIENT_SECRET: str = ""
    DIALPAD_CLIENT_ID: str = ""
    DIALPAD_CLIENT_SECRET: str = ""
    MCP_SERVER_ENABLED: bool = True
    MCP_OAUTH_ENABLED: bool = True
    MCP_ACCESS_TOKEN_TTL_SECONDS: int = 3600
    MCP_REFRESH_TOKEN_TTL_DAYS: int = 30
    MCP_RATE_LIMIT_PER_MINUTE: int = 60

    # Revenue coaching: unified scoring, review queue, live coaching
    REVENUE_AUTO_SCORING_ENABLED: bool = True
    # Off: approved emails open in the rep's own mail client. On: sent through Resend.
    REVIEW_EMAIL_DELIVERY_ENABLED: bool = False
    WHISPER_MODEL: str = ""  # falls back to the default chat model

    # MCP data services (stdio servers for LLM tool discovery)
    MCP_GOOGLE_DRIVE_ENABLED: bool = True

    # Call capture (live meeting / PSTN coaching)
    ZOOM_CLIENT_ID: str = ""
    ZOOM_CLIENT_SECRET: str = ""
    WEBEX_CLIENT_ID: str = ""
    WEBEX_CLIENT_SECRET: str = ""
    RECALL_API_KEY: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_VOICE_NUMBER: str = ""
    # Public practice-call SMS. Blank uses Textbelt's shared free key (one text per day).
    # A key from https://textbelt.com removes that cap.
    TEXTBELT_API_KEY: str = ""
    CALL_CAPTURE_OAUTH_STATE_TTL_SECONDS: int = 600
    CALL_CAPTURE_CALENDAR_POLL_INTERVAL_SECONDS: int = 600
    CALL_CAPTURE_CALENDAR_LOOKAHEAD_HOURS: int = 24
    CALL_INGEST_GATEWAY_URL: str = "http://localhost:8090"
    CALL_INGEST_GATEWAY_SECRET: str = ""
    RECALL_BOT_NAME: str = "AI Insights Agent"
    NYLAS_CLIENT_ID: str = ""
    NYLAS_CLIENT_SECRET: str = ""

    # Feature Flags
    CACHE_MODE: str = "memory"  # 'memory' for dev, 'supabase' for prod
    RESEARCH_CACHE_TTL_HOURS: int = 168  # 7 days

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
    # Personalized delivery wording stays off until legal review. Skill flags still record.
    DELIVERY_COACHING_PERSONALIZATION_ENABLED: bool = False

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"
    # Shown in transactional emails and user-facing copy (not the Supabase API URL).
    PUBLIC_APP_DISPLAY_NAME: str = "SalesNest"
    # Hour (0–23, UTC) after which we may email “streak at risk” if enabled in notification prefs.
    STREAK_RISK_EMAIL_HOUR_UTC: int = 20

    # Transactional email (Resend). If RESEND_API_KEY is unset, invite emails are only logged.
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "SalesNest <info@salesnest.org>"
    # Same web API key as the Firebase client. Used to confirm the phone OTP token.
    FIREBASE_WEB_API_KEY: str = ""
    # Internal org-admin provisioning (POST /api/internal/provision-org). Unset = route returns 503.
    PROVISION_SERVICE_KEY: str = ""
    # CRM "Request integration" form — replace with your real SalesNest inbox before production
    INTEGRATION_REQUEST_TO_EMAIL: str = "SalesNest Team <jaya@aiowl.org>"
    # Post-call feedback / skip notifications (Resend)
    POST_CALL_NOTIFY_EMAIL: str = "info@salesnest.org"
    # Team onboarding document submission alerts for internal ops
    ONBOARDING_OPS_NOTIFY_EMAIL: str = "info@salesnest.org"

    # --- Stripe billing (org-level subscriptions + invoices) ---
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRICE_STARTER_MONTHLY: str = ""
    STRIPE_PRICE_STARTER_ANNUAL: str = ""
    STRIPE_PRICE_GROWTH_MONTHLY: str = ""
    STRIPE_PRICE_GROWTH_ANNUAL: str = ""
    STRIPE_PRICE_PRO_MONTHLY: str = ""
    STRIPE_PRICE_PRO_ANNUAL: str = ""
    BILLING_TRIAL_DAYS: int = 0
    SALESNEST_LEGAL_NAME: str = "SalesNest"
    SALESNEST_LEGAL_ENTITY: str = "SalesNest"
    SALESNEST_BILLING_EMAIL: str = "info@salesnest.org"
    SALESNEST_SUPPORT_EMAIL: str = "info@salesnest.org"
    SALESNEST_LEGAL_ADDRESS: str = ""
    SALESNEST_TAX_ID: str = ""

    # Kia dealership pilot: hidden-vehicle buyer profiles (comma-separated org UUIDs).
    # Default: Coughlin Kia Pataskala (calebbrown@coughlincars.com workspace).
    KIA_HIDDEN_VEHICLE_PILOT_ORG_IDS: str = "e6ca9678-857d-4c06-9255-639197d64d55"

    # --- In-app Support Agent (tenant-safe chatbot → Jira + Slack) ---
    SUPPORT_AGENT_ENABLED: bool = True
    SUPPORT_SLACK_WEBHOOK_URL: str = ""
    JIRA_BASE_URL: str = ""  # e.g. https://your-domain.atlassian.net
    JIRA_EMAIL: str = ""
    JIRA_API_TOKEN: str = ""
    JIRA_PROJECT_KEY: str = ""
    JIRA_ISSUE_TYPE: str = "Task"

    # Open House Practice — MLS recheck. Eligibility is never reused past this interval.
    OPEN_HOUSE_RECHECK_HOURS: int = 6
    OPEN_HOUSE_PREP_NUDGE_MINUTES: int = 60
    # Empty URL means the feed is unavailable and live open-house practice stays blocked.
    OPEN_HOUSE_MLS_FEED_URL: str = ""

    # --- Visual learning assets (product 3D, scenes) ---
    VISUAL_ASSET_JOBS_ENABLED: bool = True
    VISUAL_ASSET_JOB_INTERVAL_SECONDS: int = 20
    # auto | worker | meshy | none. auto = self-hosted open GPU worker, then Meshy, else
    # labeled photos / admin-uploaded models only.
    VISUAL_3D_PROVIDER: str = "auto"
    # Open path: TRELLIS.2 / TripoSR / Splatfacto behind the worker contract in
    # docs/VISUAL_LEARNING_SPEC.md.
    VISUAL_3D_WORKER_URL: str = ""
    VISUAL_3D_WORKER_TOKEN: str = ""
    # Commercial fallback (paid credits per task — see spec before enabling).
    MESHY_API_KEY: str = ""
    VISUAL_3D_JOB_TIMEOUT_MINUTES: int = 60

    # --- Adaptive Review / spaced repetition ---
    ADAPTIVE_REVIEW_ENABLED: bool = False
    AUTO_APPROVE_LLM_QUESTIONS: bool = False
    LLM_GRADING_ENABLED: bool = True
    ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED: bool = False
    ADAPTIVE_REVIEW_SCHEDULER_ENABLED: bool = False
    OPENAI_MODEL: str = ""  # falls back to DEFAULT_CHAT_MODEL when empty
    TARGET_RECALL: float = 0.80
    MAX_SESSION_ITEMS: int = 15
    WARMUP_INACTIVE_DAYS: int = 7
    LLM_DAILY_BUDGET_USD_PER_USER: float = 0.50
    LLM_TIMEOUT_S: float = 20.0
    ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN: str = ""
    ADAPTIVE_REVIEW_ALGO_VERSION: int = 1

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
