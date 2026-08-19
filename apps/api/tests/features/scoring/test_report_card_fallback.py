"""Report-card fallback so results can render before session_scores lands."""

from types import SimpleNamespace

from app.features.scoring.data import session_score_from_report_card_row


def test_report_card_maps_overall_and_dimensions():
    card = SimpleNamespace(
        overall_score=82,
        headline="Got a verbal commit to come inside",
        metrics_json={
            "tonality": 80,
            "pacing": {"score": 70},
            "objection_handling": "88",
        },
        highlights_json=[
            {"type": "win", "label": "Asked who she was here to see"},
            {"type": "miss", "coaching_note": "Quoted price on the phone"},
            {"type": "tip", "label": "Meet them at the door"},
        ],
    )
    out = session_score_from_report_card_row("11111111-1111-1111-1111-111111111111", card)
    assert out is not None
    assert out.scores.overall == 82
    assert out.scores.tonality == 80
    assert out.scores.pacing == 70
    assert out.scores.objection_handling == 88
    assert out.scores.talk_listen_ratio == 82
    assert "Asked who she was here to see" in out.strengths
    assert "Quoted price on the phone" in out.improvements
    assert out.metrics["source"] == "report_card"


def test_report_card_missing_overall_returns_none():
    card = SimpleNamespace(overall_score=None, headline=None, metrics_json={}, highlights_json=[])
    assert session_score_from_report_card_row("sid", card) is None
    assert session_score_from_report_card_row("sid", None) is None
