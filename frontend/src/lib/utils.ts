import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Remove hyphens and dashes (`-`, `–`, `—`) from user-visible text, collapsing
 * the surrounding whitespace. Standing rule for SalesNest copy/data — see
 * `.cursor/rules/70-copy-no-dashes.mdc`.
 *
 * Display text only: never pass URLs, hrefs, emails, UUIDs/IDs, code
 * identifiers, or negative numbers through this.
 */
export function stripHyphensAndDashes(text: string): string {
  return text.replace(/\s*[-–—]+\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()
}

export function formatDate(dateString: string | number | Date): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds || 0))
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const remainingMinutes = minutes % 60
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`
  }

  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`
}
