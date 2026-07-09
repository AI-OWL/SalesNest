export function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function inviteStatusClass(status: string): string {
  if (status === 'accepted') {
    return 'border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]';
  }
  if (status === 'pending') {
    return 'border-[color:color-mix(in_oklab,var(--a)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--a)_10%,transparent)] text-[color:var(--a)]';
  }
  return 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]';
}

export function formatTeamInviteSummary(counts: {
  rosterCount: number;
  pendingCount: number;
  repCount: number;
}): string[] {
  const parts: string[] = [`${counts.rosterCount} on roster`];
  if (counts.pendingCount > 0) parts.push(`${counts.pendingCount} pending`);
  if (counts.repCount > 0) {
    parts.push(`${counts.repCount} rep${counts.repCount !== 1 ? 's' : ''}`);
  }
  return parts;
}
