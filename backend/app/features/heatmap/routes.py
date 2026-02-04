"""
Skill Heatmap API Routes
"""

from datetime import datetime, timedelta
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_
from sqlalchemy.orm import load_only

from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import Profile, Skill, SkillScore

from .data import HeatmapData
from .dto import (
    CellDetailResponse,
    RecomputeRequest,
    RepHeatmapResponse,
    TeamHeatmapResponse,
)
from .engine import HeatmapEngine

router = APIRouter()


@router.get("/team", response_model=TeamHeatmapResponse)
async def get_team_heatmap(
    team_id: Optional[str] = Query(None, description="Organization/team ID"),
    role_id: Optional[str] = Query(
        None, description="Role filter (rep, manager, admin)"
    ),
    start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
    end_date: Optional[datetime] = Query(None, description="End date (ISO format)"),
    current_user=Depends(get_current_user),
):
    """
    Get team heatmap data.

    Returns grid of reps x skills with scores, deltas, and sample sizes.
    """
    # Check permissions (managers can see team data)
    with get_db_session() as db:
        user_profile = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == current_user.id)
            .first()
        )
        if not user_profile:
            raise HTTPException(status_code=404, detail="User profile not found")

        # If team_id not provided, use user's organization
        if not team_id and user_profile.organization_id:
            team_id = str(user_profile.organization_id)

        # If user is not manager/admin, only show their own data
        if user_profile.role not in ["manager", "admin"]:
            # For reps, redirect to individual heatmap
            rep_id = str(current_user.id)
            data_layer = HeatmapData()
            result = data_layer.get_rep_heatmap(
                db=db, rep_id=rep_id, start_date=start_date, end_date=end_date
            )
            if result:
                return RepHeatmapResponse(**result)
            else:
                return RepHeatmapResponse(
                    rep_id=rep_id,
                    rep_name=user_profile.full_name or "Unknown",
                    cells=[],
                    period_start=start_date or datetime.utcnow() - timedelta(days=30),
                    period_end=end_date or datetime.utcnow(),
                )

        data_layer = HeatmapData()
        cells = data_layer.get_team_heatmap(
            db=db,
            team_id=team_id,
            role_id=role_id,
            start_date=start_date,
            end_date=end_date,
        )

        # Extract unique skills and reps
        skills_dict = {}
        reps_dict = {}
        for cell in cells:
            skills_dict[cell["skill_id"]] = cell["skill_name"]
            reps_dict[cell["rep_id"]] = cell["rep_name"]

        skills = [{"id": k, "name": v} for k, v in skills_dict.items()]
        reps = [{"id": k, "name": v} for k, v in reps_dict.items()]

        return TeamHeatmapResponse(cells=cells, skills=skills, reps=reps)


@router.get("/rep", response_model=RepHeatmapResponse)
async def get_rep_heatmap(
    rep_id: Optional[str] = Query(
        None, description="Rep ID (defaults to current user)"
    ),
    start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
    end_date: Optional[datetime] = Query(None, description="End date (ISO format)"),
    current_user=Depends(get_current_user),
):
    """
    Get individual rep heatmap data.

    Returns all skills for one rep with scores, deltas, trends, and contributors.
    """
    if not rep_id:
        rep_id = str(current_user.id)

    # Check permissions
    with get_db_session() as db:
        user_profile = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == current_user.id)
            .first()
        )
        if not user_profile:
            raise HTTPException(status_code=404, detail="User profile not found")

        # Reps can only see their own data, managers can see team data
        if user_profile.role == "rep" and rep_id != str(current_user.id):
            raise HTTPException(
                status_code=403, detail="Not authorized to view this rep's data"
            )

        data_layer = HeatmapData()
        result = data_layer.get_rep_heatmap(
            db=db, rep_id=rep_id, start_date=start_date, end_date=end_date
        )

        if not result:
            # Return empty response if no data found (instead of 404)
            return RepHeatmapResponse(
                rep_id=rep_id,
                rep_name=user_profile.full_name or "Unknown",
                cells=[],
                period_start=start_date or datetime.utcnow() - timedelta(days=30),
                period_end=end_date or datetime.utcnow(),
            )

        return RepHeatmapResponse(**result)


@router.get("/cell-detail", response_model=CellDetailResponse)
async def get_cell_detail(
    rep_id: str = Query(..., description="Rep ID"),
    skill_id: str = Query(..., description="Skill ID"),
    start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
    end_date: Optional[datetime] = Query(None, description="End date (ISO format)"),
    current_user=Depends(get_current_user),
):
    """
    Get detailed cell data for drill-down.

    Returns timeseries, distribution, contributors, and top sessions.
    """
    # Check permissions
    with get_db_session() as db:
        user_profile = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == current_user.id)
            .first()
        )
        if not user_profile:
            raise HTTPException(status_code=404, detail="User profile not found")

        if user_profile.role == "rep" and rep_id != str(current_user.id):
            raise HTTPException(status_code=403, detail="Not authorized")

        data_layer = HeatmapData()
        result = data_layer.get_cell_detail(
            db=db,
            rep_id=rep_id,
            skill_id=skill_id,
            start_date=start_date,
            end_date=end_date,
        )

        if not result:
            raise HTTPException(status_code=404, detail="Cell data not found")

        return CellDetailResponse(**result)


@router.post("/recompute")
async def recompute_scores(
    request: RecomputeRequest, current_user=Depends(get_current_user)
):
    """
    Trigger batch recomputation of skill scores.

    Only admins can trigger recomputation.
    """
    with get_db_session() as db:
        user_profile = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == current_user.id)
            .first()
        )
        if not user_profile or user_profile.role != "admin":
            raise HTTPException(status_code=403, detail="Admin access required")

        engine = HeatmapEngine()
        data_layer = HeatmapData()
        # Get reps to recompute
        query = db.query(Profile).options(
            load_only(
                Profile.id, Profile.full_name, Profile.organization_id, Profile.role
            )
        )
        if request.rep_id:
            query = query.filter(Profile.id == request.rep_id)
        elif request.team_id:
            query = query.filter(Profile.organization_id == request.team_id)

        reps = query.all()
        skills = db.query(Skill).filter(Skill.is_active == "true").all()

        recomputed = 0
        current_date = request.start_date

        while current_date <= request.end_date:
            # Weekly periods
            period_start = current_date.replace(
                hour=0, minute=0, second=0, microsecond=0
            )
            days_since_monday = period_start.weekday()
            period_start = period_start - timedelta(days=days_since_monday)

            for rep in reps:
                for skill in skills:
                    result = engine.compute_skill_score_for_period(
                        db=db,
                        rep_id=str(rep.id),
                        skill_id=str(skill.id),
                        period_start=period_start,
                        period_type="weekly",
                    )

                    # Save or update SkillScore
                    from app.models import SkillScore

                    existing = (
                        db.query(SkillScore)
                        .filter(
                            and_(
                                SkillScore.rep_id == rep.id,
                                SkillScore.skill_id == skill.id,
                                SkillScore.period_start == period_start,
                                SkillScore.period_type == "weekly",
                            )
                        )
                        .first()
                    )

                    if existing:
                        existing.score_normalized = Decimal(
                            str(result["score_normalized"])
                        )
                        existing.contributors = result["contributors"]
                        existing.sample_size = result["sample_size"]
                        existing.trend_slope = (
                            Decimal(str(result["trend_slope"]))
                            if result["trend_slope"]
                            else None
                        )
                        existing.delta = (
                            Decimal(str(result["delta"])) if result["delta"] else None
                        )
                    else:
                        new_score = SkillScore(
                            rep_id=rep.id,
                            skill_id=skill.id,
                            period_start=period_start,
                            period_type="weekly",
                            score_normalized=Decimal(str(result["score_normalized"])),
                            contributors=result["contributors"],
                            sample_size=result["sample_size"],
                            trend_slope=(
                                Decimal(str(result["trend_slope"]))
                                if result["trend_slope"]
                                else None
                            ),
                            delta=(
                                Decimal(str(result["delta"]))
                                if result["delta"]
                                else None
                            ),
                        )
                        db.add(new_score)

                    recomputed += 1

            current_date += timedelta(days=7)

        db.commit()

        return {
            "message": f"Recomputed {recomputed} skill scores",
            "recomputed": recomputed,
        }
