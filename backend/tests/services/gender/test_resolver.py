import sys
import types

from app.models.social_profile import (
    FacebookData,
    InstagramData,
    LinkedInData,
    SocialProfile,
    TwitterData,
    WebData,
)
from app.services.gender.resolver import GenderResolver


class _Lead:
    first_name = "James"
    full_name = "James Smith"


def _base_sp(**kwargs):
    return SocialProfile(
        lead_id="l",
        name="n",
        location=None,
        age=None,
        linkedin=LinkedInData(about=kwargs.get("about", "")),
        facebook=FacebookData(bio=kwargs.get("bio", "")),
        twitter=TwitterData(),
        instagram=InstagramData(),
        web=WebData(),
        scraped_at=__import__("datetime").datetime.utcnow(),
        gender_signals=[],
    )


def test_pronoun_female():
    sp = _base_sp(about="Writer she/her")
    r = GenderResolver().resolve(sp, _Lead())
    assert r.gender == "female"


def test_name_james_male():
    gd = types.ModuleType("gender_guesser.detector")

    class _Det:
        def get_gender(self, name):
            return "male" if (name or "").lower() == "james" else "unknown"

    gd.Detector = lambda case_sensitive=False: _Det()
    sys.modules["gender_guesser"] = types.ModuleType("gender_guesser")
    sys.modules["gender_guesser.detector"] = gd
    try:
        sp = _base_sp()
        r = GenderResolver().resolve(sp, _Lead())
        assert r.gender == "male"
    finally:
        sys.modules.pop("gender_guesser.detector", None)
        sys.modules.pop("gender_guesser", None)


def test_unknown():
    sp = _base_sp()
    r = GenderResolver().resolve(
        sp, type("L", (), {"first_name": "Xyzabc", "full_name": "Xyzabc"})()
    )
    assert r.gender == "unknown"
