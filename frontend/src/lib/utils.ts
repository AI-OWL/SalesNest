import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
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

/** Display copy without hyphens or dashes. Links, emails, dates and phone numbers stay intact. */
export function noHyphens(s?: string | null): string {
  return String(s ?? '')
    .replace(/(^|\n)\s*[-–—]+\s+/g, '$1')
    .replace(
      /(\S*(?::\/\/|www\.|@)\S*|\d+(?:-\d+){2,})|(\d%?)\s*[-–—]\s*(?=[$€£]?\d)/g,
      (m, keep, from) => keep ?? `${from} to `,
    )
    .replace(/\b([Ee])-mail/g, '$1mail')
    .replace(/\b([Ww])arm-up/g, '$1armup')
    .replace(/(\S*(?::\/\/|www\.|@)\S*|\d+(?:-\d+){2,})|(?<=[\w%])[-‐‑](?=\w)/g, (m, keep) => keep ?? ' ')
    .replace(/\s*(?:[–—]+|-{2,}|(?<=\s)-(?=\s))\s*/g, ', ')
    .replace(/,\s*([,.;:!?])/g, '$1')
    .replace(/^,\s*|,\s*$/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
}
