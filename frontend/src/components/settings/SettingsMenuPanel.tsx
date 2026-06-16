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
    'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left',
    opts?.destructive
      ? 'text-destructive hover:bg-destructive/10'
      : active
        ? 'bg-muted text-foreground'
        : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'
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
    <div className={cn('flex flex-col min-h-0 max-h-full flex-1', className)}>
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-1 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={leaveSettings}
          aria-label="Back to app"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="min-w-0 flex-1 pr-2 text-base font-bold tracking-tight text-foreground">
          Settings
        </h2>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-1.5 pb-2">
        {filteredSections.map((section, si) => (
            <div key={si}>
              {si > 0 && <div className="my-1.5 h-px bg-border" role="separator" />}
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
                        <row.icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                        <span className="flex-1 truncate text-left">{row.label}</span>
                        {showBadge && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground uppercase tracking-wide shrink-0">
                            {row.badge}
                          </span>
                        )}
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
                        <row.icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                        <span className="flex-1 truncate">{row.label}</span>
                        {row.trailing === 'chevron' && (
                          <ChevronRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
                        )}
                      </Link>
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          ))
        }
      </nav>
    </div>
  );
}
