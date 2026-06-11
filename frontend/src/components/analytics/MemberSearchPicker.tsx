'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Search, User, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';

export type MemberOption = {
  userId: string;
  name: string;
  teamLabel?: string;
  progressPercent: number;
};

type Props = {
  members: MemberOption[];
  selectedId: string | null;
  onSelect: (userId: string | null) => void;
  onMemberPrefetch?: (userId: string) => void;
  loading?: boolean;
  loadError?: string | null;
  className?: string;
  onboardingPhase?: WorkspaceOnboardingPhase;
  onboardingReady?: boolean;
  onboardingVariant?: 'default' | 'repProgress';
};

export function MemberSearchPicker({
  members,
  selectedId,
  onSelect,
  onMemberPrefetch,
  loading,
  loadError,
  className,
  onboardingPhase,
  onboardingReady = true,
  onboardingVariant = 'default',
}: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const selected = members.find((m) => m.userId === selectedId) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const hay = `${m.name} ${m.teamLabel ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [members, query]);

  const showPanel = focused && !loading && !loadError;
  const hasQuery = query.trim().length > 0;

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const clearSelection = () => {
    onSelect(null);
    setQuery('');
    inputRef.current?.focus();
  };

  const pickMember = (userId: string) => {
    onSelect(userId);
    setQuery('');
    setFocused(false);
    inputRef.current?.blur();
  };

  return (
    <div ref={rootRef} className={cn('relative w-full', className)}>
      <div
        className={cn(
          'relative rounded-[10px] border bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(16,24,40,0.06)] transition-[border-color,box-shadow]',
          focused
            ? 'border-[color:var(--blue)] shadow-[0_0_0_3px_var(--bt)]'
            : 'border-[color:var(--line2)]',
          loadError && 'border-[color:var(--r)]',
        )}
      >
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t2)]"
          aria-hidden
        />
        <input
          ref={inputRef}
          value={selected && !focused && !hasQuery ? selected.name : query}
          onChange={(e) => {
            if (selected) onSelect(null);
            setQuery(e.target.value);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (selected || hasQuery) {
                clearSelection();
              } else {
                setFocused(false);
                inputRef.current?.blur();
              }
            }
            if (e.key === 'Enter' && filtered.length === 1) {
              pickMember(filtered[0].userId);
            }
          }}
          placeholder={loading ? 'Loading your team…' : 'Search team members'}
          disabled={loading}
          className={cn(
            'h-10 w-full rounded-[10px] bg-transparent pl-10 text-[13px] font-medium text-[color:var(--t1)] outline-none',
            'placeholder:font-normal placeholder:text-[color:var(--t3)]',
            (selected && !focused && !hasQuery) || loading ? 'pr-10' : 'pr-3',
            'disabled:cursor-wait disabled:opacity-70',
          )}
          autoComplete="off"
          autoCorrect="off"
          aria-label="Search team members"
          aria-expanded={showPanel}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          role="combobox"
        />
        {loading ? (
          <Loader2
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-[color:var(--t3)]"
            aria-hidden
          />
        ) : selected && !focused && !hasQuery ? (
          <button
            type="button"
            onClick={clearSelection}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
            aria-label="Clear member selection"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {loadError ? (
        <p className="mt-1.5 text-[11px] text-[color:var(--r)]">{loadError}</p>
      ) : null}

      {showPanel ? (
        <div
          id={listboxId}
          role="listbox"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-full min-w-[18rem] overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_8px_24px_rgba(16,24,40,0.12)]"
        >
          <div className="max-h-[min(50vh,18rem)] overflow-y-auto overscroll-contain p-2 sn-scrollbar-none">
            {!hasQuery ? (
              <button
                type="button"
                role="option"
                aria-selected={!selectedId}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(null);
                  setQuery('');
                  setFocused(false);
                }}
                className={cn(
                  'mb-1 flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 text-left text-[13px] transition-colors',
                  !selectedId
                    ? 'bg-[color:var(--bt)] text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
                )}
              >
                <span className="font-semibold">Team overview</span>
                <span className="text-[11px] text-[color:var(--t3)]">All members</span>
              </button>
            ) : null}

            {filtered.map((member) => {
              const isSelected = selectedId === member.userId;
              return (
                <button
                  key={member.userId}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickMember(member.userId)}
                  onMouseEnter={() => onMemberPrefetch?.(member.userId)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                    isSelected
                      ? 'bg-[color:var(--bt)]'
                      : 'hover:bg-[color:var(--s4)]',
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s4)]">
                    <User className="size-4 text-[color:var(--t2)]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-[color:var(--t1)]">
                      {member.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[color:var(--t3)]">
                      {member.progressPercent}% complete
                      {member.teamLabel ? ` · ${member.teamLabel}` : ''}
                    </span>
                  </span>
                </button>
              );
            })}

            {members.length === 0 ? (
              <div className="px-3 py-5 text-center">
                <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
                  No team members in analytics yet.
                </p>
                {onboardingReady && onboardingPhase && onboardingPhase !== 'active' ? (
                  <WorkspaceOnboardingEmptyActions
                    phase={onboardingPhase}
                    loading={!onboardingReady}
                    variant={onboardingVariant}
                    assignHref="/library?tab=courses"
                    className="mt-3 justify-center"
                  />
                ) : !onboardingReady ? (
                  <WorkspaceOnboardingEmptyActions phase={null} loading className="mx-auto mt-3 justify-center" />
                ) : null}
              </div>
            ) : hasQuery && filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-[12px] text-[color:var(--t3)]">
                No members match &ldquo;{query.trim()}&rdquo;
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
