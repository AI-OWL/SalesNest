import type { LucideIcon } from 'lucide-react'
import { EyeOff, GraduationCap, PhoneOff, Users } from 'lucide-react'

export type PainPointVisualId = 'training' | 'visibility' | 'coaching' | 'revenue'
export type PainPointColor = 'blue' | 'amber' | 'purple' | 'red'

export type PainPointItem = {
  id: string
  title: string
  description: string
  /** Single muted closing line under the visual */
  closing: string
  icon: LucideIcon
  visual: PainPointVisualId
  caption: string
  color: PainPointColor
  accent: string
  accentSoft: string
}

export const PAIN_POINT_COLORS: Record<
  PainPointColor,
  { accent: string; soft: string }
> = {
  blue: { accent: '#2563EB', soft: '#DBEAFE' },
  amber: { accent: '#D97706', soft: '#FEF3C7' },
  purple: { accent: '#7C3AED', soft: '#EDE9FE' },
  red: { accent: '#DC2626', soft: '#FEE2E2' },
}

export const PAIN_POINT_ITEMS: PainPointItem[] = [
  {
    id: 'training',
    title: 'Inconsistent training',
    description:
      'Every rep learns a different version of great. Same company, four “right” ways to sell.',
    closing: 'Same company. Four different versions of great. No shared standard.',
    icon: GraduationCap,
    visual: 'training',
    caption: '4 reps, 4 different pitches',
    color: 'blue',
    accent: PAIN_POINT_COLORS.blue.accent,
    accentSoft: PAIN_POINT_COLORS.blue.soft,
  },
  {
    id: 'visibility',
    title: 'Limited visibility',
    description:
      'Skill gaps stay hidden until the forecast slips, after the call that would have told you is already gone.',
    closing: '38% of live pipeline days reviewed. The rest stay invisible.',
    icon: EyeOff,
    visual: 'visibility',
    caption: 'You find out after the quarter closes',
    color: 'amber',
    accent: PAIN_POINT_COLORS.amber.accent,
    accentSoft: PAIN_POINT_COLORS.amber.soft,
  },
  {
    id: 'coaching',
    title: 'Limited coaching capacity',
    description:
      "You can't sit on every call. Calendars fill. Coaching becomes a privilege, not a system.",
    closing: '2 of 6 reps coached this week. The rest are still waiting.',
    icon: Users,
    visual: 'coaching',
    caption: '2 of 6 reps coached this week',
    color: 'purple',
    accent: PAIN_POINT_COLORS.purple.accent,
    accentSoft: PAIN_POINT_COLORS.purple.soft,
  },
  {
    id: 'revenue',
    title: 'Live revenue risk',
    description:
      "Discovery, objections and qualification get practiced in the one place you can't afford to: with the prospect.",
    closing: 'Hard objections get rehearsed before the live call, not during it.',
    icon: PhoneOff,
    visual: 'revenue',
    caption: 'Practice happening on a real deal',
    color: 'red',
    accent: PAIN_POINT_COLORS.red.accent,
    accentSoft: PAIN_POINT_COLORS.red.soft,
  },
]

export const PAIN_AUTO_ADVANCE_MS = 6000
