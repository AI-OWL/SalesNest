"""
Prompt context dataclasses — structured data passed into Jinja2 templates.
"""

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class SellerContext:
    """What the sales rep sells — injected so the bot can generate contextual objections."""

    company_name: Optional[str] = None
    industry: Optional[str] = None
    product_description: Optional[str] = None
    value_proposition: Optional[str] = None
    icp_description: Optional[str] = None
    prospect_roles: List[str] = field(default_factory=list)
    sales_methodology: Optional[str] = None
    common_objections: List[str] = field(default_factory=list)
    common_buying_scenarios: List[str] = field(default_factory=list)
    what_selling: Optional[str] = None


@dataclass
class ProspectContext:
    """The buyer persona the AI will roleplay as."""

    name: str = "Prospect"
    job_title: Optional[str] = None
    company_name: Optional[str] = None
    industry: Optional[str] = None
    background: Optional[str] = None
    objections: List[str] = field(default_factory=list)
    pain_points: List[str] = field(default_factory=list)
    fit_level: str = "good"
    fit_gaps: List[str] = field(default_factory=list)
    disqualifying_reasons: List[str] = field(default_factory=list)
    system_prompt: Optional[str] = None


@dataclass
class ScoutingReportContext:
    """Data from a lead's scouting report — enriches identity_lead template."""

    professional_background: Optional[Any] = None
    personality_profile: Optional[Dict] = None
    conversation_starters: Optional[Dict] = None
    executive_summary: Optional[str] = None
    recommended_approach: Optional[str] = None


@dataclass
class PromptContext:
    """Top-level context object passed to every template render."""

    call_type: str  # "train_on_lead" or "playground"
    prospect: ProspectContext = field(default_factory=ProspectContext)
    disc_type: str = "D"
    personality_type_16: Optional[str] = None
    seller: Optional[SellerContext] = None
    scouting_report: Optional[ScoutingReportContext] = None
    current_emotion: str = "neutral"
    scenario: Optional[str] = None
