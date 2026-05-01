const LS_KEY = 'sn-notification-starred-ids';

function parseIds(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return new Set();
    return new Set(v.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function loadStarredNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    return parseIds(localStorage.getItem(LS_KEY));
  } catch {
    return new Set();
  }
}

export function saveStarredNotificationIds(ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export function toggleStarredNotificationId(id: string): Set<string> {
  const next = loadStarredNotificationIds();
  if (next.has(id)) next.delete(id);
  else next.add(id);
  saveStarredNotificationIds(next);
  return next;
}
