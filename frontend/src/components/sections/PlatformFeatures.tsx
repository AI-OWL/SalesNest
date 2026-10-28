'use client';

import {
  BarChart3,
  BookOpen,
  Cable,
  Flame,
  Library,
  MessageSquareText,
  Star,
  Target,
  TrendingUp,
} from 'lucide-react';
import CommunityOrbit, {
  type OrbitItem,
  type OrbitStat,
  type OrbitTag,
} from '@/components/ui/builders-community-hero';

/** Unsplash portraits — stable crop URLs for orbit avatars. */
const portrait = (id: string, sig: number) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=160&h=160&q=80&sig=${sig}`;

function ThreadAvatar() {
  return (
    <span className="flex size-full items-center justify-center overflow-hidden rounded-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={portrait('photo-1573496359142-b8d87734a5a2', 1)}
        alt=""
        draggable={false}
        className="h-full w-full object-cover object-top"
      />
    </span>
  );
}

/** Orbit chips — SalesNest story with distinct tones (scanable in one glance). */
const items: OrbitItem[] = [
  { kind: 'status', ring: 'outer', angle: 132, label: 'Practice ready', tone: 'emerald' },
  {
    kind: 'card',
    ring: 'outer',
    angle: 112.6,
    icon: <Target strokeWidth={2.2} />,
    badge: 12,
    tone: 'rose',
  },
  {
    kind: 'pill',
    ring: 'outer',
    angle: 90,
    icon: <ThreadAvatar />,
    label: '8 live drills',
    tone: 'sky',
  },
  {
    kind: 'pill',
    ring: 'outer',
    angle: 67.6,
    icon: <Star strokeWidth={2.2} className="fill-current" />,
    label: '94',
    tone: 'amber',
  },
  {
    kind: 'avatar',
    ring: 'outer',
    angle: 50.9,
    src: portrait('photo-1507003211169-0a1dd7228f2d', 2),
    alt: 'Sales rep',
    color: '#c7d2fe',
  },
  {
    kind: 'pill',
    ring: 'outer',
    angle: 35.2,
    icon: <MessageSquareText strokeWidth={2.2} />,
    label: '36',
    tone: 'violet',
  },
  {
    kind: 'avatar',
    ring: 'inner',
    angle: 137.2,
    src: portrait('photo-1494790108377-be9c29b29330', 3),
    alt: 'Sales manager',
    color: '#fed7aa',
  },
  {
    kind: 'pill',
    ring: 'inner',
    angle: 116.6,
    icon: <Flame strokeWidth={2.2} className="fill-current" />,
    label: '18',
    tone: 'rose',
  },
  {
    kind: 'avatar',
    ring: 'inner',
    angle: 90,
    src: portrait('photo-1472099645785-5658abf4ff4e', 4),
    alt: 'Team lead',
    color: '#bae6fd',
    size: 48,
  },
  {
    kind: 'card',
    ring: 'inner',
    angle: 63.3,
    icon: <Library strokeWidth={2.2} />,
    tone: 'blue',
  },
  { kind: 'check', ring: 'inner', angle: 41.8, tone: 'teal' },
];

const stats: OrbitStat[] = [
  { value: '58%', label: 'Faster ramp', tone: 'blue' },
  { value: '98%', label: 'Drills before live', tone: 'teal' },
  { value: '1', label: 'Shared playbook', tone: 'violet' },
];

const tags: OrbitTag[] = [
  { icon: <BookOpen strokeWidth={2} />, label: 'Shared process', href: '#platform', tone: 'blue' },
  { icon: <BarChart3 strokeWidth={2} />, label: 'Readiness reports', href: '#impact', tone: 'violet' },
  { icon: <Cable strokeWidth={2} />, label: 'Your tools, connected', href: '#connect', tone: 'sky' },
  { icon: <TrendingUp strokeWidth={2} />, label: 'Readiness trend', href: '#platform-impact', tone: 'teal' },
];

/**
 * Platform snap screen — playbook → every rep (community orbit).
 */
export function PlatformFeatures() {
  return (
    <section
      id="platform"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-[#f4f7fc]"
      aria-label="SalesNest platform"
    >
      <div className="w-full pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))] pb-[clamp(0.5rem,2vh,1.25rem)]">
        <p className="mb-0.5 text-center text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#2563eb]">
          Platform
        </p>
        <CommunityOrbit
          items={items}
          stats={stats}
          headline={
            <>
              From playbook
              <br className="hidden sm:block" /> to every rep
            </>
          }
          tags={tags}
        />
      </div>
    </section>
  );
}
