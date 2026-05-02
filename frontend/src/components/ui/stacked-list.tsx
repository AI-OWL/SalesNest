'use client';

import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Briefcase,
  Database,
  Palette,
  PenLine,
  Plus,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { RepDetail } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

export type TeammateRoleType = 'pm' | 'designer' | 'data' | 'creator';

export interface WorkspaceTeammate {
  id: string;
  name: string;
  status: string;
  online: boolean;
  role: string;
  roleType: TeammateRoleType;
  avatar: string;
}

const UNSPLASH_AVATARS = [
  'https://images.unsplash.com/photo-1560250097-9b935922a9d0?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=128&h=128&fit=crop&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=128&h=128&fit=crop&q=80',
] as const;

export const DEMO_TEAMMATES: WorkspaceTeammate[] = [
  {
    id: '01',
    name: 'Oliver Smith',
    status: 'Active',
    online: true,
    role: 'Program lead',
    roleType: 'pm',
    avatar: UNSPLASH_AVATARS[0]!,
  },
  {
    id: '02',
    name: 'Sophie Chen',
    status: '17m ago',
    online: false,
    role: 'Enablement',
    roleType: 'designer',
    avatar: UNSPLASH_AVATARS[1]!,
  },
  {
    id: '03',
    name: 'Noah Wilson',
    status: '29m ago',
    online: false,
    role: 'RevOps',
    roleType: 'data',
    avatar: UNSPLASH_AVATARS[2]!,
  },
  {
    id: '04',
    name: 'Emma Davis',
    status: '48m ago',
    online: false,
    role: 'Content',
    roleType: 'creator',
    avatar: UNSPLASH_AVATARS[3]!,
  },
  {
    id: '05',
    name: 'Leo Garcia',
    status: 'Active',
    online: true,
    role: 'Enablement',
    roleType: 'designer',
    avatar: UNSPLASH_AVATARS[4]!,
  },
  {
    id: '06',
    name: 'Mia Thompson',
    status: 'Active',
    online: true,
    role: 'Program lead',
    roleType: 'pm',
    avatar: UNSPLASH_AVATARS[5]!,
  },
  {
    id: '07',
    name: 'Ethan Wright',
    status: '5h ago',
    online: false,
    role: 'RevOps',
    roleType: 'data',
    avatar: UNSPLASH_AVATARS[6]!,
  },
];

const sweepSpring = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 35,
  mass: 0.5,
};

function RoleBadge({ type, label, embedded }: { type: TeammateRoleType; label: string; embedded: boolean }) {
  const styles: Record<
    TeammateRoleType,
    { wrap: string; icon: LucideIcon }
  > = embedded
    ? {
        pm: {
          wrap: 'border-amber-500/35 bg-amber-500/12 text-amber-100',
          icon: Briefcase,
        },
        designer: {
          wrap: 'border-sky-500/35 bg-sky-500/12 text-sky-100',
          icon: Palette,
        },
        data: {
          wrap: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-100',
          icon: Database,
        },
        creator: {
          wrap: 'border-violet-500/35 bg-violet-500/12 text-violet-100',
          icon: PenLine,
        },
      }
    : {
        pm: {
          wrap: 'border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100',
          icon: Briefcase,
        },
        designer: {
          wrap: 'border-sky-200/80 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-100',
          icon: Palette,
        },
        data: {
          wrap: 'border-emerald-200/80 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-100',
          icon: Database,
        },
        creator: {
          wrap: 'border-violet-200/80 bg-violet-50 text-violet-900 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-100',
          icon: PenLine,
        },
      };

  const style = styles[type];
  const C = style.icon;

  return (
    <div className={cn('flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1', style.wrap)}>
      <C className="size-3 shrink-0 opacity-90" strokeWidth={2} aria-hidden />
      <span className="max-w-[72px] truncate text-[10px] font-medium uppercase tracking-tight sm:max-w-[100px]">
        {label}
      </span>
    </div>
  );
}

function MemberRow({
  member,
  embedded,
}: {
  member: WorkspaceTeammate;
  embedded: boolean;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, x: 10, y: 12, rotate: 0.5 },
        visible: { opacity: 1, x: 0, y: 0, rotate: 0 },
      }}
      transition={sweepSpring}
      style={{ originX: 1, originY: 1 }}
      className={cn(
        'group flex items-center border-b py-3.5 first:pt-0 last:border-b-0 sm:py-4',
        embedded ? 'border-[color:var(--line)]' : 'border-border/40',
        embedded &&
          '-mx-1 rounded-[10px] px-1 transition-[background-color] duration-[120ms] ease-out hover:bg-[color:var(--s3)] focus-within:bg-[color:var(--s3)]',
      )}
    >
      <div className="relative mr-3 shrink-0 sm:mr-4">
        <Image
          src={member.avatar}
          alt=""
          width={48}
          height={48}
          className={cn(
            'rounded-full object-cover transition-all duration-300',
            embedded ? 'ring-0' : 'ring-2 ring-background shadow-sm',
          )}
          sizes="48px"
        />
        {member.online ? (
          <div
            className={cn(
              'absolute bottom-0 right-0 flex size-3.5 items-center justify-center rounded-full shadow-sm',
              embedded ? 'bg-[color:var(--s2)]' : 'bg-background',
            )}
          >
            <div className="size-2 rounded-full bg-emerald-500" />
          </div>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <h3
          className={cn(
            'mb-1 truncate text-[15px] font-semibold leading-none tracking-tight',
            embedded ? 'text-[color:var(--t1)]' : 'text-foreground',
          )}
        >
          {member.name}
        </h3>
        <div className="flex items-center gap-1.5 opacity-90">
          {member.online ? <div className="size-1.5 shrink-0 rounded-full bg-emerald-500" /> : null}
          <p
            className={cn(
              'text-sm font-medium leading-none',
              member.online
                ? 'text-emerald-500 dark:text-emerald-400'
                : embedded
                  ? 'text-[color:var(--t2)]'
                  : 'text-muted-foreground',
            )}
          >
            {member.status}
          </p>
        </div>
      </div>
      <RoleBadge type={member.roleType} label={member.role} embedded={embedded} />
    </motion.div>
  );
}

export type StackedListProps = {
  /** `embedded` fills the workspace column beside Company DNA. */
  variant?: 'standalone' | 'embedded';
  fillHeight?: boolean;
  className?: string;
  /** When empty / omitted, curated demo teammates are shown. */
  members?: WorkspaceTeammate[];
};

export function StackedList({ variant = 'standalone', fillHeight, className, members }: StackedListProps) {
  const embedded = variant === 'embedded';
  const [isExpanded, setIsExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const roster = useMemo(() => (members && members.length > 0 ? members : DEMO_TEAMMATES), [members]);

  const activeMembers = useMemo(() => roster.filter((m) => m.online), [roster]);

  const filteredAll = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return roster;
    return roster.filter(
      (m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q) || m.status.toLowerCase().includes(q),
    );
  }, [roster, searchQuery]);

  const inner = (
    <div
      className={cn(
        'relative flex w-full flex-col overflow-hidden',
        embedded
          ? cn(
              'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] shadow-[0_1px_0_rgba(255,255,255,0.04)]',
              fillHeight ? 'min-h-0 h-full' : 'h-auto min-h-0',
            )
          : 'max-w-[440px] rounded-[28px] border border-border bg-background pb-6 shadow-sm',
        fillHeight && embedded && 'flex-1',
        !embedded && 'pb-6',
      )}
    >
      <div
        className={cn(
          'flex flex-col bg-transparent',
          embedded && fillHeight && 'min-h-0 flex-1',
          embedded && !fillHeight && 'min-h-0 shrink-0',
        )}
      >
        <div className={cn('shrink-0 px-5 pb-2 pt-5 sm:px-6', embedded && 'border-b border-[color:var(--line)]')}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--blue)]">
                Team
              </p>
              <h2
                className={cn(
                  'mt-1 flex flex-wrap items-center gap-2 text-[15px] font-semibold tracking-tight',
                  embedded ? 'text-[color:var(--t1)]' : 'text-foreground',
                )}
              >
                Team members
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium leading-none',
                    embedded ? 'bg-[color:var(--s4)] text-[color:var(--t2)]' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {activeMembers.length}
                </span>
              </h2>
              <p className={cn('mt-1 text-[11px] leading-snug', embedded ? 'text-[color:var(--t2)]' : 'text-muted-foreground')}>
                Who is on deck in your program — open the directory for the full roster.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={cn(
                'h-9 w-9 shrink-0 rounded-full',
                embedded &&
                  'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
              )}
              aria-label="Invite teammate"
            >
              <Plus className="size-[18px]" strokeWidth={2} />
            </Button>
          </div>

          <div className="relative">
            <Search
              className={cn(
                'pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2',
                embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground/60',
              )}
              aria-hidden
            />
            <Input
              placeholder="Search teammates…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                'h-10 pl-10 pr-3 text-sm',
                embedded
                  ? 'rounded-xl border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]'
                  : 'rounded-2xl border-0 bg-muted/40 focus-visible:ring-1',
              )}
            />
          </div>
        </div>

        <div
          className={cn(
            'overflow-y-auto px-5 sm:px-6',
            fillHeight ? 'min-h-0 flex-1' : 'shrink-0',
            embedded ? 'pb-28 [scrollbar-color:var(--line2)_transparent]' : 'pb-24',
          )}
        >
          <motion.div
            initial={false}
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
            className="space-y-0.5"
          >
            {activeMembers.length > 0 ? (
              activeMembers.map((member) => <MemberRow key={`active-${member.id}`} member={member} embedded={embedded} />)
            ) : (
              <p className={cn('py-6 text-center text-sm', embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground')}>
                No active learners right now — open the directory to see everyone on the roster.
              </p>
            )}
          </motion.div>
        </div>
      </div>

      <motion.div
        layout
        initial={false}
        animate={{
          height: isExpanded ? (embedded ? 380 : 520) : 68,
          width: isExpanded ? (embedded ? 'calc(100% - 16px)' : 'calc(100% - 40px)') : embedded ? 'calc(100% - 24px)' : 'calc(100% - 40px)',
          bottom: isExpanded ? (embedded ? 8 : 10) : embedded ? 12 : 20,
          left: isExpanded ? (embedded ? 8 : 10) : embedded ? 12 : 20,
          borderRadius: isExpanded ? (embedded ? 20 : 32) : embedded ? 18 : 24,
        }}
        transition={{
          type: 'spring',
          stiffness: 240,
          damping: 30,
          mass: 0.85,
        }}
        className={cn(
          'absolute z-20 flex flex-col overflow-hidden border shadow-none',
          embedded
            ? 'border-[color:var(--line)] bg-[color:var(--s3)]'
            : 'border-border bg-card group/bar',
        )}
        style={{ cursor: isExpanded ? 'default' : 'pointer' }}
        onClick={() => !isExpanded && setIsExpanded(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!isExpanded && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setIsExpanded(true);
          }
        }}
        aria-expanded={isExpanded}
        aria-label={isExpanded ? 'Member directory expanded' : 'Open member directory'}
      >
        <div
          className={cn(
            'flex h-[68px] shrink-0 items-center justify-between px-3 transition-colors',
            isExpanded
              ? embedded
                ? 'border-b border-[color:var(--line)]'
                : 'border-b border-border/40'
              : 'hover:bg-muted/20',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-sm transition-transform group-hover/bar:scale-105 sm:size-11',
                embedded
                  ? 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]'
                  : 'border-border bg-background text-muted-foreground/80',
              )}
            >
              <UserRound className="size-5" strokeWidth={2} aria-hidden />
            </div>
            <motion.div layout="position" className="min-w-0">
              <h4
                className={cn(
                  'truncate text-[15px] font-medium leading-none tracking-tight',
                  embedded ? 'text-[color:var(--t1)]' : 'text-foreground',
                )}
              >
                Directory
              </h4>
              <p className={cn('mt-1 text-xs font-normal leading-none', embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground')}>
                {roster.length} in workspace
              </p>
            </motion.div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {!isExpanded ? (
              <div className="flex -space-x-2.5">
                {roster.slice(0, 3).map((m) => (
                  <motion.div key={`sum-${m.id}`} layoutId={`avatar-${m.id}`} className="relative z-[1]">
                    <Image
                      src={m.avatar}
                      alt=""
                      width={40}
                      height={40}
                      className={cn(
                        'size-9 rounded-full object-cover ring-2 sm:size-10',
                        embedded ? 'ring-[color:var(--s2)]' : 'ring-background',
                      )}
                      sizes="40px"
                    />
                  </motion.div>
                ))}
                <div
                  className={cn(
                    'relative z-0 flex size-9 items-center justify-center rounded-full ring-2 sm:size-10',
                    embedded ? 'bg-[color:var(--s4)] ring-[color:var(--s2)]' : 'bg-muted ring-background',
                  )}
                >
                  <span className={cn('text-xs font-medium', embedded ? 'text-[color:var(--t2)]' : 'text-muted-foreground')}>
                    +{Math.max(0, roster.length - 3)}
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={cn(
                  'flex size-9 items-center justify-center rounded-xl transition-all active:scale-95',
                  embedded
                    ? 'bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground',
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded(false);
                }}
                aria-label="Close directory"
              >
                <X className="size-[18px]" strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <AnimatePresence>
            {isExpanded ? (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="shrink-0 px-4 py-3 sm:px-5"
              >
                <div className="relative">
                  <Search
                    className={cn(
                      'pointer-events-none absolute left-3 top-1/2 z-10 size-[15px] -translate-y-1/2',
                      embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground/50',
                    )}
                    aria-hidden
                  />
                  <Input
                    placeholder="Filter roster…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={cn(
                      'h-9 pl-9 pr-3 text-sm',
                      embedded
                        ? 'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                        : 'rounded-xl border-0 bg-muted/30',
                    )}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1 sm:px-5">
            <motion.div
              initial="hidden"
              animate={isExpanded ? 'visible' : 'hidden'}
              variants={{
                visible: { transition: { staggerChildren: 0.03, delayChildren: 0.08 } },
                hidden: { transition: { staggerChildren: 0.02, staggerDirection: -1 } },
              }}
              className="space-y-0.5"
            >
              {filteredAll.map((member) => (
                <MemberRow key={`list-${member.id}`} member={member} embedded={embedded} />
              ))}
            </motion.div>
          </div>
        </div>
      </motion.div>
    </div>
  );

  if (embedded) {
    return (
      <div
        className={cn(
          'flex min-h-0 w-full min-w-0 flex-col antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
          fillHeight && 'h-full flex-1',
          className,
        )}
      >
        {inner}
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-screen w-full items-center justify-center bg-muted/50 p-6 font-sans', className)}>
      {inner}
    </div>
  );
}

export default StackedList;

function inferTeammateRoleType(role: string): TeammateRoleType {
  const x = role.toLowerCase();
  if (x.includes('owner') || x.includes('admin') || x.includes('manager')) return 'pm';
  if (x.includes('design')) return 'designer';
  if (x.includes('ops') || x.includes('data') || x.includes('rev')) return 'data';
  return 'creator';
}

/** Maps command-center rep rows into teammate cards (avatars are placeholders until profile URLs exist). */
export function mapRepDetailsToWorkspaceTeammates(reps: RepDetail[]): WorkspaceTeammate[] {
  if (!reps.length) return [];
  return reps.map((r, i) => ({
    id: String(r.user_id ?? r.name)
      .trim()
      .replace(/\s+/g, '-'),
    name: r.name,
    online: r.sessionsCount >= 6,
    status: r.sessionsCount >= 6 ? 'Active' : r.sessionsCount > 0 ? 'In training' : 'Not started',
    role: r.role?.trim() || 'Rep',
    roleType: inferTeammateRoleType(r.role || ''),
    avatar: UNSPLASH_AVATARS[i % UNSPLASH_AVATARS.length]!,
  }));
}
