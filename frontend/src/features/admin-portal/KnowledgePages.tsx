'use client';

import { useState } from 'react';
import { ClipboardCheck, Trash2 } from 'lucide-react';
import { adminApi, qs, useAdminContext, useAdminMutation, useAdminQuery } from './api';
import { ActivityFeed } from './OverviewPages';
import { MoreLink } from './shared';
import type { Criterion, Report, Scorecard, ScorecardInput, ScorecardTest, SkillKey } from './types';
import { Area, Badge, Card, Confirm, day, Empty, Field, human, Input, joined, Load, Modal, MUTED, num, NumField, Page, PRIMARY_BTN, QUIET_BTN, Rows, Score, Select, Strong, Sub, Table, tags, TD, Toggle, useParam, useToast } from './ui';

export const ActivityPage = () => <Page title="Recent Changes" meta="The latest 100 changes in this workspace"><ActivityFeed /></Page>;

// --- scorecards ---

type Draft = Criterion & { tagText: string };
const blank = (): Draft => ({ name: '', description: '', weight: 1, tags: [], skill_key: null, tagText: '' });

export function ScorecardEditor({ card, draft, onClose }: { card?: Scorecard; draft?: Partial<ScorecardInput>; onClose: () => void }) {
  const ctx = useAdminContext().data;
  const toast = useToast();
  const src: Partial<ScorecardInput> = card ?? draft ?? {};
  const [s, setS] = useState({ name: src.name ?? '', description: src.description ?? '', call_type: src.call_type ?? '', tagText: (src.tags ?? []).join(', '), pass_score: src.pass_score ?? 70, is_active: src.is_active ?? true });
  const [crit, setCrit] = useState<Draft[]>(src.criteria?.length ? src.criteria.map((c) => ({ ...c, tagText: c.tags.join(', ') })) : [blank()]);
  const set = (p: Partial<typeof s>) => setS((v) => ({ ...v, ...p }));
  const edit = (i: number, p: Partial<Draft>) => setCrit((v) => v.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const total = crit.reduce((n, c) => n + (c.weight || 0), 0);
  const save = useAdminMutation((b: ScorecardInput) => card ? adminApi.patch(`/scorecards/${card.id}`, b) : adminApi.post('/scorecards', b), () => { toast('Scorecard saved'); onClose(); });
  const remove = useAdminMutation(() => adminApi.del(`/scorecards/${card!.id}`));
  return (
    <Modal wide title={card ? `Edit ${card.name}` : 'New scorecard'} onClose={onClose} busy={save.isPending} error={save.error} submit="Save scorecard"
      onSubmit={() => save.mutate({
        name: s.name, description: s.description || null, call_type: s.call_type || null, tags: tags(s.tagText), pass_score: s.pass_score, is_active: s.is_active,
        criteria: crit.map((c) => ({ name: c.name, description: c.description || null, weight: c.weight, tags: tags(c.tagText), skill_key: c.skill_key })),
      })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><Input required maxLength={120} value={s.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Call type"><Input list="admin-sc-types" maxLength={60} placeholder="Any" value={s.call_type} onChange={(e) => set({ call_type: e.target.value })} /><datalist id="admin-sc-types">{ctx?.call_types.map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Description" className="sm:col-span-2"><Input maxLength={1000} value={s.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <Field label="Tags" hint="Comma separated"><Input value={s.tagText} onChange={(e) => set({ tagText: e.target.value })} /></Field>
        <Field label="Pass score"><NumField value={s.pass_score} onChange={(pass_score) => set({ pass_score })} /></Field>
      </div>
      <Toggle label="Active" checked={s.is_active} onChange={(is_active) => set({ is_active })} />
      <div className="flex flex-col gap-3">
        <p className="font-medium">Criteria</p>
        {crit.map((c, i) => (
          <fieldset key={i} className="grid gap-3 rounded-lg border border-[color:var(--line)] p-3 sm:grid-cols-[1fr_110px_auto]">
            <legend className="sr-only">Criterion {i + 1}</legend>
            <Field label="Criterion"><Input required maxLength={120} value={c.name} onChange={(e) => edit(i, { name: e.target.value })} /></Field>
            <Field label={`Weight${total ? ` · ${Math.round(((c.weight || 0) / total) * 100)}%` : ''}`}><Input required type="number" min={0.1} max={100} step="any" value={Number.isNaN(c.weight) ? '' : c.weight} onChange={(e) => edit(i, { weight: e.target.valueAsNumber })} /></Field>
            <button type="button" aria-label="Remove criterion" disabled={crit.length === 1} className={`${QUIET_BTN} w-9 self-end px-0 sm:h-9`} onClick={() => setCrit(crit.filter((_, j) => j !== i))}><Trash2 className="size-3.5" aria-hidden /></button>
            <div className="grid gap-3 sm:col-span-3 sm:grid-cols-2">
              <Field label="What good looks like" className="sm:col-span-2"><Area rows={2} maxLength={1000} value={c.description ?? ''} onChange={(e) => edit(i, { description: e.target.value })} /></Field>
              <Field label="Related skill"><Select value={c.skill_key ?? ''} placeholder="None" options={ctx?.skills ?? []} onChange={(v) => edit(i, { skill_key: (v || null) as SkillKey | null })} /></Field>
              <Field label="Tags"><Input value={c.tagText} onChange={(e) => edit(i, { tagText: e.target.value })} /></Field>
            </div>
          </fieldset>
        ))}
        <div className="flex justify-between gap-2">
          <button type="button" className={QUIET_BTN} disabled={crit.length >= 25} onClick={() => setCrit([...crit, blank()])}>Add criterion</button>
          {card ? <Confirm label="Delete" title={`Delete ${card.name}?`} text="This scorecard and its criteria will be removed permanently." run={() => remove.mutateAsync()} onDone={() => { toast('Scorecard deleted'); onClose(); }} /> : null}
        </div>
      </div>
    </Modal>
  );
}

function TestDialog({ card, onClose }: { card: Scorecard; onClose: () => void }) {
  const [from] = useState(() => new Date(Date.now() - 180 * 86_400_000).toLocaleDateString('en-CA'));
  const q = useAdminQuery<Report>(`/reports${qs({ date_from: from })}`, { poll: false });
  const [id, setId] = useState('');
  const test = useAdminMutation(() => adminApi.ai<ScorecardTest>(`/scorecards/${card.id}/test`, { activity_id: id }));
  const r = test.data;
  return (
    <Modal wide title={`Test ${card.name}`} text="AI grades a real transcript against these criteria. The result isn’t saved to the rep’s record." onClose={onClose} onSubmit={() => test.mutate()} submit={test.isPending ? 'Grading…' : 'Run test'} busy={test.isPending} disabled={!id} error={test.error}>
      <Load q={q} rows={1}>{(d) => d.rows.length ? (
        <Field label="Call or practice session"><Select value={id} onChange={(v) => { setId(v); test.reset(); }} placeholder="Choose a transcript" options={d.rows.map((a): [string, string] => [a.id, joined(a.rep_name, a.title || human(a.call_type), a.source === 'real' ? 'Real call' : 'Practice', day(a.occurred_at))])} /></Field>
      ) : <Empty title="No transcripts to test against" text="Upload a call or have a rep finish a practice session." action={{ label: 'Upload a transcript', href: '/admin/calls/upload' }} />}</Load>
      {r ? (
        <>
          <div className="flex items-center gap-3"><span className="text-[24px] font-medium tabular-nums">{num(r.overall)}</span>{r.passed != null ? <Badge tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Passed' : 'Did not pass'}</Badge> : null}<Sub>Pass score {card.pass_score}</Sub></div>
          <p className={MUTED}>{r.summary}</p>
          <Card><Rows>{r.criteria.map((c) => (
            <li key={c.criterion_id} className="flex flex-col gap-1.5 px-4 py-3">
              <div className="flex items-center justify-between gap-2"><Strong>{c.name}</Strong>{c.score == null ? <Badge>Not observed</Badge> : <Score v={c.score} pass={card.pass_score} />}</div>
              {c.rationale ? <p className={MUTED}>{c.rationale}</p> : null}
              {c.evidence ? <blockquote className="rounded-md bg-[color:var(--s3)] px-3 py-2 italic text-[color:var(--t2)]">“{c.evidence}”</blockquote> : null}
            </li>
          ))}</Rows></Card>
        </>
      ) : null}
    </Modal>
  );
}

export function ScorecardsPage() {
  const q = useAdminQuery<Scorecard[]>('/scorecards');
  const ai = useAdminContext().data?.ai_enabled !== false;
  const [isNew, setNew] = useParam('new');
  const [editing, setEditing] = useState<Scorecard | null>(null);
  const [testing, setTesting] = useState<Scorecard | null>(null);
  return (
    <Page title="Scorecards" meta="Weighted rubrics you can test against real transcripts" actions={<><MoreLink href="/admin/kota/create">Draft with Kota</MoreLink><button type="button" className={PRIMARY_BTN} onClick={() => setNew('1')}>Create Scorecard</button></>}>
      {!ai ? <Sub>Testing is unavailable because AI isn’t configured for this environment.</Sub> : null}
      <Card><Load q={q} rows={5}>{(cards) => cards.length ? (
        <Table head={['Scorecard', 'Call type', 'Criteria', 'Pass score', 'Status', 'Updated', '']}>
          {cards.map((c) => (
            <tr key={c.id}>
              <td className={`${TD} min-w-[200px]`}><Strong>{c.name}</Strong>{c.description ? <Sub className="line-clamp-1">{c.description}</Sub> : null}{c.tags.length ? <div className="mt-1 flex flex-wrap gap-1">{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div> : null}</td>
              <td className={TD}>{c.call_type ? human(c.call_type) : 'Any'}</td>
              <td className={`${TD} whitespace-nowrap`}>{c.criteria.length}</td>
              <td className={TD}>{c.pass_score}</td>
              <td className={TD}><Badge tone={c.is_active ? 'green' : 'gray'}>{c.is_active ? 'Active' : 'Inactive'}</Badge></td>
              <td className={`${TD} whitespace-nowrap`}>{day(c.updated_at)}</td>
              <td className={TD}><div className="flex justify-end gap-2"><button type="button" className={QUIET_BTN} disabled={!ai} onClick={() => setTesting(c)}>Test</button><button type="button" className={QUIET_BTN} onClick={() => setEditing(c)}>Edit</button></div></td>
            </tr>
          ))}
        </Table>
      ) : <Empty icon={ClipboardCheck} title="No scorecards yet" text="Define what a great call looks like and how much each part counts." action={{ label: 'Create Scorecard', onClick: () => setNew('1') }} />}</Load></Card>
      {isNew ? <ScorecardEditor onClose={() => setNew(null)} /> : null}
      {editing ? <ScorecardEditor card={editing} onClose={() => setEditing(null)} /> : null}
      {testing ? <TestDialog card={testing} onClose={() => setTesting(null)} /> : null}
    </Page>
  );
}
