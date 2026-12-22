"""Training calls draw from the LiveKit voice catalog instead of a few OpenAI voices."""

import importlib.util
import sys
from pathlib import Path

_PATH = Path(__file__).resolve().parents[3] / "voice-agent" / "salesnest_agent" / "voice_pool.py"
_spec = importlib.util.spec_from_file_location("salesnest_voice_pool", _PATH)
assert _spec and _spec.loader
pool = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = pool
_spec.loader.exec_module(pool)


def test_catalog_is_large_and_skips_monotone_voices():
    # Curated realistic Cartesia Sonic + Inworld pool (50+ verified voices, zero robotic Aura-2 or theatrical rejects).
    assert len(pool.VOICES) >= 50
    assert all("aura-2" not in item.model.lower() for item in pool.VOICES)
    labels = {item.voice.lower() for item in pool.VOICES}
    assert "dominus" not in labels
    assert "pixie" not in labels
    assert "nova" not in labels
    assert "echo" not in labels
    assert "hades" not in labels
    assert "mortimer" not in labels


def test_gender_is_respected_and_a_session_keeps_its_voice():
    pool.reset_recent_voices()
    first = pool.assign_voice("session-a", "male")
    again = pool.assign_voice("session-a", "male")
    assert first.gender == "male"
    assert again.key == first.key
    female = pool.assign_voice("session-b", "female")
    assert female.gender == "female"
    assert female.key != first.key


def test_nearby_sessions_do_not_reuse_the_same_voice():
    pool.reset_recent_voices()
    chosen = [pool.assign_voice(f"call-{index}", "female").key for index in range(12)]
    assert len(set(chosen)) == len(chosen)
