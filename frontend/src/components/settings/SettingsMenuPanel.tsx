'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/store/authStore';
import {
  SETTINGS_MENU_SECTIONS,
  type TabId,
} from '@/components/settings/settings-menu-config';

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
}

export function SettingsMenuPanel({
  activeTab,
  onSelectTab,
  onClose,
  className,
}: SettingsMenuPanelProps) {
  const { signOut } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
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
    onClose();
  };

  const q = searchQuery.trim().toLowerCase();
  const rowMatches = (label: string) => !q || label.toLowerCase().includes(q);

  const filteredSections = SETTINGS_MENU_SECTIONS.map((section) => ({
    ...section,
    rows: section.rows.filter((row) => rowMatches(row.label)),
  })).filter((s) => s.rows.length > 0);

  const emptySearch = q && filteredSections.length === 0;

  return (
    <div className={cn('flex flex-col max-h-[min(85vh,520px)]', className)}>
      <div className="shrink-0 border-b border-border px-3 pt-3 pb-2.5">
        <h2 className="text-center text-base font-bold tracking-tight text-foreground">Settings</h2>
      </div>

      <div className="relative px-2 pt-2 pb-1.5 shrink-0">
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search settings..."
          className="pl-9 h-9 text-sm rounded-lg border-border bg-background"
        />
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-1.5 pb-2">
        {emptySearch ? (
          <p className="text-sm text-muted-foreground text-center py-8 px-2">
            No settings match &quot;{searchQuery}&quot;
          </p>
        ) : (
          filteredSections.map((section, si) => (
            <div key={si}>
              {si > 0 && <div className="my-1.5 h-px bg-border" role="separator" />}
              <div className="space-y-0.5">
                {section.rows.map((row, ri) => {
                  const key = `${si}-${ri}-${row.kind}-${'id' in row ? row.id : 'href' in row ? row.href : row.label}`;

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

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onClose();
                        signOut('/auth/login');
                      }}
                      className={rowClasses(false, { destructive: true })}
                    >
                      <row.icon className="h-4 w-4 shrink-0" aria-hidden />
                      <span className="flex-1 truncate text-left">{row.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </nav>
    </div>
  );
}
