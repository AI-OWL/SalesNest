"""Tests for read-payload caption sanitization."""

from app.features.hatch_courses.tutor_enrichments.short_reads import (
    is_meta_caption,
    sanitize_moment_caption,
    shorten_read_payload,
)


def test_is_meta_caption_focus_on():
    assert is_meta_caption("Focus on how we transform training into practice.")
    assert is_meta_caption("Remember to keep it conversational.")
    assert not is_meta_caption("Because jargon hides the customer outcome.")


def test_sanitize_drops_point_captions():
    assert sanitize_moment_caption("point", "Focus on clarity.") is None
    assert sanitize_moment_caption("point", "Because clarity builds trust.") is None


def test_sanitize_keeps_real_why_on_avoid():
    why = "Sounds corporate and hides the customer outcome."
    assert sanitize_moment_caption("avoid", why) == why


def test_shorten_read_payload_strips_point_and_meta_captions():
    payload = {
        "title": "Who we are",
        "moments": [
            {
                "kind": "point",
                "label": "What is SalesNest?",
                "text": "SalesNest is a B2B SaaS platform.",
                "caption": "Focus on how we transform training into practice.",
            },
            {
                "kind": "avoid",
                "text": "We leverage enablement infrastructures.",
                "caption": "Focus on not sounding corporate.",
            },
            {
                "kind": "quote",
                "text": "We help reps practice before live calls.",
                "caption": "Clear and customer-focused.",
            },
        ],
        "sections": [
            {
                "heading": "Offer",
                "body": "We train reps with AI practice.",
                "caption": "Focus on outcomes.",
                "moments": [
                    {
                        "kind": "point",
                        "text": "Nested teaching.",
                        "caption": "Make sure this lands.",
                    }
                ],
            }
        ],
    }
    out = shorten_read_payload(payload)
    assert "caption" not in out["moments"][0]
    assert "caption" not in out["moments"][1]  # meta Focus on…
    # humanize_display_text strips joining hyphens for learner-facing copy
    assert out["moments"][2]["caption"] == "Clear and customer focused."
    assert "caption" not in out["sections"][0]
    assert "caption" not in out["sections"][0]["moments"][0]
