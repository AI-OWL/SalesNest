"""Defaults for ``module_metadata.end_of_module_practice`` (end-of-module voice gate).

HatchLearningService reads this blob when starting / gating module completion.
Explicit ``enabled: false`` is always preserved (author opt-out).
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Dict, Optional


def ensure_end_of_module_voice_practice(
    module_metadata: Optional[Dict[str, Any]],
    *,
    module_title: str,
) -> Dict[str, Any]:
    """
    Return metadata with ``end_of_module_practice`` configured for voice practice.

    - If ``end_of_module_practice.enabled`` is explicitly ``False``, it is left off.
    - Otherwise ``enabled`` is set true and missing scenario / objectives are filled
      so :meth:`HatchLearningService.start_module_practice` has strings to work with.
    """
    title = (module_title or "Module").strip() or "Module"
    meta: Dict[str, Any] = deepcopy(module_metadata) if isinstance(module_metadata, dict) else {}
    raw_eomp = meta.get("end_of_module_practice")
    eomp: Dict[str, Any] = deepcopy(raw_eomp) if isinstance(raw_eomp, dict) else {}

    if eomp.get("enabled") is False:
        meta["end_of_module_practice"] = eomp
        return meta

    eomp["enabled"] = True

    scen = eomp.get("scenario_description")
    if not (isinstance(scen, str) and scen.strip()):
        alt = eomp.get("scenario")
        if not (isinstance(alt, str) and alt.strip()):
            eomp["scenario_description"] = (
                f"Role-play applying key ideas from «{title}» with realistic pushback and objections."
            )

    if not eomp.get("focus_skills") and not eomp.get("objectives"):
        eomp["objectives"] = [f"Demonstrate mastery of the main outcomes from «{title}»."]

    meta["end_of_module_practice"] = eomp
    return meta
