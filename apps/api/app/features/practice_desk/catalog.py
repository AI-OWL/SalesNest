"""Fixed vocabularies and the status mapping for desk sessions. Listing status is not decided here."""

from __future__ import annotations

DOMAIN_TYPES = ("real_estate_listing", "auto_dealership_offer", "generic")
SESSION_STATUSES = ("draft", "verifying", "ready", "stale", "historical", "archived")
INPUT_TYPES = ("url", "text", "file_ref")
FIELD_GROUP_HINTS = ("identity", "property", "area", "agent_notes")
STAGES = ("library", "facts", "verify", "practice", "history")
COMPLETION_STATUSES = ("not_started", "in_progress", "completed")

SURPRISE_ARCHETYPE = "surprise"

FETCH_FAILED_MESSAGE = (
    "Couldn't read this link — try pasting the listing details directly, or upload a file."
)
NO_MLS_MESSAGE = "Could not confirm via MLS — manual entry only, status unknown."
NOT_ACTIVE_MESSAGE = (
    "This listing is {status}, not Active. Live practice is unavailable. "
    "You can still practice in Historical mode, clearly labeled, or check back once status updates."
)
STATUS_CHANGED_DURING_SESSION = (
    "This listing's status changed during your session — results saved as historical practice."
)
UNREADABLE_INPUT_MESSAGE = (
    "Something went wrong reading this input. Your session is saved; try adding it again."
)
PLACEHOLDER_ADDRESS = "Address not provided"

# Hosts that usually carry listing pages. A hint for the classifier, never proof of status.
LISTING_HOST_HINTS = (
    "zillow.",
    "realtor.com",
    "redfin.",
    "trulia.",
    "homes.com",
    "movoto.",
    "compass.com",
    "coldwellbanker",
    "century21",
    "kw.com",
    "remax",
    "sothebysrealty",
    "bhhs.com",
    "har.com",
    "mlslistings",
    "flexmls",
    "loopnet",
)


def next_session_status(current: str, *, eligible: bool) -> str:
    """Map a fresh verification result onto the session. Draft only leaves via ingestion."""
    if current == "archived":
        return current
    if eligible:
        return "ready"
    if current in ("ready", "stale"):
        return "stale"
    return "historical"


def status_pill(session_status: str, listing_status: str | None) -> str:
    if session_status in ("draft", "verifying"):
        return "Draft"
    if session_status == "ready":
        return "Active"
    if session_status == "stale":
        return "Stale"
    if listing_status in (None, "unknown"):
        return "Unverified"
    return "Historical"


def verify_message(listing_status: str, eligible: bool, reason: str) -> str | None:
    if eligible:
        return None
    if listing_status == "unknown":
        return NO_MLS_MESSAGE
    if reason == "open_house_not_authorized":
        return (
            "The MLS shows this listing as Active, but it is not authorized for an open house. "
            "Live practice is unavailable; Historical mode is available."
        )
    return NOT_ACTIVE_MESSAGE.format(status=listing_status.replace("_", " ").title())
