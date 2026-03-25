'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  User, Bell, Settings, LogOut, Palette, Zap, Flame, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { api } from '@/lib/api/authFetch';

type UserMenuPopoverProps = {
  isExpanded: boolean;
  displayName: string;
  email: string;
  roleLabel: string;
  avatarUrl: string | undefined;
  showAvatar: boolean;
  onAvatarError: () => void;
};

export function UserMenuPopover({
  isExpanded,
  displayName,
  email,
  roleLabel,
  avatarUrl,
  showAvatar,
  onAvatarError,
}: UserMenuPopoverProps) {
  const { signOut } = useAuthStore();
  const summary = useGamificationStore((s) => s.summary);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await api.get<{ count: number }>('/api/notifications/unread-count');
      if (data && typeof data.count === 'number') setUnreadCount(data.count);
    };
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  const xp = summary?.xp_total ?? 0;
  const streak = summary?.streak_current ?? 0;

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onPointer = (e: MouseEvent | PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open, close]);

  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const rowClass =
    'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-[#232640] transition-colors text-left';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          'w-full flex items-center rounded-xl transition-colors hover:bg-muted text-left',
          isExpanded ? 'px-2 py-2 gap-2.5' : 'flex-col items-center py-1 gap-1 justify-center',
        )}
      >
        {showAvatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            width={32}
            height={32}
            className="rounded-full border border-border w-8 h-8 object-cover shrink-0"
            onError={onAvatarError}
          />
        ) : (
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center border border-border text-white font-bold text-xs shrink-0"
            style={{ background: 'var(--sn-red)' }}
          >
            {initials}
          </div>
        )}
        {isExpanded && (
          <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
            <p className="text-xs font-semibold text-foreground truncate leading-tight">{displayName}</p>
            <p className="text-[10px] capitalize leading-tight mt-0.5" style={{ color: 'var(--sn-text-3)' }}>
              {roleLabel}
            </p>
          </div>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Account menu"
          className={cn(
            'absolute z-[300] w-[240px] rounded-[14px] border shadow-2xl animate-in fade-in zoom-in-95 duration-200',
            'origin-bottom-left',
            isExpanded ? 'bottom-full left-0 mb-2' : 'bottom-full left-1/2 -translate-x-1/2 mb-2',
          )}
          style={{
            background: '#1C1F33',
            borderColor: 'rgba(255,255,255,0.12)',
            boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
          }}
        >
          <div className="p-3 border-b border-white/[0.07] flex gap-3">
            {showAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt=""
                width={48}
                height={48}
                className="rounded-full border border-border w-12 h-12 object-cover shrink-0"
                onError={onAvatarError}
              />
            ) : (
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center border border-border text-white font-bold text-lg shrink-0"
                style={{ background: 'var(--sn-red)' }}
              >
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground leading-tight truncate">{displayName}</p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{email}</p>
              <p className="text-[11px] text-muted-foreground mt-1 capitalize">{roleLabel}</p>
            </div>
          </div>

          <div className="px-3 py-2 flex items-center gap-2 text-xs border-b border-white/[0.07]">
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--sn-gold)' }}>
              <Zap className="w-3.5 h-3.5" />
              {xp.toLocaleString()} XP
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-destructive">
              <Flame className="w-3.5 h-3.5" />
              {streak} day streak
            </span>
          </div>

          <nav className="p-1.5 flex flex-col gap-0.5" aria-label="Account links">
            <Link href="/settings?tab=profile" className={rowClass} onClick={close}>
              <User className="w-4 h-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">My Profile</span>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </Link>
            <Link href="/notifications" className={rowClass} onClick={close}>
              <Bell className="w-4 h-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-destructive text-destructive-foreground min-w-[20px] text-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </Link>
            <Link href="/settings" className={rowClass} onClick={close}>
              <Settings className="w-4 h-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Settings</span>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </Link>
          </nav>

          <div className="h-px bg-white/[0.07] mx-2" />

          <div className="p-1.5">
            <Link href="/settings?tab=appearance" className={rowClass} onClick={close}>
              <Palette className="w-4 h-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Appearance</span>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </Link>
            <button
              type="button"
              className={cn(rowClass, 'text-destructive hover:bg-destructive/10')}
              onClick={() => {
                close();
                signOut('/auth/login');
              }}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left font-semibold">Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
