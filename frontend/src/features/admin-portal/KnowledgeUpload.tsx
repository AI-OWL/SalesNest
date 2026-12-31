'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, FileText, Trash2, UploadCloud, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { adminApi, adminKey, useAdminMutation, useAdminQuery } from './api';
import type { KnowledgeDetail, KnowledgeDoc, KnowledgeStatus } from './types';
import { Badge, FOCUS_RING, INK, plural, useToast } from './ui';

export const ICON_BTN = cn('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40', FOCUS_RING);

const STEPS: Partial<Record<KnowledgeStatus, string>> = {
  queued: 'Waiting to start…',
  reading: 'Reading the document…',
  indexing: 'Indexing for search…',
  extracting: 'Extracting key information…',
};
export const isBusy = (d?: KnowledgeDoc) => Boolean(d && STEPS[d.status]);
export const isUsable = (d?: KnowledgeDoc) => Boolean(d && (d.status === 'ready' || d.status === 'partial'));
export const stepOf = (d: KnowledgeDoc) => STEPS[d.status] ?? '';
export const foundIn = (d: KnowledgeDoc) => (d.fact_count ? `${plural(d.fact_count, 'detail')} extracted` : 'Indexed and searchable');

/** Same cache entry as useAdminQuery, refreshed quickly while anything is processing. */
function useTracked<T>(path: string | null, busy: (d: T) => boolean) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: adminKey(userId, path),
    queryFn: ({ signal }) => adminApi.get<T>(path!, signal),
    enabled: Boolean(userId && path),
    staleTime: 10_000,
    refetchInterval: (q) => (q.state.data !== undefined && busy(q.state.data) ? 1500 : 30_000),
    retry: 1,
  });
}
export const useKnowledge = (on = true) => useTracked<KnowledgeDoc[]>(on ? '/knowledge' : null, (docs) => docs.some(isBusy));
export const useKnowledgeDoc = (id: string) => useTracked<KnowledgeDetail>(`/knowledge/${id}`, isBusy);

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
      <div className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(value, 4)}%` }} />
    </div>
  );
}

export function DocStatus({ d }: { d: KnowledgeDoc }) {
  if (isBusy(d)) return (
    <div className="flex w-40 flex-col gap-1.5">
      <span className="text-[12px] text-[color:var(--t2)]">{stepOf(d)}</span>
      <Progress value={d.progress} label={`Processing ${d.title}`} />
    </div>
  );
  if (d.status === 'failed') return <span title={d.error ?? undefined}><Badge tone="red">Failed</Badge></span>;
  if (d.status === 'partial') return <span title={d.warning ?? undefined}><Badge tone="amber">Partly processed</Badge></span>;
  if (d.status === 'ready') return <Badge tone="green">Ready</Badge>;
  return <Badge>Searchable</Badge>;
}

type Formats = { types: string[]; max_mb: number };
const DEFAULTS: Formats = { types: ['.pdf', '.docx', '.txt', '.md', '.csv'], max_mb: 20 };
const useFormats = () => useAdminQuery<Formats>('/knowledge/formats', { poll: false }).data ?? DEFAULTS;
const names = (f: Formats) => f.types.map((t) => t.slice(1).toUpperCase()).join(', ');

export function Dropzone({ onFiles, compact, limit }: { onFiles: (f: File[]) => void; compact?: boolean; limit?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const f = useFormats();
  return (
    <>
      <input ref={input} type="file" multiple hidden accept={f.types.join(',')} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
        className={cn(
          'flex w-full shrink-0 items-center justify-center gap-3 rounded-xl border border-dashed px-5 text-center transition-colors',
          FOCUS_RING,
          compact ? 'flex-wrap py-4' : 'flex-col py-9',
          over ? 'border-[color:var(--blue)] bg-[color:var(--bt)]' : 'border-[color:color-mix(in_oklab,var(--t1)_20%,transparent)] bg-[color:var(--s1)] hover:border-[color:var(--blue)] hover:bg-[color:var(--bt)]',
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue)]"><UploadCloud className="size-5" aria-hidden /></span>
        <span className={cn('flex flex-col gap-0.5', compact && 'text-left')}>
          <span className={cn('text-[13.5px] font-medium', INK)}>Drop files here or <span className="text-[color:var(--blue)]">browse</span></span>
          <span className="text-[12px] text-[color:var(--t3)]">{limit ? `Up to ${limit} files · ` : ''}{names(f)} · {f.max_mb} MB each</span>
        </span>
      </button>
    </>
  );
}

function check(file: File, f: Formats) {
  if (!f.types.some((t) => file.name.toLowerCase().endsWith(t))) return `Use one of these file types: ${names(f)}`;
  if (file.size > f.max_mb * 1024 * 1024) return `Files can be up to ${f.max_mb} MB`;
  if (!file.size) return 'This file is empty';
  return undefined;
}

type Item = { key: number; name: string; doc?: KnowledgeDoc; error?: string };
let seq = 0;

/** Uploads files and follows each one through reading, indexing, and extraction. */
export function useUploads(seed: File[] = [], limit = Infinity) {
  const client = useQueryClient();
  const toast = useToast();
  const formats = useFormats();
  const [items, setItems] = useState<Item[]>([]);
  const docs = useKnowledge(items.some((i) => i.doc));
  const started = useRef(false);

  const refresh = () => client.invalidateQueries({ queryKey: ['admin-portal'] });
  const patch = (key: number, p: Partial<Item>) => setItems((q) => q.map((i) => (i.key === key ? { ...i, ...p } : i)));
  const drop = (key: number) => setItems((q) => q.filter((i) => i.key !== key));
  const remove = useAdminMutation((i: Item) => adminApi.del(`/knowledge/${i.doc!.id}`), (_, i) => drop(i.key));

  const add = async (files: File[]) => {
    let room = limit - items.filter((i) => !i.error).length;
    const next = files.map((file) => {
      const error = check(file, formats) ?? (room-- > 0 ? undefined : `Add up to ${limit} files at a time`);
      return { file, item: { key: ++seq, name: file.name, error } as Item };
    });
    setItems((q) => [...q, ...next.map((n) => n.item)]);
    for (const { file, item } of next) {
      if (item.error) continue;
      try {
        patch(item.key, { doc: await adminApi.upload<KnowledgeDoc>('/knowledge/files', file) });
        void refresh();
      } catch (e) {
        patch(item.key, { error: e instanceof Error ? e.message : 'Upload failed' });
      }
    }
  };

  useEffect(() => {
    if (seed.length && !started.current) { started.current = true; void add(seed); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = items.map((i) => ({ ...i, doc: docs.data?.find((d) => d.id === i.doc?.id) ?? i.doc }));
  return {
    rows,
    add: (files: File[]) => void add(files),
    track: (doc: KnowledgeDoc) => setItems((q) => [...q, { key: ++seq, name: doc.title, doc }]),
    dismiss: (i: Item) => (i.doc ? remove.mutate(i, { onError: (e) => toast(e.message, 'error') }) : drop(i.key)),
    removing: remove.isPending,
    uploading: rows.some((r) => !r.doc && !r.error),
    processing: rows.some((r) => isBusy(r.doc)),
    ready: rows.flatMap((r) => (r.doc && isUsable(r.doc) ? [r.doc] : [])),
  };
}

export function UploadList({ uploads, onOpen }: { uploads: ReturnType<typeof useUploads>; onOpen?: (id: string) => void }) {
  if (!uploads.rows.length) return null;
  return (
    <ul className="flex shrink-0 flex-col gap-2">
      {uploads.rows.map((r) => {
        const d = r.doc;
        const error = r.error ?? (d?.status === 'failed' ? d.error ?? 'Processing failed' : null);
        const busy = !error && (!d || isBusy(d));
        const status = error ?? (busy ? (d ? stepOf(d) : 'Uploading…') : d ? foundIn(d) : '');
        return (
          <li key={r.key} className="overflow-hidden rounded-xl border border-[color:var(--line)]">
            <div className="flex items-center gap-3 px-3 py-2">
              {busy ? <FileText className="size-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
                : error ? <AlertTriangle className="size-4 shrink-0 text-[color:var(--r)]" aria-hidden />
                : d?.status === 'partial' ? <AlertTriangle className="size-4 shrink-0 text-[color:var(--a)]" aria-hidden />
                : <Check className="size-4 shrink-0 text-[color:var(--g)]" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-medium', INK)}>{r.name}</p>
                <p aria-live="polite" className={cn('text-[12px]', error ? 'text-[color:var(--r)]' : 'text-[color:var(--t3)]')}>{status}</p>
                {d?.warning ? <p className="text-[12px] text-[color:var(--t3)]">{d.warning}</p> : null}
              </div>
              {d && onOpen && isUsable(d) ? <button type="button" className={cn('shrink-0 rounded px-1 text-[12.5px] font-medium text-[color:var(--blue)] hover:underline', FOCUS_RING)} aria-label={`Review ${r.name}`} onClick={() => onOpen(d.id)}>Review</button> : null}
              {d || error ? (
                <button type="button" className={ICON_BTN} disabled={uploads.removing} aria-label={`Remove ${r.name}`} title="Remove" onClick={() => uploads.dismiss(r)}>
                  {d ? <Trash2 className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
                </button>
              ) : null}
            </div>
            {busy ? <Progress value={d?.progress ?? 2} label={`Processing ${r.name}`} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
