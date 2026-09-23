"""Normalize submitted onboarding answers for admin review UI."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Set, Tuple

DNA_REVIEW_FIELD_DEFS: Tuple[Dict[str, Any], ...] = (
    {
        "id": "company_name",
        "label": "Company name",
        "section_title": "Company",
        "gap_labels": ("Company name",),
    },
    {
        "id": "industry",
        "label": "Industry",
        "section_title": "Company",
        "gap_labels": ("Industry",),
    },
    {
        "id": "market_niche",
        "label": "Market niche",
        "section_title": "Company",
        "gap_labels": ("Market niche",),
    },
    {
        "id": "product_description",
        "label": "Product or service",
        "section_title": "Product",
        "gap_labels": ("Core product or service", "One-line pitch"),
    },
    {
        "id": "key_features",
        "label": "Key features or differentiators",
        "section_title": "Product",
        "gap_labels": ("Key features or differentiators",),
    },
    {
        "id": "pricing_context",
        "label": "Pricing & deal economics",
        "section_title": "Product",
        "gap_labels": (),
    },
    {
        "id": "icp_description",
        "label": "Ideal customer profile",
        "section_title": "ICP",
        "gap_labels": ("Ideal customer profile",),
    },
    {
        "id": "buyer_role",
        "label": "Primary buyer persona",
        "section_title": "ICP",
        "gap_labels": ("Primary buyer persona",),
    },
    {
        "id": "pain_points",
        "label": "Customer pain points",
        "section_title": "ICP",
        "gap_labels": ("Customer pain points",),
    },
    {
        "id": "objections",
        "label": "Common objections",
        "section_title": "Objections",
        "gap_labels": ("Common objections",),
    },
    {
        "id": "competitors",
        "label": "Top competitors",
        "section_title": "Objections",
        "gap_labels": ("Top competitors",),
    },
    {
        "id": "sales_motion",
        "label": "Sales motion",
        "section_title": "Sales process",
        "gap_labels": ("Sales motion",),
    },
    {
        "id": "scripts_closing",
        "label": "Scripts & closing approach",
        "section_title": "Sales process",
        "gap_labels": ("Sales scripts and closing",),
    },
    {
        "id": "top_performer",
        "label": "Top performer profile",
        "section_title": "Team & culture",
        "gap_labels": ("Top performer profile",),
    },
    {
        "id": "core_values",
        "label": "Core values",
        "section_title": "Team & culture",
        "gap_labels": ("Core values", "Day-one culture message"),
    },
    {
        "id": "additional_notes",
        "label": "Additional notes",
        "section_title": "Anything else",
        "gap_labels": (),
    },
)


def _s(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, list):
        return "\n".join(str(item).strip() for item in value if str(item).strip())
    return str(value).strip()


def _block_text(block: Any, key: str) -> str:
    if not isinstance(block, dict):
        return ""
    return _s(block.get(key))


def _lines_from_list(items: Any) -> str:
    if not isinstance(items, list):
        return ""
    lines: List[str] = []
    for item in items:
        if isinstance(item, str):
            text = item.strip()
        elif isinstance(item, dict):
            text = _s(item.get("text") or item.get("name"))
        else:
            text = ""
        if text:
            lines.append(text)
    return "\n".join(lines)


def _icp_from_dna(dna: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not dna:
        return {}
    raw = dna.get("icp_profile")
    if isinstance(raw, dict):
        return raw
    return {}


def _objection_lines(dna: Optional[Dict[str, Any]]) -> str:
    if not dna:
        return ""
    raw = dna.get("objections_profile")
    if isinstance(raw, list):
        return _lines_from_list(
            [item.get("text") if isinstance(item, dict) else item for item in raw]
        )
    return ""


def _competitor_lines(dna: Optional[Dict[str, Any]]) -> str:
    if not dna:
        return ""
    raw = dna.get("competitors_profile")
    if isinstance(raw, list):
        return _lines_from_list(
            [item.get("name") if isinstance(item, dict) else item for item in raw]
        )
    return ""


def build_review_values(
    *,
    onboarding_data: Optional[Dict[str, Any]],
    dna_row: Optional[Dict[str, Any]],
) -> Dict[str, str]:
    od = onboarding_data or {}
    ci = od.get("company_identity")
    wyb = od.get("what_you_sell_block")
    icp_b = od.get("icp_block")
    sp = od.get("sales_process_block")
    gt = od.get("great_looks_block")
    cult = od.get("culture_block")
    icp = _icp_from_dna(dna_row)

    values: Dict[str, str] = {}

    values["company_name"] = (
        _s(dna_row.get("company_name") if dna_row else "")
        or _block_text(ci, "organization_name")
        or _block_text(ci, "company_name")
    )
    values["industry"] = (
        _s(dna_row.get("industry") if dna_row else "")
        or _s(od.get("industry_label"))
        or _block_text(ci, "industry_description")
    )
    values["market_niche"] = _block_text(ci, "market_niche") or _block_text(
        ci, "market_niche_detail"
    )
    values["product_description"] = (
        _s(dna_row.get("product_description") if dna_row else "")
        or _block_text(wyb, "core_product")
        or _block_text(wyb, "one_line_pitch")
    )
    values["key_features"] = (
        _lines_from_list(dna_row.get("value_propositions") if dna_row else None)
        or _block_text(wyb, "key_features")
        or _block_text(wyb, "key_features_or_differentiators")
    )
    pricing_bits = [
        _block_text(wyb, "pricing_model"),
        _block_text(wyb, "deal_economics"),
    ]
    values["pricing_context"] = _s(
        dna_row.get("pricing_context") if dna_row else ""
    ) or "\n\n".join(bit for bit in pricing_bits if bit)
    values["icp_description"] = (
        _s(icp.get("description"))
        or _block_text(icp_b, "ideal_customer_profile")
        or _block_text(icp_b, "primary_buyer_persona")
    )
    values["buyer_role"] = (
        _s(icp.get("buyer_role"))
        or _block_text(icp_b, "primary_buyer_role")
        or _block_text(icp_b, "primary_buyer_persona")
    )
    values["pain_points"] = _lines_from_list(icp.get("pain_points")) or _block_text(
        icp_b, "pain_points"
    )
    values["objections"] = _objection_lines(dna_row) or _block_text(icp_b, "common_objections")
    values["competitors"] = (
        _competitor_lines(dna_row)
        or _block_text(wyb, "competitors")
        or _block_text(wyb, "top_competitors")
    )
    values["sales_motion"] = _s(dna_row.get("sales_methodology") if dna_row else "") or _block_text(
        sp, "sales_motion"
    )
    values["scripts_closing"] = _block_text(sp, "scripts_and_closing")
    values["top_performer"] = _block_text(gt, "top_performer_description")
    culture_bits = [_block_text(cult, "core_values"), _block_text(cult, "day_one_pride")]
    values["core_values"] = "\n\n".join(bit for bit in culture_bits if bit)
    values["additional_notes"] = _s(od.get("onboarding_closing_notes"))

    for field_def in DNA_REVIEW_FIELD_DEFS:
        values.setdefault(field_def["id"], "")

    return values


def flagged_labels_from_gap_report(gap_report: Optional[Dict[str, Any]]) -> Set[str]:
    labels: Set[str] = set()
    if not isinstance(gap_report, dict):
        return labels
    for section in gap_report.get("sections") or []:
        if not isinstance(section, dict) or section.get("status") == "complete":
            continue
        for label in section.get("missing_fields") or []:
            text = str(label).strip()
            if text:
                labels.add(text)
    return labels


def field_gap_status(
    *,
    gap_labels: Tuple[str, ...],
    value: str,
    flagged_labels: Set[str],
) -> Optional[str]:
    flagged = any(label in flagged_labels for label in gap_labels)
    has_value = bool(value.strip())
    if flagged and has_value:
        return "confirmed"
    if flagged and not has_value:
        return "needs_attention"
    return None


SUBMISSION_BLOCK_KEYS = (
    "company_identity",
    "what_you_sell_block",
    "icp_block",
    "great_looks_block",
    "culture_block",
    "sales_team_block",
    "sales_process_block",
)


def has_submission_data(onboarding_data: Optional[Dict[str, Any]]) -> bool:
    if not onboarding_data:
        return False

    for key in SUBMISSION_BLOCK_KEYS:
        block = onboarding_data.get(key)
        if isinstance(block, dict) and any(_s(value) for value in block.values()):
            return True

    if _s(onboarding_data.get("onboarding_closing_notes")):
        return True
    if onboarding_data.get("rag_session_id"):
        return True
    if isinstance(onboarding_data.get("gap_report"), dict):
        return True

    draft = onboarding_data.get("team_onboarding_draft")
    if isinstance(draft, dict):
        for key in SUBMISSION_BLOCK_KEYS:
            block = draft.get(key)
            if isinstance(block, dict) and any(_s(value) for value in block.values()):
                return True

    return False


def sections_have_answers(sections: List[Dict[str, Any]]) -> bool:
    for section in sections:
        for field in section.get("fields") or []:
            if _s(field.get("answer")):
                return True
    return False


def build_review_sections(
    *,
    onboarding_data: Optional[Dict[str, Any]],
    dna_row: Optional[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    values = build_review_values(onboarding_data=onboarding_data, dna_row=dna_row)
    gap_report = (onboarding_data or {}).get("gap_report")
    flagged = flagged_labels_from_gap_report(gap_report if isinstance(gap_report, dict) else None)

    section_order: List[str] = []
    section_map: Dict[str, List[Dict[str, Any]]] = {}

    for field_def in DNA_REVIEW_FIELD_DEFS:
        title = str(field_def["section_title"])
        if title not in section_map:
            section_map[title] = []
            section_order.append(title)
        answer = values.get(field_def["id"], "")
        section_map[title].append(
            {
                "id": field_def["id"],
                "label": field_def["label"],
                "section_title": title,
                "answer": answer,
                "has_answer": bool(answer.strip()),
                "gap_status": field_gap_status(
                    gap_labels=tuple(field_def.get("gap_labels") or ()),
                    value=answer,
                    flagged_labels=flagged,
                ),
            }
        )

    sections = [{"title": title, "fields": section_map[title]} for title in section_order]
    closing_notes = _s((onboarding_data or {}).get("onboarding_closing_notes")) or None
    return sections, closing_notes
