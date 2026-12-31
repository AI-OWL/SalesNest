'use client';

import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { UseQueryResult } from '@tanstack/react-query';
import { Inbox, Loader2, type LucideIcon } from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { CARD_HEAD, DIALOG_SHELL, DIALOG_TITLE, FOCUS_RING, InlineError, LINK_BTN, Pager, PRIMARY_BTN, QUIET_BTN, TEXT_LINK } from '@/components/overview/huddleUi';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { CoachingHeader, FilterChip, GREEN, INK, MUTED, NEUTRAL, Pill, SURFACE, TD, TH, callLength, callWhen, joined } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useTabbedModule } from './AdminTabs';
import { useAdminContext, useSaveSettings, useSettings } from './api';
import type { Option, Settings } from './types';

export { FOCUS_RING, FilterChip, INK, InlineError, LINK_BTN, MUTED, PRIMARY_BTN, QUIET_BTN, SURFACE, TD, TEXT_LINK, TH, callLength, callWhen, joined };

// --- formatting ---

export const num = (v: number | null | undefined, suffix = '') => (v == null ? '—' : `${v.toLocaleString()}${suffix}`);
export const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
export const human = (s: string | null | undefined) => {
  const t = (s ?? '').replace(/[_-]+/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : '—';
};
export const day = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—';
export const when = (iso: string | null | undefined) => (iso ? callWhen(iso) : '—');
export const lines = (s: string, max: number, len = 300) => s.split('\n').map((x) => x.trim().slice(0, len)).filter(Boolean).slice(0, max);
export const tags = (s: string) => [...new Set(s.split(',').map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 10);
export const labelOf = (opts: Option[] | undefined, id: string | null | undefined) => opts?.find((o) => o.id === id)?.label ?? human(id);

export const activityHref = (source: 'practice' | 'real', id: string, captured: boolean) =>
  source === 'real' && captured ? `/home/call-insights/${id}` : `/training/${id}/results`;

/** Reads and writes one query param, so links like ?new=1 can open a dialog. */
export function useParam(name: string): [string | null, (v: string | null) => void] {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const set = (v: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (v == null) next.delete(name);
    else next.set(name, v);
    const q = next.toString();
    router.replace(q ? `${path}?${q}` : path, { scroll: false });
  };
  return [params.get(name), set];
}

export const ToastContext = createContext<(message: string, type?: 'success' | 'error') => void>(() => {});
export const useToast = () => useContext(ToastContext);

// --- layout ---

/** Under section tabs the title is shared, so `meta` and `actions` move to a row below the tabs. */
export function Page({ title, meta, actions, children }: { title: string; meta?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const tabbed = Boolean(useTabbedModule());
  return (
    <HatchLearnDashboardShell innerClassName="px-4 sm:px-7">
      <div className="sn-coaching flex w-full min-w-0 flex-col gap-4 pb-10">
        <div className="-mb-4">
          {tabbed ? <CoachingHeader title={title} /> : <CoachingHeader title={title} meta={meta} actions={actions} />}
        </div>
        {tabbed && (meta || actions) ? (
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
            <h2 className="sr-only">{title}</h2>
            <p className={cn('min-w-0 flex-1 basis-64', MUTED)}>{meta}</p>
            {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        ) : null}
        {children}
      </div>
    </HatchLearnDashboardShell>
  );
}

export function Card({ title, hint, action, children, className, pad }: { title?: ReactNode; hint?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn(SURFACE, className)}>
      {title ? (
        <div className={cn(CARD_HEAD, 'border-b border-[color:var(--line)]')}>
          <div className="min-w-0">
            <h2 className={cn('text-[15px]', INK)}>{title}</h2>
            {hint ? <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{hint}</p> : null}
          </div>
          {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      ) : null}
      {pad ? <div className="flex flex-col gap-4 p-4 sm:p-5">{children}</div> : children}
    </section>
  );
}

export const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-[color:var(--line)]">{children}</ul>;
export const Row = ({ children, className }: { children: ReactNode; className?: string }) => (
  <li className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5', className)}>{children}</li>
);
export const Sub = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn('text-[12px] text-[color:var(--t3)]', className)}>{children}</p>
);
export const Strong = ({ children }: { children: ReactNode }) => <span className={cn('font-medium', INK)}>{children}</span>;

// --- states ---

export const Bone = ({ className }: { className?: string }) => <div aria-hidden className={cn('sn-skeleton-shimmer rounded-md', className)} />;

export function Skeleton({ rows = 4, height }: { rows?: number; height?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3 p-4 sm:p-5" style={height ? { height } : undefined}>
      {height ? <Bone className="h-full w-full" /> : Array.from({ length: rows }, (_, i) => <Bone key={i} className="h-9 w-full" />)}
    </div>
  );
}

type Action = { label: string; href?: string; onClick?: () => void };

export function Act({ label, href, onClick, quiet }: Action & { quiet?: boolean }) {
  const cls = quiet ? QUIET_BTN : PRIMARY_BTN;
  return href ? <Link href={href} className={cls}>{label}</Link> : <button type="button" onClick={onClick} className={cls}>{label}</button>;
}

export function Empty({ title, text, action, icon: Icon = Inbox }: { title: string; text?: string; action?: Action; icon?: LucideIcon }) {
  return (
    <div role="status" className="flex flex-col items-center px-5 py-10 text-center">
      <span className="mb-3 flex size-9 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue-h)]">
        <Icon className="size-4" aria-hidden />
      </span>
      <p className={cn('text-[14px] font-medium', INK)}>{title}</p>
      {text ? <p className={cn('mt-1 max-w-sm text-[13px]', MUTED)}>{text}</p> : null}
      {action ? <div className="mt-4"><Act {...action} /></div> : null}
    </div>
  );
}

/** Loading, error, and loaded states for any query. A failed background refresh keeps the data on screen. */
export function Load<T>({ q, rows, height, children }: { q: UseQueryResult<T>; rows?: number; height?: number; children: (data: T) => ReactNode }) {
  const retry = () => void q.refetch();
  if (q.data === undefined) {
    if (q.isError) return <div className="p-4"><InlineError message={q.error.message} onRetry={retry} /></div>;
    return <Skeleton rows={rows} height={height} />;
  }
  return (
    <>
      {q.isError ? <div className="p-3"><InlineError message={`Couldn't refresh. ${q.error.message}`} onRetry={retry} /></div> : null}
      {children(q.data)}
    </>
  );
}

// --- data display ---

export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'gray';
export const TONE: Record<Tone, string> = { ...OVERVIEW_PILL, green: GREEN, gray: NEUTRAL };
export const Badge = ({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) => <Pill tone={TONE[tone]} className="tabular-nums">{children}</Pill>;

export const toneFor = (score: number | null, pass = 70): Tone => (score == null ? 'gray' : score >= pass ? 'green' : score >= pass - 15 ? 'amber' : 'red');
export const Score = ({ v, pass }: { v: number | null; pass?: number }) =>
  v == null ? <span className="text-[color:var(--t3)]">—</span> : <Badge tone={toneFor(v, pass)}>{v}</Badge>;

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] tabular-nums">
        <thead className="border-b border-[color:var(--line)] bg-[color:var(--admin-rail)]">
          <tr>{head.map((h, i) => <th key={i} scope="col" className={cn(TH, 'whitespace-nowrap')}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--line)]">{children}</tbody>
      </table>
    </div>
  );
}

export function Paged<T>({ items, size = 15, children }: { items: T[]; size?: number; children: (page: T[]) => ReactNode }) {
  const [page, setPage] = useState(1);
  const p = Math.min(page, Math.max(1, Math.ceil(items.length / size)));
  return (
    <>
      {children(items.slice((p - 1) * size, p * size))}
      {items.length > size ? (
        <div className="border-t border-[color:var(--line)] px-4 py-2 sm:px-5">
          <Pager page={p} pageSize={size} total={items.length} onChange={setPage} label="Pages" />
        </div>
      ) : null}
    </>
  );
}

export const Sub2 = ({ children }: { children: ReactNode }) => <span className="text-[12px] text-[color:var(--t3)]">{children}</span>;

// --- forms ---

export const INPUT = cn(
  'h-9 w-full min-w-0 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_RING,
);

export const Input = ({ className, ...p }: ComponentProps<'input'>) => <input className={cn(INPUT, className)} {...p} />;
export const Area = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea rows={3} className={cn(INPUT, 'h-auto py-2', className)} {...p} />;

export function Select({ value, onChange, options, placeholder, label, className, disabled }: {
  value: string; onChange: (v: string) => void; options: (Option | [string, string])[]; placeholder?: string; label?: string; className?: string; disabled?: boolean;
}) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cn(INPUT, 'pr-2', className)}>
      {placeholder != null ? <option value="">{placeholder}</option> : null}
      {options.map((o) => {
        const [id, text] = Array.isArray(o) ? o : [o.id, o.label];
        return <option key={id} value={id}>{text}</option>;
      })}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className={cn('text-[12px] font-medium', INK)}>{label}</span>
      {children}
      {hint ? <span className="text-[12px] text-[color:var(--t3)]">{hint}</span> : null}
    </label>
  );
}

export function NumField({ value, onChange, min = 0, max = 100, ...p }: { value: number; onChange: (v: number) => void; min?: number; max?: number; className?: string; 'aria-label'?: string; disabled?: boolean }) {
  return <Input type="number" required min={min} max={max} step={1} value={Number.isNaN(value) ? '' : value} onChange={(e) => onChange(e.target.valueAsNumber)} className={cn('tabular-nums', p.className)} aria-label={p['aria-label']} disabled={p.disabled} />;
}

export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className={cn('font-medium', INK)}>{label}</p>
        {hint ? <Sub>{hint}</Sub> : null}
      </div>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5 data-[state=checked]:bg-[color:var(--blue)] data-[state=unchecked]:bg-[color:var(--s4)]" />
    </div>
  );
}

export function Checks({ options, value, onChange, max }: { options: Option[]; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  return (
    <div className="max-h-44 overflow-y-auto rounded-lg border border-[color:var(--line)] p-1">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-[color:var(--s3)]">
            <input type="checkbox" className="accent-[color:var(--blue)]" checked={on} disabled={!on && max != null && value.length >= max}
              onChange={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])} />
            <span className="truncate">{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function Submit({ busy, disabled, quiet, children }: { busy?: boolean; disabled?: boolean; quiet?: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy || disabled} className={quiet ? QUIET_BTN : PRIMARY_BTN}>
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Modal({ title, text, onClose, onSubmit, submit, busy, disabled, error, wide, side, children }: {
  title: string; text?: string; onClose: () => void; onSubmit?: () => void; submit?: string; busy?: boolean; disabled?: boolean;
  error?: Error | null; wide?: boolean; side?: boolean; children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent placement={side ? 'right' : 'center'} className={cn(DIALOG_SHELL, 'sn-admin-theme text-[13px]', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSubmit?.(); }}>
          <div className="border-b border-[color:var(--line)] px-5 py-4 pr-12">
            <DialogTitle className={DIALOG_TITLE}>{title}</DialogTitle>
            <DialogDescription className={cn('mt-1 text-[13px]', MUTED, !text && 'sr-only')}>{text ?? title}</DialogDescription>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">{children}</div>
          {error ? <div className="px-5 pb-3"><InlineError message={error.message} /></div> : null}
          {onSubmit ? (
            <div className="flex justify-end gap-2 border-t border-[color:var(--line)] px-5 py-3">
              <button type="button" className={QUIET_BTN} onClick={onClose}>Cancel</button>
              <Submit busy={busy} disabled={disabled}>{submit ?? 'Save'}</Submit>
            </div>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Confirm({ label, title, text, run, onDone }: { label: string; title: string; text: string; run: () => Promise<unknown>; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const close = () => { setOpen(false); setError(null); };
  return (
    <>
      <button type="button" className={cn(QUIET_BTN, 'text-[color:var(--r)]')} onClick={() => setOpen(true)}>{label}</button>
      {open ? (
        <Modal title={title} onClose={close} submit={label} busy={busy} error={error}
          onSubmit={() => { setBusy(true); run().then(() => { close(); onDone?.(); }, setError).finally(() => setBusy(false)); }}>
          <p className={MUTED}>{text}</p>
        </Modal>
      ) : null}
    </>
  );
}

export function TeamFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const teams = useAdminContext().data?.teams ?? [];
  if (!teams.length) return null;
  return <Select label="Team" className="h-8 w-44" value={value} onChange={onChange} options={teams} placeholder="All teams" />;
}

// --- settings forms ---

type Section = Exclude<keyof Settings, 'updated_at'>;

/** Edits one section of workspace settings. Read-only for admins without full data access. */
export function SettingsForm<K extends Section>({ section, title, hint, valid, children }: {
  section: K; title: string; hint?: string; valid?: (v: Settings[K]) => string | null;
  children: (v: Settings[K], set: (patch: Partial<Settings[K]>) => void) => ReactNode;
}) {
  const q = useSettings();
  return (
    <Card title={title} hint={hint}>
      <Load q={q} rows={3}>{(s) => <SettingsBody section={section} saved={s[section]} valid={valid}>{children}</SettingsBody>}</Load>
    </Card>
  );
}

function SettingsBody<K extends Section>({ section, saved, valid, children }: {
  section: K; saved: Settings[K]; valid?: (v: Settings[K]) => string | null;
  children: (v: Settings[K], set: (patch: Partial<Settings[K]>) => void) => ReactNode;
}) {
  const toast = useToast();
  const canEdit = useAdminContext().data?.visibility === 'all_data';
  const base = JSON.stringify(saved);
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(JSON.parse(base)), [base]);
  const save = useSaveSettings(() => toast('Settings saved'));
  const problem = valid?.(draft) ?? null;
  const dirty = JSON.stringify(draft) !== base;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate({ [section]: draft }); }}>
      <fieldset disabled={!canEdit || save.isPending} className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
        {children(draft, (patch) => setDraft((d) => ({ ...d, ...patch })))}
      </fieldset>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--line)] px-4 py-3 sm:px-5">
        <div className="mr-auto min-w-0">
          {!canEdit ? <Sub>Changing workspace settings requires access to all workspace data.</Sub>
            : save.error ? <InlineError message={save.error.message} onDismiss={save.reset} />
            : problem && dirty ? <p className="text-[12px] text-[color:var(--r)]">{problem}</p> : null}
        </div>
        {canEdit ? (
          <>
            {dirty ? <button type="button" className={QUIET_BTN} onClick={() => { setDraft(saved); save.reset(); }}>Discard</button> : null}
            <Submit busy={save.isPending} disabled={!dirty || Boolean(problem)}>Save changes</Submit>
          </>
        ) : null}
      </div>
    </form>
  );
}
