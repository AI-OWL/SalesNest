'use client';

/**
 * LoginSuccessAnimator
 *
 * Plays a 3-step animation sequence on every login session:
 *   STEP 1 (0 to 800ms)   , Welcome overlay (logo + "Welcome back")
 *   STEP 2 (900 to 2100ms) , XP earned card (top-right float-in, counter)
 *   STEP 3 (2200 to 3000ms) , Streak card (top-right, flame animation)
 *   DONE (3000ms+)      , Overlay dismissed, dashboard fully interactive
 *
 * Uses sessionStorage so animations never replay on page refresh within
 * the same browser tab session. A new login always resets the flag.
 */

import { useEffect, useRef, useState } from 'react';
import { Flame, Zap, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';

type Phase = 'welcome' | 'xp' | 'streak' | 'done';

interface LoginAnimationData {
  xpEarned: number;
  totalXp: number;
  streak: number;
  streakMaintained: boolean;
  firstName: string;
  isFirstLogin: boolean;
}

// Simple delay helper
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Animated counter hook
function useCounter(target: number, duration: number, active: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) return;
    let start = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [active, target, duration]);
  return value;
}

// ── Welcome overlay ───────────────────────────────────────────────────────────

function WelcomeOverlay({ firstName, visible }: { firstName: string; visible: boolean }) {
  return (
    <div
      className={cn(
        'fixed inset-0 z-[9999] flex flex-col items-center justify-center',
        'bg-background/95 backdrop-blur-sm',
        'transition-all duration-300',
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      )}
    >
      <div
        className={cn(
          'flex flex-col items-center gap-6 transition-all duration-500',
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-4'
        )}
      >
        {/* Logo mark */}
        <div className="w-24 h-24 rounded-2xl bg-primary/10 flex items-center justify-center shadow-[0_0_32px_rgba(220,38,38,0.35)] p-4">
          <SalesNestLogo variant="mark" className="h-full w-full" priority />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-3xl font-black text-foreground">
            Welcome back, <span className="text-primary">{firstName}</span>!
          </h1>
          <p className="text-muted-foreground text-sm">Loading your dashboard…</p>
        </div>
      </div>
    </div>
  );
}

// ── XP card ───────────────────────────────────────────────────────────────────

function XPCard({ data, visible }: { data: LoginAnimationData; visible: boolean }) {
  const counterValue = useCounter(data.xpEarned, 800, visible);

  return (
    <div
      className={cn(
        'fixed top-6 right-6 z-[9998]',
        'flex items-center gap-3 px-5 py-4 rounded-2xl',
        'bg-card border border-[#F59E0B]/30 shadow-[0_0_24px_rgba(245,158,11,0.18)]',
        'transition-all duration-300 ease-out',
        visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-full'
      )}
    >
      <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 flex items-center justify-center">
        <Star className="w-5 h-5 text-[#F59E0B] fill-[#F59E0B]" />
      </div>
      <div>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-black text-foreground tabular-nums">{counterValue}</span>
          <span className="text-sm font-bold text-[#F59E0B]">XP</span>
        </div>
        <p className="text-xs text-muted-foreground">+{data.xpEarned} login bonus</p>
      </div>
    </div>
  );
}

// ── Streak card ───────────────────────────────────────────────────────────────

function StreakCard({ data, visible }: { data: LoginAnimationData; visible: boolean }) {
  const maintained = data.streakMaintained;

  return (
    <div
      className={cn(
        'fixed top-6 right-6 z-[9998]',
        'flex items-center gap-3 px-5 py-4 rounded-2xl',
        maintained
          ? 'bg-card border border-primary/30 shadow-[0_0_20px_rgba(220,38,38,0.18)]'
          : 'bg-card border border-muted shadow-sm',
        'transition-all duration-300 ease-out',
        visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-full'
      )}
    >
      <div
        className={cn(
          'w-10 h-10 rounded-xl flex items-center justify-center transition-transform',
          maintained ? 'bg-primary/15 scale-110' : 'bg-muted/60',
          visible && maintained ? 'animate-bounce' : ''
        )}
        style={{ animationDuration: '0.4s', animationIterationCount: 2 }}
      >
        <Flame
          className={cn('w-6 h-6', maintained ? 'text-primary fill-primary' : 'text-muted-foreground')}
        />
      </div>
      <div>
        <div className="flex items-baseline gap-1">
          <span className={cn('text-2xl font-black tabular-nums', maintained ? 'text-foreground' : 'text-muted-foreground')}>
            {data.streak}
          </span>
          <span className={cn('text-sm font-bold', maintained ? 'text-primary' : 'text-muted-foreground')}>
            {data.streak === 1 ? 'day' : 'days'}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {maintained ? '🔥 Streak maintained!' : 'Start your streak today'}
        </p>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  data: LoginAnimationData;
  /** Called when the full sequence is done , parent can unmount this */
  onDone: () => void;
}

export function LoginSuccessAnimator({ data, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>('welcome');
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    // Check if already played this session
    try {
      if (sessionStorage.getItem('sn-login-anim-played') === 'true') {
        onDone();
        return;
      }
    } catch {/* ignore */}

    const run = async () => {
      setPhase('welcome');
      await delay(900);

      setPhase('xp');
      await delay(1200);

      setPhase('streak');
      await delay(1000);

      setPhase('done');
      try {
        sessionStorage.setItem('sn-login-anim-played', 'true');
      } catch {/* ignore */}
      onDone();
    };

    run();
  }, [onDone]);

  if (phase === 'done') return null;

  return (
    <>
      <WelcomeOverlay firstName={data.firstName} visible={phase === 'welcome'} />
      <XPCard data={data} visible={phase === 'xp'} />
      <StreakCard data={data} visible={phase === 'streak'} />
    </>
  );
}

// ── Hook (to be used on the home/dashboard page) ──────────────────────────────

/** Persistent, per-user flag so the welcome only plays on the FIRST login, never again. */
const welcomeSeenKey = (userId: string) => `sn-login-welcome-seen:v1:${userId}`;

export function useLoginAnimation(user: any, summary: any) {
  const [animData, setAnimData] = useState<LoginAnimationData | null>(null);
  const [animDone, setAnimDone] = useState(false);

  useEffect(() => {
    if (!user) return;

    // First login only: if this user has already seen the welcome, never replay it.
    try {
      if (user.id && localStorage.getItem(welcomeSeenKey(user.id))) {
        setAnimDone(true);
        return;
      }
    } catch {/* ignore */}

    // Also guard against replay on refresh within the same session.
    try {
      if (sessionStorage.getItem('sn-login-anim-played') === 'true') {
        setAnimDone(true);
        return;
      }
    } catch {/* ignore */}

    const firstName =
      user.user_metadata?.full_name?.split(' ')[0] ||
      user.user_metadata?.name?.split(' ')[0] ||
      user.email?.split('@')[0] ||
      'there';

    const streak = summary?.streak_current ?? 0;
    setAnimData({
      xpEarned: 10,
      totalXp: summary?.xp_total ?? 0,
      streak,
      streakMaintained: streak > 0,
      firstName,
      isFirstLogin: false,
    });
  }, [user, summary]);

  return {
    animData,
    animDone,
    onDone: () => {
      try {
        if (user?.id) localStorage.setItem(welcomeSeenKey(user.id), '1');
      } catch {/* ignore */}
      setAnimDone(true);
    },
  };
}
