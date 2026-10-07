'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronDown, MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

type Point = { x: number; y: number };

/** One menu per row, opened from the hover kebab or a right-click at the cursor. */
export function useRowMenu() {
  const rowRef = useRef<HTMLDivElement>(null);
  const kebabRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [point, setPoint] = useState<Point | null>(null);

  function onContextMenu(event: MouseEvent) {
    event.preventDefault();
    const rect = rowRef.current?.getBoundingClientRect();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    setPoint(rect && !fromKeyboard ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null);
    setOpen(true);
  }

  function onKebab(event: MouseEvent) {
    event.stopPropagation();
    setPoint(null);
    setOpen((current) => !current);
  }

  return { rowRef, kebabRef, open, setOpen, point, onContextMenu, onKebab };
}

export type RowMenuState = ReturnType<typeof useRowMenu>;

export function RowMenu({ menu, children }: { menu: RowMenuState; children: ReactNode }) {
  return (
    <DropdownMenu open={menu.open} onOpenChange={menu.setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none absolute h-0 w-0"
          style={menu.point ? { left: menu.point.x, top: menu.point.y } : { right: 14, top: '100%' }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={menu.point ? 'start' : 'end'}
        className="w-52 text-[13px]"
        onPointerDownOutside={(event) => {
          if (menu.kebabRef.current?.contains(event.target as Node)) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RowKebab({ menu, label }: { menu: RowMenuState; label: string }) {
  return (
    <button
      ref={menu.kebabRef}
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={menu.open}
      title={label}
      onClick={menu.onKebab}
      className={cn(
        'absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[color:var(--t3)] transition-opacity hover:bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] hover:text-[color:var(--t1)] focus-visible:opacity-100',
        menu.open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100',
      )}
    >
      <MoreHorizontal className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** Enter or blur saves, Escape cancels. Empty names are treated as a cancel. */
export function InlineRename({
  value,
  label,
  onCommit,
  onCancel,
  className,
}: {
  value: string;
  label: string;
  onCommit: (next: string) => void;
  onCancel: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);
  const done = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function finish(save: boolean) {
    if (done.current) return;
    done.current = true;
    const next = draft.trim();
    if (save && next && next !== value) onCommit(next);
    else onCancel();
  }

  return (
    <input
      ref={ref}
      value={draft}
      aria-label={label}
      onChange={(event) => setDraft(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          finish(true);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
      className={cn(
        'h-7 min-w-0 flex-1 rounded-md bg-[var(--bg)] px-1.5 text-sm text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--blue)]',
        className,
      )}
    />
  );
}

/** Section heading. Pass `open`/`onToggle` to make it collapsible like Claude's "Chats ⌄". */
export function RailSectionLabel({
  icon,
  action,
  open,
  onToggle,
  children,
}: {
  icon?: ReactNode;
  action?: ReactNode;
  open?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const text = (
    <>
      {icon}
      {children}
      {onToggle ? (
        <ChevronDown
          className={cn('h-3.5 w-3.5 transition-transform duration-150', !open && '-rotate-90')}
          aria-hidden
        />
      ) : null}
    </>
  );
  return (
    <div className="group/label flex h-8 items-center justify-between pl-2 pr-1">
      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex items-center gap-1.5 rounded-md text-[13px] text-[color:var(--t3)] outline-none hover:text-[color:var(--t1)] focus-visible:ring-1 focus-visible:ring-[color:var(--blue)]"
        >
          {text}
        </button>
      ) : (
        <p className="flex items-center gap-1.5 text-[13px] text-[color:var(--t3)]">{text}</p>
      )}
      {action}
    </div>
  );
}

export function RailEmpty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1.5 text-xs leading-relaxed text-[color:var(--t3)]">{children}</p>;
}

export function RailIconButton({
  label,
  onClick,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] hover:text-[color:var(--t1)]',
        className,
      )}
    >
      {children}
    </button>
  );
}

export const ROW_BASE =
  'group relative flex h-9 items-center rounded-lg text-sm transition-colors';
export const ROW_HOVER = 'hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)]';
export const ROW_ACTIVE = 'bg-[color:color-mix(in_oklab,var(--t1)_9%,transparent)]';
export const DRAG_TYPE = 'application/x-practice-desk-chat';
