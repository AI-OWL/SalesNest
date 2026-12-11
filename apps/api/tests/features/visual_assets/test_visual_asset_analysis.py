"""Pure helpers for visual assets: coverage gaps, file checks, grounding, lesson attachment."""

from __future__ import annotations

from app.features.hatch_courses.lesson_sequence import validate_lesson_sequence_payload
from app.features.visual_assets import analysis as va
from app.features.visual_assets.media import classify_upload, validate_bytes

DOC = (
    "The Aurora X5 has a panoramic glass roof that blocks ninety nine percent of UV light. "
    "Its rear liftgate opens hands-free when you wave a foot under the bumper sensor. "
    "The front grille hides an adaptive radar used for lane centering on highways."
)


def _views(angles, quality=0.8, **extra):
    return va.normalize_views(
        [
            {"index": i, "angle": a, "quality": quality, "subject_visible": True, **extra}
            for i, a in enumerate(angles)
        ]
    )


# -- coverage ----------------------------------------------------------------


def test_eight_good_views_around_object_is_mesh_viable():
    views = _views(
        ["front", "front_left", "left", "rear_left", "rear", "rear_right", "right", "front_right"]
    )
    r = va.coverage_report(views, image_count=8)
    assert r["viability"] == "multi_view_mesh"
    assert r["recommended_pipeline"] == "trellis2"
    assert r["use_3d"] is True
    assert r["missing_angles"] == []
    assert "top" in r["optional_angles"]


def test_few_photos_recommend_more_angles_and_are_not_3d():
    r = va.coverage_report(_views(["front", "left"]), image_count=2)
    assert r["viability"] == "single_image_preview"
    assert r["use_3d"] is False
    assert "rear" in r["missing_angles"]
    assert r["recommendation"].startswith("Add 6–10 more photos")


def test_blurry_photos_do_not_count():
    views = _views(["front"] * 10, blurry=True)
    r = va.coverage_report(views, image_count=10)
    assert r["usable_count"] == 0
    assert r["viability"] == "insufficient"


def test_ten_front_shots_are_not_enough_coverage():
    r = va.coverage_report(_views(["front"] * 10), image_count=10)
    assert r["viability"] == "single_image_preview"


def test_walkaround_video_enables_splat():
    r = va.coverage_report([], image_count=0, video_count=1)
    assert r["viability"] == "splat"
    assert r["recommended_pipeline"] == "splatfacto"


def test_policy_material_skips_3d():
    r = va.coverage_report(_views(["front"] * 9), image_count=9, is_product_related=False)
    assert r["viability"] == "not_applicable"
    assert r["use_3d"] is False


def test_uploaded_model_wins():
    r = va.coverage_report([], image_count=0, has_uploaded_model=True)
    assert r["viability"] == "uploaded_model"
    assert r["use_3d"] is True


def test_angle_aliases_and_unknowns():
    assert va.normalize_angle("Back Left") == "rear_left"
    assert va.normalize_angle("close-up") == "detail"
    assert va.normalize_angle("diagonal-ish") == "unknown"


def test_pick_views_prefers_angle_diversity():
    views = _views(["front", "front", "rear", "left"])
    views[1]["quality"] = 0.95
    picked = va.pick_views(views, 3)
    assert picked[0] == 1  # best front
    assert set(picked) == {1, 2, 3}


# -- files -------------------------------------------------------------------


def test_classify_upload_trusts_model_extension():
    assert classify_upload("car.glb", "application/octet-stream")[:2] == ("model", "glb")
    assert classify_upload("IMG_1.JPEG", "")[:2] == ("image", "jpg")


def test_validate_bytes_rejects_fake_glb():
    try:
        validate_bytes("model", "glb", b"x" * 100, "fake.glb")
    except ValueError as e:
        assert "GLB" in str(e)
    else:
        raise AssertionError("expected ValueError")


# -- hotspots / grounding ------------------------------------------------------


def test_hotspots_grounded_only_with_verbatim_source():
    hs = va.normalize_hotspots(
        [
            {
                "label": "Glass roof",
                "body": "Point up.",
                "source": "panoramic glass roof that blocks ninety nine percent of UV light",
            },
            {
                "label": "Turbo",
                "body": "Very fast.",
                "source": "it has a twin turbo v8 with 600 horsepower output",
            },
            {"label": "glass roof", "body": "dup", "source": ""},
        ],
        context=DOC,
    )
    assert [h["label"] for h in hs] == ["Glass roof", "Turbo"]
    assert hs[0]["grounded"] is True
    assert hs[1]["grounded"] is False
    assert [h["label"] for h in va.publishable_hotspots(hs)] == ["Glass roof"]


def test_admin_approved_hotspot_is_publishable_and_survives_reanalysis():
    existing = va.normalize_hotspots(
        [{"label": "Cup holders", "body": "Six of them.", "approved": True, "position": [0, 1, 2]}],
        context=DOC,
    )
    merged = va.merge_hotspots(
        existing,
        va.normalize_hotspots(
            [
                {
                    "label": "Liftgate",
                    "body": "Wave a foot.",
                    "source": "rear liftgate opens hands-free when you wave a foot",
                }
            ],
            context=DOC,
        ),
    )
    assert [h["label"] for h in merged] == ["Cup holders", "Liftgate"]
    assert merged[0]["position"] == [0.0, 1.0, 2.0]
    assert len(va.publishable_hotspots(merged)) == 2


def test_relevant_excerpt_keeps_matching_paragraphs():
    text = "\n\n".join(["Pricing policy " * 50, DOC, "Holiday schedule " * 50])
    out = va.relevant_excerpt(text, "Aurora X5 roof liftgate", max_chars=len(DOC) + 10)
    assert out == DOC


# -- lesson attachment -----------------------------------------------------------


def _lesson(title: str, core: str) -> dict:
    steps = [
        {"id": "c", "type": "context", "scenario": "x"},
        {"id": "k", "type": "core_knowledge", "summary": core, "sections": [], "keyFacts": []},
        {"id": "w", "type": "why_it_matters", "body": "x"},
        {
            "id": "g",
            "type": "guided_practice",
            "prompt": "p",
            "hint": "h",
            "explanation": "e",
            "choices": [
                {"id": "1", "text": "a", "correct": True, "feedback": "f"},
                {"id": "2", "text": "b", "feedback": "f"},
                {"id": "3", "text": "c", "feedback": "f"},
            ],
        },
        {
            "id": "o",
            "type": "open_practice",
            "prompt": "p",
            "criteria": ["a", "b"],
            "exemplar": "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen",
        },
        {
            "id": "q",
            "type": "check",
            "questions": [
                {
                    "id": "q1",
                    "kind": "true_false",
                    "prompt": "p",
                    "explanation": "e",
                    "correct": True,
                },
                {
                    "id": "q2",
                    "kind": "true_false",
                    "prompt": "p",
                    "explanation": "e",
                    "correct": False,
                },
            ],
        },
    ]
    return {"version": 1, "title": title, "keyPoints": [], "steps": steps}


HOTSPOTS = va.normalize_hotspots(
    [
        {
            "label": "Glass roof",
            "body": "Blocks UV for passengers.",
            "source": "panoramic glass roof that blocks ninety nine percent of UV light",
        },
        {
            "label": "Liftgate",
            "body": "Hands-free liftgate.",
            "source": "rear liftgate opens hands-free when you wave a foot",
        },
    ],
    context=DOC,
)


def test_product_lesson_gets_visual_and_stays_valid():
    lesson = _lesson(
        "Walking a buyer around the Aurora", "Show the liftgate first, then the cabin."
    )
    chosen = va.select_hotspots_for_lesson(
        HOTSPOTS, va.lesson_text(lesson), subject_terms=va.asset_terms("Aurora X5", {})
    )
    assert chosen and chosen[0]["label"] == "Liftgate"
    visual = va.build_visual(
        asset_id="a1",
        title="Aurora X5",
        model_format="glb",
        hotspots=chosen,
        image_names=[],
        model_name="abc.glb",
    )
    assert visual["model"] == "abc.glb"
    updated = va.with_core_visual(lesson, visual)
    assert va.core_visual_asset_id(updated) == "a1"
    assert validate_lesson_sequence_payload(updated) == (True, "")
    assert "visual" not in lesson["steps"][1]  # original untouched


def test_abstract_lesson_skips_visual():
    lesson = _lesson("Discount approval policy", "Managers approve discounts above five percent.")
    assert (
        va.select_hotspots_for_lesson(
            HOTSPOTS, va.lesson_text(lesson), subject_terms=va.asset_terms("Aurora X5", {})
        )
        is None
    )


def test_labeled_images_visual_has_no_model():
    visual = va.build_visual(
        asset_id="a1",
        title="Aurora X5",
        model_format="images",
        hotspots=[],
        image_names=["p.jpg"],
        model_name="stale.glb",
    )
    assert visual["model"] is None and visual["images"] == ["p.jpg"]


def test_with_core_visual_none_removes():
    lesson = va.with_core_visual(
        _lesson("Aurora", "x"), {"type": "interactive_3d", "assetId": "a1"}
    )
    assert va.core_visual_asset_id(va.with_core_visual(lesson, None)) == ""
