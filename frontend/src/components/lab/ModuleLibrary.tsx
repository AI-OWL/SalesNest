'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowSquareOut,
  BookOpen,
  Check,
  DotsThreeVertical,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import { ArrowUpDown } from 'lucide-react';
import type { LabModule, ModuleStatus, ModuleTrack } from '@/lib/types/lab';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ModuleRowExpandedPanel } from '@/components/lab/ModuleRowExpanded';
import { formatRelativeShort } from '@/components/lab/formatRelative';
import { useLabUiStore } from '@/store/labUiStore';

type SortKey = 'title' | 'avgScore' | 'lastUpdatedAt';
type SortDir = 'asc' | 'desc';

const TRACK_LABEL: Record<ModuleTrack, string> = {
  new_hire: 'New hire',
  experienced: 'Experienced',
  custom: 'Custom',
};

function StatusPill({ status }: { status: ModuleStatus }) {
  const cfg =
    status === 'live'
      ? { label: 'Live', dot: 'bg-[var(--lab-grn)]', border: 'border-[var(--lab-grn)]/40', text: 'text-[var(--lab-grn)]', pulse: true }
      : status === 'draft'
        ? { label: 'Draft', dot: 'bg-[var(--lab-piv)]', border: 'border-[var(--pivot-border)]', text: 'text-[var(--lab-piv)]', pulse: false }
        : status === 'in_review'
          ? {
              label: 'In review',
              dot: 'bg-[var(--lab-inf)]',
              border: 'border-[var(--info-border)]',
              text: 'text-[var(--lab-inf)]',
              pulse: false,
            }
          : { label: 'Archived', dot: 'bg-muted-foreground', border: 'border-border', text: 'text-muted-foreground', pulse: false };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold',
        cfg.border,
        cfg.text,
      )}
    >
      <span className={cn('relative h-1.5 w-1.5 rounded-full', cfg.dot, cfg.pulse && 'animate-pulse')} />
      {cfg.label}
    </span>
  );
}

function completionColor(pct: number) {
  if (pct >= 100) return 'var(--lab-grn)';
  if (pct >= 50) return 'var(--lab-inf)';
  return 'var(--lab-piv)';
}

function scoreColor(score: number) {
  if (score >= 80) return 'var(--lab-sig)';
  if (score >= 60) return 'var(--foreground)';
  return 'var(--lab-piv)';
}

export function ModuleLibrary({ modules }: { modules: LabModule[] }) {
  const { topTab } = useLabUiStore();
  const [filter, setFilter] = useState<'all' | ModuleStatus>('all');
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('lastUpdatedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [visibleChunks, setVisibleChunks] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [mobileModule, setMobileModule] = useState<LabModule | null>(null);
  const pageSize = 10;

  const filtered = useMemo(() => {
    let rows = [...modules];
    if (topTab === 'drafts') rows = rows.filter((m) => m.status === 'draft');
    if (topTab === 'tracks') {
      /* show all for library; tracks tab is workspace-level filter — still list grouped implicitly */
    }
    if (filter !== 'all') rows = rows.filter((m) => m.status === filter);
    const qq = q.trim().toLowerCase();
    if (qq) rows = rows.filter((m) => m.title.toLowerCase().includes(qq));
    rows.sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortKey === 'avgScore') {
        const av = a.avgScore ?? -1;
        const bv = b.avgScore ?? -1;
        return (av - bv) * dir;
      }
      return (new Date(a.lastUpdatedAt).getTime() - new Date(b.lastUpdatedAt).getTime()) * dir;
    });
    return rows;
  }, [modules, topTab, filter, q, sortKey, sortDir]);

  useEffect(() => {
    setVisibleChunks(1);
  }, [topTab, filter, q, sortKey, sortDir]);

  const visibleCount = visibleChunks * pageSize;
  const pageRows = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(k);
      setSortDir(k === 'title' ? 'asc' : 'desc');
    }
  };

  return (
    <section
      className="overflow-hidden rounded-[13px] border"
      style={{ background: 'var(--bg-1)', borderColor: 'var(--lab-bdr-1)' }}
    >
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--lab-sig)]">Module library</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-foreground">All modules</h2>
            <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
              {filtered.length}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'live', 'draft', 'in_review'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f);
                }}
                className={cn(
                  'min-h-9 rounded-full border px-3 text-[11px] font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                  filter === f ? 'border-[var(--lab-sig-border)] bg-[var(--lab-sig-10)] text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {f === 'all' ? 'All' : f === 'live' ? 'Live' : f === 'draft' ? 'Draft' : 'In review'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
              }}
              placeholder="Search"
              className="h-11 w-full min-w-0 sm:h-9 sm:w-[150px]"
              aria-label="Search modules"
            />
            <Button type="button" size="icon" variant="outline" className="h-11 w-11 shrink-0 sm:h-9 sm:w-9" asChild>
              <a href="/sessions" aria-label="Open sessions in new tab" target="_blank" rel="noreferrer">
                <ArrowSquareOut className="h-5 w-5" aria-hidden />
              </a>
            </Button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 px-4 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card">
            <BookOpen className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
          <p className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">No modules yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Build your first module to start training your team.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button asChild className="min-h-11 font-semibold" style={{ background: 'var(--lab-sig)', color: '#fff' }}>
              <Link href="/hatch/admin/course/create?mode=dna">Generate from Company DNA →</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11 font-semibold">
              <Link href="/hatch/admin/course/create?mode=wizard">Start with AI wizard →</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr
                className="sticky top-0 z-10 border-b border-border text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
                style={{ background: 'var(--bg-1)' }}
              >
                <th className="px-[18px] py-2.5 lg:w-[28%]">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-1 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]"
                    onClick={() => toggleSort('title')}
                  >
                    Module
                    <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden />
                  </button>
                </th>
                <th className="px-[18px] py-2.5">Status</th>
                <th className="hidden px-[18px] py-2.5 md:table-cell lg:table-cell">Completion</th>
                <th className="hidden px-[18px] py-2.5 lg:table-cell">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-1 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]"
                    onClick={() => toggleSort('avgScore')}
                  >
                    Avg score
                    <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden />
                  </button>
                </th>
                <th className="hidden px-[18px] py-2.5 lg:table-cell">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-1 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]"
                    onClick={() => toggleSort('lastUpdatedAt')}
                  >
                    Last updated
                    <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden />
                  </button>
                </th>
                <th className="w-[88px] px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((m) => (
                <Fragment key={m.id}>
                  <tr
                    className={cn(
                      'cursor-pointer border-b border-border/70 transition-colors last:border-b-0',
                      'hover:bg-muted/30',
                    )}
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
                        setMobileModule(m);
                        return;
                      }
                      setExpanded((e) => (e === m.id ? null : m.id));
                    }}
                  >
                    <td className="px-[18px] py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{
                            background:
                              m.track === 'new_hire'
                                ? 'var(--lab-rose)'
                                : m.track === 'experienced'
                                  ? 'var(--lab-piv)'
                                  : 'var(--lab-sig)',
                          }}
                        >
                          {m.title.slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-foreground">{m.title}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {TRACK_LABEL[m.track]} · {m.sectionCount} sections · {m.estimatedMins} min
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-[18px] py-3">
                      <StatusPill status={m.status} />
                    </td>
                    <td className="hidden px-[18px] py-3 md:table-cell lg:table-cell">
                      <div className="w-[100px] max-w-full">
                        <div className="h-1 w-[70px] max-w-full rounded-full bg-muted">
                          <div
                            className="h-1 rounded-full"
                            style={{ width: `${Math.min(100, m.completionPct)}%`, background: completionColor(m.completionPct) }}
                          />
                        </div>
                        <p className="mt-1 text-[10px] font-semibold text-muted-foreground">
                          {m.completionPct >= 100 ? 'Complete' : `${m.completionPct}% built`}
                        </p>
                      </div>
                    </td>
                    <td className="hidden px-[18px] py-3 lg:table-cell">
                      {m.avgScore == null ? (
                        <div>
                          <span className="text-sm font-semibold text-muted-foreground">—</span>
                          <p className="text-[10px] text-muted-foreground">No sessions yet</p>
                        </div>
                      ) : (
                        <span className="text-sm font-bold tabular-nums" style={{ color: scoreColor(m.avgScore) }}>
                          {m.avgScore}
                        </span>
                      )}
                    </td>
                    <td className="hidden px-[18px] py-3 text-sm text-muted-foreground lg:table-cell">
                      {formatRelativeShort(m.lastUpdatedAt)}
                    </td>
                    <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        {m.status === 'draft' || m.status === 'in_review' ? (
                          <Button size="icon" variant="ghost" className="h-11 w-11 sm:h-9 sm:w-9" asChild>
                            <Link href={`/hatch/admin/course/modules/${m.id}`} aria-label="Edit module">
                              <PencilSimple className="h-5 w-5" />
                            </Link>
                          </Button>
                        ) : null}
                        {m.status === 'in_review' ? (
                          <Button size="icon" variant="ghost" className="h-11 w-11 text-[var(--lab-grn)] sm:h-9 sm:w-9" asChild>
                            <Link href={`/hatch/admin/course/modules/${m.id}`} aria-label="Publish checklist">
                              <Check className="h-5 w-5" weight="bold" />
                            </Link>
                          </Button>
                        ) : null}
                        {m.status === 'live' ? (
                          <Button size="icon" variant="ghost" className="h-11 w-11 sm:h-9 sm:w-9" asChild>
                            <Link href="/sessions" aria-label="View sessions">
                              <ArrowSquareOut className="h-5 w-5" />
                            </Link>
                          </Button>
                        ) : null}
                        {m.status === 'archived' ? (
                          <>
                            <Button size="sm" variant="outline" className="h-11 min-w-0 px-2 text-xs sm:h-9" type="button">
                              Restore
                            </Button>
                            <Button size="icon" variant="ghost" className="h-11 w-11 sm:h-9 sm:w-9" type="button" aria-label="Delete">
                              <Trash className="h-5 w-5" />
                            </Button>
                          </>
                        ) : null}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" size="icon" variant="ghost" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="More actions">
                              <DotsThreeVertical className="h-5 w-5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem asChild>
                              <Link href={`/hatch/admin/preview/${m.id}`}>View module</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href={`/hatch/admin/course/modules/${m.id}`}>Edit module</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => {}}>Duplicate</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => {}}>Assign to track</DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href="/sessions">View sessions</Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {}}>Archive</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => {}}>
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                  <AnimatePresence initial={false}>
                    {expanded === m.id ? (
                      <tr key={`${m.id}-exp`} className="border-b border-border/70">
                        <td colSpan={6} className="p-0">
                          <ModuleRowExpandedPanel module={m} />
                        </td>
                      </tr>
                    ) : null}
                  </AnimatePresence>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && hasMore ? (
        <div className="border-t border-border p-4 text-center">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setVisibleChunks((c) => c + 1)}>
            Load more
          </Button>
        </div>
      ) : null}

      <Dialog open={Boolean(mobileModule)} onOpenChange={(o) => !o && setMobileModule(null)}>
        <DialogContent className="max-h-[90vh] w-[min(96vw,520px)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-left">{mobileModule?.title}</DialogTitle>
          </DialogHeader>
          {mobileModule ? <ModuleRowExpandedPanel module={mobileModule} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
