"""
VAD / utterance gating reference values.

Runtime defaults live on `voice.config.voice_settings` (env-tunable). These
constants document the intended human-parity tuning and are imported by the
preprocessor and tests.
"""

# Silero speech probability — higher reduces false speech from noise.
SPEECH_PROB_THRESHOLD = 0.82

# Trailing silence before an utterance is considered complete (ms).
TRAILING_SILENCE_MS = 800

# Reject VAD segments shorter than this (ms) — kills pops and coughs.
MIN_SPEECH_DURATION_MS = 450

# RMS floor (dBFS) — frames below this are treated as silence / noise.
ENERGY_THRESHOLD_DBFS = -38.0

# Pad around detected speech (ms) — conservative default for capture stability.
SPEECH_PAD_MS = 400
