"""Publish a reviewed course and assign teams plus members idempotently."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.core.database import get_db_session
from app.features.course_engine.persist import persist_blueprint
from app.features.hatch_admin.service import HatchAdminService
from app.models.course_builder import CourseAssignment, CourseBuilderCourse, CourseBuilderModule
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.teams import Team, TeamMember

from .guardrails import can_publish, citation_coverage, dedupe_learners


def _module_dicts(rows: List[CourseBuilderModule]) -> List[Dict[str, Any]]:
    return [
        {
            "approval_status": row.approval_status,
            "citations": row.citations_json or [],
            "key_talking_points": row.key_talking_points or [],
        }
        for row in rows
    ]


def _blueprint_from_modules(
    course: HatchCourse, modules: List[CourseBuilderModule]
) -> Dict[str, Any]:
    built = []
    for index, module in enumerate(modules, start=1):
        points = list(module.key_talking_points or [])
        citations = [
            str(item.get("chunk_id"))
            for item in (module.citations_json or [])
            if item.get("chunk_id")
        ]
        questions = []
        for q_index, item in enumerate(module.quiz_items or []):
            choices = list(item.get("choices") or ["Yes", "No"])
            if len(choices) < 2:
                choices = choices + ["Skip source checks"]
            questions.append(
                {
                    "id": f"q-{module.id}-{q_index}",
                    "prompt": item.get("prompt") or f"Check {module.title}",
                    "choices": choices,
                    "correctIndex": int(item.get("correct_index") or item.get("correctIndex") or 0),
                    "explanation": item.get("explanation") or "Use the cited source.",
                }
            )
        lesson = {
            "id": f"{module.id}-l1",
            "title": module.title,
            "durationMinutes": 12,
            "learn": {
                "headline": module.title,
                "body": " ".join(points) or module.title,
                "keyPoints": points,
                "guidedHints": ["Quote only cited source facts."],
                "citations": citations,
            },
            "podcastBrief": {"title": module.title, "scriptSegments": points[:3]},
            "flashcards": [],
            "test": {"passScore": 80, "questions": questions},
            "practice": {
                "channel": "walk_in",
                "persona": "learner",
                "openingLine": "Walk me through this.",
                "guardrails": [],
                "criticalFailRules": ["Inventing unverified facts"],
                "rubricWeights": {
                    "factAccuracy": 30,
                    "benefitMapping": 25,
                    "suitability": 20,
                    "clarity": 15,
                    "objectionHandling": 10,
                },
                "policyRefs": citations,
            },
        }
        built.append(
            {
                "id": str(module.id),
                "code": f"M{index}",
                "title": module.title,
                "objective": points[0] if points else module.title,
                "skillTags": ["generated", "rag"],
                "lessons": [lesson],
            }
        )
    return {
        "id": str(course.id),
        "tenantId": str(course.organization_id),
        "vehicleQuery": course.title,
        "status": "verified",
        "policyVaultVersion": "course-builder-rag",
        "groundingSources": [],
        "modules": built,
        "spacedReinforcement": [],
        "disclosure": "Verify cited source material before publishing.",
        "trims": [],
    }


def preview_assignment(
    organization_id: UUID, team_ids: List[UUID], user_ids: List[UUID]
) -> Dict[str, Any]:
    per_target: List[Dict[str, Any]] = []
    team_groups: List[List[UUID]] = []
    with get_db_session() as db:
        for team_id in team_ids:
            team = (
                db.query(Team)
                .filter(
                    Team.id == team_id,
                    Team.organization_id == organization_id,
                    Team.archived_at.is_(None),
                )
                .first()
            )
            if not team:
                raise ValueError("Team not found")
            members = (
                db.query(TeamMember)
                .filter(TeamMember.team_id == team_id, TeamMember.removed_at.is_(None))
                .all()
            )
            ids = [row.user_id for row in members]
            team_groups.append(ids)
            per_target.append(
                {
                    "target_type": "team",
                    "target_id": str(team_id),
                    "name": team.name,
                    "member_count": len(ids),
                }
            )
        for user_id in user_ids:
            per_target.append({"target_type": "user", "target_id": str(user_id), "member_count": 1})
    learners = dedupe_learners(team_groups, user_ids)
    return {
        "per_target": per_target,
        "effective_learners_count": len(learners),
        "learner_ids": learners,
    }


def publish_and_assign(
    *,
    organization_id: UUID,
    user_id: UUID,
    course_id: UUID,
    team_ids: List[UUID],
    user_ids: List[UUID],
    due_at: Optional[datetime],
    notify_channels: List[str],
) -> Dict[str, Any]:
    preview = preview_assignment(organization_id, team_ids, user_ids)
    with get_db_session() as db:
        draft = (
            db.query(CourseBuilderCourse)
            .filter(
                CourseBuilderCourse.id == course_id,
                CourseBuilderCourse.organization_id == organization_id,
            )
            .first()
        )
        if not draft:
            raise ValueError("Course draft not found")
        modules = (
            db.query(CourseBuilderModule)
            .filter(
                CourseBuilderModule.course_id == course_id,
                CourseBuilderModule.organization_id == organization_id,
            )
            .order_by(CourseBuilderModule.order_index.asc())
            .all()
        )
        if not can_publish(_module_dicts(modules)):
            raise ValueError("Approve every module before publishing")
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == organization_id)
            .first()
        )
        if not course:
            raise ValueError("Course not found")
        blueprint = _blueprint_from_modules(course, modules)
        draft.citation_coverage = citation_coverage(_module_dicts(modules), True)

    persist_blueprint(
        blueprint,
        course_id=course_id,
        organization_id=organization_id,
        user_id=user_id,
        course_title=course.title,
    )

    with get_db_session() as db:
        draft = db.query(CourseBuilderCourse).filter(CourseBuilderCourse.id == course_id).first()
        course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if draft:
            draft.status = "published"
            draft.updated_at = datetime.now(timezone.utc)
        if course:
            course.status = "published"
            course.published_at = datetime.now(timezone.utc)
        for target_type, ids in (("team", team_ids), ("user", user_ids)):
            for target_id in ids:
                existing = (
                    db.query(CourseAssignment)
                    .filter(
                        CourseAssignment.course_id == course_id,
                        CourseAssignment.target_type == target_type,
                        CourseAssignment.target_id == target_id,
                    )
                    .first()
                )
                if existing:
                    existing.due_at = due_at
                    existing.notify_channels = notify_channels
                    existing.assigned_by = user_id
                else:
                    db.add(
                        CourseAssignment(
                            course_id=course_id,
                            organization_id=organization_id,
                            target_type=target_type,
                            target_id=target_id,
                            assigned_by=user_id,
                            due_at=due_at,
                            notify_channels=notify_channels,
                        )
                    )

    learner_ids = preview["learner_ids"]
    if learner_ids:
        HatchAdminService().enroll_profiles_in_hatch_course(organization_id, course_id, learner_ids)
        if due_at:
            with get_db_session() as db:
                rows = (
                    db.query(HatchEnrollment)
                    .filter(
                        HatchEnrollment.course_id == course_id,
                        HatchEnrollment.organization_id == organization_id,
                        HatchEnrollment.user_id.in_(learner_ids),
                    )
                    .all()
                )
                for row in rows:
                    row.target_finish_at = due_at

    if "email" in notify_channels and learner_ids:
        try:
            from app.models.profiles import Profile
            from app.services.email_service import send_course_assigned_email

            with get_db_session() as db:
                course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
                title = course.title if course else "Course"
                for pid in learner_ids:
                    profile = db.query(Profile).filter(Profile.id == pid).first()
                    if profile and (profile.email or "").strip():
                        send_course_assigned_email(
                            to_email=profile.email.strip(),
                            rep_name=profile.full_name or "",
                            course_title=title,
                            course_description=course.description or "" if course else "",
                            course_id=str(course_id),
                            module_count=len(preview.get("per_target") or []),
                            est_minutes=40,
                        )
        except Exception:
            pass

    return {
        "course_id": course_id,
        "status": "published",
        "team_assignment_count": len(team_ids),
        "user_assignment_count": len(user_ids),
        "effective_learners_count": preview["effective_learners_count"],
        "per_target": preview["per_target"],
    }
