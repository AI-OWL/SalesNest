from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from app.features.platform_ops.schemas.client import (
    ChecklistItemOut,
    CompanyDnaOut,
    DnaCompletenessOut,
    DnaGapCategoryOut,
    EnrichmentJobOut,
    EnrichmentStatusOut,
    OnboardingFunnelOut,
    OnboardingStageOut,
    PrepChecklistOut,
    SalesRampOut,
)

DNA_FIELD_GROUPS: Dict[str, List[Tuple[str, str]]] = {
    "company_profile": [
        ("company_name", "Company name"),
        ("company_description", "Company description"),
        ("company_one_pager", "Company one-pager"),
        ("company_website", "Website"),
        ("industry", "Industry"),
    ],
    "product_icp": [
        ("product_description", "Product description"),
        ("icp_description", "ICP description"),
        ("value_propositions", "Value propositions"),
        ("icp_profile", "ICP profile"),
    ],
    "sales_context": [
        ("objections_profile", "Objections profile"),
        ("competitors_profile", "Competitors profile"),
        ("sales_methodology", "Sales methodology"),
        ("pricing_context", "Pricing context"),
    ],
    "artifacts": [
        ("source_files", "Source files"),
    ],
}


def _is_filled(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    if isinstance(value, (list, dict)):
        return len(value) > 0
    return True


def compute_dna_completeness(dna: Optional[Dict[str, Any]]) -> DnaCompletenessOut:
    if not dna:
        return DnaCompletenessOut(
            score=0,
            built_at=None,
            gap_categories=[
                DnaGapCategoryOut(
                    category=cat,
                    label=cat.replace("_", " ").title(),
                    missing=[label for _, label in fields],
                )
                for cat, fields in DNA_FIELD_GROUPS.items()
            ],
            missing_artifacts=[
                label for fields in DNA_FIELD_GROUPS.values() for _, label in fields
            ],
        )

    filled = 0
    total = 0
    gap_categories: List[DnaGapCategoryOut] = []
    missing_artifacts: List[str] = []

    for category, fields in DNA_FIELD_GROUPS.items():
        missing_in_cat: List[str] = []
        for field_key, field_label in fields:
            total += 1
            if _is_filled(dna.get(field_key)):
                filled += 1
            else:
                missing_in_cat.append(field_label)
                missing_artifacts.append(field_label)
        if missing_in_cat:
            gap_categories.append(
                DnaGapCategoryOut(
                    category=category,
                    label=category.replace("_", " ").title(),
                    missing=missing_in_cat,
                )
            )

    score = round((filled / total) * 100) if total else 0

    return DnaCompletenessOut(
        score=score,
        built_at=dna.get("dna_built_at"),
        gap_categories=gap_categories,
        missing_artifacts=missing_artifacts,
    )


def build_company_dna_out(
    dna: Optional[Dict[str, Any]], completeness: DnaCompletenessOut
) -> CompanyDnaOut:
    if not dna:
        return CompanyDnaOut(exists=False, completeness=completeness)

    return CompanyDnaOut(
        exists=True,
        company_name=dna.get("company_name"),
        industry=dna.get("industry"),
        company_website=dna.get("company_website"),
        product_description=dna.get("product_description"),
        icp_description=dna.get("icp_description"),
        sales_methodology=dna.get("sales_methodology"),
        dna_built_at=dna.get("dna_built_at"),
        updated_at=dna.get("updated_at"),
        completeness=completeness,
    )


def build_onboarding_funnel(
    funnel_raw: Dict[str, Any],
    *,
    invite_sent: bool,
    dna_exists: bool,
    dna_score: int,
    hatch_setup_done: bool,
    curriculum_generated: bool,
    org_onboarding_done: bool,
) -> OnboardingFunnelOut:
    settings = funnel_raw.get("settings") or {}
    if isinstance(settings, str):
        settings = {}

    org_created = funnel_raw.get("org_created_at")
    team_count = funnel_raw.get("team_count") or 0
    session_count = funnel_raw.get("session_count") or 0
    admin_onboarding = funnel_raw.get("admin_onboarding_done") or org_onboarding_done

    stages = [
        OnboardingStageOut(
            key="signup",
            label="Organization created",
            completed=bool(org_created),
            completed_at=org_created,
        ),
        OnboardingStageOut(
            key="admin_invited",
            label="Admin invite sent",
            completed=invite_sent or bool(settings.get("invite_sent_at")),
            completed_at=settings.get("invite_sent_at"),
        ),
        OnboardingStageOut(
            key="admin_onboarded",
            label="Admin onboarding complete",
            completed=bool(admin_onboarding),
        ),
        OnboardingStageOut(
            key="company_dna_started",
            label="Company Information started",
            completed=dna_exists,
        ),
        OnboardingStageOut(
            key="company_dna_complete",
            label="Company Information complete",
            completed=dna_score >= 80 or bool(funnel_raw.get("dna_built_at")),
        ),
        OnboardingStageOut(
            key="hatch_setup",
            label="Hatch setup complete",
            completed=hatch_setup_done,
        ),
        OnboardingStageOut(
            key="curriculum_generated",
            label="Sales ramp curriculum generated",
            completed=curriculum_generated,
        ),
        OnboardingStageOut(
            key="first_team_usage",
            label="First active team usage",
            completed=session_count > 0 or team_count > 1,
        ),
    ]

    completed_count = sum(1 for s in stages if s.completed)
    current_stage = next((s for s in reversed(stages) if s.completed), stages[0])

    return OnboardingFunnelOut(
        stages=stages,
        completed_stages=completed_count,
        total_stages=len(stages),
        progress_pct=round((completed_count / len(stages)) * 100),
        current_stage=current_stage.key,
        current_stage_label=current_stage.label,
    )


def build_enrichment_status(data: Dict[str, Any]) -> EnrichmentStatusOut:
    leads_map = {r["enrichment_status"]: r["count"] for r in data.get("leads_by_status", [])}
    contacts_map = {r["enrichment_status"]: r["count"] for r in data.get("contacts_by_status", [])}

    pending = (
        leads_map.get("pending", 0)
        + contacts_map.get("not_started", 0)
        + contacts_map.get("pending", 0)
    )
    running = leads_map.get("in_progress", 0) + contacts_map.get("in_progress", 0)
    completed = leads_map.get("completed", 0) + contacts_map.get("completed", 0)
    failed = leads_map.get("failed", 0) + contacts_map.get("failed", 0)

    if running > 0:
        overall = "running"
    elif failed > 0 and pending == 0:
        overall = "failed"
    elif completed > 0 and pending == 0 and running == 0:
        overall = "success"
    elif pending > 0:
        overall = "pending"
    else:
        overall = "unknown"

    jobs = [
        EnrichmentJobOut(
            id=str(j["id"]),
            source=j["source"],
            status=j["status"],
            progress_pct=j.get("progress_pct") or 0,
            error=j.get("error"),
            duration_seconds=j.get("duration_seconds"),
            created_at=j["created_at"],
        )
        for j in data.get("recent_jobs", [])
    ]

    return EnrichmentStatusOut(
        overall_status=overall,
        pending_count=pending,
        running_count=running,
        completed_count=completed,
        failed_count=failed,
        recent_jobs=jobs,
    )


def build_sales_ramp(
    hatch_config: Optional[Dict[str, Any]],
    courses_summary: Dict[str, Any],
) -> SalesRampOut:
    module_statuses = courses_summary.get("module_statuses") or {}
    failed_modules = module_statuses.get("failed", 0)
    draft_modules = module_statuses.get("draft", 0)
    published_modules = module_statuses.get("published", 0)
    total_modules = sum(module_statuses.values())

    curriculum_generated = bool(hatch_config and hatch_config.get("curriculum_generated"))
    setup_completed = bool(hatch_config and hatch_config.get("setup_completed"))

    if failed_modules > 0:
        status = "failed"
    elif curriculum_generated and published_modules > 0:
        status = "complete"
    elif draft_modules > 0 or courses_summary.get("draft_courses", 0) > 0:
        status = "in_progress"
    elif setup_completed:
        status = "ready"
    else:
        status = "not_started"

    progress = 0
    if total_modules > 0:
        progress = round((published_modules / total_modules) * 100)
    elif curriculum_generated:
        progress = 100

    return SalesRampOut(
        status=status,
        curriculum_generated=curriculum_generated,
        setup_completed=setup_completed,
        total_courses=courses_summary.get("total_courses") or 0,
        published_courses=courses_summary.get("published_courses") or 0,
        draft_courses=courses_summary.get("draft_courses") or 0,
        failed_courses=courses_summary.get("failed_courses") or 0,
        total_modules=total_modules,
        published_modules=published_modules,
        draft_modules=draft_modules,
        failed_modules=failed_modules,
        progress_pct=progress,
        last_updated=courses_summary.get("last_updated"),
    )


CHECKLIST_LABELS = {
    "company_dna": "Company Information uploaded",
    "sales_outcomes": "Sales outcomes defined",
    "product_context": "Product context added",
    "completion_rules": "Completion rules set",
    "invite_new_hires": "New hires invited",
    "training_structure": "Training structure configured",
    "generate_curriculum": "Curriculum generated",
}


def build_prep_checklist(
    hatch_config: Optional[Dict[str, Any]],
    *,
    invite_sent: bool,
    dna_score: int,
) -> PrepChecklistOut:
    progress = (hatch_config or {}).get("setup_checklist_progress") or {}
    if isinstance(progress, str):
        progress = {}

    items: List[ChecklistItemOut] = []
    for key, label in CHECKLIST_LABELS.items():
        done = bool(progress.get(key))
        if key == "company_dna" and dna_score >= 50:
            done = True
        if key == "invite_new_hires" and invite_sent:
            done = True
        items.append(ChecklistItemOut(key=key, label=label, completed=done))

    completed = sum(1 for i in items if i.completed)
    onboarding_doc_sent = invite_sent or bool(progress.get("onboarding_doc_sent"))

    return PrepChecklistOut(
        items=items,
        completed_count=completed,
        total_count=len(items),
        progress_pct=round((completed / len(items)) * 100) if items else 0,
        onboarding_document_sent=onboarding_doc_sent,
        required_data_received=dna_score >= 50 and completed >= len(items) // 2,
    )


def build_pipeline_summary(
    funnel: OnboardingFunnelOut,
    dna_score: int,
    enrichment: EnrichmentStatusOut,
    sales_ramp: SalesRampOut,
) -> str:
    if enrichment.overall_status == "failed" or sales_ramp.status == "failed":
        return "blocked"
    if dna_score < 50 or funnel.progress_pct < 50 or enrichment.overall_status == "running":
        return "attention"
    if funnel.progress_pct >= 80 and dna_score >= 80:
        return "healthy"
    return "attention"
