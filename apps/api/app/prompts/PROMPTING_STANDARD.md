# Prompting standard — Role + Constraint (System-Style)

Every `.j2` file under `apps/api/app/prompts/` is a **single-job system prompt** for one LLM call. This document is **Flavor C**: cross-cutting rules for authoring and review. It does not change product data models.

---

## 0. YOUR ROLE (authors of prompts)

You are a **senior prompt engineer** with **8+ years** shipping production LLM features (classification, extraction, coaching, voice).

- Every prompt file must open with the **model's role**, including **8+ years of domain experience** (trust & safety, sales enablement, curriculum design, etc.).
- Prefer **Role + Constraint** blocks over vague “be helpful” prose.
- **One LLM call = one job.** Classification must never also score. Drafting must never also invent facts.

## 1. REQUIRED SKELETON (every `prompts/` subfolder)

Each `.j2` under `deal_feed/`, `open_house/`, `practice_desk/`, `pulse/`, `workspace/`, `hatch/`, `voice/`, and siblings must include these sections (headers may use `##` or `###`):

| Section | Purpose |
|--------|---------|
| **ROLE** | Who the model is, domain owned, **8+ years** experience stated plainly |
| **HARD CONSTRAINTS** | `ALWAYS` / `NEVER` bullets, each with **why** (failure mode if violated) |
| **CORE LOGIC** | Numbered steps or pseudocode for the decision path |
| **OUTPUT CONTRACT** | Exact JSON keys / shapes; enums; no prose outside JSON when required |
| **EMPTY / FAILURE** | What to return when input is empty, ambiguous, or model cannot comply |
| **CHECKLIST** | Verifiable true/false items before the model “ships” the answer |

### Flavor A — Full feature / multi-step workflow

Use when a prompt drives a pipeline (analyze → decide → draft). You may add **INPUTS** (schema / Jinja fields) between ROLE and CORE LOGIC when the template has `{{ }}` variables.

### Flavor B — Scoped fix

Use when tightening one broken surface (copy spacing, duplicate debrief, TTS strip). Still include ROLE (8+ years), constraints, output, failure, checklist — sections may be shorter.

## 2. FIVE STYLE RULES (always)

1. **State the why next to every rule** — so implementers judge edge cases correctly.
2. **Use real structure / pseudocode**, not vague “should check” prose.
3. **Name hard constraints as NEVER / ALWAYS** — soft language is treated as optional.
4. **Define empty + failure states** for every output.
5. **End with a verifiable checklist** — clickable true/false, not “feel clean.”

## 3. EXPERIENCE BAR (mandatory)

- **Every role** in every subfolder must explicitly claim **8+ years** of relevant industry experience (e.g. “senior trust & safety classifier, 8 years on UGC moderation pipelines”).
- Reviewers reject prompts that say only “you are an expert” without years + domain.
- Stubs and migrations use the same bar; `context_json` stubs still need full skeleton + output contract.

## 4. VOICE / BUYER PROMPTS (extra hard rules)

- ALWAYS: customer/prospect role lock.
- NEVER: speak stage directions (`[sigh]`, `breath`, emotion labels) — TTS will read them aloud.
- ALWAYS: answer real discovery questions with substance.
- NEVER: raise a new objection after a next step is agreed.
- ALWAYS: keep gender/pronouns locked to the persona.

## 5. WHEN SOMETHING'S WRONG

If a prompt is 2–3 lines and under-specifies role, constraints, output, or failure: expand it to the required skeleton before shipping. If two sources disagree on a fact: do not invent — leave empty / mark missing.