"""
Global core infrastructure — configuration, database, security, HTTP helpers, logging.

Modules:
  - ``config``     — Pydantic BaseSettings (secrets, DB URLs, LLM endpoints)
  - ``database``   — SQLAlchemy async engine and session factory
  - ``security``   — Fernet encryption for OAuth tokens and API keys
  - ``http_helpers`` — correlation IDs, JSON error bodies
  - ``logging_config`` — structured console / JSON logging
  - ``ttl_cache``  — in-process TTL cache
"""

from app.core.config import Settings, settings

__all__ = ["Settings", "settings"]
