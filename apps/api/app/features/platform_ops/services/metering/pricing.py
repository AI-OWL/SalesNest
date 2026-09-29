from __future__ import annotations

from typing import Dict, List

from app.features.platform_ops.schemas.metering import QuotaStatus, QuotaStatusOut, WorkflowKey

# Blended LLM cost in cents per 1,000 tokens (input+output weighted).
DEFAULT_RATE_CENTS_PER_1K = 15

WORKFLOW_RATES_CENTS_PER_1K: Dict[WorkflowKey, int] = {
    "dna_enrich": 18,
    "module_generation": 16,
    "sales_ramp": 14,
    "course_conversation": 12,
    "session_analysis": 10,
    "coaching": 13,
    "lead_research": 20,
    "telephony": 0,
}

WORKFLOW_LABELS: Dict[WorkflowKey, str] = {
    "dna_enrich": "DNA enrichment",
    "module_generation": "Module generation",
    "sales_ramp": "Sales ramp / curriculum",
    "course_conversation": "Course AI chat",
    "session_analysis": "Session analysis",
    "coaching": "AI coaching",
    "lead_research": "Lead research",
    "telephony": "Telephony / dialer",
}

WORKFLOW_SOURCE_TABLES: Dict[WorkflowKey, List[str]] = {
    "dna_enrich": ["company_dna", "module_jobs"],
    "module_generation": ["module_jobs"],
    "sales_ramp": ["module_jobs", "hatch_course_conversations"],
    "course_conversation": ["hatch_course_conversations"],
    "session_analysis": ["session_report_cards"],
    "coaching": ["coach_conversations"],
    "lead_research": ["scouting_reports"],
    "telephony": ["dialer_numbers", "dialer_calls"],
}

WORKFLOW_PROVIDERS: Dict[WorkflowKey, str] = {
    "dna_enrich": "OpenAI / Anthropic",
    "module_generation": "OpenAI / Anthropic",
    "sales_ramp": "OpenAI / Anthropic",
    "course_conversation": "OpenAI / Anthropic",
    "session_analysis": "OpenAI / Anthropic",
    "coaching": "OpenAI / Anthropic",
    "lead_research": "Perplexity + enrichment APIs",
    "telephony": "Twilio",
}

WORKFLOW_DESCRIPTIONS: Dict[WorkflowKey, str] = {
    "dna_enrich": "Company Information profile generation and enrichment jobs",
    "module_generation": "AI-generated training module content from files or wizard",
    "sales_ramp": "Sales ramp curriculum creation and course AI conversations",
    "course_conversation": "Interactive AI chat inside Hatch training courses",
    "session_analysis": "Post-session report cards and performance analysis",
    "coaching": "AI sales coaching conversations",
    "lead_research": "Lead scouting reports with web research and enrichment",
    "telephony": "Dialer phone numbers and voice/SMS infrastructure",
}

# Fallback token estimates when usage rows have no measured tokens.
WORKFLOW_DEFAULT_TOKENS: Dict[WorkflowKey, int] = {
    "dna_enrich": 12_000,
    "module_generation": 8_000,
    "sales_ramp": 2_500,
    "course_conversation": 1_200,
    "session_analysis": 3_500,
    "coaching": 2_000,
    "lead_research": 5_000,
    "telephony": 0,
}

PLAN_QUOTA_CENTS: Dict[str, int] = {
    "free": 2_500,
    "starter": 10_000,
    "pro": 50_000,
    "growth": 50_000,
    "enterprise": 200_000,
    "custom": 500_000,
}

WARNING_THRESHOLD_PCT = 80


def cents_to_usd(cents: int) -> float:
    return round(cents / 100, 2)


def tokens_to_cost_cents(tokens: int, workflow: WorkflowKey) -> int:
    if workflow == "telephony":
        return 0
    rate = WORKFLOW_RATES_CENTS_PER_1K.get(workflow, DEFAULT_RATE_CENTS_PER_1K)
    return max(0, round((tokens / 1000) * rate))


def estimate_tokens(workflow: WorkflowKey, event_count: int, measured_tokens: int) -> int:
    if measured_tokens > 0:
        return measured_tokens
    if event_count <= 0:
        return 0
    return event_count * WORKFLOW_DEFAULT_TOKENS.get(workflow, 1000)


def quota_for_plan(plan_type: str) -> int:
    return PLAN_QUOTA_CENTS.get((plan_type or "free").lower(), PLAN_QUOTA_CENTS["free"])


def build_quota_status(plan_type: str, used_cents: int) -> QuotaStatusOut:
    quota_cents = quota_for_plan(plan_type)
    if quota_cents <= 0:
        return QuotaStatusOut(
            plan_type=plan_type,
            quota_cents=0,
            used_cents=used_cents,
            used_pct=0,
            remaining_cents=0,
            status="unlimited",
            overage_cents=0,
        )

    used_pct = min(999, round((used_cents / quota_cents) * 100))
    remaining = max(0, quota_cents - used_cents)
    overage = max(0, used_cents - quota_cents)

    if used_pct >= 100:
        status: QuotaStatus = "overage"
    elif used_pct >= WARNING_THRESHOLD_PCT:
        status = "warning"
    else:
        status = "healthy"

    return QuotaStatusOut(
        plan_type=plan_type,
        quota_cents=quota_cents,
        used_cents=used_cents,
        used_pct=used_pct,
        remaining_cents=remaining,
        status=status,
        overage_cents=overage,
        warning_threshold_pct=WARNING_THRESHOLD_PCT,
    )


def workflow_label(workflow: WorkflowKey) -> str:
    return WORKFLOW_LABELS.get(workflow, workflow.replace("_", " ").title())


def pct_of_total(part: int, total: int) -> int:
    if total <= 0:
        return 0
    return round((part / total) * 100)


def workflow_source_tables(workflow: WorkflowKey) -> List[str]:
    return WORKFLOW_SOURCE_TABLES.get(workflow, [])


def workflow_provider(workflow: WorkflowKey) -> str:
    return WORKFLOW_PROVIDERS.get(workflow, "Unknown")


def workflow_description(workflow: WorkflowKey) -> str:
    return WORKFLOW_DESCRIPTIONS.get(workflow, "")


def workflow_rate_cents_per_1k(workflow: WorkflowKey) -> int:
    return WORKFLOW_RATES_CENTS_PER_1K.get(workflow, DEFAULT_RATE_CENTS_PER_1K)


def cost_model_for_workflow(workflow: WorkflowKey) -> str:
    if workflow == "telephony":
        return "fixed_monthly"
    if workflow == "lead_research":
        return "record_cost"
    return "token_based"
