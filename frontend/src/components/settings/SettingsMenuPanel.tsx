'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  SETTINGS_MENU_SECTIONS,
  filterSettingsMenuSectionsForRole,
  type TabId,
} from '@/components/settings/settings-menu-config';
import { useAuthStore } from '@/store/authStore';

function rowClasses(active: boolean, opts?: { destructive?: boolean }) {
  return cn(
    'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sn-sm font-medium transition-colors',
    opts?.destructive
      ? 'text-[color:var(--r)] hover:bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))]'
      : active
        ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)]'
        : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  );
}

const VISITED_KEY = 'sn-settings-visited';

export interface SettingsMenuPanelProps {
  /** Current settings tab when on `/settings`; omit or null when not on settings (no row highlighted). */
  activeTab: TabId | null;
  onSelectTab: (tab: TabId) => void;
  onClose: () => void;
  className?: string;
  /** When false (e.g. settings modal), switching tabs does not call `onClose`. Default true. */
  closeOnTabSelect?: boolean;
  /** If set, back arrow calls this instead of browser back / home. */
  onLeave?: () => void;
}

export function SettingsMenuPanel({
  activeTab,
  onSelectTab,
  onClose,
  className,
  closeOnTabSelect = true,
  onLeave,
}: SettingsMenuPanelProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);

  const leaveSettings = () => {
    if (onLeave) {
      onLeave();
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/home');
    }
  };
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(VISITED_KEY);
      return new Set(stored ? JSON.parse(stored) : []);
    } catch {
      return new Set();
    }
  });

  const persistVisited = useCallback((next: Set<string>) => {
    try {
      localStorage.setItem(VISITED_KEY, JSON.stringify([...next]));
    } catch {
      /* ignore */
    }
  }, []);

  const handleTab = (tab: TabId) => {
    setVisitedTabs((prev) => {
      const next = new Set(prev);
      next.add(tab);
      persistVisited(next);
      return next;
    });
    onSelectTab(tab);
    if (closeOnTabSelect) onClose();
  };

  const q = '';
  const rowMatches = (label: string) => !q || label.toLowerCase().includes(q);

  const filteredSections = filterSettingsMenuSectionsForRole(
    SETTINGS_MENU_SECTIONS.map((section) => ({
      ...section,
      rows: section.rows.filter((row) => rowMatches(row.label)),
    })).filter((s) => s.rows.length > 0),
    role,
  );

  return (
    <div className={cn('flex min-h-0 max-h-full flex-1 flex-col', className)}>
      <div className="flex shrink-0 items-center gap-1 border-b border-[color:var(--line2)] px-1 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          onClick={leaveSettings}
          aria-label="Back to app"
        >
          <ArrowLeft className="size-4" />
        </Button>
        <h2 className="min-w-0 flex-1 pr-2 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          Settings
        </h2>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2">
        {filteredSections.map((section, si) => (
          <div key={si}>
            {si > 0 ? <div className="my-2 h-px bg-[color:var(--line2)]" role="separator" /> : null}
            <div className="space-y-0.5">
              {section.rows.map((row, ri) => {
                const key =
                  row.kind === 'tab'
                    ? `${si}-${ri}-tab-${row.id}`
                    : `${si}-${ri}-link-${row.href}`;

                if (row.kind === 'tab') {
                  const isActive = activeTab !== null && activeTab === row.id;
                  const showBadge = row.badge && !visitedTabs.has(row.id);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleTab(row.id)}
                      className={rowClasses(isActive)}
                    >
                      <row.icon className="size-4 shrink-0 opacity-80" aria-hidden />
                      <span className="flex-1 truncate text-left">{row.label}</span>
                      {showBadge ? (
                        <span className="shrink-0 rounded-full bg-[color:var(--blue)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                          {row.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                }

                if (row.kind === 'link') {
                  return (
                    <Link
                      key={key}
                      href={row.href}
                      onClick={() => onClose()}
                      className={cn(rowClasses(false), 'no-underline')}
                    >
                      <row.icon className="size-4 shrink-0 opacity-80" aria-hidden />
                      <span className="flex-1 truncate">{row.label}</span>
                      {row.trailing === 'chevron' ? (
                        <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                      ) : null}
                    </Link>
                  );
                }

                return null;
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}
