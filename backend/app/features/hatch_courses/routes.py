"""
Hatch Courses Routes - Endpoints for course creation, module CRUD,
AI wizard, content generation, and publishing
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user

from .schemas import (
    AiEditRequest,
    AiEditResponse,
    ApproveScaffoldingRequest,
    BlockReorderRequest,
    ContentBlockCreate,
    ContentBlockResponse,
    ContentBlockUpdate,
    CourseCreate,
    CourseResponse,
    CourseUpdate,
    GenerateContentRequest,
    GenerateContentResponse,
    ModuleCreate,
    ModuleReorderRequest,
    ModuleResponse,
    ModuleUpdate,
    PublishResponse,
    ScaffoldingResponse,
    WizardAnswerRequest,
)
from .service import HatchCourseService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_org_id(user):
    """Extract org_id and user_id from authenticated user. Raises if not owner/admin."""
    service = HatchCourseService()
    profile = service.require_owner_or_admin(str(user.id))
    return profile.organization_id, UUID(str(user.id))


# ============================================================
# Course endpoints
# ============================================================


@router.post("/create", response_model=CourseResponse)
async def create_course(
    payload: CourseCreate,
    user=Depends(get_current_user),
):
    """Create a new draft course and initialize the creation conversation."""
    try:
        org_id, user_id = _get_org_id(user)
        service = HatchCourseService()
        course = service.create_course(
            organization_id=org_id,
            created_by=user_id,
            title=payload.title or "Untitled Course",
            description=payload.description,
        )
        return course
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# IMPORTANT: /active must be defined BEFORE /{course_id} to avoid path conflicts
@router.get("/active", response_model=CourseResponse)
async def get_active_course(
    user=Depends(get_current_user),
):
    """Get the active published course for the organization."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_active_course(org_id)
        if not course:
            raise HTTPException(status_code=404, detail="No active course found")
        return course
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/draft", response_model=CourseResponse)
async def get_draft_course(
    user=Depends(get_current_user),
):
    """Get the latest draft course for the organization."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_draft_course(org_id)
        if not course:
            raise HTTPException(status_code=404, detail="No draft course found")
        return course
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{course_id}", response_model=CourseResponse)
async def get_course(
    course_id: str,
    user=Depends(get_current_user),
):
    """Get full course with modules and content blocks."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        return course
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}", response_model=CourseResponse)
async def update_course(
    course_id: str,
    payload: CourseUpdate,
    user=Depends(get_current_user),
):
    """Update course metadata (title, description)."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.update_course(
            UUID(course_id), org_id, payload.model_dump(exclude_none=True)
        )
        return course
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{course_id}/publish", response_model=PublishResponse)
async def publish_course(
    course_id: str,
    user=Depends(get_current_user),
):
    """Publish the course. Archives any previously published version."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        result = service.publish_course(UUID(course_id), org_id)
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Wizard endpoints
# ============================================================


@router.post("/{course_id}/wizard/next")
async def wizard_next(
    course_id: str,
    payload: WizardAnswerRequest,
    user=Depends(get_current_user),
):
    """Submit answer to current wizard question, get next question or scaffolding."""
    try:
        org_id, _ = _get_org_id(user)
        # Verify course belongs to org
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), org_id)
        result = await agent.process_answer(payload.answer)
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Wizard next failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/wizard/generate-scaffolding", response_model=ScaffoldingResponse)
async def generate_scaffolding(
    course_id: str,
    user=Depends(get_current_user),
):
    """Force generate scaffolding from the current wizard conversation."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), org_id)
        result = await agent.generate_scaffolding()
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Generate scaffolding failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/approve-scaffolding", response_model=CourseResponse)
async def approve_scaffolding(
    course_id: str,
    payload: ApproveScaffoldingRequest = None,
    user=Depends(get_current_user),
):
    """Approve scaffolding and create module records from it."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), org_id)
        scaffolding = agent.get_latest_scaffolding()
        if not scaffolding:
            raise HTTPException(
                status_code=400,
                detail="No scaffolding found. Complete the wizard first.",
            )

        # Apply optional overrides
        if payload and payload.title:
            scaffolding["title"] = payload.title
        if payload and payload.description:
            scaffolding["description"] = payload.description

        result = service.create_modules_from_scaffolding(
            UUID(course_id), org_id, scaffolding
        )
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Content generation
# ============================================================


@router.post("/{course_id}/generate-content", response_model=GenerateContentResponse)
async def generate_content(
    course_id: str,
    payload: GenerateContentRequest = None,
    user=Depends(get_current_user),
):
    """Generate AI content for modules (all or specific module)."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_content_generator import ContentGenerator

        generator = ContentGenerator(UUID(course_id), org_id)

        module_id = None
        if payload and payload.module_id:
            module_id = UUID(payload.module_id)

        result = await generator.generate_content(module_id=module_id)
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Content generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


# ============================================================
# Module CRUD
# ============================================================


@router.post("/{course_id}/modules", response_model=ModuleResponse)
async def add_module(
    course_id: str,
    payload: ModuleCreate,
    user=Depends(get_current_user),
):
    """Add a new module to the course."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        module = service.add_module(
            UUID(course_id), org_id, payload.model_dump(exclude_none=True)
        )
        return module
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}/modules/{module_id}", response_model=ModuleResponse)
async def update_module(
    course_id: str,
    module_id: str,
    payload: ModuleUpdate,
    user=Depends(get_current_user),
):
    """Update a module's metadata and config."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        module = service.update_module(
            UUID(course_id),
            UUID(module_id),
            org_id,
            payload.model_dump(exclude_none=True),
        )
        return module
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{course_id}/modules/{module_id}")
async def delete_module(
    course_id: str,
    module_id: str,
    user=Depends(get_current_user),
):
    """Delete a module from the course."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        service.delete_module(UUID(course_id), UUID(module_id), org_id)
        return {"message": "Module deleted successfully"}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}/modules/reorder")
async def reorder_modules(
    course_id: str,
    payload: ModuleReorderRequest,
    user=Depends(get_current_user),
):
    """Reorder modules within a course."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        count = service.reorder_modules(
            UUID(course_id),
            org_id,
            [item.model_dump() for item in payload.modules],
        )
        return {"message": "Modules reordered", "count": count}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Content Block CRUD
# ============================================================


@router.post("/modules/{module_id}/blocks", response_model=ContentBlockResponse)
async def add_content_block(
    module_id: str,
    payload: ContentBlockCreate,
    user=Depends(get_current_user),
):
    """Add a content block to a module."""
    try:
        _get_org_id(user)  # Auth check
        service = HatchCourseService()
        block = service.add_content_block(
            UUID(module_id), payload.model_dump(exclude_none=True)
        )
        return block
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/modules/{module_id}/blocks/{block_id}", response_model=ContentBlockResponse)
async def update_content_block(
    module_id: str,
    block_id: str,
    payload: ContentBlockUpdate,
    user=Depends(get_current_user),
):
    """Update a content block."""
    try:
        _get_org_id(user)
        service = HatchCourseService()
        block = service.update_content_block(
            UUID(module_id),
            UUID(block_id),
            payload.model_dump(exclude_none=True),
        )
        return block
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/modules/{module_id}/blocks/{block_id}")
async def delete_content_block(
    module_id: str,
    block_id: str,
    user=Depends(get_current_user),
):
    """Delete a content block."""
    try:
        _get_org_id(user)
        service = HatchCourseService()
        service.delete_content_block(UUID(module_id), UUID(block_id))
        return {"message": "Block deleted successfully"}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/modules/{module_id}/blocks/reorder")
async def reorder_blocks(
    module_id: str,
    payload: BlockReorderRequest,
    user=Depends(get_current_user),
):
    """Reorder content blocks within a module."""
    try:
        _get_org_id(user)
        service = HatchCourseService()
        count = service.reorder_blocks(
            UUID(module_id),
            [item.model_dump() for item in payload.blocks],
        )
        return {"message": "Blocks reordered", "count": count}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# AI-assisted editing
# ============================================================


@router.post("/{course_id}/edit-with-ai", response_model=AiEditResponse)
async def edit_with_ai(
    course_id: str,
    payload: AiEditRequest,
    user=Depends(get_current_user),
):
    """Send a plain English edit instruction. AI applies changes to the course."""
    try:
        org_id, _ = _get_org_id(user)
        service = HatchCourseService()
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_edit_agent import EditAgent

        agent = EditAgent(UUID(course_id), org_id)
        result = await agent.process_instruction(payload.instruction)
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"AI edit failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI editing failed: {str(e)}")
