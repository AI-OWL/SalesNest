"""Generate Company DNA Manager catalog from portfolio stores + seed content."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import Any, Optional

from app.models.organizations import Organization

from .algorithms import compute_freshness, customization_summary, stores_behind_master, utcnow
from .types import DnaCategory, SuggestedActionRoute


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "dna_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _seed(s: str) -> int:
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


# Catalog of DNA sections the owner audits. Gaps are first-class rows.
_DNA_SEED: list[dict[str, Any]] = [
    {
        "category": DnaCategory.PRODUCT.value,
        "title": "EV Trim Specs & Range Claims",
        "content": (
            "Lead with usable range under mixed driving, then battery warranty. "
            "Never quote lab-only numbers without the real-world caveat."
        ),
        "days_ago": 12,
        "editor": "Jordan Blake",
        "signal": None,
    },
    {
        "category": DnaCategory.PRODUCT.value,
        "title": "Financing & APR Packages",
        "content": (
            "Current promo APR ladder by credit tier. Always disclose term length "
            "before monthly payment so buyers can compare apples-to-apples."
        ),
        "days_ago": 61,
        "editor": "Priya Shah",
        "signal": {
            "detail": "competitor pricing changed",
            "days_ago": 14,
        },
    },
    {
        "category": DnaCategory.PRODUCT.value,
        "title": "Certified Pre-Owned Warranty Map",
        "content": "CPO coverage tiers, deductible, and transfer rules by brand.",
        "days_ago": 28,
        "editor": "Alex Rivera",
        "signal": None,
    },
    {
        "category": DnaCategory.PRODUCT.value,
        "title": "New Commercial Fleet Line",
        "content": "",
        "days_ago": None,
        "editor": None,
        "signal": None,
        "is_gap": True,
    },
    {
        "category": DnaCategory.PERSONA.value,
        "title": "First-Time Buyer — Budget Anxious",
        "content": (
            "Opens with payment anxiety. Lead with total cost of ownership, "
            "then trade-in credit before discussing upgrades."
        ),
        "days_ago": 8,
        "editor": "Sam Ortiz",
        "signal": None,
    },
    {
        "category": DnaCategory.PERSONA.value,
        "title": "Fleet Manager — TCO Focused",
        "content": "Needs downtime math, residual value, and service SLA language.",
        "days_ago": 52,
        "editor": "Jordan Blake",
        "signal": None,
    },
    {
        "category": DnaCategory.PERSONA.value,
        "title": "Luxury Shopper — Status Sensitive",
        "content": "Responds to exclusivity and appointment scheduling, not discounts.",
        "days_ago": 19,
        "editor": "Priya Shah",
        "signal": None,
    },
    {
        "category": DnaCategory.OBJECTION.value,
        "title": "Financing Objection — Rate Concerns",
        "content": (
            "Acknowledge the rate, reframe to payment + term, then offer "
            "credit-tier alternatives without pressuring upgrade."
        ),
        "days_ago": 78,
        "editor": "Alex Rivera",
        "signal": {
            "detail": "new competitor mention trending in call transcripts",
            "days_ago": 9,
        },
    },
    {
        "category": DnaCategory.OBJECTION.value,
        "title": "Price — Out the Door vs Sticker",
        "content": "Separate fees, incentives, and trade before negotiating the unit price.",
        "days_ago": 33,
        "editor": "Sam Ortiz",
        "signal": None,
    },
    {
        "category": DnaCategory.OBJECTION.value,
        "title": "Trade-in Value Disappointment",
        "content": "Show wholesale comps, then rebuild value with CPO path if applicable.",
        "days_ago": 41,
        "editor": "Jordan Blake",
        "signal": None,
    },
    {
        "category": DnaCategory.OBJECTION.value,
        "title": "Timing / Need to Think About It",
        "content": "Diagnose the real blocker (partner, credit, inventory) before offering a follow-up.",
        "days_ago": 22,
        "editor": "Priya Shah",
        "signal": None,
    },
    {
        "category": DnaCategory.COMPETITIVE.value,
        "title": "vs Regional Volume Dealer — Price Wars",
        "content": (
            "Do not match on price alone. Differentiate on CSI, delivery experience, "
            "and post-sale service access."
        ),
        "days_ago": 55,
        "editor": "Alex Rivera",
        "signal": {
            "detail": "competitor launched matching APR promo",
            "days_ago": 6,
        },
    },
    {
        "category": DnaCategory.COMPETITIVE.value,
        "title": "vs Online Marketplace Brokers",
        "content": "Emphasize inspection transparency and same-day delivery vs shipped unknowns.",
        "days_ago": 15,
        "editor": "Sam Ortiz",
        "signal": None,
    },
    {
        "category": DnaCategory.COMPETITIVE.value,
        "title": "vs Luxury Peer Brand — Feature Parity",
        "content": "Lead with ownership experience and certified technician density, not feature checklists.",
        "days_ago": 90,
        "editor": "Jordan Blake",
        "signal": None,
    },
]


def _store_customizations(
    units: list[Organization],
    *,
    item_id: str,
    master_edited_at: Optional[Any],
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    editors = ["Morgan Lee", "Casey Quinn", "Drew Patel", "Riley Chen"]
    for idx, unit in enumerate(units):
        h = _seed(f"{item_id}|{unit.id}")
        is_custom = (h % 5) == 0 or (h % 7) == 0
        customized_at = None
        customized_by = None
        if is_custom and master_edited_at is not None:
            # Some stores customized before master (drift); some after.
            lag_days = (h % 40) + 1
            if (h % 3) == 0:
                # behind master
                customized_at = master_edited_at - timedelta(days=lag_days)
            else:
                customized_at = master_edited_at + timedelta(days=min(lag_days, 10))
            customized_by = editors[h % len(editors)]
        rows.append(
            {
                "store_id": str(unit.id),
                "store_name": unit.name,
                "is_customized": is_custom,
                "customized_at": customized_at.isoformat() if customized_at else None,
                "customized_by": customized_by,
                "behind_master": False,
                "drift_reason": None,
            }
        )
    if master_edited_at is not None:
        drifted = {
            d["store_id"]: d for d in stores_behind_master(rows, master_edited_at=master_edited_at)
        }
        for row in rows:
            d = drifted.get(row["store_id"])
            if d:
                row["behind_master"] = True
                row["drift_reason"] = d.get("drift_reason")
    return rows


def _version_history(
    *,
    item_id: str,
    title: str,
    content: str,
    last_edited_at: Any,
    last_edited_by: str,
    restored_version_id: Optional[str],
) -> list[dict[str, Any]]:
    now = utcnow()
    base = last_edited_at or now
    versions = [
        {
            "version_id": f"v_{item_id}_3",
            "edited_at": base.isoformat(),
            "edited_by": last_edited_by,
            "change_summary": "Latest master wording",
            "content_snapshot": content or "(empty)",
        },
        {
            "version_id": f"v_{item_id}_2",
            "edited_at": (base - timedelta(days=18)).isoformat(),
            "edited_by": "Priya Shah",
            "change_summary": "Tightened talk track after manager feedback",
            "content_snapshot": (
                content.replace("Always", "Prefer to").replace("Never", "Avoid")
                if content
                else "Draft placeholder content."
            ),
        },
        {
            "version_id": f"v_{item_id}_1",
            "edited_at": (base - timedelta(days=47)).isoformat(),
            "edited_by": "Alex Rivera",
            "change_summary": "Initial portfolio master published",
            "content_snapshot": f"Initial draft for {title}.",
        },
    ]
    if restored_version_id:
        for v in versions:
            if v["version_id"] == restored_version_id:
                versions = [
                    {
                        "version_id": f"v_{item_id}_restore",
                        "edited_at": now.isoformat(),
                        "edited_by": "Owner (restore)",
                        "change_summary": f"Restored version {restored_version_id}",
                        "content_snapshot": v["content_snapshot"],
                    },
                    *versions,
                ]
                break
    return versions


def build_dna_items(
    *,
    units: list[Organization],
    state: dict[str, Any],
    group_name: str,
) -> list[dict[str, Any]]:
    _ = group_name
    now = utcnow()
    restored = state.get("restored_versions") or {}
    items: list[dict[str, Any]] = []

    for seed in _DNA_SEED:
        item_id = _stable_id(seed["category"], seed["title"])
        is_gap = bool(seed.get("is_gap")) or not (seed.get("content") or "").strip()
        last_edited_at = None
        if seed.get("days_ago") is not None and not is_gap:
            last_edited_at = now - timedelta(days=int(seed["days_ago"]))

        signal_detail = None
        signal_at = None
        sig = seed.get("signal")
        if isinstance(sig, dict) and sig.get("detail"):
            signal_detail = str(sig["detail"])
            signal_at = now - timedelta(days=int(sig.get("days_ago") or 0))

        status, reason = compute_freshness(
            last_edited_at=last_edited_at,
            has_content=not is_gap,
            signal_detail=signal_detail,
            signal_detected_at=signal_at,
            now=now,
        )

        editor = seed.get("editor") or "—"
        content = seed.get("content") or ""
        if is_gap:
            content = ""
            reason = {
                "type": "time_based",
                "detail": (
                    f"No content yet — 0 modules reference this product. "
                    f"Gap is explicit so it cannot silently disappear."
                ),
            }

        customs = _store_customizations(units, item_id=item_id, master_edited_at=last_edited_at)
        cust_sum = customization_summary(customs)
        versions = _version_history(
            item_id=item_id,
            title=seed["title"],
            content=content,
            last_edited_at=last_edited_at,
            last_edited_by=editor,
            restored_version_id=restored.get(item_id),
        )

        # Pending agent-drafted update for signal-based stale items
        pending_approval = None
        if status == "stale" and reason and reason.get("type") == "signal_based":
            pending_approval = {
                "route": SuggestedActionRoute.BRIEFING_APPROVALS.value,
                "href": "/owner/briefing?tab=actions",
                "label": "Approve Suggested Update",
                "reason": "Agent drafted a DNA update — approve in Agent Briefing, not here.",
            }

        items.append(
            {
                "id": item_id,
                "category": seed["category"],
                "title": seed["title"],
                "content": content,
                "freshness_status": status,
                "freshness_reason": reason,
                "last_edited_at": last_edited_at.isoformat() if last_edited_at else None,
                "last_edited_by": editor if not is_gap else None,
                "store_customizations": customs,
                "customization_summary": cust_sum,
                "version_history": versions,
                "is_gap": is_gap,
                "modules_referencing": 0 if is_gap else 2 + (_seed(item_id) % 5),
                "pending_approval": pending_approval,
                "behind_master_count": sum(1 for c in customs if c.get("behind_master")),
            }
        )

    return items


def dna_summary(items: list[dict[str, Any]]) -> dict[str, Any]:
    from .algorithms import count_by_category, portfolio_freshness_pct

    counts = count_by_category(items, get_category=lambda i: i["category"])
    fresh = portfolio_freshness_pct(items, get_status=lambda i: i["freshness_status"])
    return {
        "counts_by_category": counts,
        **fresh,
        "headline": (
            f"{fresh['freshness_pct']}% current"
            + (
                f", {fresh['stale_count'] + fresh['aging_count']} flagged"
                if (fresh["stale_count"] + fresh["aging_count"])
                else ""
            )
        ),
    }
