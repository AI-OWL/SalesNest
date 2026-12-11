from datetime import datetime, timezone
from uuid import uuid4

import pytest

from app.features.company_dna import library_course_gen as gen
from app.features.company_dna.schemas import CompanyDnaWire, HealthScores, IcpProfile


def _wire() -> CompanyDnaWire:
    now = datetime.now(timezone.utc)
    return CompanyDnaWire.model_validate(
        dict(
            id=uuid4(),
            workspace_id=uuid4(),
            company_name="Acme",
            product_description="Acme sells payroll software to mid-market finance teams. " * 10,
            last_updated_at=now,
            created_at=now,
            health_scores=HealthScores(),
            icp=IcpProfile(),
        )
    )


def _outline(title: str) -> dict:
    return {
        "course_title": title,
        "course_description": "A course.",
        "modules": [
            {
                "title": f"Module {i}",
                "description": "Learners practise one idea in a realistic setting this week.",
                "lessons": [
                    {"title": "Lesson topic: Spot a conflict of interest", "type": "reading"}
                ],
            }
            for i in range(2)
        ],
    }


@pytest.mark.asyncio
async def test_outline_is_scoped_to_admin_course_title(monkeypatch):
    seen: dict = {}

    async def fake_llm(system, user, **_kw):
        seen["system"] = system
        seen["user"] = user
        return _outline("Acme Sales Onboarding: Mastering Sales Excellence")

    monkeypatch.setattr(gen, "openai_chat_json", fake_llm)
    out = await gen.generate_library_course_outline(
        _wire(),
        pasted_text="",
        wizard_brief="Course: Ethics and Behaviour",
        file_name=None,
        file_bytes=None,
        file_content_type=None,
        extract_goals=[],
        audience=["new_hire"],
        outcome="Act ethically with customers and teammates.",
        format_pref="mixed",
        audience_type="new_hire",
        team="sales",
        num_modules=2,
        course_title="Ethics and Behaviour",
        expectations="Spot conflicts of interest.",
    )

    assert out.course_title == "Ethics and Behaviour"
    assert "COURSE SUBJECT" in seen["system"]
    assert "Ethics and Behaviour" in seen["system"]
    assert "Spot conflicts of interest." in seen["system"]
    # Subject-locked new hire courses get tone guidance, not the onboarding module checklist.
    assert "company overview & culture" not in seen["user"]
    assert "BRAND NEW HIRES" in seen["user"]
    assert out.modules[0].lessons[0].title == "Spot a conflict of interest"


def test_no_subject_block_without_title():
    assert gen._subject_prompt_block("", "goal", "outcomes") == ""


def test_onboarding_checklist_kept_when_no_subject():
    block = gen._audience_guidance_block("new_hire", "sales")
    assert "company overview & culture" in block
