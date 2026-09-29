"""Dynamic Hatch (library) wizard: structured questionnaire + LLM follow-ups using partial Company Information."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List

from app.features.company_dna.schemas import (
    CompanyDnaWire,
    LibraryHatchWizardOptionItem,
    LibraryHatchWizardStepRequest,
    LibraryHatchWizardStepResponse,
)
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

_MAX_DOC = 24000
_MAX_USER_TURNS = 14
# Do not let the model finish until at least this many user answers (unless hard cap forces done).
_MIN_USER_TURNS_BEFORE_SUFFICIENT = 8
# When Company Information / pasted context looks thin, collect more signal first.
_MIN_USER_TURNS_WHEN_CONTEXT_THIN = 11

_UI_KINDS = frozenset(
    {"free_text", "single_select", "multi_select", "subtopics", "scale", "interstitial"}
)


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _sanitize_generation_brief_text(s: str) -> str:
    """Turn accidental list repr / dense blobs into short plain-text bullets for UI + downstream prompts."""
    t = (s or "").strip()
    if not t:
        return ""
    if len(t) > 2 and t[0] == "[" and t[-1] == "]":
        inner = t[1:-1].strip()
        parts = re.findall(r"'((?:\\.|[^'])*)'|\"((?:\\.|[^\"])*)\"", inner)
        flat: List[str] = []
        for a, b in parts:
            x = (a or b).replace("\\'", "'").replace('\\"', '"').strip()
            if x:
                flat.append(_clip(x, 320))
        if len(flat) >= 2:
            lines = []
            for p in flat[:12]:
                if p.lstrip().startswith(("-", "•", "*")):
                    lines.append(p)
                else:
                    lines.append(f"- {p}")
            return "\n".join(lines)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return _clip(t, 6000)


def _slug_id(title: str, idx: int) -> str:
    t = re.sub(r"[^a-z0-9]+", "-", (title or "").lower()).strip("-")[:40]
    return t or f"opt-{idx}"


def _dna_brief_for_wizard(wire: CompanyDnaWire) -> str:
    icp = wire.icp
    objections = wire.objections or []
    obj_bits: List[str] = []
    for o in objections[:5]:
        t = str(getattr(o, "text", "") or "").strip()
        if t:
            obj_bits.append(t[:280])
    vps = " | ".join((wire.value_propositions or [])[:5])[:900]
    comp_bits: List[str] = []
    for c in wire.competitors or []:
        n = str(getattr(c, "name", "") or "").strip()
        if n:
            comp_bits.append(n[:100])

    parts = [
        f"Company: {wire.company_name or '(unknown)'}",
        f"Industry: {_clip(wire.industry, 240)}",
        f"Product / offer: {_clip(wire.product_description, 1400)}",
        f"Value props: {_clip(vps, 900)}",
        f"ICP: {_clip(getattr(icp, 'description', '') or str(icp), 700)}",
        f"Buyer role: {_clip(getattr(icp, 'buyer_role', ''), 180)}",
        f"Known objections: {'; '.join(obj_bits) if obj_bits else '(none yet)'}",
        f"Competitors: {'; '.join(comp_bits) if comp_bits else '(none yet)'}",
        f"Pricing notes: {_clip(wire.pricing_context, 500)}",
        f"Winning patterns: {_clip(wire.winning_patterns, 800)}",
        f"DNA health % (overall): {wire.health_scores.overall if wire.health_scores else 0}",
    ]
    from app.features.company_dna.crm_intelligence import format_wire_crm_supplement

    crm_extra = format_wire_crm_supplement(
        deal_size_avg=wire.deal_size_avg,
        sales_cycle_days=wire.sales_cycle_days,
        winning_patterns=wire.winning_patterns,
    )
    if crm_extra and crm_extra not in "\n".join(parts):
        parts.append(crm_extra)
    return "\n".join(parts)


def _format_conversation(messages: List[Dict[str, str]]) -> str:
    lines: List[str] = []
    for m in messages[-28:]:
        role = str(m.get("role") or "").strip().lower()
        content = str(m.get("content") or "").strip()
        if not content:
            continue
        label = "User" if role == "user" else "Assistant"
        lines.append(f"{label}: {content}")
    return "\n".join(lines) if lines else "(no messages yet)"


def _user_turn_count(messages: List[Dict[str, str]]) -> int:
    return sum(
        1
        for m in messages
        if str(m.get("role") or "").lower() == "user" and str(m.get("content") or "").strip()
    )


def _dna_context_thin(wire: CompanyDnaWire, document_excerpt: str) -> bool:
    """Heuristic: sparse DNA or little pasted material → ask more questions before generating."""
    doc = (document_excerpt or "").strip()
    try:
        overall = float(wire.health_scores.overall) if wire.health_scores else 0.0
    except (TypeError, ValueError):
        overall = 0.0
    if overall < 55:
        return True
    if len(doc) < 140 and overall < 72:
        return True
    prod = (wire.product_description or "").strip()
    icp = (getattr(wire.icp, "description", None) or str(wire.icp or "")).strip()
    if len(prod) < 40 and len(icp) < 40:
        return True
    if not (wire.objections or []) and len(doc) < 400:
        return True
    return False


def _min_turns_before_sufficient(wire: CompanyDnaWire, document_excerpt: str) -> int:
    if _dna_context_thin(wire, document_excerpt):
        return _MIN_USER_TURNS_WHEN_CONTEXT_THIN
    return _MIN_USER_TURNS_BEFORE_SUFFICIENT


def _dna_title_chips(wire: CompanyDnaWire) -> List[str]:
    """Short starter titles for suggested_replies — user can still type their own."""
    cn = (wire.company_name or "Team").strip()[:48]
    ind = (wire.industry or "").strip()[:32]
    prod = (wire.product_description or "").strip()
    prod_bit = (prod[:44] + "…") if len(prod) > 44 else prod
    icp_d = (getattr(wire.icp, "description", None) or str(wire.icp or "")).strip()
    icp_bit = (icp_d[:40] + "…") if len(icp_d) > 40 else icp_d
    chips: List[str] = [
        f"{cn}: discovery reset",
        "Objection lab — pricing",
        "Talk track — new offer",
        "First-call opener drill",
    ]
    if ind:
        chips.append(f"{cn}: {ind} basics")
    if prod_bit:
        chips.append(f"Pitch: {prod_bit}")
    if icp_bit and len(chips) < 6:
        chips.append(f"Sell to {icp_bit}")
    out: List[str] = []
    for c in chips:
        t = c.strip()[:118]
        if t and t not in out:
            out.append(t)
    return out[:6]


def _purpose_chips(wire: CompanyDnaWire) -> List[str]:
    """Starter answers for 'why this course' — grounded in DNA when present."""
    cn = (wire.company_name or "Our team").strip()[:40]
    vps = " | ".join((wire.value_propositions or [])[:2])[:100]
    icp = (getattr(wire.icp, "description", None) or str(wire.icp or "")).strip()[:90]
    chips = [
        f"Ramp {cn} on first live calls",
        "Launch messaging for new SKU",
        "Compliance refresh after policy change",
        "Manager coaching on pipeline reviews",
    ]
    if icp:
        chips.append(f"Win more {icp[:50]}…")
    if vps:
        chips.append(f"Reinforce: {vps[:70]}…")
    out: List[str] = []
    for c in chips:
        t = c.strip()[:118]
        if t and t not in out:
            out.append(t)
    return out[:6]


def _generation_brief_has_required_outline(brief: str) -> bool:
    """Reject LLM hallucinated sufficient=true when the brief is not builder-ready."""
    t = (brief or "").strip().lower()
    if len(t) < 40:
        return False
    if "program title" not in t and "course title" not in t:
        return False
    if "module count" not in t:
        return False
    if "module 1" not in t:
        return False
    if "lesson" not in t:
        return False
    m = re.search(r"module count:\s*(\d+)", t)
    if m:
        try:
            n = int(m.group(1))
        except ValueError:
            n = 1
        if n >= 2 and "module 2" not in t:
            return False
        if n >= 2 and "min" not in t and "minute" not in t:
            return False
    return True


_MODULE_CURRICULUM_LINE = re.compile(r"^-\s*Module\s+(\d+)\s+—", re.I)


def _ensure_lesson_skeleton_in_brief(brief: str) -> str:
    """Under each `- Module k — …` line, add 3 default lessons (theory → practice → voice) if missing."""
    if not (brief or "").strip():
        return brief
    lines = brief.replace("\r\n", "\n").split("\n")
    out: List[str] = []
    i = 0
    n = len(lines)
    while i < n:
        raw = lines[i]
        stripped = raw.strip()
        if _MODULE_CURRICULUM_LINE.match(stripped) and "module count" not in stripped.lower():
            out.append(raw)
            j = i + 1
            found_lesson = False
            while j < n:
                nraw = lines[j]
                nstrip = nraw.strip()
                if not nstrip:
                    j += 1
                    continue
                if _MODULE_CURRICULUM_LINE.match(nstrip):
                    break
                if nstrip.startswith("-") and not (nraw.startswith((" ", "\t"))):
                    break
                if "lesson" in nstrip.lower():
                    found_lesson = True
                    break
                j += 1
            if not found_lesson:
                out.append(
                    "  - Lesson 1 — Core theory — read, examples, quick checks (AI expands inside the module)"
                )
                out.append(
                    "  - Lesson 2 — Applied practice — scenarios and quizzes before the voice leg"
                )
                out.append(
                    "  - Lesson 3 — Voice coach checkpoint — short apply-what-you-learned drill"
                )
            i += 1
            continue
        out.append(raw)
        i += 1
    return "\n".join(out)


def _fallback_final_brief(msgs: List[Dict[str, str]], doc: str) -> str:
    """Deterministic path after interstitial: structured bullets + transcript so Review UI is never empty."""
    raw = _merge_user_context(msgs, doc)
    lines = [
        "- Program title: (edit — exact name on the training menu)",
        "- Audience: (edit from your answers above)",
        "- Module count: 1",
        "- Module 1 — (edit module title) — (edit e.g. 20) min",
        "  - Lesson 1 — Core theory — read, examples, quick checks (AI expands inside the module)",
        "  - Lesson 2 — Applied practice — scenarios and quizzes before the voice leg",
        "  - Lesson 3 — Voice coach checkpoint — short apply-what-you-learned drill",
        "- Outcome: (edit)",
        "- Tone / must-include: (edit)",
        "",
        "--- Session transcript ---",
        raw[:7000],
    ]
    return _sanitize_generation_brief_text("\n".join(lines))[:12000]


def _merge_user_context(messages: List[Dict[str, str]], document_excerpt: str) -> str:
    bits: List[str] = []
    doc = (document_excerpt or "").strip()
    if doc:
        bits.append("--- UPLOADED / PASTED MATERIAL ---\n" + doc[:_MAX_DOC])
    conv = _format_conversation(messages)
    bits.append("--- CONVERSATION ---\n" + conv)
    return "\n\n".join(bits)


def _coerce_options(raw: Any) -> List[LibraryHatchWizardOptionItem]:
    if not isinstance(raw, list):
        return []
    out: List[LibraryHatchWizardOptionItem] = []
    for i, x in enumerate(raw[:10]):
        if not isinstance(x, dict):
            continue
        title = str(x.get("title") or x.get("label") or "").strip()
        if not title:
            continue
        oid = str(x.get("id") or "").strip() or _slug_id(title, i)
        sub = str(x.get("subtitle") or x.get("sub") or x.get("description") or "").strip()[:240]
        rec = bool(x.get("recommended") or x.get("coach_pick") or x.get("highlight"))
        out.append(
            LibraryHatchWizardOptionItem(
                id=oid[:80], title=title[:200], subtitle=sub, recommended=rec
            )
        )
    return out


def _normalize_ui_kind(raw: Any, options: List[LibraryHatchWizardOptionItem], max_sel: int) -> str:
    k = str(raw or "free_text").strip().lower()
    if k == "star" or k == "stars":
        k = "scale"
    if k not in _UI_KINDS:
        k = "free_text"
    if k == "subtopics" and options and not any(o.recommended for o in options):
        first = options[0]
        options = [first.model_copy(update={"recommended": True}), *options[1:]]
    if options and k == "free_text" and len(options) >= 2:
        if max_sel > 1:
            k = "multi_select"
        else:
            k = "single_select"
    return k


def _fallback_response(
    req: LibraryHatchWizardStepRequest, wire: CompanyDnaWire
) -> LibraryHatchWizardStepResponse:
    msgs = [{"role": m.role, "content": m.content} for m in req.messages]
    n_user = _user_turn_count(msgs)
    doc = (req.document_excerpt or "").strip()

    if n_user >= _MAX_USER_TURNS:
        brief = _fallback_final_brief(msgs, doc)
        return LibraryHatchWizardStepResponse(
            sufficient=True,
            question="",
            placeholder="",
            suggested_replies=[],
            assistant_message="Scroll down — edit the outline, then generate.",
            generation_brief=brief,
        )

    if n_user == 0 and not doc:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Purpose of this course",
            subline="Company Information is on file — add your intent.",
            question="Why create it, and what should change?",
            ui_kind="free_text",
            placeholder="e.g. Cut ramp time on discovery — align to new ICP…",
            suggested_replies=_purpose_chips(wire),
            assistant_message="",
            generation_brief="",
        )

    if n_user == 0 and doc:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Purpose from your upload",
            subline="Pick what to emphasize first.",
            question="What should reps practice first?",
            ui_kind="single_select",
            options=[
                LibraryHatchWizardOptionItem(
                    id="obj",
                    title="Objections",
                    subtitle="Price, timing, competitors",
                    recommended=True,
                ),
                LibraryHatchWizardOptionItem(
                    id="disc", title="Discovery", subtitle="Pain, budget, process"
                ),
                LibraryHatchWizardOptionItem(
                    id="story", title="Proof & stories", subtitle="ROI, case studies"
                ),
                LibraryHatchWizardOptionItem(
                    id="proc", title="Process & compliance", subtitle="Talk tracks, rules"
                ),
            ],
            min_selections=1,
            max_selections=1,
            placeholder="Something else…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 1:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Who is it for?",
            subline="Pick the closest cohort.",
            question="Which reps sit in the room?",
            ui_kind="single_select",
            options=[
                LibraryHatchWizardOptionItem(
                    id="nh",
                    title="New hires",
                    subtitle="First 30–90 days",
                    recommended=True,
                ),
                LibraryHatchWizardOptionItem(
                    id="ramp", title="Ramping reps", subtitle="Building pipeline"
                ),
                LibraryHatchWizardOptionItem(
                    id="ten", title="Tenured reps", subtitle="Sharpening edge"
                ),
                LibraryHatchWizardOptionItem(
                    id="exist", title="Existing team refresh", subtitle="SKUs, process, compliance"
                ),
                LibraryHatchWizardOptionItem(
                    id="mgr", title="Managers / coaches", subtitle="Cadence + inspection"
                ),
            ],
            min_selections=1,
            max_selections=1,
            placeholder="Blend or nuance…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 2:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Main pain points",
            subline="Pick all that apply.",
            question="What is going wrong today?",
            ui_kind="multi_select",
            options=[
                LibraryHatchWizardOptionItem(
                    id="late", title="Late-stage surprises", subtitle="Ghosting, procurement"
                ),
                LibraryHatchWizardOptionItem(
                    id="disc2", title="Weak discovery", subtitle="Not enough depth"
                ),
                LibraryHatchWizardOptionItem(
                    id="talk", title="Inconsistent pitch", subtitle="Story vs product"
                ),
                LibraryHatchWizardOptionItem(
                    id="eth", title="Compliance risk", subtitle="Claims, data, competitors"
                ),
                LibraryHatchWizardOptionItem(
                    id="time", title="Follow-up gaps", subtitle="Handoffs, sequences"
                ),
            ],
            min_selections=1,
            max_selections=3,
            placeholder="Other…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 3:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Drill focus",
            subline="Pick one. ★ = suggested start.",
            question="What should the first drills focus on?",
            ui_kind="subtopics",
            options=[
                LibraryHatchWizardOptionItem(
                    id="micro1",
                    title="First 30 seconds",
                    subtitle="Opener + credibility",
                    recommended=True,
                ),
                LibraryHatchWizardOptionItem(
                    id="micro2",
                    title="Objection practice",
                    subtitle="Pushback and responses",
                    recommended=False,
                ),
                LibraryHatchWizardOptionItem(
                    id="micro3",
                    title="Manager coaching",
                    subtitle="What “good” sounds like",
                    recommended=False,
                ),
                LibraryHatchWizardOptionItem(
                    id="micro4",
                    title="Win → handoff",
                    subtitle="Next step after close",
                    recommended=False,
                ),
            ],
            min_selections=1,
            max_selections=1,
            placeholder="Your own focus…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 4:
        cn = (wire.company_name or "Your org").strip()
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Course or track name",
            subline="Name the program before the modules.",
            question="What do we call this?",
            ui_kind="free_text",
            placeholder="Track name…",
            suggested_replies=[
                f"{cn} — revenue ramp",
                "New hire playbook",
                "Launch certification",
                "Skills sprint",
            ],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 5:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="One module or a program?",
            subline="Pick one.",
            question="What are you building?",
            ui_kind="single_select",
            options=[
                LibraryHatchWizardOptionItem(
                    id="one",
                    title="One module",
                    subtitle="Single block",
                    recommended=True,
                ),
                LibraryHatchWizardOptionItem(
                    id="few",
                    title="2–4 modules",
                    subtitle="Short program",
                    recommended=False,
                ),
                LibraryHatchWizardOptionItem(
                    id="many",
                    title="5+ modules",
                    subtitle="Larger track",
                    recommended=False,
                ),
            ],
            min_selections=1,
            max_selections=1,
            placeholder="Describe it…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 6:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="How many modules?",
            subline="Rough count. N/A if single module.",
            question="Roughly how many?",
            ui_kind="single_select",
            options=[
                LibraryHatchWizardOptionItem(id="m2", title="2", subtitle="", recommended=False),
                LibraryHatchWizardOptionItem(id="m3", title="3", subtitle="", recommended=True),
                LibraryHatchWizardOptionItem(id="m4", title="4", subtitle="", recommended=False),
                LibraryHatchWizardOptionItem(id="m5", title="5–6", subtitle="", recommended=False),
                LibraryHatchWizardOptionItem(id="m7", title="7+", subtitle="", recommended=False),
                LibraryHatchWizardOptionItem(
                    id="na", title="N / A", subtitle="One module only", recommended=False
                ),
            ],
            min_selections=1,
            max_selections=1,
            placeholder="Other count…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 7:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="First module title",
            subline="Tap a suggestion or type your own.",
            question="What should module 1 be called?",
            ui_kind="free_text",
            placeholder="Your title…",
            suggested_replies=_dna_title_chips(wire),
            assistant_message="",
            generation_brief="",
        )

    if n_user == 8:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Other module titles",
            subline="One per line if several. Else N/A.",
            question="Names for module 2+?",
            ui_kind="free_text",
            placeholder="e.g. Mod 2: Negotiation (or N/A)",
            suggested_replies=[
                "N/A — single module",
                "Mod 2: Negotiation",
                "Mod 2: Negotiation — Mod 3: Closing",
                "Mod 2: Discovery — Mod 3: Demo",
            ],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 9:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Success looks like",
            subline="One outcome.",
            question="What improves after this?",
            ui_kind="free_text",
            placeholder="e.g. Fewer stalled deals…",
            suggested_replies=[
                "More second calls",
                "Better win rate",
                "Faster ramp",
                "Fewer compliance flags",
            ],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 10:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Must-include & tone",
            subline="Content to weave in + voice.",
            question="What goes in, and any guardrails?",
            ui_kind="multi_select",
            options=[
                LibraryHatchWizardOptionItem(
                    id="talk", title="Talk tracks", subtitle="Approved phrases"
                ),
                LibraryHatchWizardOptionItem(
                    id="prod", title="Product facts", subtitle="SKUs, tiers"
                ),
                LibraryHatchWizardOptionItem(id="cust", title="Customer stories", subtitle="Proof"),
                LibraryHatchWizardOptionItem(
                    id="proc", title="Process / framework", subtitle="Stages"
                ),
                LibraryHatchWizardOptionItem(id="tool", title="Tools", subtitle="CRM, calculators"),
                LibraryHatchWizardOptionItem(id="mgr", title="For managers", subtitle="Coaching"),
                LibraryHatchWizardOptionItem(
                    id="tone",
                    title="Conversational tone",
                    subtitle="Light jargon",
                    recommended=True,
                ),
                LibraryHatchWizardOptionItem(
                    id="cmp", title="No competitor names", subtitle="", recommended=False
                ),
                LibraryHatchWizardOptionItem(
                    id="legal",
                    title="Legal / compliance careful",
                    subtitle="Claims",
                    recommended=False,
                ),
            ],
            min_selections=1,
            max_selections=5,
            placeholder="Other…",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 11:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Time budget",
            subline="Per module and overall program.",
            question="Target length for modules and the course?",
            ui_kind="free_text",
            placeholder="e.g. ~20 min each · finish program in 3 weeks…",
            suggested_replies=[
                "~15 min per module",
                "~25 min per module",
                "1 week intensive",
                "3–4 week paced program",
                "Self-paced — no hard deadline",
            ],
            assistant_message="",
            generation_brief="",
        )

    if n_user == 12:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Ready for review",
            subline="Tap Continue in the bar (or below), then scroll to edit the program outline.",
            question="",
            ui_kind="interstitial",
            options=[],
            min_selections=0,
            max_selections=1,
            placeholder="",
            suggested_replies=[],
            assistant_message="",
            generation_brief="",
        )

    brief = _fallback_final_brief(msgs, doc)
    return LibraryHatchWizardStepResponse(
        sufficient=True,
        question="",
        placeholder="",
        suggested_replies=[],
        assistant_message="Scroll down — edit the outline, then generate.",
        generation_brief=brief,
    )


def _coerce_step_response(
    raw: Dict[str, Any], req: LibraryHatchWizardStepRequest, wire: CompanyDnaWire
) -> LibraryHatchWizardStepResponse:
    msgs = [{"role": m.role, "content": m.content} for m in req.messages]
    n_user = _user_turn_count(msgs)

    sufficient = bool(raw.get("sufficient"))
    if n_user >= _MAX_USER_TURNS:
        sufficient = True
    else:
        floor = _min_turns_before_sufficient(wire, req.document_excerpt or "")
        if sufficient and n_user < floor:
            sufficient = False

    question = str(raw.get("question") or "").strip()
    placeholder = str(raw.get("placeholder") or "").strip()
    assistant_message = str(raw.get("assistant_message") or "").strip()
    gb_raw = raw.get("generation_brief") or raw.get("brief")
    if isinstance(gb_raw, list):
        lines: List[str] = []
        for x in gb_raw[:14]:
            s = _clip(str(x).strip(), 400)
            if not s:
                continue
            lines.append(s if s.lstrip().startswith(("-", "•", "*")) else f"- {s}")
        generation_brief = "\n".join(lines)
    else:
        generation_brief = str(gb_raw or "").strip()
    headline = str(raw.get("headline") or raw.get("title") or "").strip()
    subline = str(raw.get("subline") or raw.get("subtitle") or raw.get("helper") or "").strip()

    options = _coerce_options(raw.get("options") or raw.get("choices"))
    try:
        min_sel = int(
            raw.get("min_selections")
            if raw.get("min_selections") is not None
            else raw.get("min_select") or 1
        )
    except (TypeError, ValueError):
        min_sel = 1
    try:
        max_sel = int(
            raw.get("max_selections")
            if raw.get("max_selections") is not None
            else raw.get("max_select") or 1
        )
    except (TypeError, ValueError):
        max_sel = 1
    min_sel = max(0, min(10, min_sel))
    max_sel = max(1, min(10, max(max_sel, min_sel if min_sel > 0 else 1)))

    try:
        scale_max = int(raw.get("scale_max") or raw.get("stars") or 5)
    except (TypeError, ValueError):
        scale_max = 5
    scale_max = max(3, min(10, scale_max))

    ui_raw = raw.get("ui_kind") or raw.get("ui") or raw.get("interaction")
    ui_kind = _normalize_ui_kind(ui_raw, options, max_sel)

    sr_raw = raw.get("suggested_replies") or raw.get("chips") or []
    suggested: List[str] = []
    if isinstance(sr_raw, list):
        for x in sr_raw[:8]:
            s = str(x).strip()
            if s and s not in suggested:
                suggested.append(s[:120])
    suggested = suggested[:6]

    if ui_kind == "free_text" and not suggested:
        blob = f"{headline} {subline} {question} {assistant_message}".lower()
        if "purpose" in blob or "why create" in blob or "intent" in blob:
            suggested = _purpose_chips(wire)[:6]
        elif re.search(
            r"\bsummary\b|\bready for review\b|\bprogram details\b|\boutlines?\b|\btraining program\b",
            blob,
        ):
            suggested = [
                "Program: Enablement sprint · 2 modules · Mod 1 — Discovery — 15 min; Mod 2 — Demo — 20 min",
                "Program: New hire track · 1 module · Mod 1 — First week playbook — 25 min",
            ]
        else:
            hint_keys = (
                "title",
                "named",
                "call ",
                "called",
                "track",
                "course",
                "module 2",
                "other module",
                "overall name",
                "names for",
            )
            if any(k in blob for k in hint_keys):
                suggested = _dna_title_chips(wire)[:6]

    if not headline and question:
        headline = question[:200]

    hl_norm = headline.strip().lower()
    qq_norm = question.strip().lower()
    if hl_norm and qq_norm and (hl_norm == qq_norm or hl_norm in qq_norm or qq_norm in hl_norm):
        question = ""
    am_norm = assistant_message.strip().lower()
    if (
        assistant_message
        and headline
        and len(assistant_message) <= len(headline) + 16
        and (am_norm == hl_norm or (am_norm and hl_norm and am_norm in hl_norm))
    ):
        assistant_message = ""

    blob_all = f"{headline} {subline} {question}".lower()
    if (
        ui_kind == "scale"
        and re.search(r"\bmodule", blob_all)
        and re.search(r"how many|module count|number of modules|\bcount\b", blob_all)
    ):
        ui_kind = "single_select"
        sm = min(8, max(3, scale_max))
        options = [
            LibraryHatchWizardOptionItem(
                id=f"cnt{i+1}",
                title=str(i + 1),
                subtitle="1 module" if i == 0 else f"{i + 1} modules",
                recommended=(i == 2),
            )
            for i in range(sm)
        ]
        min_sel, max_sel = 1, 1
        suggested = []

    if (
        ui_kind == "free_text"
        and suggested
        and not options
        and len(suggested) >= 2
        and all(re.fullmatch(r"\d{1,2}\+?", str(s or "").strip()) for s in suggested)
    ):
        ui_kind = "single_select"
        options = [
            LibraryHatchWizardOptionItem(
                id=f"nr{i}",
                title=str((s or "").strip())[:12],
                subtitle="",
                recommended=False,
            )
            for i, s in enumerate(suggested[:8])
        ]
        suggested = []
        min_sel, max_sel = 1, 1

    if ui_kind == "interstitial":
        if not headline:
            headline = "Quick alignment"
        if not subline:
            subline = "We will keep going — tap continue when ready."

    if sufficient:
        if not generation_brief:
            generation_brief = _merge_user_context(msgs, req.document_excerpt or "")
        generation_brief = _sanitize_generation_brief_text(generation_brief)
        generation_brief = _ensure_lesson_skeleton_in_brief(generation_brief)
        generation_brief = generation_brief[:12000]
        if (
            not _generation_brief_has_required_outline(generation_brief)
            and n_user < _MAX_USER_TURNS
        ):
            sufficient = False
            generation_brief = ""
            assistant_message = ""
            if not headline or re.search(
                r"\bsummary\b|\bready for review\b", (headline + " " + subline).lower()
            ):
                headline = "Program + module names for the outline"
            if not subline:
                subline = "One reply with all naming lines so we can unlock review."
            placeholder = (
                "Example: Program title: Acme Ramp · Module count: 2 · "
                "Module 1 — Discovery — 15 min (then 3 indented Lesson lines) · "
                "Module 2 — Closing — 20 min (then 3 Lesson lines) · Outcome: …"
            )
            suggested = [
                "Program: New hire playbook · 1 module · Mod 1 — First calls — 20 min",
                "Program: Q2 launch · 3 modules · Mod 1 — Pitch — 12 min; Mod 2 — Objections — 15 min; Mod 3 — Close — 12 min",
            ]
            ui_kind = "free_text"
            options = []
            min_sel, max_sel = 1, 1
            scale_max = 5
            return LibraryHatchWizardStepResponse(
                sufficient=False,
                question="",
                placeholder=placeholder[:400],
                suggested_replies=suggested[:6],
                assistant_message="",
                generation_brief="",
                headline=headline[:240],
                subline=subline[:400],
                ui_kind=ui_kind,  # type: ignore[arg-type]
                options=options,
                min_selections=min_sel,
                max_selections=max_sel,
                scale_max=scale_max,
            )
        return LibraryHatchWizardStepResponse(
            sufficient=True,
            question="",
            placeholder="",
            suggested_replies=[],
            assistant_message=assistant_message or "Scroll down — edit the outline, then generate.",
            generation_brief=generation_brief,
            headline="",
            subline="",
            ui_kind="free_text",
            options=[],
            min_selections=1,
            max_selections=1,
            scale_max=5,
        )

    if not headline and not question and ui_kind != "interstitial":
        return _fallback_response(req, wire)

    if ui_kind in ("single_select", "multi_select", "subtopics") and len(options) < 2:
        return _fallback_response(req, wire)

    return LibraryHatchWizardStepResponse(
        sufficient=False,
        question=question[:1200],
        placeholder=placeholder[:400]
        or ("Tap continue" if ui_kind == "interstitial" else "Your answer…"),
        suggested_replies=suggested,
        assistant_message=assistant_message[:600],
        generation_brief="",
        headline=headline[:240] or question[:240],
        subline=subline[:400],
        ui_kind=ui_kind,  # type: ignore[arg-type]
        options=options,
        min_selections=min_sel,
        max_selections=max_sel,
        scale_max=scale_max,
    )


_SYSTEM = (
    """You are the lead enablement architect for SalesNest — an onboarding and revenue readiness platform.
Managers use Hatch to ship fast, realistic training for new hires, ramping reps, tenured sellers, and leaders covering new products, ethics, talk tracks, and process.

Context you receive:
1) COMPANY_PROFILE — may be sparse; never ask users to restate fields already clear there.
2) MODE: "goals" (start from intent) or "document" (uploaded material first).
3) MODULE_LENGTH preference.
4) DOCUMENT_EXCERPT — optional; mine it and avoid redundant questions.
5) CONVERSATION — full Q&A so far.
6) USER_TURN_COUNT — number of user answers so far.
Hard cap: """
    + str(_MAX_USER_TURNS)
    + """ user turns (the system forces completion after that).

**sufficient=true gating (critical):**
- Do **not** set sufficient=true until the rep has **explicitly answered** (in their own words or chips) **all** of the following. If any are missing, ask a **dedicated** follow-up turn — do not skip by summarizing early.
  1) **Program / course catalog title** — the exact name that should appear on the training menu (not only a topic phrase).
  2) **Audience segment** (new hire / ramping / tenured / managers / etc.) when not already verbatim in CONVERSATION.
  3) **Module count** (integer 1–8, or explicitly "single module only").
  4) **First module working title** — always required, even if only one module.
  5) If module count ≥ 2: **each additional module’s working title** (one turn listing all titles is OK).
  6) If module count ≥ 2: **target minutes per module** — require a structured answer such as `Module A — 12 min; Module B — 18 min` (not only one number like "30 minutes" for the whole program). If the user only gave a single aggregate duration, ask one more turn until per-module minutes are captured or they confirm a single-module program.
  7) **Primary outcome** for the first module and **tone / must-include** guardrails when relevant.
- Treat **"""
    + str(_MIN_USER_TURNS_BEFORE_SUFFICIENT)
    + """** user turns as the usual minimum before sufficient=true. If COMPANY_PROFILE is sparse (thin product/ICP, low DNA health %, few objections, or empty/short DOCUMENT_EXCERPT), keep asking until about **"""
    + str(_MIN_USER_TURNS_WHEN_CONTEXT_THIN)
    + """** user turns unless the user explicitly asks to generate now.
- After USER_TURN_COUNT reaches """
    + str(max(_MAX_USER_TURNS - 2, 1))
    + """ or higher, bias strongly toward sufficient=true **only if** items 1–7 above are satisfied.

Turn order (unless already covered in CONVERSATION): purpose/context → rep segment → pain/skill → drill focus → **course / program title** → module count → **module 1 title** → (if count≥2) **module 2+ titles** → (if count≥2) **minutes per module** → outcome → must-include / tone → readiness to generate.

Spread questions across turns; use interstitial sparingly. For title or naming steps, use **free_text** plus **suggested_replies** (3–6 short chips) — chips are optional starters only.

Question style (critical):
- **One focused ask per turn** — headline is the card title (~8–14 words). Subline adds **one** concrete hint (context, example, or what “good” looks like) in ~12–22 words — not a second full question.
- **question** field: leave **empty string** when it would repeat the headline. Only use **question** when it adds a *different* constraint (≤18 words), e.g. a boundary or metric. Never paste four paraphrases of the same ask.
- **assistant_message**: optional, max ~14 words, **must not** repeat headline or subline.
- **Never** claim a "summary", "program details", or "ready for review" in headline/subline/assistant_message **unless** this same JSON sets **sufficient=true** with a real **generation_brief** that already lists Program title, module count, Module 1 (and Module 2+ when count≥2), and **indented Lesson rows under every module**. Otherwise ask the **next missing** naming or timing fact.
- Prefer **specific** asks grounded in COMPANY_PROFILE (buyer, motion, objection, product) instead of generic “tell me more”.

Return STRICT JSON:
{
  "sufficient": boolean,
  "assistant_message": string (optional; max ~14 words; never repeat headline),
  "generation_brief": string (only when sufficient=true): plain-text bullets. Each top-level line starts with "- ".
    Required top-level lines:
    "- Program title: …"
    "- Audience: …"
    "- Module count: N"
    For **each** module k from 1..N include a line: "- Module k — <title> — <minutes> min"
    **Immediately under each Module line**, add **3 indented child lines** (two leading spaces then "- ") for lessons:
    "  - Lesson 1 — Core theory — …"
    "  - Lesson 2 — Applied practice — …"
    "  - Lesson 3 — Voice coach checkpoint — …"
    Then "- Outcome: …", "- Tone / must-include: …", optional "- Notes: …".
    Lessons map to generated **screens** inside the Hatch module (intro/read/quiz/activities) plus a **voice drill** leg; end-of-module voice can reinforce the last lesson.
    Keep total reasonable (~3500 chars max); no JSON arrays.

  "headline": string (card title — ~8–14 words),
  "subline": string (optional — one helpful hint ~12–22 words, or empty),
  "question": string (usually **empty**; only if it adds new info beyond headline+subline, ≤18 words),

  "ui_kind": one of
    "free_text" | "single_select" | "multi_select" | "subtopics" | "scale" | "interstitial",

  "options": [
     {"id":"string","title":"string","subtitle":"string optional","recommended": boolean}
  ],
  "min_selections": number,
  "max_selections": number,
  "scale_max": number (only for scale; default 5),

  "placeholder": string (for free_text or custom row),
  "suggested_replies": string[] (0-6 short chips for free_text)

}

UI rules:
- free_text: options must be []. Always include 3-6 **suggested_replies** for naming/title/track/module-list steps (derive from COMPANY_PROFILE). User can ignore chips and type. For **counts 1–6**, use **single_select** with numeric option titles (not free_text numeric chips only).
- single_select: 3-5 options, max_selections=1, min_selections=1. Short titles; subtitles optional and brief. **Use for module count** (titles "1".."5" or "1".."6" with short subtitles).
- multi_select: 4-7 options, max_selections 2-4, min_selections 1. Subline: short, e.g. "Pick all that apply." when max>1.
- subtopics: like single_select but exactly ONE option must have recommended=true. Short option titles.
- scale: options [], min_selections=0, max_selections=1, scale_max 4-5. **Only** for subjective readiness / confidence (not for counting modules or discrete SKUs).
- interstitial: options [], short headline + subline only (no long copy). question may be empty.

Voice: practical, brief, respectful. Use the word **Lesson** only for the three indented rows under each module; elsewhere prefer "drill", "playbook", "ramp" over fluffy learner jargon.

If sufficient=true: set ui_kind to "free_text", empty options, and fill generation_brief.
"""
)


async def run_library_hatch_wizard_step(
    wire: CompanyDnaWire,
    body: LibraryHatchWizardStepRequest,
) -> LibraryHatchWizardStepResponse:
    msgs = [{"role": m.role, "content": m.content} for m in body.messages]
    if _user_turn_count(msgs) >= _MAX_USER_TURNS:
        return _fallback_response(body, wire)

    dna_block = _dna_brief_for_wizard(wire)
    doc = _clip(body.document_excerpt, _MAX_DOC)
    conv = _format_conversation(msgs)
    n_user = _user_turn_count(msgs)

    user_payload = "\n".join(
        [
            "COMPANY_PROFILE:",
            dna_block,
            "",
            f"MODE: {body.mode}",
            f"MODULE_LENGTH: {body.module_length}",
            f"USER_TURN_COUNT: {n_user}",
            "",
            "DOCUMENT_EXCERPT (may be empty):",
            doc if doc else "(empty)",
            "",
            "CONVERSATION:",
            conv,
        ]
    )

    try:
        raw = await openai_chat_json(_SYSTEM, user_payload, temperature=0.35, timeout=85.0)
        if not isinstance(raw, dict):
            raise ValueError("Model returned non-object JSON")
        return _coerce_step_response(raw, body, wire)
    except Exception as e:
        logger.warning("library_hatch_wizard_step_llm_failed: %s", e, exc_info=False)
        return _fallback_response(body, wire)


def extract_document_excerpt_bytes(
    file_name: str,
    file_bytes: bytes,
    content_type: str,
) -> tuple[str, bool]:
    """Returns (excerpt, truncated)."""
    from app.features.hatch_admin.doc_extract import extract_text

    text = extract_text(file_name, file_bytes, content_type or "application/octet-stream") or ""
    text = text.strip()
    if len(text) <= _MAX_DOC:
        return text, False
    return text[:_MAX_DOC], True
