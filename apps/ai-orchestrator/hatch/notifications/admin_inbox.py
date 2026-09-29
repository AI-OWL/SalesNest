"""
Push admin-facing notifications into profiles.onboarding_data.notification_inbox.pushed_items.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

from sqlalchemy import func

from app.features.auth.role_model import is_admin_role
from app.features.client_compat import notification_feed as nf

logger = logging.getLogger(__name__)

# Thresholds — confirm with product before changing defaults.
REP_STALLED_INACTIVE_DAYS = 7
SKILL_DROP_ALERT_MIN_PERCENT = 10
DNA_COMPLETENESS_ALERT_MAX_PERCENT = 70
BILLING_SEAT_WARNING_RATIO = 0.8
TEAM_MILESTONE_MIN_COMPLETION_PERCENT = 50
WEEKLY_INSIGHT_MIN_DAYS = 7


def _notification_body(text: Optional[str]) -> Optional[str]:
    if text is None:
        return None
    cleaned = str(text).strip()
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


def _inbox_root(profile: Any) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    return od, inbox


def _persist_inbox(profile: Any, od: Dict[str, Any], inbox: Dict[str, Any]) -> None:
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def _iso_week_key(dt: Optional[datetime] = None) -> str:
    dt = dt or datetime.now(timezone.utc)
    year, week, _ = dt.isocalendar()
    return f"{year}-W{week:02d}"


def _days_since_last_sent(inbox: Dict[str, Any], key: str, min_days: int) -> bool:
    """True when enough time has passed since the last push for this insight key."""
    last_raw = inbox.get(key)
    if not last_raw:
        return True
    try:
        last_sent = datetime.fromisoformat(str(last_raw).replace("Z", "+00:00"))
        if last_sent.tzinfo is None:
            last_sent = last_sent.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - last_sent >= timedelta(days=min_days)
    except (ValueError, TypeError):
        return True


def _mark_insight_sent(profile: Any, inbox_key: str) -> None:
    od, inbox = _inbox_root(profile)
    inbox = {**inbox, inbox_key: datetime.now(timezone.utc).isoformat()}
    _persist_inbox(profile, od, inbox)


def _notify_org_admins(
    db: Any,
    *,
    organization_id: Any,
    build_item: Callable[[Any], Optional[Dict[str, Any]]],
    exclude_profile_id: Optional[Any] = None,
) -> int:
    from app.models.profiles import Profile

    admins = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .all()
    )
    notified = 0
    for admin in admins:
        if not is_admin_role(admin.role):
            continue
        if exclude_profile_id and str(admin.id) == str(exclude_profile_id):
            continue
        item = build_item(admin)
        if not item:
            continue
        _append_inbox_item(admin, item)
        notified += 1
    return notified


def _rep_display_name(profile: Any, fallback_email: str = "") -> str:
    name = (getattr(profile, "full_name", None) or "").strip()
    if name:
        return name
    email = (getattr(profile, "email", None) or fallback_email or "").strip()
    if email:
        return email.split("@")[0].replace(".", " ").title() or email
    return "A rep"


def notify_admin_invite_accepted(
    db: Any,
    *,
    invitation: Any,
    rep_profile: Any,
) -> int:
    """Notify the inviter when a rep accepts a team invite."""
    inviter_id = getattr(invitation, "invited_by_id", None)
    if not inviter_id:
        return 0

    from app.models.profiles import Profile

    inviter = db.query(Profile).filter(Profile.id == inviter_id).first()
    if not inviter or not is_admin_role(inviter.role):
        return 0

    rep_name = _rep_display_name(rep_profile, str(getattr(invitation, "email", "") or ""))
    now = datetime.now(timezone.utc)
    nid = nf._invite_notification_id(invitation.id)
    _append_inbox_item(
        inviter,
        {
            "id": nid,
            "type": "invite_accepted",
            "title": f"{rep_name} joined your workspace.",
            "body": _notification_body(
                f"{rep_name} accepted your invitation and now has access according to the role you assigned."
            ),
            "created_at": now.isoformat(),
            "action_url": "/settings?tab=team",
            "action_label": "View team",
            "metadata": {
                "invitation_id": str(invitation.id),
                "rep_id": str(getattr(rep_profile, "id", "")),
                "rep_name": rep_name,
            },
        },
    )
    return 1


def notify_admin_invites_expired_batch(
    db: Any,
    *,
    invited_by_id: Any,
    expired_count: int,
) -> int:
    """Batch expired invites into one admin notification (not one per invite)."""
    if expired_count <= 0:
        return 0

    from app.models.profiles import Profile

    admin = db.query(Profile).filter(Profile.id == invited_by_id).first()
    if not admin or not is_admin_role(admin.role):
        return 0

    count = int(expired_count)
    label = "invite" if count == 1 else "invites"
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        admin,
        {
            "id": "invite_expired_batch",
            "type": "invite_expired",
            "title": f"{count} {label} expired. Resend or remove.",
            "body": _notification_body(
                f"{count} team {label} expired without acceptance. "
                "Resend from Team settings or remove stale invites."
            ),
            "created_at": now.isoformat(),
            "action_url": "/settings?tab=team",
            "action_label": "Manage invites",
            "metadata": {"expired_count": count},
        },
    )
    return 1


def notify_admin_module_generation_ready(
    db: Any,
    *,
    organization_id: Any,
    module_title: str,
    module_id: Any,
    course_id: Any,
) -> int:
    """Notify org admins when library AI content generation completes for a module."""
    title = (module_title or "Module").strip() or "Module"
    now = datetime.now(timezone.utc)
    mid = str(module_id)
    cid = str(course_id)

    def build_item(admin: Any) -> Dict[str, Any]:
        return {
            "id": f"module_generation_ready_{mid}",
            "type": "module_generation_ready",
            "title": f"Your {title} module is ready to review.",
            "body": _notification_body(
                f"AI content generation finished for «{title}». Review blocks and publish when ready."
            ),
            "created_at": now.isoformat(),
            "action_url": f"/library/courses/{cid}/modules/{mid}",
            "action_label": "Review module",
            "metadata": {
                "module_id": mid,
                "course_id": cid,
                "module_title": title,
            },
        }

    return _notify_org_admins(db, organization_id=organization_id, build_item=build_item)


def _seat_usage_copy(
    *,
    active: int,
    pending: int,
    limit: int,
    plan_type: str,
) -> tuple[str, str, int]:
    occupied = active + pending
    over = max(occupied - limit, 0)
    pct = int(round((occupied / limit) * 100)) if limit > 0 else 0
    member_label = "member" if active == 1 else "members"
    invite_label = "invite" if pending == 1 else "invites"
    math_line = (
        f"{active} active {member_label} plus {pending} pending {invite_label} "
        f"equals {occupied} occupied seats on a {limit} seat plan."
    )
    if over > 0:
        over_label = "seat" if over == 1 else "seats"
        body = (
            f"{math_line} That is {over} {over_label} over the limit. "
            "Upgrade your plan or revoke pending invites before adding more members."
        )
    else:
        body = (
            f"{math_line} That is {pct}% of the limit. "
            "Upgrade your plan or revoke pending invites before adding more members."
        )
    title = f"Seat usage is {occupied} of {limit} on the {plan_type} plan."
    return title, body, pct


def notify_admin_billing_seats_warning(
    db: Any,
    *,
    organization_id: Any,
    used: int,
    limit: int,
    plan_type: str = "free",
    active: Optional[int] = None,
    pending: Optional[int] = None,
) -> int:
    """Notify admins when seat usage approaches the plan limit."""
    if limit <= 0:
        return 0
    active_n = int(active) if active is not None else int(used)
    pending_n = int(pending) if pending is not None else 0
    occupied = active_n + pending_n
    if occupied <= 0:
        occupied = int(used)
        active_n = occupied
        pending_n = 0
    ratio = occupied / limit
    if ratio < BILLING_SEAT_WARNING_RATIO:
        return 0

    now = datetime.now(timezone.utc)
    title, body, pct = _seat_usage_copy(
        active=active_n,
        pending=pending_n,
        limit=limit,
        plan_type=plan_type,
    )

    def build_item(admin: Any) -> Dict[str, Any]:
        return {
            "id": "billing_seats_warning",
            "type": "billing_seats",
            "title": title,
            "body": _notification_body(body),
            "created_at": now.isoformat(),
            "action_url": "/owner/cost-analysis",
            "action_label": "Open Cost Analysis",
            "metadata": {
                "used": occupied,
                "active": active_n,
                "pending": pending_n,
                "limit": limit,
                "over": max(occupied - limit, 0),
                "plan_type": plan_type,
                "usage_percent": pct,
            },
        }

    return _notify_org_admins(db, organization_id=organization_id, build_item=build_item)


def notify_admin_password_changed(db: Any, *, profile: Any) -> bool:
    """Confirm password change to the account holder (admin or rep)."""
    if not profile:
        return False
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        profile,
        {
            "id": "security_password_changed",
            "type": "security",
            "title": "Your password was changed.",
            "body": _notification_body(
                "If you did not make this change, contact your workspace admin immediately."
            ),
            "created_at": now.isoformat(),
            "action_url": "/settings?tab=security",
            "action_label": "Security settings",
        },
    )
    return True


def maybe_push_admin_paywall_warning(db: Any, *, organization_id: Any) -> int:
    from app.features.invitations.service import check_paywall

    paywall = check_paywall(db, organization_id)
    active = int(paywall.get("active_member_count") or 0)
    pending = int(paywall.get("pending_invite_count") or 0)
    used = int(paywall.get("team_member_count") or (active + pending))
    limit = int(paywall.get("team_member_limit") or 0)
    plan = str(paywall.get("current_plan") or "free")
    return notify_admin_billing_seats_warning(
        db,
        organization_id=organization_id,
        used=used,
        limit=limit,
        plan_type=plan,
        active=active,
        pending=pending,
    )


def _rep_last_training_at(db: Any, rep_id: Any) -> Optional[datetime]:
    from app.models import XpEvent
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress

    uid = str(rep_id)
    last: Optional[datetime] = None

    xp_row = (
        db.query(XpEvent.created_at)
        .filter(XpEvent.user_id == uid, XpEvent.event_type == "training")
        .order_by(XpEvent.created_at.desc())
        .first()
    )
    if xp_row and xp_row[0]:
        last = xp_row[0]

    mp_row = (
        db.query(HatchModuleProgress.completed_at)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(
            HatchEnrollment.user_id == rep_id,
            HatchModuleProgress.status == "completed",
            HatchModuleProgress.completed_at.isnot(None),
        )
        .order_by(HatchModuleProgress.completed_at.desc())
        .first()
    )
    if mp_row and mp_row[0]:
        ts = mp_row[0]
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if last is None or ts > last:
            last = ts

    try:
        from app.features.gamification.engine import _course_practice_dates_for_user

        for d in _course_practice_dates_for_user(db, uid):
            ts = datetime.combine(d, datetime.min.time(), tzinfo=timezone.utc)
            if last is None or ts > last:
                last = ts
    except Exception:
        pass

    return last


def _count_stalled_reps(db: Any, organization_id: Any, inactive_days: int) -> int:
    from app.features.invitations.service import normalize_invite_role
    from app.models.profiles import Profile

    cutoff = datetime.now(timezone.utc) - timedelta(days=inactive_days)
    reps = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .all()
    )
    count = 0
    for rep in reps:
        if normalize_invite_role(rep.role) != "salesrep":
            continue
        last = _rep_last_training_at(db, rep.id)
        if last is None or last < cutoff:
            count += 1
    return count


def maybe_push_admin_rep_stalled(db: Any, *, admin_profile: Any) -> bool:
    org_id = getattr(admin_profile, "organization_id", None)
    if not org_id or not is_admin_role(admin_profile.role):
        return False

    _, inbox = _inbox_root(admin_profile)
    if not _days_since_last_sent(inbox, "rep_stalled_last_sent", WEEKLY_INSIGHT_MIN_DAYS):
        return False

    count = _count_stalled_reps(db, org_id, REP_STALLED_INACTIVE_DAYS)
    if count <= 0:
        return False

    days = REP_STALLED_INACTIVE_DAYS
    rep_label = "rep" if count == 1 else "reps"
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        admin_profile,
        {
            "id": f"rep_stalled_{_iso_week_key(now)}",
            "type": "rep_stalled",
            "title": f"{count} {rep_label} haven't trained in {days} days.",
            "body": _notification_body(
                f"{count} team {rep_label} have no training activity in the last {days} days. "
                "Check team progress and nudge them to resume practice."
            ),
            "created_at": now.isoformat(),
            "action_url": "/hatch/admin/monitoring",
            "action_label": "View team progress",
            "metadata": {"stalled_count": count, "inactive_days": days},
        },
    )
    _mark_insight_sent(admin_profile, "rep_stalled_last_sent")
    return True


def _worst_skill_drop(db: Any, organization_id: Any) -> Optional[Dict[str, Any]]:
    from app.features.invitations.service import normalize_invite_role
    from app.models import Skill, SkillScore
    from app.models.profiles import Profile

    now = datetime.now(timezone.utc)
    days_since_monday = now.weekday()
    period_start = (now - timedelta(days=days_since_monday)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    prev_period = period_start - timedelta(days=7)

    reps = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .all()
    )
    rep_ids = [r.id for r in reps if normalize_invite_role(r.role) == "salesrep"]
    if not rep_ids:
        return None

    worst: Optional[Tuple[float, Any, Any, Any]] = None
    for rep in reps:
        if rep.id not in rep_ids:
            continue
        scores = (
            db.query(SkillScore, Skill)
            .join(Skill, Skill.id == SkillScore.skill_id)
            .filter(
                SkillScore.rep_id == rep.id,
                SkillScore.period_type == "weekly",
                SkillScore.period_start == period_start,
            )
            .all()
        )
        for score_row, skill in scores:
            delta = score_row.delta
            if delta is None:
                prev = (
                    db.query(SkillScore)
                    .filter(
                        SkillScore.rep_id == rep.id,
                        SkillScore.skill_id == skill.id,
                        SkillScore.period_type == "weekly",
                        SkillScore.period_start == prev_period,
                    )
                    .first()
                )
                if prev and score_row.score_normalized is not None and prev.score_normalized is not None:
                    delta = float(score_row.score_normalized) - float(prev.score_normalized)
            if delta is None:
                continue
            drop = -float(delta)
            if drop < SKILL_DROP_ALERT_MIN_PERCENT:
                continue
            if worst is None or drop > worst[0]:
                worst = (drop, rep, skill, score_row)

    if not worst:
        return None
    drop, rep, skill, _score = worst
    return {
        "rep_name": _rep_display_name(rep),
        "skill_name": (skill.name or "skill").strip(),
        "drop_percent": int(round(drop)),
        "rep_id": str(rep.id),
        "skill_id": str(skill.id),
    }


def maybe_push_admin_skill_drop_alert(db: Any, *, admin_profile: Any) -> bool:
    org_id = getattr(admin_profile, "organization_id", None)
    if not org_id or not is_admin_role(admin_profile.role):
        return False

    _, inbox = _inbox_root(admin_profile)
    if not _days_since_last_sent(inbox, "skill_drop_last_sent", WEEKLY_INSIGHT_MIN_DAYS):
        return False

    drop_info = _worst_skill_drop(db, org_id)
    if not drop_info:
        return False

    rep_name = drop_info["rep_name"]
    skill_name = drop_info["skill_name"]
    pct = drop_info["drop_percent"]
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        admin_profile,
        {
            "id": f"coaching_skill_drop_{drop_info['rep_id']}_{drop_info['skill_id']}_{_iso_week_key(now)}",
            "type": "coaching_alert",
            "title": f"{rep_name}'s {skill_name} dropped {pct}% this week.",
            "body": _notification_body(
                f"{rep_name}'s {skill_name} score fell {pct}% compared to last week. "
                "Review heatmap trends and assign targeted practice."
            ),
            "created_at": now.isoformat(),
            "action_url": "/hatch/admin/monitoring",
            "action_label": "Review coaching",
            "metadata": drop_info,
        },
    )
    _mark_insight_sent(admin_profile, "skill_drop_last_sent")
    return True


def maybe_push_admin_dna_gaps(db: Any, *, admin_profile: Any) -> bool:
    org_id = getattr(admin_profile, "organization_id", None)
    if not org_id or not is_admin_role(admin_profile.role):
        return False

    _, inbox = _inbox_root(admin_profile)
    if not _days_since_last_sent(inbox, "dna_gaps_last_sent", WEEKLY_INSIGHT_MIN_DAYS):
        return False

    try:
        from app.features.company_dna.dna_generation_context import get_wire_for_org
        from app.features.company_dna.profile_strength import compute_profile_strength_gaps

        wire = get_wire_for_org(org_id)
        gaps = compute_profile_strength_gaps(wire)
    except Exception as e:
        logger.debug("DNA gap notification skipped: %s", e)
        return False

    overall = int(gaps.overall or 0)
    if overall >= DNA_COMPLETENESS_ALERT_MAX_PERCENT:
        return False

    missing_area = gaps.gaps[0].label if gaps.gaps else "Company Information details"
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        admin_profile,
        {
            "id": f"dna_gaps_{overall}_{_iso_week_key(now)}",
            "type": "dna_gaps",
            "title": f"DNA at {overall}%. Add {missing_area} to improve training.",
            "body": _notification_body(
                f"Company Information is {overall}% complete. Strengthen {missing_area} to improve "
                "AI-generated training quality."
            ),
            "created_at": now.isoformat(),
            "action_url": "/company-dna",
            "action_label": "Complete DNA",
            "metadata": {
                "overall_percent": overall,
                "missing_area": missing_area,
            },
        },
    )
    _mark_insight_sent(admin_profile, "dna_gaps_last_sent")
    return True


def _team_milestone_completion(db: Any, organization_id: Any) -> Optional[Dict[str, Any]]:
    from app.features.invitations.service import normalize_invite_role
    from app.models.hatch_courses import HatchCourse
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress
    from app.models.hatch_modules import HatchModule
    from app.models.profiles import Profile

    course = (
        db.query(HatchCourse)
        .filter(
            HatchCourse.organization_id == organization_id,
            HatchCourse.status == "published",
        )
        .order_by(HatchCourse.updated_at.desc())
        .first()
    )
    if not course:
        return None

    first_module = (
        db.query(HatchModule)
        .filter(HatchModule.course_id == course.id)
        .order_by(HatchModule.order_index.asc())
        .first()
    )
    if not first_module:
        return None

    reps = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .all()
    )
    rep_ids = [r.id for r in reps if normalize_invite_role(r.role) == "salesrep"]
    if not rep_ids:
        return None

    enrolled_ids = {
        row[0]
        for row in db.query(HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id == organization_id,
            HatchEnrollment.course_id == course.id,
            HatchEnrollment.user_id.in_(rep_ids),
        )
        .all()
    }
    denominator = len(enrolled_ids) if enrolled_ids else len(rep_ids)
    if denominator <= 0:
        return None

    completed = (
        db.query(HatchModuleProgress.id)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(
            HatchEnrollment.organization_id == organization_id,
            HatchEnrollment.course_id == course.id,
            HatchModuleProgress.module_id == first_module.id,
            HatchModuleProgress.status == "completed",
        )
        .count()
    )
    pct = int(round(100 * completed / denominator))
    if pct < TEAM_MILESTONE_MIN_COMPLETION_PERCENT:
        return None

    milestone_name = (first_module.title or "Week 1 onboarding").strip()
    return {
        "percent": pct,
        "milestone_name": milestone_name,
        "module_id": str(first_module.id),
        "course_id": str(course.id),
        "completed_count": completed,
        "denominator": denominator,
    }


def maybe_push_admin_team_milestone(db: Any, *, admin_profile: Any) -> bool:
    org_id = getattr(admin_profile, "organization_id", None)
    if not org_id or not is_admin_role(admin_profile.role):
        return False

    _, inbox = _inbox_root(admin_profile)
    if not _days_since_last_sent(inbox, "team_milestone_last_sent", WEEKLY_INSIGHT_MIN_DAYS):
        return False

    milestone = _team_milestone_completion(db, org_id)
    if not milestone:
        return False

    pct = milestone["percent"]
    name = milestone["milestone_name"]
    now = datetime.now(timezone.utc)
    _append_inbox_item(
        admin_profile,
        {
            "id": f"team_milestone_{milestone['module_id']}_{pct}_{_iso_week_key(now)}",
            "type": "team_milestone",
            "title": f"{pct}% of reps finished {name}.",
            "body": _notification_body(
                f"{milestone['completed_count']} of {milestone['denominator']} enrolled reps "
                f"completed «{name}»."
            ),
            "created_at": now.isoformat(),
            "action_url": "/hatch/admin/monitoring",
            "action_label": "View progress",
            "metadata": milestone,
        },
    )
    _mark_insight_sent(admin_profile, "team_milestone_last_sent")
    return True


def _weekly_module_completions(db: Any, organization_id: Any) -> List[Dict[str, Any]]:
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress
    from app.models.hatch_modules import HatchModule

    week_start = datetime.now(timezone.utc) - timedelta(days=7)
    rows = (
        db.query(HatchModule.id, HatchModule.title, func.count(HatchModuleProgress.id))
        .join(HatchModuleProgress, HatchModuleProgress.module_id == HatchModule.id)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(
            HatchEnrollment.organization_id == organization_id,
            HatchModuleProgress.status == "completed",
            HatchModuleProgress.completed_at >= week_start,
        )
        .group_by(HatchModule.id, HatchModule.title)
        .having(func.count(HatchModuleProgress.id) > 0)
        .all()
    )
    out: List[Dict[str, Any]] = []
    for module_id, title, count in rows:
        out.append(
            {
                "module_id": str(module_id),
                "module_title": (title or "Module").strip() or "Module",
                "count": int(count),
            }
        )
    return out


def maybe_push_admin_module_completed_weekly(db: Any, *, admin_profile: Any) -> int:
    org_id = getattr(admin_profile, "organization_id", None)
    if not org_id or not is_admin_role(admin_profile.role):
        return 0

    _, inbox = _inbox_root(admin_profile)
    if not _days_since_last_sent(inbox, "module_completed_weekly_last_sent", WEEKLY_INSIGHT_MIN_DAYS):
        return 0

    week_key = _iso_week_key()
    pushed = 0
    for row in _weekly_module_completions(db, org_id):
        count = row["count"]
        title = row["module_title"]
        rep_label = "rep" if count == 1 else "reps"
        now = datetime.now(timezone.utc)
        _append_inbox_item(
            admin_profile,
            {
                "id": f"module_completed_weekly_{row['module_id']}_{week_key}",
                "type": "module_completed_weekly",
                "title": f"{count} {rep_label} completed {title} this week.",
                "body": _notification_body(
                    f"{count} team {rep_label} finished «{title}» in the last 7 days."
                ),
                "created_at": now.isoformat(),
                "action_url": "/hatch/admin/monitoring",
                "action_label": "View completions",
                "metadata": row,
            },
        )
        pushed += 1

    if pushed:
        _mark_insight_sent(admin_profile, "module_completed_weekly_last_sent")
    return pushed


def maybe_push_admin_insights(db: Any, *, admin_profile: Any) -> None:
    """Push batched admin insight notifications (rate-limited via inbox metadata)."""
    if not admin_profile or not is_admin_role(admin_profile.role):
        return
    try:
        maybe_push_admin_rep_stalled(db, admin_profile=admin_profile)
        maybe_push_admin_skill_drop_alert(db, admin_profile=admin_profile)
        maybe_push_admin_dna_gaps(db, admin_profile=admin_profile)
        maybe_push_admin_team_milestone(db, admin_profile=admin_profile)
        maybe_push_admin_module_completed_weekly(db, admin_profile=admin_profile)
        if admin_profile.organization_id:
            maybe_push_admin_paywall_warning(db, organization_id=admin_profile.organization_id)
    except Exception as e:
        logger.debug("Admin insight push skipped: %s", e)


def on_invitations_expired_sync(
    db: Any,
    *,
    inviter_counts: Dict[Any, int],
) -> None:
    """After sync_expired_invitations marks rows expired, batch-notify inviters."""
    if not inviter_counts:
        return
    try:
        for inviter_id, count in inviter_counts.items():
            if count > 0:
                notify_admin_invites_expired_batch(
                    db, invited_by_id=inviter_id, expired_count=int(count)
                )
    except Exception as e:
        logger.debug("Expired invite batch notify failed: %s", e)
