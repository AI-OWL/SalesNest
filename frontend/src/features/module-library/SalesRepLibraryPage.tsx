'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  X,
  MessageSquare,
  ShieldAlert,
  Swords,
  HelpCircle,
  Trophy,
  Pin,
  StickyNote,
  Plus,
  Pencil,
  Copy,
  Bookmark,
  BookmarkCheck,
  ArrowRight,
  Filter,
  SlidersHorizontal,
  Sparkles,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getModule, getProgress, type ModuleDetail, type ModuleSummary } from '@/features/hatch-learning/api';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';

const BRAND_BLUE = 'var(--sn-dash-brand)';
const BRAND_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';

/* ─────────────────────────────────────────────────────────────────────── */
/* Types                                                                    */
/* ─────────────────────────────────────────────────────────────────────── */

type CategorySlug =
  | 'all'
  | 'roleplays'
  | 'talk-tracks'
  | 'objections'
  | 'battlecards'
  | 'discovery'
  | 'closing'
  | 'manager-pins'
  | 'my-notes';

interface CategoryDef {
  slug: CategorySlug;
  label: string;
  short: string;
  icon: React.ComponentType<{ className?: string }>;
  hue: string;        // tailwind color class for accent
  bg: string;         // bg color
  text: string;       // text color
  description: string;
  emptyHint: string;
}

interface LibraryItem {
  id: string;
  category: Exclude<CategorySlug, 'all'>;
  title: string;
  preview: string;
  body: string;
  tags: string[];
  source?: { kind: 'module' | 'manager' | 'self' | 'session'; label: string; href?: string };
  updatedAt: string;
  bookmarked: boolean;
}

type TrainingSessionRow = Record<string, unknown> & {
  id?: string;
  status?: string;
  started_at?: string;
  duration_seconds?: number;
  overall_score?: number;
  persona_name?: string;
};

/* ─────────────────────────────────────────────────────────────────────── */
/* Categories                                                               */
/* ─────────────────────────────────────────────────────────────────────── */

const CATEGORIES: CategoryDef[] = [
  {
    slug: 'all',
    label: 'All resources',
    short: 'All',
    icon: SlidersHorizontal,
    hue: 'foreground',
    bg: 'bg-muted/40',
    text: 'text-foreground',
    description: 'Everything in your library',
    emptyHint: '',
  },
  {
    slug: 'roleplays',
    label: 'Role-play sessions',
    short: 'Role-play',
    icon: Clock,
    hue: 'cyan',
    bg: 'bg-cyan-500/10',
    text: 'text-cyan-500 dark:text-cyan-400',
    description: 'Recorded practice sessions you can rewatch and debrief',
    emptyHint: 'Completed role-play sessions will appear here.',
  },
  {
    slug: 'talk-tracks',
    label: 'Talk tracks',
    short: 'Talk tracks',
    icon: MessageSquare,
    hue: 'blue',
    bg: 'bg-blue-500/10',
    text: 'text-blue-500 dark:text-blue-400',
    description: 'Reusable scripts for openers, value pitches, and follow-ups',
    emptyHint: 'Talk tracks from completed modules will appear here.',
  },
  {
    slug: 'objections',
    label: 'Objection responses',
    short: 'Objections',
    icon: ShieldAlert,
    hue: 'rose',
    bg: 'bg-rose-500/10',
    text: 'text-rose-500 dark:text-rose-400',
    description: 'Proven responses for pushback on price, timing, fit, and more',
    emptyHint: 'Save objection-handling tracks as you complete the Guardian module.',
  },
  {
    slug: 'battlecards',
    label: 'Battlecards',
    short: 'Battlecards',
    icon: Swords,
    hue: 'orange',
    bg: 'bg-orange-500/10',
    text: 'text-orange-500 dark:text-orange-400',
    description: 'Per-ICP and per-competitor cheat sheets you can scan before a call',
    emptyHint: 'Battlecards your manager pins or you create will live here.',
  },
  {
    slug: 'discovery',
    label: 'Discovery questions',
    short: 'Discovery',
    icon: HelpCircle,
    hue: 'violet',
    bg: 'bg-violet-500/10',
    text: 'text-violet-500 dark:text-violet-400',
    description: 'Question banks for first calls, problem identification, and qualifying',
    emptyHint: 'Discovery question sets unlock as you progress through Detective.',
  },
  {
    slug: 'closing',
    label: 'Closing scripts',
    short: 'Closing',
    icon: Trophy,
    hue: 'amber',
    bg: 'bg-amber-500/10',
    text: 'text-amber-500 dark:text-amber-400',
    description: 'Closing sequences, signature pushes, and contract conversation tracks',
    emptyHint: 'Complete the Closer module to populate this section.',
  },
  {
    slug: 'manager-pins',
    label: 'Manager pins',
    short: 'Pinned',
    icon: Pin,
    hue: 'emerald',
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-500 dark:text-emerald-400',
    description: 'Resources your manager has flagged as required reading',
    emptyHint: 'When your manager pins something, it shows up here.',
  },
  {
    slug: 'my-notes',
    label: 'My notes',
    short: 'My notes',
    icon: StickyNote,
    hue: 'slate',
    bg: 'bg-slate-500/10',
    text: 'text-slate-500 dark:text-slate-400',
    description: 'Notes you write for yourself during modules and practice',
    emptyHint: 'Click + Add note to capture thoughts you want to revisit.',
  },
];

/* ─────────────────────────────────────────────────────────────────────── */
/* Helpers                                                                  */
/* ─────────────────────────────────────────────────────────────────────── */

function getCategoryDef(slug: CategorySlug): CategoryDef {
  return CATEGORIES.find((c) => c.slug === slug) ?? CATEGORIES[0];
}

function categoryItemCount(slug: CategorySlug, items: LibraryItem[]): number {
  if (slug === 'all') return items.length;
  return items.filter((i) => i.category === slug).length;
}

function inferCategory(title: string, description: string | null): Exclude<CategorySlug, 'all'> {
  const hay = `${title} ${description ?? ''}`.toLowerCase();
  if (hay.includes('objection') || hay.includes('pushback')) return 'objections';
  if (hay.includes('competitor') || hay.includes('battle')) return 'battlecards';
  if (hay.includes('discovery') || hay.includes('qualif')) return 'discovery';
  if (hay.includes('closing') || hay.includes('negotiat') || hay.includes('contract')) return 'closing';
  if (hay.includes('note')) return 'my-notes';
  return 'talk-tracks';
}

function extractModuleBody(detail: ModuleDetail | null, summary: ModuleSummary): string {
  if (!detail || !Array.isArray(detail.content_blocks) || detail.content_blocks.length === 0) {
    return summary.description ?? 'Module guidance and selling playbook details.';
  }

  const lines: string[] = [];
  for (const block of detail.content_blocks.slice(0, 4)) {
    const content = (block.content ?? {}) as Record<string, unknown>;
    const candidates = [
      content.title,
      content.prompt,
      content.summary,
      content.description,
      content.body,
      content.text,
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) {
        lines.push(c.trim());
        break;
      }
    }
  }

  if (lines.length === 0) {
    return summary.description ?? 'Module guidance and selling playbook details.';
  }
  return lines.join('\n\n');
}

function extractModuleNotes(detail: ModuleDetail | null): string | null {
  if (!detail || !detail.module_practice_progress || typeof detail.module_practice_progress !== 'object') {
    return null;
  }
  const mp = detail.module_practice_progress as Record<string, unknown>;
  const direct =
    (typeof mp.notes === 'string' && mp.notes) ||
    (typeof mp.note === 'string' && mp.note) ||
    '';
  if (direct.trim()) return direct.trim();
  const notesList = mp.notes_list;
  if (Array.isArray(notesList)) {
    const joined = notesList.filter((x): x is string => typeof x === 'string').join('\n');
    return joined.trim() || null;
  }
  return null;
}

function formatUpdatedAt(iso: string | null | undefined): string {
  if (!iso) return 'Recently updated';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently updated';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Main page                                                                */
/* ─────────────────────────────────────────────────────────────────────── */

export function SalesRepLibraryPage() {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategorySlug>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [selectedItem, setSelectedItem] = useState<LibraryItem | null>(null);

  const { data: progressResult, isLoading: progressLoading, isError: progressError } = useQuery({
    queryKey: ['salesrep-library-progress'],
    queryFn: getProgress,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });
  const modules = useMemo(
    () =>
      [...(progressResult?.data?.modules ?? [])].sort(
        (a: ModuleSummary, b: ModuleSummary) => a.order_index - b.order_index,
      ),
    [progressResult?.data?.modules],
  );

  const { data: moduleDetailsById = {}, isLoading: detailsLoading } = useQuery({
    queryKey: ['salesrep-library-module-details', modules.map((m) => m.id).join(',')],
    enabled: modules.length > 0,
    queryFn: async () => {
      const rows = await Promise.all(
        modules.map(async (m) => {
          const res = await getModule(m.id);
          return [m.id, res.data ?? null] as const;
        }),
      );
      return Object.fromEntries(rows) as Record<string, ModuleDetail | null>;
    },
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: roleplaySessions = [], isLoading: sessionsLoading } = useQuery<TrainingSessionRow[]>({
    queryKey: ['salesrep-library-roleplay-sessions'],
    queryFn: () => fetchTrainingSessionsList(),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const items = useMemo<LibraryItem[]>(() => {
      const moduleItems = modules.map((m) => {
        const detail = moduleDetailsById[m.id] ?? null;
        const category = inferCategory(m.title, m.description);
        const body = extractModuleBody(detail, m);
        return {
          id: m.id,
          category,
          title: m.title,
          preview: m.description ?? 'Module guidance and practical talk track references.',
          body,
          tags: [
            category.replace('-', ' '),
            m.progress_status === 'completed' ? 'completed' : 'practice',
            `module ${m.order_index + 1}`,
          ],
          source: { kind: 'module' as const, label: `Module ${m.order_index + 1}` },
          updatedAt: formatUpdatedAt(m.last_touched_at),
          bookmarked: m.progress_status === 'in_progress',
        };
      });

      const noteItems = modules.flatMap((m) => {
        const detail = moduleDetailsById[m.id] ?? null;
        const notes = extractModuleNotes(detail);
        if (!notes) return [];
        return [
          {
            id: `${m.id}-note`,
            category: 'my-notes' as const,
            title: `${m.title} — My notes`,
            preview: notes.split('\n')[0]?.slice(0, 160) || 'Personal note from this module',
            body: notes,
            tags: ['my notes', `module ${m.order_index + 1}`],
            source: { kind: 'self' as const, label: `Module ${m.order_index + 1}` },
            updatedAt: formatUpdatedAt(m.last_touched_at),
            bookmarked: true,
          },
        ];
      });

      const roleplayItems = roleplaySessions
        .filter((row: TrainingSessionRow) => {
          const status = String((row.status as string | undefined) ?? '');
          return status === 'completed';
        })
        .slice(0, 24)
        .map((row: TrainingSessionRow) => {
          const sid = String(row.id ?? '');
          const startedAt = String((row.started_at as string | undefined) ?? '');
          const durationSeconds = Number((row.duration_seconds as number | undefined) ?? 0);
          const minutes = durationSeconds > 0 ? Math.max(1, Math.round(durationSeconds / 60)) : null;
          const score = row.overall_score != null ? Number(row.overall_score) : null;
          const personaName =
            typeof row.persona_name === 'string' && row.persona_name.trim()
              ? row.persona_name
              : 'Role-play session';
          return {
            id: `session-${sid}`,
            category: 'roleplays' as const,
            title: `${personaName}`,
            preview:
              score != null
                ? `Completed role-play with score ${Math.round(score)}.${minutes ? ` ${minutes} min session.` : ''}`
                : `Completed role-play session.${minutes ? ` ${minutes} min session.` : ''}`,
            body: [
              `Session ID: ${sid}`,
              startedAt ? `Date: ${new Date(startedAt).toLocaleString()}` : null,
              minutes ? `Duration: ${minutes} minutes` : null,
              score != null ? `Score: ${Math.round(score)}` : null,
              '',
              'Open this session to review transcript, scoring, and coaching notes.',
            ]
              .filter(Boolean)
              .join('\n'),
            tags: ['role-play', 'recording', score != null ? 'scored' : 'unscored'],
            source: { kind: 'session' as const, label: 'Training session', href: sid ? `/history/${sid}` : undefined },
            updatedAt: formatUpdatedAt(startedAt || undefined),
            bookmarked: false,
          };
        });

      return [...roleplayItems, ...moduleItems, ...noteItems];
    },
    [modules, moduleDetailsById, roleplaySessions],
  );

  // Filter items by category, search, and bookmark
  const filteredItems = useMemo(() => {
    let scoped = items;
    if (activeCategory !== 'all') {
      scoped = scoped.filter((i) => i.category === activeCategory);
    }
    if (bookmarkedOnly) {
      scoped = scoped.filter((i) => i.bookmarked);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      scoped = scoped.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.preview.toLowerCase().includes(q) ||
          i.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return scoped;
  }, [items, activeCategory, query, bookmarkedOnly]);

  const activeDef = getCategoryDef(activeCategory);

  return (
    <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full min-w-0 flex-1 flex-col overflow-x-hidden bg-background font-sans">

      {/* Ambient brand glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 -z-0 h-[420px] w-[820px] -translate-x-1/2 opacity-50 blur-[120px]"
        style={{ background: `radial-gradient(closest-side, ${BRAND_BLUE_SUBTLE}, transparent)` }}
        aria-hidden
      />

      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-16 pt-10 sm:px-6 lg:px-8">

        {/* ════ Header ════ */}
        <header className="mb-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
                Knowledge base
              </p>
              <h1 className="mt-1.5 text-[28px] font-bold tracking-tight text-foreground sm:text-[32px]">
                Sales library
              </h1>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                Talk tracks, battlecards, and proven scripts you can grab before any call.
                Everything is searchable and tied back to the module it came from.
              </p>
            </div>

            <button
              className="group inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground shadow-sm transition-all hover:shadow-md hover:border-[color:var(--sn-dash-brand-border)]"
              onClick={() => {
                // TODO: open create dialog
                console.log('TODO: open new note dialog');
              }}
            >
              <Plus className="h-4 w-4" style={{ color: BRAND_TEXT }} />
              Add note
            </button>
          </div>

          {/* Search + filter row */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search talk tracks, objections, battlecards…"
                className="w-full rounded-xl border border-border bg-card py-3 pl-11 pr-12 text-sm text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground focus:border-[color:var(--sn-dash-brand-border)] focus:shadow-md"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              onClick={() => setBookmarkedOnly((b) => !b)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium shadow-sm transition-all',
                bookmarkedOnly
                  ? 'text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground hover:border-[color:var(--sn-dash-brand-border)]',
              )}
              style={
                bookmarkedOnly
                  ? { backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER, color: BRAND_TEXT }
                  : undefined
              }
            >
              {bookmarkedOnly ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              Saved only
            </button>
          </div>
        </header>

        {/* ════ Smart suggestion strip ════ */}
        {!query && activeCategory === 'all' && !bookmarkedOnly && (
          <div className="mb-6 overflow-hidden rounded-2xl border bg-gradient-to-r from-card via-card to-card/50 p-4" style={{ borderColor: BRAND_BORDER }}>
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">Smart suggestions</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Based on your recent practice sessions, these resources might help you most right now.
                </p>
              </div>
              <span className="hidden shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider sm:inline-flex"
                style={{ backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }}>
                Soon
              </span>
            </div>
          </div>
        )}

        {/* ════ Layout: sidebar + content ════ */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">

          {/* ─── Category sidebar ─── */}
          <aside className="lg:sticky lg:top-6 lg:w-64 lg:shrink-0">
            <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
              <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
                Categories
              </p>
              <nav className="flex flex-col gap-0.5">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isActive = activeCategory === cat.slug;
                  const count = categoryItemCount(cat.slug, items);
                  return (
                    <button
                      key={cat.slug}
                      onClick={() => setActiveCategory(cat.slug)}
                      className={cn(
                        'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all',
                        isActive ? '' : 'hover:bg-muted/50',
                      )}
                      style={
                        isActive
                          ? { backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }
                          : undefined
                      }
                    >
                      <div
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                          isActive ? 'bg-white/40 dark:bg-white/10' : cat.bg,
                        )}
                      >
                        <Icon className={cn('h-4 w-4', isActive ? '' : cat.text)} />
                      </div>
                      <span className={cn('flex-1 text-sm font-medium', isActive ? '' : 'text-foreground')}>
                        {cat.short}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-xs font-semibold tabular-nums',
                          isActive ? 'opacity-70' : 'text-muted-foreground',
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

          </aside>

          {/* ─── Main content ─── */}
          <main className="min-w-0 flex-1">

            {/* Section title bar */}
            <div className="mb-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-foreground">{activeDef.label}</h2>
                {activeDef.description && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{activeDef.description}</p>
                )}
              </div>
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Empty state */}
            {progressLoading || detailsLoading || sessionsLoading ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-8 py-16 text-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-[color:var(--sn-dash-brand)]" />
                <p className="mt-3 text-sm text-muted-foreground">Loading library resources...</p>
              </div>
            ) : progressError ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/5 px-8 py-16 text-center">
                <p className="text-sm text-destructive">Could not load library resources right now.</p>
              </div>
            ) : filteredItems.length === 0 ? (
              <EmptyState
                category={activeDef}
                hasQuery={!!query}
                bookmarkedOnly={bookmarkedOnly}
                onClearQuery={() => setQuery('')}
                onClearBookmark={() => setBookmarkedOnly(false)}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredItems.map((item) => (
                  <LibraryCard
                    key={item.id}
                    item={item}
                    onClick={() => setSelectedItem(item)}
                  />
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* ════ Side panel ════ */}
      {selectedItem && (
        <DetailPanel
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Library card                                                             */
/* ─────────────────────────────────────────────────────────────────────── */

function LibraryCard({ item, onClick }: { item: LibraryItem; onClick: () => void }) {
  const cat = getCategoryDef(item.category);
  const Icon = cat.icon;

  return (
    <button
      onClick={onClick}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[color:var(--sn-dash-brand-border)] hover:shadow-lg"
    >
      {/* Bookmark indicator */}
      {item.bookmarked && (
        <div className="absolute right-4 top-4">
          <BookmarkCheck className="h-4 w-4" style={{ color: BRAND_TEXT }} />
        </div>
      )}

      {/* Category chip */}
      <div className="mb-3 flex items-center gap-2">
        <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', cat.bg)}>
          <Icon className={cn('h-3.5 w-3.5', cat.text)} />
        </div>
        <span className={cn('text-[10px] font-bold uppercase tracking-wider', cat.text)}>
          {cat.short}
        </span>
      </div>

      {/* Title */}
      <h3 className="text-base font-bold text-foreground line-clamp-2">{item.title}</h3>

      {/* Preview */}
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground line-clamp-3">
        {item.preview}
      </p>

      {/* Tags */}
      {item.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {item.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              {tag}
            </span>
          ))}
          {item.tags.length > 3 && (
            <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              +{item.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 truncate">
          <Clock className="h-3 w-3 shrink-0" />
          <span className="truncate">{item.updatedAt}</span>
        </div>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: BRAND_TEXT }} />
      </div>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Empty state                                                              */
/* ─────────────────────────────────────────────────────────────────────── */

function EmptyState({
  category,
  hasQuery,
  bookmarkedOnly,
  onClearQuery,
  onClearBookmark,
}: {
  category: CategoryDef;
  hasQuery: boolean;
  bookmarkedOnly: boolean;
  onClearQuery: () => void;
  onClearBookmark: () => void;
}) {
  const Icon = category.icon;

  // Different message depending on why it's empty
  const isFiltered = hasQuery || bookmarkedOnly;

  if (isFiltered) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-8 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/60">
          <Search className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-foreground">No matches</h3>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
          {hasQuery
            ? "We couldn't find anything matching your search. Try different keywords or clear your filters."
            : "You haven't bookmarked anything in this category yet."}
        </p>
        <div className="mt-5 flex items-center gap-2">
          {hasQuery && (
            <button
              onClick={onClearQuery}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60"
            >
              <X className="h-3 w-3" /> Clear search
            </button>
          )}
          {bookmarkedOnly && (
            <button
              onClick={onClearBookmark}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60"
            >
              <Bookmark className="h-3 w-3" /> Show all
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-8 py-16 text-center">
      <div className={cn('flex h-16 w-16 items-center justify-center rounded-2xl', category.bg)}>
        <Icon className={cn('h-7 w-7', category.text)} />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">
        Your {category.label.toLowerCase()} will live here
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        {category.emptyHint || 'Resources will populate here as you complete modules and your manager adds new content.'}
      </p>

      {category.slug === 'my-notes' && (
        <button
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md"
          style={{ backgroundColor: BRAND_BLUE }}
          onClick={() => console.log('TODO: open new note dialog')}
        >
          <Plus className="h-3.5 w-3.5" />
          Create your first note
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Detail panel (slide-in)                                                  */
/* ─────────────────────────────────────────────────────────────────────── */

function DetailPanel({ item, onClose }: { item: LibraryItem; onClose: () => void }) {
  const cat = getCategoryDef(item.category);
  const Icon = cat.icon;
  const [bookmarked, setBookmarked] = useState(item.bookmarked);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.warn('Clipboard not available');
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
        style={{ animation: 'fade-in 0.2s ease' }}
      />

      {/* Panel */}
      <aside
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-2xl"
        style={{ animation: 'slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}
        role="dialog"
        aria-modal="true"
      >
        <style>{`
          @keyframes slide-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
          @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        `}</style>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', cat.bg)}>
              <Icon className={cn('h-5 w-5', cat.text)} />
            </div>
            <div className="min-w-0">
              <span className={cn('text-[10px] font-bold uppercase tracking-wider', cat.text)}>
                {cat.short}
              </span>
              <h2 className="text-lg font-bold text-foreground line-clamp-2">{item.title}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action bar */}
        <div className="flex items-center gap-2 border-b border-border px-6 py-3">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60"
          >
            <Copy className="h-3 w-3" />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={() => setBookmarked((b) => !b)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
              bookmarked
                ? 'border-[color:var(--sn-dash-brand-border)]'
                : 'border-border bg-card text-foreground hover:bg-muted/60',
            )}
            style={bookmarked ? { backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT } : undefined}
          >
            {bookmarked ? <BookmarkCheck className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
            {bookmarked ? 'Saved' : 'Save'}
          </button>
          {item.category === 'my-notes' && (
            <button className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60">
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          )}
          <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {item.updatedAt}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {/* Source attribution */}
              {item.source && (
            <div className="mb-5 flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">From</span>
              <span className="text-xs font-semibold text-foreground">{item.source.label}</span>
              {item.source.href ? (
                <a
                  href={item.source.href}
                  className="ml-auto inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: BRAND_TEXT }}
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          )}

          {/* Body content */}
          <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {item.body}
          </div>

          {/* Tags */}
          {item.tags.length > 0 && (
            <div className="mt-6 border-t border-border pt-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tags</p>
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}