"""
VAD / utterance gating reference values.

Runtime defaults live on `voice.config.voice_settings` (env-tunable). These
constants document the intended human-parity tuning and are imported by the
preprocessor and tests.
"""

# Silero speech probability — higher reduces false speech from noise.
# (Runtime defaults: voice.config.voice_settings.VAD_THRESHOLD)
SPEECH_PROB_THRESHOLD = 0.84

# Trailing silence before an utterance is considered complete (ms).
TRAILING_SILENCE_MS = 800

# Reject VAD segments shorter than this (ms) — kills pops; keep above one short syllable.
MIN_SPEECH_DURATION_MS = 300

# RMS floor (dBFS) — frames below this are treated as silence / noise.
ENERGY_THRESHOLD_DBFS = -37.0

# Pad around detected speech (ms) — conservative default for capture stability.
SPEECH_PAD_MS = 300
