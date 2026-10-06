/**
 * Deal Feed view helpers. Copy lives in lib/wording/flock.
 * Run: npx tsx src/features/deal-feed/model.test.ts
 */

export type ReplyNode = {
  id: string;
  parent_comment_id: string | null;
};

export function groupReplies<T extends ReplyNode>(replies: T[]): {
  roots: T[];
  children: Map<string, T[]>;
} {
  const ids = new Set(replies.map((reply) => reply.id));
  const roots: T[] = [];
  const children = new Map<string, T[]>();
  for (const reply of replies) {
    const parent = reply.parent_comment_id;
    if (parent && ids.has(parent)) {
      const list = children.get(parent) ?? [];
      list.push(reply);
      children.set(parent, list);
    } else {
      roots.push(reply);
    }
  }
  return { roots, children };
}

export function floorName(full: string | null | undefined): string {
  const first = (full || '').trim().split(/\s+/)[0];
  return first || 'Teammate';
}

export function floorHandle(full: string | null | undefined): string {
  const handle = floorName(full).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `@${handle || 'floor'}`;
}

export function floorProfileLine(role: string | null | undefined, xp: number | null | undefined): string {
  const title = (role || '').trim() || 'Sales rep';
  const exp = typeof xp === 'number' && Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  return `${title} · ${exp.toLocaleString('en-US')} XP`;
}

export function floorInitials(full: string | null | undefined): string {
  const parts = (full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0]?.[0]?.toUpperCase() ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0]?.toUpperCase() ?? '' : '';
  return `${first}${last}`;
}

export function formatFloorTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function dropStatusLine(status: string, pending: string, rejected: string): string | null {
  if (status === 'pending' || status === 'flagged') return pending;
  if (status === 'rejected') return rejected;
  return null;
}
