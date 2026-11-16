"""User-facing error messages for library course generation jobs."""

from __future__ import annotations


def humanize_library_course_job_error(exc: BaseException | str | None) -> str:
    msg = str(exc or "").strip()
    lower = msg.lower()

    if not msg:
        return (
            "Course generation did not finish. Try again from the Library, "
            "or contact support if this keeps happening."
        )

    if "no module named 'hatch'" in lower or 'no module named "hatch"' in lower:
        return (
            "Lesson content could not be generated because the AI content engine is not loaded "
            "on this server. Your course outline may still appear in the Library — open it to retry "
            "module generation, or go back to courses and try again after the API is restarted."
        )

    if "add a bit more context" in lower:
        return (
            "We need a little more material to design this course. Add notes in the wizard, "
            "upload a file, or complete Company Information (product, ICP, objections) and try again."
        )

    if "openai" in lower and ("api" in lower or "key" in lower):
        return (
            "AI generation is temporarily unavailable (OpenAI configuration). "
            "Try again in a few minutes, or contact your administrator."
        )

    if (
        "could not translate host name" in lower
        or "nodename nor servname" in lower
        or "operationalerror" in lower
        or "connection refused" in lower
        or "server closed the connection" in lower
        or "ssl connection has been closed" in lower
        or "connection timed out" in lower
    ):
        return (
            "We temporarily lost the database connection while saving lesson content. "
            "Try again — if the outline is already in your Library, open the course and "
            "tap Generate on any empty modules."
        )

    if "could not be saved" in lower or "write failures" in lower:
        return (
            "Lesson content was generated but could not be saved cleanly. "
            "Try again, or open the course and tap Generate on empty modules."
        )

    if len(msg) > 280:
        return msg[:277] + "…"
    return msg
