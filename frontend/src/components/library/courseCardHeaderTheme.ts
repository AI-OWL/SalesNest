import type { LucideIcon } from 'lucide-react'
import { BookOpen, GraduationCap, Layers, Sparkles, Users } from 'lucide-react'

const AUDIENCE_ICON: Record<string, LucideIcon> = {
  new_hire: GraduationCap,
  experienced: Layers,
  existing: BookOpen,
  manager: Users,
  all_reps: Layers,
  mixed: BookOpen,
  custom: Sparkles,
}

const DEFAULT_ICON = BookOpen

export function getCourseHeaderIcon(audienceTag: string | null | undefined): LucideIcon {
  const tag = (audienceTag || '').trim()
  return AUDIENCE_ICON[tag] ?? DEFAULT_ICON
}
