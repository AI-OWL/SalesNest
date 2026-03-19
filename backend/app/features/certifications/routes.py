"""
Sales Certifications API — verifiable certificates with SHA-256 hash
"""
from __future__ import annotations

import hashlib
import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import settings
from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import SessionScore, TrainingSession, UserGamification

logger = logging.getLogger(__name__)
router = APIRouter()

# ─── Certification tracks catalog ─────────────────────────────────────────────
TRACKS = {
    "cold-call-mastery": {
        "id": "cold-call-mastery",
        "name": "Cold Call Mastery",
        "description": "Master the 5-minute cold call: pattern interrupt, qualify fast, book the meeting",
        "badge_color": "#E53935",
        "xp_reward": 1000,
        "estimated_hours": 3,
        "requirements": [
            {"type": "calls_completed", "count": 10, "label": "Complete 10 practice calls"},
            {"type": "avg_ocean_score", "min": 65, "label": "Average OCEAN score ≥ 65"},
        ],
        "prerequisites": [],
    },
    "enterprise-closing": {
        "id": "enterprise-closing",
        "name": "Enterprise Closing",
        "description": "Close complex multi-stakeholder enterprise deals",
        "badge_color": "#8B5CF6",
        "xp_reward": 2500,
        "estimated_hours": 8,
        "requirements": [
            {"type": "calls_completed", "count": 20, "label": "Complete 20 practice calls"},
            {"type": "avg_ocean_score", "min": 70, "label": "Average OCEAN score ≥ 70"},
        ],
        "prerequisites": ["cold-call-mastery"],
    },
    "objection-master": {
        "id": "objection-master",
        "name": "Objection Master",
        "description": "Handle any sales objection with confidence and skill",
        "badge_color": "#F59E0B",
        "xp_reward": 1500,
        "estimated_hours": 5,
        "requirements": [
            {"type": "calls_completed", "count": 15, "label": "Complete 15 practice calls"},
            {"type": "avg_ocean_score", "min": 68, "label": "Average OCEAN score ≥ 68"},
        ],
        "prerequisites": ["cold-call-mastery"],
    },
    "discovery-pro": {
        "id": "discovery-pro",
        "name": "Discovery Pro",
        "description": "Ask the right questions to uncover pain, budget, and authority",
        "badge_color": "#3B82F6",
        "xp_reward": 1200,
        "estimated_hours": 4,
        "requirements": [
            {"type": "calls_completed", "count": 12, "label": "Complete 12 practice calls"},
            {"type": "avg_ocean_score", "min": 65, "label": "Average OCEAN score ≥ 65"},
        ],
        "prerequisites": [],
    },
}

_CERT_SALT = "SalesNest2026CertSalt"
_issued_certs: dict[str, dict] = {}  # hash → cert data


def _generate_cert_hash(user_id: str, track_id: str, issued_at: str) -> str:
    payload = f"{user_id}{track_id}{issued_at}{_CERT_SALT}"
    return hashlib.sha256(payload.encode()).hexdigest()[:32]


def _compute_progress(user_id: str, track_id: str, db) -> dict:
    """Compute how many requirements are met for a given track."""
    track = TRACKS.get(track_id)
    if not track:
        return {"completed": 0, "total": 0, "requirements": []}

    sessions = (
        db.query(TrainingSession)
        .filter(TrainingSession.user_id == user_id, TrainingSession.status == "completed")
        .all()
    )
    total_calls = len(sessions)

    scores = (
        db.query(SessionScore)
        .join(TrainingSession, SessionScore.session_id == TrainingSession.id)
        .filter(TrainingSession.user_id == user_id)
        .all()
    )
    avg_score = 0.0
    if scores:
        vals = [float(s.overall_score) for s in scores if s.overall_score is not None]
        avg_score = sum(vals) / len(vals) if vals else 0

    req_status = []
    met = 0
    for req in track["requirements"]:
        if req["type"] == "calls_completed":
            ok = total_calls >= req["count"]
            progress = min(total_calls, req["count"])
            req_status.append({**req, "met": ok, "progress": progress, "target": req["count"]})
        elif req["type"] == "avg_ocean_score":
            ok = avg_score >= req["min"]
            req_status.append({**req, "met": ok, "progress": round(avg_score, 1), "target": req["min"]})
        else:
            req_status.append({**req, "met": False, "progress": 0, "target": 1})
        if req_status[-1]["met"]:
            met += 1

    return {
        "completed": met,
        "total": len(track["requirements"]),
        "requirements": req_status,
        "percent": int(met / max(len(track["requirements"]), 1) * 100),
    }


# ─── DTOs ─────────────────────────────────────────────────────────────────────

class TrackProgress(BaseModel):
    track_id: str
    name: str
    description: str
    badge_color: str
    xp_reward: int
    estimated_hours: int
    progress_percent: int
    requirements_met: int
    total_requirements: int
    requirements: list
    prerequisites: list
    prerequisites_met: bool
    completed: bool
    certificate_hash: Optional[str] = None
    issued_at: Optional[str] = None


class CertificateData(BaseModel):
    hash: str
    user_id: str
    user_name: str
    track_id: str
    track_name: str
    issued_at: str
    avg_score: float
    calls_completed: int
    valid: bool


@router.get("/certifications/tracks", response_model=List[TrackProgress])
async def list_tracks(current_user=Depends(get_current_user)):
    """Return all certification tracks with user progress."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

    # Check which certs are already issued for this user
    issued_for_user = {
        c["track_id"]: c for c in _issued_certs.values()
        if c["user_id"] == user_id
    }

    with get_db_session() as db:
        result = []
        for track_id, track in TRACKS.items():
            prog = _compute_progress(user_id, track_id, db)

            # Check prerequisites
            prereqs_met = all(
                p in issued_for_user for p in track["prerequisites"]
            )

            issued = issued_for_user.get(track_id)
            result.append(TrackProgress(
                track_id=track_id,
                name=track["name"],
                description=track["description"],
                badge_color=track["badge_color"],
                xp_reward=track["xp_reward"],
                estimated_hours=track["estimated_hours"],
                progress_percent=prog["percent"],
                requirements_met=prog["completed"],
                total_requirements=prog["total"],
                requirements=prog["requirements"],
                prerequisites=track["prerequisites"],
                prerequisites_met=prereqs_met,
                completed=bool(issued),
                certificate_hash=issued["hash"] if issued else None,
                issued_at=issued["issued_at"] if issued else None,
            ))
        return result


@router.post("/certifications/claim/{track_id}")
async def claim_certification(track_id: str, current_user=Depends(get_current_user)):
    """Claim a certification if all requirements are met."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)
    track = TRACKS.get(track_id)
    if not track:
        raise HTTPException(status_code=404, detail="Track not found")

    # Check if already claimed
    existing = next((c for c in _issued_certs.values()
                     if c["user_id"] == user_id and c["track_id"] == track_id), None)
    if existing:
        return {"status": "already_issued", "hash": existing["hash"]}

    with get_db_session() as db:
        prog = _compute_progress(user_id, track_id, db)
        if prog["completed"] < prog["total"]:
            raise HTTPException(
                status_code=422,
                detail=f"Requirements not met: {prog['completed']}/{prog['total']} complete"
            )

        # Get user name
        from app.models import Profile
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        user_name = getattr(profile, "full_name", None) or user_id[:8]

        # Get score stats
        sessions = db.query(TrainingSession).filter(
            TrainingSession.user_id == user_id, TrainingSession.status == "completed"
        ).all()
        scores = db.query(SessionScore).join(
            TrainingSession, SessionScore.session_id == TrainingSession.id
        ).filter(TrainingSession.user_id == user_id).all()
        avg_score = 0.0
        if scores:
            vals = [float(s.overall_score) for s in scores if s.overall_score]
            avg_score = round(sum(vals) / len(vals), 1) if vals else 0

    issued_at = datetime.now(timezone.utc).isoformat()
    cert_hash = _generate_cert_hash(user_id, track_id, issued_at)

    cert_data = {
        "hash": cert_hash,
        "user_id": user_id,
        "user_name": user_name,
        "track_id": track_id,
        "track_name": track["name"],
        "issued_at": issued_at,
        "avg_score": avg_score,
        "calls_completed": len(sessions),
        "valid": True,
    }
    _issued_certs[cert_hash] = cert_data

    # Award XP
    try:
        with get_db_session() as db:
            gam = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            if gam:
                gam.total_xp = (gam.total_xp or 0) + track["xp_reward"]
                db.commit()
    except Exception as e:
        logger.warning(f"XP award failed: {e}")

    return {"status": "issued", "hash": cert_hash, "xp_awarded": track["xp_reward"]}


@router.get("/cert/{cert_hash}", response_model=CertificateData)
async def get_certificate(cert_hash: str):
    """Public endpoint — no auth required. Returns certificate or 404."""
    cert = _issued_certs.get(cert_hash)
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found or invalid")
    return CertificateData(**cert)


@router.get("/verify/{cert_hash}")
async def verify_certificate(cert_hash: str):
    """Verification endpoint."""
    cert = _issued_certs.get(cert_hash)
    if not cert:
        return {"valid": False, "message": "Certificate not found or invalid"}
    return {
        "valid": True,
        "message": "Valid certificate",
        **cert,
    }
