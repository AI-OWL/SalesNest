"""
Register sibling app packages on sys.path (training-hub).

Called from main.py before importing ``training_hub``.
"""

from __future__ import annotations

import sys
from pathlib import Path

_APPS_DIR = Path(__file__).resolve().parents[2]
_TRAINING_HUB = _APPS_DIR / "training-hub"


def ensure_app_paths() -> None:
    """Add ``apps/training-hub`` so ``import training_hub`` works without manual PYTHONPATH."""
    if not _TRAINING_HUB.is_dir():
        return
    root = str(_TRAINING_HUB)
    if root not in sys.path:
        sys.path.insert(0, root)
