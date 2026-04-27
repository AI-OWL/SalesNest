export function isThisWeek(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  const start = new Date(now)
  const day = start.getDay()
  const diff = start.getDate() - day + (day === 0 ? -6 : 1)
  start.setDate(diff)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return d >= start && d < end
}

export function formatSessionWhen(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dayDiff = Math.round((startThat.getTime() - startToday.getTime()) / (24 * 60 * 60 * 1000))
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (dayDiff === 0) return `Today, ${time}`
  if (dayDiff === -1) return `Yesterday, ${time}`
  if (dayDiff === 1) return `Tomorrow, ${time}`
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}
