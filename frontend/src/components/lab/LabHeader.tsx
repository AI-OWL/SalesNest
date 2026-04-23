'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, UploadSimple } from '@phosphor-icons/react';
import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LabStats, LabWorkspaceMeta } from '@/lib/types/lab';
import { useLabUiStore, type LabTopTab } from '@/store/labUiStore';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type LabModalEntry = 'default' | 'import' | 'dna' | 'wizard' | 'upload';

type LabHeaderProps = {
  stats: LabStats;
  workspace: LabWorkspaceMeta;
  onNewModule: (entry: LabModalEntry) => void;
};

const TABS: { id: LabTopTab; label: string; badge?: 'drafts' }[] = [
  { id: 'modules', label: 'Modules' },
  { id: 'tracks', label: 'Tracks' },
  { id: 'drafts', label: 'Drafts', badge: 'drafts' },
];

export function LabHeader({ stats, workspace, onNewModule }: LabHeaderProps) {
  const router = useRouter();
  const { topTab, setTopTab } = useLabUiStore();

  const tabBar = (
    <div
      className="inline-flex rounded-xl p-1"
      style={{ background: 'var(--bg-2)', border: '1px solid var(--lab-bdr-1)' }}
      role="tablist"
      aria-label="Lab sections"
    >
      {TABS.map((t) => {
        const active = topTab === t.id;
        const draftCount = t.badge === 'drafts' ? stats.draftCount : 0;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              setTopTab(t.id);
              const q = t.id === 'modules' ? '' : `?tab=${t.id}`;
              router.replace(`/lab${q}`, { scroll: false });
            }}
            className={cn(
              'relative min-h-[44px] rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:ring-[var(--lab-sig)] md:min-h-0',
              active ? 'text-[var(--lab-t0)]' : 'text-[var(--lab-t3)] hover:text-[var(--lab-t0)]',
            )}
            style={
              active
                ? { background: 'var(--bg-3)', boxShadow: 'inset 0 0 0 1px var(--lab-sig-border)' }
                : undefined
            }
          >
            <span className="flex items-center gap-1.5">
              {t.label}
              {t.badge === 'drafts' && draftCount > 0 ? (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                  style={{
                    background: 'var(--lab-piv-10)',
                    color: 'var(--lab-piv)',
                    border: '1px solid var(--pivot-border)',
                  }}
                >
                  {draftCount}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <header className="flex flex-col gap-4 border-b border-border/60 pb-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
          <Link
            href="/dashboard"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:border-[var(--lab-sig-border)] hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]"
            aria-label="Back to Command Center"
          >
            <ArrowLeft className="h-5 w-5" weight="bold" aria-hidden />
          </Link>
          <div className="min-w-0">
            <p
              className="text-[10px] font-bold uppercase tracking-[0.18em]"
              style={{ color: 'var(--lab-sig)' }}
            >
              The Lab
            </p>
            <h1
              className="mt-1 font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight md:text-2xl"
              style={{ color: 'var(--lab-t0)' }}
            >
              Module workspace
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-snug" style={{ color: 'var(--lab-t3)' }}>
              Build, manage, and publish training modules — your content powers the AI coach.
            </p>
            <p className="mt-2 text-[11px]" style={{ color: 'var(--lab-t3)' }}>
              <span className="font-medium" style={{ color: 'var(--lab-t0)' }}>
                {workspace.name}
              </span>
              <span className="mx-1.5 opacity-50">·</span>
              {workspace.industry}
            </p>
            <nav className="mt-2 text-[11px]" aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href="/dashboard" className="font-medium text-muted-foreground hover:text-foreground">
                    SalesNest
                  </Link>
                </li>
                <li className="text-muted-foreground">/</li>
                <li className="font-semibold text-foreground">The Lab</li>
              </ol>
            </nav>
          </div>
        </div>

        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
          <div className="hidden md:block">{tabBar}</div>
          <div className="flex items-center justify-end gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-11 w-11 shrink-0 md:hidden"
                  aria-label="Lab sections"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {TABS.map((t) => (
                  <DropdownMenuItem
                    key={t.id}
                    onClick={() => {
                      setTopTab(t.id);
                      router.replace(t.id === 'modules' ? '/lab' : `/lab?tab=${t.id}`, { scroll: false });
                    }}
                  >
                    {t.label}
                    {t.badge === 'drafts' && stats.draftCount > 0 ? ` (${stats.draftCount})` : ''}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="ghost"
              className="h-11 gap-2 px-3 text-[13px] font-semibold"
              onClick={() => onNewModule('import')}
            >
              <UploadSimple className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">Import</span>
            </Button>
            <Button
              type="button"
              className="h-11 gap-2 px-3 font-semibold shadow-sm"
              style={{ background: 'var(--lab-sig)', color: '#fff' }}
              onClick={() => onNewModule('default')}
            >
              <Plus className="h-5 w-5" weight="bold" aria-hidden />
              <span className="hidden sm:inline">New module</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="md:hidden">{tabBar}</div>
    </header>
  );
}
