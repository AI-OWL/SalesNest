"""SalesNest universal sales curriculum.

Companies keep their own products, customers, and policies. SalesNest keeps
the module structure. Generated library modules are classified into these
names so a dealership, roofing company, or bank can share one framework.
"""

from __future__ import annotations

from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

# 14 learning modules. Live certification is the capstone, not a lesson module.
UNIVERSAL_MODULES: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    (
        "Company Knowledge",
        ("company", "who we are", "mission", "values", "about us", "culture", "overview"),
    ),
    (
        "Understanding Your Prospect",
        ("prospect", "icp", "ideal customer", "buyer", "customer profile", "who we sell"),
    ),
    (
        "Understanding Your Role & Impact",
        ("role", "impact", "kpi", "responsib", "expectation"),
    ),
    (
        "Your Pitch",
        ("pitch", "opening", "value proposition", "introduce"),
    ),
    (
        "Discovery Questions",
        ("discovery", "qualif", "needs analysis", "asking question"),
    ),
    (
        "Objection Handling",
        ("objection", "pushback", "concern", "price objection"),
    ),
    (
        "Closing Techniques",
        ("clos", "commitment", "ask for the sale", "next step"),
    ),
    (
        "Follow-Up Techniques",
        ("follow", "re-engage", "reengage", "nurture"),
    ),
    (
        "Solutions You Provide",
        (
            "solution",
            "product",
            "feature",
            "offering",
            "vehicle",
            "suv",
            "truck",
            "trim",
            "lineup",
            "model",
            "roof",
            "package",
            "equipment",
        ),
    ),
    (
        "Leaving Voicemails",
        ("voicemail", "voice mail", "callback"),
    ),
    (
        "Mindset & Performance",
        ("mindset", "performance", "resilien", "motivation"),
    ),
    (
        "Communication & Professionalism",
        ("communication", "professional", "rapport", "listening", "tone"),
    ),
    (
        "Industry Terminology",
        ("terminolog", "glossary", "jargon", "vocabulary"),
    ),
    (
        "Advanced Sales Conversations",
        ("advanced", "negotiat", "multi stakeholder", "multi-stakeholder", "complex"),
    ),
)

UNIVERSAL_MODULE_TITLES: Tuple[str, ...] = tuple(title for title, _ in UNIVERSAL_MODULES)

_CANONICAL = {title.lower(): title for title in UNIVERSAL_MODULE_TITLES}


def canonical_module_title(title: str, description: str = "") -> Optional[str]:
    """Return the universal module this title belongs to, or None if unclear."""
    raw = (title or "").strip()
    if not raw:
        return None
    exact = _CANONICAL.get(raw.lower())
    if exact:
        return exact
    blob = f"{raw} {description or ''}".lower()
    best: Optional[str] = None
    best_hits = 0
    for canonical, hints in UNIVERSAL_MODULES:
        hits = sum(1 for hint in hints if hint in blob)
        if hits > best_hits:
            best = canonical
            best_hits = hits
    return best if best_hits else None


def classify_outline_modules(modules: Sequence[Any]) -> List[Any]:
    """Rename generated modules onto the universal curriculum when the match is clear.

    A canonical title is used once. Later modules that map to the same slot keep
    their specific title so two product modules do not collapse into one name.
    """
    used = set()
    out: List[Any] = []
    for module in modules:
        title = str(getattr(module, "title", "") or "")
        description = str(getattr(module, "description", "") or "")
        canonical = canonical_module_title(title, description)
        if canonical and canonical not in used:
            used.add(canonical)
            if hasattr(module, "model_copy"):
                module = module.model_copy(update={"title": canonical})
            elif isinstance(module, dict):
                module = {**module, "title": canonical}
        out.append(module)
    return out


def classify_skeleton(modules: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    used = set()
    out: List[Dict[str, Any]] = []
    for module in modules:
        item = dict(module)
        canonical = canonical_module_title(
            str(item.get("title") or ""),
            str(item.get("description") or ""),
        )
        if canonical and canonical not in used:
            used.add(canonical)
            item["title"] = canonical
        out.append(item)
    return out
