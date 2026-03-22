// ── Meeting Room shared types ─────────────────────────────────────────────────

export type DealStage = 'discovery' | 'demo' | 'proposal' | 'negotiation' | 'closing'
export type MeetingStatus = 'prep' | 'ready' | 'simulated' | 'completed'
export type RoleInDeal =
  | 'champion'
  | 'economic_buyer'
  | 'influencer'
  | 'blocker'
  | 'end_user'
  | 'technical_buyer'
export type ResearchStatus = 'pending' | 'processing' | 'done' | 'error'
export type SimMode = 'online' | 'offline' | 'champion_prep' | 'competitive'

export interface StakeholderResearch {
  id: string
  stakeholder_id: string
  bio_summary: string
  company_intel: {
    headline: string
    recent_news: string[]
    pain_points: string[]
    growth_signals: string[]
  }
  likely_priorities: string[]
  likely_objections: string[]
  talk_track_hints: string[]
  competitive_intel: string
  linkedin_posts: { date: string; text: string; engagement: number }[]
  created_at: string
  updated_at: string
}

export interface Stakeholder {
  id: string
  meeting_id: string
  first_name: string
  last_name: string | null
  title: string | null
  company_name: string | null
  linkedin_url: string | null
  email: string | null
  role_in_deal: RoleInDeal
  persona_id: string | null
  research_status: ResearchStatus
  seat_position: number
  avatar_url: string | null
  research: StakeholderResearch | null
  created_at: string
}

export interface MeetingRoom {
  id: string
  user_id: string
  name: string
  company_name: string | null
  meeting_date: string | null
  deal_stage: DealStage
  deal_value: number | null
  objective: string | null
  notes: string | null
  status: MeetingStatus
  stakeholder_count?: number
  stakeholders?: Stakeholder[]
  created_at: string
  updated_at: string
}

export interface StakeholderScore {
  engagement: number
  objection_handling: number
  rapport: number
  next_step_secured: boolean
}

export interface TranscriptTurn {
  turn?: number
  speaker: string
  text: string
  timestamp_ms?: number
}

export interface FollowupTemplate {
  stakeholder_id: string
  stakeholder_name: string
  role_in_deal: RoleInDeal
  email_subject: string
  email_body: string
  sms_text: string
}

export interface MeetingSimulation {
  id: string
  meeting_id: string
  user_id: string
  mode: SimMode
  status: 'pending' | 'active' | 'completed' | 'abandoned'
  transcript: TranscriptTurn[]
  overall_score: number | null
  stakeholder_scores: Record<string, StakeholderScore>
  ai_brief: string | null
  ai_followup_templates: FollowupTemplate[]
  coaching_notes: string | null
  duration_ms: number | null
  created_at: string
  completed_at: string | null
}

// ── Label maps ────────────────────────────────────────────────────────────────

export const STAGE_LABELS: Record<DealStage, string> = {
  discovery: 'Discovery',
  demo: 'Demo',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  closing: 'Closing',
}

export const STAGE_COLORS: Record<DealStage, string> = {
  discovery: '#3B82F6',
  demo: '#8B5CF6',
  proposal: '#F59E0B',
  negotiation: '#F97316',
  closing: '#22C55E',
}

export const ROLE_LABELS: Record<RoleInDeal, string> = {
  champion: 'Champion',
  economic_buyer: 'Economic Buyer',
  influencer: 'Influencer',
  blocker: 'Blocker',
  end_user: 'End User',
  technical_buyer: 'Technical Buyer',
}

export const ROLE_COLORS: Record<RoleInDeal, string> = {
  champion: '#22C55E',
  economic_buyer: '#8B5CF6',
  influencer: '#3B82F6',
  blocker: '#EF4444',
  end_user: '#F59E0B',
  technical_buyer: '#06B6D4',
}

export const ROLE_ICONS: Record<RoleInDeal, string> = {
  champion: '⭐',
  economic_buyer: '💰',
  influencer: '🎯',
  blocker: '🚫',
  end_user: '👤',
  technical_buyer: '⚙️',
}

export const STATUS_LABELS: Record<MeetingStatus, string> = {
  prep: 'In Prep',
  ready: 'Ready',
  simulated: 'Simulated',
  completed: 'Completed',
}

export const STATUS_COLORS: Record<MeetingStatus, string> = {
  prep: '#F59E0B',
  ready: '#3B82F6',
  simulated: '#8B5CF6',
  completed: '#22C55E',
}

export const SIM_MODE_LABELS: Record<SimMode, string> = {
  online: 'Full Simulation',
  offline: 'Offline (Table View)',
  champion_prep: 'Champion Prep',
  competitive: 'Competitive Mode',
}
