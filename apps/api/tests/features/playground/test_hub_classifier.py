"""Hub classifier + DNA/profile hub resolution for Training Hub verticals."""

from app.features.playground.hub_classifier import scenario_belongs_hub
from app.features.user.industry_resolution import resolve_industry_to_context


def test_automobile_tags_not_classified_as_real_estate():
    auto_tags = ["automobile", "walk-in", "first-time", "buyer"]
    assert scenario_belongs_hub(auto_tags, "automobile") is True
    assert scenario_belongs_hub(auto_tags, "real-estate") is False


def test_real_estate_requires_specific_tags():
    weak = ["buyer", "first-time", "lead"]
    assert scenario_belongs_hub(weak, "real-estate") is False
    strong = ["real-estate", "listing"]
    assert scenario_belongs_hub(strong, "real-estate") is True


def test_unknown_hub_defaults_to_automobile_classifier():
    assert scenario_belongs_hub(["automobile", "fleet"], "unknown-vertical") is True
    assert scenario_belongs_hub(["real-estate", "listing"], "unknown-vertical") is False


def test_car_dealership_resolves_to_automobile():
    iid, _ = resolve_industry_to_context("Car dealership")
    assert iid == "automobile"
    iid2, _ = resolve_industry_to_context("Kia retail dealership")
    assert iid2 == "automobile"
