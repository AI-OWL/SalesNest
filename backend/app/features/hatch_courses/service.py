"""
Hatch Courses Service - Business logic for course, module, and content block CRUD.
Uses get_db_session() per method, matching HatchAdminService pattern.
"""

import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.models.hatch_config import HatchConfig
from app.models.hatch_course_conversations import HatchCourseConversation
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class HatchCourseService:
    # ------------------------------------------------------------------
    # Auth helpers
    # ------------------------------------------------------------------

    def require_owner_or_admin(self, user_id: str) -> Profile:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")
            if profile.role not in ("owner", "admin"):
                raise PermissionError("Only owners and admins can manage courses")
            if not profile.organization_id:
                raise ValueError("User has no organization")
            return profile

    def get_org_id(self, user_id: str) -> UUID:
        profile = self.require_owner_or_admin(user_id)
        return profile.organization_id

    # ------------------------------------------------------------------
    # Course CRUD
    # ------------------------------------------------------------------

    def create_course(
        self,
        organization_id: UUID,
        created_by: UUID,
        title: str = "Untitled Course",
        description: str = None,
    ) -> dict:
        with get_db_session() as db:
            course = HatchCourse(
                organization_id=organization_id,
                title=title,
                description=description,
                status="draft",
                version=1,
                created_by=created_by,
            )
            db.add(course)
            db.flush()

            # Create the creation conversation
            convo = HatchCourseConversation(
                course_id=course.id,
                conversation_type="creation",
                messages=[],
            )
            db.add(convo)
            db.flush()

            return self._serialize_course(course)

    def get_course(self, course_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                return None
            return self._serialize_course(course)

    def get_course_for_org(
        self, course_id: UUID, organization_id: UUID
    ) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                return None
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")
            return self._serialize_course(course)

    def get_active_course(self, organization_id: UUID) -> Optional[dict]:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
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
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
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

    def update_course(self, course_id: UUID, organization_id: UUID, data: dict) -> dict:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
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

    def publish_course(self, course_id: UUID, organization_id: UUID) -> dict:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")
            if course.status == "published":
                raise ValueError("Course is already published")

            # Validate all modules are ready
            for module in course.modules:
                if module.status == "draft":
                    raise ValueError(
                        f"Module '{module.title}' is still in draft. "
                        "Mark all modules as ready before publishing."
                    )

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

            db.flush()

            return {
                "course_id": str(course.id),
                "version": course.version,
                "published_at": course.published_at.isoformat(),
                "curriculum_generated": True,
                "message": "Course published successfully. New hires will see this curriculum.",
            }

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

            # Auto-assign order_index if not provided
            if data.get("order_index") is None:
                max_order = (
                    db.query(func.max(HatchModule.order_index))
                    .filter(HatchModule.course_id == course_id)
                    .scalar()
                )
                data["order_index"] = (max_order or 0) + 1

            module = HatchModule(course_id=course_id, **data)
            db.add(module)
            db.flush()

            # Re-fetch with content_blocks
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

            for key, value in data.items():
                if value is not None and hasattr(module, key):
                    setattr(module, key, value)
            db.flush()
            return self._serialize_module(module)

    def delete_module(
        self, course_id: UUID, module_id: UUID, organization_id: UUID
    ) -> None:
        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            module = (
                db.query(HatchModule).filter(HatchModule.id == module_id).first()
            )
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

            modules = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == course_id)
                .all()
            )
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
            module = (
                db.query(HatchModule).filter(HatchModule.id == module_id).first()
            )
            if not module:
                raise ValueError("Module not found")

            if data.get("order_index") is None:
                max_order = (
                    db.query(func.max(HatchModuleContentBlock.order_index))
                    .filter(HatchModuleContentBlock.module_id == module_id)
                    .scalar()
                )
                data["order_index"] = (max_order or 0) + 1

            block = HatchModuleContentBlock(module_id=module_id, **data)
            db.add(block)
            db.flush()
            return self._serialize_block(block)

    def update_content_block(
        self, module_id: UUID, block_id: UUID, data: dict
    ) -> dict:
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
            module = (
                db.query(HatchModule).filter(HatchModule.id == module_id).first()
            )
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

    def append_message(self, course_id: UUID, conversation_type: str, role: str, content: str) -> None:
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
        """Create module records from AI-generated scaffolding."""
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .options(
                    joinedload(HatchCourse.modules).joinedload(
                        HatchModule.content_blocks
                    )
                )
                .filter(HatchCourse.id == course_id)
                .first()
            )
            if not course:
                raise ValueError("Course not found")
            if course.organization_id != organization_id:
                raise PermissionError("Course does not belong to this organization")

            course.title = scaffolding["title"]
            course.description = scaffolding.get("description", "")

            for idx, mod_data in enumerate(scaffolding.get("modules", [])):
                module = HatchModule(
                    course_id=course.id,
                    title=mod_data["title"],
                    description=mod_data.get("description", ""),
                    order_index=idx + 1,
                    is_required=True,
                    has_milestone_call=mod_data.get("has_milestone_call", False),
                    has_assessment_quiz=mod_data.get("has_assessment_quiz", False),
                    status="draft",
                )
                db.add(module)

            db.flush()
            return self._serialize_course(course)

    # ------------------------------------------------------------------
    # Serialization helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _serialize_course(course: HatchCourse) -> dict:
        return {
            "id": str(course.id),
            "organization_id": str(course.organization_id),
            "title": course.title,
            "description": course.description,
            "status": course.status,
            "version": course.version,
            "created_by": str(course.created_by) if course.created_by else "",
            "published_at": course.published_at.isoformat()
            if course.published_at
            else None,
            "modules": [
                HatchCourseService._serialize_module(m)
                for m in sorted(course.modules, key=lambda m: m.order_index)
            ],
            "created_at": course.created_at.isoformat() if course.created_at else "",
            "updated_at": course.updated_at.isoformat() if course.updated_at else "",
        }

    @staticmethod
    def _serialize_module(module: HatchModule) -> dict:
        return {
            "id": str(module.id),
            "course_id": str(module.course_id),
            "title": module.title,
            "description": module.description,
            "order_index": module.order_index,
            "is_required": module.is_required,
            "has_milestone_call": module.has_milestone_call,
            "has_assessment_quiz": module.has_assessment_quiz,
            "milestone_call_config": module.milestone_call_config,
            "assessment_quiz_config": module.assessment_quiz_config,
            "status": module.status,
            "content_blocks": [
                HatchCourseService._serialize_block(b)
                for b in sorted(
                    module.content_blocks, key=lambda b: b.order_index
                )
            ]
            if module.content_blocks
            else [],
            "created_at": module.created_at.isoformat() if module.created_at else "",
            "updated_at": module.updated_at.isoformat() if module.updated_at else "",
        }

    @staticmethod
    def _serialize_block(block: HatchModuleContentBlock) -> dict:
        return {
            "id": str(block.id),
            "module_id": str(block.module_id),
            "block_type": block.block_type,
            "order_index": block.order_index,
            "content": block.content,
            "created_at": block.created_at.isoformat() if block.created_at else "",
            "updated_at": block.updated_at.isoformat() if block.updated_at else "",
        }
