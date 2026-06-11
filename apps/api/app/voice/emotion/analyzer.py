"""
Emotion Analyzer — heuristic-based emotion scoring without heavy ML dependencies.

For each audio chunk we extract:
  - RMS energy
  - Zero-crossing rate (ZCR) — proxy for stress/tension
  - Spectral centroid (via simple FFT) — proxy for pitch/energy brightness
  - Word-level hesitation detection from transcript fragments

Then we compute 5 emotional dimensions:
  confidence, hesitation, energy, warmth, stress

If numpy is unavailable (e.g. edge environments), all scores fall back to 0.5.
"""

from __future__ import annotations

import logging
import math
from typing import Optional, Tuple

logger = logging.getLogger(__name__)

try:
    import numpy as np

    _HAS_NUMPY = True
except ImportError:
    _HAS_NUMPY = False
    logger.warning("numpy not available — emotion analysis will use fallback values")

FILLER_WORDS = {"um", "uh", "like", "you know", "so", "right", "actually", "basically"}

# Exponential moving average state (per-session, keyed by session_id)
_ema_state: dict[str, dict[str, float]] = {}
EMA_ALPHA = 0.3


def _ema_smooth(session_id: str, raw: dict[str, float]) -> dict[str, float]:
    """Apply EMA smoothing per session to reduce jitter."""
    if session_id not in _ema_state:
        _ema_state[session_id] = dict(raw)
        return dict(raw)
    state = _ema_state[session_id]
    for k, v in raw.items():
        state[k] = EMA_ALPHA * v + (1 - EMA_ALPHA) * state.get(k, v)
    return dict(state)


def clear_session(session_id: str) -> None:
    _ema_state.pop(session_id, None)


def analyze_chunk(
    pcm_int16: Optional["np.ndarray"],
    session_id: str,
    ts_ms: int,
    transcript_fragment: str = "",
) -> dict:
    """
    Analyse a PCM audio chunk and return 5 emotion dimension scores.

    Args:
        pcm_int16: int16 numpy array at 16 kHz, or None if numpy unavailable
        session_id: Call/session UUID for EMA state tracking
        ts_ms: Milliseconds since call start
        transcript_fragment: Optional partial transcript for filler detection

    Returns dict with keys:
        confidence, hesitation, energy, warmth, stress, timestamp_ms
        All float 0-1.
    """
    if not _HAS_NUMPY or pcm_int16 is None or len(pcm_int16) == 0:
        return {
            "confidence": 0.5,
            "hesitation": 0.5,
            "energy": 0.5,
            "warmth": 0.5,
            "stress": 0.5,
            "timestamp_ms": ts_ms,
        }

    pcm = pcm_int16.astype(np.float32) / 32768.0  # normalise to [-1,1]
    n = len(pcm)

    # ── Feature extraction ────────────────────────────────────────────────────

    # 1. RMS energy
    rms = float(np.sqrt(np.mean(pcm**2)))
    energy_norm = min(1.0, rms * 8.0)

    # 2. Zero-crossing rate
    zcr = float(np.mean(np.abs(np.diff(np.sign(pcm)))) / 2)
    zcr_norm = min(1.0, zcr * 3.0)

    # 3. Spectral centroid as rough pitch proxy
    fft_mag = np.abs(np.fft.rfft(pcm))
    freqs = np.fft.rfftfreq(n, d=1.0 / 16000)
    total_mag = float(np.sum(fft_mag)) + 1e-9
    centroid = float(np.sum(freqs * fft_mag) / total_mag)
    centroid_norm = min(1.0, centroid / 4000.0)

    # 4. Pitch variance (std of detected spectral peaks)
    peak_idx = int(np.argmax(fft_mag[10 : n // 2])) + 10
    pitch_hz = freqs[peak_idx] if peak_idx < len(freqs) else 200.0
    # Variance approximated across 200-800 Hz band
    band_mask = (freqs >= 80) & (freqs <= 800)
    band_energy = fft_mag[band_mask]
    pitch_var = float(np.std(band_energy) / (np.mean(band_energy) + 1e-9))
    pitch_var_norm = min(1.0, pitch_var / 5.0)

    # 5. Filler word detection from transcript
    filler_detected = 0.0
    if transcript_fragment:
        words = set(transcript_fragment.lower().split())
        for fw in FILLER_WORDS:
            if fw in transcript_fragment.lower():
                filler_detected += 0.15
        filler_detected = min(0.6, filler_detected)

    # ── Dimension mapping ─────────────────────────────────────────────────────

    raw = {
        # Confidence: high energy + low ZCR + stable pitch
        "confidence": min(
            1.0, energy_norm * 0.4 + (1 - zcr_norm) * 0.3 + (1 - pitch_var_norm) * 0.3
        ),
        # Hesitation: low energy + high ZCR + filler words
        "hesitation": min(1.0, (1 - energy_norm) * 0.3 + zcr_norm * 0.4 + filler_detected * 0.3),
        # Energy: direct from RMS
        "energy": energy_norm,
        # Warmth: moderate energy + low stress + mid centroid
        "warmth": min(1.0, energy_norm * 0.5 + (1 - pitch_var_norm) * 0.3 + (1 - zcr_norm) * 0.2),
        # Stress: high ZCR + high pitch variance + high centroid
        "stress": min(1.0, zcr_norm * 0.4 + pitch_var_norm * 0.35 + centroid_norm * 0.25),
    }

    smoothed = _ema_smooth(session_id, raw)
    smoothed["timestamp_ms"] = ts_ms
    return smoothed


def _compute_emotion_alignment(
    persona_vad: Tuple[float, float, float],
    call_signals: dict[str, float],
) -> float:
    """
    Cosine similarity between persona VAD (0–1) and call-level [warmth, energy, 1-stress] normalized.
    Returns 0–100.
    """
    pv, pa, pd = persona_vad
    warmth = float(call_signals.get("warmth", 0.5))
    energy = float(call_signals.get("energy", 0.5))
    stress = float(call_signals.get("stress", 0.5))
    cv, ca, cd = warmth, energy, max(0.0, min(1.0, 1.0 - stress))
    dot = pv * cv + pa * ca + pd * cd
    na = math.sqrt(pv * pv + pa * pa + pd * pd) + 1e-9
    nb = math.sqrt(cv * cv + ca * ca + cd * cd) + 1e-9
    cos = max(0.0, min(1.0, dot / (na * nb)))
    return round(100.0 * cos, 1)


def compute_ocean_match(
    emotion_frames: list[dict],
    persona_ocean: dict,
    persona_vad: Optional[Tuple[float, float, float]] = None,
) -> dict:
    """
    Post-call: compute OCEAN persona compatibility from collected emotion frames.

    emotion_frames: list of dicts with keys confidence, hesitation, energy, warmth, stress
    persona_ocean: {O, C, E, A, N} values 0-100
    """
    if not emotion_frames:
        return {
            "score": 50,
            "grade": "C",
            "feedback": [],
            "strongest_dimension": "energy",
            "weakest_dimension": "hesitation",
            "dimension_scores": {},
            "emotion_alignment_score": None,
        }

    def avg(key: str) -> float:
        vals = [f.get(key, 0.5) for f in emotion_frames if isinstance(f, dict)]
        return sum(vals) / len(vals) if vals else 0.5

    avgs = {k: avg(k) for k in ["confidence", "hesitation", "energy", "warmth", "stress"]}
    score = 100
    feedback = []

    if persona_ocean.get("A", 50) > 65 and avgs["warmth"] < 0.50:
        score -= 20
        feedback.append(
            "This persona responds to warmth — try 'I completely understand' and 'that's a fair point'"
        )

    if persona_ocean.get("C", 50) > 65 and avgs["hesitation"] > 0.45:
        score -= 15
        feedback.append(
            "High-C personas detect hesitation as lack of preparation — slow down and speak deliberately"
        )

    if persona_ocean.get("E", 50) > 70 and avgs["energy"] < 0.50:
        score -= 20
        feedback.append(
            "Match this persona's energy — they expect enthusiasm. Increase your pace and amplitude"
        )

    if persona_ocean.get("N", 50) > 60 and avgs["stress"] > 0.45:
        score -= 15
        feedback.append(
            "This persona is sensitive to tension — keep your vocal stress low, especially during objections"
        )

    if persona_ocean.get("O", 50) > 65 and avgs["confidence"] < 0.55:
        score -= 10
        feedback.append(
            "High-O personas want bold ideas delivered confidently — commit to your statements"
        )

    score = max(0, score)
    grade = "A" if score > 85 else "B" if score > 70 else "C" if score > 55 else "D"

    out = {
        "score": score,
        "grade": grade,
        "feedback": feedback,
        "strongest_dimension": max(avgs, key=lambda k: avgs[k]),
        "weakest_dimension": min(avgs, key=lambda k: avgs[k]),
        "dimension_scores": {k: round(v, 3) for k, v in avgs.items()},
    }
    if persona_vad is not None:
        out["emotion_alignment_score"] = _compute_emotion_alignment(persona_vad, avgs)
    return out
