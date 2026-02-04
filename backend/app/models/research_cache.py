"""
Research Cache Model - Maps to research_cache table for caching search/scrape results
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class ResearchCache(Base):
    __tablename__ = "research_cache"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Cache key (hash of query or URL)
    cache_key = Column(String(255), unique=True, nullable=False, index=True)

    # Cache type for categorization
    cache_type = Column(String(50), nullable=False)  # 'search', 'webpage', 'enrichment'

    # The cached result
    result = Column(JSONB, nullable=False)

    # Timestamps
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)

    # Analytics
    hit_count = Column(Integer, nullable=False, default=0)

    @property
    def is_expired(self) -> bool:
        """Check if the cache entry has expired"""
        return (
            datetime.utcnow() > self.expires_at.replace(tzinfo=None)
            if self.expires_at
            else True
        )
