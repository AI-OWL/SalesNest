'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, UploadSimple } from '@phosphor-icons/react';
import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthStore } from '@/store/authStore';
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
  const { role } = useAuthStore();
  const appHome = defaultAppHomeForRole(role);
  const { topTab, setTopTab } = useLabUiStore();

  const tabBar = (
    <div
      className="inline-flex rounded-xl border border-border bg-muted/50 p-1"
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
              'relative min-h-[44px] rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:min-h-0',
              active
                ? 'bg-background text-foreground shadow-sm ring-1 ring-border'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <span className="flex items-center gap-1.5">
              {t.label}
              {t.badge === 'drafts' && draftCount > 0 ? (
                <span className="rounded-full border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-primary">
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
    <header className="flex flex-col gap-4 border-b border-border pb-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
          <Link
            href="/dashboard"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Back to Command Center"
          >
            <ArrowLeft className="h-5 w-5" weight="bold" aria-hidden />
          </Link>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">The Lab</p>
            <h1 className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-foreground md:text-2xl">
              Module workspace
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-snug text-muted-foreground">
              Build, manage, and publish training modules , your content powers the Hatch coach.
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">{workspace.name}</span>
              <span className="mx-1.5 text-border">·</span>
              {workspace.industry}
            </p>
            <nav className="mt-2 text-[11px]" aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href={appHome} className="font-medium text-muted-foreground hover:text-foreground">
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
                      router.replace(t.id === 'modules' ? '/library' : `/library?tab=${t.id}`, { scroll: false });
                    }}
                  >
                    {t.label}
                    {t.badge === 'drafts' && stats.draftCount > 0 ? ` (${stats.draftCount})` : ''}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button type="button" variant="outline" className="h-11 gap-2 px-3 text-[13px] font-semibold" onClick={() => onNewModule('import')}>
              <UploadSimple className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">Import</span>
            </Button>
            <Button type="button" className="h-11 gap-2 px-3 font-semibold shadow-[var(--shd-xs)]" onClick={() => onNewModule('default')}>
              <Plus className="h-5 w-5" weight="bold" aria-hidden />
              <span className="hidden sm:inline">+ New module</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="md:hidden">{tabBar}</div>
    </header>
  );
}
