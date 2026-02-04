# Plan 2: Team Invitations & Role Management

## 1. Overview

This feature introduces the Team Invitations and Role Management system for SalesNest. It enables Team Owners to invite team members (Managers and Reps) to their organization via email or shareable invite links. The system integrates with the existing Stripe payment infrastructure to enforce a paywall on the first invitation -- organizations must have an active paid subscription (PRO or ENTERPRISE) before they can invite additional team members.

Once invited, users either create a new SalesNest account or join the organization with their existing account. Reps who join through an invitation complete a personal setup flow (goals, focus areas, outcomes) that configures their individual dashboard without the ability to modify organization-level settings. Optionally, organizations with Hatch enabled can require new hires to complete Hatch onboarding before accessing SalesNest.

### Key Capabilities

- **Email Invitations**: Owner/Manager enters email addresses, system sends invite emails with unique tokens
- **Shareable Invite Links**: Generate reusable links with configurable max uses and expiry
- **Paywall Enforcement**: First invitation triggers Stripe checkout if no active subscription exists
- **Role Assignment**: Invitations specify whether the invitee joins as a `rep` or `manager`
- **Invite Lifecycle Management**: Pending, accepted, expired, and revoked states
- **Rep Personal Setup**: Post-invite onboarding for reps (goals, focus areas, outcomes)
- **Hatch Integration**: Optional toggle to require Hatch completion before SalesNest access

---

## 2. Database Changes

### 2.1 New Table: `team_invitations`

Tracks individual email invitations sent to specific recipients.

**File**: `backend/app/models/team_invitations.py`

```python
"""
Team Invitation Model - Tracks individual email invitations
"""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class TeamInvitation(Base):
    __tablename__ = "team_invitations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    email = Column(String(255), nullable=False, index=True)
    role = Column(String(20), nullable=False, default="rep")  # 'rep' or 'manager'
    status = Column(
        String(20), nullable=False, default="pending"
    )  # 'pending', 'accepted', 'expired', 'revoked'
    token = Column(String(255), unique=True, nullable=False, index=True)
    invite_type = Column(
        String(20), nullable=False, default="email"
    )  # 'email' or 'link'
    hatch_required = Column(Boolean, default=False, nullable=False)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    expires_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.utcnow() + timedelta(days=7),
    )
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    accepted_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Relationships
    organization = relationship("Organization", backref="team_invitations")
    inviter = relationship(
        "Profile", foreign_keys=[invited_by], backref="invitations_sent"
    )
    acceptor = relationship(
        "Profile", foreign_keys=[accepted_by], backref="invitations_accepted"
    )
```

### 2.2 New Table: `team_invite_links`

Tracks reusable shareable invite links with optional usage limits.

**File**: `backend/app/models/team_invite_links.py`

```python
"""
Team Invite Link Model - Reusable shareable invite links
"""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class TeamInviteLink(Base):
    __tablename__ = "team_invite_links"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    token = Column(String(255), unique=True, nullable=False, index=True)
    role = Column(String(20), nullable=False, default="rep")  # 'rep' or 'manager'
    max_uses = Column(Integer, nullable=True)  # NULL = unlimited
    use_count = Column(Integer, nullable=False, default=0)
    hatch_required = Column(Boolean, default=False, nullable=False)
    active = Column(Boolean, nullable=False, default=True)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    expires_at = Column(
        DateTime(timezone=True),
        nullable=True,  # NULL = never expires
        default=lambda: datetime.utcnow() + timedelta(days=30),
    )

    # Relationships
    organization = relationship("Organization", backref="invite_links")
    creator = relationship("Profile", foreign_keys=[created_by], backref="invite_links_created")
```

### 2.3 New Table: `rep_personal_setup`

Stores the personal setup data for reps who join via invitation.

**File**: `backend/app/models/rep_personal_setup.py`

```python
"""
Rep Personal Setup Model - Stores personal goals/focus for invited reps
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class RepPersonalSetup(Base):
    __tablename__ = "rep_personal_setup"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    personal_goals = Column(JSONB, nullable=True, default=list)
    # e.g. ["Close 10 deals/month", "Improve cold call conversion"]
    focus_areas = Column(JSONB, nullable=True, default=list)
    # e.g. ["Objection handling", "Discovery calls", "Closing"]
    desired_outcomes = Column(JSONB, nullable=True, default=list)
    # e.g. ["Hit quota consistently", "Build confidence on calls"]
    completed = Column(
        String(10), nullable=False, default="false"
    )  # Use boolean column in practice
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    profile = relationship("Profile", backref="personal_setup")
    organization = relationship("Organization", backref="rep_setups")
```

### 2.4 Update `backend/app/models/__init__.py`

Add the new model imports:

```python
# Add these imports:
from .team_invitations import TeamInvitation
from .team_invite_links import TeamInviteLink
from .rep_personal_setup import RepPersonalSetup

# Add to __all__:
# "TeamInvitation",
# "TeamInviteLink",
# "RepPersonalSetup",
```

### 2.5 Alembic Migration

Create a migration file for the three new tables. Run:

```bash
cd backend
alembic revision --autogenerate -m "add_team_invitations_and_personal_setup"
alembic upgrade head
```

If not using Alembic, create the tables directly in Supabase SQL editor:

```sql
-- team_invitations
CREATE TABLE team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invited_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'rep',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    token VARCHAR(255) UNIQUE NOT NULL,
    invite_type VARCHAR(20) NOT NULL DEFAULT 'email',
    hatch_required BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
    accepted_at TIMESTAMPTZ,
    accepted_by UUID REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_team_invitations_org ON team_invitations(organization_id);
CREATE INDEX idx_team_invitations_email ON team_invitations(email);
CREATE INDEX idx_team_invitations_token ON team_invitations(token);

-- team_invite_links
CREATE TABLE team_invite_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    token VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'rep',
    max_uses INTEGER,
    use_count INTEGER NOT NULL DEFAULT 0,
    hatch_required BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE INDEX idx_team_invite_links_org ON team_invite_links(organization_id);
CREATE INDEX idx_team_invite_links_token ON team_invite_links(token);

-- rep_personal_setup
CREATE TABLE rep_personal_setup (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    personal_goals JSONB DEFAULT '[]',
    focus_areas JSONB DEFAULT '[]',
    desired_outcomes JSONB DEFAULT '[]',
    completed VARCHAR(10) NOT NULL DEFAULT 'false',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS (if using Supabase)
ALTER TABLE team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_invite_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE rep_personal_setup ENABLE ROW LEVEL SECURITY;
```

---

## 3. Backend API

### 3.1 Feature Structure

Create the invitations feature following the existing pattern:

```
backend/app/features/invitations/
    __init__.py
    routes.py
    schemas.py
    service.py
    permissions.py
```

### 3.2 Pydantic Schemas

**File**: `backend/app/features/invitations/schemas.py`

```python
"""
Invitation Schemas - Pydantic models for request/response validation
"""

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


# ──────────────────────────── Request Schemas ────────────────────────────


class SendInvitationsRequest(BaseModel):
    """POST /api/invitations/send"""
    emails: List[EmailStr] = Field(..., min_length=1, max_length=50)
    role: Literal["rep", "manager"] = "rep"
    hatch_required: bool = False


class CreateInviteLinkRequest(BaseModel):
    """POST /api/invitations/create-link"""
    role: Literal["rep", "manager"] = "rep"
    max_uses: Optional[int] = Field(None, ge=1, le=1000)
    expires_in_days: Optional[int] = Field(30, ge=1, le=365)
    hatch_required: bool = False


class AcceptInvitationRequest(BaseModel):
    """POST /api/invitations/accept/{token}"""
    # If the user is new, these fields are required for account creation
    full_name: Optional[str] = None
    password: Optional[str] = Field(None, min_length=8)
    # If the user is already logged in, these are ignored


class PersonalSetupRequest(BaseModel):
    """PUT /api/invitations/personal-setup"""
    personal_goals: List[str] = Field(default_factory=list, max_length=10)
    focus_areas: List[str] = Field(default_factory=list, max_length=10)
    desired_outcomes: List[str] = Field(default_factory=list, max_length=10)


# ──────────────────────────── Response Schemas ────────────────────────────


class InvitationResponse(BaseModel):
    """Single invitation in list responses"""
    id: UUID
    email: str
    role: str
    status: str
    invite_type: str
    hatch_required: bool
    created_at: datetime
    expires_at: datetime
    accepted_at: Optional[datetime] = None
    inviter_name: Optional[str] = None  # Resolved from Profile

    class Config:
        from_attributes = True


class SendInvitationsResponse(BaseModel):
    """Response for POST /api/invitations/send"""
    sent: List[str]  # emails successfully sent
    failed: List[dict]  # [{"email": "...", "reason": "..."}]
    total_sent: int
    requires_payment: bool = False


class InviteLinkResponse(BaseModel):
    """Response for POST /api/invitations/create-link"""
    id: UUID
    token: str
    url: str  # Full invite URL: {FRONTEND_URL}/invite/{token}
    role: str
    max_uses: Optional[int]
    use_count: int
    hatch_required: bool
    active: bool
    created_at: datetime
    expires_at: Optional[datetime]

    class Config:
        from_attributes = True


class InvitationListResponse(BaseModel):
    """Response for GET /api/invitations/list"""
    invitations: List[InvitationResponse]
    invite_links: List[InviteLinkResponse]
    total_invitations: int
    total_pending: int
    total_accepted: int


class ValidateTokenResponse(BaseModel):
    """Response for GET /api/invitations/validate/{token}"""
    valid: bool
    type: Optional[Literal["email", "link"]] = None  # Which table it came from
    organization_name: Optional[str] = None
    role: Optional[str] = None
    email: Optional[str] = None  # Only for email invites
    hatch_required: bool = False
    inviter_name: Optional[str] = None
    error: Optional[str] = None  # "expired", "revoked", "already_accepted", "not_found"


class AcceptInvitationResponse(BaseModel):
    """Response for POST /api/invitations/accept/{token}"""
    success: bool
    profile_id: UUID
    organization_id: UUID
    role: str
    requires_personal_setup: bool  # True for reps
    requires_hatch: bool  # True if hatch_required was set
    message: str


class PaywallCheckResponse(BaseModel):
    """Response for POST /api/invitations/check-paywall"""
    requires_payment: bool
    current_plan: Optional[str] = None  # "FREE", "PRO", "ENTERPRISE"
    subscription_status: Optional[str] = None
    team_member_count: int
    team_member_limit: Optional[int] = None  # Based on plan
    message: str


class PersonalSetupResponse(BaseModel):
    """Response for PUT /api/invitations/personal-setup"""
    success: bool
    profile_id: UUID
    setup_completed: bool
```

### 3.3 Permissions Helper

**File**: `backend/app/features/invitations/permissions.py`

```python
"""
Invitation Permissions - Role-based access control for invitation endpoints
"""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.profiles import Profile


def require_role(db: Session, user_id: str, allowed_roles: list[str]) -> Profile:
    """
    Verify the current user has one of the allowed roles.
    Returns the Profile object if authorized.
    Raises HTTPException 403 if not.
    """
    profile = db.query(Profile).filter(Profile.id == user_id).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if profile.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail=f"Insufficient permissions. Required role: {', '.join(allowed_roles)}. Your role: {profile.role}",
        )

    if not profile.organization_id:
        raise HTTPException(
            status_code=400,
            detail="You must belong to an organization to manage invitations",
        )

    return profile


def require_owner_or_admin(db: Session, user_id: str) -> Profile:
    """Require owner or admin role"""
    return require_role(db, user_id, ["owner", "admin"])


def require_invite_permission(db: Session, user_id: str) -> Profile:
    """
    Owner/admin can invite managers and reps.
    Managers can only invite reps.
    """
    return require_role(db, user_id, ["owner", "admin", "manager"])
```

### 3.4 Service Layer

**File**: `backend/app/features/invitations/service.py`

```python
"""
Invitation Service - Business logic for team invitations
"""

import logging
import secrets
from datetime import datetime, timedelta
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation
from app.models.team_invite_links import TeamInviteLink
from app.models.rep_personal_setup import RepPersonalSetup

logger = logging.getLogger(__name__)


def generate_invite_token() -> str:
    """Generate a cryptographically secure invite token."""
    return secrets.token_urlsafe(32)


def create_email_invitation(
    db: Session,
    organization_id: UUID,
    invited_by: UUID,
    email: str,
    role: str,
    hatch_required: bool = False,
    expires_in_days: int = 7,
) -> TeamInvitation:
    """Create a single email invitation."""
    # Check for existing pending invite to same email for same org
    existing = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == organization_id,
            TeamInvitation.email == email.lower().strip(),
            TeamInvitation.status == "pending",
        )
        .first()
    )

    if existing:
        # Revoke old one and create new
        existing.status = "revoked"

    invitation = TeamInvitation(
        organization_id=organization_id,
        invited_by=invited_by,
        email=email.lower().strip(),
        role=role,
        status="pending",
        token=generate_invite_token(),
        invite_type="email",
        hatch_required=hatch_required,
        expires_at=datetime.utcnow() + timedelta(days=expires_in_days),
    )

    db.add(invitation)
    return invitation


def create_invite_link(
    db: Session,
    organization_id: UUID,
    created_by: UUID,
    role: str,
    max_uses: Optional[int] = None,
    expires_in_days: Optional[int] = 30,
    hatch_required: bool = False,
) -> TeamInviteLink:
    """Create a reusable invite link."""
    link = TeamInviteLink(
        organization_id=organization_id,
        created_by=created_by,
        token=generate_invite_token(),
        role=role,
        max_uses=max_uses,
        hatch_required=hatch_required,
        expires_at=(
            datetime.utcnow() + timedelta(days=expires_in_days)
            if expires_in_days
            else None
        ),
    )

    db.add(link)
    return link


def validate_invite_token(
    db: Session, token: str
) -> dict:
    """
    Validate an invite token. Returns validation result dict.
    Checks both team_invitations and team_invite_links tables.
    """
    # Check email invitations first
    invitation = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.token == token)
        .first()
    )

    if invitation:
        if invitation.status == "accepted":
            return {"valid": False, "error": "already_accepted"}
        if invitation.status == "revoked":
            return {"valid": False, "error": "revoked"}
        if invitation.expires_at and invitation.expires_at < datetime.utcnow():
            invitation.status = "expired"
            db.commit()
            return {"valid": False, "error": "expired"}
        if invitation.status != "pending":
            return {"valid": False, "error": invitation.status}

        org = db.query(Organization).filter(
            Organization.id == invitation.organization_id
        ).first()
        inviter = db.query(Profile).filter(
            Profile.id == invitation.invited_by
        ).first()

        return {
            "valid": True,
            "type": "email",
            "organization_name": org.name if org else None,
            "role": invitation.role,
            "email": invitation.email,
            "hatch_required": invitation.hatch_required,
            "inviter_name": inviter.full_name if inviter else None,
            "invitation": invitation,
        }

    # Check invite links
    link = (
        db.query(TeamInviteLink)
        .filter(TeamInviteLink.token == token)
        .first()
    )

    if link:
        if not link.active:
            return {"valid": False, "error": "revoked"}
        if link.expires_at and link.expires_at < datetime.utcnow():
            link.active = False
            db.commit()
            return {"valid": False, "error": "expired"}
        if link.max_uses and link.use_count >= link.max_uses:
            return {"valid": False, "error": "max_uses_reached"}

        org = db.query(Organization).filter(
            Organization.id == link.organization_id
        ).first()
        creator = db.query(Profile).filter(
            Profile.id == link.created_by
        ).first()

        return {
            "valid": True,
            "type": "link",
            "organization_name": org.name if org else None,
            "role": link.role,
            "email": None,
            "hatch_required": link.hatch_required,
            "inviter_name": creator.full_name if creator else None,
            "link": link,
        }

    return {"valid": False, "error": "not_found"}


def accept_invitation(
    db: Session,
    token: str,
    acceptor_profile_id: UUID,
) -> dict:
    """
    Accept an invitation by token. Assigns the user to the organization.
    Returns result dict with organization info and next steps.
    """
    validation = validate_invite_token(db, token)

    if not validation["valid"]:
        return {"success": False, "error": validation["error"]}

    invite_type = validation["type"]
    role = validation["role"]
    hatch_required = validation["hatch_required"]
    org_name = validation["organization_name"]

    if invite_type == "email":
        invitation = validation["invitation"]
        organization_id = invitation.organization_id

        # Mark invitation as accepted
        invitation.status = "accepted"
        invitation.accepted_at = datetime.utcnow()
        invitation.accepted_by = acceptor_profile_id

    elif invite_type == "link":
        link = validation["link"]
        organization_id = link.organization_id

        # Increment use count
        link.use_count += 1

        # Create a record in team_invitations for tracking
        tracking_invite = TeamInvitation(
            organization_id=organization_id,
            invited_by=link.created_by,
            email="",  # Unknown for link invites until profile fetched
            role=role,
            status="accepted",
            token=generate_invite_token(),  # Different token for tracking
            invite_type="link",
            hatch_required=hatch_required,
            accepted_at=datetime.utcnow(),
            accepted_by=acceptor_profile_id,
        )
        db.add(tracking_invite)

    # Update the acceptor's profile
    profile = db.query(Profile).filter(Profile.id == acceptor_profile_id).first()
    if not profile:
        return {"success": False, "error": "profile_not_found"}

    profile.organization_id = organization_id
    profile.role = role
    profile.onboarding_completed = True  # Org-level onboarding is inherited

    # Update tracking invite email from profile
    if invite_type == "link" and profile.email:
        tracking_invite.email = profile.email

    db.commit()

    requires_personal_setup = role == "rep"

    return {
        "success": True,
        "profile_id": acceptor_profile_id,
        "organization_id": organization_id,
        "role": role,
        "requires_personal_setup": requires_personal_setup,
        "requires_hatch": hatch_required,
        "message": f"Welcome to {org_name}! You've joined as a {role}.",
    }


def check_paywall(db: Session, organization_id: UUID) -> dict:
    """
    Check if the organization needs to pay before inviting.
    Queries the subscriptions table in Supabase.

    Returns dict with paywall status info.
    """
    # Count existing team members
    member_count = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .count()
    )

    # For the paywall check, we query Supabase subscriptions table.
    # The owner's profile holds the link. We look for any active subscription
    # for an owner/admin in this org.
    owner = (
        db.query(Profile)
        .filter(
            Profile.organization_id == organization_id,
            Profile.role.in_(["owner", "admin"]),
        )
        .first()
    )

    if not owner:
        return {
            "requires_payment": True,
            "current_plan": None,
            "subscription_status": None,
            "team_member_count": member_count,
            "team_member_limit": 1,
            "message": "No organization owner found.",
        }

    # NOTE: Subscription data lives in Supabase `subscriptions` table.
    # Since we use SQLAlchemy for data access, and the subscriptions table
    # is managed by the frontend Stripe routes, we query it via raw SQL
    # or add a Subscription model. For now, use raw query.
    from sqlalchemy import text

    result = db.execute(
        text(
            "SELECT plan_type, status FROM subscriptions WHERE user_id = :user_id LIMIT 1"
        ),
        {"user_id": str(owner.id)},
    ).fetchone()

    if not result:
        return {
            "requires_payment": True,
            "current_plan": "FREE",
            "subscription_status": None,
            "team_member_count": member_count,
            "team_member_limit": 1,
            "message": "A paid subscription is required to invite team members.",
        }

    plan_type = result[0].upper() if result[0] else "FREE"
    sub_status = result[1] if result[1] else None

    # Define team limits per plan
    plan_limits = {
        "FREE": 1,       # Owner only, no invites
        "PRO": 5,        # Owner + 4 team members
        "ENTERPRISE": 50, # Owner + 49 team members
    }

    limit = plan_limits.get(plan_type, 1)
    is_active = sub_status in ("active", "trialing")

    if plan_type == "FREE" or not is_active:
        return {
            "requires_payment": True,
            "current_plan": plan_type,
            "subscription_status": sub_status,
            "team_member_count": member_count,
            "team_member_limit": limit,
            "message": "A paid subscription is required to invite team members.",
        }

    if member_count >= limit:
        return {
            "requires_payment": True,  # Needs to upgrade to higher plan
            "current_plan": plan_type,
            "subscription_status": sub_status,
            "team_member_count": member_count,
            "team_member_limit": limit,
            "message": f"Team member limit reached ({member_count}/{limit}). Upgrade your plan to add more members.",
        }

    return {
        "requires_payment": False,
        "current_plan": plan_type,
        "subscription_status": sub_status,
        "team_member_count": member_count,
        "team_member_limit": limit,
        "message": f"You can invite {limit - member_count} more team members.",
    }
```

### 3.5 API Routes

**File**: `backend/app/features/invitations/routes.py`

```python
"""
Invitation API Routes
"""

import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.features.auth.dependencies import get_current_user
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.rep_personal_setup import RepPersonalSetup
from app.models.team_invitations import TeamInvitation
from app.models.team_invite_links import TeamInviteLink

from .permissions import require_invite_permission, require_owner_or_admin
from .schemas import (
    AcceptInvitationRequest,
    AcceptInvitationResponse,
    CreateInviteLinkRequest,
    InvitationListResponse,
    InvitationResponse,
    InviteLinkResponse,
    PaywallCheckResponse,
    PersonalSetupRequest,
    PersonalSetupResponse,
    SendInvitationsRequest,
    SendInvitationsResponse,
    ValidateTokenResponse,
)
from .service import (
    accept_invitation,
    check_paywall,
    create_email_invitation,
    create_invite_link,
    validate_invite_token,
)

logger = logging.getLogger(__name__)

router = APIRouter()


# ──────────────── POST /api/invitations/send ────────────────

@router.post("/send", response_model=SendInvitationsResponse)
def send_invitations(
    payload: SendInvitationsRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Send email invitations to one or more email addresses.
    Requires owner, admin, or manager role.
    Managers can only invite reps.
    """
    user_id = user["sub"]
    profile = require_invite_permission(db, user_id)

    # Managers can only invite reps
    if profile.role == "manager" and payload.role != "rep":
        raise HTTPException(
            status_code=403,
            detail="Managers can only invite reps",
        )

    # Check paywall
    paywall = check_paywall(db, profile.organization_id)
    if paywall["requires_payment"]:
        return SendInvitationsResponse(
            sent=[],
            failed=[{"email": e, "reason": paywall["message"]} for e in payload.emails],
            total_sent=0,
            requires_payment=True,
        )

    sent = []
    failed = []

    for email in payload.emails:
        try:
            # Check if user is already in the org
            existing_member = (
                db.query(Profile)
                .filter(
                    Profile.email == email.lower().strip(),
                    Profile.organization_id == profile.organization_id,
                )
                .first()
            )

            if existing_member:
                failed.append({
                    "email": email,
                    "reason": "User is already a member of this organization",
                })
                continue

            invitation = create_email_invitation(
                db=db,
                organization_id=profile.organization_id,
                invited_by=profile.id,
                email=email,
                role=payload.role,
                hatch_required=payload.hatch_required,
            )

            db.flush()  # Get the invitation ID

            # Send email (see Section 4 for email service)
            _send_invite_email(
                to_email=email,
                inviter_name=profile.full_name or "Your team",
                organization_name=db.query(Organization)
                .filter(Organization.id == profile.organization_id)
                .first()
                .name,
                token=invitation.token,
                role=payload.role,
            )

            sent.append(email)

        except Exception as e:
            logger.error(f"Failed to send invite to {email}: {e}")
            failed.append({"email": email, "reason": str(e)})

    db.commit()

    return SendInvitationsResponse(
        sent=sent,
        failed=failed,
        total_sent=len(sent),
        requires_payment=False,
    )


# ──────────────── POST /api/invitations/create-link ────────────────

@router.post("/create-link", response_model=InviteLinkResponse)
def create_link(
    payload: CreateInviteLinkRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Generate a shareable invite link.
    Requires owner, admin, or manager role.
    """
    user_id = user["sub"]
    profile = require_invite_permission(db, user_id)

    if profile.role == "manager" and payload.role != "rep":
        raise HTTPException(
            status_code=403,
            detail="Managers can only create invite links for reps",
        )

    # Check paywall
    paywall = check_paywall(db, profile.organization_id)
    if paywall["requires_payment"]:
        raise HTTPException(
            status_code=402,
            detail=paywall["message"],
        )

    link = create_invite_link(
        db=db,
        organization_id=profile.organization_id,
        created_by=profile.id,
        role=payload.role,
        max_uses=payload.max_uses,
        expires_in_days=payload.expires_in_days,
        hatch_required=payload.hatch_required,
    )

    db.commit()
    db.refresh(link)

    frontend_url = settings.FRONTEND_URL or "http://localhost:3000"

    return InviteLinkResponse(
        id=link.id,
        token=link.token,
        url=f"{frontend_url}/invite/{link.token}",
        role=link.role,
        max_uses=link.max_uses,
        use_count=link.use_count,
        hatch_required=link.hatch_required,
        active=link.active,
        created_at=link.created_at,
        expires_at=link.expires_at,
    )


# ──────────────── GET /api/invitations/list ────────────────

@router.get("/list", response_model=InvitationListResponse)
def list_invitations(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    List all invitations and invite links for the current user's organization.
    Requires owner, admin, or manager role.
    """
    user_id = user["sub"]
    profile = require_invite_permission(db, user_id)

    # Fetch email invitations
    invitations = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.organization_id == profile.organization_id)
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )

    # Fetch invite links
    links = (
        db.query(TeamInviteLink)
        .filter(TeamInviteLink.organization_id == profile.organization_id)
        .order_by(TeamInviteLink.created_at.desc())
        .all()
    )

    frontend_url = settings.FRONTEND_URL or "http://localhost:3000"

    invitation_responses = []
    for inv in invitations:
        inviter = db.query(Profile).filter(Profile.id == inv.invited_by).first()
        invitation_responses.append(
            InvitationResponse(
                id=inv.id,
                email=inv.email,
                role=inv.role,
                status=inv.status,
                invite_type=inv.invite_type,
                hatch_required=inv.hatch_required,
                created_at=inv.created_at,
                expires_at=inv.expires_at,
                accepted_at=inv.accepted_at,
                inviter_name=inviter.full_name if inviter else None,
            )
        )

    link_responses = [
        InviteLinkResponse(
            id=link.id,
            token=link.token,
            url=f"{frontend_url}/invite/{link.token}",
            role=link.role,
            max_uses=link.max_uses,
            use_count=link.use_count,
            hatch_required=link.hatch_required,
            active=link.active,
            created_at=link.created_at,
            expires_at=link.expires_at,
        )
        for link in links
    ]

    pending_count = sum(1 for inv in invitations if inv.status == "pending")
    accepted_count = sum(1 for inv in invitations if inv.status == "accepted")

    return InvitationListResponse(
        invitations=invitation_responses,
        invite_links=link_responses,
        total_invitations=len(invitations),
        total_pending=pending_count,
        total_accepted=accepted_count,
    )


# ──────────────── POST /api/invitations/revoke/{id} ────────────────

@router.post("/revoke/{invitation_id}")
def revoke_invitation(
    invitation_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Revoke a pending invitation or deactivate an invite link.
    Requires owner or admin role.
    """
    user_id = user["sub"]
    profile = require_owner_or_admin(db, user_id)

    # Try email invitation first
    invitation = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.id == invitation_id,
            TeamInvitation.organization_id == profile.organization_id,
        )
        .first()
    )

    if invitation:
        if invitation.status != "pending":
            raise HTTPException(
                status_code=400,
                detail=f"Cannot revoke invitation with status: {invitation.status}",
            )
        invitation.status = "revoked"
        db.commit()
        return {"success": True, "message": "Invitation revoked"}

    # Try invite link
    link = (
        db.query(TeamInviteLink)
        .filter(
            TeamInviteLink.id == invitation_id,
            TeamInviteLink.organization_id == profile.organization_id,
        )
        .first()
    )

    if link:
        link.active = False
        db.commit()
        return {"success": True, "message": "Invite link deactivated"}

    raise HTTPException(status_code=404, detail="Invitation not found")


# ──────────────── POST /api/invitations/accept/{token} ────────────────

@router.post("/accept/{token}", response_model=AcceptInvitationResponse)
def accept_invite(
    token: str,
    payload: AcceptInvitationRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Accept an invitation using the token.
    The user must be authenticated (either existing account or newly created).
    """
    user_id = user["sub"]

    # Check if user already belongs to an org
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if profile.organization_id:
        raise HTTPException(
            status_code=400,
            detail="You already belong to an organization. Leave your current organization first.",
        )

    result = accept_invitation(
        db=db,
        token=token,
        acceptor_profile_id=profile.id,
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result["error"])

    return AcceptInvitationResponse(**result)


# ──────────────── GET /api/invitations/validate/{token} ────────────────

@router.get("/validate/{token}", response_model=ValidateTokenResponse)
def validate_token(
    token: str,
    db: Session = Depends(get_db),
):
    """
    Validate an invite token (public endpoint - no auth required).
    Used by the invite landing page to show organization info.
    """
    result = validate_invite_token(db, token)

    return ValidateTokenResponse(
        valid=result["valid"],
        type=result.get("type"),
        organization_name=result.get("organization_name"),
        role=result.get("role"),
        email=result.get("email"),
        hatch_required=result.get("hatch_required", False),
        inviter_name=result.get("inviter_name"),
        error=result.get("error"),
    )


# ──────────────── POST /api/invitations/check-paywall ────────────────

@router.post("/check-paywall", response_model=PaywallCheckResponse)
def check_paywall_status(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Check if the organization needs a paid subscription to invite members.
    """
    user_id = user["sub"]
    profile = require_invite_permission(db, user_id)

    result = check_paywall(db, profile.organization_id)

    return PaywallCheckResponse(**result)


# ──────────────── PUT /api/invitations/personal-setup ────────────────

@router.put("/personal-setup", response_model=PersonalSetupResponse)
def complete_personal_setup(
    payload: PersonalSetupRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """
    Complete personal setup for a rep who joined via invitation.
    Sets personal goals, focus areas, and desired outcomes.
    """
    user_id = user["sub"]
    profile = db.query(Profile).filter(Profile.id == user_id).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if not profile.organization_id:
        raise HTTPException(
            status_code=400,
            detail="You must belong to an organization first",
        )

    # Upsert personal setup
    setup = (
        db.query(RepPersonalSetup)
        .filter(RepPersonalSetup.profile_id == profile.id)
        .first()
    )

    if setup:
        setup.personal_goals = payload.personal_goals
        setup.focus_areas = payload.focus_areas
        setup.desired_outcomes = payload.desired_outcomes
        setup.completed = "true"
    else:
        setup = RepPersonalSetup(
            profile_id=profile.id,
            organization_id=profile.organization_id,
            personal_goals=payload.personal_goals,
            focus_areas=payload.focus_areas,
            desired_outcomes=payload.desired_outcomes,
            completed="true",
        )
        db.add(setup)

    db.commit()

    return PersonalSetupResponse(
        success=True,
        profile_id=profile.id,
        setup_completed=True,
    )


# ──────────────── Internal: Email sending helper ────────────────

def _send_invite_email(
    to_email: str,
    inviter_name: str,
    organization_name: str,
    token: str,
    role: str,
):
    """
    Send an invitation email. See Section 4 for full email service implementation.
    This is a placeholder that logs the invite for now.
    """
    frontend_url = settings.FRONTEND_URL or "http://localhost:3000"
    invite_url = f"{frontend_url}/invite/{token}"

    logger.info(
        f"[INVITE EMAIL] To: {to_email} | From: {inviter_name} ({organization_name}) | "
        f"Role: {role} | URL: {invite_url}"
    )

    # TODO: Replace with actual email sending (see Section 4)
    # For development, invites are logged and the URL can be used directly.
```

### 3.6 Register Router in `main.py`

Add to `backend/main.py`:

```python
from app.features.invitations import routes as invitation_routes

# In the router registration section:
app.include_router(
    invitation_routes.router,
    prefix="/api/invitations",
    tags=["Team Invitations"],
)
```

---

## 4. Email Service

### 4.1 Recommended Approach: Resend

Use [Resend](https://resend.com) as the email service. It has a generous free tier (100 emails/day), a simple API, and good Python SDK support. Alternative: Supabase Edge Functions with their built-in email (already partially set up for auth emails).

### 4.2 Email Service Implementation

**File**: `backend/app/services/email_service.py`

```python
"""
Email Service - Sends transactional emails for invitations
Uses Resend API (https://resend.com)
Fallback: logs emails in development mode
"""

import logging
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Optional Resend import
try:
    import resend
    RESEND_AVAILABLE = True
except ImportError:
    RESEND_AVAILABLE = False


def _get_resend_client():
    """Initialize Resend with API key from settings."""
    api_key = getattr(settings, "RESEND_API_KEY", None)
    if not api_key or not RESEND_AVAILABLE:
        return None
    resend.api_key = api_key
    return resend


def send_invite_email(
    to_email: str,
    inviter_name: str,
    organization_name: str,
    invite_url: str,
    role: str,
) -> bool:
    """
    Send a team invitation email.
    Returns True if sent successfully, False otherwise.
    """
    subject = f"{inviter_name} invited you to join {organization_name} on SalesNest"

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
        <div style="text-align: center; margin-bottom: 32px;">
            <h1 style="color: #1a1a2e; font-size: 28px; margin: 0;">SalesNest</h1>
            <p style="color: #666; font-size: 14px; margin-top: 4px;">AI-Powered Sales Training</p>
        </div>

        <div style="background: #f8f9fa; border-radius: 12px; padding: 32px; margin-bottom: 24px;">
            <h2 style="color: #1a1a2e; font-size: 22px; margin: 0 0 16px 0;">
                You've been invited!
            </h2>
            <p style="color: #444; font-size: 16px; line-height: 1.6; margin: 0 0 8px 0;">
                <strong>{inviter_name}</strong> has invited you to join
                <strong>{organization_name}</strong> as a <strong>{role}</strong>.
            </p>
            <p style="color: #666; font-size: 14px; line-height: 1.6; margin: 0;">
                Click the button below to accept the invitation and set up your account.
            </p>
        </div>

        <div style="text-align: center; margin: 32px 0;">
            <a href="{invite_url}"
               style="display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6);
                      color: white; text-decoration: none; padding: 14px 48px; border-radius: 8px;
                      font-size: 16px; font-weight: 600; letter-spacing: 0.5px;">
                Accept Invitation
            </a>
        </div>

        <p style="color: #999; font-size: 12px; text-align: center; margin-top: 32px;">
            This invitation expires in 7 days. If you did not expect this email, you can safely ignore it.
        </p>
    </div>
    """

    client = _get_resend_client()

    if client:
        try:
            from_email = getattr(settings, "EMAIL_FROM", "noreply@salesnest.com")
            params = {
                "from": f"SalesNest <{from_email}>",
                "to": [to_email],
                "subject": subject,
                "html": html_body,
            }
            client.Emails.send(params)
            logger.info(f"[Email] Invitation sent to {to_email}")
            return True
        except Exception as e:
            logger.error(f"[Email] Failed to send to {to_email}: {e}")
            return False
    else:
        # Development fallback: log the email
        logger.info(
            f"[Email Dev Mode] Would send invite to {to_email}\n"
            f"  Subject: {subject}\n"
            f"  Invite URL: {invite_url}"
        )
        return True  # Return True in dev to not block flow
```

### 4.3 Configuration Addition

Add to `backend/app/config.py` Settings class:

```python
# Email (Resend)
RESEND_API_KEY: Optional[str] = None
EMAIL_FROM: str = "noreply@salesnest.com"
```

### 4.4 Alternative: Supabase Edge Function

If preferring Supabase for email, create an Edge Function:

```
supabase/functions/send-invite-email/index.ts
```

The backend would call this via the Supabase client's `functions.invoke()` method. This approach leverages Supabase's built-in email infrastructure but adds a Supabase Functions dependency.

---

## 5. Frontend Pages & Components

### 5.1 Page: `/team/invite` - Invitation Management

**File**: `frontend/src/app/team/invite/page.tsx`

This is the main invitation management page where Owners and Managers send invites and view existing invitations.

**Key sections:**
1. **Send Invitations Form** - Multi-email input + role selector + hatch toggle
2. **Generate Link Panel** - Button to create shareable link with config options
3. **Invitations Table** - Lists all sent invitations with status badges
4. **Invite Links Table** - Lists all active/expired links with copy-to-clipboard

```
Component hierarchy:
<ProtectedRoute>
  <AppShell>
    <TeamInvitePage>
      <PaywallModal />            -- conditional overlay
      <InviteEmailForm />         -- email entry + role picker
      <InviteLinkGenerator />     -- create shareable link
      <InvitationTable />         -- list of email invitations
      <InviteLinkTable />         -- list of invite links
    </TeamInvitePage>
  </AppShell>
</ProtectedRoute>
```

### 5.2 Page: `/invite/[token]` - Invite Acceptance Landing

**File**: `frontend/src/app/invite/[token]/page.tsx`

Public-facing page where invited users land. Flow:

1. Page loads, calls `GET /api/invitations/validate/{token}`
2. If invalid: show error message (expired, revoked, etc.)
3. If valid:
   a. **Not logged in**: Show organization info + sign-up/sign-in options
   b. **Logged in, no org**: Show "Accept Invitation" button, calls `POST /api/invitations/accept/{token}`
   c. **Logged in, has org**: Show "You already belong to an organization" message

```
Component hierarchy:
<InviteAcceptPage>
  <InviteValidationLoader />     -- loading/error states
  <InviteDetails />              -- org name, role, inviter info
  <InviteAcceptForm />           -- accept button or sign-up form
    <SignUpInline />             -- for new users
    <SignInRedirect />           -- for existing users
</InviteAcceptPage>
```

### 5.3 Page: `/onboarding/personal-setup` - Rep Personal Setup

**File**: `frontend/src/app/onboarding/personal-setup/page.tsx`

Shown to reps after accepting an invitation. Multi-step form:

- **Step 1**: Personal Goals (multi-select or free text tags)
- **Step 2**: Focus Areas (checkboxes from predefined list)
- **Step 3**: Desired Outcomes (multi-select or free text tags)

```
Component hierarchy:
<ProtectedRoute>
  <PersonalSetupPage>
    <PersonalSetupStepper>
      <PersonalGoalsStep />
      <FocusAreasStep />
      <DesiredOutcomesStep />
    </PersonalSetupStepper>
  </PersonalSetupPage>
</ProtectedRoute>
```

### 5.4 Component: Paywall Modal

**File**: `frontend/src/components/invitations/PaywallModal.tsx`

Modal that appears when an owner/manager tries to invite but has no paid subscription.

```typescript
interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPlan: string | null;
  teamMemberCount: number;
  teamMemberLimit: number | null;
  message: string;
}
```

**Behavior:**
- Displays current plan info and team member count
- Shows upgrade options (PRO / ENTERPRISE cards)
- "Upgrade Now" button calls `createCheckoutSession()` from existing `lib/stripe/client.ts`
- Pass `metadata.source = "team_invite_paywall"` to track conversion source
- On successful payment return, redirect back to `/team/invite`

### 5.5 Component: Invite Email Form

**File**: `frontend/src/components/invitations/InviteEmailForm.tsx`

```typescript
interface InviteEmailFormProps {
  onSubmit: (emails: string[], role: string, hatchRequired: boolean) => Promise<void>;
  loading: boolean;
  userRole: string; // Determines which roles can be assigned
}
```

**Features:**
- Tag-style multi-email input (paste comma-separated emails)
- Email validation (format check before submit)
- Role dropdown (rep/manager - managers only see "rep" option)
- Hatch required toggle (only shown if org has Hatch enabled)
- Submit button with loading state

### 5.6 Component: Invite Link Generator

**File**: `frontend/src/components/invitations/InviteLinkGenerator.tsx`

```typescript
interface InviteLinkGeneratorProps {
  onGenerate: (config: CreateInviteLinkRequest) => Promise<void>;
  loading: boolean;
  userRole: string;
}
```

**Features:**
- Role selector
- Max uses input (optional, number)
- Expiry duration selector (7, 14, 30, 90, 365 days)
- Hatch toggle
- "Generate Link" button
- Once generated: show link with copy-to-clipboard button

### 5.7 Component: Invitation Management Table

**File**: `frontend/src/components/invitations/InvitationTable.tsx`

```typescript
interface InvitationTableProps {
  invitations: InvitationResponse[];
  onRevoke: (id: string) => Promise<void>;
}
```

**Columns:** Email | Role | Status | Invited By | Sent | Expires | Actions

**Status badges (Radix UI Badge):**
- `pending` - Yellow badge
- `accepted` - Green badge
- `expired` - Gray badge
- `revoked` - Red badge

### 5.8 Component: Invite Link Table

**File**: `frontend/src/components/invitations/InviteLinkTable.tsx`

```typescript
interface InviteLinkTableProps {
  links: InviteLinkResponse[];
  onDeactivate: (id: string) => Promise<void>;
}
```

**Columns:** Link | Role | Uses | Status | Created | Expires | Actions

### 5.9 Component: Role Badge

**File**: `frontend/src/components/invitations/RoleBadge.tsx`

```typescript
interface RoleBadgeProps {
  role: 'owner' | 'admin' | 'manager' | 'rep';
}
```

Visual role indicators using Tailwind gradient badges:
- `owner` - Purple gradient
- `admin` - Blue gradient
- `manager` - Indigo gradient
- `rep` - Green gradient

---

## 6. Frontend Store

### 6.1 Invitations Store

**File**: `frontend/src/store/invitationsStore.ts`

```typescript
import { create } from 'zustand';
import { useAuthStore } from './authStore';

// ──────────────── Types ────────────────

interface Invitation {
  id: string;
  email: string;
  role: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  invite_type: string;
  hatch_required: boolean;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  inviter_name: string | null;
}

interface InviteLink {
  id: string;
  token: string;
  url: string;
  role: string;
  max_uses: number | null;
  use_count: number;
  hatch_required: boolean;
  active: boolean;
  created_at: string;
  expires_at: string | null;
}

interface PaywallStatus {
  requires_payment: boolean;
  current_plan: string | null;
  subscription_status: string | null;
  team_member_count: number;
  team_member_limit: number | null;
  message: string;
}

interface SendResult {
  sent: string[];
  failed: { email: string; reason: string }[];
  total_sent: number;
  requires_payment: boolean;
}

interface InvitationsState {
  // Data
  invitations: Invitation[];
  inviteLinks: InviteLink[];
  paywallStatus: PaywallStatus | null;
  totalInvitations: number;
  totalPending: number;
  totalAccepted: number;

  // Loading states
  loading: boolean;
  sending: boolean;
  generatingLink: boolean;
  checkingPaywall: boolean;

  // Error state
  error: string | null;

  // Actions
  fetchInvitations: () => Promise<void>;
  sendInvitations: (
    emails: string[],
    role: string,
    hatchRequired: boolean
  ) => Promise<SendResult>;
  createInviteLink: (config: {
    role: string;
    max_uses?: number | null;
    expires_in_days?: number;
    hatch_required?: boolean;
  }) => Promise<InviteLink>;
  revokeInvitation: (id: string) => Promise<void>;
  checkPaywall: () => Promise<PaywallStatus>;
  clearError: () => void;
}

// ──────────────── Helper ────────────────

async function apiCall(
  path: string,
  options: RequestInit = {}
): Promise<any> {
  const token = await useAuthStore.getState().getToken();
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}${path}`,
    {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `API error: ${res.status}`);
  }

  return res.json();
}

// ──────────────── Store ────────────────

export const useInvitationsStore = create<InvitationsState>((set, get) => ({
  invitations: [],
  inviteLinks: [],
  paywallStatus: null,
  totalInvitations: 0,
  totalPending: 0,
  totalAccepted: 0,
  loading: false,
  sending: false,
  generatingLink: false,
  checkingPaywall: false,
  error: null,

  fetchInvitations: async () => {
    set({ loading: true, error: null });
    try {
      const data = await apiCall('/api/invitations/list');
      set({
        invitations: data.invitations,
        inviteLinks: data.invite_links,
        totalInvitations: data.total_invitations,
        totalPending: data.total_pending,
        totalAccepted: data.total_accepted,
        loading: false,
      });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  sendInvitations: async (emails, role, hatchRequired) => {
    set({ sending: true, error: null });
    try {
      const result = await apiCall('/api/invitations/send', {
        method: 'POST',
        body: JSON.stringify({
          emails,
          role,
          hatch_required: hatchRequired,
        }),
      });
      // Refresh the list
      await get().fetchInvitations();
      set({ sending: false });
      return result;
    } catch (err: any) {
      set({ error: err.message, sending: false });
      throw err;
    }
  },

  createInviteLink: async (config) => {
    set({ generatingLink: true, error: null });
    try {
      const link = await apiCall('/api/invitations/create-link', {
        method: 'POST',
        body: JSON.stringify(config),
      });
      // Refresh the list
      await get().fetchInvitations();
      set({ generatingLink: false });
      return link;
    } catch (err: any) {
      set({ error: err.message, generatingLink: false });
      throw err;
    }
  },

  revokeInvitation: async (id) => {
    try {
      await apiCall(`/api/invitations/revoke/${id}`, {
        method: 'POST',
      });
      await get().fetchInvitations();
    } catch (err: any) {
      set({ error: err.message });
      throw err;
    }
  },

  checkPaywall: async () => {
    set({ checkingPaywall: true });
    try {
      const status = await apiCall('/api/invitations/check-paywall', {
        method: 'POST',
      });
      set({ paywallStatus: status, checkingPaywall: false });
      return status;
    } catch (err: any) {
      set({ error: err.message, checkingPaywall: false });
      throw err;
    }
  },

  clearError: () => set({ error: null }),
}));
```

---

## 7. Paywall Integration

### 7.1 Trigger Logic

The paywall is enforced at two levels:

**Backend enforcement (authoritative):**
- `POST /api/invitations/send` checks `check_paywall()` before sending. If payment is required, returns `requires_payment: true` in the response with zero emails sent.
- `POST /api/invitations/create-link` checks `check_paywall()` before creating. Returns HTTP 402 if payment is required.

**Frontend enforcement (UX):**
- On `/team/invite` page load, call `POST /api/invitations/check-paywall`
- If `requires_payment === true`, show the PaywallModal immediately
- The modal prevents interaction with the invitation form until dismissed or payment completed

### 7.2 Plan Requirements

| Plan | Can Invite? | Max Team Members |
|------|-------------|-----------------|
| FREE | No | 1 (owner only) |
| PRO | Yes | 5 (owner + 4) |
| ENTERPRISE | Yes | 50 (owner + 49) |

### 7.3 Paywall Modal Flow

1. User navigates to `/team/invite`
2. Store calls `checkPaywall()`
3. If `requires_payment`:
   - PaywallModal opens
   - Shows current plan (FREE) and team size
   - Displays PRO and ENTERPRISE cards with team size limits
   - "Upgrade to PRO" / "Upgrade to Enterprise" buttons
4. User clicks upgrade button
5. Calls `createCheckoutSession()` from `lib/stripe/client.ts` with:
   ```typescript
   createCheckoutSession({
     planType: 'PRO', // or 'ENTERPRISE'
     interval: 'month',
     userId: user.id,
   });
   ```
6. User completes Stripe checkout
7. Stripe webhook updates subscription in Supabase
8. User returns to `/team/invite` (configure `success_url` in checkout)
9. Page re-checks paywall -- now passes, modal stays closed
10. User can now send invitations

### 7.4 Checkout Success URL

Modify `frontend/src/app/api/stripe/create-checkout/route.ts` to accept an optional `return_url` parameter, or add a specific success handler:

```typescript
// In create-checkout route, add support for custom success URL:
const successUrl = body.returnUrl
  ? `${process.env.NEXT_PUBLIC_APP_URL}${body.returnUrl}?session_id={CHECKOUT_SESSION_ID}`
  : `${process.env.NEXT_PUBLIC_APP_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`;
```

When triggered from the invite paywall, pass `returnUrl: '/team/invite'`.

---

## 8. Flow Diagrams

### 8.1 Sending an Invitation (Email)

```
Owner/Manager                Frontend                      Backend                    Email Service
     |                          |                             |                            |
     |  Navigates to            |                             |                            |
     |  /team/invite            |                             |                            |
     |------------------------->|                             |                            |
     |                          |  POST /check-paywall        |                            |
     |                          |---------------------------->|                            |
     |                          |  { requires_payment: false }|                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  Enters emails,          |                             |                            |
     |  selects role            |                             |                            |
     |  Clicks "Send Invites"   |                             |                            |
     |------------------------->|                             |                            |
     |                          |  POST /invitations/send     |                            |
     |                          |  { emails, role }           |                            |
     |                          |---------------------------->|                            |
     |                          |                             |  For each email:           |
     |                          |                             |  1. Check paywall           |
     |                          |                             |  2. Check existing member   |
     |                          |                             |  3. Create TeamInvitation   |
     |                          |                             |  4. Generate token          |
     |                          |                             |  5. Send email              |
     |                          |                             |--------------------------->|
     |                          |                             |                            |
     |                          |                             |  Email with invite link     |
     |                          |                             |  /invite/{token}            |
     |                          |                             |                            |-->  Recipient
     |                          |                             |                            |
     |                          |  { sent: [...],             |                            |
     |                          |    failed: [...] }          |                            |
     |                          |<----------------------------|                            |
     |  Shows success/          |                             |                            |
     |  failure summary         |                             |                            |
     |<-------------------------|                             |                            |
```

### 8.2 Accepting an Invitation

```
Invitee                     Frontend                      Backend                    Supabase Auth
     |                          |                             |                            |
     |  Clicks email link       |                             |                            |
     |  /invite/{token}         |                             |                            |
     |------------------------->|                             |                            |
     |                          |  GET /validate/{token}      |                            |
     |                          |---------------------------->|                            |
     |                          |  { valid: true,             |                            |
     |                          |    org_name, role, ... }    |                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  [If not logged in]      |                             |                            |
     |  Signs up / Signs in     |                             |                            |
     |------------------------->|                             |                            |
     |                          |  supabase.auth.signUp()     |                            |
     |                          |  or signIn()                |                            |
     |                          |---------------------------------------------->           |
     |                          |  session + JWT              |                            |
     |                          |<----------------------------------------------|          |
     |                          |                             |                            |
     |  Clicks "Accept"         |                             |                            |
     |------------------------->|                             |                            |
     |                          |  POST /accept/{token}       |                            |
     |                          |  Authorization: Bearer JWT  |                            |
     |                          |---------------------------->|                            |
     |                          |                             |  1. Validate token          |
     |                          |                             |  2. Update invitation       |
     |                          |                             |     status -> accepted      |
     |                          |                             |  3. Set profile.org_id      |
     |                          |                             |  4. Set profile.role        |
     |                          |                             |                            |
     |                          |  { success: true,           |                            |
     |                          |    requires_personal_setup } |                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  [If rep]                |                             |                            |
     |  Redirect to             |                             |                            |
     |  /onboarding/personal-   |                             |                            |
     |  setup                   |                             |                            |
     |<-------------------------|                             |                            |
     |                          |                             |                            |
     |  Completes goals,        |                             |                            |
     |  focus areas, outcomes   |                             |                            |
     |------------------------->|                             |                            |
     |                          |  PUT /personal-setup        |                            |
     |                          |---------------------------->|                            |
     |                          |  { success: true }          |                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  Redirect to /dashboard  |                             |                            |
     |<-------------------------|                             |                            |
```

### 8.3 Paywall Trigger Flow

```
Owner                       Frontend                      Stripe                     Supabase
     |                          |                             |                            |
     |  Navigates to            |                             |                            |
     |  /team/invite            |                             |                            |
     |------------------------->|                             |                            |
     |                          |  POST /check-paywall        |                            |
     |                          |---------------------------->|                            |
     |                          |  { requires_payment: true,  |                            |
     |                          |    current_plan: "FREE" }   |                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  PaywallModal opens      |                             |                            |
     |  "Upgrade to invite      |                             |                            |
     |   team members"          |                             |                            |
     |<-------------------------|                             |                            |
     |                          |                             |                            |
     |  Clicks "Upgrade to PRO" |                             |                            |
     |------------------------->|                             |                            |
     |                          |  POST /api/stripe/          |                            |
     |                          |  create-checkout            |                            |
     |                          |  { planType: "PRO",         |                            |
     |                          |    userId, returnUrl:       |                            |
     |                          |    "/team/invite" }         |                            |
     |                          |---------------------------->|                            |
     |                          |  { url: stripe_checkout }   |                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  Redirect to Stripe      |                             |                            |
     |  Checkout                |                             |                            |
     |------------------------->|                             |                            |
     |                          |  Completes payment          |                            |
     |                          |                             |                            |
     |                          |  Webhook:                   |                            |
     |                          |  subscription.created       |                            |
     |                          |                             |--------------------------->|
     |                          |                             |  Update subscriptions      |
     |                          |                             |  table: plan_type = "PRO"  |
     |                          |                             |                            |
     |  Redirect to             |                             |                            |
     |  /team/invite            |                             |                            |
     |<-------------------------|                             |                            |
     |                          |                             |                            |
     |                          |  POST /check-paywall        |                            |
     |                          |---------------------------->|                            |
     |                          |  { requires_payment: false }|                            |
     |                          |<----------------------------|                            |
     |                          |                             |                            |
     |  Invite form now usable  |                             |                            |
     |<-------------------------|                             |                            |
```

---

## 9. File List

### 9.1 Files to Create

| # | File Path | Description |
|---|-----------|-------------|
| 1 | `backend/app/models/team_invitations.py` | TeamInvitation SQLAlchemy model |
| 2 | `backend/app/models/team_invite_links.py` | TeamInviteLink SQLAlchemy model |
| 3 | `backend/app/models/rep_personal_setup.py` | RepPersonalSetup SQLAlchemy model |
| 4 | `backend/app/features/invitations/__init__.py` | Feature package init |
| 5 | `backend/app/features/invitations/routes.py` | API route handlers |
| 6 | `backend/app/features/invitations/schemas.py` | Pydantic request/response schemas |
| 7 | `backend/app/features/invitations/service.py` | Business logic layer |
| 8 | `backend/app/features/invitations/permissions.py` | Role-based permission helpers |
| 9 | `backend/app/services/email_service.py` | Email sending service (Resend) |
| 10 | `frontend/src/store/invitationsStore.ts` | Zustand store for invitations |
| 11 | `frontend/src/app/team/invite/page.tsx` | Invitation management page |
| 12 | `frontend/src/app/invite/[token]/page.tsx` | Invite acceptance landing page |
| 13 | `frontend/src/app/onboarding/personal-setup/page.tsx` | Rep personal setup page |
| 14 | `frontend/src/components/invitations/PaywallModal.tsx` | Stripe paywall modal |
| 15 | `frontend/src/components/invitations/InviteEmailForm.tsx` | Multi-email invite form |
| 16 | `frontend/src/components/invitations/InviteLinkGenerator.tsx` | Shareable link generator |
| 17 | `frontend/src/components/invitations/InvitationTable.tsx` | Email invitations list table |
| 18 | `frontend/src/components/invitations/InviteLinkTable.tsx` | Invite links list table |
| 19 | `frontend/src/components/invitations/RoleBadge.tsx` | Role indicator badge |

### 9.2 Files to Modify

| # | File Path | Changes |
|---|-----------|---------|
| 1 | `backend/app/models/__init__.py` | Add imports for TeamInvitation, TeamInviteLink, RepPersonalSetup |
| 2 | `backend/main.py` | Add `app.include_router()` for invitation routes |
| 3 | `backend/app/config.py` | Add RESEND_API_KEY, EMAIL_FROM settings |
| 4 | `frontend/src/app/api/stripe/create-checkout/route.ts` | Add optional returnUrl parameter support |
| 5 | `frontend/src/config/stripe-config.ts` | Add teamSeats limit to PRO plan config |

---

## 10. Implementation Order

### Phase 1: Database & Models (Backend Foundation)

**Step 1**: Create database models
- Create `backend/app/models/team_invitations.py`
- Create `backend/app/models/team_invite_links.py`
- Create `backend/app/models/rep_personal_setup.py`
- Update `backend/app/models/__init__.py`

**Step 2**: Run database migration
- Create and run Alembic migration, or execute SQL directly in Supabase

### Phase 2: Backend API

**Step 3**: Create invitations feature structure
- Create `backend/app/features/invitations/__init__.py`
- Create `backend/app/features/invitations/permissions.py`
- Create `backend/app/features/invitations/schemas.py`

**Step 4**: Implement service layer
- Create `backend/app/features/invitations/service.py`
- Implement `generate_invite_token`, `create_email_invitation`, `create_invite_link`
- Implement `validate_invite_token`, `accept_invitation`, `check_paywall`

**Step 5**: Implement API routes
- Create `backend/app/features/invitations/routes.py`
- Implement all 8 endpoints
- Register router in `backend/main.py`

**Step 6**: Test backend endpoints
- Test with curl/httpie or FastAPI Swagger docs at `/docs`
- Verify paywall check against subscriptions table
- Verify token generation and validation

### Phase 3: Email Service

**Step 7**: Set up email service
- Add RESEND_API_KEY to `backend/app/config.py`
- Create `backend/app/services/email_service.py`
- Wire into invitation routes `_send_invite_email` function
- Test with dev mode (logs) first, then with Resend API key

### Phase 4: Frontend Store

**Step 8**: Create invitations store
- Create `frontend/src/store/invitationsStore.ts`
- Implement all actions: fetch, send, createLink, revoke, checkPaywall

### Phase 5: Frontend Components

**Step 9**: Create shared components
- Create `frontend/src/components/invitations/RoleBadge.tsx`
- Create `frontend/src/components/invitations/PaywallModal.tsx`

**Step 10**: Create invite management components
- Create `frontend/src/components/invitations/InviteEmailForm.tsx`
- Create `frontend/src/components/invitations/InviteLinkGenerator.tsx`
- Create `frontend/src/components/invitations/InvitationTable.tsx`
- Create `frontend/src/components/invitations/InviteLinkTable.tsx`

### Phase 6: Frontend Pages

**Step 11**: Build invitation management page
- Create `frontend/src/app/team/invite/page.tsx`
- Integrate PaywallModal, InviteEmailForm, InviteLinkGenerator, tables
- Test paywall flow end-to-end

**Step 12**: Build invite acceptance page
- Create `frontend/src/app/invite/[token]/page.tsx`
- Implement token validation on load
- Handle sign-up / sign-in flow for new users
- Handle accept flow for logged-in users

**Step 13**: Build personal setup page
- Create `frontend/src/app/onboarding/personal-setup/page.tsx`
- Implement multi-step form (goals, focus areas, outcomes)
- Wire to `PUT /api/invitations/personal-setup`

### Phase 7: Paywall Integration

**Step 14**: Update Stripe checkout flow
- Modify `frontend/src/app/api/stripe/create-checkout/route.ts` to support returnUrl
- Update `frontend/src/config/stripe-config.ts` with teamSeats for PRO

**Step 15**: End-to-end paywall test
- Create a FREE org, navigate to /team/invite, verify paywall appears
- Complete checkout, verify paywall clears
- Send invitations, verify emails sent

### Phase 8: Polish & Edge Cases

**Step 16**: Handle edge cases
- Expired token landing page UI
- Already-accepted invitation message
- User already in another organization
- Re-sending expired invitations
- Revoking accepted invitations (should not be possible)

**Step 17**: Add navigation
- Add "Team" or "Invite" link to sidebar/navigation for owners and managers
- Add role-based visibility (reps should not see the invite page)

**Step 18**: Hatch integration placeholder
- Add `hatch_required` flag support throughout the flow
- When `hatch_required` is true on accepted invite, redirect to Hatch instead of dashboard
- Actual Hatch integration deferred to a future plan

---

## Appendix A: Role Capability Matrix

| Capability | Owner | Admin | Manager | Rep |
|-----------|-------|-------|---------|-----|
| Send invitations (managers + reps) | Yes | Yes | No | No |
| Send invitations (reps only) | Yes | Yes | Yes | No |
| Create invite links | Yes | Yes | Yes | No |
| Revoke invitations | Yes | Yes | No | No |
| Deactivate invite links | Yes | Yes | No | No |
| View invitation list | Yes | Yes | Yes | No |
| Manage billing / paywall | Yes | Yes | No | No |
| Complete personal setup | N/A | N/A | N/A | Yes |
| Change org settings | Yes | Yes | No | No |
| Change industry/product | Yes | Yes | No | No |

## Appendix B: Token Security

- Invite tokens are generated using `secrets.token_urlsafe(32)` (256-bit entropy)
- Tokens are stored as unique indexed columns for fast lookup
- Email invite tokens expire after 7 days (configurable)
- Link tokens expire after 30 days by default (configurable, or never)
- Tokens are single-use for email invitations (status changes on accept)
- Link tokens support configurable max uses
- All token validation happens server-side; the frontend never stores tokens long-term
- The `/validate/{token}` endpoint is public (no auth required) to support the landing page, but returns only non-sensitive information (org name, role, inviter name)

## Appendix C: Environment Variables

Add to `.env`:

```env
# Email Service (Resend)
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
EMAIL_FROM=noreply@salesnest.com
```

Existing variables already in use:
```env
# Already configured
FRONTEND_URL=http://localhost:3000
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
