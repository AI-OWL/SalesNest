"""Admin lesson drafts stay on written, uploaded, or grounded source text."""

from app.features.course_engine.structure import draft_lesson_content, empty_lesson


def test_write_and_upload_keep_admin_text():
    written = draft_lesson_content(
        blueprint={"vehicleQuery": "2026 Honda Accord", "modules": []},
        mode="write",
        title="Walkaround",
        prompt="",
        source_text="Confirm color and wheels on this VIN before the walkaround.",
    )
    assert "VIN" in written["learn"]["body"]

    uploaded = draft_lesson_content(
        blueprint={"vehicleQuery": "2026 Honda Accord", "modules": []},
        mode="upload",
        title="Pricing",
        prompt="",
        source_text="Starting MSRP is confirmed on the sticker. Destination stays extra.",
    )
    assert "sticker" in uploaded["learn"]["body"]


def test_generate_falls_back_without_inventing_when_model_is_off(monkeypatch):
    monkeypatch.setattr("app.features.course_engine.structure.settings.OPENAI_API_KEY", "")
    lesson = draft_lesson_content(
        blueprint={
            "vehicleQuery": "2026 Honda Accord",
            "disclosure": "Confirm VIN and window sticker.",
            "modules": [],
            "groundingSources": [{"title": "MSRP", "excerpt": "LX MSRP is 28395."}],
        },
        mode="generate",
        title="Pricing",
        prompt="Teach starting price",
        source_text="",
    )
    assert "VIN" in lesson["learn"]["body"]
    assert "0%" not in lesson["learn"]["body"]


def test_generate_rejects_invented_model_numbers(monkeypatch):
    monkeypatch.setattr("app.features.course_engine.structure.settings.OPENAI_API_KEY", "test-key")

    def fake_chat(**_kwargs):
        return {"headline": "Deal", "body": "Quote 0% APR and 99 MPG.", "keyPoints": ["99 MPG"]}

    monkeypatch.setattr("app.features.course_engine.structure.openai_chat_json_sync", fake_chat)
    lesson = draft_lesson_content(
        blueprint={
            "vehicleQuery": "2026 Honda Accord",
            "modules": [],
            "groundingSources": [{"title": "EPA", "excerpt": "LX EPA is 29/37/32."}],
        },
        mode="generate",
        title="MPG",
        prompt="Teach EPA",
        source_text="",
    )
    assert "99" not in lesson["learn"]["body"]
    assert "0%" not in lesson["learn"]["body"]


def test_empty_lesson_has_required_shape():
    lesson = empty_lesson("Title", "Body text for the lesson.")
    assert lesson["learn"]["headline"]
    assert lesson["practice"]["rubricWeights"]["factAccuracy"] == 30


def test_rewrite_keeps_admin_text():
    rewritten = draft_lesson_content(
        blueprint={"vehicleQuery": "2026 Honda Accord", "modules": []},
        mode="write",
        title="Updated walkaround",
        prompt="",
        source_text="Quote only the colors listed on this VIN window sticker.",
    )
    assert rewritten["title"] == "Updated walkaround"
    assert "window sticker" in rewritten["learn"]["body"]
