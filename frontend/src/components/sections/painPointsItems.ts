import type { LucideIcon } from 'lucide-react'
import {
  EyeOff,
  GraduationCap,
  PhoneOff,
  Users,
} from 'lucide-react'

export type PainPointVisualId = 'training' | 'visibility' | 'coaching' | 'revenue'

export type PainPointItem = {
  id: string
  title: string
  description: string
  icon: LucideIcon
  visual: PainPointVisualId
  caption: string
  /** Brand accent for tab icon + panel chrome */
  accent: string
}

export const PAIN_POINT_ITEMS: PainPointItem[] = [
  {
    id: 'training',
    title: 'Inconsistent Training',
    description:
      "Every rep learns a different version of great. Same company, four 'right' ways to sell.",
    icon: GraduationCap,
    visual: 'training',
    caption: '4 reps, 4 different pitches',
    accent: '#4f8ef7',
  },
  {
    id: 'visibility',
    title: 'Limited Visibility',
    description:
      'Skill gaps stay hidden until the forecast slips, after the call that would have told you is already gone.',
    icon: EyeOff,
    visual: 'visibility',
    caption: 'You find out after the quarter closes',
    accent: '#d97706',
  },
  {
    id: 'coaching',
    title: 'Limited Coaching Capacity',
    description:
      "You can't sit on every call. Calendars fill. Coaching becomes a privilege, not a system.",
    icon: Users,
    visual: 'coaching',
    caption: '2 of 6 reps coached this week',
    accent: '#6366f1',
  },
  {
    id: 'revenue',
    title: 'Live Revenue Risk',
    description:
      "Discovery, objections and qualification get practiced in the one place you can't afford to: with the prospect.",
    icon: PhoneOff,
    visual: 'revenue',
    caption: 'Practice happening on a real deal',
    accent: '#dc2626',
  },
]

export const PAIN_AUTO_ADVANCE_MS = 6000
