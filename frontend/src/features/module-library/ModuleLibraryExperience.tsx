'use client';

import { useMemo, useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  LayoutGrid,
  LineChart,
  Mic,
  Pencil,
  Plus,
  Search,
  Shield,
  Target,
  Trophy,
  UserPlus,
} from 'lucide-react';
import type { LabModule, ModuleStatus } from '@/lib/types/lab';
import { cn } from '@/lib/utils';
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref';
import {
  ACCENT,
  accentKeyForModule,
  assignedRepInitials,
  buildTrackRows,
  filterByCategoryPill,
  filterByMainTab,
  filterBySearch,
  moduleDescription,
  moduleStatusBadge,
  moduleTypeLabel,
  sortModules,
  type LibraryCategoryFilter,
  type LibraryMainTab,
  type LibrarySort,
} from '@/features/module-library/model';
import type { LibraryAccentKey } from '@/features/module-library/model';
import { ModuleLibraryAssignModal } from '@/features/module-library/ModuleLibraryAssignModal';
import {
  CreationPath,
  ModuleLibraryCreateModal,
} from '@/features/module-library/ModuleLibraryCreateModal';
import {
  buildLibraryCreateHref,
  libraryCreateGenericHref,
  libraryCreateFromDnaHref,
} from '@/lib/library/courseCreateEntry';

function BookCategoryIcon({ k }: { k: LibraryAccentKey }) {
  const cls = 'h-4 w-4 text-white';
  switch (k) {
    case 'cold_call':
      return <Mic className={cls} aria-hidden />;
    case 'enterprise':
      return <Target className={cls} aria-hidden />;
    case 'objections':
      return <Shield className={cls} aria-hidden />;
    case 'closing':
      return <Trophy className={cls} aria-hidden />;
    case 'new_hire':
      return <UserPlus className={cls} aria-hidden />;
    case 'coaching':
      return <LineChart className={cls} aria-hidden />;
    default:
      return <LayoutGrid className={cls} aria-hidden />;
  }
}

function statusDotClass(s: ModuleStatus): string {
  if (s === 'live') return 'bg-[var(--ml-g)]';
  if (s === 'draft') return 'bg-[var(--ml-blue)]';
  if (s === 'in_review') return 'bg-[var(--ml-a)]';
  return 'bg-[var(--ml-t3)]';
}

function ModuleCard({
  m,
  onAssign,
  onOpen,
}: {
  m: LabModule;
  onAssign: (mod: LabModule) => void;
  onOpen: (id: string) => void;
}) {
  const router = useRouter();
  const key = accentKeyForModule(m);
  const pal = ACCENT[key];
  const badge = moduleStatusBadge(m.status);
  const reps = assignedRepInitials(m.id);
  const hoverBorder =
    m.status === 'live' ? 'hover:border-[var(--ml-gb)]' : m.status === 'draft' || m.status === 'in_review' ? 'hover:border-[var(--ml-bb)]' : 'hover:border-[var(--ml-line2)]';

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(m.id);
        }
      }}
      onClick={() => onOpen(m.id)}
      className={cn(
        'flex cursor-pointer flex-col overflow-hidden rounded-[12px] border text-left transition-[border-color,transform] duration-150',
        hoverBorder,
        m.status === 'archived' ? 'opacity-60' : '',
      )}
      style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line)' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div className="ml-book-visual relative" style={{ background: pal.bg }}>
        <div
          className="absolute bottom-0 left-1/2 rounded-t-[6px] opacity-40"
          style={{
            width: '88%',
            height: '72px',
            transform: 'translateX(-50%)',
            background: pal.back,
          }}
        />
        <div
          className="absolute bottom-0 left-1/2 rounded-t-[6px] opacity-[0.65]"
          style={{
            width: '80%',
            height: '68px',
            transform: 'translateX(-50%) translateY(-4px)',
            background: pal.mid,
          }}
        />
        <div className="relative mx-auto flex h-full w-[72%] flex-col justify-end pb-2 pt-3">
          <div
            className="mx-auto w-full rounded-t-[6px] px-2 pb-2 pt-2"
            style={{ background: pal.accent, minHeight: '64px' }}
          >
            <BookCategoryIcon k={key} />
            <div className="mt-2 space-y-1">
              <div className="h-0.5 w-full rounded-full bg-white/50" />
              <div className="h-0.5 w-[70%] rounded-full bg-white/50" />
              <div className="h-0.5 w-[85%] rounded-full bg-white/50" />
            </div>
          </div>
        </div>
        <span
          className={cn('absolute right-[14px] top-3 h-[7px] w-[7px] rounded-full', statusDotClass(m.status))}
          aria-hidden
        />
      </div>
      <div className="px-4 pb-3 pt-[14px]">
        <p className="mb-[5px] text-[10px] font-medium uppercase tracking-[0.05em]" style={{ color: 'var(--ml-t3)' }}>
          {moduleTypeLabel(m)}
        </p>
        <p className="mb-1 text-[13px] font-semibold leading-tight tracking-[-0.015em]" style={{ color: 'var(--ml-t1)' }}>
          {m.title}
        </p>
        <p className="mb-[10px] line-clamp-2 text-[11px] font-normal leading-snug" style={{ color: 'var(--ml-t3)' }}>
          {moduleDescription(m)}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[10px]" style={{ color: 'var(--ml-t3)' }}>
          <span className="rounded px-[7px] py-0.5 text-[10px] font-semibold" style={{ background: badge.bg, color: badge.fg }}>
            {badge.label}
          </span>
          <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-[var(--ml-t3)]" aria-hidden />
          <span>{m.sectionCount} lessons</span>
          <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-[var(--ml-t3)]" aria-hidden />
          <span>~{m.estimatedMins} min</span>
        </div>
      </div>
      <div
        className="flex items-center justify-between border-t px-4 py-[10px]"
        style={{ borderColor: 'var(--ml-line)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 flex-1 items-center">
          {reps.length === 0 ? (
            <span className="text-[10px]" style={{ color: 'var(--ml-t3)' }}>
              Not assigned yet
            </span>
          ) : (
            <>
              <div className="flex items-center pl-0.5">
                {reps.slice(0, 3).map((name, i) => (
                  <span
                    key={name}
                    className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-[7px] font-bold"
                    style={{
                      marginLeft: i === 0 ? 0 : -5,
                      border: '1.5px solid var(--ml-s2)',
                      background: `${pal.accent}33`,
                      color: 'var(--ml-t1)',
                    }}
                    title={name}
                  >
                    {name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)}
                  </span>
                ))}
              </div>
              <span className="ml-2 text-[10px]" style={{ color: 'var(--ml-t3)' }}>
                {reps.length} reps
              </span>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] border transition-colors"
            style={{ borderColor: 'var(--ml-line)', color: 'var(--ml-t2)' }}
            title="Edit in builder"
            onClick={() => router.push(libraryModuleEditorHref(m.id))}
          >
            <Pencil className="h-[13px] w-[13px]" />
          </button>
          {m.status === 'live' ? (
            <button
              type="button"
              className="rounded-[5px] px-[10px] py-1 text-[10px] font-semibold text-white transition-colors"
              style={{ background: 'var(--ml-blue)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--ml-bd)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'var(--ml-blue)';
              }}
              onClick={() => onAssign(m)}
            >
              Assign
            </button>
          ) : null}
          {m.status === 'draft' || m.status === 'in_review' ? (
            <button
              type="button"
              className="rounded-[5px] border px-[10px] py-1 text-[10px] font-semibold transition-colors"
              style={{
                background: 'var(--ml-s3)',
                borderColor: 'var(--ml-line2)',
                color: 'var(--ml-t2)',
              }}
              onClick={() => router.push(libraryModuleEditorHref(m.id))}
            >
              Edit
            </button>
          ) : null}
          {m.status === 'archived' ? (
            <button
              type="button"
              className="rounded-[5px] border px-[10px] py-1 text-[10px] font-semibold transition-colors"
              style={{
                background: 'transparent',
                borderColor: 'var(--ml-line2)',
                color: 'var(--ml-t2)',
              }}
            >
              Restore
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const PILLS: { id: LibraryCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new_hire', label: 'New hire' },
  { id: 'enterprise', label: 'Enterprise' },
  { id: 'objections', label: 'Objections' },
  { id: 'ai_generated', label: 'AI-assisted' },
];

export function ModuleLibraryExperience({ modules }: { modules: LabModule[] }) {
  const router = useRouter();
  const [mainTab, setMainTab] = useState<LibraryMainTab>('all');
  const [pill, setPill] = useState<LibraryCategoryFilter>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<LibrarySort>('edited');
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [assignMod, setAssignMod] = useState<LabModule | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!sortRef.current?.contains(e.target as Node)) setSortOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const tabFiltered = useMemo(() => filterByMainTab(modules, mainTab), [modules, mainTab]);
  const pillFiltered = useMemo(() => filterByCategoryPill(tabFiltered, pill), [tabFiltered, pill]);
  const searched = useMemo(() => filterBySearch(pillFiltered, q), [pillFiltered, q]);
  const sorted = useMemo(() => sortModules(searched, sort), [searched, sort]);
  const trackRows = useMemo(() => buildTrackRows(modules), [modules]);

  const countAll = modules.filter((m) => m.status !== 'archived').length;
  const countLive = modules.filter((m) => m.status === 'live').length;
  const countDrafts = modules.filter((m) => m.status === 'draft' || m.status === 'in_review').length;

  const showTracks = mainTab === 'all' || mainTab === 'tracks';

  const emptyLibrary = modules.length === 0;
  const emptyFiltered = !emptyLibrary && sorted.length === 0;

  return (
    <div className="sn-module-library ml-shell">
      <header className="ml-topbar">
        <div>
          <p className="mb-px text-[10px] font-medium uppercase tracking-[0.07em]" style={{ color: 'var(--ml-blue)' }}>
            Module library
          </p>
          <h1 className="text-[15px] font-semibold tracking-[-0.02em]" style={{ color: 'var(--ml-t1)' }}>
            Build, manage & assign training content
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-[7px] border px-[13px] py-[6px] text-[11px] font-medium transition-colors"
            style={{ borderColor: 'var(--ml-line2)', color: 'var(--ml-t2)', background: 'transparent' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--ml-s2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            Import
          </button>
          <button
            type="button"
            className="rounded-[7px] px-[14px] py-[6px] text-[11px] font-semibold text-white transition-colors"
            style={{ background: 'var(--ml-blue)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--ml-bd)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--ml-blue)';
            }}
            onClick={() => setCreateOpen(true)}
          >
            + New lesson
          </button>
        </div>
      </header>

      <nav className="ml-tabs" aria-label="Module library sections">
        {(
          [
            ['all', 'All modules', countAll, true],
            ['live', 'Live', countLive, true],
            ['drafts', 'Drafts', countDrafts, true],
            ['tracks', 'Tracks', 0, false],
            ['archived', 'Archived', 0, false],
          ] as const
        ).map(([id, label, count, showBadge]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMainTab(id)}
            className="mr-[22px] border-b-2 pb-[11px] pt-[11px] text-[12px] transition-colors duration-150"
            style={{
              borderBottomColor: mainTab === id ? 'var(--ml-blue)' : 'transparent',
              color: mainTab === id ? 'var(--ml-blue)' : 'var(--ml-t3)',
              fontWeight: mainTab === id ? 500 : 400,
              letterSpacing: '-0.01em',
            }}
          >
            {label}
            {showBadge ? (
              <span
                className="ml-[5px] rounded px-[5px] py-px text-[10px] font-semibold"
                style={{ background: 'var(--ml-bt)', color: 'var(--ml-blue)' }}
              >
                {count}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="ml-body">
        {emptyLibrary ? (
          <div className="flex flex-col items-center px-6 py-20 text-center">
            <div
              className="mb-5 flex h-12 w-12 items-center justify-center rounded-[12px] border"
              style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line2)' }}
            >
              <LayoutGrid className="h-[22px] w-[22px]" style={{ color: 'var(--ml-t3)' }} />
            </div>
            <p className="mb-1.5 text-[18px] font-bold tracking-[-0.03em]" style={{ color: 'var(--ml-t1)' }}>
              No modules yet
            </p>
            <p className="mb-6 max-w-[360px] text-[13px]" style={{ color: 'var(--ml-t3)' }}>
              Create your first module to start assigning training to your reps.
            </p>
            <button
              type="button"
              className="rounded-[7px] px-[14px] py-[6px] text-[11px] font-semibold text-white"
              style={{ background: 'var(--ml-blue)' }}
              onClick={() => setCreateOpen(true)}
            >
              + New lesson
            </button>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <div
                className="ml-search flex h-[34px] w-[280px] max-w-full shrink-0 items-center gap-[7px] rounded-[8px] border px-3"
                style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line)' }}
              >
                <Search className="h-[13px] w-[13px] shrink-0" style={{ color: 'var(--ml-t3)' }} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search modules…"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[12px] outline-none focus:ring-0"
                  style={{ color: 'var(--ml-t1)' }}
                  aria-label="Search modules"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 overflow-x-auto pb-1">
                {PILLS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPill(p.id)}
                    className="shrink-0 rounded-[6px] border px-3 py-[5px] text-[11px] font-medium transition-colors"
                    style={{
                      borderColor: pill === p.id ? 'var(--ml-bb)' : 'var(--ml-line)',
                      background: pill === p.id ? 'var(--ml-bt)' : 'transparent',
                      color: pill === p.id ? 'var(--ml-blue)' : 'var(--ml-t3)',
                      fontWeight: pill === p.id ? 600 : 500,
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="relative ml-auto shrink-0" ref={sortRef}>
                <button
                  type="button"
                  onClick={() => setSortOpen((o) => !o)}
                  className="flex items-center gap-[5px] rounded-[6px] border px-[11px] py-[5px] text-[11px] font-medium"
                  style={{ borderColor: 'var(--ml-line)', color: 'var(--ml-t2)', background: 'transparent' }}
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
                {sortOpen ? (
                  <div
                    className="absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-lg border py-1 shadow-lg"
                    style={{ background: 'var(--ml-s1)', borderColor: 'var(--ml-line2)' }}
                  >
                    {(
                      [
                        ['edited', 'Recently edited'],
                        ['name', 'Name A, Z'],
                        ['status', 'Status'],
                      ] as const
                    ).map(([k, lab]) => (
                      <button
                        key={k}
                        type="button"
                        className="block w-full px-3 py-2 text-left text-[11px] transition-colors hover:bg-[var(--ml-s2)]"
                        style={{ color: sort === k ? 'var(--ml-blue)' : 'var(--ml-t1)' }}
                        onClick={() => {
                          setSort(k);
                          setSortOpen(false);
                        }}
                      >
                        {lab}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {emptyFiltered ? (
              <p className="py-16 text-center text-[13px]" style={{ color: 'var(--ml-t3)' }}>
                No modules match these filters.
              </p>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-medium tracking-[0.03em]" style={{ color: 'var(--ml-t3)' }}>
                    {mainTab === 'all'
                      ? 'All modules'
                      : mainTab === 'live'
                        ? 'Live modules'
                        : mainTab === 'drafts'
                          ? 'Drafts & in review'
                          : mainTab === 'tracks'
                            ? 'Modules by track'
                            : 'Archived modules'}
                  </span>
                  <button type="button" className="text-[11px] font-medium" style={{ color: 'var(--ml-blue)' }}>
                    View activity
                  </button>
                </div>
                <div className="ml-grid-modules">
                  {sorted.map((m) => (
                    <ModuleCard key={m.id} m={m} onAssign={setAssignMod} onOpen={(id) => router.push(`/library/${id}`)} />
                  ))}
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed transition-colors duration-150"
                    style={{ borderColor: 'var(--ml-s4)', background: 'transparent' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ml-blue)';
                      e.currentTarget.style.background = 'var(--ml-bt)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ml-s4)';
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-[9px] border transition-colors"
                      style={{ background: 'var(--ml-s3)', borderColor: 'var(--ml-line2)', color: 'var(--ml-t3)' }}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                    <span className="text-[12px] font-medium" style={{ color: 'var(--ml-t3)' }}>
                      Create new lesson
                    </span>
                  </button>
                </div>
              </>
            )}

            {showTracks && !emptyFiltered ? (
              <section className="mb-6 flex flex-col gap-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-medium tracking-[0.03em]" style={{ color: 'var(--ml-t3)' }}>
                    Learning tracks
                  </span>
                  <Link href="/hatch/admin/curriculum" className="text-[11px] font-medium" style={{ color: 'var(--ml-blue)' }}>
                    Manage curriculum
                  </Link>
                </div>
                {trackRows.map((t) => (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    className="flex cursor-pointer items-center gap-[14px] rounded-[10px] border px-[18px] py-[14px] transition-colors duration-150"
                    style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line)' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ml-line2)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ml-line)';
                    }}
                    onClick={() => setMainTab('tracks')}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px]"
                      style={{ background: 'var(--ml-s3)' }}
                    >
                      <LineChart className="h-4 w-4" style={{ color: 'var(--ml-blue)' }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="mb-0.5 text-[13px] font-semibold tracking-[-0.01em]" style={{ color: 'var(--ml-t1)' }}>
                        {t.name}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--ml-t3)' }}>
                        {t.moduleCount} modules · {t.lessonCount} lessons · Assigned to {t.assignedReps} reps
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      <div className="flex items-center gap-2">
                        <div className="h-[3px] w-[72px] rounded-sm" style={{ background: 'var(--ml-s4)' }}>
                          <div className="h-full rounded-sm" style={{ width: `${t.completionPct}%`, background: 'var(--ml-blue)' }} />
                        </div>
                        <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--ml-blue)' }}>
                          {t.completionPct}%
                        </span>
                      </div>
                      <span className="text-[11px]" style={{ color: 'var(--ml-t3)' }}>
                        avg completion
                      </span>
                    </div>
                    <button
                      type="button"
                      className="shrink-0 rounded-[6px] border px-3 py-[5px] text-[10px] font-semibold transition-colors"
                      style={{ borderColor: 'var(--ml-line2)', color: 'var(--ml-t2)', background: 'transparent' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push('/hatch/admin/curriculum');
                      }}
                    >
                      Edit track
                    </button>
                  </div>
                ))}
              </section>
            ) : null}
          </>
        )}
      </div>

      <ModuleLibraryCreateModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onSelectPath={async (path) => {
          setCreateOpen(false);
          if (path === CreationPath.HATCH) {
            router.push(libraryCreateGenericHref());
            return;
          }
          const href =
            path === CreationPath.DNA
              ? libraryCreateFromDnaHref()
              : buildLibraryCreateHref({ method: 'upload' });
          router.push(href);
        }}
      />
      <ModuleLibraryAssignModal
        open={Boolean(assignMod)}
        moduleTitle={assignMod?.title ?? ''}
        onClose={() => setAssignMod(null)}
        onAssign={() => setAssignMod(null)}
      />
    </div>
  );
}
