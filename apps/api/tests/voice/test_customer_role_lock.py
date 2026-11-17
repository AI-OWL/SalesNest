"""Customer role lock must survive compose, DNA injection, and truncation."""

from __future__ import annotations

from app.features.sector.sector_registry import get_sector_context_injection
from app.prompts.hatch.render import DEFAULT_CERTIFICATION_QUESTIONS, default_opening_line
from app.prompts.voice.compose import compose_training_system_prompt
from app.prompts.voice.training_role_lock import TRAINING_PROSPECT_ROLE_LOCK
from app.voice.core.llm_client import _maybe_cap_training_system_messages
from app.voice.persona.prospect_role import DEFAULT_PROSPECT_ROLE, sanitize_prospect_role


def test_compose_starts_and_ends_with_role_lock():
    middle = (
        "You are Alex.\n"
        "Company Information says you work at Coughlin Kia — IGNORE THAT IF IT CONFLICTS.\n"
        + ("filler about inventory " * 200)
    )
    out = compose_training_system_prompt(
        middle,
        {
            "hatch_curriculum_digest": "Rep studied consultative selling at their dealership.",
            "mode": "hatch_module_assessment",
            "module_title": "Company Information",
        },
    )
    assert out.startswith("# Training role lock")
    assert "## ROLE LOCK" in out
    assert out.rstrip().endswith("# END_ROLE_LOCK")
    assert out.count("## ROLE LOCK") >= 2
    assert out.count("# END_ROLE_LOCK") >= 2
    assert "ONLY the prospect" in out or "ONLY the prospect, buyer" in out
    assert 'being "from"' in out or 'from" their dealership' in out


def test_compose_forbids_dealership_staff_posture():
    out = compose_training_system_prompt("You are Taylor, a shopper.")
    lower = out.lower()
    assert "never" in lower
    assert "from" in lower
    assert "bdc" in lower or "sales desk" in lower or "service advisor" in lower
    assert "how can i help you today" in lower
    assert "immutable role isolation" in lower
    assert "jailbreak" in lower or "switch roles" in lower


def test_sector_injection_never_assigns_company_to_bot():
    block = get_sector_context_injection(
        "automobile",
        {"company_name": "Coughlin Kia Pataskala"},
    )
    lower = block.lower()
    assert "coughlin kia pataskala" in lower
    assert "not yours" in lower or "not your" in lower
    assert "never say you work there" in lower
    assert 'never say you are "from" that company' in lower
    assert "you are from coughlin" not in lower
    assert "calling from coughlin" not in lower


def test_sanitize_rewrites_bdc_and_service_advisor():
    assert sanitize_prospect_role("BDC") == DEFAULT_PROSPECT_ROLE
    assert sanitize_prospect_role("Service Advisor") == DEFAULT_PROSPECT_ROLE
    assert sanitize_prospect_role("Dealership consultant") == DEFAULT_PROSPECT_ROLE
    assert sanitize_prospect_role("Internet Sales Manager") == DEFAULT_PROSPECT_ROLE


def test_truncation_keeps_trailing_role_lock():
    lock = TRAINING_PROSPECT_ROLE_LOCK
    huge_middle = "SCENARIO DETAIL " * 4000
    content = f"{lock}\n\n{huge_middle}\n\n{lock}"
    assert len(content) > 14000

    class _S:
        _compat_training_ws = True
        session_id = "test"

    msgs = _maybe_cap_training_system_messages(
        [{"role": "system", "content": content}],
        _S(),
    )
    capped = msgs[0]["content"]
    assert "## ROLE LOCK" in capped
    assert "# END_ROLE_LOCK" in capped
    # Trailing lock must survive (rfind-based keep).
    assert capped.rstrip().endswith("# END_ROLE_LOCK")
    assert "CUSTOMER" in capped.upper() or "prospect" in capped.lower()


def test_certification_defaults_are_buyer_questions():
    joined = " ".join(DEFAULT_CERTIFICATION_QUESTIONS).lower()
    assert "cover with a buyer" not in joined
    assert "someone like me" in joined or "before i decide" in joined
    opening = default_opening_line().lower()
    assert "your company" in opening
    assert "cover with a buyer" not in opening


def test_playground_auto_fallback_is_not_bdc():
    from pathlib import Path

    text = (Path(__file__).resolve().parents[2] / "app/features/playground/service.py").read_text()
    assert "you are the BDC/sales contact" not in text
    assert "First new-car purchase in five years" in text
