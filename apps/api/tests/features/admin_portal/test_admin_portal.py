from datetime import datetime, timezone
from uuid import uuid4

import pytest

from app.features.admin_portal import kota, scheduler
from app.features.admin_portal import schemas as s
from app.features.admin_portal import service as svc

NOW = datetime(2026, 12, 1, tzinfo=timezone.utc)


def act(rep, score, real=False, **kw):
    return svc.Act(uuid4(), real, rep, NOW, overall=score, **kw)


def test_visibility_scopes():
    me, peer, team = uuid4(), uuid4(), uuid4()
    peers = {team: {me, peer}}
    assert svc.resolve_visibility(me, "admin", [], peers) == ("all_data", None)
    assert svc.resolve_visibility(me, "owner", [(team, "personal_only")], peers)[1] is None
    assert svc.resolve_visibility(me, "admin", [(team, "team_only")], peers)[1] == {me, peer}
    assert svc.resolve_visibility(me, "admin", [(team, "personal_only")], peers)[1] == {me}


def test_empty_data_stays_empty():
    assert svc.pass_rate([], 70) is None
    assert svc.weakest([]) is None
    assert svc.moments([], {}, s.Defaults()) == []
    assert kota.answer({}, [], "How is my team?", "ask") == (kota.NO_DATA, [], None, None)


def test_moments_and_triggers():
    rep = uuid4()
    call = act(rep, 40, True, title="Jordan Lee", skills={"closing": 30, "discovery": 70})
    (m,) = svc.moments([call], {rep: "Ben"}, s.Defaults())
    assert (m.kind, m.skill_id, m.rep_name) == ("intervene", "closing", "Ben")
    assert svc.weakest([call]) == "closing"
    assert kota.related_calls({"title": "Demo with Jordan Lee"}, [call]) == [call]
    trig = [s.DrillTrigger(skill_id="closing", below=50)]
    assert scheduler.triggered_skill(call.skills, trig) == "closing"
    assert scheduler.triggered_skill({}, trig) is None


def test_kota_rejects_invented_figures(monkeypatch):
    monkeypatch.setattr(
        kota, "ask_ai", lambda *a: s.KotaAnswer(answer="Team scored 87.", sources=["summary"])
    )
    assert "87" not in kota.answer({"summary": {"avg_score": 64}}, [], "Score?", "ask")[0]
    assert kota.answer({"summary": {"avg_score": 87}}, [], "Score?", "ask")[1] == ["summary"]


def test_weighted_score_skips_ungraded():
    def r(w, v):
        return s.CriterionResultOut(criterion_id=uuid4(), name="c", weight=w, score=v)

    assert svc.weighted_score([r(3, 80), r(1, 40), r(5, None)]) == 70


def test_bot_prompt_honors_workspace_switches():
    bot = {
        "difficulty": "hard",
        "language": "es",
        "persona_config": {"situation": "Renewal call soon", "stakeholders": ["CFO"]},
    }
    assert "Spanish" in svc.bot_prompt(bot, s.RoleplaySettings())
    assert "CFO" not in svc.bot_prompt(bot, s.RoleplaySettings(multi_party_enabled=False))


def test_assignment_needs_one_target():
    with pytest.raises(ValueError):
        s.AssignmentCreate(rep_ids=[uuid4()])


def test_calendar_falls_back_to_synced_meetings(monkeypatch):
    import asyncio

    from app.call_capture.calendar import upcoming_events as cal

    for name in ("call_capture_google_meet", "workspace_google_calendar"):
        monkeypatch.setattr(cal, f"_load_{name}", lambda *a: None)
    monkeypatch.setattr(cal, "_load_org_workspace_google_calendar", lambda *a: None)
    monkeypatch.setattr(cal, "_synced_meetings", lambda *a: {"connected": True})
    got = asyncio.run(cal.list_upcoming_meetings(organization_id=uuid4(), profile_id=uuid4()))
    assert got == {"connected": True}
    monkeypatch.setattr(cal, "_synced_meetings", lambda *a: None)
    got = asyncio.run(cal.list_upcoming_meetings(organization_id=uuid4(), profile_id=uuid4()))
    assert got["connected"] is False


def test_kota_deals_respect_visibility_and_privacy(monkeypatch):
    from app.features.analytics_hub.data import Member
    from app.features.analytics_v2.overview_kpis import Call

    org, rep, other = uuid4(), uuid4(), uuid4()
    c = svc.Ctx(
        None,
        org,
        uuid4(),
        "admin",
        "Acme",
        timezone.utc,
        "team_only",
        frozenset({rep}),
        s.SettingsOut(),
        {rep: Member(rep, org, "Ben", "", NOW)},
        {},
        {},
    )
    c.prefs.privacy_rules.hide_client_names = True
    now = svc.now_utc()
    calls = [Call(uuid4(), "Ben", "Jordan Lee", now, {}, True, u) for u in (rep, other)]
    monkeypatch.setattr(kota.hub, "load_activity", lambda *a: [])
    monkeypatch.setattr(kota.hub, "load_courses", lambda *a: ({}, {}))
    monkeypatch.setattr(kota.review, "_reps", lambda *a: {})
    monkeypatch.setattr(kota.review, "_load", lambda *a: (calls, {}))
    facts = kota._shared_facts(c, [], svc.period_for(c))
    (deal,) = facts["deals"]
    assert deal["client"] is None and deal["status"] == "at_risk"
    assert facts["reps"][0]["full_name"] == "Ben"


def test_call_types_shape_the_prompt():
    from app.voice.training_call_type import call_type_prompt_block

    assert "Cold call" in call_type_prompt_block(
        {"call_type": "cold_call", "call_type_framed": True}
    )
    assert call_type_prompt_block({"call_type": "cold_call"}) == ""
    assert call_type_prompt_block({"call_type": "outbound", "call_type_framed": True}) == ""
    bot = {
        "difficulty": "easy",
        "language": "en",
        "call_type": "renewal",
        "persona_config": {"situation": "Contract ends next month"},
    }
    assert "Renewal call" in svc.bot_prompt(bot, s.RoleplaySettings())
    # A bot written as the gatekeeper must not be told to play someone else.
    gate = svc.bot_prompt({**bot, "call_type": "gatekeeper"}, s.RoleplaySettings())
    assert "screen calls" in gate and "described above" not in gate


def test_playlists_hide_calls_outside_scope():
    from types import SimpleNamespace

    me = uuid4()
    c = SimpleNamespace(sees_all=False, user_id=me)
    call = svc.activity_out(act(uuid4(), 80, real=True, extra={"source": "captured"}), {}, 70)
    assert call.captured
    row = {"name": "Best", "updated_at": NOW.isoformat(), "created_by": str(uuid4())}
    lists = [
        {**row, "id": str(uuid4()), "call_ids": [str(call.id), str(uuid4())]},
        {**row, "id": str(uuid4()), "call_ids": [str(uuid4())]},
        {**row, "id": str(uuid4()), "call_ids": [], "created_by": str(me)},
    ]
    out = svc.playlists_out(c, lists, {str(call.id): call})
    assert [(len(p.calls), p.editable) for p in out] == [(1, False), (0, True)]
    with pytest.raises(PermissionError):
        svc._playlist(c, lists, out[0].id)


def test_knowledge_reading_and_ranking():
    import io

    from docx import Document

    from app.features.admin_portal import knowledge as kb

    for name in ("run.exe", "broken.pdf", "broken.docx"):
        with pytest.raises(ValueError):
            kb.read_file(name, b"nope")
    d = Document()
    d.add_heading("Pricing", 1)
    t = d.add_table(rows=1, cols=2)
    t.rows[0].cells[0].text, t.rows[0].cells[1].text = "Gold", "$99 per seat"
    d.add_paragraph("Billed yearly.")
    buf = io.BytesIO()
    d.save(buf)
    assert (
        kb.read_file("a.docx", buf.getvalue()).full_text
        == "## Pricing\n\nGold | $99 per seat\n\nBilled yearly."
    )

    body = " ".join(f"word{i}" for i in range(600))
    assert kb.rejoin([body[:1200], body[1050:2250], body[2100:]]) == body
    texts = ["our warranty lasts five years", "discounts need approval", "our team is remote"]
    assert kb.rank("What discount is allowed?", texts)[0][1] == 1
    assert kb.rank("unrelated zebra", texts) == []


def test_knowledge_extraction_keeps_grounded_facts(monkeypatch):
    import asyncio

    from app.features.admin_portal import knowledge as kb
    from app.features.onboarding_rag.chunking import chunk_document
    from app.features.onboarding_rag.extraction import text_to_document
    from app.features.onboarding_rag.extractor_llm import ExtractedField

    body = "# Pricing\nThe Gold plan costs $99 per seat monthly.\n\n# Competitors\nAcme Corp and Globex"
    chunks = chunk_document(text_to_document("p.md", body, "document"))

    async def fake(name, specs, ctx):
        return (
            {
                "products.pricing_model": ExtractedField(
                    "Gold plan costs $99 per seat monthly", 0.9, [1]
                ),
                "products.one_line_pitch": ExtractedField("Quantum blockchain rockets", 0.9, [1]),
            }
            if name == "products"
            else {}
        )

    monkeypatch.setattr(kb.settings, "OPENAI_API_KEY", "x")
    monkeypatch.setattr(kb, "extract_group", fake)
    facts, ok = asyncio.run(kb.extract_facts("s", None, chunks, False, body, lambda f: None))
    keys = [f["key"] for f in facts]
    assert ok and "products.pricing_model" in keys and "products.top_competitors" in keys
    assert "products.one_line_pitch" not in keys
