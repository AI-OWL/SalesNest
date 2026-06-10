"""Truncate social text for storage (max 500 chars per post/snippet)."""

MAX_SOCIAL_TEXT_LEN = 500


def truncate_social_text(s: str, max_len: int = MAX_SOCIAL_TEXT_LEN) -> str:
    if not s:
        return ""
    s = s.strip()
    if len(s) <= max_len:
        return s
    return s[: max_len - 1] + "…"
