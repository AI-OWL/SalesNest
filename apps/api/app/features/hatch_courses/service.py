"""
Hatch Courses Service - Business logic for course, module, and content block CRUD.
Uses get_db_session() per method, matching HatchAdminService pattern.
"""

import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import joinedload, selectinload

from app.database import get_db_session
from app.features.hatch_courses.course_pedagogy import attach_admin_authored_metadata
from app.features.hatch_courses.course_title_key import course_title_match_key
from app.features.hatch_courses.module_status import normalize_hatch_module_status
from app.features.hatch_courses.module_voice_defaults import ensure_end_of_module_voice_practice
from app.lib.hatch_human_copy import (
    display_hatch_description,
    display_hatch_json,
    display_hatch_title,
)
from app.models.audit_logs import AuditLog
from app.models.hatch_config import HatchConfig
from app.models.hatch_course_conversations import HatchCourseConversation
from app.models.hatch_courses import HatchCourse
from app.models.hatch_library_course_generation_job import HatchLibraryCourseGenerationJob
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_module_snapshots import HatchModuleSnapshot
from app.models.hatch_modules import HatchModule
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class HatchCourseService:
    # ------------------------------------------------------------------
    # Course CRUD
    # ------------------------------------------------------------------

    def create_course(
        self,
        organization_id: UUID,
        created_by: UUID,
        title: str = "Untitled Course",
        description: str = None,
        library_audience: Optional[str] = None,
        *,
        idempotent: bool = True,
    ) -> dict:
        with get_db_session() as db:
            la = (library_audience or "").strip()[:32] or None
            resolved_title = (title or "Untitled Course")[:255]
            reused = False

            if idempotent:
                existing = self._find_draft_course_by_title_key(db, organization_id, resolved_title)
                if existing:
                    reused = True
                    course = self._reuse_draft_course(
                        db,
                        existing,
                        title=resolved_title,
                        description=description,
                        library_audience=la,
                    )
                    audit_action = "course_draft_reused"
                else:
                    course = self._insert_draft_course(
                        db,
                        organization_id=organization_id,
                        created_by=created_by,
                        title=resolved_title,
                        description=description,
                        library_audience=la,
                    )
                    audit_action = "course_created"
            else:
                course = self._insert_draft_course(
                    db,
                    organization_id=organization_id,
                    created_by=created_by,
                    title=resolved_title,
                    description=description,
                    library_audience=la,
                )
                audit_action = "course_created"

            self._log_audit(
                db,
                actor_profile_id=created_by,
                action=audit_action,
                target_profile_id=None,
                metadata_={
                    "title": resolved_title,
                    "organization_id": str(organization_id),
                    "course_id": str(course.id),
                    "reused_draft": reused,
                },
            )

            result = self._serialize_course(course)
            result["reused_draft"] = reused
            return result

    @staticmethod
    def _find_draft_course_by_title_key(db, organization_id: UUID, title: str):
        key = course_title_match_key(title)
        if not key:
            return None
        rows = (
            db.query(HatchCourse)
            .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.status == "draft",
            )
            .order_by(HatchCourse.updated_at.desc())
            .all()
        )
        for row in rows:
            if course_title_match_key(row.title) == key:
                return row
        return None

    @staticmethod
    def _insert_draft_course(
        db,
        *,
        organization_id: UUID,
        created_by: UUID,
        title: str,
        description: Optional[str],
        library_audience: Optional[str],
    ) -> HatchCourse:
        course = HatchCourse(
            organization_id=organization_id,
            title=title,
            description=description,
            library_audience=library_audience,
            status="draft",
            version=1,
            created_by=created_by,
        )
        db.add(course)
        db.flush()
        db.add(
            HatchCourseConversation(
                course_id=course.id,
                conversation_type="creation",
                messages=[],
            )
        )
        db.flush()
        return course

    @staticmethod
    def _reuse_draft_course(
        db,
        course: HatchCourse,
        *,
        title: str,
        description: Optional[str],
        library_audience: Optional[str],
    ) -> HatchCourse:
        course.title = title
        if description is not None:
            course.description = description
        if library_audience:
            course.library_audience = library_audience

        for existing_module in list(course.modules or []):
            db.delete(existing_module)
        db.flush()

        active_jobs = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(
                HatchLibraryCourseGenerationJob.course_id == course.id,
                HatchLibraryCourseGenerationJob.status.in_(("queued", "running")),
            )
            .all()
        )
        for job in active_jobs:
            job.status = "failed"
            job.error_detail = "Superseded by a new generation run."
            job.step_label = "Cancelled"

        has_creation_convo = (
            db.query(HatchCourseConversation)
            .filter(
                HatchCourseConversation.course_id == course.id,
                HatchCourseConversation.conversation_type == "creation",
            )
            .first()
        )
        if not has_creation_convo:
            db.add(
                HatchCourseConversation(
                    course_id=course.id,
                    conversation_type="creation",
                    messages=[],
                )
            )
            db.flush()

        db.expire(course, ["modules"])
        return course

    def get_course(self, course_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                return None
            return self._serialize_course(course)

    def get_course_for_org(self, course_id: UUID, organization_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                return None
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")
            return self._serialize_course(course)

    def course_exists_for_org(self, course_id: UUID, organization_id: UUID) -> bool:
        """Cheap org-scoped existence check (no modules / content_blocks)."""
        with get_db_session() as db:
            row = (
                db.query(HatchCourse.id)
                .filter(
                    HatchCourse.id == course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .first()
            )
            return row is not None

    def get_active_course(self, organization_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(
                    HatchCourse.organization_id == organization_id,
                    HatchCourse.status == "published",
                )
                .order_by(HatchCourse.version.desc())
                .first()
            )
            if not course:
                return None
            return self._serialize_course(course)

    def get_draft_course(self, organization_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(
                    HatchCourse.organization_id == organization_id,
                    HatchCourse.status == "draft",
                )
                .order_by(HatchCourse.created_at.desc())
                .first()
            )
            if not course:
                return None
            return self._serialize_course(course)

    def list_courses_for_org(self, organization_id: UUID) -> list[dict]:
        """List all courses (draft, published, archived) for org."""
        with get_db_session() as db:
            courses = (
                db.query(HatchCourse)
                # Modules only — loading every content_block body here made /list take minutes.
                .options(selectinload(HatchCourse.modules))
                .filter(HatchCourse.organization_id == organization_id)
                .order_by(HatchCourse.created_at.desc())
                .all()
            )
            return [
                self._serialize_course_summary(c, scan_lesson_completeness=False) for c in courses
            ]

    @staticmethod
    def _serialize_course_summary(
        course: HatchCourse, *, scan_lesson_completeness: bool = True
    ) -> dict:
        """Lightweight serialization: module ids + titles for library / admin lists."""
        from app.features.hatch_courses.content_completion import module_needs_lessons_for_library

        mods = sorted(
            getattr(course, "modules", None) or [], key=lambda m: (m.order_index or 0, str(m.id))
        )
        module_outline = []
        stale_count = 0
        incomplete_count = 0
        for m in mods:
            meta = getattr(m, "module_metadata", None) or {}
            dna_stale = isinstance(meta, dict) and meta.get("dna_stale") is True
            if dna_stale:
                stale_count += 1
            if scan_lesson_completeness and module_needs_lessons_for_library(m):
                incomplete_count += 1
            module_outline.append(
                {
                    "id": str(m.id),
                    "title": display_hatch_title(m.title or "Untitled module")[:255],
                    "dna_stale": dna_stale,
                }
            )
        desc = display_hatch_description((course.description or "").strip())
        desc = (desc or "").strip()
        la = (getattr(course, "library_audience", None) or "").strip() or None
        return {
            "id": str(course.id),
            "title": display_hatch_title(course.title),
            "description": desc[:2000] if desc else "",
            "library_audience": la,
            "module_ids": [x["id"] for x in module_outline],
            "modules": module_outline,
            "dna_stale": stale_count > 0,
            "stale_module_count": stale_count,
            "incomplete_module_count": incomplete_count,
            "status": course.status,
            "version": course.version,
            "created_at": course.created_at.isoformat() if course.created_at else "",
            "updated_at": course.updated_at.isoformat() if course.updated_at else "",
        }

    def update_course(self, course_id: UUID, organization_id: UUID, data: dict) -> dict:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            for key, value in data.items():
                if value is not None and hasattr(course, key):
                    setattr(course, key, value)
            db.flush()
            return self._serialize_course(course)

    def restore_course_to_draft(self, course_id: UUID, organization_id: UUID) -> dict:
        """Restore an archived course as an editable draft."""
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")
            if course.status != "archived":
                raise ValueError("Only archived courses can be restored")

            course.status = "draft"
            course.published_at = None
            db.flush()
            return self._serialize_course(course)

    def delete_course(self, course_id: UUID, organization_id: UUID) -> None:
        """Delete a draft or archived course. Published courses cannot be deleted."""
        with get_db_session() as db:
            row = (
                db.query(HatchCourse.id, HatchCourse.status)
                .filter(
                    HatchCourse.id == course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .first()
            )
            if not row:
                raise ValueError("Course not found")
            if row.status == "published":
                raise ValueError("Cannot delete a published course")

            # Library course generation jobs reference course_id with ON DELETE CASCADE.
            # Do not load/update job rows here: a bulk course DELETE removes those rows, and
            # flushing dirty job instances afterward raises StaleDataError (0 rows matched).

            # SQL DELETE + DB FK cascades — avoids ORM loading every module/block.
            deleted = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.id == course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .delete(synchronize_session=False)
            )
            if not deleted:
                raise ValueError("Course not found")
            db.flush()

    def publish_course(self, course_id: UUID, organization_id: UUID) -> dict:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")
            if course.status == "published":
                raise ValueError("Course is already published")

            # Module readiness requires every planned lesson to have content.
            from app.features.hatch_courses.content_completion import module_has_complete_content
            from app.features.hatch_learning.scoring import feasibility_error, question_count
            from app.llm_guardrails.grounding import grounding_error
            from app.llm_guardrails.transcript_guard import raw_transcript_error

            for module in course.modules:
                if not module_has_complete_content(db, module):
                    raise ValueError(
                        f"Module '{module.title}' is not ready — every lesson must have content "
                        "before publishing the course."
                    )
                if normalize_hatch_module_status(module.status) != "ready":
                    raise ValueError(
                        f"Module '{module.title}' is still in draft. "
                        "Mark all modules ready before publishing the course."
                    )
                if module.has_assessment_quiz:
                    problem = feasibility_error(question_count(module.assessment_quiz_config))
                    if problem:
                        raise ValueError(f"Module '{module.title}': {problem}")
                for block in module.content_blocks or []:
                    blocked = grounding_error(block) or raw_transcript_error(
                        getattr(block, "content", None)
                    )
                    if blocked:
                        raise ValueError(f"Module '{module.title}': {blocked}")

            # Archive existing published courses
            existing_published = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.organization_id == course.organization_id,
                    HatchCourse.status == "published",
                    HatchCourse.id != course.id,
                )
                .all()
            )
            for old_course in existing_published:
                old_course.status = "archived"

            course.status = "published"
            course.published_at = datetime.utcnow()

            # Update hatch_config.curriculum_generated
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == course.organization_id)
                .first()
            )
            if config:
                config.curriculum_generated = True
                if config.setup_checklist_progress:
                    progress = dict(config.setup_checklist_progress)
                    progress["generate_curriculum"] = True
                    config.setup_checklist_progress = progress

            # Auto-enroll users who need Hatch training (insert or reactivate graduated).
            from app.features.hatch_learning.data import HatchLearningData

            learning = HatchLearningData(db)
            users_needing_hatch = (
                db.query(Profile)
                .filter(
                    Profile.organization_id == course.organization_id,
                    Profile.hatch_required == True,
                )
                .all()
            )

            enrolled_count = 0
            for user in users_needing_hatch:
                existing = learning.get_any_enrollment_for_course(str(user.id), course.id)
                already_active = bool(
                    existing and existing.status in ("enrolled", "in_progress", "completed")
                )
                enrollment = learning.ensure_enrollment_for_course(
                    str(user.id),
                    course.id,
                    course.organization_id,
                    reactivate=True,
                )
                if not enrollment or already_active:
                    continue
                enrolled_count += 1
                try:
                    from hatch.notifications.rep_inbox import notify_rep_course_enrolled

                    notify_rep_course_enrolled(
                        db,
                        rep_profile=user,
                        course_id=str(course.id),
                        course_name=course.title or "Course",
                        action_url="/library",
                    )
                except Exception:
                    logger.exception(
                        "Failed publish auto-enroll notification user=%s course=%s",
                        user.id,
                        course.id,
                    )

            for module in course.modules:
                if getattr(module, "archetype", None) == "arena":
                    continue
                module.module_metadata = ensure_end_of_module_voice_practice(
                    getattr(module, "module_metadata", None) or {},
                    module_title=module.title or "Module",
                )

            self._log_audit(
                db,
                actor_profile_id=course.created_by,
                action="course_published",
                target_profile_id=None,
                metadata_={
                    "title": course.title,
                    "version": course.version,
                    "enrolled_users": enrolled_count,
                    "course_id": str(course.id),
                },
            )

            db.flush()

            logger.info(f"Course {course.id} published. Auto-enrolled {enrolled_count} users.")

            result = {
                "course_id": str(course.id),
                "version": course.version,
                "published_at": course.published_at.isoformat(),
                "curriculum_generated": True,
                "enrolled_users": enrolled_count,
                "message": f"Course published successfully. {enrolled_count} user(s) enrolled.",
            }
            course_created_by = course.created_by
            course_title = course.title or "Course"

        try:
            from app.features.work_board.service import WorkBoardService

            WorkBoardService().ensure_course_unassigned_item(
                organization_id=organization_id,
                course_id=course_id,
                course_title=course_title,
                enrolled_count=enrolled_count,
                admin_id=course_created_by,
            )
        except Exception:
            logger.exception("Work Board course_unassigned sync failed for course=%s", course_id)

        return result

    # ------------------------------------------------------------------
    # Module CRUD
    # ------------------------------------------------------------------

    def add_module(self, course_id: UUID, organization_id: UUID, data: dict) -> dict:
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            if data.get("order_index") is None:
                max_order = (
                    db.query(func.max(HatchModule.order_index))
                    .filter(HatchModule.course_id == course_id)
                    .scalar()
                )
                data["order_index"] = (max_order or 0) + 1
            else:
                # Client may request an order_index that already exists (e.g. insert between
                # consecutive indices). Bump existing rows at or after this slot so ordering
                # stays unique and the new module lands in the intended position.
                insert_at = int(data["order_index"])
                to_shift = (
                    db.query(HatchModule)
                    .filter(
                        HatchModule.course_id == course_id,
                        HatchModule.order_index >= insert_at,
                    )
                    .order_by(HatchModule.order_index.desc())
                    .all()
                )
                for m in to_shift:
                    m.order_index = m.order_index + 1

            row = dict(data)
            title = str(row.get("title") or "Module").strip() or "Module"
            archetype = row.get("archetype")
            raw_meta = row.get("module_metadata")
            meta = attach_admin_authored_metadata(
                raw_meta if isinstance(raw_meta, dict) else {},
                description=str(row.get("description") or ""),
            )
            if archetype != "arena":
                row["module_metadata"] = ensure_end_of_module_voice_practice(
                    meta,
                    module_title=title,
                )
            else:
                row["module_metadata"] = meta

            module = HatchModule(course_id=course_id, **row)
            db.add(module)
            db.flush()

            module = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.id == module.id)
                .first()
            )
            return self._serialize_module(module)

    def update_module(
        self, course_id: UUID, module_id: UUID, organization_id: UUID, data: dict
    ) -> dict:
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            module = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.id == module_id)
                .first()
            )
            if not module or module.course_id != course_id:
                raise ValueError("Module not found")

            patch = dict(data)
            meta_in = patch.pop("module_metadata", None)

            # Do not allow marking Ready until every planned lesson has content.
            if patch.get("status") is not None:
                from app.features.hatch_courses.content_completion import (
                    module_has_complete_content,
                )
                from app.features.hatch_courses.module_status import normalize_hatch_module_status

                if normalize_hatch_module_status(patch.get("status")) == "ready":
                    if not module_has_complete_content(db, module):
                        raise ValueError(
                            "Module cannot be marked ready until every lesson has content."
                        )

            for key, value in patch.items():
                if value is not None and hasattr(module, key):
                    setattr(module, key, value)
            if meta_in is not None:
                base = (
                    dict(module.module_metadata or {})
                    if isinstance(module.module_metadata, dict)
                    else {}
                )
                inc = meta_in if isinstance(meta_in, dict) else {}
                combined = {**base, **inc}
                if getattr(module, "archetype", None) != "arena":
                    combined = ensure_end_of_module_voice_practice(
                        combined, module_title=module.title or "Module"
                    )
                module.module_metadata = combined
            db.flush()
            return self._serialize_module(module)

    def delete_module(self, course_id: UUID, module_id: UUID, organization_id: UUID) -> None:
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
            if not module or module.course_id != course_id:
                raise ValueError("Module not found")

            db.delete(module)
            db.flush()

    def reorder_modules(
        self, course_id: UUID, organization_id: UUID, order_items: List[dict]
    ) -> int:
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            modules = db.query(HatchModule).filter(HatchModule.course_id == course_id).all()
            module_map = {str(m.id): m for m in modules}
            for item in order_items:
                module = module_map.get(item["id"])
                if module:
                    module.order_index = item["order_index"]
            db.flush()
            return len(order_items)

    # ------------------------------------------------------------------
    # Content Block CRUD
    # ------------------------------------------------------------------

    def add_content_block(self, module_id: UUID, data: dict) -> dict:
        with get_db_session() as db:
            module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
            if not module:
                raise ValueError("Module not found")

            if data.get("order_index") is None:
                max_order = (
                    db.query(func.max(HatchModuleContentBlock.order_index))
                    .filter(HatchModuleContentBlock.module_id == module_id)
                    .scalar()
                )
                data["order_index"] = (max_order or 0) + 1

            content = data.get("content")
            if not isinstance(content, dict):
                content = {}
            if len(content) == 0:
                bt = data.get("block_type")
                if isinstance(bt, str):
                    from app.features.hatch_courses.block_registry import (
                        default_content_for_block_type,
                    )

                    starter = default_content_for_block_type(bt)
                    if starter:
                        content = starter
            data = {**data, "content": content}
            if "title" in data:
                data["title"] = clamp_hatch_block_title(data.get("title"))

            block = HatchModuleContentBlock(module_id=module_id, **data)
            db.add(block)
            db.flush()
            return self._serialize_block(block)

    def update_content_block(self, module_id: UUID, block_id: UUID, data: dict) -> dict:
        with get_db_session() as db:
            block = (
                db.query(HatchModuleContentBlock)
                .filter(HatchModuleContentBlock.id == block_id)
                .first()
            )
            if not block or block.module_id != module_id:
                raise ValueError("Block not found")

            for key, value in data.items():
                if value is not None and hasattr(block, key):
                    if key == "title":
                        value = clamp_hatch_block_title(value)  # type: ignore[arg-type]
                    setattr(block, key, value)
            db.flush()
            return self._serialize_block(block)

    def delete_content_block(self, module_id: UUID, block_id: UUID) -> None:
        with get_db_session() as db:
            block = (
                db.query(HatchModuleContentBlock)
                .filter(HatchModuleContentBlock.id == block_id)
                .first()
            )
            if not block or block.module_id != module_id:
                raise ValueError("Block not found")

            db.delete(block)
            db.flush()

    def reorder_blocks(self, module_id: UUID, order_items: List[dict]) -> int:
        with get_db_session() as db:
            module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
            if not module:
                raise ValueError("Module not found")

            blocks = (
                db.query(HatchModuleContentBlock)
                .filter(HatchModuleContentBlock.module_id == module_id)
                .all()
            )
            block_map = {str(b.id): b for b in blocks}
            for item in order_items:
                block = block_map.get(item["id"])
                if block:
                    block.order_index = item["order_index"]
            db.flush()
            return len(order_items)

    # ------------------------------------------------------------------
    # Module Snapshots (Version History)
    # ------------------------------------------------------------------

    def create_snapshot(self, module_id: UUID, trigger: str, label: Optional[str] = None) -> dict:
        """Create a snapshot of the current module state (metadata + content blocks)."""
        with get_db_session() as db:
            module = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.id == module_id)
                .first()
            )
            if not module:
                raise ValueError("Module not found")

            max_version = (
                db.query(func.max(HatchModuleSnapshot.version_number))
                .filter(HatchModuleSnapshot.module_id == module_id)
                .scalar()
            )
            version_number = (max_version or 0) + 1

            module_data = {
                "title": module.title,
                "description": module.description,
                "order_index": module.order_index,
                "is_required": module.is_required if module.is_required is not None else True,
                "has_milestone_call": (
                    module.has_milestone_call if module.has_milestone_call is not None else False
                ),
                "has_assessment_quiz": (
                    module.has_assessment_quiz if module.has_assessment_quiz is not None else False
                ),
                "milestone_call_config": module.milestone_call_config,
                "assessment_quiz_config": module.assessment_quiz_config,
                "status": normalize_hatch_module_status(module.status),
            }
            content_blocks_data = [
                {
                    "block_type": b.block_type,
                    "order_index": b.order_index,
                    "content": b.content,
                }
                for b in sorted(module.content_blocks or [], key=lambda b: b.order_index)
            ]

            snapshot = HatchModuleSnapshot(
                module_id=module_id,
                version_number=version_number,
                trigger=trigger,
                label=label,
                module_data=module_data,
                content_blocks_data=content_blocks_data,
            )
            db.add(snapshot)

            all_snapshots = (
                db.query(HatchModuleSnapshot)
                .filter(HatchModuleSnapshot.module_id == module_id)
                .order_by(HatchModuleSnapshot.version_number.desc())
                .all()
            )
            if len(all_snapshots) >= 20:
                for old in all_snapshots[19:]:
                    db.delete(old)

            db.flush()
            return self._serialize_snapshot(snapshot)

    def list_snapshots(self, module_id: UUID) -> List[dict]:
        """Return all snapshots for a module, newest first."""
        with get_db_session() as db:
            snapshots = (
                db.query(HatchModuleSnapshot)
                .filter(HatchModuleSnapshot.module_id == module_id)
                .order_by(HatchModuleSnapshot.version_number.desc())
                .all()
            )
            return [self._serialize_snapshot(s) for s in snapshots]

    def restore_snapshot(
        self, course_id: UUID, module_id: UUID, snapshot_id: UUID, organization_id: UUID
    ) -> dict:
        """Restore a module to a previous snapshot state."""
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            module = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.id == module_id, HatchModule.course_id == course_id)
                .first()
            )
            if not module:
                raise ValueError("Module not found")

            snapshot = (
                db.query(HatchModuleSnapshot)
                .filter(
                    HatchModuleSnapshot.id == snapshot_id,
                    HatchModuleSnapshot.module_id == module_id,
                )
                .first()
            )
            if not snapshot:
                raise ValueError("Snapshot not found")

            max_version = (
                db.query(func.max(HatchModuleSnapshot.version_number))
                .filter(HatchModuleSnapshot.module_id == module_id)
                .scalar()
            )
            pre_restore = HatchModuleSnapshot(
                module_id=module_id,
                version_number=(max_version or 0) + 1,
                trigger="pre_restore",
                label=f"Before restoring to v{snapshot.version_number}",
                module_data={
                    "title": module.title,
                    "description": module.description,
                    "order_index": module.order_index,
                    "is_required": module.is_required if module.is_required is not None else True,
                    "has_milestone_call": (
                        module.has_milestone_call
                        if module.has_milestone_call is not None
                        else False
                    ),
                    "has_assessment_quiz": (
                        module.has_assessment_quiz
                        if module.has_assessment_quiz is not None
                        else False
                    ),
                    "milestone_call_config": module.milestone_call_config,
                    "assessment_quiz_config": module.assessment_quiz_config,
                    "status": normalize_hatch_module_status(module.status),
                },
                content_blocks_data=[
                    {
                        "block_type": b.block_type,
                        "order_index": b.order_index,
                        "content": b.content,
                    }
                    for b in sorted(module.content_blocks or [], key=lambda b: b.order_index)
                ],
            )
            db.add(pre_restore)

            module_data = snapshot.module_data
            module.title = module_data.get("title") or module.title
            module.description = (
                module_data.get("description")
                if module_data.get("description") is not None
                else module.description
            )
            module.order_index = (
                module_data.get("order_index")
                if module_data.get("order_index") is not None
                else module.order_index
            )
            module.is_required = (
                module_data.get("is_required")
                if module_data.get("is_required") is not None
                else True
            )
            module.has_milestone_call = (
                module_data.get("has_milestone_call")
                if module_data.get("has_milestone_call") is not None
                else False
            )
            module.has_assessment_quiz = (
                module_data.get("has_assessment_quiz")
                if module_data.get("has_assessment_quiz") is not None
                else False
            )
            module.milestone_call_config = module_data.get("milestone_call_config")
            module.assessment_quiz_config = module_data.get("assessment_quiz_config")
            module.status = normalize_hatch_module_status(module_data.get("status"))

            for block in list(module.content_blocks or []):
                db.delete(block)
            db.flush()

            for block_data in snapshot.content_blocks_data or []:
                new_block = HatchModuleContentBlock(
                    module_id=module_id,
                    block_type=block_data["block_type"],
                    order_index=block_data["order_index"],
                    content=block_data.get("content", {}),
                )
                db.add(new_block)

            db.flush()

            db.refresh(module)
            return self._serialize_module(module)

    @staticmethod
    def _serialize_snapshot(snapshot: HatchModuleSnapshot) -> dict:
        return {
            "id": str(snapshot.id),
            "module_id": str(snapshot.module_id),
            "version_number": snapshot.version_number,
            "trigger": snapshot.trigger,
            "label": snapshot.label,
            "module_data": snapshot.module_data,
            "content_blocks_data": snapshot.content_blocks_data,
            "created_at": snapshot.created_at.isoformat() if snapshot.created_at else "",
        }

    # ------------------------------------------------------------------
    # Conversation CRUD
    # ------------------------------------------------------------------

    def get_creation_conversation(self, course_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            convo = (
                db.query(HatchCourseConversation)
                .filter(
                    HatchCourseConversation.course_id == course_id,
                    HatchCourseConversation.conversation_type == "creation",
                )
                .first()
            )
            if not convo:
                return None
            return {
                "id": str(convo.id),
                "course_id": str(convo.course_id),
                "conversation_type": convo.conversation_type,
                "messages": convo.messages or [],
            }

    def append_message(
        self, course_id: UUID, conversation_type: str, role: str, content: str
    ) -> None:
        with get_db_session() as db:
            convo = (
                db.query(HatchCourseConversation)
                .filter(
                    HatchCourseConversation.course_id == course_id,
                    HatchCourseConversation.conversation_type == conversation_type,
                )
                .first()
            )
            if not convo:
                convo = HatchCourseConversation(
                    course_id=course_id,
                    conversation_type=conversation_type,
                    messages=[],
                )
                db.add(convo)
                db.flush()

            messages = list(convo.messages or [])
            messages.append(
                {
                    "role": role,
                    "content": content,
                    "timestamp": datetime.utcnow().isoformat(),
                }
            )
            convo.messages = messages
            db.flush()

    # ------------------------------------------------------------------
    # Scaffolding helpers
    # ------------------------------------------------------------------

    def create_modules_from_scaffolding(
        self, course_id: UUID, organization_id: UUID, scaffolding: dict
    ) -> dict:
        """Create module records from AI-generated scaffolding.

        This method is idempotent: it deletes any existing modules before creating
        new ones. Wrapped in try/except to ensure transactional behavior.
        """
        with get_db_session() as db:
            try:
                course = (
                    db.query(HatchCourse)
                    .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                    .filter(HatchCourse.id == course_id)
                    .first()
                )
                if not course:
                    raise ValueError("Course not found")
                if course.organization_id != organization_id:
                    raise PermissionError("Course does not belong to this organization")

                # Delete existing modules (idempotent - allows re-running scaffolding)
                for existing_module in list(course.modules):
                    db.delete(existing_module)
                db.flush()

                # Preserve admin-facing titles (wizard name). Only fill empty/untitled rows.
                existing_title = (course.title or "").strip()
                scaffold_title = str(scaffolding.get("title") or "").strip()[:255]
                if (
                    not existing_title or existing_title.lower() in ("untitled course", "untitled")
                ) and scaffold_title:
                    course.title = scaffold_title
                if scaffolding.get("description") is not None:
                    # Keep existing description when scaffolding has none.
                    desc = scaffolding.get("description") or ""
                    if desc or not (course.description or "").strip():
                        course.description = desc

                from app.features.hatch_courses.course_pedagogy import (
                    build_module_block_flow,
                    lesson_titles_from_module,
                    pedagogy_module_metadata,
                    pick_module_activity,
                )

                admin_brief = str(scaffolding.get("admin_brief") or "")[:12000]
                difficulty = str(scaffolding.get("difficulty") or "standard")[:32]
                expectations = str(scaffolding.get("expectations") or "")[:4000]

                course_is_new_hire = (
                    str(getattr(course, "library_audience", None) or "").strip() == "new_hire"
                )

                for idx, mod_data in enumerate(scaffolding.get("modules", [])):
                    block_flow = mod_data.get("content_types")
                    if block_flow is not None and not isinstance(block_flow, list):
                        block_flow = None
                    archetype = mod_data.get("archetype")
                    meta_shell: dict = {}
                    if course_is_new_hire:
                        meta_shell["library_audience"] = "new_hire"
                        meta_shell["new_hire_module_order"] = int(
                            mod_data.get("order_index") or idx + 1
                        )
                    mod_title = str(mod_data["title"])[:255]
                    lesson_topics = lesson_titles_from_module(mod_data)
                    if not lesson_topics:
                        lesson_topics = [
                            f"Foundations — {mod_title}",
                            f"Application — {mod_title}",
                            f"Readiness — {mod_title}",
                        ]
                    if archetype != "arena":
                        from app.features.company_dna.company_overview_module import (
                            is_company_overview_module,
                        )

                        if is_company_overview_module(mod_title):
                            meta_shell["end_of_module_practice"] = {"enabled": False}
                            meta_shell["company_dna_module"] = True
                        else:
                            meta_shell = ensure_end_of_module_voice_practice(
                                {},
                                module_title=mod_title,
                            )
                        if not block_flow or "module_assessment" not in (block_flow or []):
                            block_flow = build_module_block_flow(
                                len(lesson_topics),
                                activity=pick_module_activity(mod_title),
                                module_title=mod_title,
                            )
                        meta_shell.update(
                            pedagogy_module_metadata(
                                creation_brief=admin_brief,
                                lesson_topics=lesson_topics,
                                difficulty=difficulty,
                                expectations=expectations,
                            )
                        )
                    module = HatchModule(
                        course_id=course.id,
                        title=mod_data["title"],
                        description=mod_data.get("description", ""),
                        order_index=idx + 1,
                        is_required=True,
                        has_milestone_call=mod_data.get("has_milestone_call", False),
                        has_assessment_quiz=mod_data.get("has_assessment_quiz", False),
                        block_flow=block_flow,
                        archetype=archetype,
                        status="draft",
                        module_metadata=meta_shell,
                    )
                    db.add(module)

                # Mark curriculum as generated so checklist step completes
                config = (
                    db.query(HatchConfig)
                    .filter(HatchConfig.organization_id == organization_id)
                    .first()
                )
                if config:
                    config.curriculum_generated = True

                self._log_audit(
                    db,
                    actor_profile_id=course.created_by,
                    action="scaffolding_approved",
                    target_profile_id=None,
                    metadata_={
                        "title": scaffolding["title"],
                        "module_count": len(scaffolding.get("modules", [])),
                        "course_id": str(course.id),
                    },
                )

                db.flush()
                db.expire_all()
                logger.info(
                    f"[Scaffolding] Before re-fetch: course.modules count = {len(course.modules)}"
                )

                # THE FIX: Re-fetch the course with a fresh query so that
                # course.modules reflects the newly inserted modules, not the
                # stale in-memory collection from before the delete/add cycle.
                # Without this, _serialize_course returns modules: [] because
                # SQLAlchemy's identity map still holds the deleted module objects.
                course = (
                    db.query(HatchCourse)
                    .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                    .filter(HatchCourse.id == course_id)
                    .first()
                )
                logger.info(
                    f"[Scaffolding] After re-fetch: course.modules count = {len(course.modules)}"
                )

                logger.info(
                    f"create_modules_from_scaffolding: course {course_id} now has "
                    f"{len(course.modules)} modules after re-fetch"
                )

                try:
                    from app.enterprise.lineage import ARTIFACT_COURSE, record_from_company_dna

                    record_from_company_dna(
                        db,
                        organization_id=organization_id,
                        artifact_kind=ARTIFACT_COURSE,
                        artifact_id=course_id,
                    )
                except Exception:
                    logger.warning("course lineage skipped course=%s", course_id, exc_info=True)

                return self._serialize_course(course)

            except (ValueError, PermissionError):
                raise
            except Exception as e:
                logger.error(f"Failed to create modules from scaffolding: {e}")
                db.rollback()
                raise ValueError(f"Failed to create course structure: {str(e)}")

    # ------------------------------------------------------------------
    # Audit logging helper
    # ------------------------------------------------------------------

    @staticmethod
    def _log_audit(
        db,
        actor_profile_id: UUID,
        action: str,
        target_profile_id: UUID = None,
        metadata_: dict = None,
    ) -> None:
        """Log an action to the audit_logs table."""
        try:
            log = AuditLog(
                actor_profile_id=actor_profile_id,
                action=action,
                target_profile_id=target_profile_id,
                metadata_=metadata_ or {},
            )
            db.add(log)
        except Exception as e:
            logger.warning(f"Failed to create audit log: {e}")

    # ------------------------------------------------------------------
    # Serialization helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _serialize_course(course: HatchCourse) -> dict:
        from app.features.hatch_courses.content_completion import module_needs_lessons_for_library

        mods = sorted(course.modules, key=lambda m: m.order_index)
        incomplete_count = sum(1 for m in mods if module_needs_lessons_for_library(m))
        return {
            "id": str(course.id),
            "organization_id": str(course.organization_id),
            "title": display_hatch_title(course.title),
            "description": display_hatch_description(course.description),
            "library_audience": getattr(course, "library_audience", None) or None,
            "status": course.status,
            "version": course.version,
            "created_by": str(course.created_by) if course.created_by else "",
            "published_at": (course.published_at.isoformat() if course.published_at else None),
            "incomplete_module_count": incomplete_count,
            "blueprint": getattr(course, "blueprint", None),
            "blueprint_status": getattr(course, "blueprint_status", None),
            "modules": [HatchCourseService._serialize_module(m) for m in mods],
            "created_at": course.created_at.isoformat() if course.created_at else "",
            "updated_at": course.updated_at.isoformat() if course.updated_at else "",
        }

    @staticmethod
    def _serialize_module(module: HatchModule) -> dict:
        meta = getattr(module, "module_metadata", None) or {}
        meta_dict = meta if isinstance(meta, dict) else {}
        dna_stale = bool(meta_dict.get("dna_stale"))
        built_from = meta_dict.get("dna_context_at")
        return {
            "id": str(module.id),
            "course_id": str(module.course_id),
            "title": display_hatch_title(module.title),
            "description": display_hatch_description(module.description),
            "order_index": module.order_index,
            "is_required": module.is_required,
            "has_milestone_call": module.has_milestone_call,
            "has_assessment_quiz": module.has_assessment_quiz,
            "block_flow": getattr(module, "block_flow", None),
            "archetype": getattr(module, "archetype", None),
            "milestone_call_config": display_hatch_json(module.milestone_call_config),
            "assessment_quiz_config": display_hatch_json(module.assessment_quiz_config),
            "module_metadata": display_hatch_json(meta_dict) if meta_dict else meta_dict,
            "dna_stale": dna_stale,
            "built_from_dna_at": built_from,
            "status": HatchCourseService._effective_module_status(module),
            "needs_lessons": HatchCourseService._module_needs_lessons_for_library(module),
            "content_blocks": (
                [
                    HatchCourseService._serialize_block(b)
                    for b in sorted(module.content_blocks, key=lambda b: b.order_index)
                ]
                if module.content_blocks
                else []
            ),
            "created_at": module.created_at.isoformat() if module.created_at else "",
            "updated_at": module.updated_at.isoformat() if module.updated_at else "",
        }

    @staticmethod
    def _module_needs_lessons_for_library(module: HatchModule) -> bool:
        from app.features.hatch_courses.content_completion import module_needs_lessons_for_library

        return module_needs_lessons_for_library(module)

    @staticmethod
    def _module_has_lesson_content(module: HatchModule) -> bool:
        from app.features.hatch_courses.content_completion import (
            module_blocks_have_complete_content,
            resolve_block_flow_for_module,
        )

        blocks = list(getattr(module, "content_blocks", None) or [])
        flow = resolve_block_flow_for_module(module)
        return module_blocks_have_complete_content(blocks, flow)

    @staticmethod
    def _effective_module_status(module: HatchModule) -> str:
        """Ready only when every lesson has real content — demote stale Ready flags."""
        status = normalize_hatch_module_status(module.status)
        if status != "ready":
            return status
        if HatchCourseService._module_has_lesson_content(module):
            return "ready"
        return "draft"

    @staticmethod
    def _serialize_block(block: HatchModuleContentBlock) -> dict:
        content = block.content
        block_type = block.block_type or ""
        if block_type.startswith("activity_"):
            from app.features.hatch_courses.activity_payload_coerce import coerce_activity_payload

            content = coerce_activity_payload(block_type, content or {})
        content = display_hatch_json(content)
        return {
            "id": str(block.id),
            "module_id": str(block.module_id),
            "block_type": block.block_type,
            "order_index": block.order_index,
            "title": display_hatch_title(block.title) if getattr(block, "title", None) else None,
            "content": content,
            "lesson_key": getattr(block, "lesson_key", None),
            "lesson_title": getattr(block, "lesson_title", None),
            "created_at": block.created_at.isoformat() if block.created_at else "",
            "updated_at": block.updated_at.isoformat() if block.updated_at else "",
        }
