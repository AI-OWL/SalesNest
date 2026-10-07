const STORAGE_KEY = 'sn-ops-notification-dismissed';

export function readDismissedOpsNotifications(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

export function dismissOpsNotification(id: string) {
  const next = readDismissedOpsNotifications();
  next.add(id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
}
