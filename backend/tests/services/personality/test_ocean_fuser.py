from app.models.emotion_profile_types import EmotionProfile
from app.models.social_profile import (
    FacebookData,
    InstagramData,
    LinkedInData,
    SocialProfile,
    TwitterData,
    WebData,
)
from app.services.personality.ocean_fuser import OCEANFuser


def _ep():
    return EmotionProfile(
        lead_id="l",
        valence=0.7,
        arousal=0.5,
        dominance=0.6,
        joy=0.2,
        sadness=0.1,
        anger=0.05,
        fear=0.05,
        surprise=0.05,
        disgust=0.05,
        neutral=0.5,
        sentiment_positive=0.5,
        sentiment_negative=0.2,
        sentiment_neutral=0.3,
        dominant_emotion="neutral",
        emotion_trajectory=[],
    )


def _sp():
    return SocialProfile(
        lead_id="l",
        name="n",
        location=None,
        age=None,
        linkedin=LinkedInData(),
        facebook=FacebookData(),
        twitter=TwitterData(available=True, tweets=["x"], retweet_ratio=0.8),
        instagram=InstagramData(),
        web=WebData(),
        scraped_at=__import__("datetime").datetime.utcnow(),
        gender_signals=[],
    )


def test_ocean_fuser_keys_and_clamp():
    f = OCEANFuser().fuse(
        analyzer_big5={
            k: 50.0
            for k in [
                "openness",
                "conscientiousness",
                "extraversion",
                "agreeableness",
                "neuroticism",
            ]
        },
        engine_big5=None,
        emotion=_ep(),
        social=_sp(),
    )
    for k in ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]:
        assert k in f
        assert 0 <= f[k] <= 100
