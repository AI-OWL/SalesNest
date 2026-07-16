"""
Push rep-facing notifications into profiles.onboarding_data.notification_inbox.pushed_items.
"""

from __future__ import annotations

import logging
import math
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set

from app.features.client_compat import notification_feed as nf
from app.lib.human_copy import humanize_display_text

logger = logging.getLogger(__name__)

# Aligns with gamification achievement `score_90` (best_score_at_least: 90).
STRONG_CALL_SCORE_THRESHOLD = 90
XP_MILESTONE_THRESHOLDS: tuple[int, ...] = (100, 500, 1000)
STREAK_MILESTONE_DAYS: tuple[int, ...] = (7, 30, 100)
WORKSPACE_CONNECT_REMINDER_MIN_DAYS = 7


def _notification_body(text: Optional[str]) -> Optional[str]:
    """Normalize optional inbox body copy for the notifications detail modal."""
    if text is None:
        return None
    cleaned = humanize_display_text(str(text).strip())
    if not cleaned:
        return None
    return cleaned[:1200]


def _append_inbox_item(profile: Any, item: Dict[str, Any]) -> None:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed: List[Dict[str, Any]] = list(inbox.get("pushed_items") or [])
    item_id = item.get("id")
    if item_id:
        pushed = [p for p in pushed if p.get("id") != item_id]
    pushed.append(item)
    inbox = {**inbox, "pushed_items": pushed[-50:]}
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def _hours_until_midnight_utc(now: Optional[datetime] = None) -> int:
    now = now or datetime.now(timezone.utc)
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int(math.ceil((tomorrow - now).total_seconds() / 3600)))


def _inbox_root(profile: Any) -> Dict[str, Any]:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    return od, inbox


def _persist_inbox(profile: Any, od: Dict[str, Any], inbox: Dict[str, Any]) -> None:
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def _trained_today(db: Any, user_id: Any, today: date) -> bool:
    from sqlalchemy import Date, cast

    from app.models import XpEvent

    uid = str(user_id)
    xp_today = (
        db.query(XpEvent.id)
        .filter(
            XpEvent.user_id == uid,
            XpEvent.event_type == "training",
            cast(XpEvent.created_at, Date) == today,
        )
        .first()
        is not None
    )
    if xp_today:
        return True

    from app.features.gamification.engine import _course_practice_dates_for_user

    course_dates = _course_practice_dates_for_user(db, uid)
    return today in course_dates


def _session_type_label(channel: Optional[str]) -> str:
    ch = str(channel or "").strip().lower()
    if ch in ("training", "practice", "voice"):
        return "practice session"
    if ch:
        return "call review"
    return "session review"


def notify_rep_module_completed(
    db: Any,
    *,
    rep_profile: Any,
    module_title: str,
    module_id: str,
    next_module_title: Optional[str] = None,
    next_module_id: Optional[str] = None,
) -> bool:
    """Confirm module completion to the rep who finished the module."""
    if not rep_profile:
        return False

    title = humanize_display_text(f"Nice! You finished {module_title}") or f"You finished {module_title}"
    if next_module_title:
        body = humanize_display_text(f"{next_module_title} is unlocked. Keep the momentum going.")
        action_url = (
            f"/hatch/learn/modules/{next_module_id}"
            if next_module_id
            else "/library"
        )
        action_label = "Continue learning"
    else:
        body = None
        action_url = "/library"
        action_label = "View library"

    now = datetime.now(timezone.utc)
    nid = f"module_completed_rep_{module_id}_{rep_profile.id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "module_completed_rep",
            "title": title[:200],
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": action_url,
            "action_label": action_label,
            "metadata": {
                "module_id": module_id,
                "next_module_id": next_module_id,
                "next_module_title": next_module_title,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_certification_result(
    db: Any,
    *,
    rep_profile: Any,
    module_id: str,
    module_title: str,
    session_id: str,
    score: int,
    passing_score: int,
    passed: bool,
    attempt_number: int,
    next_module_title: Optional[str] = None,
) -> bool:
    """Notify rep when a module voice certification attempt is scored."""
    if not rep_profile:
        return False

    now = datetime.now(timezone.utc)
    nid = f"certification_result_{session_id}"
    title = humanize_display_text(
        f"Certification passed: {module_title}"
        if passed
        else f"Not quite yet on {module_title}"
    ) or (
        f"Certification passed: {module_title}"
        if passed
        else f"Certification not passed: {module_title}"
    )
    if passed:
        body = (
            f"You scored {score}% (need {passing_score}% to pass). "
            "Peek at your debrief, then finish the module to unlock what comes next."
        )
        if next_module_title:
            body += f" Next up: {next_module_title}."
        action_label = "Continue module"
    else:
        body = (
            f"You scored {score}% (need {passing_score}% to pass). "
            "No shame in a retry. Jump back in when you are ready."
        )
        if attempt_number > 0:
            body += f" Attempt {attempt_number}."
        action_label = "Retry certification"

    action_url = f"/training/{session_id}/results?mode=hatch_module_assessment"

    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "certification_passed" if passed else "certification_failed",
            "title": title[:200],
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": action_url,
            "action_label": action_label,
            "metadata": {
                "module_id": module_id,
                "session_id": session_id,
                "score": score,
                "passing_score": passing_score,
                "passed": passed,
                "attempt_number": attempt_number,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_manager_feedback(
    db: Any,
    *,
    rep_profile: Any,
    session_id: str,
    channel: Optional[str] = None,
    client_name: Optional[str] = None,
    notes: str,
    manager_name: Optional[str] = None,
) -> bool:
    """Notify rep when a manager saves coaching feedback on a session review."""
    if not rep_profile:
        return False

    notes_clean = (notes or "").strip()
    if not notes_clean:
        return False

    session_label = _session_type_label(channel)
    if client_name and str(client_name).strip():
        title = humanize_display_text(
            f"Your manager left notes on your {session_label} with {str(client_name).strip()}"
        ) or f"New feedback on your {session_label} with {str(client_name).strip()}"
    else:
        title = humanize_display_text(f"Your manager left notes on your {session_label}") or (
            f"New feedback on your {session_label}"
        )

    preview = notes_clean[:160]
    if len(notes_clean) > 160:
        preview += "…"
    manager_txt = (manager_name or "Your manager").strip()
    body = f"{manager_txt} says: {preview}"

    now = datetime.now(timezone.utc)
    nid = f"manager_feedback_{session_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "manager_feedback",
            "title": title[:200],
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": f"/home/call-insights/{session_id}",
            "action_label": "View feedback",
            "metadata": {
                "session_id": session_id,
                "channel": channel,
                "manager_name": manager_txt,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def _training_session_type_label(meta: Dict[str, Any], session_type: Optional[str]) -> str:
    mode = str(meta.get("mode") or "").strip().lower()
    if mode in ("hatch_module_assessment", "hatch_capstone"):
        return "certification"
    st = str(session_type or "").strip().lower()
    if st == "text":
        return "text practice"
    return "practice"


def notify_rep_call_score_ready(
    db: Any,
    *,
    rep_profile: Any,
    session_id: str,
    score: int,
    session_type_label: str = "practice",
) -> bool:
    """Notify rep when a training/roleplay session score is available."""
    if not rep_profile:
        return False

    rounded = int(score)
    title = humanize_display_text(f"Your {session_type_label} scored {rounded}. Debrief is ready.") or (
        f"Your {session_type_label} call scored {rounded}. Review coaching."
    )
    body = _notification_body(
        "Hatch broke down what worked and what to try next. Tap in while it is fresh."
    )
    now = datetime.now(timezone.utc)
    nid = f"call_score_ready_{session_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "call_score_ready",
            "title": title[:200],
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": f"/training/{session_id}/results",
            "action_label": "Review coaching",
            "metadata": {"session_id": session_id, "score": rounded},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_invite_received(
    db: Any,
    *,
    rep_profile: Any,
    organization_name: str,
    invitation_id: str,
    role: str,
) -> bool:
    """Notify rep when they receive a pending team/workspace invite."""
    if not rep_profile:
        return False

    org_name = (organization_name or "a team").strip() or "a team"
    role_txt = (role or "member").replace("_", " ").strip()
    now = datetime.now(timezone.utc)
    nid = f"invite_received_{invitation_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "invite_received",
            "title": humanize_display_text(f"You are invited to join {org_name}.") or (
                f"You've been invited to {org_name}."
            ),
            "body": _notification_body(
                f"They want you as {role_txt}. Accept in Settings and you are in."
            ),
            "created_at": now.isoformat(),
            "action_url": "/settings?tab=team",
            "action_label": "Review invite",
            "metadata": {
                "invitation_id": invitation_id,
                "organization_name": org_name,
                "role": role_txt,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_research_ready(
    db: Any,
    *,
    rep_profile: Any,
    lead_id: str,
    headline: str,
) -> bool:
    """Notify rep when async lead research / enrichment completes."""
    if not rep_profile:
        return False

    now = datetime.now(timezone.utc)
    nid = f"research_complete_{lead_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "research",
            "title": headline[:200],
            "body": _notification_body(
                "Lead research is done. Open Leads for the good stuff: firmographics and talking points."
            ),
            "created_at": now.isoformat(),
            "action_url": "/leads",
            "action_label": "View leads",
            "metadata": {"lead_id": lead_id},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_persona_ready(
    db: Any,
    *,
    rep_profile: Any,
    persona_id: str,
    persona_name: str,
    scenario_label: Optional[str] = None,
) -> bool:
    """Notify rep when a training persona is generated and ready to use."""
    if not rep_profile:
        return False

    label = (scenario_label or persona_name or "your scenario").strip()
    now = datetime.now(timezone.utc)
    nid = f"persona_ready_{persona_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "persona_ready",
            "title": humanize_display_text(f"Your practice buyer for {label} is ready") or (
                f"Prospect research ready for {label}"
            ),
            "body": _notification_body(
                "Persona built. Start a training session and put them to the test."
            ),
            "created_at": now.isoformat(),
            "action_url": "/training",
            "action_label": "Start training",
            "metadata": {"persona_id": persona_id, "persona_name": persona_name},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def maybe_push_invite_received_for_email(
    db: Any,
    *,
    invite_email: str,
    organization_id: Any,
    invitation_id: Any,
    invited_by_id: Any,
    role: str,
) -> bool:
    """Push invite_received when the invitee already has a profile (email match)."""
    from sqlalchemy import func

    from app.models.organizations import Organization
    from app.models.profiles import Profile

    email_norm = (invite_email or "").strip().lower()
    if not email_norm:
        return False

    rep = (
        db.query(Profile)
        .filter(func.lower(Profile.email) == email_norm)
        .first()
    )
    if not rep or str(rep.id) == str(invited_by_id):
        return False

    org = db.query(Organization).filter(Organization.id == organization_id).first()
    org_name = org.name if org and org.name else "your team"
    return notify_rep_invite_received(
        db,
        rep_profile=rep,
        organization_name=org_name,
        invitation_id=str(invitation_id),
        role=role,
    )


def _next_module_title_for_user(db: Any, user_id: Any, module_id: str) -> Optional[str]:
    """Best-effort next module title after the given module (for certification copy)."""
    try:
        from uuid import UUID

        from app.features.hatch_learning.data import HatchLearningData
        from app.models.hatch_modules import HatchModule

        mid = UUID(str(module_id))
        module = db.query(HatchModule).filter(HatchModule.id == mid).first()
        if not module:
            return None
        data = HatchLearningData(db)
        enrollment = data.get_active_enrollment_for_course(str(user_id), module.course_id)
        if not enrollment:
            return None
        nxt = data.get_next_module(module.course_id, module.order_index)
        return (nxt.title if nxt and nxt.title else None)
    except Exception:
        return None


def notify_rep_course_enrolled(
    db: Any,
    *,
    rep_profile: Any,
    course_id: str,
    course_name: str,
    action_url: str = "/library",
) -> bool:
    """Notify rep when enrolled in a Hatch course (module_assigned type)."""
    if not rep_profile:
        return False

    course_label = (course_name or "your course").strip() or "your course"
    now = datetime.now(timezone.utc)
    nid = f"module_assigned_{course_id}_{int(now.timestamp())}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "module_assigned",
            "title": f"You've been enrolled in {course_label}. Start Module 1.",
            "body": _notification_body(
                "Your course is ready in the Library. Open Module 1 to begin."
            ),
            "created_at": now.isoformat(),
            "action_url": action_url,
            "action_label": "Start Module 1",
            "metadata": {"course_id": course_id, "course_name": course_label},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_streak_at_risk(
    db: Any,
    *,
    rep_profile: Any,
    streak_count: int,
    hours_left: Optional[int] = None,
) -> bool:
    if not rep_profile or streak_count <= 0:
        return False

    hours = hours_left if hours_left is not None else _hours_until_midnight_utc()
    now = datetime.now(timezone.utc)
    nid = "streak_risk_today"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "streak_risk",
            "title": humanize_display_text(
                f"{hours} hours left to save your {streak_count} day streak"
            ) or (f"{hours} hours left to keep your {streak_count} day streak.")[:200],
            "body": _notification_body(
                "Do one scored practice or course activity before midnight UTC. Future you will thank present you."
            ),
            "created_at": now.isoformat(),
            "action_url": "/training",
            "action_label": "Protect streak",
            "metadata": {"streak_count": streak_count, "hours_left": hours},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_streak_milestone(
    db: Any,
    *,
    rep_profile: Any,
    milestone_days: int,
) -> bool:
    if not rep_profile or milestone_days not in STREAK_MILESTONE_DAYS:
        return False

    now = datetime.now(timezone.utc)
    nid = f"streak_milestone_{milestone_days}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "streak_milestone",
            "title": humanize_display_text(f"{milestone_days} day streak. You are on a roll.") or (
                f"{milestone_days} day streak. Nice work."
            ),
            "body": _notification_body("Show up again tomorrow and keep the streak alive."),
            "created_at": now.isoformat(),
            "action_url": "/training",
            "action_label": "Keep going",
            "metadata": {"milestone_days": milestone_days},
        },
    )
    od, inbox = _inbox_root(rep_profile)
    notified = set(inbox.get("streak_milestones_notified") or [])
    notified.add(milestone_days)
    inbox = {**inbox, "streak_milestones_notified": sorted(notified)}
    _persist_inbox(rep_profile, od, inbox)
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_call_insight_pending(
    db: Any,
    *,
    rep_profile: Any,
    session_id: str,
    objection_count: int,
    call_day: Optional[date] = None,
) -> bool:
    if not rep_profile or objection_count <= 0:
        return False

    today = datetime.now(timezone.utc).date()
    call_day = call_day or today
    if call_day == today - timedelta(days=1):
        when = "yesterday's call"
    elif call_day == today:
        when = "today's call"
    else:
        when = "your call"

    plural = "objections" if objection_count != 1 else "objection"
    now = datetime.now(timezone.utc)
    nid = f"call_insight_{session_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "call_insight_pending",
            "title": humanize_display_text(
                f"{objection_count} pushback moment{'s' if objection_count != 1 else ''} in {when}"
            ) or (f"{objection_count} {plural} flagged in {when}. Review.")[:200],
            "body": _notification_body(
                "Skim the transcript fixes, then share insights with your manager when you are happy with them."
            ),
            "created_at": now.isoformat(),
            "action_url": f"/home/call-insights/{session_id}",
            "action_label": "Review call",
            "metadata": {
                "session_id": session_id,
                "objection_count": objection_count,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_achievements_unlocked(
    db: Any,
    *,
    rep_profile: Any,
    achievement_codes: List[str],
    batch_key: Optional[str] = None,
) -> bool:
    codes = [c for c in (achievement_codes or []) if str(c).strip()]
    if not rep_profile or not codes:
        return False

    count = len(codes)
    now = datetime.now(timezone.utc)
    key = batch_key or now.strftime("%Y%m%dT%H%M")
    nid = f"achievements_batch_{key}"
    if count == 1:
        title = "Achievement unlocked this session"
        body = f"You earned the {codes[0].replace('_', ' ')} badge."
    else:
        title = f"{count} achievements unlocked this session"
        body = "Open your profile to see what you unlocked."
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "achievement",
            "title": title[:200],
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": "/profile",
            "action_label": "View badges",
            "metadata": {"achievement_codes": codes, "count": count},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_strong_call(
    db: Any,
    *,
    rep_profile: Any,
    session_id: str,
    score: int,
    session_type_label: str = "practice",
) -> bool:
    if not rep_profile or int(score) < STRONG_CALL_SCORE_THRESHOLD:
        return False

    rounded = int(score)
    now = datetime.now(timezone.utc)
    nid = f"perfect_call_{session_id}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "perfect_call",
            "title": humanize_display_text(f"Crushed it. {session_type_label} hit {rounded}.") or (
                f"Excellent call. {session_type_label} scored {rounded}."
            ),
            "body": _notification_body("That was a strong run. Peek at the debrief to steal the playbook."),
            "created_at": now.isoformat(),
            "action_url": f"/training/{session_id}/results",
            "action_label": "View debrief",
            "metadata": {"session_id": session_id, "score": rounded},
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def notify_rep_xp_milestone(
    db: Any,
    *,
    rep_profile: Any,
    milestone_xp: int,
    total_xp: int,
) -> bool:
    if not rep_profile or milestone_xp not in XP_MILESTONE_THRESHOLDS:
        return False

    now = datetime.now(timezone.utc)
    nid = f"xp_milestone_{milestone_xp}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "xp_milestone",
            "title": humanize_display_text(f"You hit {milestone_xp} XP.") or f"You reached {milestone_xp} XP.",
            "body": _notification_body(
                f"You are at {int(total_xp)} XP total. One more practice round keeps you climbing."
            ),
            "created_at": now.isoformat(),
            "action_url": "/hatch/learn/leaderboard",
            "action_label": "View leaderboard",
            "metadata": {"milestone_xp": milestone_xp, "total_xp": int(total_xp)},
        },
    )
    od, inbox = _inbox_root(rep_profile)
    reached = set(inbox.get("xp_milestones_notified") or [])
    reached.add(milestone_xp)
    inbox = {**inbox, "xp_milestones_notified": sorted(reached)}
    _persist_inbox(rep_profile, od, inbox)
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def maybe_notify_leaderboard_rank_change(
    db: Any,
    *,
    rep_profile: Any,
) -> bool:
    if not rep_profile:
        return False

    from app.features.hatch_leaderboard.service import build_hatch_leaderboard

    lb = build_hatch_leaderboard(str(rep_profile.id))
    if not lb:
        return False
    rows, _ = lb
    me = next((r for r in rows if r.user_id == str(rep_profile.id)), None)
    if not me:
        return False

    new_rank = int(me.rank)
    od, inbox = _inbox_root(rep_profile)
    state = inbox.get("leaderboard_state") if isinstance(inbox.get("leaderboard_state"), dict) else {}
    prev_rank = state.get("last_rank")
    state = {**state, "last_rank": new_rank}
    inbox = {**inbox, "leaderboard_state": state}
    _persist_inbox(rep_profile, od, inbox)

    if prev_rank is None or int(prev_rank) == new_rank:
        return False

    now = datetime.now(timezone.utc)
    nid = f"leaderboard_rank_{new_rank}_{int(now.timestamp())}"
    _append_inbox_item(
        rep_profile,
        {
            "id": nid,
            "type": "leaderboard",
            "title": f"You moved to #{new_rank} on the team board.",
            "body": _notification_body(
                f"You moved up from #{int(prev_rank)}. See where you stand against your teammates."
            ),
            "created_at": now.isoformat(),
            "action_url": "/hatch/learn/leaderboard",
            "action_label": "View team board",
            "metadata": {
                "previous_rank": int(prev_rank),
                "new_rank": new_rank,
            },
        },
    )
    nf.invalidate_notification_feed_cache(rep_profile.id)
    return True


def maybe_notify_gamification_side_effects(
    db: Any,
    *,
    rep_profile: Any,
    previous_xp_total: int,
    new_xp_total: int,
    streak_count: int,
    achievements_unlocked: Optional[List[str]] = None,
    batch_key: Optional[str] = None,
) -> None:
    """Push streak, XP milestone, and batched achievement notifications after gamification updates."""
    if not rep_profile:
        return

    today = datetime.now(timezone.utc).date()
    od, inbox = _inbox_root(rep_profile)
    streak_notified = set(inbox.get("streak_milestones_notified") or [])
    xp_notified = set(inbox.get("xp_milestones_notified") or [])

    if streak_count in STREAK_MILESTONE_DAYS and streak_count not in streak_notified:
        notify_rep_streak_milestone(db, rep_profile=rep_profile, milestone_days=streak_count)

    if streak_count > 0 and not _trained_today(db, rep_profile.id, today):
        notify_rep_streak_at_risk(
            db,
            rep_profile=rep_profile,
            streak_count=streak_count,
        )

    for threshold in XP_MILESTONE_THRESHOLDS:
        if (
            previous_xp_total < threshold <= new_xp_total
            and threshold not in xp_notified
        ):
            notify_rep_xp_milestone(
                db,
                rep_profile=rep_profile,
                milestone_xp=threshold,
                total_xp=new_xp_total,
            )

    codes = [c for c in (achievements_unlocked or []) if str(c).strip()]
    if codes:
        notify_rep_achievements_unlocked(
            db,
            rep_profile=rep_profile,
            achievement_codes=codes,
            batch_key=batch_key,
        )

    maybe_notify_leaderboard_rank_change(db, rep_profile=rep_profile)


def maybe_notify_scored_training_session(
    db: Any,
    *,
    session_id: str,
    overall_score: int,
) -> bool:
    """
    After a training session is scored, push certification or call-score notifications.
    Skips hatch_module_assessment for call_score_ready (handled as certification).
    """
    from uuid import UUID

    from sqlalchemy.orm import joinedload

    from app.models.hatch_modules import HatchModule
    from app.models.profiles import Profile
    from app.models.training_sessions import TrainingSession

    try:
        sid = UUID(str(session_id))
    except (TypeError, ValueError):
        return False

    session = (
        db.query(TrainingSession)
        .options(joinedload(TrainingSession.scores))
        .filter(TrainingSession.id == sid)
        .first()
    )
    if not session:
        return False

    rep = db.query(Profile).filter(Profile.id == session.user_id).first()
    if not rep:
        return False

    meta = session.session_metadata if isinstance(session.session_metadata, dict) else {}
    mode = str(meta.get("mode") or "")

    if mode == "hatch_module_assessment":
        return maybe_notify_certification_from_scored_session(
            db, session_id=session_id, overall_score=overall_score
        )

    label = _training_session_type_label(meta, getattr(session, "session_type", None))
    score_int = int(overall_score)
    notify_rep_call_score_ready(
        db,
        rep_profile=rep,
        session_id=str(sid),
        score=score_int,
        session_type_label=label,
    )
    if score_int >= STRONG_CALL_SCORE_THRESHOLD:
        return notify_rep_strong_call(
            db,
            rep_profile=rep,
            session_id=str(sid),
            score=score_int,
            session_type_label=label,
        )
    return True


def maybe_notify_certification_from_scored_session(
    db: Any,
    *,
    session_id: str,
    overall_score: int,
) -> bool:
    """
    After a training session is scored, push certification pass/fail to the rep inbox
    when the session is a hatch module voice assessment.
    """
    from sqlalchemy import text
    from sqlalchemy.orm import joinedload

    from uuid import UUID

    from app.models.hatch_modules import HatchModule
    from app.models.profiles import Profile
    from app.models.session_scores import SessionScore
    from app.models.training_sessions import TrainingSession

    try:
        sid = UUID(str(session_id))
    except (TypeError, ValueError):
        return False

    session = (
        db.query(TrainingSession)
        .options(joinedload(TrainingSession.scores))
        .filter(TrainingSession.id == sid)
        .first()
    )
    if not session:
        return False

    meta = session.session_metadata if isinstance(session.session_metadata, dict) else {}
    if str(meta.get("mode") or "") != "hatch_module_assessment":
        return False

    module_id = str(meta.get("module_id") or "").strip()
    if not module_id:
        return False

    try:
        passing_score = int(meta.get("capstone_passing_score") or meta.get("passingScore") or 65)
    except (TypeError, ValueError):
        passing_score = 65

    score = int(overall_score)
    passed = score >= passing_score

    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    module_title = (module.title if module and module.title else "Module").strip() or "Module"

    rep = db.query(Profile).filter(Profile.id == session.user_id).first()
    if not rep:
        return False

    mid = module_id
    uid = str(session.user_id)
    attempt_rows = (
        db.query(TrainingSession.id)
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(TrainingSession.user_id == uid)
        .filter(text("(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"))
        .filter(text("(training_sessions.metadata->>'module_id') = :mid").bindparams(mid=mid))
        .all()
    )
    attempt_number = len(attempt_rows)
    next_module_title = _next_module_title_for_user(db, session.user_id, module_id)

    return notify_rep_certification_result(
        db,
        rep_profile=rep,
        module_id=module_id,
        module_title=module_title,
        session_id=str(sid),
        score=score,
        passing_score=passing_score,
        passed=passed,
        attempt_number=attempt_number,
        next_module_title=next_module_title if passed else None,
    )
