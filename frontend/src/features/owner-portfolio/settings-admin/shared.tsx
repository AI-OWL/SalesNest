'use client';

import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import type { ConnectionStatus, StoreStatus, UserRole, UserStatus } from './api';

export const ROLE_LABEL: Record<UserRole | string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  salesrep: 'Salesrep',
};

export const ROLE_INVITE_OPTIONS = [
  { value: 'admin', label: 'Manager', note: 'Normalizes to Admin' },
  { value: 'salesrep', label: 'Salesrep', note: null },
] as const;

export const STATUS_META: Record<
  UserStatus | string,
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
  },
  invited: {
    label: 'Invited',
    className: 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
  },
  suspended: {
    label: 'Suspended',
    className: 'border-[color:var(--r)]/30 bg-[color:var(--r)]/10 text-[color:var(--r)]',
  },
};

export const STORE_STATUS_META: Record<
  StoreStatus | string,
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
  },
  onboarding: {
    label: 'Onboarding',
    className: 'border-[color:var(--a)]/30 bg-[color:var(--a)]/10 text-[color:var(--a)]',
  },
  archived: {
    label: 'Archived',
    className: 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
  },
};

export const CONNECTION_META: Record<
  ConnectionStatus | string,
  { label: string; className: string }
> = {
  connected_healthy: {
    label: 'Connected & Healthy',
    className: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
  },
  connected_issues: {
    label: 'Connected with Issues',
    className: 'border-[color:var(--a)]/30 bg-[color:var(--a)]/10 text-[color:var(--a)]',
  },
  disconnected: {
    label: 'Disconnected',
    className: 'border-[color:var(--r)]/30 bg-[color:var(--r)]/10 text-[color:var(--r)]',
  },
};

export function StatusPill({
  label,
  className,
}: {
  label: string;
  className: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold',
        className,
      )}
    >
      {label}
    </span>
  );
}

export function formatRelativeLogin(iso?: string | null, now = new Date()): string {
  if (!iso) return 'Never';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMs = now.getTime() - ts;
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatExactDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function useSettingsToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null,
  );
  const show = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);
  return { toast, show };
}

export function SettingsToast({
  toast,
}: {
  toast: { message: string; type: 'success' | 'error' } | null;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={cn(
        'fixed bottom-6 right-6 z-[600] rounded-[6px] px-4 py-3 text-[13px] font-semibold text-white shadow-lg',
        toast.type === 'error' ? 'bg-[color:var(--r)]' : 'bg-[color:var(--g)]',
      )}
    >
      {toast.message}
    </div>
  );
}

export const FILTER_CHIP =
  'rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] data-[active=true]:border-[color:var(--blue)] data-[active=true]:bg-[color:var(--blue)]/10 data-[active=true]:text-[color:var(--blue)]';

export const TABLE_WRAP =
  'overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]';

export const TH =
  'h-12 cursor-pointer select-none whitespace-nowrap px-4 text-left text-[13px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t1)] hover:text-[color:var(--t1)]';

export const TD = 'px-4 py-3.5 text-[15px] text-[color:var(--t1)] align-middle tracking-[-0.01em]';

export const DANGER_ZONE =
  'mt-6 rounded-[6px] border border-[color:var(--r)]/35 bg-[color:var(--r)]/5 p-4';

export const PANEL =
  'rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4';
