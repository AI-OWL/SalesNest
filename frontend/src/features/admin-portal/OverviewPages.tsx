'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ClipboardList, MessageSquareQuote } from 'lucide-react';
import { WorkspaceTopBarActions } from '@/components/layout/WorkspaceTopBar';
import { adminApi, qs, useAdminMutation, useAdminQuery } from './api';
import { AssignDialog, MoreLink, useAssign, type AssignPreset } from './shared';
import type { Assignment, AuditLog, Coaching, Moment } from './types';
import { activityHref, Badge, Card, day, Empty, FilterChip, human, InlineError, joined, Load, MUTED, Page, Paged, PRIMARY_BTN, QUIET_BTN, Row, Rows, Score, Strong, Sub, Table, TD, TeamFilter, useParam, useToast, when, type Tone } from './ui';

const CREATE_BOT = { label: 'Create Bot', href: '/admin/roleplay?new=1' };

const AssignTraining = () => (
  <WorkspaceTopBarActions>
    <Link href="/admin/roleplay/courses?tab=courses" className="inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-medium text-white transition-colors hover:bg-[color:var(--blue-h)]">Assign training</Link>
  </WorkspaceTopBarActions>
);

export function ActivityFeed({ limit = 100 }: { limit?: number }) {
  const q = useAdminQuery<AuditLog[]>(`/audit-logs?limit=${limit}`);
  return (
    <Card title="Recent changes" action={limit < 100 ? <MoreLink href="/admin/knowledge/activity">View all</MoreLink> : null}>
      <Load q={q}>{(rows) => rows.length ? (
        <Paged items={rows} size={25}>{(page) => (
          <Rows>{page.map((r) => <Row key={r.id}><div className="min-w-0"><p className="break-words">{r.summary}</p><Sub>{joined(r.actor_name ?? 'System', when(r.created_at))}</Sub></div></Row>)}</Rows>
        )}</Paged>
      ) : <Empty title="No changes yet" text="Edits to bots, scorecards, settings, and invites are logged here." action={CREATE_BOT} />}</Load>
    </Card>
  );
}

function Moments({ items, pass, onAssign }: { items: Moment[]; pass: number; onAssign: (p: AssignPreset) => void }) {
  if (!items.length) return <Empty icon={MessageSquareQuote} title="No coaching moments yet" text="Moments worth coaching or praising appear after calls are scored." action={{ label: 'Assign a drill', onClick: () => onAssign({}) }} />;
  return (
    <Rows>
      {items.map((m) => (
        <Row key={m.id} className="items-start">
          <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={m.kind === 'intervene' ? 'amber' : 'green'}>{m.kind === 'intervene' ? 'Intervene' : 'Reinforce'}</Badge>
              <Strong>{m.rep_name}</Strong>
              <Score v={m.score} pass={pass} />
            </div>
            <p>{m.label}</p>
            {m.quote ? <blockquote className="rounded-md bg-[color:var(--s3)] px-3 py-2 italic text-[color:var(--t2)]">“{m.quote}”</blockquote> : null}
            {m.note ? <p className={MUTED}>{m.note}</p> : null}
            <Sub>{joined(m.source === 'real' ? 'Real call' : 'Practice', m.title, when(m.occurred_at))}</Sub>
          </div>
          <div className="flex gap-2">
            <Link href={activityHref(m.source, m.activity_id, m.captured)} className={QUIET_BTN}>Review</Link>
            {m.kind === 'intervene' ? <button type="button" className={QUIET_BTN} onClick={() => onAssign({ repIds: [m.rep_id], skill: m.skill_id, note: m.label, source: 'coaching_moment' })}>Assign drill</button> : null}
          </div>
        </Row>
      ))}
    </Rows>
  );
}

export function CoachingPage() {
  const [team, setTeam] = useState('');
  const q = useAdminQuery<Coaching>(`/coaching-moments${qs({ team_id: team })}`);
  const { assign, dialog } = useAssign();
  const [kind, setKind] = useState('');
  const count = (k: string) => q.data?.moments.filter((m) => !k || m.kind === k).length;
  return (
    <Page title="Manager Coaching Moments" meta="Where to step in and what to reinforce, from the last 30 days" actions={<TeamFilter value={team} onChange={setTeam} />}>
      <AssignTraining />
      <div className="flex flex-wrap gap-2">
        {[['', 'All'], ['intervene', 'Intervene'], ['reinforce', 'Reinforce']].map(([k, l]) => <FilterChip key={k} on={kind === k} count={count(k)} onClick={() => setKind(k)}>{l}</FilterChip>)}
      </div>
      <Card><Load q={q} rows={6}>{(d) => <Moments items={d.moments.filter((m) => !kind || m.kind === kind)} pass={d.pass_score} onAssign={assign} />}</Load></Card>
      {dialog}
    </Page>
  );
}

const A_TONE: Record<Assignment['status'], Tone> = { assigned: 'blue', overdue: 'red', completed: 'green', cancelled: 'gray' };

export function AssignmentTable({ items, onNew }: { items: Assignment[]; onNew?: () => void }) {
  const toast = useToast();
  const update = useAdminMutation(({ id, status }: { id: string; status: string }) => adminApi.patch(`/assignments/${id}`, { status }), (_, v) => toast(`Assignment ${v.status}`));
  if (!items.length) return <Empty icon={ClipboardList} title="No assignments here" text="Assign a bot or skill drill to reps or a whole team." action={onNew ? { label: 'Assign drill', onClick: onNew } : { label: 'Assign drill', href: '/admin/overview/assignments?new=1' }} />;
  return (
    <>
      {update.error ? <div className="p-3"><InlineError message={update.error.message} onDismiss={update.reset} /></div> : null}
      <Paged items={items}>{(page) => (
        <Table head={['Drill', 'Rep', 'Source', 'Status', 'Due', '']}>
          {page.map((a) => (
            <tr key={a.id}>
              <td className={`${TD} min-w-[200px]`}><Strong>{a.title}</Strong>{a.note ? <Sub className="line-clamp-2">{a.note}</Sub> : null}</td>
              <td className={TD}>{a.rep_name}{a.team_name ? <Sub>{a.team_name}</Sub> : null}</td>
              <td className={`${TD} whitespace-nowrap ${MUTED}`}>{human(a.source_type)}</td>
              <td className={TD}><Badge tone={A_TONE[a.status]}>{human(a.status)}</Badge></td>
              <td className={`${TD} whitespace-nowrap`}>{a.completed_at ? `Done ${day(a.completed_at)}` : day(a.due_at)}</td>
              <td className={TD}>
                {a.editable && (a.status === 'assigned' || a.status === 'overdue') ? (
                  <div className="flex justify-end gap-2">
                    <button type="button" className={QUIET_BTN} disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: 'completed' })}>Mark done</button>
                    <button type="button" className={QUIET_BTN} disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: 'cancelled' })}>Cancel</button>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </Table>
      )}</Paged>
    </>
  );
}

export function AssignmentsPage() {
  const [team, setTeam] = useState('');
  const [status, setStatus] = useState('open');
  const [isNew, setNew] = useParam('new');
  const q = useAdminQuery<Assignment[]>(`/assignments${qs({ team_id: team })}`);
  const match = (a: Assignment, s: string) => s === 'all' || (s === 'open' ? a.status === 'assigned' || a.status === 'overdue' : a.status === s);
  return (
    <Page title="Manager Assignments" meta="Drills assigned to your reps" actions={<><TeamFilter value={team} onChange={setTeam} /><button type="button" className={PRIMARY_BTN} onClick={() => setNew('1')}>Assign drill</button></>}>
      <AssignTraining />
      <div className="flex flex-wrap gap-2">
        {['open', 'overdue', 'completed', 'cancelled', 'all'].map((s) => <FilterChip key={s} on={status === s} count={q.data?.filter((a) => match(a, s)).length} onClick={() => setStatus(s)}>{human(s)}</FilterChip>)}
      </div>
      <Card><Load q={q} rows={6}>{(rows) => <AssignmentTable items={rows.filter((a) => match(a, status))} onNew={() => setNew('1')} />}</Load></Card>
      {isNew ? <AssignDialog onClose={() => setNew(null)} /> : null}
    </Page>
  );
}
