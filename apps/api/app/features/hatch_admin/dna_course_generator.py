"""
Generate Hatch course scaffolding from Company Information using OpenAI JSON output.

Preserves new-hire block flows (13 modules) so content generation and learner screens
stay compatible; LLM customizes course copy and per-module descriptions from Company Information.
"""

import asyncio
import json
import logging
import random
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Dict, List, Optional

import httpx

from app.config import settings
from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_COURSE_META,
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
)

logger = logging.getLogger(__name__)

# OpenAI returns HTTP 429 when RPM/TPM or daily limits are hit; backoff helps burst traffic (e.g. dev).
OPENAI_CHAT_MAX_ATTEMPTS = 6


class OpenAIRateLimitError(RuntimeError):
    """Raised when OpenAI repeatedly returns HTTP 429 (rate limited)."""


def _retry_after_seconds(response: httpx.Response, attempt: int) -> float:
    """Parse Retry-After header (seconds or HTTP-date) or use exponential backoff with jitter."""
    raw = response.headers.get("retry-after")
    if raw:
        raw = raw.strip()
        try:
            return float(raw)
        except ValueError:
            try:
                dt = parsedate_to_datetime(raw)
                if dt is not None:
                    now = datetime.now(timezone.utc)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    return max(1.0, (dt - now).total_seconds())
            except (TypeError, ValueError, OSError):
                pass
    base = 2.0**attempt
    return min(60.0, base + random.uniform(0, 1.5))


async def build_scaffolding_from_dna(
    dna: Dict[str, Any],
    hatch_config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Returns a scaffolding dict suitable for HatchCourseService.create_modules_from_scaffolding.
    """
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    dna_json = json.dumps(dna, default=str)[:24000]
    cfg_json = json.dumps(hatch_config or {}, default=str)[:12000]

    system = (
        "You are a senior sales enablement consultant. "
        "Return only valid JSON matching the requested schema. "
        "Every module title and description must reference the real company, product, and ICP from the DNA."
    )
    user = f"""Company Information (JSON):
{dna_json}

Hatch product / training config (JSON):
{cfg_json}

We use exactly thirteen fixed training modules (in order) for new-hire onboarding:
(1) Company Information, (2) Your Role and Impact, (3) Understanding Your ICP, (4) Your Pitch,
(5) Discovery, (6) Presenting Solutions, (7) Objection Handling, (8) Your Close,
(9) Leaving a Voicemail, (10) Follow-up, (11) Mindset and Performance,
(12) Advanced Sales Conversations, (13) Live Readiness.
Keep each module title exactly as listed (minor punctuation OK). Customize descriptions only.
Return JSON with this shape:
{{
  "course_title": "short title including company name",
  "course_description": "one paragraph",
  "modules": [
    {{"title": "string", "description": "1-2 sentences"}},
    ... exactly 13 objects in the order above
  ]
}}"""

    request_json = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.7,
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        data = None
        for attempt in range(OPENAI_CHAT_MAX_ATTEMPTS):
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=request_json,
            )
            if response.status_code == 429:
                wait = _retry_after_seconds(response, attempt)
                if attempt >= OPENAI_CHAT_MAX_ATTEMPTS - 1:
                    snippet = (response.text or "")[:400]
                    raise OpenAIRateLimitError(
                        "OpenAI rate limit (HTTP 429). Wait a few minutes, reduce parallel AI "
                        f"actions, or increase limits on your OpenAI account. Last response: {snippet}"
                    )
                logger.warning(
                    "OpenAI rate limited (429) for DNA course scaffolding; sleeping %.1fs then retry %s/%s",
                    wait,
                    attempt + 2,
                    OPENAI_CHAT_MAX_ATTEMPTS,
                )
                await asyncio.sleep(wait)
                continue
            try:
                response.raise_for_status()
            except httpx.HTTPStatusError as e:
                if (
                    e.response is not None
                    and e.response.status_code >= 500
                    and attempt < OPENAI_CHAT_MAX_ATTEMPTS - 1
                ):
                    wait = _retry_after_seconds(e.response, attempt)
                    logger.warning(
                        "OpenAI server error %s; retry in %.1fs (%s/%s)",
                        e.response.status_code,
                        wait,
                        attempt + 2,
                        OPENAI_CHAT_MAX_ATTEMPTS,
                    )
                    await asyncio.sleep(wait)
                    continue
                raise
            data = response.json()
            break

        if not data:
            raise OpenAIRateLimitError("OpenAI rate limit: no successful response after retries.")

        raw = data["choices"][0]["message"]["content"]
        parsed = json.loads(raw)

    modules_ai: List[dict] = parsed.get("modules") or []
    if len(modules_ai) != len(NEW_HIRE_MODULE_SPECS):
        raise ValueError(
            f"Expected {len(NEW_HIRE_MODULE_SPECS)} modules from LLM, got {len(modules_ai)}"
        )

    merged_modules = []
    for spec, am in zip(NEW_HIRE_MODULE_SPECS, modules_ai):
        title = (am.get("title") or "").strip() or spec["title"]
        desc = (am.get("description") or "").strip() or spec["description"]
        merged_modules.append(
            {
                "title": title,
                "description": desc,
                "order_index": spec["order_index"],
                "content_types": list(
                    default_content_types_for_title(spec["title"]) or spec["default_content_types"]
                ),
                "has_milestone_call": False,
                "has_assessment_quiz": False,
            }
        )

    course_title = (parsed.get("course_title") or "").strip() or NEW_HIRE_COURSE_META["title"]
    course_description = (parsed.get("course_description") or "").strip() or NEW_HIRE_COURSE_META[
        "description"
    ]

    return {
        "title": course_title,
        "description": course_description,
        "modules": merged_modules,
    }
