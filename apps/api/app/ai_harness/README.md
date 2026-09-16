# AI Engineering Harness (`app.ai_harness`)

Cross-cutting infrastructure every AI-generating surface in SalesNest must pass through.
Implements the **AI Engineering Guardrails & Harness Specification**.

**Core principle:** Agent Proposes, Human Disposes — no Medium/High-risk AI write reaches a ground-truth surface without a logged human approval.

## Relationship to `llm_guardrails`

| Package | Owns |
|---------|------|
| `app.llm_guardrails` | Pre-delivery doors for Hatch quizzes, course scripts, voice prompt shape, LLM-as-judge fact checks |
| `app.ai_harness` | Approval gates, grounding/numeric/causality, tenancy isolation, confidence, eval/shadow/canary, observability, human-review sampling, output why/sanity/PII |

Use both: generate → `llm_guardrails` shape/judge → `ai_harness` grounding/confidence/why → approval gate before any write.

## Package map

| Module | Spec parts |
|--------|------------|
| `inventory.py` | Part 1 — 14 capabilities + risk tiers |
| `approval/` | Parts 2, 3.5 — approval gate, bulk policy, reversibility snapshots |
| `grounding/` | Part 3.2–3.3 — retrieval fail-closed, citations, numeric separation, causality |
| `tenancy/` | Part 7 — tenant-scoped retrieval + anonymized peer aggregates |
| `voice/` | Parts 3.1, 3.4 — injection scan, toxicity, grading/persona separation |
| `confidence.py` | Item 5 — confidence bands + suppress/flag |
| `output/` | Parts 3.4, 4 — why contract, sanity bounds, PII scrub |
| `eval/` | Part 5 — golden datasets, regression gate, shadow, canary |
| `observability/` | Part 6 — decision logs, metrics, incident playbook |
| `sampling/` | Part 5.2 — post-approval spot review + decline-rate alerts |

## Quick usage

```python
from app.ai_harness import (
    ApprovalGate,
    HumanDecision,
    score_suggestion_confidence,
    require_why_fields,
    retrieve_grounding,
    require_grounding,
    GroundingDocument,
)

# 1) Ground a DNA claim (fail closed)
result = retrieve_grounding(
    tenant_id=str(org_id),
    query="CX-5 MSRP",
    corpus=dna_docs,  # GroundingDocument list, already tenant-owned
)
require_grounding(result, claim_label="MSRP")

# 2) Confidence before surfacing a suggestion
conf = score_suggestion_confidence(
    citation_count=len(result.citations()),
    retrieval_hit=result.ok,
    signal_strength=0.7,
)

# 3) Record approval, then require permit before write
gate = ApprovalGate()
gate.record_decision(
    action_id=action_id,
    tenant_id=str(group_id),
    decided_by=str(user_id),
    decision=HumanDecision.APPROVED,
    request_type="dna_update",
    prior_state={"body": old_dna},
)
permit = gate.require_approval_before_write(
    action_id=action_id,
    tenant_id=str(group_id),
    request_type="dna_update",
)
# ... apply change using permit; rollback via gate.rollback(snapshot_id)
```

## Wired today

- **Agent Briefing** action decisions / bulk-approve use `resolve_bulk_policy` + `ApprovalGate` + decision logging + human-review sampling (see `owner_portfolio/briefing/builders.py`).
- **Action items** attach confidence scores via `score_suggestion_confidence`.
- Existing voice role isolation (`app.voice.persona.role_isolation`) is extended by `ai_harness.voice`.

## Adding a new AI surface

1. Register it in `inventory.AI_CAPABILITIES` with a risk tier.
2. Route generation through grounding + numeric separation if it asserts facts/numbers.
3. Attach `why` via `build_why` / `require_why_fields` before any UI payload ships.
4. If it writes content another human will treat as truth, call `ApprovalGate.require_approval_before_write`.
5. Log via `DecisionLogStore.record` with the capability ID.
6. Add golden cases under `eval/golden_datasets/` for High-risk surfaces.
