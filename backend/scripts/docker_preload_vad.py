#!/usr/bin/env python3
"""Pre-download Silero VAD during Docker build (matches voice.core.vad_engine load)."""
import torch

torch.hub.load(
    repo_or_dir="snakers4/silero-vad",
    model="silero_vad",
    force_reload=False,
    onnx=False,
    trust_repo=True,
)
print("Silero VAD preloaded for Docker image")
