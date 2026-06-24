"""
Register sibling app packages on sys.path (training-hub, ai-orchestrator).

Called from main.py before importing ``training_hub`` or ``hatch``.
"""

from __future__ import annotations

import sys
from pathlib import Path

_APPS_DIR = Path(__file__).resolve().parents[2]
_TRAINING_HUB = _APPS_DIR / "training-hub"
_AI_ORCHESTRATOR = _APPS_DIR / "ai-orchestrator"


def ensure_app_paths() -> None:
    """Add sibling apps so ``import training_hub`` / ``import hatch`` work without PYTHONPATH."""
    for path in (_TRAINING_HUB, _AI_ORCHESTRATOR):
        if not path.is_dir():
            continue
        root = str(path)
        if root not in sys.path:
            sys.path.insert(0, root)


_hatch_import_verified = False


def ensure_hatch_importable() -> None:
    """Ensure ``apps/ai-orchestrator`` is on sys.path and ``import hatch`` succeeds."""
    global _hatch_import_verified
    ensure_app_paths()
    if _hatch_import_verified:
        return
    if not _AI_ORCHESTRATOR.is_dir():
        raise ModuleNotFoundError(
            "hatch package root missing — expected apps/ai-orchestrator next to apps/api"
        )
    import importlib

    importlib.import_module("hatch")
    _hatch_import_verified = True
