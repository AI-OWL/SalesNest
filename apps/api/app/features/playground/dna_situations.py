"""Extract distinct DNA situations and size generation to cover them.

Library size is situations × difficulty levels (no fixed 9-slot / cartesian
cap). Situational variety is separate from motion/difficulty. Persona names
may repeat; the same underlying situation is only reused as an intensity
variant (easy/medium/hard).
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Iterable, List, Optional, Sequence

from app.features.company_dna.schemas import CompanyDnaWire
from app.features.playground.dna_focus import PlaygroundFocusArea
from app.features.playground.hub_subcategories import (
    difficulty_for_motion_group,
    motion_groups_for_hub,
)

logger = logging.getLogger(__name__)

_BUYER_ROLE_MAX = 8000

# Default intensity axis. Skip a level only when the hub has no motion for it.
GENERATION_DIFFICULTIES = ("easy", "medium", "hard")

# Soft sanity check: log (do not block) if one DNA chip would emit more than this.
CHIP_SCENARIO_WARN_LIMIT = 60

_BOILERPLATE = re.compile(
    r"(typically (driven|falls|move from)|when pitching|three core|"
    r"the following key|ideal customer profile includes)",
    re.I,
)
_UNDERLYING = re.compile(r"^the underlying concern", re.I)
_TRIGGER_WHY = re.compile(r"^why it drives action", re.I)
_COMMITTEE_HINT = re.compile(
    r"evaluator|security|compliance|financial approver|\bcfo\b|it director|"
    r"procurement|buying committee",
    re.I,
)
_PRIMARY_BUYER_HINT = re.compile(
    r"economic buyer|operational buyer|end-user|champion|primary buyer",
    re.I,
)
_JOBISH = re.compile(
    r"\b(vp|vice president|director|head of|chief|cro|cfo|cio|ciso|cto|coo|"
    r"manager|officer|revops director|enablement manager|director of enablement)\b",
    re.I,
)
_BOLD = re.compile(r"\*\*([^*]{3,90})\*\*")
_TOKEN = re.compile(r"[a-z0-9$]+")
_STOP = frozenset(
    {
        "the",
        "a",
        "an",
        "and",
        "or",
        "of",
        "to",
        "for",
        "in",
        "on",
        "with",
        "our",
        "we",
        "already",
        "too",
        "that",
        "this",
        "their",
        "they",
        "are",
        "is",
        "not",
        "have",
        "has",
        "been",
        "from",
        "into",
        "about",
    }
)


@dataclass(frozen=True)
class DnaSituation:
    id: str
    kind: str  # buyer | committee | pain | trigger | objection | competitor | other
    title: str
    summary: str
    buyer_motivation: str = ""
    objection_seed: str = ""


@dataclass
class AssignedSlot:
    area_id: str
    motion_group: list[str]
    difficulty: str
    situation: DnaSituation
    motion_primary: str = ""


def truncate_at_sentence_boundary(text: str, max_len: int = _BUYER_ROLE_MAX) -> str:
    """Trim long DNA fields at a sentence (or word) boundary instead of mid-token."""
    t = (text or "").strip()
    if max_len <= 0 or len(t) <= max_len:
        return t
    cut = t[:max_len]
    floor = int(max_len * 0.5)
    for sep in (". ", ".\n", "! ", "? ", ".\r\n"):
        idx = cut.rfind(sep)
        if idx >= floor:
            return cut[: idx + 1].strip()
    idx = cut.rfind(" ")
    if idx >= floor:
        return cut[:idx].rstrip() + "…"
    return cut.rstrip() + "…"


def _slug(text: str, prefix: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")[:48]
    return f"{prefix}-{s}" if s else prefix


def _heading_situations(text: str, *, kind: str, prefix: str) -> List[DnaSituation]:
    out: List[DnaSituation] = []
    for m in re.finditer(r"^#{2,3}\s+\d+\.\s+(.+)$", text or "", re.M):
        title = m.group(1).strip()
        if len(title) < 8 or _is_boilerplate(title):
            continue
        if _already_covered(title, out):
            continue
        out.append(
            DnaSituation(
                id=_slug(title, prefix),
                kind=kind,
                title=title[:80],
                summary=title[:600],
                buyer_motivation=title[:400],
            )
        )
    return out


def _looks_like_competitor_name(name: str) -> bool:
    n = (name or "").strip()
    if ":" in n:
        n = n.split(":", 1)[0].strip()
    if len(n) < 2 or len(n) > 60:
        return False
    if n[0].islower():
        return False
    if n.count(" ") > 5:
        return False
    if re.match(r"^(Because|Based|These|The Pure-Play|Here are|Top competitors)\b", n, re.I):
        return False
    return True
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")[:48]
    return f"{prefix}-{s}" if s else prefix


def _is_boilerplate(text: str) -> bool:
    t = (text or "").strip()
    if len(t) < 10:
        return True
    if _TRIGGER_WHY.match(t):
        return False
    if t.endswith(":") and len(t) < 90 and _BOILERPLATE.search(t):
        return True
    if t.endswith(":") and len(t) < 90:
        return False
    if _BOILERPLATE.search(t) and len(t) < 220:
        return True
    return False


def _clean_line(raw: str) -> str:
    t = (raw or "").strip()
    t = t.lstrip("-*•").strip()
    t = re.sub(r"^\d+[.)]\s*", "", t)
    t = t.replace("**", "").strip()
    t = re.sub(r"^the trigger:\s*", "", t, flags=re.I)
    return t.strip()


def _iter_bullets(text: str) -> List[str]:
    if not (text or "").strip():
        return []
    out: List[str] = []
    buf: List[str] = []
    for line in text.replace("\r", "").split("\n"):
        stripped = line.strip()
        if not stripped:
            if buf:
                out.append(" ".join(buf).strip())
                buf = []
            continue
        if stripped.startswith(("#", "* ", "- ", "•")) or re.match(r"^\d+[.)]\s", stripped):
            if buf:
                out.append(" ".join(buf).strip())
                buf = []
            buf.append(stripped)
        elif buf:
            buf.append(stripped)
        else:
            out.append(stripped)
    if buf:
        out.append(" ".join(buf).strip())
    return out


def _title_from_bullet(bullet: str) -> tuple[str, str]:
    """Return (short_title, remainder) from a markdown/role bullet."""
    bolds = _BOLD.findall(bullet)
    rest = _clean_line(_BOLD.sub(" ", bullet))
    rest = re.sub(r"\s+", " ", rest).strip(" :.-")
    for cand in bolds:
        c = cand.strip().rstrip(".:")
        if _JOBISH.search(c) or re.search(r"\b(buyer|champion|end-user)\b", c, re.I):
            return c, rest
    if bolds:
        # Ignore topic headings (pain names, etc.) that are not roles.
        return "", rest
    # First clause before em-dash / period if it looks like a role.
    head = re.split(r"[:.—]| - ", rest, maxsplit=1)[0].strip()
    if 4 <= len(head) <= 80 and _JOBISH.search(head):
        return head, rest
    return "", rest


def _tokens(text: str) -> set[str]:
    return {w for w in _TOKEN.findall((text or "").lower()) if len(w) > 2 and w not in _STOP}


def _already_covered(title: str, existing: Sequence[DnaSituation]) -> bool:
    key = _tokens(title)
    if not key:
        return False
    for sit in existing:
        other = _tokens(sit.title)
        if not other:
            continue
        overlap = len(key & other) / max(1, min(len(key), len(other)))
        if overlap >= 0.6:
            return True
    return False


def _role_kind(title: str, rest: str) -> str:
    blob = f"{title} {rest}"
    if _PRIMARY_BUYER_HINT.search(blob):
        return "buyer"
    if _COMMITTEE_HINT.search(blob):
        return "committee"
    return "buyer"


def _extract_roles(text: str, *, kind: str = "buyer", prefix: str = "buyer") -> List[DnaSituation]:
    out: List[DnaSituation] = []
    for bullet in _iter_bullets(text):
        if _is_boilerplate(bullet) and not _BOLD.search(bullet):
            continue
        title, rest = _title_from_bullet(bullet)
        if not title:
            continue
        if _already_covered(title, out):
            continue
        summary = rest or title
        rk = _role_kind(title, rest)
        use_prefix = "committee" if rk == "committee" else prefix
        out.append(
            DnaSituation(
                id=_slug(title, use_prefix),
                kind=rk,
                title=title[:80],
                summary=summary[:600],
                buyer_motivation=summary[:400],
            )
        )
    return out


def _extract_listed(items: Iterable[str], *, kind: str, prefix: str) -> List[DnaSituation]:
    out: List[DnaSituation] = []
    pending_title: Optional[str] = None
    pending_bits: List[str] = []

    def flush() -> None:
        nonlocal pending_title, pending_bits
        if not pending_title:
            pending_bits = []
            return
        body = " ".join(pending_bits).strip() or pending_title
        if not _already_covered(pending_title, out):
            out.append(
                DnaSituation(
                    id=_slug(pending_title, prefix),
                    kind=kind,
                    title=pending_title[:80],
                    summary=body[:600],
                    buyer_motivation=body[:400] if kind in ("pain", "trigger") else "",
                    objection_seed=body[:400] if kind == "objection" else "",
                )
            )
        pending_title = None
        pending_bits = []

    for raw in items:
        t = _clean_line(str(raw or ""))
        if not t:
            continue
        heading = t.startswith("#") or (t.endswith(":") and len(t) < 80 and not _is_boilerplate(t))
        if heading:
            flush()
            pending_title = t.lstrip("#").strip(" :")
            continue
        if _is_boilerplate(t):
            continue
        if _UNDERLYING.match(t) or _TRIGGER_WHY.match(t):
            extra = re.sub(r"^[^:]*:\s*", "", t).strip()
            if pending_title:
                pending_bits.append(extra or t)
            elif out:
                prev = out[-1]
                merged = f"{prev.summary} {extra or t}".strip()
                out[-1] = DnaSituation(
                    id=prev.id,
                    kind=prev.kind,
                    title=prev.title,
                    summary=merged[:600],
                    buyer_motivation=prev.buyer_motivation or merged[:400],
                    objection_seed=prev.objection_seed
                    or (merged[:400] if kind == "objection" else ""),
                )
            continue
        if pending_title:
            pending_bits.append(t)
            continue
        short = t.split(".")[0].strip()
        title = short[:80] if len(short) <= 80 else (short[:77] + "…")
        if _already_covered(title, out):
            continue
        out.append(
            DnaSituation(
                id=_slug(title, prefix),
                kind=kind,
                title=title,
                summary=t[:600],
                buyer_motivation=t[:400] if kind in ("pain", "trigger") else "",
                objection_seed=t[:400] if kind == "objection" else "",
            )
        )
    flush()
    return out


def extract_situations_for_area(
    wire: CompanyDnaWire, area: PlaygroundFocusArea
) -> List[DnaSituation]:
    """Distinct situational entities in this DNA chip — not reworded copies."""
    aid = (area.id or "").strip()
    icp = wire.icp
    desc = (icp.description or "").strip()
    buyer = (icp.buyer_role or "").strip()
    combined_icp = "\n".join(p for p in (buyer, desc) if p)

    if aid == "icp-role":
        role_blob = "\n".join(p for p in (buyer, desc, (wire.product_description or "")) if p)
        roles = _extract_roles(role_blob, prefix="buyer")
        pains = _extract_listed(icp.pain_points or [], kind="pain", prefix="pain")
        triggers = _extract_listed(icp.goals or [], kind="trigger", prefix="trigger")
        triggers = _dedupe(
            triggers
            + _heading_situations(desc, kind="trigger", prefix="trigger")
            + _heading_situations(wire.product_description or "", kind="trigger", prefix="trigger")
        )
        out = _dedupe(roles + pains + triggers)
        if not out:
            title = (buyer.split(".")[0] or area.label or "Buyer").strip()[:80]
            out = [
                DnaSituation(
                    id=_slug(title, "buyer"),
                    kind="buyer",
                    title=title,
                    summary=combined_icp[:600] or title,
                    buyer_motivation=combined_icp[:400],
                )
            ]
        return out

    if aid == "objections" or aid.startswith("obj-"):
        texts = [o.text for o in (wire.objections or []) if (o.text or "").strip()]
        out = _extract_listed(texts, kind="objection", prefix="obj")
        return out or [
            DnaSituation(
                id="obj-generic",
                kind="objection",
                title="Core objection",
                summary="Prospect pushback from Company Information",
                objection_seed="status quo / budget / timing",
            )
        ]

    if aid == "pains" or aid.startswith("pain-"):
        pains = list(icp.pain_points or [])
        if aid.startswith("pain-"):
            suffix = aid.split("-", 1)[1]
            if suffix.isdigit():
                idx = int(suffix)
                if 0 <= idx < len(pains):
                    pains = [pains[idx]]
        out = _extract_listed(pains, kind="pain", prefix="pain")
        return out or [
            DnaSituation(
                id="pain-generic",
                kind="pain",
                title=area.label or "Pain",
                summary=(pains[0] if pains else area.label)[:600],
            )
        ]

    if aid == "competitors" or aid.startswith("comp-"):
        comps = [c for c in (wire.competitors or []) if (c.name or "").strip()]
        out: List[DnaSituation] = []
        for comp in comps:
            raw_name = (comp.name or "").strip()
            name = raw_name.split(":", 1)[0].strip() if ":" in raw_name else raw_name
            if not _looks_like_competitor_name(name):
                continue
            pos = (comp.positioning or "").strip()
            if not pos and ":" in raw_name:
                pos = raw_name.split(":", 1)[1].strip()
            out.append(
                DnaSituation(
                    id=_slug(name, "comp"),
                    kind="competitor",
                    title=name[:80],
                    summary=(pos or f"Cross-shop vs {name}")[:600],
                    objection_seed=pos[:400],
                )
            )
        return out or [
            DnaSituation(
                id="comp-generic",
                kind="competitor",
                title="Competitor",
                summary="Competitive displacement",
            )
        ]

    if aid == "pricing":
        bits = [
            (wire.pricing_context or "").strip(),
            f"Average deal size {wire.deal_size_avg}" if wire.deal_size_avg else "",
            f"Sales cycle {wire.sales_cycle_days} days" if wire.sales_cycle_days else "",
        ]
        body = " ".join(b for b in bits if b).strip()
        return [
            DnaSituation(
                id="pricing-core",
                kind="other",
                title="Pricing / commercial terms",
                summary=body[:600] or "Pricing conversation",
                objection_seed=body[:400],
            )
        ]

    if aid == "product":
        body = (wire.product_description or wire.company_name or area.label or "").strip()
        return [
            DnaSituation(
                id="product-core",
                kind="other",
                title=(wire.company_name or "Product")[:80],
                summary=body[:600],
            )
        ]

    if aid == "value":
        values = [str(v).strip() for v in (wire.value_propositions or []) if str(v).strip()]
        out = _extract_listed(values[:6], kind="other", prefix="value")
        return out or [
            DnaSituation(
                id="value-core",
                kind="other",
                title="Value props",
                summary=(values[0] if values else area.label)[:600],
            )
        ]

    if aid == "method":
        body = (wire.sales_methodology or "").strip() or area.label
        return [
            DnaSituation(
                id="method-core",
                kind="other",
                title="Sales motion",
                summary=body[:600],
            )
        ]

    if aid == "industry":
        return [
            DnaSituation(
                id="industry-core",
                kind="other",
                title=(wire.industry or "Industry")[:80],
                summary=(wire.industry or area.label)[:600],
            )
        ]

    if aid in ("policies", "company"):
        blob = "\n".join(
            p
            for p in (
                (wire.company_playbook or "").strip(),
                (wire.winning_patterns or "").strip(),
                (wire.product_description or "").strip(),
            )
            if p
        )
        title = "Policy pushback" if aid == "policies" else (wire.company_name or "Company")[:80]
        return [
            DnaSituation(
                id=f"{aid}-core",
                kind="other",
                title=title,
                summary=(blob or area.label)[:600],
                objection_seed=(blob or area.label)[:400],
            )
        ]

    return [
        DnaSituation(
            id=_slug(area.id or "focus", "sit"),
            kind="other",
            title=area.label or area.id,
            summary=area.label or area.id,
        )
    ]


def _dedupe(items: Sequence[DnaSituation]) -> List[DnaSituation]:
    out: List[DnaSituation] = []
    seen_ids: set[str] = set()
    for sit in items:
        if sit.id in seen_ids or _already_covered(sit.title, out):
            continue
        seen_ids.add(sit.id)
        out.append(sit)
    return out


def difficulties_available_for_hub(hub_id: str) -> List[str]:
    """easy/medium/hard levels this hub can hang a card on via a motion group."""
    groups = motion_groups_for_hub(hub_id)
    if not groups:
        return list(GENERATION_DIFFICULTIES)
    found = [
        d
        for d in GENERATION_DIFFICULTIES
        if any(difficulty_for_motion_group(g, hub_id) == d for g in groups)
    ]
    return found or ["medium"]


def difficulties_for_situation(situation: DnaSituation, hub_id: str) -> List[str]:
    """Default: every hub-supported difficulty.

    Skip a difficulty only when the hub has no motion group mapped to it
    (nothing for Training Hub filters to match). Situation kind never drops
    a level — a trigger event is still the same situation at hard (renewal)
    vs easy (discovery); only pushback intensity changes.
    """
    del situation  # kind is not a skip signal; intensity is behavioral
    return difficulties_available_for_hub(hub_id)


def _motion_group_for_difficulty(hub_id: str, difficulty: str, rotate: int) -> list[str]:
    groups = motion_groups_for_hub(hub_id)
    matched = [list(g) for g in groups if difficulty_for_motion_group(g, hub_id) == difficulty]
    if matched:
        return matched[rotate % len(matched)]
    if groups:
        return list(groups[rotate % len(groups)])
    return []


def plan_slots_for_situations(
    situations: Sequence[DnaSituation],
    *,
    area_id: str,
    hub_id: str,
    difficulties: Optional[Sequence[str]] = None,
) -> List[AssignedSlot]:
    """One slot per extracted situation × each appropriate difficulty.

    No fixed 9-slot (or cartesian) cap. Every extracted situation is covered.
    """
    sits = list(situations) or [
        DnaSituation(id="sit-fallback", kind="other", title="Buyer", summary="Buyer conversation")
    ]
    assigned: List[AssignedSlot] = []
    levels = [d for d in (difficulties or difficulties_available_for_hub(hub_id)) if d]
    if not levels:
        levels = ["hard"]
    diffs_for_sit = [difficulties_for_situation(s, hub_id) for s in sits]
    # Difficulty-major so LLM batches of ~9 are distinct situations at one
    # intensity, then the same set at the next intensity.
    for difficulty in levels:
        for i, sit in enumerate(sits):
            if difficulties is None and difficulty not in diffs_for_sit[i]:
                continue
            group = _motion_group_for_difficulty(hub_id, difficulty, rotate=i)
            primary = group[0] if group else "general"
            assigned.append(
                AssignedSlot(
                    area_id=area_id,
                    motion_group=group,
                    difficulty=difficulty,
                    situation=sit,
                    motion_primary=primary,
                )
            )

    if len(assigned) > CHIP_SCENARIO_WARN_LIMIT:
        logger.warning(
            "[GENERATE] chip_scenario_volume_high area=%s scenarios=%s situations=%s "
            "limit=%s (extraction may have over-split; not blocking)",
            area_id,
            len(assigned),
            len(sits),
            CHIP_SCENARIO_WARN_LIMIT,
        )
    return assigned


def situation_fingerprint(persona: dict) -> set[str]:
    """Token set of motivation + objections. Ignores persona name."""
    name = str(persona.get("name") or "").strip().lower()
    parts = [
        str(persona.get("description") or ""),
        str(persona.get("background") or ""),
        " ".join(str(o) for o in (persona.get("objection_patterns") or [])),
        str(persona.get("title") or ""),
    ]
    blob = " ".join(parts).lower()
    if name:
        blob = blob.replace(name, " ")
    return _tokens(blob)


def near_duplicate_situation_pairs(personas: Sequence[dict]) -> List[tuple[int, int, float]]:
    """
    Pairs in this DNA-chip batch whose situation is substantially the same.

    Same assigned situation_id (difficulty copies) is allowed.
    Same persona name is allowed. Only situation reuse across different ids flags.
    """
    fps = [situation_fingerprint(p) for p in personas]
    ids = [str(p.get("_situation_id") or "") for p in personas]
    flagged: List[tuple[int, int, float]] = []
    for i in range(len(personas)):
        if not fps[i]:
            continue
        for j in range(i + 1, len(personas)):
            if ids[i] and ids[j] and ids[i] == ids[j]:
                continue
            union = fps[i] | fps[j]
            if not union:
                continue
            score = len(fps[i] & fps[j]) / len(union)
            if score >= 0.55:
                flagged.append((i, j, round(score, 3)))
    return flagged


def log_near_duplicate_situations(area_id: str, personas: Sequence[dict]) -> int:
    pairs = near_duplicate_situation_pairs(personas)
    for i, j, score in pairs:
        a = personas[i]
        b = personas[j]
        logger.warning(
            "[GENERATE] situation_near_duplicate area=%s score=%s "
            "a_title=%s a_sit=%s b_title=%s b_sit=%s "
            "(persona names ignored; flag is situation reuse only)",
            area_id,
            score,
            a.get("title"),
            a.get("_situation_id"),
            b.get("title"),
            b.get("_situation_id"),
        )
    return len(pairs)


DIFFICULTY_BEHAVIOR = """
Difficulty is a BEHAVIOR axis, separate from the assigned situation:
- easy: open/curious opening; ONE mild objection; willing to take a next step; low skepticism.
- medium: cautious; 2–3 stacked objections; wants proof/ROI; will not commit on this call.
- hard: the toughest realistic version of this company's own pricing, policies, objections, and process. Defensive opening. Stack budget, status quo, and risk in one conversation. High bar. The prospect may refuse to move. Use the company facts in the DNA slice. Do not invent a generic buyer.
Do NOT invent a different buyer or pain to make it harder. Hard = more intensity on the SAME assigned situation.
"""
