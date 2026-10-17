"""Unit tests for Training & Company Information algorithms (pure, no DB)."""

from datetime import datetime, timedelta, timezone

from app.features.owner_portfolio.training_dna.algorithms import (
    compute_freshness,
    evaluate_module_flag,
    evaluate_module_gathering,
    evaluate_module_unadopted,
    filter_dna_items,
    frequency_trend_from_series,
    heatmap_cell_level,
    inline_diff_tokens,
    portfolio_freshness_pct,
    sort_dna_by_urgency,
    sort_modules_flagged_first,
    sort_objections_weakest_first,
    stores_behind_master,
    suggest_objection_action,
    trend_direction,
)
from app.features.owner_portfolio.training_dna.types import (
    MODULE_WEAK_PASS_RATE,
    FreshnessStatus,
    HeatCellLevel,
    SuggestedActionRoute,
)

NOW = datetime(2026, 9, 9, 15, 0, tzinfo=timezone.utc)


def test_freshness_time_thresholds():
    status, reason = compute_freshness(
        last_edited_at=NOW - timedelta(days=10),
        has_content=True,
        now=NOW,
    )
    assert status == FreshnessStatus.CURRENT.value
    assert reason is None

    status, reason = compute_freshness(
        last_edited_at=NOW - timedelta(days=50),
        has_content=True,
        now=NOW,
    )
    assert status == FreshnessStatus.AGING.value
    assert reason and reason["type"] == "time_based"

    status, reason = compute_freshness(
        last_edited_at=NOW - timedelta(days=80),
        has_content=True,
        now=NOW,
    )
    assert status == FreshnessStatus.STALE.value
    assert "untouched" in reason["detail"].lower()


def test_signal_based_stale_beats_recent_edit_age():
    """External change after last edit → stale even if within aging window."""
    status, reason = compute_freshness(
        last_edited_at=NOW - timedelta(days=20),
        has_content=True,
        signal_detail="competitor pricing changed",
        signal_detected_at=NOW - timedelta(days=5),
        now=NOW,
    )
    assert status == FreshnessStatus.STALE.value
    assert reason["type"] == "signal_based"
    assert "competitor pricing" in reason["detail"]


def test_gap_when_no_content():
    status, reason = compute_freshness(
        last_edited_at=None,
        has_content=False,
        now=NOW,
    )
    assert status == FreshnessStatus.GAP.value
    assert reason is not None


def test_portfolio_freshness_pct_empty_is_zero_not_hundred():
    summary = portfolio_freshness_pct([], get_status=lambda i: i["s"])
    assert summary["freshness_pct"] == 0
    assert summary["tracked_count"] == 0


def test_portfolio_freshness_pct_excludes_gaps_from_pct_denom():
    items = [
        {"s": "current"},
        {"s": "current"},
        {"s": "stale"},
        {"s": "gap"},
    ]
    summary = portfolio_freshness_pct(items, get_status=lambda i: i["s"])
    assert summary["freshness_pct"] == 67  # 2/3 tracked
    assert summary["gap_count"] == 1
    assert summary["stale_count"] == 1


def test_module_flag_requires_multi_store():
    single = [
        {"roleplay_pass_rate": 40, "completions": 25, "is_active": True},
        {"roleplay_pass_rate": 80, "completions": 25, "is_active": True},
    ]
    flagged, reason = evaluate_module_flag(store_performance=single)
    assert not flagged
    assert reason is None

    multi = [
        {"roleplay_pass_rate": 40, "completions": 25, "is_active": True},
        {"roleplay_pass_rate": 45, "completions": 25, "is_active": True},
        {"roleplay_pass_rate": 80, "completions": 25, "is_active": True},
    ]
    flagged, reason = evaluate_module_flag(store_performance=multi)
    assert flagged
    assert f"below {MODULE_WEAK_PASS_RATE:.0f}%" in reason
    assert "module design issue" in reason


def test_module_gathering_and_unadopted():
    gathering, msg = evaluate_module_gathering(total_completions=5)
    assert gathering and "20+" in msg

    unadopted, msg = evaluate_module_unadopted(
        published_at=NOW - timedelta(days=45),
        adoption_count=0,
        now=NOW,
    )
    assert unadopted and "not yet assigned" in msg

    ok, _ = evaluate_module_unadopted(
        published_at=NOW - timedelta(days=45),
        adoption_count=2,
        now=NOW,
    )
    assert not ok


def test_heatmap_insufficient_vs_colored():
    assert heatmap_cell_level(pass_rate=40, attempt_volume=3) == HeatCellLevel.INSUFFICIENT.value
    assert heatmap_cell_level(pass_rate=40, attempt_volume=20) == HeatCellLevel.WEAK.value
    assert heatmap_cell_level(pass_rate=60, attempt_volume=20) == HeatCellLevel.MODERATE.value
    assert heatmap_cell_level(pass_rate=80, attempt_volume=20) == HeatCellLevel.STRONG.value


def test_suggest_action_routes_people_vs_content():
    people = suggest_objection_action(
        weak_store_count=1,
        total_stores=9,
        store_pass_rate=42,
        store_level=HeatCellLevel.WEAK.value,
        weak_rep_count=3,
    )
    assert people["route"] == SuggestedActionRoute.COACHING.value
    assert "coaching" in people["label"].lower()

    systemic = suggest_objection_action(
        weak_store_count=5,
        total_stores=9,
        store_pass_rate=42,
        store_level=HeatCellLevel.WEAK.value,
        weak_rep_count=2,
    )
    assert systemic["route"] == SuggestedActionRoute.MODULE_LIBRARY.value
    assert "module" in systemic["label"].lower()


def test_trend_and_frequency():
    assert trend_direction([70, 68, 65, 60]) == "falling"
    assert trend_direction([50, 55, 60, 68]) == "rising"
    assert frequency_trend_from_series([20, 25, 35, 45]) == "rising"


def test_stores_behind_master():
    master = NOW
    rows = [
        {
            "store_id": "a",
            "is_customized": True,
            "customized_at": (NOW - timedelta(days=10)).isoformat(),
        },
        {
            "store_id": "b",
            "is_customized": True,
            "customized_at": (NOW + timedelta(days=2)).isoformat(),
        },
        {"store_id": "c", "is_customized": False, "customized_at": None},
    ]
    drifted = stores_behind_master(rows, master_edited_at=master)
    assert len(drifted) == 1
    assert drifted[0]["store_id"] == "a"
    assert (
        "behind" in drifted[0]["drift_reason"].lower()
        or "before" in drifted[0]["drift_reason"].lower()
    )


def test_sort_dna_signal_stale_first():
    items = [
        {"title": "A", "freshness_status": "current", "reason_type": None},
        {
            "title": "B",
            "freshness_status": "stale",
            "reason_type": "time_based",
        },
        {
            "title": "C",
            "freshness_status": "stale",
            "reason_type": "signal_based",
        },
        {"title": "D", "freshness_status": "aging", "reason_type": "time_based"},
    ]
    ordered = sort_dna_by_urgency(
        items,
        get_status=lambda i: i["freshness_status"],
        get_reason_type=lambda i: i["reason_type"],
        get_title=lambda i: i["title"],
    )
    assert [i["title"] for i in ordered] == ["C", "B", "D", "A"]


def test_filter_dna_stale_only():
    items = [
        {"category": "product", "status": "current", "text": "EV specs"},
        {"category": "product", "status": "stale", "text": "Financing"},
        {"category": "persona", "status": "aging", "text": "Fleet"},
    ]
    filtered = filter_dna_items(
        items,
        category="product",
        stale_only=True,
        query="",
        get_category=lambda i: i["category"],
        get_status=lambda i: i["status"],
        get_text=lambda i: i["text"],
    )
    assert len(filtered) == 1
    assert filtered[0]["text"] == "Financing"


def test_sort_modules_and_objections():
    mods = [
        {"title": "Z", "flagged": False, "unadopted": False, "pass": 80},
        {"title": "A", "flagged": True, "unadopted": False, "pass": 40},
        {"title": "B", "flagged": False, "unadopted": True, "pass": 0},
    ]
    ordered = sort_modules_flagged_first(
        mods,
        get_flagged=lambda m: m["flagged"],
        get_unadopted=lambda m: m["unadopted"],
        get_pass_rate=lambda m: m["pass"],
        get_title=lambda m: m["title"],
    )
    assert [m["title"] for m in ordered] == ["A", "B", "Z"]

    cats = [
        {"name": "Price", "avg": 70, "weak": 1},
        {"name": "Financing", "avg": 45, "weak": 4},
    ]
    weak_first = sort_objections_weakest_first(
        cats,
        get_avg=lambda c: c["avg"],
        get_weak_stores=lambda c: c["weak"],
        get_name=lambda c: c["name"],
    )
    assert weak_first[0]["name"] == "Financing"


def test_inline_diff_tokens():
    tokens = inline_diff_tokens("lead with range claims", "lead with usable range claims")
    ops = {t["op"] for t in tokens}
    assert "equal" in ops
    assert "insert" in ops
    assert any(t["text"] == "usable" and t["op"] == "insert" for t in tokens)


def test_weekly_avg_omits_empty_weeks():
    from app.features.owner_portfolio.training_dna.live import weekly_avg

    now = NOW
    pairs = [
        (now - timedelta(days=2), 80.0),
        (now - timedelta(days=3), 70.0),
    ]
    series = weekly_avg(pairs, n=10, now=now)
    assert series == [75.0]


def test_build_dna_items_emits_gap_rows_when_no_content():
    from app.features.owner_portfolio.training_dna.dna import build_dna_items

    items = build_dna_items(units=[], state={}, dna_map={}, modules=[])
    assert len(items) == 4
    assert all(i["is_gap"] for i in items)
    assert all(i["freshness_status"] == "gap" for i in items)


def test_section_content_from_live_fields():
    from types import SimpleNamespace

    from app.features.owner_portfolio.training_dna.dna import section_content

    dna = SimpleNamespace(
        product_description="Usable range under mixed driving.",
        company_description="",
        company_one_pager="",
        value_propositions=["Battery warranty"],
        icp_profile={"description": "First-time buyers", "buyer_role": "Household"},
        icp_description="",
        prospect_roles=[],
        objections_profile=[{"text": "The rate is too high", "ai_response": "Reframe to term."}],
        ai_generated_objections=[],
        competitors_profile=[
            {"name": "Volume Dealer", "positioning": "Price", "our_differentiator": "CSI"}
        ],
    )
    assert "Usable range" in section_content(dna, "product")
    assert "Battery warranty" in section_content(dna, "product")
    assert "First-time buyers" in section_content(dna, "persona")
    assert "rate is too high" in section_content(dna, "objection")
    assert "Volume Dealer" in section_content(dna, "competitive")
