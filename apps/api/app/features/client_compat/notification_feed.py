"""
Synthetic notification feed from DB tables: gamification, XP, achievements, team invites,
session scores, completed training sessions, lead enrichment, and personas used in training.
Read/dismiss state lives on profiles.onboarding_data.notification_inbox.
"""

from __future__ import annotations

import hashlib
import json
import logging
import math
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import quote

from sqlalchemy import Date, cast, func
from sqlalchemy.orm import Session, joinedload

from app.features.auth.role_model import is_admin_role, normalize_role
from app.features.auth.store_access import active_org_id
from app.features.invitations import service as invitation_service
from app.features.teams.constants import TEAM_NOTIF_TYPES
from app.models import (
    Achievement,
    Lead,
    Organization,
    Persona,
    Profile,
    SessionScore,
    TeamInvitation,
    TrainingSession,
    UserAchievement,
    UserGamification,
    WorkspaceCoachingAlert,
    XpEvent,
)
from app.models.hatch_library_course_generation_job import HatchLibraryCourseGenerationJob

INBOX_KEY = "notification_inbox"
PREFS_KEY = "notification_preferences"
INVITE_EXPIRED_LOOKBACK_DAYS = 30
LEGACY_SKIP_NOTIFICATION_IDS = frozenset({"team_invites_pending_summary"})
STRONG_CALL_SCORE_THRESHOLD = 90
XP_MILESTONE_THRESHOLDS = (100, 500, 1000)
STREAK_MILESTONE_DAYS = (7, 30, 100)
# Mirrors DNA_COMPLETENESS_ALERT_MAX_PERCENT in hatch.notifications.admin_inbox.
DNA_GAPS_ALERT_MAX_PERCENT = 70

# Admin insights that describe current state; older copies are outdated, not history.
SNAPSHOT_INSIGHT_TYPES = frozenset(
    {
        "rep_stalled",
        "dna_gaps",
        "billing_seats",
        "team_milestone",
        "module_completed_weekly",
        "morning_huddle_digest",
        "daily_digest",
    }
)

# Rep-only gamification (XP, streaks, badges) — excluded from admin inboxes.
GAMIFICATION_NOTIFICATION_TYPES = frozenset(
    {
        "points",
        "xp_milestone",
        "streak",
        "streak_risk",
        "streak_milestone",
        "achievement",
        "badge",
    }
)

# Personal rep activity — not shown in admin inboxes.
REP_PERSONAL_NOTIFICATION_TYPES = frozenset(
    {
        "call_completed",
        "call_score_ready",
        "perfect_call",
        "persona_ready",
        "research",
        "leaderboard",
        "module_assigned",
        "workspace_connect_reminder",
        "module_completed_rep",
        "certification_passed",
        "certification_failed",
        "manager_feedback",
    }
)

# Admin-only / team-management notifications — hidden from rep inboxes.
ADMIN_ONLY_NOTIFICATION_TYPES = frozenset(
    {
        "coaching_alert",
        "coaching_course_ready",
        "module_completed",
        "module_completed_weekly",
        "module_generation_ready",
        "workspace_rep_gap",
        "team",
        "team_milestone",
        "invite_accepted",
        "invite_expired",
        "rep_stalled",
        "owner_nudge",
        "owner_announcement",
        "owner_portfolio_alert",
        "owner_weekly_digest",
        "crm_sync_unhealthy",
        "company_info.field_flagged",
    }
)

REP_INBOX_NOTIFICATION_TYPES = (
    GAMIFICATION_NOTIFICATION_TYPES
    | REP_PERSONAL_NOTIFICATION_TYPES
    | frozenset({"invite_received", "call_insight_pending"})
)

# Visible to the floor and to managers. Flagged review stays on the manager desk.
DEAL_FEED_SHARED_NOTIFICATION_TYPES = frozenset(
    {
        "drop.published",
        "drop.tagged",
        "reply.on_your_drop",
        "recognition.received",
        "drop.rejected",
        "flock.like",
        "flock.comment",
        "flock.reply",
        "flock.share",
        "flock.mention",
        "flock.follow",
    }
)


def is_gamification_notification_type(ntype: str) -> bool:
    return str(ntype or "").lower() in GAMIFICATION_NOTIFICATION_TYPES


def notification_visible_for_role(ntype: str, role: Optional[str]) -> bool:
    """Role-based inbox visibility — gamification is rep-only."""
    t = str(ntype or "").lower()
    canonical = normalize_role(role)
    # Members (reps) and staff both receive Custom Teams inbox rows.
    if t in DEAL_FEED_SHARED_NOTIFICATION_TYPES or t in TEAM_NOTIF_TYPES or t == "daily_digest":
        return True
    if t in ("drop.flagged_needs_review", "company_info.field_flagged"):
        return bool(is_admin_role(role) or canonical == "admin")
    if is_admin_role(role) or canonical == "admin":
        return t not in REP_INBOX_NOTIFICATION_TYPES
    if t in ADMIN_ONLY_NOTIFICATION_TYPES:
        return False
    return t in REP_INBOX_NOTIFICATION_TYPES


def filter_notifications_for_profile(
    items: List[Dict[str, Any]],
    profile: Optional[Profile],
) -> List[Dict[str, Any]]:
    role = profile.role if profile else None
    visible = [n for n in items if notification_visible_for_role(str(n.get("type") or ""), role)]
    return dedupe_notifications(visible)


def _notification_content_key(item: Dict[str, Any]) -> Tuple[str, str, str]:
    """Stable key for duplicate rows that share type, title, and minute timestamp."""
    created = str(item.get("created_at") or "")
    try:
        dt = datetime.fromisoformat(created.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        created_key = dt.strftime("%Y-%m-%dT%H:%M")
    except (ValueError, TypeError):
        created_key = created[:16]
    return (
        str(item.get("type") or "").lower().strip(),
        str(item.get("title") or "").strip().lower(),
        created_key,
    )


def dedupe_notifications_by_id(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Keep the first occurrence of each notification id (feed is newest-first after sort)."""
    seen: Set[str] = set()
    out: List[Dict[str, Any]] = []
    for n in items:
        nid = str(n.get("id") or "")
        if not nid or nid in seen:
            continue
        seen.add(nid)
        out.append(n)
    return out


def dedupe_notifications_by_content(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Collapse duplicate rows that differ only by id (common in pushed_items)."""
    seen: Set[Tuple[str, str, str]] = set()
    out: List[Dict[str, Any]] = []
    for n in items:
        key = _notification_content_key(n)
        if key in seen:
            continue
        seen.add(key)
        out.append(n)
    return out


def dedupe_notifications(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    cleaned = [n for n in items if not should_skip_notification(n)]
    return dedupe_notifications_by_content(dedupe_notifications_by_id(cleaned))


def _snapshot_key(item: Dict[str, Any]) -> Optional[Tuple[str, str]]:
    ntype = str(item.get("type") or "").lower()
    if ntype not in SNAPSHOT_INSIGHT_TYPES:
        return None
    meta = item.get("metadata") if isinstance(item.get("metadata"), dict) else {}
    return ntype, str(meta.get("module_id") or "")


def collapse_snapshot_insights(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Weekly insights are re-pushed with a new id each week; only the newest reflects live data."""
    newest: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for p in rows:
        key = _snapshot_key(p)
        if key is None:
            continue
        cur = newest.get(key)
        if cur is None or str(p.get("created_at") or "") >= str(cur.get("created_at") or ""):
            newest[key] = p
    keep = {id(p) for p in newest.values()}
    return [p for p in rows if _snapshot_key(p) is None or id(p) in keep]


def dedupe_pushed_items(pushed: List[Any]) -> List[Dict[str, Any]]:
    """Remove duplicate pushed inbox rows before they enter the feed."""
    rows: List[Dict[str, Any]] = [p for p in pushed if isinstance(p, dict)]
    rows = [p for p in rows if not should_skip_notification(p)]
    return collapse_snapshot_insights(dedupe_notifications_by_content(rows))


def maybe_compact_pushed_items(profile: Optional[Profile]) -> bool:
    """Persist deduped pushed_items when duplicates are stored on the profile inbox."""
    if not profile:
        return False
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox_raw = od.get(INBOX_KEY) if isinstance(od.get(INBOX_KEY), dict) else {}
    pushed = inbox_raw.get("pushed_items") if isinstance(inbox_raw, dict) else None
    if not isinstance(pushed, list):
        return False
    compact = dedupe_pushed_items(pushed)
    if len(compact) == len(pushed):
        return False
    inbox = {**inbox_raw, "pushed_items": compact[-50:]}
    profile.onboarding_data = {**od, INBOX_KEY: inbox}
    return True


def _invite_resend_url(email: str) -> str:
    return f"/team/invite?email={quote((email or '').strip().lower())}"


def _invite_notification_id(invitation_id: Any) -> str:
    """Stable inbox id for a sent invite — reused as status changes."""
    return f"team_invite_{invitation_id}"


def _is_legacy_invite_aggregate_notification(item: Dict[str, Any]) -> bool:
    """Drop aggregate invite summaries that duplicate per-invite rows."""
    nid = str(item.get("id") or "")
    if nid in LEGACY_SKIP_NOTIFICATION_IDS:
        return True
    title = str(item.get("title") or "").strip().lower()
    return " pending team invitation" in title


def should_skip_notification(item: Dict[str, Any]) -> bool:
    return _is_legacy_invite_aggregate_notification(item)


def _invite_accepted_rep_name(db: Session, inv: TeamInvitation) -> str:
    if inv.accepted_by_id:
        profile = db.query(Profile).filter(Profile.id == inv.accepted_by_id).first()
        if profile:
            name = (profile.full_name or "").strip()
            if name:
                return name
            email = (profile.email or inv.email or "").strip()
            if email:
                return email.split("@")[0].replace(".", " ").title() or email
    email = str(inv.email or "").strip()
    if email:
        return email.split("@")[0].replace(".", " ").title() or email
    return "A rep"


def _serialize_sent_invite_notification(
    inv: TeamInvitation,
    *,
    read_ids: Set[str],
    now: datetime,
    org_name: str = "",
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """One notification row per sent invite; same id updates as status changes."""
    nid = _invite_notification_id(inv.id)
    email = str(inv.email or "").strip()

    if inv.status == "accepted" and inv.accepted_at:
        rep_name = _invite_accepted_rep_name(db, inv) if db else email or "A rep"
        return _serialize(
            nid,
            "invite_accepted",
            f"{rep_name} joined your workspace.",
            "They now have access according to the role you assigned.",
            inv.accepted_at,
            read_ids,
            action_url="/settings?tab=team",
            action_label="View team",
        )

    if inv.status == "expired":
        return _serialize(
            nid,
            "invite_expired",
            "Invite expired",
            (
                f"{email} did not accept before the invite expired. "
                "Send a fresh invite to add them to your team."
            ),
            inv.expires_at or inv.created_at or now,
            read_ids,
            action_url=_invite_resend_url(email),
            action_label="Resend",
        )

    org_txt = f"Organization: {org_name}" if org_name else "Waiting for acceptance."
    return _serialize(
        nid,
        "team",
        f"Invite pending: {email}",
        f"Role: {inv.role}. {org_txt}",
        inv.created_at or now,
        read_ids,
        action_url="/settings?tab=team",
        action_label="View invite",
    )


def _sync_invitation_statuses(db: Session, profile: Optional[Profile], user_id: Any) -> int:
    if profile and profile.organization_id:
        return invitation_service.sync_expired_invitations(db, org_id=active_org_id(profile, db))
    return invitation_service.sync_expired_invitations(db, invited_by_id=_as_uuid(user_id))


def _as_uuid(user_id: Any) -> uuid.UUID:
    if isinstance(user_id, uuid.UUID):
        return user_id
    return uuid.UUID(str(user_id))


def _today_utc() -> date:
    return datetime.now(timezone.utc).date()


def _float_score(v: Any) -> float:
    if v is None:
        return 0.0
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def _load_inbox_state(onboarding_data: Any) -> Tuple[Set[str], Set[str]]:
    if not isinstance(onboarding_data, dict):
        return set(), set()
    raw = onboarding_data.get(INBOX_KEY) or {}
    if not isinstance(raw, dict):
        return set(), set()
    read_ids = set(raw.get("read_ids") or [])
    dismissed_ids = set(raw.get("dismissed_ids") or [])
    return {str(x) for x in read_ids}, {str(x) for x in dismissed_ids}


def _serialize(
    nid: str,
    ntype: str,
    title: str,
    body: Optional[str],
    created_at: datetime,
    read_ids: Set[str],
    action_url: Optional[str] = None,
    action_label: Optional[str] = None,
) -> Dict[str, Any]:
    ts = created_at
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return {
        "id": nid,
        "type": ntype,
        "title": title,
        "body": body,
        "action_url": action_url,
        "action_label": action_label,
        "is_read": nid in read_ids,
        "created_at": ts.isoformat(),
    }


def tab_matches_filter(tab: str, ntype: str) -> bool:
    t = tab.lower().strip()
    if t in ("", "all"):
        return True
    if t == "unread":
        return True
    if t == "read":
        return True
    if t == "achievements":
        return ntype in (
            "achievement",
            "badge",
            "points",
            "xp_milestone",
            "call_completed",
            "call_score_ready",
            "perfect_call",
            "persona_ready",
        )
    if t == "streak":
        return ntype in ("streak", "streak_risk", "streak_milestone")
    if t == "team":
        return ntype in (
            {
                "team",
                "invite_accepted",
                "invite_received",
                "invite_expired",
            }
            | TEAM_NOTIF_TYPES
        )
    if t == "system":
        return ntype in (
            "system",
            "security",
            "update",
            "research",
            "coaching_alert",
            "coaching_course_ready",
            "module_generation_ready",
            "rep_stalled",
            "dna_gaps",
            "billing_seats",
            "team_milestone",
            "module_completed_weekly",
        )
    return True


def build_notifications(
    db: Session, user_id: Any, profile: Optional[Profile]
) -> List[Dict[str, Any]]:
    """Assemble notification dicts for the user (unsorted; caller sorts)."""
    uid = _as_uuid(user_id)
    read_ids: Set[str] = set()
    dismissed: Set[str] = set()
    if profile:
        read_ids, dismissed = _load_inbox_state(profile.onboarding_data)

    items: List[Dict[str, Any]] = []
    pushed_seen: Set[str] = set()

    # Custom Teams / transactional app notifications (real rows, not synthetic).
    try:
        from app.features.teams import notifications as team_notif

        app_rows = team_notif.list_for_user(db, uid, limit=100)
        for item in team_notif.to_inbox_dicts(app_rows):
            nid = str(item.get("id") or "")
            if not nid or nid in dismissed:
                continue
            items.append(item)
    except Exception:
        logging.getLogger(__name__).debug("app_notifications merge skipped", exc_info=True)

    # Inject "pushed" notifications (e.g. module assignments) stored directly on the profile inbox.
    if profile:
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        inbox_raw = od.get(INBOX_KEY) if isinstance(od.get(INBOX_KEY), dict) else {}
        pushed = inbox_raw.get("pushed_items") if isinstance(inbox_raw, dict) else None
        if isinstance(pushed, list):
            for p in dedupe_pushed_items(pushed):
                if not isinstance(p, dict):
                    continue
                nid = str(p.get("id") or "")
                if not nid or nid in dismissed or nid in pushed_seen:
                    continue
                pushed_seen.add(nid)
                try:
                    created = datetime.fromisoformat(str(p.get("created_at") or ""))
                except (ValueError, TypeError):
                    created = datetime.now(timezone.utc)
                items.append(
                    _serialize(
                        nid,
                        str(p.get("type") or "module_assigned"),
                        str(p.get("title") or "New assignment"),
                        p.get("body") or None,
                        created,
                        read_ids,
                        action_url=p.get("action_url"),
                        action_label=p.get("action_label"),
                    )
                )

    gam = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
    streak = int(gam.streak_current or 0) if gam else 0
    longest = int(gam.streak_longest or 0) if gam else 0
    gam_updated = gam.updated_at if gam and gam.updated_at else datetime.now(timezone.utc)

    if "streak_summary" not in dismissed:
        if streak > 0:
            sub = f"Longest streak: {longest} days." if longest else "Keep practicing daily."
            items.append(
                _serialize(
                    "streak_summary",
                    "streak",
                    f"🔥 {streak} day practice streak",
                    sub,
                    gam_updated,
                    read_ids,
                    action_url="/training",
                    action_label="Practice now",
                )
            )
        else:
            items.append(
                _serialize(
                    "streak_summary",
                    "streak",
                    "Start your daily streak",
                    "Complete a practice session today to begin building streak bonuses.",
                    gam_updated,
                    read_ids,
                    action_url="/training",
                    action_label="Start training",
                )
            )

    today = _today_utc()
    trained_today = (
        db.query(XpEvent.id)
        .filter(
            XpEvent.user_id == uid,
            XpEvent.event_type == "training",
            cast(XpEvent.created_at, Date) == today,
        )
        .first()
        is not None
    )
    if streak > 0 and not trained_today and "streak_risk_today" not in dismissed:
        if "streak_risk_today" not in pushed_seen:
            hours_left = max(
                1,
                int(
                    math.ceil(
                        (
                            (datetime.now(timezone.utc) + timedelta(days=1)).replace(
                                hour=0, minute=0, second=0, microsecond=0
                            )
                            - datetime.now(timezone.utc)
                        ).total_seconds()
                        / 3600
                    )
                ),
            )
            items.append(
                _serialize(
                    "streak_risk_today",
                    "streak_risk",
                    f"{hours_left} hours left to keep your {streak} day streak.",
                    "Complete a scored practice or course activity before midnight UTC to keep your streak alive.",
                    datetime.now(timezone.utc),
                    read_ids,
                    action_url="/training",
                    action_label="Protect streak",
                )
            )

    for milestone in STREAK_MILESTONE_DAYS:
        nid = f"streak_milestone_{milestone}"
        if streak == milestone and nid not in dismissed and nid not in pushed_seen:
            items.append(
                _serialize(
                    nid,
                    "streak_milestone",
                    f"{milestone} day streak. Nice work.",
                    "Keep showing up daily to build on this milestone.",
                    gam_updated,
                    read_ids,
                    action_url="/training",
                    action_label="Keep going",
                )
            )

    # Completed calls before scoring/XP — shows up immediately after hang-up
    completed_sessions = (
        db.query(TrainingSession)
        .filter(TrainingSession.user_id == uid, TrainingSession.status == "completed")
        .order_by(
            TrainingSession.completed_at.desc().nullslast(), TrainingSession.updated_at.desc()
        )
        .limit(25)
        .all()
    )
    for sess in completed_sessions:
        sid = str(sess.id)
        nid = f"call_completed_{sid}"
        if nid in dismissed:
            continue
        has_score = db.query(SessionScore.id).filter(SessionScore.session_id == sess.id).first()
        if has_score:
            continue
        done_at = sess.completed_at or sess.updated_at or sess.started_at
        if done_at is None:
            done_at = datetime.now(timezone.utc)
        dur = sess.duration_seconds
        if dur and dur > 0:
            if dur >= 60:
                dur_txt = f"About {dur // 60} min {dur % 60} s on the call."
            else:
                dur_txt = f"About {dur} s on the call."
        else:
            dur_txt = None
        body = " ".join(
            x
            for x in (
                dur_txt,
                "Your score and debrief will show on the results page when processing finishes.",
            )
            if x
        )
        items.append(
            _serialize(
                nid,
                "call_completed",
                "Practice call completed",
                body or None,
                done_at,
                read_ids,
                action_url=f"/training/{sid}/results",
                action_label="View results",
            )
        )

    scored_joined = (
        db.query(SessionScore, TrainingSession)
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(TrainingSession.user_id == uid)
        .order_by(SessionScore.updated_at.desc())
        .limit(25)
        .all()
    )
    for score_row, ts in scored_joined:
        sid = str(ts.id)
        overall = _float_score(score_row.overall_score)
        ts_at = score_row.updated_at or score_row.created_at or ts.completed_at
        if ts_at is None:
            ts_at = datetime.now(timezone.utc)
        results_url = f"/training/{sid}/results"
        perfect_nid = f"perfect_call_{sid}"
        score_nid = f"call_score_ready_{sid}"

        rounded = int(round(overall))
        if score_nid not in pushed_seen and score_nid not in dismissed:
            items.append(
                _serialize(
                    score_nid,
                    "call_score_ready",
                    f"Your practice call scored {rounded}. Review coaching.",
                    "Your results page includes pacing, tone, and objection handling feedback. Open it for the full coaching breakdown.",
                    ts_at,
                    read_ids,
                    action_url=results_url,
                    action_label="Review coaching",
                )
            )

        if overall >= STRONG_CALL_SCORE_THRESHOLD:
            if perfect_nid not in pushed_seen and perfect_nid not in dismissed:
                items.append(
                    _serialize(
                        perfect_nid,
                        "perfect_call",
                        f"Excellent call. Practice scored {rounded}.",
                        "Strong execution. Review your debrief for what worked.",
                        ts_at,
                        read_ids,
                        action_url=results_url,
                        action_label="View debrief",
                    )
                )

    total_xp = int(gam.xp_total or 0) if gam else 0
    for threshold in XP_MILESTONE_THRESHOLDS:
        if total_xp < threshold:
            continue
        nid = f"xp_milestone_{threshold}"
        if nid in dismissed or nid in pushed_seen:
            continue
        items.append(
            _serialize(
                nid,
                "xp_milestone",
                f"You reached {threshold} XP.",
                f"Total XP: {total_xp}. Keep practicing to climb the team board.",
                gam_updated,
                read_ids,
                action_url="/hatch/learn/leaderboard",
                action_label="View leaderboard",
            )
        )

    lead_cutoff = datetime.now(timezone.utc) - timedelta(days=90)
    leads_done = (
        db.query(Lead)
        .filter(
            Lead.user_id == uid,
            Lead.enrichment_status == "completed",
            Lead.updated_at >= lead_cutoff,
        )
        .order_by(Lead.updated_at.desc())
        .limit(20)
        .all()
    )
    for lead in leads_done:
        nid = f"research_complete_{lead.id}"
        if nid in dismissed:
            continue
        name_parts = [x for x in (lead.first_name, lead.last_name) if x]
        person = " ".join(name_parts) if name_parts else None
        if person and lead.company_name:
            headline = f"Research ready: {person} at {lead.company_name}"
        elif person:
            headline = f"Research ready: {person}"
        elif lead.company_name:
            headline = f"Research ready: {lead.company_name}"
        else:
            headline = "Lead research ready"
        items.append(
            _serialize(
                nid,
                "research",
                headline,
                "Lead enrichment finished with firmographics and talking points.",
                lead.updated_at or lead.created_at or datetime.now(timezone.utc),
                read_ids,
            )
        )

    persona_cutoff = datetime.now(timezone.utc) - timedelta(days=90)
    persona_id_rows = (
        db.query(TrainingSession.persona_id)
        .filter(
            TrainingSession.user_id == uid,
            TrainingSession.persona_id.isnot(None),
        )
        .distinct()
        .limit(40)
        .all()
    )
    pids = [r[0] for r in persona_id_rows if r[0]]
    if pids:
        personas_recent = (
            db.query(Persona)
            .filter(Persona.id.in_(pids), Persona.created_at >= persona_cutoff)
            .order_by(Persona.created_at.desc())
            .limit(15)
            .all()
        )
        for p in personas_recent:
            nid = f"persona_ready_{p.id}"
            if nid in dismissed:
                continue
            items.append(
                _serialize(
                    nid,
                    "persona_ready",
                    f"Practice persona: {p.name}",
                    f"{p.industry} buyer profile. Use it in your next training session.",
                    p.created_at or datetime.now(timezone.utc),
                    read_ids,
                    action_url="/training",
                    action_label="Start training",
                )
            )

    ua_rows = (
        db.query(UserAchievement)
        .options(joinedload(UserAchievement.achievement))
        .filter(UserAchievement.user_id == uid, UserAchievement.unlocked_at.isnot(None))
        .order_by(UserAchievement.unlocked_at.desc())
        .limit(30)
        .all()
    )
    batches: Dict[str, List[UserAchievement]] = {}
    for ua in ua_rows:
        if not ua.unlocked_at:
            continue
        day_key = ua.unlocked_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        batches.setdefault(day_key, []).append(ua)
    for day_key, group in batches.items():
        if not group:
            continue
        nid = f"achievements_batch_{day_key}"
        if nid in dismissed or nid in pushed_seen:
            continue
        count = len(group)
        if count == 1 and group[0].achievement:
            title = "Achievement unlocked"
            body = group[0].achievement.title
        else:
            title = f"{count} achievements unlocked"
            body = "Open your profile to see what you unlocked."
        latest = max(
            (ua.unlocked_at for ua in group if ua.unlocked_at),
            default=datetime.now(timezone.utc),
        )
        items.append(
            _serialize(
                nid,
                "achievement",
                title,
                body,
                latest,
                read_ids,
                action_url="/profile",
                action_label="View badges",
            )
        )

    email = (profile.email or "").strip().lower() if profile else ""
    now = datetime.now(timezone.utc)
    expired_cutoff = now - timedelta(days=INVITE_EXPIRED_LOOKBACK_DAYS)

    pending_sent = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.invited_by_id == uid,
            TeamInvitation.status == "pending",
            TeamInvitation.expires_at >= now,
        )
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )

    org_names: Dict[Any, str] = {}

    def _org_name_for(org_id: Any) -> str:
        if org_id not in org_names:
            org = db.query(Organization).filter(Organization.id == org_id).first()
            org_names[org_id] = org.name if org and org.name else ""
        return org_names[org_id]

    for inv in pending_sent:
        nid = _invite_notification_id(inv.id)
        if nid in dismissed:
            continue
        items.append(
            _serialize_sent_invite_notification(
                inv,
                read_ids=read_ids,
                now=now,
                org_name=_org_name_for(inv.organization_id),
                db=db,
            )
        )

    expired_sent = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.invited_by_id == uid,
            TeamInvitation.status == "expired",
            TeamInvitation.invite_type == "email",
            TeamInvitation.expires_at >= expired_cutoff,
        )
        .all()
    )
    if (
        expired_sent
        and "invite_expired_batch" not in dismissed
        and "invite_expired_batch" not in pushed_seen
    ):
        count = len(expired_sent)
        label = "invite" if count == 1 else "invites"
        latest = max(
            (inv.expires_at or inv.created_at or now for inv in expired_sent),
            default=now,
        )
        items.append(
            _serialize(
                "invite_expired_batch",
                "invite_expired",
                f"{count} {label} expired. Resend or remove.",
                (
                    f"{count} team {label} expired without acceptance. "
                    "Resend from Team settings or remove stale invites."
                ),
                latest,
                read_ids,
                action_url="/settings?tab=team",
                action_label="Manage invites",
            )
        )

    accepted = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.invited_by_id == uid,
            TeamInvitation.status == "accepted",
            TeamInvitation.accepted_at.isnot(None),
        )
        .order_by(TeamInvitation.accepted_at.desc())
        .limit(10)
        .all()
    )
    for inv in accepted:
        nid = _invite_notification_id(inv.id)
        if nid in dismissed:
            continue
        items.append(_serialize_sent_invite_notification(inv, read_ids=read_ids, now=now, db=db))

    if email:
        pending_recv = (
            db.query(TeamInvitation)
            .filter(
                func.lower(TeamInvitation.email) == email,
                TeamInvitation.status == "pending",
                TeamInvitation.expires_at >= now,
            )
            .order_by(TeamInvitation.created_at.desc())
            .limit(10)
            .all()
        )
        for inv in pending_recv:
            if inv.invited_by_id == uid:
                continue
            nid = f"invite_received_{inv.id}"
            if nid in dismissed:
                continue
            org_name = ""
            org = db.query(Organization).filter(Organization.id == inv.organization_id).first()
            if org and org.name:
                org_name = org.name
            items.append(
                _serialize(
                    nid,
                    "invite_received",
                    f"You've been invited to {org_name or 'a team'}.",
                    f"Role offered: {inv.role}. Accept the invite in Settings to join and start onboarding.",
                    inv.created_at or datetime.now(timezone.utc),
                    read_ids,
                    action_url="/settings?tab=team",
                    action_label="Review invite",
                )
            )

    if profile and profile.organization_id and is_admin_role(profile.role):
        try:
            from app.bootstrap_paths import ensure_hatch_importable

            ensure_hatch_importable()
            from hatch.notifications.admin_inbox import maybe_push_admin_insights

            maybe_push_admin_insights(db, admin_profile=profile)
            if db.is_modified(profile, include_collections=False):
                db.commit()
            db.flush()
            od2 = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
            inbox2 = od2.get(INBOX_KEY) if isinstance(od2.get(INBOX_KEY), dict) else {}
            extra_pushed = inbox2.get("pushed_items") if isinstance(inbox2, dict) else None
            if isinstance(extra_pushed, list):
                for p in dedupe_pushed_items(extra_pushed):
                    if not isinstance(p, dict):
                        continue
                    nid = str(p.get("id") or "")
                    if not nid or nid in dismissed or nid in pushed_seen:
                        continue
                    pushed_seen.add(nid)
                    try:
                        created = datetime.fromisoformat(str(p.get("created_at") or ""))
                    except (ValueError, TypeError):
                        created = datetime.now(timezone.utc)
                    items.append(
                        _serialize(
                            nid,
                            str(p.get("type") or "system"),
                            str(p.get("title") or "Notification"),
                            p.get("body") or None,
                            created,
                            read_ids,
                            action_url=p.get("action_url"),
                            action_label=p.get("action_label"),
                        )
                    )
        except Exception:
            pass

    if profile and profile.organization_id and is_admin_role(profile.role):
        coaching_cutoff = datetime.now(timezone.utc) - timedelta(days=14)
        coaching_rows: list = []
        try:
            with db.begin_nested():
                coaching_rows = (
                    db.query(WorkspaceCoachingAlert)
                    .filter(
                        WorkspaceCoachingAlert.organization_id == active_org_id(profile, db),
                        WorkspaceCoachingAlert.status.in_(
                            ("pending", "approved", "course_generated")
                        ),
                        WorkspaceCoachingAlert.created_at >= coaching_cutoff,
                    )
                    .order_by(WorkspaceCoachingAlert.created_at.desc())
                    .limit(20)
                    .all()
                )
        except Exception:
            logging.getLogger(__name__).warning(
                "coaching alerts unavailable for notification feed", exc_info=True
            )
            coaching_rows = []
        for alert in coaching_rows:
            if alert.status in ("pending", "approved"):
                nid = f"coaching_alert_{alert.id}"
                if nid in dismissed:
                    continue
                providers = alert.providers if isinstance(alert.providers, list) else []
                prov_txt = ", ".join(str(p) for p in providers[:3]) if providers else "workspace"
                signal_n = int(alert.signal_count or 0)
                body_parts = [alert.summary] if alert.summary else []
                if alert.suggested_focus:
                    body_parts.append(f"Suggested focus: {alert.suggested_focus}")
                if signal_n:
                    body_parts.append(
                        f"{signal_n} signal{'s' if signal_n != 1 else ''} in {prov_txt}."
                    )
                items.append(
                    _serialize(
                        nid,
                        "coaching_alert",
                        alert.title or "Coaching signal needs attention",
                        " ".join(x for x in body_parts if x) or None,
                        alert.created_at or datetime.now(timezone.utc),
                        read_ids,
                        action_url="/workspace#coaching-alerts",
                        action_label="Review signals",
                    )
                )
            elif alert.status == "course_generated" and alert.course_id and alert.generation_job_id:
                job = (
                    db.query(HatchLibraryCourseGenerationJob)
                    .filter(HatchLibraryCourseGenerationJob.id == alert.generation_job_id)
                    .first()
                )
                job_status = str(job.status or "") if job else ""
                if job_status in ("queued", "running"):
                    nid = f"coaching_course_generating_{alert.id}"
                    if nid in dismissed:
                        continue
                    pct = int(job.progress_pct or 0) if job else 0
                    items.append(
                        _serialize(
                            nid,
                            "coaching_alert",
                            f"Generating course: {alert.title}",
                            job.step_label or f"Building training content ({pct}% complete).",
                            job.updated_at
                            or alert.updated_at
                            or alert.created_at
                            or datetime.now(timezone.utc),
                            read_ids,
                            action_url="/workspace#coaching-alerts",
                            action_label="View progress",
                        )
                    )
                elif job_status == "complete":
                    nid = f"coaching_course_ready_{alert.id}"
                    if nid in dismissed:
                        continue
                    items.append(
                        _serialize(
                            nid,
                            "coaching_course_ready",
                            f"Training course ready: {alert.title}",
                            alert.suggested_focus
                            or "Generated from workspace coaching signals. Review and assign in the library.",
                            alert.updated_at or alert.created_at or datetime.now(timezone.utc),
                            read_ids,
                            action_url=f"/library/courses/{alert.course_id}",
                            action_label="Open course",
                        )
                    )

    if profile and profile.organization_id and any(n.get("type") == "dna_gaps" for n in items):
        live = _live_dna_overall(db, active_org_id(profile, db))
        if live is not None and live >= DNA_GAPS_ALERT_MAX_PERCENT:
            items = [n for n in items if n.get("type") != "dna_gaps"]

    return dedupe_notifications(items)


def _live_dna_overall(db: Session, organization_id: Any) -> Optional[int]:
    from app.models.company_dna import CompanyDna

    row = (
        db.query(CompanyDna.health_scores)
        .filter(CompanyDna.organization_id == organization_id)
        .first()
    )
    if not row or not isinstance(row[0], dict):
        return None
    try:
        return int(round(float(row[0].get("overall") or 0)))
    except (TypeError, ValueError):
        return None


def notification_is_read(n: Dict[str, Any]) -> bool:
    """Treat only real true values as read — string \"false\" must not count as read."""
    v = n.get("is_read")
    if v is True:
        return True
    if v is False or v is None:
        return False
    if isinstance(v, (int, float)):
        return v == 1
    if isinstance(v, str):
        return v.strip().lower() in ("1", "true", "yes")
    return False


def sort_and_filter(
    items: List[Dict[str, Any]],
    tab: str,
) -> List[Dict[str, Any]]:
    tab_l = tab.lower().strip()
    out: List[Dict[str, Any]] = []
    for n in items:
        nt = n.get("type") or ""
        if not tab_matches_filter(tab_l, str(nt)):
            continue
        read = notification_is_read(n)
        if tab_l == "unread" and read:
            continue
        if tab_l == "read" and not read:
            continue
        n["is_read"] = read
        out.append(n)
    out.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return out


def count_unread(items: List[Dict[str, Any]]) -> int:
    return sum(1 for n in items if not notification_is_read(n))


def get_inbox_summary(db: Session, user_id: Any, profile: Optional[Profile]) -> Dict[str, Any]:
    """Short stats for the notifications header (streak, invite counts)."""
    uid = _as_uuid(user_id)
    _sync_invitation_statuses(db, profile, user_id)
    gam = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
    streak_current = int(gam.streak_current or 0) if gam else 0
    streak_longest = int(gam.streak_longest or 0) if gam else 0
    xp_total = int(gam.xp_total or 0) if gam else 0

    now = datetime.now(timezone.utc)
    pending_sent = (
        db.query(func.count(TeamInvitation.id))
        .filter(
            TeamInvitation.invited_by_id == uid,
            TeamInvitation.status == "pending",
            TeamInvitation.expires_at >= now,
        )
        .scalar()
        or 0
    )

    email = (profile.email or "").strip().lower() if profile else ""
    pending_recv = 0
    if email:
        pending_recv = (
            db.query(func.count(TeamInvitation.id))
            .filter(
                func.lower(TeamInvitation.email) == email,
                TeamInvitation.status == "pending",
                TeamInvitation.expires_at >= now,
                TeamInvitation.invited_by_id != uid,
            )
            .scalar()
            or 0
        )

    return {
        "streak_current": streak_current,
        "streak_longest": streak_longest,
        "xp_total": xp_total,
        "pending_team_invites_sent": int(pending_sent),
        "pending_team_invites_received": int(pending_recv),
    }


def compute_tab_counts(all_items: List[Dict[str, Any]]) -> Dict[str, int]:
    """Unread counts per tab (for UI badges)."""
    unread = [n for n in all_items if not notification_is_read(n)]
    total_unread = len(unread)
    counts: Dict[str, int] = {
        "all": total_unread,
        "unread": total_unread,
        "achievements": 0,
        "streak": 0,
        "team": 0,
        "system": 0,
    }
    for n in unread:
        nt = str(n.get("type") or "")
        if tab_matches_filter("achievements", nt):
            counts["achievements"] += 1
        if tab_matches_filter("streak", nt):
            counts["streak"] += 1
        if tab_matches_filter("team", nt):
            counts["team"] += 1
        if tab_matches_filter("system", nt):
            counts["system"] += 1
    return counts


_FEED_CACHE_TTL_SEC = 45.0
_feed_cache: Dict[str, tuple[float, str, List[Dict[str, Any]]]] = {}


def _inbox_stamp(profile: Optional[Profile]) -> str:
    """Read/dismiss/pushed state lives on the profile. Keying the cache on it means a
    write handled by another API instance invalidates this instance's copy too."""
    od = profile.onboarding_data if profile is not None else None
    inbox = od.get(INBOX_KEY) if isinstance(od, dict) else None
    if not isinstance(inbox, dict):
        return ""
    blob = json.dumps(inbox, sort_keys=True, default=str)
    return hashlib.sha1(blob.encode("utf-8")).hexdigest()


def build_notifications_cached(
    db: Session, user_id: Any, profile: Optional[Profile]
) -> List[Dict[str, Any]]:
    """TTL cache — notification feed is expensive and polled often from the client."""
    key = str(_as_uuid(user_id))
    synced = _sync_invitation_statuses(db, profile, user_id)
    if synced:
        _feed_cache.pop(key, None)
    now = time.monotonic()
    stamp = _inbox_stamp(profile)
    hit = _feed_cache.get(key)
    if hit and (now - hit[0]) < _FEED_CACHE_TTL_SEC and hit[1] == stamp:
        return [dict(n) for n in hit[2]] + _flock_items(db, user_id)
    items = build_notifications(db, user_id, profile)
    _feed_cache[key] = (now, stamp, items)
    return [dict(n) for n in items] + _flock_items(db, user_id)


def _flock_items(db: Session, user_id: Any) -> List[Dict[str, Any]]:
    """Flock rows live in their own table and are read fresh, outside the TTL cache above."""
    from app.features.deal_feed.notifications import flock_inbox_items

    try:
        with db.begin_nested():
            return flock_inbox_items(db, _as_uuid(user_id))
    except Exception:
        logging.getLogger(__name__).exception("flock notifications unavailable")
        return []


def invalidate_notification_feed_cache(user_id: Any) -> None:
    key = str(_as_uuid(user_id))
    _feed_cache.pop(key, None)
    _unread_badge_cache.pop(key, None)


_UNREAD_BADGE_TTL_SEC = 20.0
_unread_badge_cache: dict[str, tuple[float, int, str]] = {}


def unread_count_for_badge(db: Session, user_id: Any, profile: Optional[Profile]) -> int:
    """Bell badge — reuses feed TTL cache; skips full-list sort."""
    uid = _as_uuid(user_id)
    key = str(uid)
    stamp = _inbox_stamp(profile)
    now = time.monotonic()
    badge_hit = _unread_badge_cache.get(key)
    if badge_hit and (now - badge_hit[0]) < _UNREAD_BADGE_TTL_SEC and badge_hit[2] == stamp:
        return badge_hit[1]

    raw = build_notifications_cached(db, uid, profile)
    raw = filter_notifications_for_profile(raw, profile)
    count = count_unread(raw)
    _unread_badge_cache[key] = (now, count, stamp)
    return count
