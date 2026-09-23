from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.client import (
    ApproveOnboardingRequest,
    ApproveOnboardingResponse,
    BulkActionRequest,
    BulkActionResponse,
    ClientDetailResponse,
    ClientsListResponse,
    CreateClientRequest,
    CreateClientResponse,
    OnboardingGapPreviewOut,
    OnboardingSubmissionReviewPreviewOut,
    RetryEnrichmentResponse,
    SendInviteResponse,
    SendOnboardingGapEmailRequest,
    SendOnboardingGapEmailResponse,
    ToggleCredentialsRequest,
    UpdateClientRequest,
)
from app.features.platform_ops.services.clients import (
    approve_onboarding_submission,
    bulk_action,
    create_client,
    delete_client,
    get_client_detail,
    list_clients,
    preview_onboarding_gap_email,
    preview_onboarding_submission_review,
    retry_client_enrichment,
    send_client_invite,
    send_onboarding_gap_email_for_client,
    toggle_client_credentials,
    update_client,
)

router = APIRouter(prefix="/clients")


@router.get("", response_model=ClientsListResponse)
async def list_clients_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: Optional[str] = Query(None),
    industry: Optional[str] = Query(None),
    lifecycle: Optional[str] = Query(None),
    health: Optional[str] = Query(None),
    plan_type: Optional[str] = Query(None),
    pipeline_status: Optional[str] = Query(None),
    onboarding_stage: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> ClientsListResponse:
    items, total = await list_clients(
        db,
        page=page,
        limit=limit,
        search=search,
        industry=industry,
        lifecycle=lifecycle,
        health=health,
        plan_type=plan_type,
        pipeline_status=pipeline_status,
        onboarding_stage=onboarding_stage,
    )
    return ClientsListResponse(items=items, total=total, page=page, limit=limit)


@router.post("/bulk", response_model=BulkActionResponse)
async def bulk_clients_endpoint(
    payload: BulkActionRequest,
    db: AsyncSession = Depends(get_db),
) -> BulkActionResponse:
    return await bulk_action(db, payload.action, payload.client_ids)


@router.get("/{client_id}", response_model=ClientDetailResponse)
async def get_client_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> ClientDetailResponse:
    client = await get_client_detail(db, client_id)
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return client


@router.post("", response_model=CreateClientResponse, status_code=201)
async def create_client_endpoint(
    payload: CreateClientRequest,
    db: AsyncSession = Depends(get_db),
) -> CreateClientResponse:
    try:
        client, temp_password, invite_sent = await create_client(db, payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return CreateClientResponse(
        client=client,
        temporary_password=temp_password,
        invite_sent=invite_sent,
    )


@router.patch("/{client_id}", response_model=ClientDetailResponse)
async def update_client_endpoint(
    client_id: UUID,
    payload: UpdateClientRequest,
    db: AsyncSession = Depends(get_db),
) -> ClientDetailResponse:
    client = await update_client(db, client_id, payload)
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return client


@router.delete("/{client_id}", status_code=204, response_class=Response)
async def delete_client_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> Response:
    deleted = await delete_client(db, client_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Client not found")
    return Response(status_code=204)


@router.post("/{client_id}/toggle-credentials", response_model=ClientDetailResponse)
async def toggle_credentials_endpoint(
    client_id: UUID,
    payload: ToggleCredentialsRequest,
    db: AsyncSession = Depends(get_db),
) -> ClientDetailResponse:
    try:
        client = await toggle_client_credentials(db, client_id, payload.enabled)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return client


@router.post("/{client_id}/send-invite", response_model=SendInviteResponse)
async def send_invite_endpoint(
    client_id: UUID,
    regenerate_password: bool = Query(True),
    db: AsyncSession = Depends(get_db),
) -> SendInviteResponse:
    try:
        success, message, email, preview_only, password = await send_client_invite(
            db,
            client_id,
            regenerate_password=regenerate_password,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return SendInviteResponse(
        success=success,
        message=message,
        email=email,
        preview_only=preview_only,
        temporary_password=password,
    )


@router.get("/{client_id}/onboarding-gap-email/preview", response_model=OnboardingGapPreviewOut)
async def preview_onboarding_gap_email_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> OnboardingGapPreviewOut:
    try:
        return await preview_onboarding_gap_email(db, client_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/{client_id}/onboarding-gap-email/send",
    response_model=SendOnboardingGapEmailResponse,
)
async def send_onboarding_gap_email_endpoint(
    client_id: UUID,
    payload: Optional[SendOnboardingGapEmailRequest] = None,
    db: AsyncSession = Depends(get_db),
) -> SendOnboardingGapEmailResponse:
    try:
        body = payload or SendOnboardingGapEmailRequest()
        return await send_onboarding_gap_email_for_client(
            db,
            client_id,
            subject_override=body.subject,
            body_html_override=body.body_html,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get(
    "/{client_id}/onboarding/review-preview",
    response_model=OnboardingSubmissionReviewPreviewOut,
)
async def preview_onboarding_submission_review_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> OnboardingSubmissionReviewPreviewOut:
    try:
        return await preview_onboarding_submission_review(db, client_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/{client_id}/onboarding/approve",
    response_model=ApproveOnboardingResponse,
)
async def approve_onboarding_submission_endpoint(
    client_id: UUID,
    payload: Optional[ApproveOnboardingRequest] = None,
    db: AsyncSession = Depends(get_db),
) -> ApproveOnboardingResponse:
    try:
        body = payload or ApproveOnboardingRequest()
        return await approve_onboarding_submission(
            db,
            client_id,
            subject_override=body.subject,
            body_html_override=body.body_html,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/{client_id}/retry-enrichment", response_model=RetryEnrichmentResponse)
async def retry_enrichment_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> RetryEnrichmentResponse:
    try:
        message, retried = await retry_client_enrichment(db, client_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    total = sum(retried.values())
    return RetryEnrichmentResponse(
        success=total > 0,
        message=message,
        retried=retried,
    )


# ── People ops (Ask D) ──────────────────────────────────────────────────────

from app.features.auth.context import AuthContext, get_auth_context  # noqa: E402
from app.features.platform_ops.schemas.people import (  # noqa: E402
    BulkInviteRequest,
    BulkInviteResponse,
    InvitePersonRequest,
    InvitePersonResponse,
    PeopleResponse,
    TeamMemberOut,
    UpdatePersonRoleRequest,
)
from app.features.platform_ops.services.clients import people as people_service  # noqa: E402


@router.get("/{client_id}/people", response_model=PeopleResponse)
async def list_people_endpoint(
    client_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> PeopleResponse:
    try:
        return await people_service.list_people(db, client_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/{client_id}/people/invite",
    response_model=InvitePersonResponse,
    status_code=201,
)
async def invite_person_endpoint(
    client_id: UUID,
    payload: InvitePersonRequest,
    db: AsyncSession = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> InvitePersonResponse:
    try:
        return await people_service.invite_person(db, client_id, auth.user_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post(
    "/{client_id}/people/invite-bulk",
    response_model=BulkInviteResponse,
)
async def invite_people_bulk_endpoint(
    client_id: UUID,
    payload: BulkInviteRequest,
    db: AsyncSession = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> BulkInviteResponse:
    try:
        return await people_service.invite_people_bulk(
            db,
            client_id,
            auth.user_id,
            payload.rows,
            send_email=payload.send_email,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/{client_id}/people/invitations/{invite_id}/resend",
    response_model=InvitePersonResponse,
)
async def resend_invitation_endpoint(
    client_id: UUID,
    invite_id: UUID,
    db: AsyncSession = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> InvitePersonResponse:
    try:
        return await people_service.resend_invitation(db, client_id, auth.user_id, invite_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{client_id}/people/invitations/{invite_id}/revoke")
async def revoke_invitation_endpoint(
    client_id: UUID,
    invite_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> dict:
    try:
        return await people_service.revoke_invitation(db, client_id, invite_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/{client_id}/people/{user_id}/role", response_model=TeamMemberOut)
async def update_person_role_endpoint(
    client_id: UUID,
    user_id: UUID,
    payload: UpdatePersonRoleRequest,
    db: AsyncSession = Depends(get_db),
) -> TeamMemberOut:
    try:
        return await people_service.update_person_role(db, client_id, user_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{client_id}/people/{user_id}/deactivate")
async def deactivate_person_endpoint(
    client_id: UUID,
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> dict:
    try:
        return await people_service.deactivate_person(db, client_id, user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
