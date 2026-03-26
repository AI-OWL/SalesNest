"""
Structured social scrape payloads (dataclasses only — not ORM).
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional


@dataclass
class LinkedInData:
    available: bool = False
    headline: str = ""
    current_role: str = ""
    company: str = ""
    past_roles: List[str] = field(default_factory=list)
    skills: List[str] = field(default_factory=list)
    about: str = ""
    recent_posts: List[str] = field(default_factory=list)
    connection_tier: str = ""  # e.g. "500+", "unknown"
    profile_url: str = ""


@dataclass
class FacebookData:
    available: bool = False
    posts: List[str] = field(default_factory=list)
    reactions: Dict[str, int] = field(default_factory=dict)
    bio: str = ""
    profile_photo_alt: str = ""


@dataclass
class TwitterData:
    available: bool = False
    tweets: List[str] = field(default_factory=list)
    retweet_ratio: float = 0.0
    reply_ratio: float = 0.0
    avg_polarity: float = 0.0
    top_hashtags: List[str] = field(default_factory=list)
    emoji_frequency: Dict[str, int] = field(default_factory=dict)


@dataclass
class InstagramData:
    available: bool = False
    bio: str = ""
    captions: List[str] = field(default_factory=list)
    hashtags: List[str] = field(default_factory=list)


@dataclass
class TextSnippet:
    source_url: str
    text: str
    date: Optional[str] = None


@dataclass
class WebData:
    available: bool = False
    snippets: List[TextSnippet] = field(default_factory=list)


@dataclass
class SocialProfile:
    lead_id: str
    name: str
    location: Optional[str]
    age: Optional[int]
    linkedin: LinkedInData
    facebook: FacebookData
    twitter: TwitterData
    instagram: InstagramData
    web: WebData
    scraped_at: datetime
    gender_signals: List[str] = field(default_factory=list)

    def to_jsonable(self) -> Dict[str, Any]:
        """Serialize for JSONB (nested dataclasses → dicts)."""

        def conv(o: Any) -> Any:
            if hasattr(o, "__dataclass_fields__"):
                return {k: conv(v) for k, v in o.__dict__.items()}
            if isinstance(o, datetime):
                return o.isoformat()
            if isinstance(o, list):
                return [conv(x) for x in o]
            if isinstance(o, dict):
                return {k: conv(v) for k, v in o.items()}
            return o

        return conv(self)
