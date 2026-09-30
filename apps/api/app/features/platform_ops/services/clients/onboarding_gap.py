"""Onboarding gap detection and follow-up email content for admin-triggered outreach."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

from app.features.platform_ops.schemas.client import (
    ClientPipelineOut,
    OnboardingGapItemOut,
    OnboardingGapPreviewOut,
)
from app.features.platform_ops.settings_bridge import get_settings

ONBOARDING_GAP_THRESHOLD = 75

UPLOAD_SECTIONS: Tuple[Dict[str, str], ...] = (
    {
        "id": "company",
        "title": "Company overview",
        "reason": "Helps us understand who you are, how you are positioned, and what makes your business unique.",
    },
    {
        "id": "product",
        "title": "Products & services",
        "reason": "We use this to explain what you sell, how it works, and how you price it in AI training.",
    },
    {
        "id": "icp",
        "title": "Ideal customer profile",
        "reason": "Tells us who you sell to — buyer personas, firmographics, and the problems you solve.",
    },
    {
        "id": "objections",
        "title": "Objections & responses",
        "reason": "Battle cards and objection guides keep reps sharp in realistic roleplays.",
    },
    {
        "id": "sales-process",
        "title": "Sales process",
        "reason": "Playbooks and stage definitions show how deals move through your funnel.",
    },
    {
        "id": "team-culture",
        "title": "Team & training",
        "reason": "Onboarding and coaching materials shape how your team sells and ramps.",
    },
    {
        "id": "anything-else",
        "title": "Additional information",
        "reason": "Optional extra context — case studies, customer stories, or notes that do not fit above.",
    },
)

UPLOAD_SECTION_BY_ID = {section["id"]: section for section in UPLOAD_SECTIONS}

DNA_FIELD_REASONS: Dict[str, str] = {
    "Company name": "Used to personalize training, reports, and workspace branding.",
    "Company description": "Gives AI context on your positioning and value story.",
    "Company one-pager": "A concise overview accelerates Company Information autofill.",
    "Website": "Helps verify your brand and pull public positioning context.",
    "Industry": "Aligns scenarios and benchmarks to your market.",
    "Product description": "Powers product-specific roleplay prompts and talk tracks.",
    "ICP description": "Targets the right buyer personas in practice sessions.",
    "Value propositions": "Ensures reps practice articulating your core differentiators.",
    "ICP profile": "Detailed ICP data improves account targeting in training.",
    "Objections profile": "Prepares reps for the objections they will hear most often.",
    "Competitors profile": "Supports competitive positioning drills and battle cards.",
    "Sales methodology": "Matches training flows to how your team actually sells.",
    "Pricing context": "Helps reps discuss pricing confidently and consistently.",
    "Source files": "Underlying documents feed autofill and keep DNA up to date.",
}

CHECKLIST_REASONS: Dict[str, str] = {
    "company_dna": "Company Information powers AI roleplays tailored to your product and ICP.",
    "sales_outcomes": "Defined outcomes help us measure ramp success and tailor scenarios.",
    "product_context": "Product context ensures training reflects what your team actually sells.",
    "completion_rules": "Completion rules set expectations for when reps are ready to sell.",
    "invite_new_hires": "Inviting hires lets them start training in your configured workspace.",
    "training_structure": "Training structure organizes modules around your sales motion.",
    "generate_curriculum": "Generated curriculum turns your DNA into ready-to-run courses.",
}


def build_resume_url(
    *,
    org_id: str,
    rag_session_id: Optional[str] = None,
    gap_section_ids: Optional[List[str]] = None,
) -> str:
    settings = get_settings()
    base = (settings.salesnest_app_url or "https://salesnest.org").strip().rstrip("/")
    org = quote(str(org_id), safe="")
    session = quote(str(rag_session_id), safe="") if rag_session_id else ""
    gaps = quote(",".join(gap_section_ids or []), safe="") if gap_section_ids else ""

    if rag_session_id and gap_section_ids:
        path = f"/onboarding/team?resume=1&org={org}&session={session}&gaps={gaps}"
    else:
        path = f"/onboarding/team?org={org}"
    return f"{base}{path}" if base else path


def _upload_question(section: Dict[str, str]) -> str:
    return f"Upload documents for: {section['title']}"


def _gap_items_from_report(gap_report: Optional[Dict[str, Any]]) -> List[OnboardingGapItemOut]:
    if not gap_report or not isinstance(gap_report, dict):
        return []

    items: List[OnboardingGapItemOut] = []
    seen: set[str] = set()
    sections = gap_report.get("sections") or []
    for entry in sections:
        if not isinstance(entry, dict) or entry.get("status") == "complete":
            continue
        section_id = str(entry.get("section_id") or "").strip()
        meta = UPLOAD_SECTION_BY_ID.get(section_id)
        if not meta:
            label = str(entry.get("label") or section_id.replace("-", " ").title())
            question = f"Upload documents for: {label}"
            reason = "We need at least one document for this onboarding section."
        else:
            question = _upload_question(meta)
            reason = meta["reason"]
        if question in seen:
            continue
        seen.add(question)
        items.append(
            OnboardingGapItemOut(
                question=question,
                reason=reason,
                category="upload",
            )
        )
    return items


def _gap_items_from_dna(pipeline: ClientPipelineOut) -> List[OnboardingGapItemOut]:
    items: List[OnboardingGapItemOut] = []
    seen: set[str] = set()
    for label in pipeline.company_dna.completeness.missing_artifacts:
        normalized = label.strip()
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        items.append(
            OnboardingGapItemOut(
                question=f"Provide: {normalized}",
                reason=DNA_FIELD_REASONS.get(
                    normalized,
                    "This Company Information field is required to finish onboarding setup.",
                ),
                category="dna",
            )
        )
    return items


def _gap_items_from_checklist(pipeline: ClientPipelineOut) -> List[OnboardingGapItemOut]:
    items: List[OnboardingGapItemOut] = []
    seen: set[str] = set()
    for item in pipeline.prep_checklist.items:
        if item.completed:
            continue
        question = f"Complete setup step: {item.label}"
        if question in seen:
            continue
        seen.add(question)
        items.append(
            OnboardingGapItemOut(
                question=question,
                reason=CHECKLIST_REASONS.get(
                    item.key,
                    "This setup step is still required to reach full onboarding readiness.",
                ),
                category="setup",
            )
        )
    return items


def collect_gap_items(
    pipeline: ClientPipelineOut,
    *,
    onboarding_data: Optional[Dict[str, Any]] = None,
) -> List[OnboardingGapItemOut]:
    gap_report = None
    if onboarding_data and isinstance(onboarding_data, dict):
        raw = onboarding_data.get("gap_report")
        if isinstance(raw, dict):
            gap_report = raw

    upload_items = _gap_items_from_report(gap_report)
    if not upload_items and pipeline.onboarding_funnel.progress_pct < ONBOARDING_GAP_THRESHOLD:
        # No stored gap report yet — surface all upload topics as guidance.
        upload_items = [
            OnboardingGapItemOut(
                question=_upload_question(section),
                reason=section["reason"],
                category="upload",
            )
            for section in UPLOAD_SECTIONS
            if section["id"] != "anything-else"
        ]

    dna_items = (
        _gap_items_from_dna(pipeline)
        if pipeline.company_dna.completeness.score < ONBOARDING_GAP_THRESHOLD
        else []
    )
    checklist_items = (
        _gap_items_from_checklist(pipeline)
        if pipeline.prep_checklist.progress_pct < ONBOARDING_GAP_THRESHOLD
        else []
    )

    combined: List[OnboardingGapItemOut] = []
    seen: set[str] = set()
    for item in [*upload_items, *dna_items, *checklist_items]:
        if item.question in seen:
            continue
        seen.add(item.question)
        combined.append(item)
    return combined


def collect_missing_items(gap_items: List[OnboardingGapItemOut]) -> List[str]:
    return [item.question for item in gap_items]


def is_gap_follow_up_eligible(
    pipeline: ClientPipelineOut,
    gap_items: List[OnboardingGapItemOut],
) -> tuple[bool, Optional[str]]:
    funnel_pct = pipeline.onboarding_funnel.progress_pct
    dna_score = pipeline.company_dna.completeness.score
    checklist_pct = pipeline.prep_checklist.progress_pct

    if (
        funnel_pct >= ONBOARDING_GAP_THRESHOLD
        and dna_score >= ONBOARDING_GAP_THRESHOLD
        and checklist_pct >= ONBOARDING_GAP_THRESHOLD
    ):
        return False, "Onboarding is at or above 75% across funnel, DNA, and checklist."

    if not gap_items:
        return False, "No missing onboarding items were detected."

    return True, None


def build_gap_preview(
    *,
    org_id: str,
    org_name: str,
    recipient_name: str,
    recipient_email: Optional[str],
    pipeline: ClientPipelineOut,
    subject: str,
    body_html: str,
    resume_url: str,
    last_sent_at: Optional[str] = None,
    onboarding_data: Optional[Dict[str, Any]] = None,
) -> OnboardingGapPreviewOut:
    gap_items = collect_gap_items(pipeline, onboarding_data=onboarding_data)
    eligible, reason = is_gap_follow_up_eligible(pipeline, gap_items)
    missing = collect_missing_items(gap_items)

    return OnboardingGapPreviewOut(
        eligible=eligible,
        reason=reason,
        recipient_email=recipient_email,
        recipient_name=recipient_name,
        org_name=org_name,
        progress_pct=pipeline.onboarding_funnel.progress_pct,
        dna_score=pipeline.company_dna.completeness.score,
        checklist_pct=pipeline.prep_checklist.progress_pct,
        gap_items=gap_items,
        missing_items=missing,
        subject=subject,
        body_html=body_html,
        resume_url=resume_url,
        last_sent_at=last_sent_at,
    )
