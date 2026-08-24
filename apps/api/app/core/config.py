"""
Application Configuration
"""

from typing import Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings

# awsdev us-east-2 course-video stack (terraform output). Used when prod env
# forgets to pass these — empty GitHub vars previously left the API with no
# bucket/queue, so lesson videos never uploaded and CloudFront URLs went stale.
_AWSDEV_COURSE_VIDEO_S3_BUCKET = "salesnest-dev-course-video-528757816162"
_AWSDEV_COURSE_VIDEO_SQS_QUEUE_URL = (
    "https://sqs.us-east-2.amazonaws.com/528757816162/salesnest-dev-course-video-jobs"
)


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
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5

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

    # --- Course video pipeline (LLM scenes → Kokoro → captions → Remotion/ffmpeg → S3) ---
    COURSE_VIDEO_ENABLED: bool = True
    COURSE_VIDEO_WORK_DIR: str = ""  # empty → apps/api/storage/course_video
    COURSE_VIDEO_KOKORO_URL: str = ""  # e.g. http://localhost:8880
    COURSE_VIDEO_KOKORO_VOICE: str = "af_heart"
    COURSE_VIDEO_KOKORO_TIMEOUT_SECONDS: int = 120
    COURSE_VIDEO_CAPTION_BACKEND: str = "heuristic"  # heuristic | whisperx | stable_ts
    COURSE_VIDEO_WHISPERX_MODEL: str = "base"
    COURSE_VIDEO_WHISPERX_DEVICE: str = "cpu"  # cpu | cuda
    COURSE_VIDEO_WHISPERX_COMPUTE_TYPE: str = "int8"
    COURSE_VIDEO_WHISPERX_BATCH_SIZE: int = 8
    COURSE_VIDEO_WHISPERX_TIMEOUT_SECONDS: int = 300
    COURSE_VIDEO_WHISPERX_CMD: str = ""  # optional custom CLI; {audio} {narration_file}
    COURSE_VIDEO_AUTO_ENQUEUE: bool = True  # after Hatch content gen, queue module videos
    # teaching_script = canonical mid-paced animated style for all courses
    # llm = experimental LLM scene authoring (falls back to teaching_script on errors)
    COURSE_VIDEO_SCRIPT_MODE: str = "teaching_script"
    COURSE_VIDEO_SAY_RATE: int = 145  # macOS `say` words/minute when Kokoro unset
    COURSE_VIDEO_RENDER_MODE: str = "auto"  # auto | remotion | ffmpeg_fallback
    COURSE_VIDEO_REMOTION_DIR: str = ""  # empty → apps/course-video-remotion
    COURSE_VIDEO_S3_BUCKET: str = ""
    # Optional HMAC override for /api/hatch/course-video/media (else CREDENTIALS_ENCRYPTION_KEY / JWT)
    COURSE_VIDEO_MEDIA_SIGNING_SECRET: str = ""
    COURSE_VIDEO_CLOUDFRONT_DOMAIN: str = ""
    COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID: str = ""
    # Secrets Manager ARN with JSON {key_pair_id, private_key} — preferred in AWS
    COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN: str = ""
    # Or paste PEM directly for local/dev (optional if secret ARN set)
    COURSE_VIDEO_CLOUDFRONT_PRIVATE_KEY_PEM: str = ""
    COURSE_VIDEO_PUBLIC_BASE_URL: str = ""  # local media base URL
    COURSE_VIDEO_LOCAL_MEDIA_DIR: str = ""
    COURSE_VIDEO_SQS_QUEUE_URL: Optional[str] = None
    COURSE_VIDEO_VISIBILITY_TIMEOUT_SECONDS: int = 900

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
    ONBOARDING_RAG_TOP_K: int = 4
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

    # MCP data services (stdio servers for LLM tool discovery)
    MCP_GOOGLE_DRIVE_ENABLED: bool = True

    # Call capture (live meeting / PSTN coaching)
    WEBEX_CLIENT_ID: str = ""
    WEBEX_CLIENT_SECRET: str = ""
    RECALL_API_KEY: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_VOICE_NUMBER: str = ""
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

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"
    # Shown in transactional emails and user-facing copy (not the Supabase API URL).
    PUBLIC_APP_DISPLAY_NAME: str = "SalesNest"
    # Hour (0–23, UTC) after which we may email “streak at risk” if enabled in notification prefs.
    STREAK_RISK_EMAIL_HOUR_UTC: int = 20

    # Transactional email (Resend). If RESEND_API_KEY is unset, invite emails are only logged.
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "SalesNest <info@salesnest.org>"
    # Internal org-admin provisioning (POST /api/internal/provision-org). Unset = route returns 503.
    PROVISION_SERVICE_KEY: str = ""
    # CRM "Request integration" form — replace with your real SalesNest inbox before production
    INTEGRATION_REQUEST_TO_EMAIL: str = "SalesNest Team <jaya@aiowl.org>"
    # Post-call feedback / skip notifications (Resend)
    POST_CALL_NOTIFY_EMAIL: str = "info@salesnest.org"
    # Team onboarding document submission alerts for internal ops
    ONBOARDING_OPS_NOTIFY_EMAIL: str = "info@salesnest.org"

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

    @model_validator(mode="after")
    def apply_course_video_aws_defaults(self):
        """
        Production must talk to the course-video S3 bucket + SQS queue.
        Deploy used to write COURSE_VIDEO_S3_BUCKET= (empty) when GitHub vars
        were unset, which disabled uploads and left stale CloudFront URLs.
        Local scripts that export empty strings still win when DEBUG=True and
        FRONTEND_URL is not salesnest.org.
        """
        frontend = (self.FRONTEND_URL or "").lower()
        is_prod = (not self.DEBUG) or ("salesnest.org" in frontend)
        if not is_prod:
            return self
        if not (self.COURSE_VIDEO_S3_BUCKET or "").strip():
            self.COURSE_VIDEO_S3_BUCKET = _AWSDEV_COURSE_VIDEO_S3_BUCKET
        if not (self.COURSE_VIDEO_SQS_QUEUE_URL or "").strip():
            self.COURSE_VIDEO_SQS_QUEUE_URL = _AWSDEV_COURSE_VIDEO_SQS_QUEUE_URL
        return self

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
