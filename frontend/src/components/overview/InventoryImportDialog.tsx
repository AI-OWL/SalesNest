'use client';

import { useRef, useState, type DragEvent } from 'react';
import Papa from 'papaparse';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Download, FileSpreadsheet, FileUp, Loader2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { cn } from '@/lib/utils';
import {
  AMBER_TEXT,
  BLUE_TEXT,
  DIALOG_BTN,
  DIALOG_SHELL,
  DIALOG_TITLE,
  DIVIDER,
  EDGE,
  FOCUS_RING,
  InlineError,
  LINK_BTN,
  Pager,
  PRIMARY_BTN,
  QUIET_BTN,
  RED_TEXT,
  TEXT_LINK,
} from './huddleUi';
import {
  decodeCsv,
  failedImport,
  INVENTORY_COLUMNS,
  INVENTORY_TEMPLATE,
  MAX_ROWS,
  parseInventoryCsv,
  type ParsedInventory,
} from './inventoryCsv';
import { HUDDLE_KEY, huddleApi } from './morningHuddleApi';

const csvHref = (csv: string) => `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
const TEMPLATE_HREF = csvHref(INVENTORY_TEMPLATE);
const MAX_MB = 5;
const PAGE_SIZE = 6;
const SPOTLIGHT = 6; // matches MAX_UNITS in the API
const count = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 });
const TH = 'whitespace-nowrap px-4 py-2.5 text-left text-[12px] font-medium text-[color:var(--t3)]';
const TD = 'whitespace-nowrap px-4 py-2.5 align-top';

async function readFile(f: File): Promise<ParsedInventory> {
  if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) {
    return failedImport('This is a spreadsheet workbook. Save or export it as CSV and try again.');
  }
  if (!/\.(csv|tsv|txt)$/i.test(f.name) && !/csv|tab-separated|text\/plain/.test(f.type)) {
    return failedImport('Choose a CSV file.');
  }
  if (f.size > MAX_MB * 1_000_000) return failedImport(`Choose a CSV under ${MAX_MB} MB.`);
  try {
    return parseInventoryCsv(decodeCsv(await f.arrayBuffer()));
  } catch {
    return failedImport("Couldn't read this file. Try choosing it again.");
  }
}

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="flex items-center gap-2 text-[13px]" aria-label="Import steps">
      {['Upload file', 'Review and import'].map((label, i) => {
        const n = i + 1;
        return (
          <li key={label} aria-current={n === step ? 'step' : undefined} className="flex items-center gap-2">
            {i ? <span aria-hidden className={cn('w-6 border-t', EDGE)} /> : null}
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full text-[11px] font-medium',
                n <= step ? 'bg-[color:var(--blue)] text-white' : 'bg-[color:var(--s4)] text-[color:var(--t2)]',
              )}
            >
              {n < step ? <Check className="size-3" aria-label="Done" /> : n}
            </span>
            <span className={n === step ? 'font-medium text-[color:var(--t1)]' : 'text-[color:var(--t3)]'}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ColumnGuide({ missing }: { missing: string[] }) {
  const group = (required: boolean) => (
    <div>
      <h4 className="mb-2 text-[13px] font-medium text-[color:var(--t1)]">{required ? 'Required columns' : 'Optional columns'}</h4>
      <ul className="flex flex-col gap-2">
        {INVENTORY_COLUMNS.filter((c) => c.required === required).map((c) => {
          const absent = missing.includes(c.key);
          const found = missing.length > 0 && required && !absent;
          return (
            <li key={c.key} className="text-[13px] leading-snug">
              <span className={cn('flex items-center gap-1.5 font-medium', absent ? RED_TEXT : 'text-[color:var(--t2)]')}>
                {absent ? <X className="size-3.5" aria-hidden /> : found ? <Check className={cn('size-3.5', BLUE_TEXT)} aria-hidden /> : null}
                {c.label}
                {absent ? <span className="font-normal">(missing)</span> : found ? <span className="sr-only">(found)</span> : null}
              </span>
              <span className="block text-[12px] text-[color:var(--t3)]">{c.hint}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
  return (
    <aside className="flex flex-col gap-5 rounded-xl bg-[color:var(--s3)] p-5 dark:bg-[color:var(--s4)]">
      {group(true)}
      {group(false)}
    </aside>
  );
}

function Preview({ data }: { data: ParsedInventory }) {
  const { units, issues } = data;
  const [tab, setTab] = useState<'units' | 'issues'>(units.length ? 'units' : 'issues');
  const [page, setPage] = useState(1);
  const slice = <T,>(rows: T[]) => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const has = (k: string) => data.columns.includes(k);
  const available = units.filter((u) => (u.status ?? 'available') === 'available').length;
  const kept = INVENTORY_COLUMNS.filter((c) => !c.required && !has(c.key)).map((c) => c.label.toLowerCase());

  const stats = [
    { label: 'Ready to import', value: units.length, tone: BLUE_TEXT },
    ...(has('status') ? [{ label: 'Available now', value: available, tone: '' }] : []),
    { label: 'Rows with problems', value: issues.length, tone: issues.length ? AMBER_TEXT : '' },
    ...(data.duplicates ? [{ label: 'Duplicate VINs merged', value: data.duplicates, tone: '' }] : []),
  ];
  const notes = [
    available > 0 &&
      (available > SPOTLIGHT
        ? `The ${SPOTLIGHT} available vehicles on the lot longest will show in your huddle.`
        : 'Available vehicles will show in your huddle, longest on the lot first.'),
    data.duplicates > 0 && 'When a VIN appears more than once, the last row is used.',
    kept.length > 0 && `This file has no ${kept.join(', ').replace(/, ([^,]*)$/, ' or $1')} column, so vehicles already imported keep their saved values.`,
    data.ignored.length > 0 &&
      `Ignored ${plural(data.ignored.length, 'column')}: ${data.ignored.slice(0, 6).join(', ')}${data.ignored.length > 6 ? ` and ${data.ignored.length - 6} more` : ''}.`,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
        {stats.map((s) => (
          <div key={s.label} className={cn('rounded-xl border px-4 py-3', EDGE)}>
            <dt className="text-[12px] text-[color:var(--t3)]">{s.label}</dt>
            <dd className={cn('mt-0.5 text-[22px] font-medium tabular-nums leading-tight', s.tone)}>{s.value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      <div className={cn('overflow-hidden rounded-xl border', EDGE)}>
        {issues.length ? (
          <div className={cn('flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5', EDGE)}>
            <div role="tablist" aria-label="Import preview" className="flex gap-1">
              {([['units', 'Ready', units.length], ['issues', 'Needs fixing', issues.length]] as const).map(([id, label, n]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => {
                    setTab(id);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
                    FOCUS_RING,
                    tab === id ? OVERVIEW_PILL.blue : 'text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
                  )}
                >
                  {label} <span className="tabular-nums opacity-80">{n.toLocaleString()}</span>
                </button>
              ))}
            </div>
            <a
              href={csvHref(
                Papa.unparse(
                  issues.map((i) => ({ row: i.row, vin: i.vin, problems: i.problems.join('; ') })),
                  { escapeFormulae: true },
                ),
              )}
              download="inventory-problems.csv"
              className={cn(TEXT_LINK, 'px-1')}
            >
              <Download className="size-3.5" aria-hidden />
              Download problems
            </a>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-[color:var(--t1)]">
            <thead className="bg-[color:var(--s3)] dark:bg-[color:var(--s4)]">
              {tab === 'units' ? (
                <tr>
                  <th className={TH}>Vehicle</th>
                  <th className={TH}>VIN</th>
                  <th className={cn(TH, 'text-right')}>Days on lot</th>
                  {has('spiff_bonus') ? <th className={cn(TH, 'text-right')}>Spiff</th> : null}
                  {has('status') ? <th className={TH}>Status</th> : null}
                </tr>
              ) : (
                <tr>
                  <th className={TH}>Row</th>
                  <th className={TH}>VIN</th>
                  <th className={TH}>What to fix</th>
                </tr>
              )}
            </thead>
            <tbody className={DIVIDER}>
              {tab === 'units'
                ? slice(units).map((u) => (
                    <tr key={u.vin}>
                      <td className={cn(TD, 'font-medium')}>{[u.year, u.make, u.model, u.trim].filter(Boolean).join(' ')}</td>
                      <td className={cn(TD, 'font-mono text-[12px] text-[color:var(--t2)]')}>{u.vin}</td>
                      <td className={cn(TD, 'text-right tabular-nums')}>{u.days_on_lot.toLocaleString()}</td>
                      {has('spiff_bonus') ? (
                        <td className={cn(TD, 'text-right tabular-nums')}>{u.spiff_bonus == null ? <span className="text-[color:var(--t3)]">None</span> : money(u.spiff_bonus)}</td>
                      ) : null}
                      {has('status') ? (
                        <td className={TD}>
                          <span className={cn('rounded-full px-2 py-0.5 text-[12px] capitalize', u.status === 'available' ? OVERVIEW_PILL.blue : 'bg-[color:var(--s4)] text-[color:var(--t2)]')}>
                            {u.status}
                          </span>
                        </td>
                      ) : null}
                    </tr>
                  ))
                : slice(issues).map((i) => (
                    <tr key={i.row}>
                      <td className={cn(TD, 'tabular-nums')}>{i.row}</td>
                      <td className={cn(TD, 'max-w-[12rem] break-all font-mono text-[12px] text-[color:var(--t2)]')}>{i.vin || 'Empty'}</td>
                      <td className={cn(TD, 'min-w-[14rem] whitespace-normal')}>
                        {i.problems.map((p) => (
                          <p key={p}>{p}</p>
                        ))}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
          {tab === 'units' && !units.length ? (
            <p className="px-4 py-8 text-center text-[13px] text-[color:var(--t2)]">No rows are ready. Fix the problems and upload the file again.</p>
          ) : null}
        </div>
        {(tab === 'units' ? units : issues).length > PAGE_SIZE ? (
          <div className={cn('border-t px-4 py-2', EDGE)}>
            <Pager label="Preview pages" page={page} pageSize={PAGE_SIZE} total={(tab === 'units' ? units : issues).length} onChange={setPage} />
          </div>
        ) : null}
      </div>

      {notes.length ? (
        <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px] text-[color:var(--t2)] marker:text-[color:var(--t3)]">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function InventoryImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [file, setFile] = useState<{ id: number; name: string; data: ParsedInventory } | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    latest.current += 1;
    setFile(null);
    setReading(false);
    setDragging(false);
  };

  const mutation = useMutation({
    mutationFn: huddleApi.importInventory,
    onSuccess: async ({ imported }) => {
      await queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
      onImported(`Imported ${count(imported, 'vehicle')}`);
      reset();
      mutation.reset();
      onOpenChange(false);
    },
  });

  function close(next: boolean) {
    if (mutation.isPending) return;
    if (!next) {
      reset();
      mutation.reset();
    }
    onOpenChange(next);
  }

  async function pick(f: File | undefined) {
    if (!f || mutation.isPending) return;
    mutation.reset();
    const id = ++latest.current;
    setReading(true);
    const data = await readFile(f);
    if (id !== latest.current) return;
    setFile({ id, name: f.name, data });
    setReading(false);
  }

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void pick(e.dataTransfer.files[0]);
    },
  };

  const data = file?.data;
  const preview = data && !data.error ? data : null;
  const ready = preview?.units.length ?? 0;
  const skipped = preview?.issues.length ?? 0;
  const choose = () => input.current?.click();

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        {...drop}
        showCloseButton={!mutation.isPending}
        className={cn(DIALOG_SHELL, 'sm:max-w-[min(56rem,calc(100%-2rem))] [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:top-4')}
      >
        <div className={cn('flex flex-col gap-4 border-b px-5 py-5 sm:px-8 sm:py-6', EDGE)}>
          <div className="pr-8">
            <DialogTitle className={DIALOG_TITLE}>Import inventory</DialogTitle>
            <DialogDescription className={cn('mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[color:var(--t2)]', preview && 'max-sm:sr-only')}>
              Upload a CSV of your vehicles. The ones on the lot longest show up in your huddle. Importing again updates vehicles with the same VIN.
            </DialogDescription>
          </div>
          <Steps step={preview ? 2 : 1} />
        </div>

        <input
          ref={input}
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          aria-label="CSV file"
          tabIndex={-1}
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-8 sm:py-6">
          {preview && file ? (
            <div className="flex flex-col gap-5">
              <div className={cn('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 transition-colors', dragging ? 'border-[color:var(--blue)] bg-[color:var(--bt)]' : EDGE)}>
                <FileSpreadsheet className="size-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{file.name}</p>
                  <p className="text-[12px] text-[color:var(--t3)]">
                    {count(preview.columns.filter((c) => c !== 'stock_date' || !preview.columns.includes('days_on_lot')).length, 'column')} matched
                    {preview.columns.includes('stock_date') && !preview.columns.includes('days_on_lot') ? ' · Days on lot calculated from the in stock date' : ''}
                  </p>
                </div>
                <button type="button" className={QUIET_BTN} disabled={mutation.isPending || reading} onClick={choose}>
                  {reading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
                  Choose another file
                </button>
              </div>
              <Preview key={file.id} data={preview} />
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
              <div className="flex flex-col gap-4">
                {data?.error ? <InlineError message={`${file?.name}: ${data.error}`} /> : null}
                <button
                  type="button"
                  onClick={choose}
                  disabled={reading}
                  className={cn(
                    'group flex min-h-[18rem] flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors hover:border-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_5%,transparent)]',
                    FOCUS_RING,
                    dragging ? 'border-[color:var(--blue)] bg-[color:var(--bt)]' : 'border-[color:color-mix(in_oklab,var(--t1)_22%,transparent)]',
                  )}
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue)]">
                    {reading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <FileUp className="size-5" aria-hidden />}
                  </span>
                  <span className="mt-4 text-[15px] font-medium">{reading ? 'Reading your file' : dragging ? 'Drop your file here' : 'Drag and drop your CSV here'}</span>
                  <span className="mt-1 text-[13px] text-[color:var(--t3)]">
                    Up to {MAX_ROWS.toLocaleString()} vehicles and {MAX_MB} MB
                  </span>
                  <span className={cn(QUIET_BTN, 'mt-5 h-9 px-4 group-hover:border-[color:var(--blue)] group-hover:text-[color:var(--blue)]')}>
                    Browse files
                  </span>
                </button>
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Most dealer inventory exports work as they are. Common headers like <span className="font-medium">Days in Stock</span> or{' '}
                  <span className="font-medium">Model Year</span> are matched automatically, and you can review every vehicle before importing.
                </p>
              </div>
              <ColumnGuide missing={data?.missing ?? []} />
            </div>
          )}
        </div>

        <div className={cn('flex flex-col gap-3 border-t px-5 py-4 sm:px-8', EDGE)}>
          {mutation.error ? <InlineError message={mutation.error.message} /> : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {skipped && ready ? (
              <p className={cn('flex items-center gap-1.5 text-[13px]', AMBER_TEXT)}>
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {count(skipped, 'row')} with problems will be skipped
              </p>
            ) : (
              <a href={TEMPLATE_HREF} download="inventory-template.csv" className={cn(LINK_BTN, 'text-[13px]')}>
                <Download className="size-4" aria-hidden />
                Download template
              </a>
            )}
            <div className="ml-auto flex gap-2">
              <button type="button" className={cn(QUIET_BTN, DIALOG_BTN)} disabled={mutation.isPending} onClick={() => close(false)}>
                Cancel
              </button>
              <button
                type="button"
                className={cn(PRIMARY_BTN, DIALOG_BTN)}
                disabled={!ready || reading || mutation.isPending}
                onClick={() => preview && mutation.mutate(preview.units)}
              >
                {mutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {mutation.isPending ? 'Importing' : ready ? `Import ${count(ready, 'vehicle')}` : 'Import'}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
