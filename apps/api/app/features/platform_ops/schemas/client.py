from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

LifecycleStatus = Literal["prospect", "onboarding", "active", "at_risk", "suspended"]
HealthStatus = Literal["healthy", "moderate", "at_risk", "suspended", "unknown"]
BulkAction = Literal["suspend", "reactivate", "resend_invites", "retry_enrichment"]


class PendingInvitationOut(BaseModel):
    id: Optional[UUID] = None
    email: str
    role: str
    status: str
    created_at: datetime
    expires_at: datetime


class TeamMemberOut(BaseModel):
    id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: str
    created_at: datetime
    last_login_at: Optional[datetime] = None
    onboarding_completed: bool = False
    invite_status: Optional[str] = None


class AdminUserOut(BaseModel):
    id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    last_login_at: Optional[datetime] = None
    onboarding_completed: bool = False


class ClientUsageOut(BaseModel):
    total_training_sessions: int = 0
    completed_sessions: int = 0
    active_team_members: int = 0
    last_activity_at: Optional[datetime] = None


class SubscriptionOut(BaseModel):
    plan_type: str = "free"
    status: str = "active"
    current_period_end: Optional[datetime] = None
    cancel_at_period_end: bool = False


class IntegrationOut(BaseModel):
    id: UUID
    provider: str
    status: Optional[str] = None
    connection_kind: str
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[str] = None


class OnboardingOut(BaseModel):
    completed: bool = False
    completed_at: Optional[datetime] = None
    started_at: Optional[datetime] = None


class OrgOpsOut(BaseModel):
    internal_owner: Optional[str] = None
    notes: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    risk_flags: List[str] = Field(default_factory=list)
    renewal_date: Optional[str] = None


class OrgSettingsOut(BaseModel):
    hatch_enabled: bool = False
    team_comparison_enabled: bool = True
    workspace_watch_enabled: bool = False
    connection_method: Optional[str] = None


class DnaGapCategoryOut(BaseModel):
    category: str
    label: str
    missing: List[str] = Field(default_factory=list)


class DnaCompletenessOut(BaseModel):
    score: int = 0
    built_at: Optional[datetime] = None
    gap_categories: List[DnaGapCategoryOut] = Field(default_factory=list)
    missing_artifacts: List[str] = Field(default_factory=list)


class CompanyDnaOut(BaseModel):
    exists: bool = False
    company_name: Optional[str] = None
    industry: Optional[str] = None
    company_website: Optional[str] = None
    product_description: Optional[str] = None
    icp_description: Optional[str] = None
    sales_methodology: Optional[str] = None
    dna_built_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    completeness: DnaCompletenessOut = Field(default_factory=DnaCompletenessOut)


class OnboardingStageOut(BaseModel):
    key: str
    label: str
    completed: bool = False
    completed_at: Optional[datetime] = None


class OnboardingFunnelOut(BaseModel):
    stages: List[OnboardingStageOut] = Field(default_factory=list)
    completed_stages: int = 0
    total_stages: int = 0
    progress_pct: int = 0
    current_stage: str = "signup"
    current_stage_label: str = "Organization created"


class EnrichmentJobOut(BaseModel):
    id: str
    source: str
    status: str
    progress_pct: int = 0
    error: Optional[str] = None
    duration_seconds: Optional[int] = None
    created_at: datetime


class EnrichmentStatusOut(BaseModel):
    overall_status: str = "unknown"
    pending_count: int = 0
    running_count: int = 0
    completed_count: int = 0
    failed_count: int = 0
    recent_jobs: List[EnrichmentJobOut] = Field(default_factory=list)


class SalesRampOut(BaseModel):
    status: str = "not_started"
    curriculum_generated: bool = False
    setup_completed: bool = False
    total_courses: int = 0
    published_courses: int = 0
    draft_courses: int = 0
    failed_courses: int = 0
    total_modules: int = 0
    published_modules: int = 0
    draft_modules: int = 0
    failed_modules: int = 0
    progress_pct: int = 0
    last_updated: Optional[datetime] = None


class ChecklistItemOut(BaseModel):
    key: str
    label: str
    completed: bool = False


class PrepChecklistOut(BaseModel):
    items: List[ChecklistItemOut] = Field(default_factory=list)
    completed_count: int = 0
    total_count: int = 0
    progress_pct: int = 0
    onboarding_document_sent: bool = False
    required_data_received: bool = False


class ClientPipelineOut(BaseModel):
    onboarding_funnel: OnboardingFunnelOut
    company_dna: CompanyDnaOut
    enrichment: EnrichmentStatusOut
    sales_ramp: SalesRampOut
    prep_checklist: PrepChecklistOut
    pipeline_status: str = "attention"


class ClientListItem(BaseModel):
    id: UUID
    name: str
    industry: Optional[str] = None
    team_size: Optional[int] = None
    team_member_count: int = 0
    credentials_enabled: bool = True
    invite_sent: bool = False
    lifecycle: LifecycleStatus = "prospect"
    health: HealthStatus = "unknown"
    plan_type: str = "free"
    subscription_status: str = "active"
    internal_owner: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    admin: Optional[AdminUserOut] = None
    usage: ClientUsageOut
    dna_completeness_score: int = 0
    onboarding_stage: str = "signup"
    onboarding_progress_pct: int = 0
    pipeline_status: str = "attention"
    created_at: datetime


class ClientsListResponse(BaseModel):
    items: List[ClientListItem]
    total: int
    page: int
    limit: int


class OnboardingAdminReviewOut(BaseModel):
    status: str = "none"
    submitted_at: Optional[str] = None
    approved_at: Optional[str] = None
    approved_by: Optional[str] = None
    admin_email: Optional[str] = None
    admin_name: Optional[str] = None
    rag_session_id: Optional[str] = None


class ApproveOnboardingResponse(BaseModel):
    success: bool
    message: str
    email: str
    preview_only: bool = False
    email_type: str = "ready"
    onboarding_admin_review: OnboardingAdminReviewOut


class ApproveOnboardingRequest(BaseModel):
    subject: Optional[str] = Field(default=None, max_length=500)
    body_html: Optional[str] = None


class OnboardingReviewFieldOut(BaseModel):
    id: str
    label: str
    section_title: str
    answer: str = ""
    has_answer: bool = False
    gap_status: Optional[str] = None


class OnboardingReviewSectionOut(BaseModel):
    title: str
    fields: List[OnboardingReviewFieldOut] = Field(default_factory=list)


class OnboardingSubmissionReviewPreviewOut(BaseModel):
    eligible: bool
    reason: Optional[str] = None
    recipient_email: Optional[str] = None
    recipient_name: str
    org_name: str
    submitted_at: Optional[str] = None
    submitter_name: Optional[str] = None
    sections: List[OnboardingReviewSectionOut] = Field(default_factory=list)
    closing_notes: Optional[str] = None
    subject: str = ""
    body_html: str = ""
    email_type: str = "ready"
    dna_score: int = 0
    progress_pct: int = 0
    checklist_pct: int = 0
    gap_items: List[OnboardingGapItemOut] = Field(default_factory=list)
    onboarding_admin_review: OnboardingAdminReviewOut = Field(
        default_factory=OnboardingAdminReviewOut
    )


class ClientDetailResponse(BaseModel):
    id: UUID
    name: str
    industry: Optional[str] = None
    team_size: Optional[int] = None
    credentials_enabled: bool = True
    invite_sent: bool = False
    lifecycle: LifecycleStatus = "prospect"
    health: HealthStatus = "unknown"
    admin: Optional[AdminUserOut] = None
    team_members: List[TeamMemberOut] = Field(default_factory=list)
    pending_invitations: List[PendingInvitationOut] = Field(default_factory=list)
    usage: ClientUsageOut
    subscription: SubscriptionOut
    integrations: List[IntegrationOut] = Field(default_factory=list)
    onboarding: OnboardingOut
    ops: OrgOpsOut
    settings: OrgSettingsOut
    pipeline: ClientPipelineOut
    onboarding_admin_review: OnboardingAdminReviewOut = Field(
        default_factory=OnboardingAdminReviewOut
    )
    created_at: datetime
    updated_at: datetime


class CreateClientRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    team_size: int = Field(ge=1, le=500)
    admin_full_name: str = Field(min_length=1, max_length=200)
    admin_email: EmailStr
    industry: Optional[str] = Field(default=None, max_length=200)
    send_invite: bool = True
    email_template_slug: Optional[str] = Field(default="welcome-onboarding", max_length=100)
    internal_owner: Optional[str] = Field(default=None, max_length=200)
    tags: List[str] = Field(default_factory=list)
    notes: Optional[str] = Field(default=None, max_length=5000)


class UpdateClientRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    team_size: Optional[int] = Field(default=None, ge=1, le=500)
    industry: Optional[str] = Field(default=None, max_length=200)
    admin_full_name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    admin_email: Optional[EmailStr] = None
    internal_owner: Optional[str] = Field(default=None, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=5000)
    tags: Optional[List[str]] = None
    risk_flags: Optional[List[str]] = None
    renewal_date: Optional[str] = Field(default=None, max_length=20)


class ToggleCredentialsRequest(BaseModel):
    enabled: bool


class SendInviteResponse(BaseModel):
    success: bool
    message: str
    email: str
    preview_only: bool = False
    temporary_password: Optional[str] = None


class OnboardingGapItemOut(BaseModel):
    question: str
    reason: str
    category: str = "setup"


class OnboardingGapPreviewOut(BaseModel):
    eligible: bool
    reason: Optional[str] = None
    recipient_email: Optional[str] = None
    recipient_name: str
    org_name: str
    progress_pct: int = 0
    dna_score: int = 0
    checklist_pct: int = 0
    gap_items: List[OnboardingGapItemOut] = Field(default_factory=list)
    missing_items: List[str] = Field(default_factory=list)
    subject: str = ""
    body_html: str = ""
    resume_url: str = ""
    last_sent_at: Optional[str] = None


class SendOnboardingGapEmailRequest(BaseModel):
    subject: Optional[str] = Field(default=None, max_length=500)
    body_html: Optional[str] = None


class SendOnboardingGapEmailResponse(BaseModel):
    success: bool
    message: str
    email: str
    preview_only: bool = False


class CreateClientResponse(BaseModel):
    client: ClientDetailResponse
    temporary_password: Optional[str] = None
    invite_sent: bool = False


class BulkActionRequest(BaseModel):
    action: BulkAction
    client_ids: List[UUID] = Field(min_length=1, max_length=100)


class BulkActionResult(BaseModel):
    client_id: UUID
    success: bool
    message: str


class BulkActionResponse(BaseModel):
    results: List[BulkActionResult]
    succeeded: int
    failed: int


class RetryEnrichmentResponse(BaseModel):
    success: bool
    message: str
    retried: Dict[str, int] = Field(default_factory=dict)
