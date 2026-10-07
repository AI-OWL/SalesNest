'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ListChecks, MessageSquare, PanelRightClose, PanelRightOpen, Plus, Search } from 'lucide-react';
import {
  RAIL_COLLAPSE_AT,
  RAIL_DEFAULT_WIDTH,
  clampRailWidth,
  railMaxWidth,
} from '@/features/open-house/desk/rail';
import { cn } from '@/lib/utils';

export type SidebarView = 'chats' | 'details';

const WIDTH_KEY = 'sn-practice-desk-rail-width';

function useIsDesktop() {
  const [desktop, setDesktop] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const sync = () => setDesktop(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return desktop;
}

/**
 * Right-hand desk sidebar. Desktop: drag the inner edge to resize, drag past the minimum to
 * collapse to an icon strip. Mobile: a drawer over the page.
 */
export function DeskSidebar({
  open,
  onOpenChange,
  view,
  onView,
  detailsAvailable,
  onNewChat,
  onSearch,
  title,
  details,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: SidebarView;
  onView: (view: SidebarView) => void;
  detailsAvailable: boolean;
  onNewChat: () => void;
  onSearch: () => void;
  title: string;
  details: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const [width, setWidth] = useState(RAIL_DEFAULT_WIDTH);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; startWidth: number; raw: number } | null>(null);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(WIDTH_KEY));
    if (saved) setWidth(clampRailWidth(saved, window.innerWidth));
    const onResize = () => setWidth((current) => clampRailWidth(current, window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const commitWidth = useCallback((next: number) => {
    const clamped = clampRailWidth(next, window.innerWidth);
    setWidth(clamped);
    window.localStorage.setItem(WIDTH_KEY, String(clamped));
  }, []);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: width, raw: width };
    setDragging(true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const raw = drag.current.startWidth + (drag.current.startX - event.clientX);
    drag.current.raw = raw;
    setWidth(Math.min(railMaxWidth(window.innerWidth), Math.max(RAIL_COLLAPSE_AT - 40, raw)));
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    const { raw, startWidth } = drag.current;
    drag.current = null;
    setDragging(false);
    if (raw < RAIL_COLLAPSE_AT) {
      setWidth(startWidth);
      onOpenChange(false);
      return;
    }
    commitWidth(raw);
  }

  function onHandleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 48 : 16;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      commitWidth(width + step);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (width - step < RAIL_COLLAPSE_AT + 60) onOpenChange(false);
      else commitWidth(width - step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      commitWidth(RAIL_DEFAULT_WIDTH);
    }
  }

  if (!open) {
    if (!desktop) return null;
    return (
      <nav
        aria-label="Practice desk sidebar"
        className="flex w-[52px] shrink-0 flex-col items-center gap-1 border-l border-[color:var(--line)] bg-[var(--s1)] py-3"
      >
        <StripButton label="Open sidebar" onClick={() => onOpenChange(true)}>
          <PanelRightOpen className="h-[18px] w-[18px]" />
        </StripButton>
        <StripButton label="New chat" onClick={onNewChat}>
          <Plus className="h-[18px] w-[18px]" />
        </StripButton>
        <StripButton
          label="Search chats"
          onClick={() => {
            onView('chats');
            onOpenChange(true);
            onSearch();
          }}
        >
          <Search className="h-[18px] w-[18px]" />
        </StripButton>
        <StripButton
          label="Chats"
          onClick={() => {
            onView('chats');
            onOpenChange(true);
          }}
        >
          <MessageSquare className="h-[18px] w-[18px]" />
        </StripButton>
        <StripButton
          label="Details"
          disabled={!detailsAvailable}
          onClick={() => {
            onView('details');
            onOpenChange(true);
          }}
        >
          <ListChecks className="h-[18px] w-[18px]" />
        </StripButton>
      </nav>
    );
  }

  return (
    <>
      {!desktop ? (
        <button
          type="button"
          aria-label="Close sidebar"
          className="absolute inset-0 z-20 bg-black/40"
          onClick={() => onOpenChange(false)}
        />
      ) : null}
      <aside
        aria-label="Practice desk sidebar"
        style={desktop ? { width } : undefined}
        className={cn(
          'flex shrink-0 flex-col bg-[var(--s1)]',
          desktop
            ? 'relative border-l border-[color:var(--line)]'
            : 'absolute inset-y-0 right-0 z-30 w-[min(100%,22rem)] shadow-2xl',
          dragging && 'select-none',
        )}
      >
        {desktop ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            aria-valuenow={width}
            aria-valuemin={RAIL_COLLAPSE_AT}
            tabIndex={0}
            title="Drag to resize. Double-click to reset."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => commitWidth(RAIL_DEFAULT_WIDTH)}
            onKeyDown={onHandleKey}
            className="group/handle absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize outline-none"
          >
            <span
              className={cn(
                'absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors',
                dragging
                  ? 'bg-[var(--blue)]'
                  : 'bg-transparent group-hover/handle:bg-[color:color-mix(in_oklab,var(--blue)_60%,transparent)] group-focus-visible/handle:bg-[var(--blue)]',
              )}
            />
          </div>
        ) : null}

        <div className="flex h-14 shrink-0 items-center gap-1 pl-4 pr-2">
          <p className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">{title}</p>
          <HeaderButton
            label="Search chats"
            onClick={() => {
              onView('chats');
              onSearch();
            }}
          >
            <Search className="h-4 w-4" />
          </HeaderButton>
          <HeaderButton label="Collapse sidebar" onClick={() => onOpenChange(false)}>
            <PanelRightClose className="h-4 w-4" />
          </HeaderButton>
        </div>

        <div className="shrink-0 px-3 pb-3">
          <div role="tablist" aria-label="Sidebar view" className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg)] p-1">
            <ViewTab selected={view === 'chats'} onClick={() => onView('chats')} icon={<MessageSquare className="h-4 w-4" />}>
              Chats
            </ViewTab>
            <ViewTab
              selected={view === 'details'}
              disabled={!detailsAvailable}
              onClick={() => onView('details')}
              icon={<ListChecks className="h-4 w-4" />}
            >
              Details
            </ViewTab>
          </div>
        </div>

        <div className={cn('flex min-h-0 flex-1 flex-col', view !== 'chats' && 'hidden')}>{children}</div>
        <div className={cn('flex min-h-0 flex-1 flex-col', view !== 'details' && 'hidden')}>{details}</div>

        {footer}
      </aside>
    </>
  );
}

function ViewTab({
  selected,
  disabled,
  onClick,
  icon,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      disabled={disabled}
      title={disabled ? 'Open a chat to see its details' : undefined}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center justify-center gap-2 rounded-lg text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        selected
          ? 'bg-[var(--s1)] font-medium text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line)]'
          : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] hover:text-[color:var(--t1)]"
    >
      {children}
    </button>
  );
}

function StripButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] hover:text-[color:var(--t1)] disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}
