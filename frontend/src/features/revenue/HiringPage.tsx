'use client';

import { useState } from 'react';
import { UserCheck } from 'lucide-react';
import { useAdminQuery } from '@/features/admin-portal/api';
import { Act, Badge, Card, Confirm, day, Empty, Field, human, INK, Input, joined, labelOf, Load, Modal, MUTED, NumField, Paged, Row, Rows, Score, Select, Strong, Sub, when, type Tone } from '@/features/admin-portal/ui';
import { rev, useAct, useCtx, useRev, type Assessment, type Practice } from './api';
import { blank, Btn, CopyBox, GradeView, H3, Screen } from './shared';

const TONES: Record<string, Tone> = { invited: 'gray', in_progress: 'blue', scoring: 'blue', completed: 'green', revoked: 'gray' };
const Status = ({ a }: { a: Assessment }) => (a.expired ? <Badge tone="amber">Expired</Badge> : <Badge tone={TONES[a.status]}>{human(a.status)}</Badge>);

function NewAssessment({ onClose }: { onClose: () => void }) {
  const practice = useRev<Practice>('/coaching/practice');
  const cards = useAdminQuery<{ id: string; name: string; is_active: boolean }[]>('/scorecards', { poll: false });
  const [f, setF] = useState({ title: '', candidate_name: '', candidate_email: '', bot_id: '', scorecard_id: '', max_turns: 12, expires_in_days: 7 });
  const t = (k: 'title' | 'candidate_name' | 'candidate_email') => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const save = useAct(() => rev.post<Assessment>('/hiring/assessments', { ...f, candidate_email: blank(f.candidate_email), scorecard_id: blank(f.scorecard_id) }));
  if (save.data?.url) {
    return (
      <Modal title="Share this link" text={`Send it to ${save.data.candidate_name}. For security it’s shown only once.`} onClose={onClose}>
        <CopyBox label="Assessment link" value={save.data.url} />
        <Sub>Expires {when(save.data.expires_at)}.</Sub>
        <div className="flex justify-end"><Btn primary onClick={onClose}>Done</Btn></div>
      </Modal>
    );
  }
  return (
    <Modal title="New assessment" text="The candidate sees the bot’s description and goal. The scenario is copied now and can’t reach your CRM or team data." onClose={onClose}
      onSubmit={() => save.mutate()} submit="Create link" busy={save.isPending} disabled={!f.bot_id} error={save.error}>
      <Field label="Assessment title"><Input required maxLength={160} {...t('title')} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Candidate name"><Input required maxLength={160} {...t('candidate_name')} /></Field>
        <Field label="Candidate email"><Input type="email" placeholder="Optional" {...t('candidate_email')} /></Field>
      </div>
      <Load q={practice} rows={1}>{(p) => {
        const bots = p.bots.filter((b) => !b.from_deal);
        return bots.length
          ? <Field label="Buyer bot" hint={bots.length < p.bots.length ? 'Deal rehearsal bots are hidden because they hold real customer details.' : undefined}><Select value={f.bot_id} onChange={(bot_id) => setF({ ...f, bot_id })} placeholder="Choose a bot" options={bots.map((b) => ({ id: b.id, label: b.name }))} /></Field>
          : <Empty title="Create a buyer bot first" text={p.bots.length ? 'Deal rehearsal bots hold real customer details, so they can’t be used for hiring.' : undefined} action={{ label: 'Open Bot Builder', href: '/admin/roleplay?new=1' }} />;
      }}</Load>
      <Field label="Scorecard"><Select value={f.scorecard_id} onChange={(scorecard_id) => setF({ ...f, scorecard_id })} placeholder="Match automatically" options={(cards.data ?? []).filter((c) => c.is_active).map((c) => ({ id: c.id, label: c.name }))} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Replies allowed"><NumField min={3} max={30} value={f.max_turns} onChange={(max_turns) => setF({ ...f, max_turns })} /></Field>
        <Field label="Link expires in (days)"><NumField min={1} max={30} value={f.expires_in_days} onChange={(expires_in_days) => setF({ ...f, expires_in_days })} /></Field>
      </div>
    </Modal>
  );
}

function Detail({ a, onClose }: { a: Assessment; onClose: () => void }) {
  const ctx = useCtx().data;
  const revoke = useAct(() => rev.del(`/hiring/assessments/${a.id}`));
  const open = a.status === 'invited' || a.status === 'in_progress';
  return (
    <Modal side wide title={a.candidate_name} text={joined(a.title, a.candidate_email)} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2"><Status a={a} />{a.result ? <Score v={a.result.score} pass={ctx?.pass_score} /> : null}<Sub>{joined(a.bot, a.scorecard)}</Sub></div>
      {a.result ? <GradeView g={a.result} pass={ctx?.pass_score} skill={(k) => labelOf(ctx?.skills, k)} /> : null}
      <H3>Transcript</H3>
      {a.transcript.length ? a.transcript.map((t, i) => <div key={i}><Sub>{t.role === 'candidate' ? a.candidate_name : 'Buyer'}</Sub><p className={`whitespace-pre-wrap break-words ${t.role === 'candidate' ? INK : MUTED}`}>{t.text}</p></div>) : <Sub>The candidate hasn’t started.</Sub>}
      {open ? <div><Confirm label="Revoke link" title="Revoke this link?" text="The candidate immediately loses access." run={() => revoke.mutateAsync()} onDone={onClose} /></div> : null}
    </Modal>
  );
}

export function HiringPage() {
  const ctx = useCtx().data;
  const allowed = ctx ? ctx.is_admin && ctx.sees_all : true;
  const q = useRev<Assessment[]>(ctx && allowed ? '/hiring/assessments' : null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shown = q.data?.find((a) => a.id === open);
  const add = { label: 'New assessment', onClick: () => setAdding(true) };
  return (
    <Screen title="Hiring Assessments" meta="Send candidates a private link to a written roleplay, scored on your scorecard." actions={allowed ? <Act {...add} /> : null}>
      <Card>
        {!allowed ? <Empty icon={UserCheck} title="Full workspace access needed" text="Only admins who can see all workspace data manage hiring assessments." /> : (
          <Load q={q}>{(rows) => rows.length ? <Paged items={rows}>{(page) => <Rows>{page.map((a) => (
            <Row key={a.id}>
              <div className="min-w-0 flex-1 basis-60"><Strong>{a.candidate_name}</Strong><Sub>{joined(a.title, a.completed_at ? `Completed ${day(a.completed_at)}` : `Expires ${day(a.expires_at)}`)}</Sub></div>
              <div className="flex items-center gap-2">{a.result ? <Score v={a.result.score} pass={ctx?.pass_score} /> : null}<Status a={a} /><Btn onClick={() => setOpen(a.id)}>Open</Btn></div>
            </Row>
          ))}</Rows>}</Paged> : <Empty icon={UserCheck} title="No assessments yet" text="Candidates practice against a buyer bot in a sandbox separate from your workspace." action={add} />}</Load>
        )}
      </Card>
      {adding ? <NewAssessment onClose={() => setAdding(false)} /> : null}
      {shown ? <Detail a={shown} onClose={() => setOpen(null)} /> : null}
    </Screen>
  );
}
