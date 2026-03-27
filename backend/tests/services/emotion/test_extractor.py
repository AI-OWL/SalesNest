import sys
import types

import pytest

from app.models.emotion_profile_types import EmotionProfile
from app.models.social_profile import (
    FacebookData,
    InstagramData,
    LinkedInData,
    SocialProfile,
    TwitterData,
    WebData,
)
from app.services.emotion.extractor import SocialEmotionExtractor


@pytest.mark.asyncio
async def test_extractor_dominant_emotion_and_vad_range(monkeypatch):
    async def fake_vad(text, **kw):
        return 0.72, 0.61, 0.55, "ok"

    monkeypatch.setattr(
        "app.services.emotion.extractor.extract_vad_via_gemini",
        fake_vad,
    )

    def fake_pipeline(*args, **kwargs):
        model = kwargs.get("model") or (args[1] if len(args) > 1 else "")

        class P:
            def __call__(self, s, **kw):
                if "emotion" in str(model).lower():
                    return [{"label": "joy", "score": 0.9}]
                return [{"label": "POSITIVE", "score": 0.9}]

        return P()

    fake_tf = types.ModuleType("transformers")
    fake_tf.pipeline = fake_pipeline
    monkeypatch.setitem(sys.modules, "transformers", fake_tf)

    sp = SocialProfile(
        lead_id="x",
        name="n",
        location=None,
        age=None,
        linkedin=LinkedInData(available=True, about="Great day! I love this."),
        facebook=FacebookData(),
        twitter=TwitterData(),
        instagram=InstagramData(),
        web=WebData(),
        scraped_at=__import__("datetime").datetime.utcnow(),
        gender_signals=[],
    )
    ext = SocialEmotionExtractor()
    ep = await ext.extract(sp)
    assert isinstance(ep, EmotionProfile)
    assert 0 <= ep.valence <= 1
    assert ep.dominant_emotion
