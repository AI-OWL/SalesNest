"""Admin portal HTTP API — /api/admin. The org always comes from auth."""

from __future__ import annotations

import logging
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.exc import ProgrammingError

from app.features.auth import AuthContext, require_admin

from . import guidelines, knowledge, kota
from . import schemas as s
from . import service

logger = logging.getLogger(__name__)

router = APIRouter()
admin = Depends(require_admin())


def _call(fn, *args):
    try:
        return fn(*args)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except LookupError as e:
        if type(e) is not LookupError:  # KeyError/IndexError are bugs
            raise
        raise HTTPException(status_code=404, detail=str(e)) from e
    except service.AiUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except ProgrammingError as e:
        if (getattr(e.orig, "pgcode", None) or getattr(e.orig, "sqlstate", None)) not in (
            "42P01",
            "42703",
        ):
            raise
        logger.error(
            "Admin portal schema is missing; run apply_admin_portal_migration.py: %s", e.orig
        )
        raise HTTPException(
            status_code=503,
            detail="The admin portal database migration hasn't been applied yet.",
        ) from e


def _done(fn, *args) -> s.OkOut:
    _call(fn, *args)
    return s.OkOut()


def _filters(
    team_id: Optional[UUID] = Query(None),
    call_type: Optional[str] = Query(None, max_length=60),
    date_from: Optional[date] = Query(None),
    source: s.Source = Query("all"),
) -> service.Filters:
    return service.Filters(team_id, call_type, date_from, source)


@router.get("/context", response_model=s.ContextOut)
def get_context(auth: AuthContext = admin):
    return _call(service.get_context, auth)


@router.get("/coaching-moments", response_model=s.CoachingOut)
def get_coaching(team_id: Optional[UUID] = Query(None), auth: AuthContext = admin):
    return _call(service.get_coaching, auth, team_id)


@router.get("/reports", response_model=s.ReportOut)
def get_report(
    f: service.Filters = Depends(_filters),
    limit: int = Query(50, ge=1, le=200),
    auth: AuthContext = admin,
):
    return _call(service.get_report, auth, f, limit)


@router.get("/playlists", response_model=list[s.PlaylistOut])
def list_playlists(auth: AuthContext = admin):
    return _call(service.list_playlists, auth)


@router.post("/playlists", response_model=s.PlaylistOut, status_code=201)
def create_playlist(body: s.PlaylistCreate, auth: AuthContext = admin):
    return _call(service.create_playlist, auth, body)


@router.patch("/playlists/{playlist_id}", response_model=s.PlaylistOut)
def update_playlist(playlist_id: UUID, body: s.PlaylistUpdate, auth: AuthContext = admin):
    return _call(service.update_playlist, auth, playlist_id, body)


@router.delete("/playlists/{playlist_id}", response_model=s.OkOut)
def delete_playlist(playlist_id: UUID, auth: AuthContext = admin):
    return _done(service.delete_playlist, auth, playlist_id)


@router.get("/reports/export")
def export_report(
    f: service.Filters = Depends(_filters),
    columns: Optional[str] = Query(None, max_length=400),
    auth: AuthContext = admin,
):
    from app.features.analytics_hub.export import stream

    return StreamingResponse(
        stream(_call(service.export_rows, auth, f, columns)),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="salesnest-report.csv"'},
    )


@router.get("/settings", response_model=s.SettingsOut)
def get_settings(auth: AuthContext = admin):
    return _call(service.get_settings, auth)


@router.patch("/settings", response_model=s.SettingsOut)
def update_settings(body: s.SettingsUpdate, auth: AuthContext = admin):
    return _call(service.update_settings, auth, body)


@router.get("/crm-preview", response_model=s.CrmOut)
def get_crm_preview(auth: AuthContext = admin):
    return _call(service.get_crm_preview, auth)


# --- bots & assignments ---


@router.get("/roleplay/bots", response_model=list[s.BotOut])
def list_bots(auth: AuthContext = admin):
    return _call(service.list_bots, auth)


@router.post("/roleplay/bots", response_model=s.BotOut, status_code=201)
def create_bot(body: s.BotCreate, auth: AuthContext = admin):
    return _call(service.create_bot, auth, body)


@router.patch("/roleplay/bots/{bot_id}", response_model=s.BotOut)
def update_bot(bot_id: UUID, body: s.BotUpdate, auth: AuthContext = admin):
    return _call(service.update_bot, auth, bot_id, body)


@router.delete("/roleplay/bots/{bot_id}", response_model=s.OkOut)
def delete_bot(bot_id: UUID, auth: AuthContext = admin):
    return _done(service.delete_bot, auth, bot_id)


@router.get("/assignments", response_model=list[s.AssignmentOut])
def list_assignments(team_id: Optional[UUID] = Query(None), auth: AuthContext = admin):
    return _call(service.list_assignments, auth, team_id)


@router.post("/assignments", response_model=s.AssignmentBatchOut, status_code=201)
def create_assignments(body: s.AssignmentCreate, auth: AuthContext = admin):
    return _call(service.create_assignments, auth, body)


@router.patch("/assignments/{assignment_id}", response_model=s.AssignmentOut)
def update_assignment(assignment_id: UUID, body: s.AssignmentUpdate, auth: AuthContext = admin):
    return _call(service.update_assignment, auth, assignment_id, body)


# --- scorecards ---


@router.get("/scorecards", response_model=list[s.ScorecardOut])
def list_scorecards(auth: AuthContext = admin):
    return _call(service.list_scorecards, auth)


@router.post("/scorecards", response_model=s.ScorecardOut, status_code=201)
def create_scorecard(body: s.ScorecardCreate, auth: AuthContext = admin):
    return _call(service.create_scorecard, auth, body)


@router.patch("/scorecards/{card_id}", response_model=s.ScorecardOut)
def update_scorecard(card_id: UUID, body: s.ScorecardUpdate, auth: AuthContext = admin):
    return _call(service.update_scorecard, auth, card_id, body)


@router.delete("/scorecards/{card_id}", response_model=s.OkOut)
def delete_scorecard(card_id: UUID, auth: AuthContext = admin):
    return _done(service.delete_scorecard, auth, card_id)


@router.post("/scorecards/{card_id}/test", response_model=s.ScorecardTestOut)
def test_scorecard(card_id: UUID, body: s.ScorecardTestIn, auth: AuthContext = admin):
    return _call(service.test_scorecard, auth, card_id, body.activity_id)


# --- roleplay guidelines ---


@router.get("/roleplay/guidelines", response_model=s.GuidelinesOut)
def get_guidelines(auth: AuthContext = admin):
    return _call(guidelines.get_guidelines, auth)


@router.post("/roleplay/guidelines", response_model=s.GuidelinesOut)
def save_guidelines(body: s.GuidelinesUpdate, auth: AuthContext = admin):
    return _call(guidelines.save_guidelines, auth, body)


@router.post("/roleplay/guidelines/extract", response_model=s.GuidelinesOut)
def extract_guidelines(body: s.GuidelineSourceIn, auth: AuthContext = admin):
    return _call(guidelines.extract_source, auth, body)


# --- documents, audit, visibility ---


@router.get("/roleplay/documents", response_model=list[s.DocumentOut])
def list_documents(auth: AuthContext = admin):
    return _call(service.list_documents, auth)


@router.get("/knowledge", response_model=list[s.KnowledgeOut])
def list_knowledge(auth: AuthContext = admin):
    return _call(knowledge.list_knowledge, auth)


@router.get("/knowledge/formats", response_model=s.KnowledgeFormatsOut)
def knowledge_formats(auth: AuthContext = admin):
    return s.KnowledgeFormatsOut(
        types=knowledge.accepted_types(), max_mb=knowledge.MAX_FILE_SIZE_BYTES // 2**20
    )


def _start(fn, *args) -> s.KnowledgeOut:
    out, job = _call(fn, *args)
    knowledge.start(job)
    return out


@router.post("/knowledge/notes", response_model=s.KnowledgeOut, status_code=202)
def add_note(body: s.NoteIn, auth: AuthContext = admin):
    return _start(knowledge.add_note, auth, body.title, body.text)


@router.post("/knowledge/files", response_model=s.KnowledgeOut, status_code=202)
def upload_file(file: UploadFile = File(...), auth: AuthContext = admin):
    content = file.file.read(knowledge.MAX_FILE_SIZE_BYTES + 1)
    return _start(knowledge.upload_knowledge, auth, file.filename or "", content)


@router.post("/knowledge/{doc_id}/reprocess", response_model=s.KnowledgeOut, status_code=202)
def reprocess_knowledge(doc_id: UUID, auth: AuthContext = admin):
    return _start(knowledge.reprocess, auth, doc_id)


@router.delete("/knowledge/{doc_id}/facts/{key}", response_model=s.OkOut)
def remove_fact(doc_id: UUID, key: str, auth: AuthContext = admin):
    return _done(knowledge.remove_fact, auth, doc_id, key)


@router.get("/knowledge/{doc_id}", response_model=s.KnowledgeDetailOut)
def get_knowledge(doc_id: UUID, auth: AuthContext = admin):
    return _call(knowledge.get_knowledge, auth, doc_id)


@router.delete("/knowledge/{doc_id}", response_model=s.OkOut)
def delete_knowledge(doc_id: UUID, auth: AuthContext = admin):
    return _done(knowledge.delete_knowledge, auth, doc_id)


@router.get("/audit-logs", response_model=list[s.AuditLogOut])
def get_audit_logs(limit: int = Query(50, ge=1, le=200), auth: AuthContext = admin):
    return _call(service.get_audit_logs, auth, limit)


@router.get("/visibility", response_model=s.VisibilityOut)
def get_visibility(auth: AuthContext = admin):
    return _call(service.get_visibility, auth)


@router.post("/visibility/managers", response_model=s.VisibilityOut, status_code=201)
def add_manager(body: s.ManagerCreate, auth: AuthContext = admin):
    return _call(service.add_manager, auth, body)


@router.patch("/visibility/memberships/{membership_id}", response_model=s.VisibilityOut)
def update_membership(membership_id: UUID, body: s.MembershipUpdate, auth: AuthContext = admin):
    return _call(service.update_membership, auth, membership_id, body)


@router.delete("/visibility/memberships/{membership_id}", response_model=s.VisibilityOut)
def remove_manager(membership_id: UUID, auth: AuthContext = admin):
    return _call(service.remove_manager, auth, membership_id)


# --- calendar ---


@router.get("/calendar/briefs", response_model=list[s.BriefOut])
def list_briefs(auth: AuthContext = admin):
    return _call(kota.list_briefs, auth)


@router.post("/calendar/briefs", response_model=s.BriefOut, status_code=201)
def create_brief(body: s.BriefCreate, auth: AuthContext = admin):
    return _call(kota.create_brief, auth, body.event_id)


# --- kota ---


@router.post("/kota/chat", response_model=s.KotaThreadDetailOut)
def kota_chat(body: s.KotaChatIn, auth: AuthContext = admin):
    return _call(kota.chat, auth, body)


@router.get("/kota/threads", response_model=list[s.KotaThreadOut])
def list_threads(shared: bool = Query(False), auth: AuthContext = admin):
    return _call(kota.list_threads, auth, shared)


@router.get("/kota/threads/{thread_id}", response_model=s.KotaThreadDetailOut)
def get_thread(thread_id: UUID, auth: AuthContext = admin):
    return _call(kota.get_thread, auth, thread_id)


@router.patch("/kota/threads/{thread_id}", response_model=s.KotaThreadDetailOut)
def update_thread(thread_id: UUID, body: s.KotaThreadUpdate, auth: AuthContext = admin):
    return _call(kota.update_thread, auth, thread_id, body)


@router.delete("/kota/threads/{thread_id}", response_model=s.OkOut)
def delete_thread(thread_id: UUID, auth: AuthContext = admin):
    return _done(kota.delete_thread, auth, thread_id)


@router.get("/kota/automations", response_model=list[s.AutomationOut])
def list_automations(auth: AuthContext = admin):
    return _call(kota.list_automations, auth)


@router.post("/kota/automations", response_model=s.AutomationOut, status_code=201)
def create_automation(body: s.AutomationCreate, auth: AuthContext = admin):
    return _call(kota.create_automation, auth, body)


@router.patch("/kota/automations/{automation_id}", response_model=s.AutomationOut)
def update_automation(automation_id: UUID, body: s.AutomationUpdate, auth: AuthContext = admin):
    return _call(kota.update_automation, auth, automation_id, body)


@router.delete("/kota/automations/{automation_id}", response_model=s.OkOut)
def delete_automation(automation_id: UUID, auth: AuthContext = admin):
    return _done(kota.delete_automation, auth, automation_id)


@router.post("/kota/automations/{automation_id}/run", response_model=s.AutomationOut)
def run_automation(automation_id: UUID, auth: AuthContext = admin):
    return _call(kota.run_automation, auth, automation_id)
