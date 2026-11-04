"""Self-reported monthly sales goals for the signed-in rep."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from app.core.database import get_db_session
from app.models.profiles import Profile
from app.models.rep_monthly_goal import RepMonthlyGoal

from .schemas import RepMonthlyGoalOut, TeamMonthlyGoalOut, TeamRepGoalRow

DEFAULT_TARGET = Decimal("100000.00")
MONEY_QUANT = Decimal("0.01")


def _money(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def _validate_month(year: int, month: int) -> None:
    if year < 2000 or year > 2100:
        raise ValueError("year out of range")
    if month < 1 or month > 12:
        raise ValueError("month must be 1–12")


def _as_uuid(value: UUID | str) -> UUID:
    return value if isinstance(value, UUID) else UUID(str(value))


def _to_out(row: RepMonthlyGoal | None, year: int, month: int) -> RepMonthlyGoalOut:
    if row is None:
        return RepMonthlyGoalOut(
            year=year,
            month=month,
            sales_amount=Decimal("0.00"),
            target_amount=DEFAULT_TARGET,
            exists=False,
            updated_at=None,
        )
    return RepMonthlyGoalOut(
        year=row.year,
        month=row.month,
        sales_amount=_money(row.sales_amount),
        target_amount=_money(row.target_amount),
        exists=True,
        updated_at=row.updated_at,
    )


class RepGoalsService:
    def get_month(
        self,
        org_id: UUID | str,
        user_id: UUID | str,
        year: int,
        month: int,
    ) -> RepMonthlyGoalOut:
        _validate_month(year, month)
        org = _as_uuid(org_id)
        user = _as_uuid(user_id)
        with get_db_session() as db:
            row = (
                db.query(RepMonthlyGoal)
                .filter(
                    RepMonthlyGoal.organization_id == org,
                    RepMonthlyGoal.user_id == user,
                    RepMonthlyGoal.year == year,
                    RepMonthlyGoal.month == month,
                )
                .first()
            )
            return _to_out(row, year, month)

    def upsert_sales(
        self,
        org_id: UUID | str,
        user_id: UUID | str,
        year: int,
        month: int,
        sales_amount: Decimal,
    ) -> RepMonthlyGoalOut:
        _validate_month(year, month)
        amount = _money(sales_amount)
        if amount < 0:
            raise ValueError("sales_amount must be >= 0")
        org = _as_uuid(org_id)
        user = _as_uuid(user_id)
        now = datetime.now(timezone.utc)
        with get_db_session() as db:
            row = (
                db.query(RepMonthlyGoal)
                .filter(
                    RepMonthlyGoal.organization_id == org,
                    RepMonthlyGoal.user_id == user,
                    RepMonthlyGoal.year == year,
                    RepMonthlyGoal.month == month,
                )
                .first()
            )
            if row is None:
                row = RepMonthlyGoal(
                    organization_id=org,
                    user_id=user,
                    year=year,
                    month=month,
                    sales_amount=amount,
                    target_amount=DEFAULT_TARGET,
                    created_at=now,
                    updated_at=now,
                )
                db.add(row)
            else:
                row.sales_amount = amount
                row.updated_at = now
            db.flush()
            db.refresh(row)
            return _to_out(row, year, month)

    def upsert_target(
        self,
        org_id: UUID | str,
        user_id: UUID | str,
        year: int,
        month: int,
        target_amount: Decimal,
    ) -> RepMonthlyGoalOut:
        _validate_month(year, month)
        target = _money(target_amount)
        if target <= 0:
            raise ValueError("target_amount must be > 0")
        org = _as_uuid(org_id)
        user = _as_uuid(user_id)
        now = datetime.now(timezone.utc)
        with get_db_session() as db:
            row = (
                db.query(RepMonthlyGoal)
                .filter(
                    RepMonthlyGoal.organization_id == org,
                    RepMonthlyGoal.user_id == user,
                    RepMonthlyGoal.year == year,
                    RepMonthlyGoal.month == month,
                )
                .first()
            )
            if row is None:
                row = RepMonthlyGoal(
                    organization_id=org,
                    user_id=user,
                    year=year,
                    month=month,
                    sales_amount=Decimal("0.00"),
                    target_amount=target,
                    created_at=now,
                    updated_at=now,
                )
                db.add(row)
            else:
                row.target_amount = target
                row.updated_at = now
            db.flush()
            db.refresh(row)
            return _to_out(row, year, month)

    def team_month(
        self,
        org_id: UUID | str,
        year: int,
        month: int,
    ) -> TeamMonthlyGoalOut:
        """Org-wide monthly goals for admin overview (self-reported sales + targets)."""
        _validate_month(year, month)
        org = _as_uuid(org_id)
        with get_db_session() as db:
            reps = (
                db.query(Profile)
                .filter(
                    Profile.organization_id == org,
                    Profile.role == "salesrep",
                )
                .order_by(Profile.full_name.asc().nullslast(), Profile.email.asc())
                .all()
            )
            goals = (
                db.query(RepMonthlyGoal)
                .filter(
                    RepMonthlyGoal.organization_id == org,
                    RepMonthlyGoal.year == year,
                    RepMonthlyGoal.month == month,
                )
                .all()
            )
            by_user = {g.user_id: g for g in goals}
            rows: list[TeamRepGoalRow] = []
            sales_total = Decimal("0.00")
            target_total = Decimal("0.00")
            reported = 0
            for rep in reps:
                goal = by_user.get(rep.id)
                if goal is None:
                    rows.append(
                        TeamRepGoalRow(
                            user_id=rep.id,
                            full_name=rep.full_name,
                            email=rep.email,
                            sales_amount=Decimal("0.00"),
                            target_amount=DEFAULT_TARGET,
                            exists=False,
                            updated_at=None,
                        )
                    )
                    target_total += DEFAULT_TARGET
                    continue
                sales = _money(goal.sales_amount)
                target = _money(goal.target_amount)
                sales_total += sales
                target_total += target
                reported += 1
                rows.append(
                    TeamRepGoalRow(
                        user_id=rep.id,
                        full_name=rep.full_name,
                        email=rep.email,
                        sales_amount=sales,
                        target_amount=target,
                        exists=True,
                        updated_at=goal.updated_at,
                    )
                )
            return TeamMonthlyGoalOut(
                year=year,
                month=month,
                sales_total=_money(sales_total),
                target_total=_money(target_total),
                reps_reported=reported,
                reps_total=len(reps),
                rows=rows,
            )

    def upsert_team_targets(
        self,
        org_id: UUID | str,
        year: int,
        month: int,
        targets: list[tuple[UUID, Decimal]],
    ) -> TeamMonthlyGoalOut:
        """Admin: set monthly revenue targets for one or more reps in the org."""
        _validate_month(year, month)
        org = _as_uuid(org_id)
        now = datetime.now(timezone.utc)
        with get_db_session() as db:
            rep_ids = {
                row[0]
                for row in db.query(Profile.id)
                .filter(Profile.organization_id == org, Profile.role == "salesrep")
                .all()
            }
            for raw_user_id, raw_target in targets:
                user = _as_uuid(raw_user_id)
                if user not in rep_ids:
                    raise ValueError(f"User {user} is not a sales rep in this organization")
                target = _money(raw_target)
                if target <= 0:
                    raise ValueError("target_amount must be > 0")
                row = (
                    db.query(RepMonthlyGoal)
                    .filter(
                        RepMonthlyGoal.organization_id == org,
                        RepMonthlyGoal.user_id == user,
                        RepMonthlyGoal.year == year,
                        RepMonthlyGoal.month == month,
                    )
                    .first()
                )
                if row is None:
                    db.add(
                        RepMonthlyGoal(
                            organization_id=org,
                            user_id=user,
                            year=year,
                            month=month,
                            sales_amount=Decimal("0.00"),
                            target_amount=target,
                            created_at=now,
                            updated_at=now,
                        )
                    )
                else:
                    row.target_amount = target
                    row.updated_at = now
            db.flush()
        return self.team_month(org, year, month)
