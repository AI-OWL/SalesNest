"""Pitch module detection."""

from app.features.company_dna.pitch_module import is_pitch_module


def test_is_pitch_module():
    assert is_pitch_module("Your Pitch")
    assert not is_pitch_module("Discovery")
