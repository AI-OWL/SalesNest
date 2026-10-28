'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export type OrbitRing = 'outer' | 'inner';
export type OrbitTone = 'blue' | 'teal' | 'violet' | 'amber' | 'rose' | 'sky' | 'emerald';

interface OrbitBase {
  ring: OrbitRing;
  angle: number;
}

export interface OrbitAvatarItem extends OrbitBase {
  kind: 'avatar';
  src: string;
  alt?: string;
  color: string;
  size?: number;
}

export interface OrbitPillItem extends OrbitBase {
  kind: 'pill';
  icon: ReactNode;
  label: string;
  tone?: OrbitTone;
}

export interface OrbitCardItem extends OrbitBase {
  kind: 'card';
  /** Lucide icon or emoji node. */
  icon: ReactNode;
  badge?: string | number;
  tone?: OrbitTone;
}

export interface OrbitStatusItem extends OrbitBase {
  kind: 'status';
  label: string;
  tone?: OrbitTone;
}

export interface OrbitCheckItem extends OrbitBase {
  kind: 'check';
  tone?: OrbitTone;
}

export type OrbitItem =
  | OrbitAvatarItem
  | OrbitPillItem
  | OrbitCardItem
  | OrbitStatusItem
  | OrbitCheckItem;

export interface OrbitStat {
  value: string;
  label: string;
  tone?: OrbitTone;
}

export interface OrbitTag {
  icon: ReactNode;
  label: string;
  href?: string;
  onClick?: () => void;
  tone?: OrbitTone;
}

export interface CommunityOrbitProps {
  items: OrbitItem[];
  stats: OrbitStat[];
  headline: ReactNode;
  tags?: OrbitTag[];
  minScale?: number;
  className?: string;
}

const STAGE_W = 1200;
const STAGE_H = 490;
const CENTER = { x: 600, y: 620 };
const RADIUS: Record<OrbitRing, number> = { outer: 492, inner: 404 };

const TONE = {
  blue: {
    text: 'text-[#2563eb]',
    soft: 'bg-[#eff6ff] text-[#2563eb] border-[#bfdbfe]',
    solid: 'bg-[#2563eb] text-white',
    ring: 'ring-[#93c5fd]/50',
    iconShell: 'bg-[#eff6ff] text-[#2563eb] group-hover:bg-[#2563eb] group-hover:text-white',
  },
  teal: {
    text: 'text-[#0d9488]',
    soft: 'bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]',
    solid: 'bg-[#0d9488] text-white',
    ring: 'ring-[#5eead4]/45',
    iconShell: 'bg-[#f0fdfa] text-[#0d9488] group-hover:bg-[#0d9488] group-hover:text-white',
  },
  violet: {
    text: 'text-[#7c3aed]',
    soft: 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]',
    solid: 'bg-[#7c3aed] text-white',
    ring: 'ring-[#c4b5fd]/50',
    iconShell: 'bg-[#f5f3ff] text-[#7c3aed] group-hover:bg-[#7c3aed] group-hover:text-white',
  },
  amber: {
    text: 'text-[#d97706]',
    soft: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]',
    solid: 'bg-[#f59e0b] text-white',
    ring: 'ring-[#fcd34d]/55',
    iconShell: 'bg-[#fffbeb] text-[#d97706] group-hover:bg-[#d97706] group-hover:text-white',
  },
  rose: {
    text: 'text-[#e11d48]',
    soft: 'bg-[#fff1f2] text-[#be123c] border-[#fecdd3]',
    solid: 'bg-[#e11d48] text-white',
    ring: 'ring-[#fda4af]/50',
    iconShell: 'bg-[#fff1f2] text-[#e11d48] group-hover:bg-[#e11d48] group-hover:text-white',
  },
  sky: {
    text: 'text-[#0284c7]',
    soft: 'bg-[#f0f9ff] text-[#0369a1] border-[#bae6fd]',
    solid: 'bg-[#0ea5e9] text-white',
    ring: 'ring-[#7dd3fc]/50',
    iconShell: 'bg-[#f0f9ff] text-[#0284c7] group-hover:bg-[#0284c7] group-hover:text-white',
  },
  emerald: {
    text: 'text-[#059669]',
    soft: 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]',
    solid: 'bg-[#059669] text-white',
    ring: 'ring-[#6ee7b7]/50',
    iconShell: 'bg-[#ecfdf5] text-[#059669] group-hover:bg-[#059669] group-hover:text-white',
  },
} as const satisfies Record<
  OrbitTone,
  { text: string; soft: string; solid: string; ring: string; iconShell: string }
>;

function positionOnRing(ring: OrbitRing, angle: number): CSSProperties {
  const rad = (angle * Math.PI) / 180;
  const r = RADIUS[ring];
  return {
    left: CENTER.x + r * Math.cos(rad),
    top: CENTER.y - r * Math.sin(rad),
  };
}

function arcPath(r: number) {
  const dy = CENTER.y - STAGE_H;
  const dx = Math.sqrt(r * r - dy * dy);
  return `M ${CENTER.x - dx} ${STAGE_H} A ${r} ${r} 0 0 1 ${CENTER.x + dx} ${STAGE_H}`;
}

function OrbitAvatar({ src, alt, color, size = 72 }: OrbitAvatarItem) {
  return (
    <div
      className="rounded-full border border-white bg-white p-[3px] shadow-[0_4px_14px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/80"
      style={{ width: size, height: size }}
    >
      <div className="h-full w-full overflow-hidden rounded-full" style={{ backgroundColor: color }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote portrait assets */}
        <img
          src={src}
          alt={alt ?? ''}
          draggable={false}
          className="h-full w-full translate-y-[8%] scale-[1.08] select-none object-cover object-top"
        />
      </div>
    </div>
  );
}

function OrbitPill({ icon, label, tone = 'sky' }: OrbitPillItem) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        'flex min-h-[30px] items-center gap-2 whitespace-nowrap rounded-full border bg-white py-1 pl-1 pr-2.5 text-[12.5px] font-semibold text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.06)]',
        'dark:border-white/10 dark:bg-[#161616] dark:text-white/80',
      )}
    >
      <span
        className={cn(
          'flex size-[22px] shrink-0 items-center justify-center rounded-full text-[12px] leading-none [&>svg]:size-3',
          t.soft,
        )}
      >
        {icon}
      </span>
      <span className="leading-none tracking-[-0.01em]">{label}</span>
    </div>
  );
}

function OrbitCard({ icon, badge, tone = 'violet' }: OrbitCardItem) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        'relative flex h-[52px] w-[52px] items-center justify-center rounded-2xl border bg-white shadow-[0_4px_12px_rgba(15,23,42,0.07)]',
        'dark:border-white/10 dark:bg-[#1c1c1c]',
        t.soft,
      )}
    >
      <span className="flex items-center justify-center [&>svg]:size-5">{icon}</span>
      {badge !== undefined && (
        <span
          className={cn(
            'absolute -bottom-[5px] -right-2 flex h-[18px] items-center gap-0.5 rounded-md border bg-white px-1.5 text-[10px] font-semibold leading-none shadow-[0_1px_4px_rgba(15,23,42,0.1)]',
            t.text,
            t.soft.includes('border') ? '' : 'border-slate-200',
          )}
        >
          <ArrowUp size={9} strokeWidth={2.4} />
          {badge}
        </span>
      )}
    </div>
  );
}

function OrbitStatus({ label, tone = 'emerald' }: OrbitStatusItem) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        'flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[13px] font-semibold shadow-[0_2px_8px_rgba(15,23,42,0.06)]',
        t.soft,
      )}
    >
      <CircleCheck size={15} strokeWidth={2.4} className={cn('shrink-0', t.text)} />
      {label}
    </div>
  );
}

function OrbitCheck({ tone = 'teal' }: OrbitCheckItem) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        'flex h-[50px] w-[50px] items-center justify-center rounded-full border shadow-[0_4px_12px_rgba(15,23,42,0.08)]',
        t.soft,
      )}
    >
      <CircleCheck size={20} strokeWidth={2.4} className={t.text} />
    </div>
  );
}

function renderItem(item: OrbitItem) {
  switch (item.kind) {
    case 'avatar':
      return <OrbitAvatar {...item} />;
    case 'pill':
      return <OrbitPill {...item} />;
    case 'card':
      return <OrbitCard {...item} />;
    case 'status':
      return <OrbitStatus {...item} />;
    case 'check':
      return <OrbitCheck {...item} />;
  }
}

function splitValue(value: string) {
  const m = value.match(/^([^\d]*)([\d.,]+)(.*)$/);
  if (!m) return null;
  const raw = m[2].replace(/,/g, '');
  const decimals = (raw.split('.')[1] ?? '').length;
  return { prefix: m[1], target: parseFloat(raw), decimals, suffix: m[3] };
}

function CountUp({ value, delay }: { value: string; delay: number }) {
  const parts = splitValue(value);
  const [n, setN] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!parts) return;
    if (reduceMotion) {
      setN(parts.target);
      return;
    }
    const controls = animate(0, parts.target, {
      delay,
      duration: 1.55,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setN(v),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate once per value
  }, [value, delay, reduceMotion]);

  if (!parts) return <>{value}</>;
  return (
    <>
      {parts.prefix}
      {n.toFixed(parts.decimals)}
      {parts.suffix}
    </>
  );
}

const reveal = {
  hidden: { opacity: 0, y: 14, filter: 'blur(4px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

export default function CommunityOrbit({
  items,
  stats,
  headline,
  tags = [],
  minScale = 0.6,
  className,
}: CommunityOrbitProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () =>
      setScale(Math.min(1, Math.max(minScale, frame.clientWidth / STAGE_W)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [minScale]);

  return (
    <section className={cn('w-full bg-transparent px-4 pb-8 text-slate-900', className)}>
      <div
        ref={frameRef}
        className="relative mx-auto w-full max-w-[1200px] overflow-hidden"
        style={{ height: STAGE_H * scale }}
      >
        <div
          className="absolute left-1/2 top-0"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `translateX(-50%) scale(${scale})`,
            transformOrigin: 'top center',
          }}
        >
          <svg
            className="pointer-events-none absolute inset-0"
            width={STAGE_W}
            height={STAGE_H}
            viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
            fill="none"
            style={{
              maskImage: 'linear-gradient(to bottom, #000 58%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, #000 58%, transparent 100%)',
            }}
          >
            <motion.path
              d={arcPath(RADIUS.outer)}
              className="stroke-slate-300/80"
              strokeWidth={1.5}
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.35, ease: 'easeOut' }}
            />
            <motion.path
              d={arcPath(RADIUS.inner)}
              className="stroke-slate-300/95"
              strokeWidth={2.25}
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.35, ease: 'easeOut', delay: 0.08 }}
            />
          </svg>

          {items.map((item, i) => (
            <motion.div
              key={`${item.kind}-${item.ring}-${item.angle}-${i}`}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={positionOnRing(item.ring, item.angle)}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.48, delay: 0.45 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              <motion.div
                animate={reduceMotion ? undefined : { y: [0, -5, 0] }}
                transition={{
                  duration: 4.2 + (i % 4) * 0.55,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: (i * 0.35) % 2,
                }}
                whileHover={{ scale: 1.07 }}
              >
                {renderItem(item)}
              </motion.div>
            </motion.div>
          ))}

          <div className="absolute left-1/2 top-[388px] grid -translate-x-1/2 auto-cols-fr grid-flow-col gap-10 sm:gap-14">
            {stats.map((s, i) => {
              const tone = TONE[s.tone ?? (['blue', 'teal', 'violet'] as const)[i] ?? 'blue'];
              return (
                <motion.div
                  key={s.label}
                  className="flex min-w-[6.5rem] flex-col items-center"
                  variants={reveal}
                  initial={reduceMotion ? false : 'hidden'}
                  animate="show"
                  transition={{ duration: 0.55, delay: 0.85 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span
                    className={cn(
                      'text-[clamp(2.4rem,4.2vw,3.15rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums',
                      tone.text,
                    )}
                  >
                    <CountUp value={s.value} delay={0.85 + i * 0.1} />
                  </span>
                  <span className="mt-3 text-[13px] font-medium leading-none text-slate-500">
                    {s.label}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      <motion.h2
        className="mx-auto mt-1 max-w-[640px] text-center text-[clamp(1.55rem,3.2vw,2.15rem)] font-semibold leading-[1.15] tracking-[-0.03em] text-slate-900"
        variants={reveal}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
        transition={{ duration: 0.65, delay: 1.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {headline}
      </motion.h2>

      {tags.length > 0 && (
        <div className="mx-auto mt-7 flex max-w-[820px] flex-wrap justify-center gap-2.5">
          {tags.map((t, i) => {
            const Tag = (t.href ? motion.a : motion.button) as typeof motion.a;
            const tone = TONE[t.tone ?? (['blue', 'violet', 'sky', 'teal'] as const)[i] ?? 'blue'];
            return (
              <Tag
                key={t.label}
                {...(t.href ? { href: t.href } : { type: 'button' as const })}
                onClick={t.onClick}
                variants={reveal}
                initial={reduceMotion ? false : 'hidden'}
                animate="show"
                transition={{ duration: 0.45, delay: 1.45 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -2 }}
                whileTap={{ y: 0 }}
                className={cn(
                  'group flex h-10 items-center gap-2.5 rounded-full border border-slate-200/90 bg-white pl-1.5 pr-4 text-[13.5px] font-semibold text-slate-700',
                  'shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200',
                  'hover:border-slate-300 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.25)]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
                  tone.ring,
                )}
              >
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full transition-colors [&>svg]:size-[15px]',
                    tone.iconShell,
                  )}
                >
                  {t.icon}
                </span>
                {t.label}
              </Tag>
            );
          })}
        </div>
      )}
    </section>
  );
}

export { CommunityOrbit as Component };
