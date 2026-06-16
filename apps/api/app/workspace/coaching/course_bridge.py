"""Generate Hatch course from an approved coaching alert."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.features.company_dna.library_course_jobs import (
    create_library_course_job,
    run_library_course_job,
)
from app.workspace.coaching.alert_repository import CoachingAlertRepository
from app.workspace.coaching.contracts import CoachingAlertV1

logger = logging.getLogger(__name__)


def build_wizard_brief_from_alert(alert: CoachingAlertV1) -> str:
    evidence_lines: List[str] = []
    for ev in (alert.evidence or [])[:6]:
        ch = ev.get("channel") or ev.get("provider") or ""
        snippet = (ev.get("snippet") or "")[:200]
        actor = ev.get("actor") or "team member"
        evidence_lines.append(f"- [{ch}] {actor}: {snippet}")

    rep_note = ""
    if alert.affected_profile_ids:
        rep_note = f"\nAffected reps: {len(alert.affected_profile_ids)} profile(s) flagged."

    return f"""Course: Coaching — {alert.title}

PROBLEM:
{alert.summary or alert.title}

SKILL GAP:
{alert.suggested_focus or 'Improve rep performance on this recurring issue.'}

EVIDENCE (anonymized workspace signals):
{chr(10).join(evidence_lines) if evidence_lines else '- Team discussed recurring sales challenges.'}
{rep_note}

OUTCOME:
Reps handle this situation with confident, value-first language and avoid repeating the same mistakes.

MODULES:
Theory → Bad/Good examples → Quiz → Guided practice → Voice drill → Certification

FORMAT: mixed
DIFFICULTY: standard
AUDIENCE: sales reps needing skill refresh on {alert.pattern_key.replace('_', ' ')}
"""


class CoachingCourseBridge:
    def __init__(self):
        self.alerts = CoachingAlertRepository()

    def start_generate_course(
        self,
        organization_id: UUID,
        user_id: UUID,
        alert_id: UUID,
    ) -> Dict[str, Any]:
        """Create library job + link alert; caller runs the job in background."""
        alert = self.alerts.get_alert(organization_id, alert_id)
        if not alert:
            raise ValueError("Alert not found")
        if alert.status not in ("pending", "approved"):
            if alert.course_id and alert.generation_job_id:
                return {
                    "course_id": str(alert.course_id),
                    "job_id": str(alert.generation_job_id),
                    "status": alert.status,
                    "wizard_brief": build_wizard_brief_from_alert(alert),
                }
            raise ValueError(f"Alert status {alert.status} cannot generate course")

        wizard_brief = build_wizard_brief_from_alert(alert)
        placeholder = f"Coaching: {alert.pattern_key.replace('_', ' ').title()}"

        job_info = create_library_course_job(
            organization_id,
            user_id,
            placeholder_title=placeholder,
            library_audience="existing",
        )
        job_id = job_info["job_id"]
        course_id = UUID(job_info["course_id"])

        self.alerts.mark_course_generated(
            organization_id,
            alert_id,
            course_id=course_id,
            job_id=UUID(job_id),
        )

        return {
            "course_id": str(course_id),
            "job_id": job_id,
            "status": "started",
            "wizard_brief": wizard_brief,
            "alert": alert,
        }

    async def run_generate_course(
        self,
        organization_id: UUID,
        user_id: UUID,
        alert_id: UUID,
        *,
        job_id: str,
        wizard_brief: str,
        pattern_key: str,
        suggested_focus: str,
        affected_profile_ids: List[str],
        auto_assign: bool = True,
    ) -> Dict[str, Any]:
        alert = self.alerts.get_alert(organization_id, alert_id)
        if not alert:
            raise ValueError("Alert not found")

        await run_library_course_job(
            job_id,
            organization_id,
            user_id,
            pasted_text="",
            wizard_brief=wizard_brief,
            file_name=None,
            file_bytes=None,
            file_content_type=None,
            extract_goals=[pattern_key, "skill_refresh", "objection_handling"],
            audience=["existing reps", "skill refresh"],
            outcome=suggested_focus or "",
            format_pref="mixed",
            audience_type="existing",
            team="sales",
            difficulty="standard",
            expectations="Include theory, bad/good examples, quizzes, guided practice, and voice certification.",
            num_modules=5,
            lessons_per_module=3,
            duration_per_lesson=8,
            library_audience_override="existing",
        )

        course_id = UUID(str(alert.course_id)) if alert.course_id else None
        if auto_assign and course_id and affected_profile_ids:
            self._assign_course(organization_id, course_id, affected_profile_ids)

        return {
            "course_id": str(course_id) if course_id else None,
            "job_id": job_id,
            "status": "course_generated",
        }

    async def generate_course(
        self,
        organization_id: UUID,
        user_id: UUID,
        alert_id: UUID,
        auto_assign: bool = True,
    ) -> Dict[str, Any]:
        prep = self.start_generate_course(organization_id, user_id, alert_id)
        alert = prep["alert"]
        result = await self.run_generate_course(
            organization_id,
            user_id,
            alert_id,
            job_id=prep["job_id"],
            wizard_brief=prep["wizard_brief"],
            pattern_key=alert.pattern_key,
            suggested_focus=alert.suggested_focus or "",
            affected_profile_ids=alert.affected_profile_ids or [],
            auto_assign=auto_assign,
        )
        result["wizard_brief"] = prep["wizard_brief"]
        return result

    def _assign_course(
        self,
        organization_id: UUID,
        course_id: UUID,
        profile_ids: List[str],
    ) -> None:
        from app.database import get_db_session
        from app.models import HatchCourse, HatchEnrollment

        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                return
            for pid in profile_ids[:20]:
                try:
                    uid = UUID(str(pid))
                except ValueError:
                    continue
                exists = (
                    db.query(HatchEnrollment)
                    .filter(
                        HatchEnrollment.user_id == uid,
                        HatchEnrollment.course_id == course_id,
                    )
                    .first()
                )
                if not exists:
                    db.add(
                        HatchEnrollment(
                            user_id=uid,
                            organization_id=organization_id,
                            course_id=course_id,
                            course_version=str(course.version),
                            status="enrolled",
                        )
                    )
