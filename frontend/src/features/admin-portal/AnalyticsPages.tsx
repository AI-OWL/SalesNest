'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { BarChart3, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadReportCsv, qs, useAdminContext, useAdminQuery, useSaveSettings, useSettings } from './api';
import type { Activity, Report, SavedReport, Source } from './types';
import { Badge, Card, Checks, Empty, Field, human, InlineError, Input, Load, MUTED, num, NumField, Page, PRIMARY_BTN, QUIET_BTN, Row, Rows, Select, Strong, Sub, Sub2, Submit, Table, TD, useToast, when } from './ui';

const SOURCES: [string, string][] = [['all', 'Practice and real calls'], ['practice', 'Practice only'], ['real', 'Real calls only']];
const EMPTY = { label: 'Create Bot', href: '/admin/roleplay?new=1' };
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const daysAgo = (n: number) => iso(new Date(Date.now() - (n - 1) * 86_400_000));

function useExport() {
  return useMutation({ mutationFn: ({ params, name }: { params: Record<string, string | null | undefined>; name?: string }) => downloadReportCsv(params, name ?? 'report') });
}

function ExportButton({ params, name, disabled, label = 'Export CSV' }: { params: Record<string, string | null | undefined>; name?: string; disabled?: boolean; label?: string }) {
  const toast = useToast();
  const ex = useExport();
  return (
    <button type="button" className={QUIET_BTN} disabled={disabled || ex.isPending} onClick={() => ex.mutate({ params, name }, { onError: (e) => toast(e.message, 'error') })}>
      <Download className="size-3.5" aria-hidden />{ex.isPending ? 'Exporting…' : label}
    </button>
  );
}

const COLUMNS: [string, string][] = [
  ['occurred_at', 'Date'], ['rep_name', 'Rep'], ['source', 'Source'], ['title', 'Title'], ['call_type', 'Call type'],
  ['duration_seconds', 'Duration (s)'], ['overall', 'Overall'], ['passed', 'Passed'], ['discovery', 'Discovery'],
  ['listening', 'Listening'], ['value', 'Value articulation'], ['objection_handling', 'Objection handling'], ['closing', 'Closing'], ['objections', 'Objections'],
];
const paramsFor = (r: SavedReport) => ({ team_id: r.team_id, call_type: r.call_type, source: r.source, date_from: daysAgo(r.days || 30) });
const fileFor = (r: SavedReport) => r.name.trim().replace(/[^\w-]+/g, '-').toLowerCase() || 'report';

export function ReportsPage() {
  const ctx = useAdminContext().data;
  const settings = useSettings();
  const toast = useToast();
  const save = useSaveSettings(() => toast('Reports updated'));
  const ex = useExport();
  const [r, setR] = useState<SavedReport>({ name: '', columns: COLUMNS.slice(0, 8).map((c) => c[0]), source: 'all', call_type: null, team_id: null, days: 30 });
  const set = (p: Partial<SavedReport>) => setR((x) => ({ ...x, ...p }));
  const ok = r.days >= 1 && r.days <= 365;
  const q = useAdminQuery<Report>(ok ? `/reports${qs(paramsFor(r))}` : null, { keep: true });
  const saved = settings.data?.saved_reports ?? [];
  const canSave = ctx?.visibility === 'all_data';
  const cols = r.columns.filter((c) => ['occurred_at', 'rep_name', 'source', 'title', 'call_type', 'duration_seconds', 'overall', 'passed'].includes(c));
  const show = (a: Activity, c: string) => {
    const v = a[c as keyof typeof a];
    if (v == null) return '—';
    return c === 'occurred_at' ? when(String(v)) : c === 'passed' ? (v ? 'Yes' : 'No') : String(v);
  };

  return (
    <Page title="Custom Report Builder" meta="Choose columns and filters, then export one row per call">
      <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
        <Card title="Report setup">
          <form className="flex flex-col gap-4 p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); save.mutate({ saved_reports: [...saved.filter((s) => s.name !== r.name.trim()), { ...r, name: r.name.trim() }] }); }}>
            <Field label="Name"><Input maxLength={120} value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder="Weekly call report" /></Field>
            <Field label="Source"><Select value={r.source} onChange={(v) => set({ source: v as Source })} options={SOURCES} /></Field>
            <Field label="Team"><Select value={r.team_id ?? ''} onChange={(v) => set({ team_id: v || null })} options={ctx?.teams ?? []} placeholder="All teams" /></Field>
            <Field label="Call type"><Select value={r.call_type ?? ''} onChange={(v) => set({ call_type: v || null })} options={(ctx?.call_types ?? []).map((c): [string, string] => [c, human(c)])} placeholder="All call types" /></Field>
            <Field label="Days covered"><NumField min={1} max={365} value={r.days} onChange={(days) => set({ days })} /></Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium">Columns <Sub2>({r.columns.length})</Sub2></span>
              <Checks options={COLUMNS.map(([id, label]) => ({ id, label }))} value={r.columns} onChange={(v) => set({ columns: COLUMNS.map((c) => c[0]).filter((c) => v.includes(c)) })} />
            </div>
            {ex.error || save.error ? <InlineError message={(ex.error ?? save.error)!.message} /> : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY_BTN} disabled={!ok || !r.columns.length || !q.data?.total || ex.isPending} onClick={() => ex.mutate({ params: { ...paramsFor(r), columns: r.columns.join(',') }, name: fileFor(r) })}>
                <Download className="size-3.5" aria-hidden />{ex.isPending ? 'Exporting…' : 'Export CSV'}
              </button>
              {canSave ? <Submit quiet busy={save.isPending} disabled={!r.name.trim() || !r.columns.length || !settings.data}>Save report</Submit> : null}
            </div>
          </form>
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Preview" hint={q.data ? `${num(q.data.total)} rows in the export. Skill and objection columns are included in the file.` : undefined}>
            {!ok ? <Empty title="Enter between 1 and 365 days" action={{ label: 'Use 30 days', onClick: () => set({ days: 30 }) }} /> : (
              <Load q={q} rows={6}>{(d) => !d.rows.length ? <Empty icon={BarChart3} title="No calls match this report" action={r.days < 365 ? { label: 'Look back 365 days', onClick: () => set({ days: 365 }) } : EMPTY} />
                : !cols.length ? <p className={cn('p-5', MUTED)}>Add a column such as Rep or Date to preview rows.</p> : (
                  <Table head={cols.map((c) => COLUMNS.find((x) => x[0] === c)![1])}>
                    {d.rows.slice(0, 10).map((a) => <tr key={a.id}>{cols.map((c) => <td key={c} className={`${TD} whitespace-nowrap`}>{show(a, c)}</td>)}</tr>)}
                  </Table>
                )}</Load>
            )}
          </Card>
          <Card title="Saved reports">
            <Load q={settings} rows={2}>{(s) => s.saved_reports.length ? (
              <Rows>{s.saved_reports.map((x) => (
                <Row key={x.name}>
                  <div><Strong>{x.name}</Strong> <Badge>{x.columns.length} columns</Badge><Sub>Last {x.days} days · {SOURCES.find((o) => o[0] === x.source)?.[1]}</Sub></div>
                  <div className="flex gap-2">
                    <button type="button" className={QUIET_BTN} onClick={() => setR(x)}>Open</button>
                    <ExportButton label="Export" name={fileFor(x)} params={{ ...paramsFor(x), columns: x.columns.join(',') }} />
                    {canSave ? <button type="button" className={QUIET_BTN} disabled={save.isPending} onClick={() => save.mutate({ saved_reports: saved.filter((y) => y.name !== x.name) })}>Delete</button> : null}
                  </div>
                </Row>
              ))}</Rows>
            ) : <Empty title="No saved reports" text={canSave ? 'Name a report and save it so other admins can rerun it.' : 'Reports saved by workspace admins appear here.'} action={{ label: 'Open Analytics', href: '/admin/analytics' }} />}</Load>
          </Card>
        </div>
      </div>
    </Page>
  );
}
