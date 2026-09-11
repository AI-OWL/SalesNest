"""
Onboarding Schemas - Pydantic request/response DTOs
"""

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

# --- Legacy schema (backward compat) ---


class CompleteOnboardingPayload(BaseModel):
    """Legacy onboarding payload. Kept for backward compatibility."""

    organization_name: str
    industry: str
    what_they_sell: str
    selling_to: Literal["businesses", "consumers", "employees", "mixed"]


# --- Path selection ---


class OnboardingPathSelection(BaseModel):
    path: Literal["individual", "team", "organization", "owner"] = Field(
        ..., description="The onboarding path chosen by the user"
    )


# --- Individual path ---


class CompleteIndividualOnboardingPayload(BaseModel):
    role_type: Literal["individual_rep", "manager"] = Field(
        ..., description="Whether user is an individual rep or a manager"
    )
    industries: list[str] = Field(..., min_length=1, description="Selected industries")
    outreach_types: list[str] = Field(..., min_length=1, description="Selected outreach types")
    improvement_goals: list[str] = Field(
        ..., min_length=1, description="Selected improvement goals"
    )
    what_selling: str = Field(..., min_length=2, description="What the user sells")
    who_you_sell_to: str = Field(..., min_length=2, description="Who the user sells to")
    company_website: Optional[str] = Field(None, description="Optional company website URL")
    integrations: list[str] = Field(default_factory=list, description="Selected integrations")
    commitment_accepted: bool = Field(..., description="Whether user accepted the commitment")


class IndividualOnboardingResponse(BaseModel):
    success: bool
    onboarding_completed: bool
    account_type: str
    onboarding_path: str
    redirect_to: str
    organization_id: Optional[str] = None


# --- Team path ---


class CompleteTeamOnboardingPayload(BaseModel):
    organization_name: str = Field(..., min_length=2, max_length=255)
    industry: str = Field(..., min_length=1)
    what_selling: str = Field(..., min_length=3)
    team_size: int = Field(..., ge=1)
    lead_acquisition_methods: list[str] = Field(default_factory=list)
    connection_method: Literal["email", "crm", "manual"] = Field(
        ..., description="How the team connects leads"
    )
    team_comparison_enabled: bool = Field(default=True)
    hatch_enabled: bool = Field(default=False)
    company_website: Optional[str] = Field(
        default=None, description="Optional public website; seeds DNA enrichment"
    )
    company_identity: Optional[dict[str, Any]] = Field(
        default=None,
        description="Extended company profile from onboarding (stage, geography, URLs, etc.)",
    )
    what_you_sell_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 2 — product pitch, pricing, ACV, cycle, competitors (JSON)",
    )
    icp_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 3 — ICP, personas, pains, objections, triggers (JSON)",
    )
    great_looks_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Top performers, metrics, ramp gaps, win/loss stories (JSON)",
    )
    culture_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Communication style, values, pride, off-limits (JSON)",
    )
    sales_team_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Sales team structure — geography, headcount, roles (JSON)",
    )
    sales_process_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Sales motion, cycle, ACV, scripts and closing (JSON)",
    )
    onboarding_closing_notes: Optional[str] = Field(
        default=None,
        max_length=8000,
        description="Optional last-minute notes after final review (included in DNA seed, trimmed server-side)",
    )
    rag_session_id: Optional[str] = Field(
        default=None,
        max_length=128,
        description="Onboarding RAG session id — copies gap_report onto profile onboarding_data",
    )
    target_organization_id: Optional[str] = Field(
        default=None,
        description="Owner store DNA: child dealership id (never the group org)",
    )


class TeamOnboardingDraftPayload(BaseModel):
    """Persist team onboarding blocks on the profile before complete-team (draft JSON)."""

    company_identity: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 1 snapshot (merged with prior draft when sent)",
    )
    what_you_sell_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 2 — product / GTM context",
    )
    icp_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 3 — buyer / ICP context",
    )
    great_looks_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 4 — performance culture, metrics, stories",
    )
    culture_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Block 5 — voice, values, compliance boundaries",
    )
    sales_team_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Sales team structure block",
    )
    sales_process_block: Optional[dict[str, Any]] = Field(
        default=None,
        description="Sales process block",
    )
    enrichment: Optional[dict[str, Any]] = Field(
        default=None,
        description="Document excerpts + AI analyzer output from Block 1 continue",
    )
    flow_progress: Optional[dict[str, Any]] = Field(
        default=None,
        description="UI position: main step and embedded wizard indices (merged shallowly into draft)",
    )
    onboarding_closing_notes: Optional[str] = Field(
        default=None,
        max_length=8000,
        description="Optional closing notes (final review); merged onto team_onboarding_draft",
    )
    upload_mode: Optional[Literal["single", "sections"]] = Field(
        default=None,
        description="Simplified team onboarding: one comprehensive document vs per-topic tabs",
    )
    display_dna_pct: Optional[int] = Field(
        default=None,
        ge=0,
        le=100,
        description="Highest DNA % shown during onboarding (gap fill / review); never lowered on merge",
    )
    gap_report: Optional[dict[str, Any]] = Field(
        default=None,
        description="Latest RAG gap report snapshot for admin dashboard DNA % alignment",
    )


class TeamOnboardingDraftResponse(BaseModel):
    success: bool


class TeamOnboardingResponse(BaseModel):
    success: bool
    onboarding_completed: bool
    account_type: str
    onboarding_path: str
    organization_id: str
    redirect_to: str


# --- Invitations ---


class TeamInvitationPayload(BaseModel):
    email: str = Field(..., description="Invitee email address")
    role: Literal["rep", "manager"] = Field(default="rep")


class SendInvitationsPayload(BaseModel):
    invitations: list[TeamInvitationPayload] = Field(..., min_length=1, max_length=50)


class InvitationResponse(BaseModel):
    email: str
    role: str
    status: str
    invite_token: Optional[str] = None


class SendInvitationsResponse(BaseModel):
    success: bool
    sent: int
    invitations: list[InvitationResponse]


class ValidateInvitationResponse(BaseModel):
    valid: bool
    email: Optional[str] = None
    organization_name: Optional[str] = None
    role: Optional[str] = None
    expired: bool = False


class AcceptInvitationResponse(BaseModel):
    success: bool
    organization_id: str
    role: str


# --- Status ---


class OnboardingStatusResponse(BaseModel):
    completed: bool
    account_type: Optional[str] = None
    onboarding_path: Optional[str] = None
    onboarding_data: Optional[dict] = None


class SkipOnboardingResponse(BaseModel):
    success: bool
    onboarding_completed: bool
    organization_id: Optional[str] = None
    role: Optional[str] = None
    redirect_to: str = "/home"


# --- Coach hints (unified onboarding UI) ---


class OnboardingCoachHintsRequest(BaseModel):
    path: Literal["individual", "team"] = Field(..., description="Which onboarding flow is active")
    payload: dict[str, Any] = Field(
        default_factory=dict,
        description="Partial onboarding fields the client has collected so far",
    )


class OnboardingCoachHintsResponse(BaseModel):
    source: Literal["heuristic", "ai"]
    headline: str
    bullets: list[str]


# --- Public copy helper (unauthenticated, pre-auth onboarding) ---


class ImproveDescriptionRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    company_name: str = Field(..., min_length=1, max_length=255)
    industry: str = Field(..., min_length=1, max_length=500)


class ImproveDescriptionResponse(BaseModel):
    improved: str


# --- Step answer suggestions (team onboarding) ---


class OnboardingStepSuggestionsRequest(BaseModel):
    step_key: str = Field(..., min_length=1, max_length=64)
    question_key: str = Field(..., min_length=1, max_length=64)
    context: dict[str, Any] = Field(
        default_factory=dict,
        description="Cumulative onboarding answers + enrichment from client",
    )


class OnboardingStepSuggestionsResponse(BaseModel):
    suggestions: list[str] = Field(default_factory=list)
    hint: Optional[str] = None


# --- Onboarding source analysis (pre-org; no admin gate) ---


class OnboardingAnalyzeSourcesRequest(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=255)
    website_url: Optional[str] = Field(None, max_length=512)
    additional_urls: Optional[list[str]] = Field(default=None, max_length=6)
    product_description: Optional[str] = Field(None, max_length=8000)
    value_proposition: Optional[str] = Field(None, max_length=2000)
    document_text: Optional[str] = Field(None, max_length=120000)


class OnboardingAnalyzeSourcesResponse(BaseModel):
    industry: str
    company_description: str
    icp_description: str
    prospect_roles: list[str]
    prospect_company_size_range: str
    sales_methodology: str
    common_objections: list[str]
    core_value_proposition: str
    website_scraped: bool
    sources_used: list[str]
    analyst_snapshot: str = ""
    competitive_context: str = ""
    market_signals: str = ""
    org_culture_ethics: str = ""
    gaps_and_risks: str = ""
    scraped_url_excerpts: list[dict[str, Any]] = Field(default_factory=list)


class OnboardingExtractDocumentResponse(BaseModel):
    text: str
    char_count: int
    source_type: str


class AcknowledgeDnaReviewResponse(BaseModel):
    success: bool
    onboarding_completed: bool = True
    redirect_to: str = "/library/create?cohort=new_hire&from=onboarding"


class AcknowledgeDnaReviewRequest(BaseModel):
    """Optional client DNA % — must match the score shown during review (>= 80%)."""

    dna_pct: Optional[int] = Field(None, ge=0, le=100)
    target_organization_id: Optional[str] = Field(
        default=None,
        description="Dealership whose DNA is being confirmed (owner child unit)",
    )
    copy_to_organization_ids: Optional[list[str]] = Field(
        default=None,
        description="After confirm, duplicate independent company_dna rows onto these stores",
    )
