"""Shared rules for training on sourced data.

Future verticals should reuse this package when a practice scenario must not
run on a stale or unverified source. Open House Practice is the first caller.
"""

from .eligibility import verification_is_current
from .grounding import (
    NOT_VERIFIED,
    claim_problems,
    protected_trait_problems,
)

__all__ = [
    "NOT_VERIFIED",
    "claim_problems",
    "protected_trait_problems",
    "verification_is_current",
]
