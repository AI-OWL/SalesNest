"""
Tests for UtteranceClassifier.
"""

import pytest
from unittest.mock import MagicMock

from voice.intelligence.utterance_classifier import (
    ClassificationType,
    UtteranceClassifier,
)


def _session(session_id="test-001"):
    s = MagicMock()
    s.session_id = session_id
    return s


@pytest.fixture
def clf():
    return UtteranceClassifier()


@pytest.fixture
def session():
    return _session()


# ── Backchannel tests ─────────────────────────────────────────────────────────

class TestBackchannel:
    backchannel_inputs = [
        "mm", "mmm", "hmm", "mhm", "mm-hmm", "uh-huh", "yeah", "yep", "yup",
        "ok", "okay", "right", "sure", "got it", "i see", "go on", "go ahead",
        "yes", "oh", "ah", "aha", "really", "alright",
        "true", "exactly", "absolutely", "totally", "definitely", "for sure",
        "interesting", "makes sense", "fair enough", "fair point",
        "understood", "gotcha", "copy that",
    ]

    @pytest.mark.parametrize("text", backchannel_inputs)
    def test_backchannel_detection(self, clf, session, text):
        result = clf.classify(text, 0.9, session)
        assert result.type == ClassificationType.BACKCHANNEL, (
            f"Expected BACKCHANNEL for '{text}', got {result.type}"
        )


# ── Farewell tests ────────────────────────────────────────────────────────────

class TestFarewell:
    farewell_inputs = [
        "bye", "goodbye", "good bye", "see you", "see ya", "see you later",
        "talk later", "ciao", "cya",
        "that's all", "that's it", "i'm done", "i'm all set",
        "thanks bye", "okay bye", "alright bye",
        "gotta go", "have to go", "need to run",
        "take care", "have a good one", "have a great day",
    ]

    @pytest.mark.parametrize("text", farewell_inputs)
    def test_farewell_detection(self, clf, session, text):
        result = clf.classify(text, 0.9, session)
        assert result.type == ClassificationType.FAREWELL, (
            f"Expected FAREWELL for '{text}', got {result.type}"
        )


# ── Noise tests ───────────────────────────────────────────────────────────────

class TestNoise:
    noise_inputs = [
        ("ugh", 0.9),
        ("argh", 0.9),
        ("...", 0.3),
        ("!!", 0.3),
        ("pfft", 0.9),
    ]

    @pytest.mark.parametrize("text,conf", noise_inputs)
    def test_noise_classification(self, clf, session, text, conf):
        result = clf.classify(text, conf, session)
        assert result.type in (ClassificationType.NOISE_ONLY, ClassificationType.LOW_CONFIDENCE), (
            f"Expected NOISE_ONLY or LOW_CONFIDENCE for '{text}', got {result.type}"
        )


# ── Low confidence tests ──────────────────────────────────────────────────────

class TestLowConfidence:
    def test_low_confidence_routing(self, clf, session):
        result = clf.classify("hello there", 0.3, session)
        assert result.type == ClassificationType.LOW_CONFIDENCE

    def test_medium_confidence_passes(self, clf, session):
        result = clf.classify("I need help with my account please", 0.8, session)
        assert result.type == ClassificationType.FULL_UTTERANCE


# ── Topic change tests ────────────────────────────────────────────────────────

class TestTopicChange:
    topic_change_inputs = [
        "actually, forget that",
        "actually forget it",
        "on a different topic",
        "changing the subject",
        "wait, actually",
    ]

    @pytest.mark.parametrize("text", topic_change_inputs)
    def test_topic_change_detection(self, clf, session, text):
        result = clf.classify(text, 0.9, session)
        assert result.type == ClassificationType.TOPIC_CHANGE, (
            f"Expected TOPIC_CHANGE for '{text}', got {result.type}"
        )


# ── Full utterance ────────────────────────────────────────────────────────────

class TestFullUtterance:
    def test_real_question(self, clf, session):
        result = clf.classify("What is the price of the premium plan?", 0.9, session)
        assert result.type == ClassificationType.FULL_UTTERANCE

    def test_complaint(self, clf, session):
        result = clf.classify("I've been waiting for three days and nobody has responded.", 0.9, session)
        assert result.type == ClassificationType.FULL_UTTERANCE
