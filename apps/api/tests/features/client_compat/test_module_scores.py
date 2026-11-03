from app.features.client_compat.routes import (
    _collect_module_voice_scores,
    _merge_session_voice,
    _module_id_key,
)


def test_collect_voice_uses_report_card_when_session_score_missing():
    mid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
    rows = [
        (
            {"mode": "hatch_module_assessment", "module_id": mid},
            None,
            64,
        )
    ]
    scores = _collect_module_voice_scores(rows)
    assert scores[_module_id_key(mid)] == 64


def test_merge_session_voice_fills_catalog_row_and_beats_zero():
    mid = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
    modules = [
        {
            "id": mid,
            "label": "Your Role and Impact",
            "score": None,
            "breakdown": {"quiz_score": None, "activity_score": None, "voice_score": 0},
            "status": "in_progress",
        }
    ]
    _merge_session_voice(modules, {_module_id_key(mid): 64})
    assert modules[0]["breakdown"]["voice_score"] == 64
    assert modules[0]["score"] == 64
