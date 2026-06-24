'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import {
  NOTIFICATION_POLL_EVENT,
  NOTIFICATION_PREFS_UPDATED_EVENT,
  NOTIFICATION_TOAST_EVENT,
  type NotificationToastEventDetail,
} from '@/lib/notifications/inboxEvents';
import { shouldShowClientPushToast, shouldShowFeedPushToast } from '@/lib/notifications/pushToastPolicy';
import { filterNotificationsForRole } from '@/lib/notifications/roleFilter';

/**
 * Inbox toast popups are opt-in so the app stays distraction-free during calls / demos.
 * Set NEXT_PUBLIC_NOTIFICATION_POPUPS=true in .env.local to re-enable.
 */
const NOTIFICATION_POPUPS_ENABLED =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_NOTIFICATION_POPUPS === 'true';

const POLL_MS = 30_000;
const TOAST_TTL_MS = 9_000;
const BOOTSTRAP_RECENT_MS = 120_000;
const MAX_STACK = 4;
const STORAGE_KEY_PREFIX = 'sn_notif_popup_seen:';

type FeedRow = {
  id: string;
  type?: string;
  title: string;
  body?: string;
  action_url?: string;
  action_label?: string;
  created_at: string;
};

type VisibleToast = FeedRow & { key: string };

function loadSeen(userId: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

function saveSeen(userId: string, set: Set<string>) {
  try {
    const arr = [...set].slice(-400);
    sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(arr));
  } catch {
    /* quota / private mode */
  }
}

export function NotificationPopupHost() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const userId = user?.id ?? null;
  const authReady = useAuthReadyForApi();
  const popupsEnabled = NOTIFICATION_POPUPS_ENABLED;

  const seenRef = useRef<Set<string>>(new Set());
  const bootstrappedRef = useRef(false);
  const userRef = useRef<string | null>(null);
  const prefsRef = useRef<Record<string, unknown>>({});
  const [toasts, setToasts] = useState<VisibleToast[]>([]);

  const removeToast = useCallback((key: string) => {
    setToasts((prev) => prev.filter((t) => t.key !== key));
  }, []);

  const pushToast = useCallback(
    (row: FeedRow) => {
      const key = `${row.id}__${Date.now()}__${Math.random().toString(36).slice(2, 8)}`;
      const item: VisibleToast = { ...row, key };
      setToasts((prev) => [...prev, item].slice(-MAX_STACK));
      window.setTimeout(() => removeToast(key), TOAST_TTL_MS);
    },
    [removeToast],
  );

  const processFeed = useCallback(
    (rows: FeedRow[]) => {
      if (!userId) return;
      const visible = filterNotificationsForRole(rows, role);
      if (!visible.length) {
        bootstrappedRef.current = true;
        return;
      }

      if (!bootstrappedRef.current) {
        const now = Date.now();
        for (const n of visible) {
          const t = new Date(n.created_at).getTime();
          if (Number.isNaN(t) || now - t > BOOTSTRAP_RECENT_MS) {
            seenRef.current.add(n.id);
          }
        }
        bootstrappedRef.current = true;
        const toShow = visible.filter((n) => !seenRef.current.has(n.id));
        toShow.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        for (const n of toShow) {
          seenRef.current.add(n.id);
          if (shouldShowFeedPushToast(prefsRef.current, n.type)) {
            pushToast(n);
          }
        }
        saveSeen(userId, seenRef.current);
        return;
      }

      const fresh = visible.filter((n) => !seenRef.current.has(n.id));
      fresh.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      for (const n of fresh) {
        seenRef.current.add(n.id);
        if (shouldShowFeedPushToast(prefsRef.current, n.type)) {
          pushToast(n);
        }
      }
      if (fresh.length) saveSeen(userId, seenRef.current);
    },
    [userId, role, pushToast],
  );

  const poll = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await api.get<{ notifications?: FeedRow[] }>(
      '/api/notifications?page=1&limit=25&filter=all',
    );
    if (error || !data?.notifications) return;
    processFeed(data.notifications);
  }, [userId, processFeed]);

  // Reset when user changes
  useEffect(() => {
    if (userId === userRef.current) return;
    userRef.current = userId;
    bootstrappedRef.current = false;
    prefsRef.current = {};
    if (userId) {
      seenRef.current = loadSeen(userId);
    } else {
      seenRef.current = new Set();
    }
  }, [userId]);

  // Load prefs, then poll; keep prefs in sync with the settings screen
  useEffect(() => {
    if (!popupsEnabled || !userId || !authReady) return;

    let intervalId: number | undefined;

    const boot = async () => {
      const { data } = await api.get<{ preferences?: Record<string, unknown> }>(
        '/api/notifications/preferences',
      );
      if (data?.preferences && typeof data.preferences === 'object') {
        prefsRef.current = data.preferences;
      }
      void poll();
      intervalId = window.setInterval(() => void poll(), POLL_MS);
    };

    void boot();

    const onPrefs = (e: Event) => {
      const d = (e as CustomEvent<{ preferences?: Record<string, unknown> }>).detail;
      if (d?.preferences && typeof d.preferences === 'object') {
        prefsRef.current = d.preferences;
      }
    };
    window.addEventListener(NOTIFICATION_PREFS_UPDATED_EVENT, onPrefs);

    const onVis = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVis);

    const onPollEvent = () => void poll();
    window.addEventListener(NOTIFICATION_POLL_EVENT, onPollEvent);

    return () => {
      if (intervalId !== undefined) window.clearInterval(intervalId);
      window.removeEventListener(NOTIFICATION_PREFS_UPDATED_EVENT, onPrefs);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener(NOTIFICATION_POLL_EVENT, onPollEvent);
    };
  }, [popupsEnabled, userId, authReady, poll]);

  // Client-triggered toasts (e.g. call completed before feed catches up)
  useEffect(() => {
    if (!popupsEnabled || !userId) return;

    const onToast = (e: Event) => {
      const ce = e as CustomEvent<NotificationToastEventDetail>;
      const d = ce.detail;
      if (!d?.id || !d.title) return;
      if (seenRef.current.has(d.id)) return;
      if (!shouldShowClientPushToast(prefsRef.current, d.preference_key, d.id)) return;
      seenRef.current.add(d.id);
      saveSeen(userId, seenRef.current);
      pushToast({
        id: d.id,
        title: d.title,
        body: d.body,
        action_url: d.action_url,
        action_label: d.action_label,
        created_at: new Date().toISOString(),
      });
    };

    window.addEventListener(NOTIFICATION_TOAST_EVENT, onToast as EventListener);
    return () => window.removeEventListener(NOTIFICATION_TOAST_EVENT, onToast as EventListener);
  }, [popupsEnabled, userId, pushToast]);

  if (!popupsEnabled || !userId) return null;

  return (
    <div
      className={cn(
        'pointer-events-none fixed z-[200] flex flex-col gap-2 items-end max-w-[min(100vw-2rem,22rem)]',
        'top-4 right-4',
      )}
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.key}
          className={cn(
            'pointer-events-auto w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg',
            'animate-in fade-in slide-in-from-right-2 duration-300',
          )}
        >
          <div className="flex gap-3 p-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              style={{ background: 'rgba(45,212,191,0.12)' }}
            >
              <Bell className="h-5 w-5 text-primary" aria-hidden />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-semibold text-foreground leading-snug">{t.title}</p>
              {t.body ? (
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed line-clamp-3">{t.body}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {t.action_url ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    onClick={() => {
                      removeToast(t.key);
                      if (t.action_url!.startsWith('http')) {
                        window.open(t.action_url, '_blank', 'noopener,noreferrer');
                      } else {
                        router.push(t.action_url!);
                      }
                    }}
                  >
                    {t.action_label || 'Open'}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  onClick={() => removeToast(t.key)}
                >
                  Dismiss
                </button>
              </div>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close notification"
              onClick={() => removeToast(t.key)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
