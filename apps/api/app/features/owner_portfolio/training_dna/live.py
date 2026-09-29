"""Load live Company Information + Hatch LMS for Training & Company Information."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.company_dna import CompanyDna
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.profiles import Profile

from .algorithms import utcnow


def aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if getattr(dt, "tzinfo", None) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def dna_overall_pct(dna: CompanyDna | None) -> float | None:
    if not dna or not isinstance(dna.health_scores, dict):
        return None
    try:
        val = dna.health_scores.get("overall")
        return float(val) if val is not None else None
    except (TypeError, ValueError):
        return None


def load_dna_map(db: Session, units: list[Organization]) -> dict[UUID, CompanyDna]:
    if not units:
        return {}
    try:
        rows = (
            db.query(CompanyDna).filter(CompanyDna.organization_id.in_([u.id for u in units])).all()
        )
        return {row.organization_id: row for row in rows}
    except Exception:
        db.rollback()
        return {}


@dataclass
class LiveLms:
    modules: list[HatchModule] = field(default_factory=list)
    courses: dict[UUID, HatchCourse] = field(default_factory=dict)
    progress: list[HatchModuleProgress] = field(default_factory=list)
    enrollments: list[HatchEnrollment] = field(default_factory=list)
    progress_by_module_org: dict[tuple[UUID, UUID], list[HatchModuleProgress]] = field(
        default_factory=dict
    )
    enroll_org: dict[UUID, UUID] = field(default_factory=dict)
    enroll_user: dict[UUID, UUID] = field(default_factory=dict)
    profiles: dict[UUID, Profile] = field(default_factory=dict)


def load_lms(db: Session, units: list[Organization]) -> LiveLms:
    org_ids = [u.id for u in units]
    bundle = LiveLms()
    if not org_ids:
        return bundle

    enrollments = (
        db.query(HatchEnrollment).filter(HatchEnrollment.organization_id.in_(org_ids)).all()
    )
    bundle.enrollments = enrollments
    enroll_ids = [e.id for e in enrollments]
    for e in enrollments:
        bundle.enroll_org[e.id] = e.organization_id
        bundle.enroll_user[e.id] = e.user_id

    courses = (
        db.query(HatchCourse)
        .filter(HatchCourse.organization_id.in_(org_ids), HatchCourse.status != "archived")
        .all()
    )
    course_ids = {c.id for c in courses}
    for e in enrollments:
        if e.course_id:
            course_ids.add(e.course_id)
    extra = []
    missing = [cid for cid in course_ids if cid not in {c.id for c in courses}]
    if missing:
        extra = db.query(HatchCourse).filter(HatchCourse.id.in_(missing)).all()
    for c in list(courses) + extra:
        bundle.courses[c.id] = c

    modules: list[HatchModule] = []
    if course_ids:
        modules = (
            db.query(HatchModule)
            .filter(HatchModule.course_id.in_(list(course_ids)))
            .order_by(HatchModule.order_index.asc())
            .all()
        )
    bundle.modules = modules

    progress: list[HatchModuleProgress] = []
    if enroll_ids:
        progress = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(enroll_ids))
            .all()
        )
    bundle.progress = progress
    by: dict[tuple[UUID, UUID], list[HatchModuleProgress]] = defaultdict(list)
    for p in progress:
        org_id = bundle.enroll_org.get(p.enrollment_id)
        if org_id is None:
            continue
        by[(p.module_id, org_id)].append(p)
    bundle.progress_by_module_org = dict(by)

    user_ids = {e.user_id for e in enrollments}
    if user_ids:
        for prof in db.query(Profile).filter(Profile.id.in_(list(user_ids))).all():
            bundle.profiles[prof.id] = prof
    return bundle


def weekly_avg(
    pairs: list[tuple[datetime, float]], *, n: int = 10, now: datetime | None = None
) -> list[float]:
    """Mean value per week for the last n weeks. Empty weeks are omitted."""
    now = aware(now) or utcnow()
    buckets: list[list[float]] = [[] for _ in range(n)]
    for dt, val in pairs:
        adt = aware(dt)
        if adt is None:
            continue
        weeks_ago = int((now - adt).total_seconds() // (7 * 86400))
        if weeks_ago < 0 or weeks_ago >= n:
            continue
        buckets[n - 1 - weeks_ago].append(float(val))
    return [round(sum(b) / len(b), 1) for b in buckets if b]


def weekly_counts(
    dates: list[datetime], *, n: int = 10, now: datetime | None = None
) -> list[float]:
    now = aware(now) or utcnow()
    buckets = [0 for _ in range(n)]
    any_hit = False
    for dt in dates:
        adt = aware(dt)
        if adt is None:
            continue
        weeks_ago = int((now - adt).total_seconds() // (7 * 86400))
        if weeks_ago < 0 or weeks_ago >= n:
            continue
        buckets[n - 1 - weeks_ago] += 1
        any_hit = True
    if not any_hit:
        return []
    return [float(v) for v in buckets]


def module_tags(mod: HatchModule) -> dict[str, str | None]:
    meta = mod.module_metadata if isinstance(mod.module_metadata, dict) else {}
    objection = meta.get("objection_type") or meta.get("objection")
    product = meta.get("product_line") or meta.get("product")
    stage = meta.get("onboarding_stage")
    if not stage and mod.order_index is not None:
        stage = f"Module {int(mod.order_index) + 1}"
    return {
        "objection_type": str(objection).strip() if objection else None,
        "product_line": str(product).strip() if product else None,
        "onboarding_stage": str(stage).strip() if stage else None,
    }


def module_preview(mod: HatchModule) -> str:
    desc = (mod.description or "").strip()
    if desc:
        return desc[:400]
    return (mod.title or "Untitled module").strip()


def tokens(text: str) -> set[str]:
    return {
        p
        for p in "".join(ch.lower() if ch.isalnum() else " " for ch in text).split()
        if len(p) >= 4
    }


def module_matches_text(mod: HatchModule, hay: str) -> bool:
    needle = tokens(hay)
    if not needle:
        return False
    blob = f"{mod.title or ''} {mod.description or ''}"
    return bool(needle & tokens(blob))
