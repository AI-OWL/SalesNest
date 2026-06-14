/**
 * Temporary preview data for owner/admin Team tab (`/team`).
 * Set `USE_MOCK_TEAM_TAB` to `false` or delete this file when live roster data is enough.
 */
import type { TeamMember } from '@/features/settings/api'
import type { InvitationResponse } from '@/features/invitations/api'

/** Flip to `false` to use live `/api/settings/team/members` + invitations only. */
export const USE_MOCK_TEAM_TAB = false

const joined = (monthsAgo: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() - monthsAgo)
  return d.toISOString()
}

const inviteCreated = (daysAgo: number) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString()
}

export const MOCK_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'mock-owner',
    full_name: 'Alex Morgan',
    email: 'alex.morgan@acme.co',
    role: 'admin',
    status: 'active',
    joined_at: joined(14),
    is_current_user: true,
  },
  {
    id: 'mock-admin',
    full_name: 'Priya Shah',
    email: 'priya.shah@acme.co',
    role: 'admin',
    status: 'active',
    joined_at: joined(11),
    is_current_user: false,
  },
  {
    id: 'mock-mgr-1',
    full_name: 'Jordan Lee',
    email: 'jordan.lee@acme.co',
    role: 'manager',
    status: 'active',
    joined_at: joined(8),
    is_current_user: false,
  },
  {
    id: 'mock-rep-1',
    full_name: 'Sam Rivera',
    email: 'sam.rivera@acme.co',
    role: 'salesrep',
    status: 'active',
    joined_at: joined(5),
    is_current_user: false,
  },
  {
    id: 'mock-rep-2',
    full_name: 'Taylor Brooks',
    email: 'taylor.brooks@acme.co',
    role: 'salesrep',
    status: 'active',
    joined_at: joined(3),
    is_current_user: false,
  },
  {
    id: 'mock-rep-3',
    full_name: 'Casey Nguyen',
    email: 'casey.nguyen@acme.co',
    role: 'salesrep',
    status: 'active',
    joined_at: joined(2),
    is_current_user: false,
  },
  {
    id: 'mock-rep-4',
    full_name: 'Morgan Ellis',
    email: 'morgan.ellis@acme.co',
    role: 'rep',
    status: 'active',
    joined_at: joined(1),
    is_current_user: false,
  },
]

export const MOCK_TEAM_PENDING_INVITATIONS: InvitationResponse[] = [
  {
    id: 'mock-inv-1',
    email: 'jamie.kim@acme.co',
    role: 'salesrep',
    status: 'pending',
    invite_type: 'email',
    hatch_required: true,
    created_at: inviteCreated(2),
    expires_at: inviteCreated(-5),
    accepted_at: null,
    inviter_name: 'Alex Morgan',
  },
  {
    id: 'mock-inv-2',
    email: 'riley.chen@acme.co',
    role: 'salesrep',
    status: 'pending',
    invite_type: 'email',
    hatch_required: false,
    created_at: inviteCreated(5),
    expires_at: inviteCreated(-2),
    accepted_at: null,
    inviter_name: 'Priya Shah',
  },
]
