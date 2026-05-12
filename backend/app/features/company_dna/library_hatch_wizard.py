"""Dynamic Hatch (library) wizard: structured questionnaire + LLM follow-ups using partial Company DNA."""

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
# When Company DNA / pasted context looks thin, collect more signal first.
_MIN_USER_TURNS_WHEN_CONTEXT_THIN = 11

_UI_KINDS = frozenset({"free_text", "single_select", "multi_select", "subtopics", "scale", "interstitial"})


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
    parts = [
        f"Company: {wire.company_name or '(unknown)'}",
        f"Industry: {_clip(wire.industry, 240)}",
        f"Product / offer: {_clip(wire.product_description, 1400)}",
        f"Value props: {_clip(vps, 900)}",
        f"ICP: {_clip(getattr(icp, 'description', '') or str(icp), 700)}",
        f"Buyer role: {_clip(getattr(icp, 'buyer_role', ''), 180)}",
        f"Known objections: {'; '.join(obj_bits) if obj_bits else '(none yet)'}",
        f"Pricing notes: {_clip(wire.pricing_context, 500)}",
        f"Winning patterns: {_clip(wire.winning_patterns, 500)}",
        f"DNA health % (overall): {wire.health_scores.overall if wire.health_scores else 0}",
    ]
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
    return sum(1 for m in messages if str(m.get("role") or "").lower() == "user" and str(m.get("content") or "").strip())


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
        out.append(LibraryHatchWizardOptionItem(id=oid[:80], title=title[:200], subtitle=sub, recommended=rec))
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


def _fallback_response(req: LibraryHatchWizardStepRequest, wire: CompanyDnaWire) -> LibraryHatchWizardStepResponse:
    msgs = [{"role": m.role, "content": m.content} for m in req.messages]
    n_user = _user_turn_count(msgs)
    doc = (req.document_excerpt or "").strip()

    if n_user >= _MAX_USER_TURNS:
        brief = _merge_user_context(msgs, doc)
        return LibraryHatchWizardStepResponse(
            sufficient=True,
            question="",
            placeholder="",
            suggested_replies=[],
            assistant_message="Thanks — drafting your module.",
            generation_brief=_sanitize_generation_brief_text(_clip(brief, 8000)),
        )

    if n_user == 0 and not doc:
        return LibraryHatchWizardStepResponse(
            sufficient=False,
            headline="Purpose of this course",
            subline="Company DNA is on file — add your intent.",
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
                LibraryHatchWizardOptionItem(id="disc", title="Discovery", subtitle="Pain, budget, process"),
                LibraryHatchWizardOptionItem(id="story", title="Proof & stories", subtitle="ROI, case studies"),
                LibraryHatchWizardOptionItem(id="proc", title="Process & compliance", subtitle="Talk tracks, rules"),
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
                LibraryHatchWizardOptionItem(id="ramp", title="Ramping reps", subtitle="Building pipeline"),
                LibraryHatchWizardOptionItem(id="ten", title="Tenured reps", subtitle="Sharpening edge"),
                LibraryHatchWizardOptionItem(id="exist", title="Existing team refresh", subtitle="SKUs, process, compliance"),
                LibraryHatchWizardOptionItem(id="mgr", title="Managers / coaches", subtitle="Cadence + inspection"),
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
                LibraryHatchWizardOptionItem(id="late", title="Late-stage surprises", subtitle="Ghosting, procurement"),
                LibraryHatchWizardOptionItem(id="disc2", title="Weak discovery", subtitle="Not enough depth"),
                LibraryHatchWizardOptionItem(id="talk", title="Inconsistent pitch", subtitle="Story vs product"),
                LibraryHatchWizardOptionItem(id="eth", title="Compliance risk", subtitle="Claims, data, competitors"),
                LibraryHatchWizardOptionItem(id="time", title="Follow-up gaps", subtitle="Handoffs, sequences"),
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
                LibraryHatchWizardOptionItem(id="na", title="N / A", subtitle="One module only", recommended=False),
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
                LibraryHatchWizardOptionItem(id="talk", title="Talk tracks", subtitle="Approved phrases"),
                LibraryHatchWizardOptionItem(id="prod", title="Product facts", subtitle="SKUs, tiers"),
                LibraryHatchWizardOptionItem(id="cust", title="Customer stories", subtitle="Proof"),
                LibraryHatchWizardOptionItem(id="proc", title="Process / framework", subtitle="Stages"),
                LibraryHatchWizardOptionItem(id="tool", title="Tools", subtitle="CRM, calculators"),
                LibraryHatchWizardOptionItem(id="mgr", title="For managers", subtitle="Coaching"),
                LibraryHatchWizardOptionItem(id="tone", title="Conversational tone", subtitle="Light jargon", recommended=True),
                LibraryHatchWizardOptionItem(id="cmp", title="No competitor names", subtitle="", recommended=False),
                LibraryHatchWizardOptionItem(id="legal", title="Legal / compliance careful", subtitle="Claims", recommended=False),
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
            headline="Ready to generate",
            subline="Tap continue.",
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

    brief = _merge_user_context(msgs, doc)
    return LibraryHatchWizardStepResponse(
        sufficient=True,
        question="",
        placeholder="",
        suggested_replies=[],
        assistant_message="Great — generating your module.",
        generation_brief=_sanitize_generation_brief_text(_clip(brief, 12000)),
    )


def _coerce_step_response(raw: Dict[str, Any], req: LibraryHatchWizardStepRequest, wire: CompanyDnaWire) -> LibraryHatchWizardStepResponse:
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
        min_sel = int(raw.get("min_selections") if raw.get("min_selections") is not None else raw.get("min_select") or 1)
    except (TypeError, ValueError):
        min_sel = 1
    try:
        max_sel = int(raw.get("max_selections") if raw.get("max_selections") is not None else raw.get("max_select") or 1)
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
        blob = f"{headline} {subline} {question}".lower()
        if "purpose" in blob or "why create" in blob or "intent" in blob:
            suggested = _purpose_chips(wire)[:6]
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
    if ui_kind == "interstitial":
        if not headline:
            headline = "Quick alignment"
        if not subline:
            subline = "We will keep going — tap continue when ready."

    if sufficient:
        if not generation_brief:
            generation_brief = _merge_user_context(msgs, req.document_excerpt or "")
        generation_brief = _sanitize_generation_brief_text(generation_brief)
        generation_brief = generation_brief[:12000]
        return LibraryHatchWizardStepResponse(
            sufficient=True,
            question="",
            placeholder="",
            suggested_replies=[],
            assistant_message=assistant_message or "Thanks — generating next.",
            generation_brief=generation_brief,
            headline="",
            subline="",
            ui_kind="free_text",
            options=[],
            min_selections=1,
            max_selections=1,
            scale_max=5,
        )

    if not question and ui_kind != "interstitial":
        return _fallback_response(req, wire)

    if ui_kind in ("single_select", "multi_select", "subtopics") and len(options) < 2:
        return _fallback_response(req, wire)

    return LibraryHatchWizardStepResponse(
        sufficient=False,
        question=question[:1200],
        placeholder=placeholder[:400] or ("Tap continue" if ui_kind == "interstitial" else "Your answer…"),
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


_SYSTEM = """You are the lead enablement architect for SalesNest — an onboarding and revenue readiness platform.
Managers use Hatch to ship fast, realistic training for new hires, ramping reps, tenured sellers, and leaders covering new products, ethics, talk tracks, and process.

Context you receive:
1) COMPANY_PROFILE — may be sparse; never ask users to restate fields already clear there.
2) MODE: "goals" (start from intent) or "document" (uploaded material first).
3) MODULE_LENGTH preference.
4) DOCUMENT_EXCERPT — optional; mine it and avoid redundant questions.
5) CONVERSATION — full Q&A so far.
6) USER_TURN_COUNT — number of user answers so far.
Hard cap: """ + str(_MAX_USER_TURNS) + """ user turns (the system forces completion after that).

**sufficient=true gating (critical):**
- Do **not** set sufficient=true until you have: **purpose/context**, **rep segment**, **pain/skill signals**, **drill focus**, **course/track name**, **program shape**, **module count** (or N/A), **primary module title**, **extra module titles** when count > 1 (or N/A), **one clear outcome**, **must-include + tone/guardrails**, **time budget** (per module + overall).

Turn order (follow unless conversation already covered a step): purpose & context (use COMPANY_PROFILE; do not ask users to restate DNA) → **rep segment** (new hire / ramping / tenured / existing refresh / managers) → pain/skill signals → drill focus → **course name** → one vs multi-part → rough module count → **first module title** → other module titles if multi (chips + type) → outcome → must-include + tone (multi when helpful) → **time budget** (durations + program length).
- Treat **""" + str(_MIN_USER_TURNS_BEFORE_SUFFICIENT) + """** user turns as the usual minimum before sufficient=true. If COMPANY_PROFILE is sparse (thin product/ICP, low DNA health %, few objections, or empty/short DOCUMENT_EXCERPT), keep asking until about **""" + str(_MIN_USER_TURNS_WHEN_CONTEXT_THIN) + """** user turns unless the user explicitly asks to generate now.
- After USER_TURN_COUNT reaches """ + str(max(_MAX_USER_TURNS - 2, 1)) + """ or higher, bias strongly toward sufficient=true unless a critical blocker is still unknown.

Spread questions across turns; use interstitial sparingly. For title or naming steps, use **free_text** plus **suggested_replies** (3–6 short chips) — chips are optional starters only.

Question style (critical): **One simple ask per turn.** Keep **headline** under ~10 words, **subline** under ~14 words or empty, **question** under ~16 words. No compound or multi-part questions. Plain language — not a paragraph.

Return STRICT JSON:
{
  "sufficient": boolean,
  "assistant_message": string (optional; max ~8 words),
  "generation_brief": string (only when sufficient=true): 6-10 SHORT lines of plain text, each line starting with "- " (markdown bullets). No JSON arrays, no Python list syntax, no wrapping the whole field in quotes. One idea per line; keep total under ~1200 characters. Must explicitly cover: purpose/context, rep segment, course/track name, program shape + module count, primary module title, extra module titles (or N/A), outcome, must-include + tone/guardrails, time budget, pain/drill signals when relevant.

  "headline": string (short card title — max ~10 words),
  "subline": string (optional helper — max ~14 words, or empty),
  "question": string (same ask as headline, plain — max ~16 words),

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
- free_text: options must be []. Always include 3-6 **suggested_replies** for naming/title/track/module-list steps (derive from COMPANY_PROFILE). User can ignore chips and type.
- single_select: 3-5 options, max_selections=1, min_selections=1. Short titles; subtitles optional and brief.
- multi_select: 4-7 options, max_selections 2-4, min_selections 1. Subline: short, e.g. "Pick all that apply." when max>1.
- subtopics: like single_select but exactly ONE option must have recommended=true. Short option titles.
- scale: options [], min_selections=0, max_selections=1, scale_max 4-5. One short readiness question.
- interstitial: options [], short headline + subline only (no long copy). question may be empty.

Voice: practical, brief, respectful. Avoid "lesson/learner" clichés; prefer "drill", "playbook", "ramp".

If sufficient=true: set ui_kind to "free_text", empty options, and fill generation_brief.
"""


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
