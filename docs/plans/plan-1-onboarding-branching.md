# Plan 1: Onboarding Branching System

## 1. Overview

This plan replaces the current 4-step linear onboarding (Organization name, Industry, What they sell, Selling to) with a three-path branching system based on how the user intends to use SalesNest.

**Entry Point:** After signup, the user lands on a path selection screen: "How will you use SalesNest?" with three options:
- **Individual** -- B2C self-serve, solo sales rep or manager using the product for personal improvement
- **Team** -- 1-50 sales reps, a manager/admin creating a team workspace
- **Organization** -- 50+ reps (same flow as Team for now, flagged for future differentiation)

**Paths Covered:**
- **Path 1 (Individual / "Nest Setup"):** Role check, industry selection, outreach type, improvement goals, optional integrations, commitment moment, then drop into a first action (not full dashboard)
- **Path 2 (Team without Hatch):** Create team, connection method, sign-up check, assign roles and invite members (paywall on first invite), team comparison settings
- **Path 3 (Team + Hatch):** Same as Path 2 but with a decision-point modal that can route into Hatch admin onboarding (Hatch covered in Plan 3; this plan only implements the modal fork)

**What stays from the current system:**
- The `onboarding_completed` boolean on Profile continues to gate access
- The existing `POST /api/onboarding/complete` endpoint is kept for backward compatibility but deprecated
- The Supabase auth flow and JWT dependency are unchanged
- The existing Organization model is extended (not replaced)

**What is removed/replaced:**
- The current 4-step linear flow pages (`Step1Organization`, `step-2`, `step-3`, `review`) are replaced by the new branching pages
- The current `onboardingStore.ts` (in both `frontend/src/store/` and `frontend/src/lib/`) is replaced by a new branching-aware store
- The current `onboardingComplete.ts` lib is replaced with path-specific completion functions

---

## 2. Database Changes

### 2.1 Modify: `profiles` table (model: `backend/app/models/profiles.py`)

Add three new columns:

```python
# In backend/app/models/profiles.py -- add these columns to class Profile:

from sqlalchemy.dialects.postgresql import JSONB

# Account type: determines which onboarding path was taken
# 'individual' = Path 1, 'team_owner' = Path 2/3 creator, 'team_member' = invited rep
account_type = Column(
    String(20),
    nullable=True,
    default=None,
    comment="individual | team_owner | team_member"
)

# Stores individual onboarding preferences (Path 1 data)
# Schema: {
#   "role_type": "individual" | "manager_individual",
#   "industries": ["SaaS", "Real Estate", ...],
#   "outreach_types": ["cold_outbound", "warm_outbound", ...],
#   "improvement_goals": ["close_rate", "response_rate", ...],
#   "commitment_accepted": true,
#   "integrations_connected": ["hubspot", ...],
#   "integrations_skipped": true
# }
onboarding_data = Column(JSONB, nullable=True, default=None)

# The onboarding path that was selected: "individual", "team", "organization"
onboarding_path = Column(
    String(20),
    nullable=True,
    default=None,
    comment="individual | team | organization"
)
```

**Full updated Profile model:**

```python
class Profile(Base):
    __tablename__ = "profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), nullable=True, unique=False)
    full_name = Column(String, nullable=True)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    role = Column(String, nullable=False, default="rep")  # rep, manager, admin, owner
    onboarding_completed = Column(Boolean, default=False)

    # NEW columns for onboarding branching
    account_type = Column(String(20), nullable=True, default=None)      # individual | team_owner | team_member
    onboarding_path = Column(String(20), nullable=True, default=None)   # individual | team | organization
    onboarding_data = Column(JSONB, nullable=True, default=None)        # Path-specific preferences

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships (unchanged)
    organization = relationship("Organization", back_populates="profiles")
    # ... rest unchanged
```

### 2.2 Modify: `organizations` table (model: `backend/app/models/organizations.py`)

Add five new columns to support team onboarding data:

```python
# In backend/app/models/organizations.py -- add these columns to class Organization:

from sqlalchemy import Boolean, Integer, Text

# What the team/org sells (free text)
what_selling = Column(Text, nullable=True)

# Team size estimate from onboarding
team_size = Column(Integer, nullable=True)

# Lead acquisition methods: ["cold_outbound", "warm_outbound", "inbound", ...]
lead_acquisition_methods = Column(JSONB, nullable=True, default=list)

# Whether team performance comparisons are enabled
team_comparison_enabled = Column(Boolean, nullable=True, default=True)

# Whether Hatch module is enabled for this org
hatch_enabled = Column(Boolean, nullable=True, default=False)

# Connection method chosen during onboarding: "csv", "crm", "manual", null
connection_method = Column(String(20), nullable=True, default=None)
```

**Full updated Organization model:**

```python
class Organization(Base):
    __tablename__ = "organizations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    industry = Column(String, nullable=True)
    settings = Column(JSONB, nullable=True, default=dict)

    # NEW columns for team onboarding
    what_selling = Column(Text, nullable=True)
    team_size = Column(Integer, nullable=True)
    lead_acquisition_methods = Column(JSONB, nullable=True, default=list)
    team_comparison_enabled = Column(Boolean, nullable=True, default=True)
    hatch_enabled = Column(Boolean, nullable=True, default=False)
    connection_method = Column(String(20), nullable=True, default=None)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships (unchanged)
    profiles = relationship("Profile", back_populates="organization")
    leads = relationship("Lead", back_populates="organization")
    crm_connections = relationship("CRMConnection", back_populates="organization", cascade="all, delete-orphan")
```

### 2.3 New Table: `team_invitations`

A new model to track pending invitations sent during team onboarding (Path 2 Step 4).

**File:** `backend/app/models/team_invitations.py`

```python
"""
Team Invitation Model - Tracks invitations sent during team onboarding
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class TeamInvitation(Base):
    __tablename__ = "team_invitations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=False)
    invited_by_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    email = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="rep")  # rep | manager
    status = Column(String(20), nullable=False, default="pending")  # pending | accepted | expired | cancelled
    invite_token = Column(String(64), nullable=False, unique=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)

    # Relationships
    organization = relationship("Organization")
    invited_by = relationship("Profile", foreign_keys=[invited_by_id])
```

### 2.4 SQL Migration

Since this project uses Supabase (no Alembic detected), the migration will be a SQL file to run directly:

**File:** `backend/sql/migrations/001_onboarding_branching.sql`

```sql
-- Migration: Onboarding Branching System
-- Plan 1: Add account_type, onboarding_path, onboarding_data to profiles
--         Add team fields to organizations
--         Create team_invitations table

-- 1. Profiles: add onboarding branching columns
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) DEFAULT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_path VARCHAR(20) DEFAULT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_data JSONB DEFAULT NULL;

-- 2. Organizations: add team onboarding columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS what_selling TEXT DEFAULT NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS team_size INTEGER DEFAULT NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS lead_acquisition_methods JSONB DEFAULT '[]'::jsonb;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS team_comparison_enabled BOOLEAN DEFAULT TRUE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS hatch_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS connection_method VARCHAR(20) DEFAULT NULL;

-- 3. Create team_invitations table
CREATE TABLE IF NOT EXISTS team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invited_by_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'rep',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    invite_token VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT chk_invitation_role CHECK (role IN ('rep', 'manager')),
    CONSTRAINT chk_invitation_status CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled'))
);

-- Indexes for team_invitations
CREATE INDEX IF NOT EXISTS idx_team_invitations_org ON team_invitations(organization_id);
CREATE INDEX IF NOT EXISTS idx_team_invitations_email ON team_invitations(email);
CREATE INDEX IF NOT EXISTS idx_team_invitations_token ON team_invitations(invite_token);
CREATE INDEX IF NOT EXISTS idx_team_invitations_status ON team_invitations(status);
```

### 2.5 Register New Model

**Modify:** `backend/app/models/__init__.py`

Add import and export for `TeamInvitation`:

```python
from .team_invitations import TeamInvitation

# Add to __all__ list:
"TeamInvitation",
```

---

## 3. Backend API Changes

### 3.1 New Pydantic Schemas

**File:** `backend/app/features/onboarding/schemas.py` (extend existing)

```python
from typing import List, Literal, Optional

from pydantic import BaseModel, EmailStr


# === Existing (keep for backward compat, mark deprecated) ===

class CompleteOnboardingPayload(BaseModel):
    """DEPRECATED: Use CompleteIndividualOnboardingPayload or CompleteTeamOnboardingPayload"""
    organization_name: str
    industry: str
    what_they_sell: str
    selling_to: Literal["businesses", "consumers", "employees", "mixed"]


# === Path Selection ===

class OnboardingPathSelection(BaseModel):
    path: Literal["individual", "team", "organization"]


# === Path 1: Individual Onboarding ===

class CompleteIndividualOnboardingPayload(BaseModel):
    # Step 0: Role check
    role_type: Literal["individual", "manager_individual"]

    # Step 1: Industries (multi-select)
    industries: List[str]  # ["SaaS", "Real Estate", "Insurance", "Finance", "Recruiting", "Other"]
    industries_other: Optional[str] = None  # Free text if "Other" selected

    # Step 2: Outreach types (multi-select)
    outreach_types: List[str]  # ["cold_outbound", "warm_outbound", "inbound", "in_person", "appointments", "other"]
    outreach_types_other: Optional[str] = None  # Free text if "other" selected

    # Step 3: Improvement goals (multi-select, dynamic based on prior answers)
    improvement_goals: List[str]  # e.g. ["close_rate", "response_rate", "objection_handling", ...]

    # Step 4: Integrations (optional)
    integrations_connected: List[str] = []  # CRM names connected: ["hubspot", "salesforce", ...]
    integrations_skipped: bool = False

    # Step 5: Commitment
    commitment_accepted: bool = True


class IndividualOnboardingResponse(BaseModel):
    success: bool
    trial_activated: bool
    trial_limits: dict  # { "days": 3, "ai_reports": 3, "practice_calls": 5, "real_rep_calls": 1, "template_calls": 2 }
    first_action_options: List[str]  # ["practice_call", "review_feedback", "view_report"]


# === Path 2: Team Onboarding ===

class CompleteTeamOnboardingPayload(BaseModel):
    # Step 1: Create team
    team_name: str
    industry: str
    what_selling: str
    team_size: int
    lead_acquisition_methods: List[str]  # ["cold_outbound", "warm_outbound", "inbound", "in_person", "appointments", "referrals", "partnerships"]

    # Step 2: Connection method
    connection_method: Literal["csv", "crm", "manual"]

    # Step 4: Roles and invites
    invitations: List["TeamInvitationPayload"] = []

    # Step 5: Team comparison
    team_comparison_enabled: bool = True

    # Hatch flag (from Path 3 modal)
    hatch_enabled: bool = False


class TeamInvitationPayload(BaseModel):
    email: str  # EmailStr if email-validator is installed
    role: Literal["rep", "manager"]


class TeamOnboardingResponse(BaseModel):
    success: bool
    organization_id: str
    invitations_sent: int
    paywall_triggered: bool  # True if invitations were sent (first invite triggers paywall)


# === Status Extension ===

class OnboardingStatusResponse(BaseModel):
    completed: bool
    path: Optional[str] = None  # "individual" | "team" | "organization" | None
    account_type: Optional[str] = None  # "individual" | "team_owner" | "team_member" | None
    organization_id: Optional[str] = None
    has_pending_invite: bool = False  # For users who were invited to a team
```

### 3.2 New/Modified API Endpoints

**File:** `backend/app/features/onboarding/routes.py` (replace existing)

```
GET  /api/onboarding/status                  -- Extended: returns path, account_type, pending invites
POST /api/onboarding/select-path             -- NEW: records the selected onboarding path
POST /api/onboarding/complete-individual     -- NEW: completes Path 1 (individual)
POST /api/onboarding/complete-team           -- NEW: completes Path 2/3 (team)
POST /api/onboarding/complete                -- KEEP (deprecated, backward compat)
POST /api/onboarding/send-invitations        -- NEW: send team invitations (can be called after onboarding too)
GET  /api/onboarding/invitation/{token}      -- NEW: validate an invitation token
POST /api/onboarding/accept-invitation       -- NEW: accept a team invitation
```

**Detailed endpoint specs:**

#### `GET /api/onboarding/status`
- **Auth:** Required (JWT)
- **Response:** `OnboardingStatusResponse`
- **Logic:**
  1. Look up Profile by `user["sub"]`
  2. Check if `onboarding_completed` is true
  3. Return `path`, `account_type`, `organization_id` from profile
  4. Check `team_invitations` table for pending invitations matching the user's email -- set `has_pending_invite` accordingly

#### `POST /api/onboarding/select-path`
- **Auth:** Required (JWT)
- **Request Body:** `OnboardingPathSelection`
- **Response:** `{ "success": true, "path": "individual" }`
- **Logic:**
  1. Look up Profile by `user["sub"]`
  2. Set `profile.onboarding_path = payload.path`
  3. If path is "organization", store as "team" internally (same flow for now) but keep the raw value for analytics
  4. Commit and return

#### `POST /api/onboarding/complete-individual`
- **Auth:** Required (JWT)
- **Request Body:** `CompleteIndividualOnboardingPayload`
- **Response:** `IndividualOnboardingResponse`
- **Logic:**
  1. Look up Profile by `user["sub"]`
  2. Set `profile.account_type = "individual"`
  3. Set `profile.onboarding_path = "individual"`
  4. Set `profile.onboarding_data` to a JSON dict of all payload fields:
     ```json
     {
       "role_type": "individual",
       "industries": ["SaaS", "Finance"],
       "industries_other": null,
       "outreach_types": ["cold_outbound", "inbound"],
       "outreach_types_other": null,
       "improvement_goals": ["close_rate", "response_rate"],
       "integrations_connected": [],
       "integrations_skipped": true,
       "commitment_accepted": true
     }
     ```
  5. Set `profile.onboarding_completed = True`
  6. Set `profile.role = "rep"` (or `"manager"` if `role_type == "manager_individual"`)
  7. Commit
  8. Return with `trial_activated: true` and trial limits dict

#### `POST /api/onboarding/complete-team`
- **Auth:** Required (JWT)
- **Request Body:** `CompleteTeamOnboardingPayload`
- **Response:** `TeamOnboardingResponse`
- **Logic:**
  1. Look up Profile by `user["sub"]`
  2. Create Organization:
     ```python
     organization = Organization(
         name=payload.team_name,
         industry=payload.industry,
         what_selling=payload.what_selling,
         team_size=payload.team_size,
         lead_acquisition_methods=payload.lead_acquisition_methods,
         team_comparison_enabled=payload.team_comparison_enabled,
         hatch_enabled=payload.hatch_enabled,
         connection_method=payload.connection_method,
     )
     db.add(organization)
     db.flush()
     ```
  3. Update profile:
     ```python
     profile.organization_id = organization.id
     profile.account_type = "team_owner"
     profile.onboarding_path = "team"  # or "organization"
     profile.role = "owner"
     profile.onboarding_completed = True
     ```
  4. If `payload.invitations` is non-empty, create TeamInvitation records:
     ```python
     import secrets
     from datetime import timedelta
     for invite in payload.invitations:
         invitation = TeamInvitation(
             organization_id=organization.id,
             invited_by_id=profile.id,
             email=invite.email,
             role=invite.role,
             invite_token=secrets.token_urlsafe(32),
             expires_at=datetime.utcnow() + timedelta(days=7),
         )
         db.add(invitation)
     ```
  5. Commit
  6. TODO: Send invitation emails (out of scope for this plan; emails are queued but sending is a separate concern)
  7. Return with `paywall_triggered = len(payload.invitations) > 0`

#### `POST /api/onboarding/send-invitations`
- **Auth:** Required (JWT, must be owner/admin of org)
- **Request Body:** `{ "invitations": [TeamInvitationPayload] }`
- **Response:** `{ "sent": int, "paywall_triggered": bool }`
- **Logic:**
  1. Look up Profile, verify role is owner/admin
  2. Create TeamInvitation records for each email
  3. Return count and paywall flag

#### `GET /api/onboarding/invitation/{token}`
- **Auth:** None required (public endpoint for invitation link)
- **Response:** `{ "valid": bool, "organization_name": str, "role": str, "email": str }`
- **Logic:**
  1. Look up TeamInvitation by `invite_token`
  2. Check not expired and status is "pending"
  3. Return org name, role, email

#### `POST /api/onboarding/accept-invitation`
- **Auth:** Required (JWT)
- **Request Body:** `{ "token": str }`
- **Response:** `{ "success": bool, "organization_id": str }`
- **Logic:**
  1. Validate token (same as GET)
  2. Look up Profile by `user["sub"]`
  3. Set `profile.organization_id = invitation.organization_id`
  4. Set `profile.account_type = "team_member"`
  5. Set `profile.role = invitation.role`
  6. Set `invitation.status = "accepted"`, `invitation.accepted_at = now()`
  7. Note: Profile `onboarding_completed` stays `False` -- invited reps go through their own mini personal setup (covered by their individual onboarding subset: goals, focus areas, outcomes -- but this is NOT the full individual Path 1; it is a simpler "rep setup" flow. This mini flow is out of scope for this plan.)
  8. Commit

---

## 4. Frontend Store Changes

### 4.1 Replace: `frontend/src/lib/onboardingStore.ts`

Delete the old store and replace with a branching-aware store.

**File:** `frontend/src/lib/onboardingStore.ts` (full replacement)

```typescript
import { create } from 'zustand';

// === Type Definitions ===

export type OnboardingPath = 'individual' | 'team' | 'organization';

export type IndividualRoleType = 'individual' | 'manager_individual';

export type Industry =
  | 'SaaS'
  | 'Real Estate'
  | 'Insurance'
  | 'Finance'
  | 'Recruiting'
  | 'Other';

export type OutreachType =
  | 'cold_outbound'
  | 'warm_outbound'
  | 'inbound'
  | 'in_person'
  | 'appointments'
  | 'other';

export type LeadAcquisitionMethod =
  | 'cold_outbound'
  | 'warm_outbound'
  | 'inbound'
  | 'in_person'
  | 'appointments'
  | 'referrals'
  | 'partnerships';

export type ConnectionMethod = 'csv' | 'crm' | 'manual';

export interface TeamInvite {
  email: string;
  role: 'rep' | 'manager';
}

// === State Interface ===

interface OnboardingState {
  // Navigation
  currentPath: OnboardingPath | null;
  currentStep: number;

  // Path 1: Individual
  individualRoleType: IndividualRoleType | null;
  industries: Industry[];
  industriesOther: string;
  outreachTypes: OutreachType[];
  outreachTypesOther: string;
  improvementGoals: string[];
  integrationsConnected: string[];
  integrationsSkipped: boolean;
  commitmentAccepted: boolean;

  // Path 2: Team
  teamName: string;
  teamIndustry: string;
  teamWhatSelling: string;
  teamSize: number | null;
  leadAcquisitionMethods: LeadAcquisitionMethod[];
  connectionMethod: ConnectionMethod | null;
  teamInvitations: TeamInvite[];
  teamComparisonEnabled: boolean;

  // Path 3: Hatch flag
  hatchEnabled: boolean;

  // Nudge modal state (shown when individual selects "manager")
  showHatchNudge: boolean;

  // Hatch decision modal state (Path 3 fork)
  showHatchDecisionModal: boolean;

  // Actions
  setPath: (path: OnboardingPath) => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (step: number) => void;
  reset: () => void;

  // Individual setters
  setIndividualRoleType: (v: IndividualRoleType) => void;
  setIndustries: (v: Industry[]) => void;
  setIndustriesOther: (v: string) => void;
  setOutreachTypes: (v: OutreachType[]) => void;
  setOutreachTypesOther: (v: string) => void;
  setImprovementGoals: (v: string[]) => void;
  setIntegrationsConnected: (v: string[]) => void;
  setIntegrationsSkipped: (v: boolean) => void;
  setCommitmentAccepted: (v: boolean) => void;

  // Team setters
  setTeamName: (v: string) => void;
  setTeamIndustry: (v: string) => void;
  setTeamWhatSelling: (v: string) => void;
  setTeamSize: (v: number) => void;
  setLeadAcquisitionMethods: (v: LeadAcquisitionMethod[]) => void;
  setConnectionMethod: (v: ConnectionMethod) => void;
  setTeamInvitations: (v: TeamInvite[]) => void;
  addTeamInvitation: (v: TeamInvite) => void;
  removeTeamInvitation: (index: number) => void;
  setTeamComparisonEnabled: (v: boolean) => void;
  setHatchEnabled: (v: boolean) => void;

  // Modal toggles
  setShowHatchNudge: (v: boolean) => void;
  setShowHatchDecisionModal: (v: boolean) => void;
}
```

### 4.2 Replace: `frontend/src/store/onboardingStore.ts`

This file is an older duplicate. Delete it or redirect exports to `frontend/src/lib/onboardingStore.ts`. Consolidate into a single store at `frontend/src/lib/onboardingStore.ts`.

### 4.3 Replace: `frontend/src/lib/onboardingComplete.ts`

**File:** `frontend/src/lib/onboardingComplete.ts` (full replacement)

```typescript
'use client';

import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

// === Helper: get auth headers ===
async function getAuthHeaders(): Promise<{ Authorization: string }> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error('Not authenticated');
  }
  return { Authorization: `Bearer ${data.session.access_token}` };
}

const API = process.env.NEXT_PUBLIC_API_URL;

// === Path Selection ===
export async function selectOnboardingPath(path: 'individual' | 'team' | 'organization') {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API}/api/onboarding/select-path`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ path }),
  });
  if (!res.ok) throw new Error('Failed to select path');
  return res.json();
}

// === Path 1: Complete Individual ===
export type CompleteIndividualPayload = {
  role_type: 'individual' | 'manager_individual';
  industries: string[];
  industries_other?: string;
  outreach_types: string[];
  outreach_types_other?: string;
  improvement_goals: string[];
  integrations_connected: string[];
  integrations_skipped: boolean;
  commitment_accepted: boolean;
};

export async function completeIndividualOnboarding(payload: CompleteIndividualPayload) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API}/api/onboarding/complete-individual`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to complete individual onboarding');
  }
  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();
  return res.json();
}

// === Path 2/3: Complete Team ===
export type CompleteTeamPayload = {
  team_name: string;
  industry: string;
  what_selling: string;
  team_size: number;
  lead_acquisition_methods: string[];
  connection_method: 'csv' | 'crm' | 'manual';
  invitations: { email: string; role: 'rep' | 'manager' }[];
  team_comparison_enabled: boolean;
  hatch_enabled: boolean;
};

export async function completeTeamOnboarding(payload: CompleteTeamPayload) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API}/api/onboarding/complete-team`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to complete team onboarding');
  }
  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();
  return res.json();
}

// === Send Invitations (post-onboarding) ===
export async function sendTeamInvitations(invitations: { email: string; role: 'rep' | 'manager' }[]) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API}/api/onboarding/send-invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ invitations }),
  });
  if (!res.ok) throw new Error('Failed to send invitations');
  return res.json();
}

// === Validate Invitation Token ===
export async function validateInvitation(token: string) {
  const res = await fetch(`${API}/api/onboarding/invitation/${token}`);
  if (!res.ok) throw new Error('Invalid invitation');
  return res.json();
}

// === Accept Invitation ===
export async function acceptInvitation(token: string) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API}/api/onboarding/accept-invitation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error('Failed to accept invitation');
  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();
  return res.json();
}
```

### 4.4 Update: `frontend/src/types/onboarding.ts`

**File:** `frontend/src/types/onboarding.ts` (extend)

```typescript
// Legacy type (keep for backward compat with any remaining references)
export type SellingToOption = 'businesses' | 'consumers' | 'employees' | 'mixed';

// New types for onboarding branching
export type OnboardingPath = 'individual' | 'team' | 'organization';

export type IndividualRoleType = 'individual' | 'manager_individual';

export type IndustryOption = 'SaaS' | 'Real Estate' | 'Insurance' | 'Finance' | 'Recruiting' | 'Other';

export type OutreachTypeOption =
  | 'cold_outbound'
  | 'warm_outbound'
  | 'inbound'
  | 'in_person'
  | 'appointments'
  | 'other';

export type LeadAcquisitionOption =
  | 'cold_outbound'
  | 'warm_outbound'
  | 'inbound'
  | 'in_person'
  | 'appointments'
  | 'referrals'
  | 'partnerships';

export type ConnectionMethodOption = 'csv' | 'crm' | 'manual';

export type ImprovementGoal =
  | 'close_rate'
  | 'response_rate'
  | 'objection_handling'
  | 'discovery_quality'
  | 'follow_up_consistency'
  | 'pipeline_velocity'
  | 'talk_ratio'
  | 'qualification_accuracy';

export interface TeamInvite {
  email: string;
  role: 'rep' | 'manager';
}
```

---

## 5. Frontend Pages & Components

### 5.1 Route Structure

All routes live under `frontend/src/app/onboarding/`:

```
/onboarding                          -- Path selection page (entry point)
/onboarding/individual/              -- Path 1 container (redirects to step-0)
/onboarding/individual/step-0        -- Role check
/onboarding/individual/step-1        -- Industry selection
/onboarding/individual/step-2        -- Outreach type
/onboarding/individual/step-3        -- Improvement goals
/onboarding/individual/step-4        -- Integrations
/onboarding/individual/step-5        -- Commitment moment
/onboarding/individual/first-action  -- First action selection (post-onboarding landing)
/onboarding/team/                    -- Path 2 container (redirects to step-1)
/onboarding/team/step-1              -- Create team
/onboarding/team/step-2              -- Connection method
/onboarding/team/step-3              -- Sign-up check (conditional)
/onboarding/team/step-4              -- Assign roles & invite
/onboarding/team/step-5              -- Team comparison settings
/onboarding/team/complete            -- Completion / redirect
/onboarding/invite/{token}           -- Invitation acceptance page (public entry)
```

Old routes to be removed:
```
/onboarding/step-2/page.tsx          -- DELETE (old "what they sell" step)
/onboarding/step-3/page.tsx          -- DELETE (old "who they sell to" step)
/onboarding/review/page.tsx          -- DELETE (old review step)
```

### 5.2 Pages (with file paths)

| Route | File | Description |
|-------|------|-------------|
| `/onboarding` | `frontend/src/app/onboarding/page.tsx` | **MODIFY** - Replace current content. Shows path selection: Individual / Team / Organization cards. |
| `/onboarding/individual/step-0` | `frontend/src/app/onboarding/individual/step-0/page.tsx` | **NEW** - Role check: "Individual contributor" vs "Manager + individual contributor". If manager, show Hatch nudge modal. |
| `/onboarding/individual/step-1` | `frontend/src/app/onboarding/individual/step-1/page.tsx` | **NEW** - Industry multi-select bubble picker. Options: SaaS, Real Estate, Insurance, Finance, Recruiting, Other (with free text). |
| `/onboarding/individual/step-2` | `frontend/src/app/onboarding/individual/step-2/page.tsx` | **NEW** - Sales outreach type multi-select. Options: Cold outbound, Warm outbound, Inbound, In-person, Appointments, Other (with free text). |
| `/onboarding/individual/step-3` | `frontend/src/app/onboarding/individual/step-3/page.tsx` | **NEW** - "What do you want to improve?" Dynamic options based on previous selections. Multi-select. |
| `/onboarding/individual/step-4` | `frontend/src/app/onboarding/individual/step-4/page.tsx` | **NEW** - Optional CRM integrations. Show CRM logos, connect now or skip. |
| `/onboarding/individual/step-5` | `frontend/src/app/onboarding/individual/step-5/page.tsx` | **NEW** - Commitment moment. "I commit to training consistently..." with checkbox/interactive element. Submit triggers API call. |
| `/onboarding/individual/first-action` | `frontend/src/app/onboarding/individual/first-action/page.tsx` | **NEW** - Post-onboarding landing. Choose ONE action: practice call, review feedback, or view report. NOT full dashboard. |
| `/onboarding/individual/layout.tsx` | `frontend/src/app/onboarding/individual/layout.tsx` | **NEW** - Layout for individual path. Includes progress bar (6 steps). |
| `/onboarding/team/step-1` | `frontend/src/app/onboarding/team/step-1/page.tsx` | **NEW** - Create team: company/team name, industry dropdown, what you're selling (text), team size (number), lead acquisition methods (multi-select). |
| `/onboarding/team/step-2` | `frontend/src/app/onboarding/team/step-2/page.tsx` | **NEW** - Connection method: CSV upload, CRM Connection, or Manual. Cards with icons. |
| `/onboarding/team/step-3` | `frontend/src/app/onboarding/team/step-3/page.tsx` | **NEW** - Sign-up check. If user is already signed up (they are -- they went through auth), this step is skipped. Included as a route for the edge case of a non-signed-up shared link flow (future). For now: auto-redirect to step-4. |
| `/onboarding/team/step-4` | `frontend/src/app/onboarding/team/step-4/page.tsx` | **NEW** - Assign roles & invite members. Add managers (email + role picker), add reps (email list). Invite by email or "copy invite link" button. Skip option. PAYWALL note shown on first invite. |
| `/onboarding/team/step-5` | `frontend/src/app/onboarding/team/step-5/page.tsx` | **NEW** - Team comparison settings. Toggle: "Allow team performance comparisons?" On/Off switch. Submit triggers API call. |
| `/onboarding/team/complete` | `frontend/src/app/onboarding/team/complete/page.tsx` | **NEW** - Success screen. "Your team is set up!" with next steps. Redirects to dashboard. |
| `/onboarding/team/layout.tsx` | `frontend/src/app/onboarding/team/layout.tsx` | **NEW** - Layout for team path. Includes progress bar (5 steps). |
| `/onboarding/invite/[token]` | `frontend/src/app/onboarding/invite/[token]/page.tsx` | **NEW** - Public invitation page. Validates token, shows org name and role. If user is logged in, accept and route to personal setup. If not, redirect to signup with return URL. |

### 5.3 Shared Components

All new shared components go in `frontend/src/app/onboarding/components/`:

| Component | File | Description |
|-----------|------|-------------|
| `PathSelector` | `frontend/src/app/onboarding/components/PathSelector.tsx` | **NEW** - Three large cards for Individual / Team / Organization. Each card has icon, title, subtitle. Framer Motion hover/click animations. |
| `OnboardingProgress` | `frontend/src/app/onboarding/components/OnboardingProgress.tsx` | **MODIFY** - Add `pathLabel` prop (e.g. "Nest Setup", "Team Setup"). Keep existing percent bar logic. |
| `OnboardingContainer` | `frontend/src/app/onboarding/components/OnboardingContainer.tsx` | **MODIFY** - Update title/subtitle to be dynamic based on path. Accept `title` and `subtitle` props. |
| `BubbleMultiSelect` | `frontend/src/app/onboarding/components/BubbleMultiSelect.tsx` | **NEW** - Reusable bubble/chip multi-select component. Props: `options: {value, label}[]`, `selected: string[]`, `onChange`, `allowOther: boolean`, `otherValue: string`, `onOtherChange`. Used by Path 1 Steps 1-3. |
| `HatchNudgeModal` | `frontend/src/app/onboarding/components/HatchNudgeModal.tsx` | **NEW** - Modal shown when individual selects "Manager" role. "Did you know you can use Hatch to onboard your team?" with CTA to switch to Team path or dismiss. Uses Radix Dialog. |
| `HatchDecisionModal` | `frontend/src/app/onboarding/components/HatchDecisionModal.tsx` | **NEW** - Modal at Team path entry (Path 3 fork). "Continue with SalesNest" vs "Use Hatch for New Hire Onboarding". Uses Radix Dialog. |
| `IntegrationCard` | `frontend/src/app/onboarding/components/IntegrationCard.tsx` | **NEW** - Card for a CRM integration option (logo, name, "Connect" button). Used in Path 1 Step 4. |
| `CommitmentStep` | `frontend/src/app/onboarding/components/CommitmentStep.tsx` | **NEW** - Interactive commitment component. Animated checkbox, motivational text, Framer Motion entrance. |
| `InviteMemberRow` | `frontend/src/app/onboarding/components/InviteMemberRow.tsx` | **NEW** - Row with email input + role dropdown ("Rep" / "Manager") + remove button. Used in Team Step 4. |
| `ConnectionMethodCard` | `frontend/src/app/onboarding/components/ConnectionMethodCard.tsx` | **NEW** - Card for CSV / CRM / Manual selection. Icon, title, description. Used in Team Step 2. |
| `FirstActionCard` | `frontend/src/app/onboarding/components/FirstActionCard.tsx` | **NEW** - Card for the post-onboarding first action choice. Icon, title, description, CTA. Used in Individual first-action page. |

### 5.4 Layout Changes

**File:** `frontend/src/app/onboarding/layout.tsx` (modify)

The root onboarding layout stays minimal (centered flex container). Path-specific layouts handle progress bars.

```typescript
// frontend/src/app/onboarding/layout.tsx -- keep as-is, simple centered layout
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      {children}
    </div>
  );
}
```

**New:** `frontend/src/app/onboarding/individual/layout.tsx`

```typescript
'use client';

import { OnboardingProgress } from '../components/OnboardingProgress';
import { OnboardingContainer } from '../components/OnboardingContainer';
import { useOnboardingStore } from '@/lib/onboardingStore';

export default function IndividualOnboardingLayout({ children }: { children: React.ReactNode }) {
  const currentStep = useOnboardingStore((s) => s.currentStep);
  const TOTAL_STEPS = 6; // step-0 through step-5

  return (
    <OnboardingContainer title="Nest Setup" subtitle="Let's personalize your experience">
      <OnboardingProgress step={currentStep} totalSteps={TOTAL_STEPS} pathLabel="Nest Setup" />
      {children}
    </OnboardingContainer>
  );
}
```

**New:** `frontend/src/app/onboarding/team/layout.tsx`

```typescript
'use client';

import { OnboardingProgress } from '../components/OnboardingProgress';
import { OnboardingContainer } from '../components/OnboardingContainer';
import { useOnboardingStore } from '@/lib/onboardingStore';

export default function TeamOnboardingLayout({ children }: { children: React.ReactNode }) {
  const currentStep = useOnboardingStore((s) => s.currentStep);
  const TOTAL_STEPS = 5; // step-1 through step-5

  return (
    <OnboardingContainer title="Team Setup" subtitle="Set up your sales team">
      <OnboardingProgress step={currentStep} totalSteps={TOTAL_STEPS} pathLabel="Team Setup" />
      {children}
    </OnboardingContainer>
  );
}
```

---

## 6. Flow Diagrams

### 6.1 Entry Point Flow

```
User signs up (auth)
    |
    v
GET /api/onboarding/status
    |
    +-- completed=true  --> redirect to /dashboard
    +-- completed=false, has_pending_invite=true --> redirect to /onboarding/invite/{token}
    +-- completed=false, has_pending_invite=false --> show /onboarding (Path Selection)
```

### 6.2 Path Selection Flow

```
/onboarding (Path Selection)
    |
    "How will you use SalesNest?"
    |
    +-- [Individual]    --> POST /api/onboarding/select-path {path:"individual"}
    |                       --> redirect to /onboarding/individual/step-0
    |
    +-- [Team (1-50)]   --> POST /api/onboarding/select-path {path:"team"}
    |                       --> Show HatchDecisionModal
    |                           +-- "Continue with SalesNest"         --> redirect to /onboarding/team/step-1
    |                           +-- "Use Hatch for New Hire Onboarding" --> set hatchEnabled=true
    |                                                                      --> redirect to /onboarding/team/step-1
    |
    +-- [Organization (50+)] --> POST /api/onboarding/select-path {path:"organization"}
                                 --> Show HatchDecisionModal (same as Team)
                                     --> redirect to /onboarding/team/step-1
```

### 6.3 Path 1: Individual ("Nest Setup") Flow

```
/onboarding/individual/step-0  (Role Check)
    |
    "How do you use SalesNest?"
    +-- [Individual contributor]           --> store roleType="individual" --> next
    +-- [Manager + individual contributor] --> store roleType="manager_individual"
                                               --> Show HatchNudgeModal
                                                   +-- [Dismiss] --> next
                                                   +-- [Switch to Team] --> redirect /onboarding (restart with team)
    v
/onboarding/individual/step-1  (Industry)
    |
    Bubble multi-select: SaaS, Real Estate, Insurance, Finance, Recruiting, Other [free text]
    Minimum 1 selection required
    v
/onboarding/individual/step-2  (Outreach Type)
    |
    Multi-select: Cold outbound, Warm outbound, Inbound, In-person, Appointments, Other [free text]
    Minimum 1 selection required
    v
/onboarding/individual/step-3  (Improvement Goals)
    |
    Dynamic options based on industries + outreach types selected:
    - If cold outbound: "Response rate", "Email open rate", "Meeting booking rate"
    - If warm outbound: "Follow-up consistency", "Response rate", "Conversion rate"
    - If inbound: "Discovery quality", "Qualification accuracy", "Speed to lead"
    - If in-person: "Close rate", "Objection handling", "Presentation skills"
    - If appointments: "Show rate", "Talk ratio", "Pipeline velocity"
    - Always available: "Close rate", "Objection handling", "Talk ratio"
    These become the North Star metrics on the dashboard
    v
/onboarding/individual/step-4  (Integrations)
    |
    CRM logos: HubSpot, Salesforce, Pipedrive, Zoho, Close, "Other CRM"
    Each card: [Connect] button (disabled placeholder for now) or [Skip for now]
    --> Skipping is fine, no penalty
    v
/onboarding/individual/step-5  (Commitment)
    |
    "I commit to training consistently to improve my sales skills."
    Interactive checkbox + animated confirmation
    --> POST /api/onboarding/complete-individual with all collected data
    v
/onboarding/individual/first-action  (First Action)
    |
    "Let's get started with ONE thing."
    Three cards:
    +-- [Start a Practice Call]  --> redirect to /training/practice (or equivalent)
    +-- [Review My Feedback]     --> redirect to /training/feedback (or equivalent)
    +-- [View My Report]         --> redirect to /reports (or equivalent)

    Trial activated: 3-day trial
    Trial limits: 3 AI reports, 5 practice calls, 1 "real rep" call, 2 template calls
```

### 6.4 Path 2: Team (without Hatch) Flow

```
/onboarding/team/step-1  (Create Team)
    |
    Form fields:
    - Company/team name (text input, required)
    - Industry (dropdown, required)
    - What are you selling? (text area, required)
    - Team size (number input, required)
    - Lead acquisition methods (multi-select checkboxes):
      Cold outbound, Warm outbound, Inbound, In-person,
      Appointments, Referrals, Partnerships
    v
/onboarding/team/step-2  (Connection Method)
    |
    Three cards:
    +-- [CSV Upload]      --> store connectionMethod="csv"
    +-- [CRM Connection]  --> store connectionMethod="crm"
    +-- [Manual Entry]    --> store connectionMethod="manual"
    (All are selection-only at this step; actual import happens post-onboarding)
    v
/onboarding/team/step-3  (Sign-up Check)
    |
    User is already signed up (came through auth) --> auto-skip to step-4
    (This step exists for future shared-link flow where non-users hit team setup)
    v
/onboarding/team/step-4  (Assign Roles & Invite)
    |
    - "Add Team Members" section:
      - [+ Add Manager] --> InviteMemberRow with role="manager"
      - [+ Add Rep]     --> InviteMemberRow with role="rep"
      - Each row: email input + role badge + [x] remove
    - "Or share this invite link" --> copy-to-clipboard button (generates link /onboarding/invite/{token})
    - [Skip for now] button
    - NOTE: PAYWALL triggers on first invitation sent
    - Banner: "Adding team members requires a Team plan. You'll be prompted to upgrade."
    v
/onboarding/team/step-5  (Team Comparison Settings)
    |
    Toggle: "Allow team performance comparisons?"
    Description: "When enabled, managers can compare rep performance side-by-side."
    [On] / [Off] toggle switch
    --> POST /api/onboarding/complete-team with all collected data
    v
/onboarding/team/complete  (Success)
    |
    "Your team is set up!"
    Summary of what was created:
    - Team name, industry, member count
    - "Invitations sent to X people"
    - [Go to Dashboard] button --> redirect to /dashboard
```

### 6.5 Path 3: Team + Hatch Flow

```
(Same as Path 2, but entered via HatchDecisionModal choosing "Use Hatch")
    |
    hatchEnabled = true is stored throughout
    |
    After /onboarding/team/complete:
    +-- If hatchEnabled=true --> redirect to /hatch/admin/onboarding (Plan 3 scope)
    +-- If hatchEnabled=false --> redirect to /dashboard
```

### 6.6 Invitation Acceptance Flow

```
User clicks invitation link: /onboarding/invite/{token}
    |
    GET /api/onboarding/invitation/{token}
    |
    +-- Invalid/expired --> "This invitation is no longer valid" + [Go to Sign Up]
    +-- Valid -->
        |
        "You've been invited to join {orgName} as a {role}"
        |
        +-- User is logged in:
        |   [Accept Invitation] --> POST /api/onboarding/accept-invitation {token}
        |   --> Profile updated with org_id, role, account_type="team_member"
        |   --> Redirect to rep personal setup (future mini-onboarding, out of scope)
        |   --> For now: redirect to /dashboard
        |
        +-- User is NOT logged in:
            [Sign Up to Join] --> redirect to /auth/signup?invite={token}&returnTo=/onboarding/invite/{token}
            [Log In to Join]  --> redirect to /auth/login?returnTo=/onboarding/invite/{token}
```

---

## 7. File List

### 7.1 Backend: Files to Create

| # | File Path | Description |
|---|-----------|-------------|
| 1 | `backend/app/models/team_invitations.py` | New TeamInvitation SQLAlchemy model |
| 2 | `backend/sql/migrations/001_onboarding_branching.sql` | SQL migration for new columns and tables |

### 7.2 Backend: Files to Modify

| # | File Path | Changes |
|---|-----------|---------|
| 1 | `backend/app/models/profiles.py` | Add `account_type`, `onboarding_path`, `onboarding_data` columns. Add `JSONB` import. |
| 2 | `backend/app/models/organizations.py` | Add `what_selling`, `team_size`, `lead_acquisition_methods`, `team_comparison_enabled`, `hatch_enabled`, `connection_method` columns. Add `Boolean`, `Integer`, `Text` imports. |
| 3 | `backend/app/models/__init__.py` | Add `from .team_invitations import TeamInvitation` and add to `__all__`. |
| 4 | `backend/app/features/onboarding/schemas.py` | Add all new Pydantic schemas (see Section 3.1). Keep old `CompleteOnboardingPayload` marked deprecated. |
| 5 | `backend/app/features/onboarding/routes.py` | Add new endpoints: `select-path`, `complete-individual`, `complete-team`, `send-invitations`, `invitation/{token}`, `accept-invitation`. Modify `status` endpoint. Keep old `complete` endpoint. |

### 7.3 Frontend: Files to Create

| # | File Path | Description |
|---|-----------|-------------|
| 1 | `frontend/src/app/onboarding/components/PathSelector.tsx` | Three-card path selection component |
| 2 | `frontend/src/app/onboarding/components/BubbleMultiSelect.tsx` | Reusable bubble/chip multi-select |
| 3 | `frontend/src/app/onboarding/components/HatchNudgeModal.tsx` | Modal for manager -> Hatch nudge |
| 4 | `frontend/src/app/onboarding/components/HatchDecisionModal.tsx` | Modal for Team/Hatch fork |
| 5 | `frontend/src/app/onboarding/components/IntegrationCard.tsx` | CRM integration card |
| 6 | `frontend/src/app/onboarding/components/CommitmentStep.tsx` | Commitment checkbox with animation |
| 7 | `frontend/src/app/onboarding/components/InviteMemberRow.tsx` | Email + role row for team invites |
| 8 | `frontend/src/app/onboarding/components/ConnectionMethodCard.tsx` | Card for CSV/CRM/Manual selection |
| 9 | `frontend/src/app/onboarding/components/FirstActionCard.tsx` | Post-onboarding action card |
| 10 | `frontend/src/app/onboarding/individual/layout.tsx` | Layout for individual path (progress bar) |
| 11 | `frontend/src/app/onboarding/individual/step-0/page.tsx` | Role check step |
| 12 | `frontend/src/app/onboarding/individual/step-1/page.tsx` | Industry selection step |
| 13 | `frontend/src/app/onboarding/individual/step-2/page.tsx` | Outreach type step |
| 14 | `frontend/src/app/onboarding/individual/step-3/page.tsx` | Improvement goals step |
| 15 | `frontend/src/app/onboarding/individual/step-4/page.tsx` | Integrations step |
| 16 | `frontend/src/app/onboarding/individual/step-5/page.tsx` | Commitment step |
| 17 | `frontend/src/app/onboarding/individual/first-action/page.tsx` | First action selection |
| 18 | `frontend/src/app/onboarding/team/layout.tsx` | Layout for team path (progress bar) |
| 19 | `frontend/src/app/onboarding/team/step-1/page.tsx` | Create team step |
| 20 | `frontend/src/app/onboarding/team/step-2/page.tsx` | Connection method step |
| 21 | `frontend/src/app/onboarding/team/step-3/page.tsx` | Sign-up check (auto-skip) |
| 22 | `frontend/src/app/onboarding/team/step-4/page.tsx` | Assign roles & invite step |
| 23 | `frontend/src/app/onboarding/team/step-5/page.tsx` | Team comparison settings step |
| 24 | `frontend/src/app/onboarding/team/complete/page.tsx` | Team setup success page |
| 25 | `frontend/src/app/onboarding/invite/[token]/page.tsx` | Invitation acceptance page |

### 7.4 Frontend: Files to Modify

| # | File Path | Changes |
|---|-----------|---------|
| 1 | `frontend/src/app/onboarding/page.tsx` | Replace entire content with PathSelector-based page |
| 2 | `frontend/src/app/onboarding/layout.tsx` | Keep as-is (already minimal). No changes needed. |
| 3 | `frontend/src/app/onboarding/components/OnboardingProgress.tsx` | Add optional `pathLabel` prop |
| 4 | `frontend/src/app/onboarding/components/OnboardingContainer.tsx` | Make `title` and `subtitle` props configurable instead of hardcoded |
| 5 | `frontend/src/lib/onboardingStore.ts` | Full replacement with branching store (Section 4.1) |
| 6 | `frontend/src/lib/onboardingComplete.ts` | Full replacement with path-specific functions (Section 4.3) |
| 7 | `frontend/src/types/onboarding.ts` | Add new type definitions (Section 4.4) |
| 8 | `frontend/src/store/onboardingStore.ts` | Delete or re-export from `frontend/src/lib/onboardingStore.ts` |

### 7.5 Frontend: Files to Delete

| # | File Path | Reason |
|---|-----------|--------|
| 1 | `frontend/src/app/onboarding/components/Step1Organization.tsx` | Replaced by PathSelector + individual/team steps |
| 2 | `frontend/src/app/onboarding/step-2/page.tsx` | Old linear step, replaced by path-specific steps |
| 3 | `frontend/src/app/onboarding/step-3/page.tsx` | Old linear step, replaced by path-specific steps |
| 4 | `frontend/src/app/onboarding/review/page.tsx` | Old linear step, review is now integrated into final step of each path |

---

## 8. Implementation Order

### Phase 1: Database & Backend Foundation

1. **Run SQL migration** -- Execute `001_onboarding_branching.sql` against the Supabase database to add all new columns and the `team_invitations` table.

2. **Update SQLAlchemy models** -- Modify `profiles.py`, `organizations.py`, create `team_invitations.py`, update `__init__.py`. These must match the SQL migration.

3. **Update Pydantic schemas** -- Extend `backend/app/features/onboarding/schemas.py` with all new request/response models.

4. **Implement backend endpoints** -- Update `backend/app/features/onboarding/routes.py`:
   - a. Extend `GET /status` with new fields
   - b. Add `POST /select-path`
   - c. Add `POST /complete-individual`
   - d. Add `POST /complete-team`
   - e. Add `POST /send-invitations`
   - f. Add `GET /invitation/{token}`
   - g. Add `POST /accept-invitation`
   - h. Keep old `POST /complete` (deprecated)

5. **Test backend endpoints** -- Use curl / Postman / pytest to verify all new endpoints work with the JWT auth flow.

### Phase 2: Frontend Store & Types

6. **Update TypeScript types** -- Extend `frontend/src/types/onboarding.ts` with all new type definitions.

7. **Replace onboarding store** -- Rewrite `frontend/src/lib/onboardingStore.ts` with the new branching-aware Zustand store.

8. **Replace onboarding API lib** -- Rewrite `frontend/src/lib/onboardingComplete.ts` with all path-specific API functions.

9. **Clean up old store** -- Delete or re-export `frontend/src/store/onboardingStore.ts` to point at the new lib store.

### Phase 3: Shared Components

10. **Build shared components** -- Create all components in `frontend/src/app/onboarding/components/`:
    - a. `PathSelector.tsx`
    - b. `BubbleMultiSelect.tsx`
    - c. `HatchNudgeModal.tsx`
    - d. `HatchDecisionModal.tsx`
    - e. `IntegrationCard.tsx`
    - f. `CommitmentStep.tsx`
    - g. `InviteMemberRow.tsx`
    - h. `ConnectionMethodCard.tsx`
    - i. `FirstActionCard.tsx`

11. **Update existing shared components** -- Modify `OnboardingProgress.tsx` and `OnboardingContainer.tsx` to accept new props.

### Phase 4: Individual Path (Path 1)

12. **Create individual path layout** -- `frontend/src/app/onboarding/individual/layout.tsx`

13. **Build individual steps** -- Create pages in order:
    - a. `step-0/page.tsx` (Role check)
    - b. `step-1/page.tsx` (Industry selection)
    - c. `step-2/page.tsx` (Outreach type)
    - d. `step-3/page.tsx` (Improvement goals -- including dynamic options logic)
    - e. `step-4/page.tsx` (Integrations)
    - f. `step-5/page.tsx` (Commitment -- triggers complete-individual API)
    - g. `first-action/page.tsx` (Post-onboarding landing)

14. **Test individual path end-to-end** -- Sign up, select Individual, go through all 6 steps, verify profile is updated correctly in the database.

### Phase 5: Team Path (Path 2/3)

15. **Create team path layout** -- `frontend/src/app/onboarding/team/layout.tsx`

16. **Build team steps** -- Create pages in order:
    - a. `step-1/page.tsx` (Create team)
    - b. `step-2/page.tsx` (Connection method)
    - c. `step-3/page.tsx` (Sign-up check -- auto-skip)
    - d. `step-4/page.tsx` (Assign roles & invite -- includes paywall banner)
    - e. `step-5/page.tsx` (Team comparison -- triggers complete-team API)
    - f. `complete/page.tsx` (Success page)

17. **Test team path end-to-end** -- Sign up, select Team, go through all 5 steps, verify organization and profile created correctly.

### Phase 6: Invitation Flow

18. **Build invitation page** -- Create `frontend/src/app/onboarding/invite/[token]/page.tsx`

19. **Test invitation flow** -- Create a team with invitations, click the invite link, verify it shows correct org/role, accept as a new user.

### Phase 7: Entry Point & Cleanup

20. **Replace entry page** -- Rewrite `frontend/src/app/onboarding/page.tsx` to show PathSelector with Hatch decision modal logic.

21. **Delete old files** -- Remove `Step1Organization.tsx`, old `step-2/page.tsx`, old `step-3/page.tsx`, `review/page.tsx`.

22. **Update auth redirect** -- Verify `authStore.ts` still correctly redirects to `/onboarding` when `onboarding_completed === false`. No changes expected, but verify.

23. **Final integration test** -- Complete all three paths end-to-end:
    - Individual flow: signup -> path select -> 6 steps -> first action
    - Team flow: signup -> path select -> hatch modal (dismiss) -> 5 steps -> dashboard
    - Team+Hatch flow: signup -> path select -> hatch modal (accept) -> 5 steps -> hatch redirect
    - Invitation flow: get invite link -> signup -> accept -> dashboard

---

## Appendix A: Improvement Goals Mapping

The dynamic improvement goals shown in Individual Path Step 3 depend on the outreach types and industries selected in Steps 1-2. This mapping is implemented in the frontend only (no backend logic needed).

```typescript
// frontend/src/app/onboarding/individual/step-3/goalMapping.ts

export const GOALS_BY_OUTREACH: Record<string, string[]> = {
  cold_outbound: ['response_rate', 'email_open_rate', 'meeting_booking_rate'],
  warm_outbound: ['follow_up_consistency', 'response_rate', 'conversion_rate'],
  inbound: ['discovery_quality', 'qualification_accuracy', 'speed_to_lead'],
  in_person: ['close_rate', 'objection_handling', 'presentation_skills'],
  appointments: ['show_rate', 'talk_ratio', 'pipeline_velocity'],
  other: ['close_rate', 'objection_handling'],
};

export const ALWAYS_AVAILABLE_GOALS = ['close_rate', 'objection_handling', 'talk_ratio'];

export function getAvailableGoals(outreachTypes: string[]): string[] {
  const goals = new Set<string>(ALWAYS_AVAILABLE_GOALS);
  for (const type of outreachTypes) {
    const typeGoals = GOALS_BY_OUTREACH[type] || [];
    typeGoals.forEach((g) => goals.add(g));
  }
  return Array.from(goals);
}
```

## Appendix B: Trial Limits Constants

```typescript
// frontend/src/config/trial-config.ts (new file)

export const TRIAL_LIMITS = {
  days: 3,
  ai_reports: 3,
  practice_calls: 5,
  real_rep_calls: 1,
  template_calls: 2,
} as const;
```

```python
# backend/app/features/onboarding/constants.py (new file)

INDIVIDUAL_TRIAL_LIMITS = {
    "days": 3,
    "ai_reports": 3,
    "practice_calls": 5,
    "real_rep_calls": 1,
    "template_calls": 2,
}
```

## Appendix C: CRM Integration Options

The integration cards in Individual Path Step 4 are placeholder UI only. Actual CRM connection is handled by the existing CRM integration feature (`backend/app/features/crm/`). The onboarding step only records which CRMs the user expressed interest in connecting.

```typescript
// Used in IntegrationCard component
export const CRM_OPTIONS = [
  { id: 'hubspot', name: 'HubSpot', logo: '/images/crm/hubspot.svg' },
  { id: 'salesforce', name: 'Salesforce', logo: '/images/crm/salesforce.svg' },
  { id: 'pipedrive', name: 'Pipedrive', logo: '/images/crm/pipedrive.svg' },
  { id: 'zoho', name: 'Zoho CRM', logo: '/images/crm/zoho.svg' },
  { id: 'close', name: 'Close', logo: '/images/crm/close.svg' },
  { id: 'other', name: 'Other CRM', logo: '/images/crm/generic.svg' },
];
```

## Appendix D: Notes for Future Plans

- **Plan 3 (Hatch):** When `hatch_enabled=true` on the organization, the team/complete page redirects to `/hatch/admin/onboarding` instead of `/dashboard`. The Hatch onboarding flow is a separate feature not covered here.
- **Rep Personal Setup:** Invited reps (`account_type="team_member"`) who accept an invitation will eventually go through a mini personal setup (subset of Path 1: goals, focus areas). This is not implemented in this plan -- they currently redirect to `/dashboard` after accepting.
- **Paywall Integration:** Team Step 4 shows a banner about the paywall, but the actual Stripe checkout trigger on first invite is a separate integration point. The existing Stripe infrastructure (`frontend/src/app/api/stripe/`) will be extended to handle team plan checkout. For this plan, the `paywall_triggered: bool` flag is returned from the API and the frontend can use it to redirect to checkout.
- **Email Sending:** `POST /api/onboarding/send-invitations` and `POST /api/onboarding/complete-team` create invitation records but do NOT send emails. Email delivery is a separate concern (e.g., Resend, SendGrid, or Supabase Edge Functions).
