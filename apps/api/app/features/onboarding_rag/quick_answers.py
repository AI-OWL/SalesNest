"""
Short structured answers collected per upload topic, as an alternative to a long free-form note.

Each answer becomes its own dated text source (source_type "admin_quick_answer"), so it is
chunked, cited, freshness-dated and conflict-checked exactly like a note. Prompt ids are a
closed set mirrored in frontend teamDocumentUploadSections.ts (a test keeps them in sync).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Tuple

QUICK_ANSWER_SOURCE_TYPE = "admin_quick_answer"
QUICK_ANSWER_MAX_WORDS = 80
QUICK_ANSWER_MAX_CHARS = 800


@dataclass(frozen=True)
class QuickAnswerPrompt:
    prompt_id: str
    section_id: str
    question: str


QUICK_ANSWER_PROMPTS: Tuple[QuickAnswerPrompt, ...] = (
    QuickAnswerPrompt(
        "company-one-liner",
        "company",
        "How would you describe the company in one or two sentences today?",
    ),
    QuickAnswerPrompt(
        "company-recent-change",
        "company",
        "What has changed about the business recently that older materials might not reflect?",
    ),
    QuickAnswerPrompt(
        "product-what-sells", "product", "What do most customers actually buy from you, and why?"
    ),
    QuickAnswerPrompt(
        "product-pricing-now", "product", "How do you price it today (model and typical deal size)?"
    ),
    QuickAnswerPrompt("product-competitors", "product", "Who do you lose deals to most often?"),
    QuickAnswerPrompt(
        "icp-best-customer", "icp", "Describe your best-fit customer in a sentence or two."
    ),
    QuickAnswerPrompt(
        "icp-buyer", "icp", "Who usually signs off, and who else gets pulled into the decision?"
    ),
    QuickAnswerPrompt(
        "icp-trigger",
        "icp",
        "What usually happens at a company right before they start looking for you?",
    ),
    QuickAnswerPrompt(
        "objections-pushback",
        "objections",
        "What's one thing buyers push back on that isn't in your documents?",
    ),
    QuickAnswerPrompt(
        "objections-recent-change",
        "objections",
        "What's changed recently that your old materials might not reflect?",
    ),
    QuickAnswerPrompt(
        "process-motion",
        "sales-process",
        "How does a typical deal move from first call to signature, and how long does it take?",
    ),
    QuickAnswerPrompt(
        "process-closing", "sales-process", "What do your best reps say or do to close?"
    ),
    QuickAnswerPrompt(
        "team-top-performer",
        "team-culture",
        "What separates your top performer from everyone else?",
    ),
    QuickAnswerPrompt(
        "team-new-hire-struggle",
        "team-culture",
        "Where do new reps usually struggle in their first 90 days?",
    ),
    QuickAnswerPrompt(
        "team-values", "team-culture", "Which values or habits should every rep show on calls?"
    ),
)

QUICK_ANSWER_PROMPT_BY_ID: Dict[str, QuickAnswerPrompt] = {
    p.prompt_id: p for p in QUICK_ANSWER_PROMPTS
}


class QuickAnswerError(ValueError):
    pass


def word_count(text: str) -> int:
    return len(text.split())


def parse_quick_answers(raw: str) -> List[Tuple[QuickAnswerPrompt, str]]:
    """Validate the `quick_answers` form field: a JSON list of {prompt_id, answer}.

    Blank answers are dropped; unknown prompts, duplicates and over-long answers are
    rejected so the admin sees the problem instead of silently losing text.
    """
    try:
        data: Any = json.loads(raw)
    except json.JSONDecodeError:
        raise QuickAnswerError("Invalid quick_answers JSON")
    if not isinstance(data, list):
        raise QuickAnswerError("quick_answers must be a list")
    if len(data) > len(QUICK_ANSWER_PROMPTS):
        raise QuickAnswerError("Too many quick answers")

    out: List[Tuple[QuickAnswerPrompt, str]] = []
    seen = set()
    for item in data:
        if not isinstance(item, dict):
            raise QuickAnswerError("Each quick answer must be an object")
        prompt_id = str(item.get("prompt_id") or "").strip()
        prompt = QUICK_ANSWER_PROMPT_BY_ID.get(prompt_id)
        if prompt is None:
            raise QuickAnswerError(f"Unknown quick-answer prompt: {prompt_id[:64]}")
        if prompt_id in seen:
            raise QuickAnswerError(f"Duplicate quick answer: {prompt_id}")
        seen.add(prompt_id)
        answer = " ".join(str(item.get("answer") or "").split())
        if not answer:
            continue
        if word_count(answer) > QUICK_ANSWER_MAX_WORDS or len(answer) > QUICK_ANSWER_MAX_CHARS:
            raise QuickAnswerError(
                f"Quick answer '{prompt.question}' is over {QUICK_ANSWER_MAX_WORDS} words"
            )
        out.append((prompt, answer))
    return out


def quick_answer_source_text(prompt: QuickAnswerPrompt, answer: str) -> str:
    return f"Question: {prompt.question}\nAnswer (from the admin): {answer}"


def quick_answer_filename(prompt: QuickAnswerPrompt) -> str:
    return f"quick-answer-{prompt.prompt_id}.txt"


def quick_answer_source_kwargs(
    answers: List[Tuple[QuickAnswerPrompt, str]], submitted_at: datetime
) -> List[Dict[str, Any]]:
    """Keyword arguments for one SourceInput per answer, dated at submission."""
    return [
        {
            "text": quick_answer_source_text(prompt, answer),
            "filename": quick_answer_filename(prompt),
            "source_type": QUICK_ANSWER_SOURCE_TYPE,
            "section_id": prompt.section_id,
            "document_date": submitted_at,
        }
        for prompt, answer in answers
    ]
