'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { Bot as BotIcon, CalendarDays, Grid3x3, PhoneCall, Zap } from 'lucide-react';
import { CountUp } from '@/components/analytics/ui/CountUp';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import { CALL_TYPES, callTypeLabel } from '@/features/admin-portal/callTypes';
import {
  Act, Area, Badge, Bone, callLength, Card, Checks, Confirm, day, Empty, Field, FOCUS_RING, human, INK, InlineError, Input, joined, labelOf, LINK_BTN, lines,
  Load, Modal, MUTED, num, Paged, plural, Score, Select, Strong, Sub, SURFACE, Table, TD, TEXT_LINK, TONE, toneFor, useParam, useToast, when,
} from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { rev, useAct, useCtx, useDeals, useOverviewKpis, useRev, type Bot, type Call, type CallDetail, type Ctx, type Drill, type Kpis, type Meeting, type Practice } from './api';
import { AiTitle, blank, Btn, Bullets, Err, GradeView, H3, money, opts, Quote, Screen, useLinks } from './shared';

const RANGES: [string, string][] = [['7', '7 days'], ['30', '30 days'], ['90', '90 days']];
const SOURCE = { real_call: 'Real call', practice: 'Practice', micro_drill: 'Micro-drill' };
const callTitle = (c: Call) => c.title || SOURCE[c.source];

function useSkill() {
  const skills = useCtx().data?.skills;
  return (k: string) => labelOf(skills, k);
}

// --- overview ---

function Kpi({ i, label, value, note, cta }: { i: number; label: string; value: string; note: string; cta: { label: string; href: string } }) {
  const reduce = useReducedMotion();
  return (
    <motion.section className={cn(SURFACE, 'flex min-h-[132px] flex-col gap-1 p-4')} initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay: i * 0.05 }}>
      <h2 className={cn('text-[13px] font-medium', MUTED)}>{label}</h2>
      <p className={cn('text-[24px] font-semibold leading-8 tabular-nums', INK)}><CountUp value={value} /></p>
      <Sub className="flex-1">{note}</Sub>
      <Link href={cta.href} className={cn(LINK_BTN, 'w-fit')}>{cta.label}</Link>
    </motion.section>
  );
}

function KpiGrid({ k }: { k: Kpis }) {
  const l = useLinks();
  const skill = useSkill();
  const total = k.real_calls + k.practice_sessions;
  const start = l.admin ? { label: 'Upload a call', href: l.capture } : { label: 'Start a drill', href: l.practice };
  const [top, ...rest] = k.pipeline;
  const cards = [
    { label: 'Calls', value: num(total), note: total ? `${plural(k.real_calls, 'real call')}, ${plural(k.practice_sessions, 'practice session')}` : 'No calls in this period.', cta: total ? { label: 'View calls', href: l.calls } : start },
    { label: 'Average score', value: num(k.avg_score), note: k.avg_score == null ? 'Nothing scored yet.' : `${num(k.pass_rate, '%')} passed`, cta: k.avg_score == null ? start : { label: 'See scores', href: l.calls } },
    { label: 'Focus skill', value: k.weakest_skill ? skill(k.weakest_skill) : '—', note: k.weakest_skill ? `Averaging ${k.skills[k.weakest_skill]}` : 'Appears after a scored call.', cta: k.weakest_skill ? { label: l.admin ? 'Assign a drill' : 'Practice it', href: l.practice } : start },
    { label: 'Open pipeline', value: top ? money(top.value, top.currency) : '0', note: top ? joined(plural(k.open_deals, 'open deal'), ...rest.map((r) => `+ ${money(r.value, r.currency)}`)) : 'No open deals.', cta: top ? { label: 'View deals', href: l.deals } : { label: 'Add a deal', href: `${l.deals}?new=1` } },
    { label: 'Awaiting review', value: num(k.pending_reviews), note: k.pending_reviews ? 'Proposed emails and CRM updates.' : 'Nothing needs approval.', cta: k.pending_reviews ? { label: 'Review now', href: l.review } : { label: 'Open deals', href: l.deals } },
    { label: 'Open drills', value: num(k.open_drills), note: `${num(k.completed_drills)} completed in this period.`, cta: { label: k.open_drills ? 'View drills' : l.admin ? 'Assign a drill' : 'Start a drill', href: l.practice } },
  ];
  return <div className={GRID}>{cards.map((c, i) => <Kpi key={c.label} i={i} {...c} />)}</div>;
}
const GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3';

function Heatmap({ k, pass }: { k: Kpis; pass?: number }) {
  const l = useLinks();
  const skill = useSkill();
  if (!k.heatmap.length) return <Empty icon={Grid3x3} title="No skill scores yet" text="Each skill fills in once a call or practice session in this period is scored." action={l.admin ? { label: 'Upload a call', href: l.capture } : { label: 'Start practicing', href: l.practice }} />;
  const keys = Object.keys(k.skills);
  return (
    <Table head={[k.heatmap_by === 'rep' ? 'Rep' : 'Week of', 'Calls', ...keys.map(skill)]}>
      {k.heatmap.map((r) => (
        <tr key={r.label}>
          <th scope="row" className={cn(TD, 'whitespace-nowrap text-left font-medium', INK)}>{k.heatmap_by === 'week' ? day(r.label) : r.label}</th>
          <td className={TD}>{r.calls}</td>
          {keys.map((s) => {
            const v = r.skills[s] ?? null;
            return <td key={s} className="p-1"><div className={cn('rounded-md py-2 text-center font-medium', v == null ? 'text-[color:var(--t3)]' : TONE[toneFor(v, pass)])}>{num(v)}</div></td>;
          })}
        </tr>
      ))}
    </Table>
  );
}

export function OverviewPage() {
  const [range, setRange] = useParam('days');
  const days = RANGES.some(([d]) => d === range) ? range! : '30';
  const q = useOverviewKpis(Number(days));
  const ctx = useCtx().data;
  const l = useLinks();
  return (
    <Screen title="Performance" meta={`Real calls and practice scored on the same rubric, last ${days} days.`} actions={<Segmented label="Period" value={days} onChange={setRange} options={RANGES} />}>
      {q.data ? <>{q.isError ? <InlineError message={`Couldn't refresh. ${q.error.message}`} onRetry={() => void q.refetch()} /> : null}<KpiGrid k={q.data} /></>
        : q.isError ? <Card><Load q={q}>{() => null}</Load></Card>
        : <div role="status" aria-label="Loading" className={GRID}>{Array.from({ length: 6 }, (_, i) => <div key={i} className={cn(SURFACE, 'flex h-[132px] flex-col gap-3 p-4')}><Bone className="h-4 w-24" /><Bone className="h-7 w-16" /><Bone className="h-3 w-40" /></div>)}</div>}
      <Card title="Skill heatmap" hint={q.data ? `Average score by ${q.data.heatmap_by}${ctx ? `. ${ctx.pass_score} and above is passing.` : '.'}` : undefined}>
        <Load q={q} height={220}>{(k) => <Heatmap k={k} pass={ctx?.pass_score} />}</Load>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Recent calls" action={<Link href={l.calls} className={TEXT_LINK}>View all</Link>}>
          <Load q={q}>{(k) => k.recent.length ? <CallList calls={k.recent} pass={ctx?.pass_score} staff={ctx?.is_admin} />
            : <Empty icon={PhoneCall} title="No recent calls" text="Recorded calls and practice sessions show up here." action={{ label: 'Upload a call', href: l.capture }} />}</Load>
        </Card>
        <Meetings limit={4} />
      </div>
    </Screen>
  );
}

// --- meetings ---

const SECTIONS = [['deal_history', 'Deal history'], ['prior_misses', 'Watch out for'], ['open_objections', 'Open objections'], ['hard_questions', 'Questions to prepare for']] as const;

function MeetingRow({ m, staff }: { m: Meeting; staff?: boolean }) {
  const l = useLinks();
  const [open, setOpen] = useState(false);
  const write = useAct(() => rev.post<Meeting>(`/integrations/meetings/${m.id}/brief`), () => setOpen(true));
  const b = m.brief;
  const me = useCtx().data?.user_id;
  const rehearsal = m.rep_id === me && b?.rehearsal_path?.startsWith('/training?') ? b.rehearsal_path : null;
  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <Strong>{m.title}</Strong>
          <Sub>{joined(when(m.start_time), staff && m.rep_name, m.attendees?.length ? plural(m.attendees.length, 'attendee') : null, m.brief_sent_at && 'Brief sent to Slack')}</Sub>
          {m.deal_id ? <Link href={l.deal(m.deal_id)} className={LINK_BTN}>{m.deal_title}</Link> : null}
        </div>
        <div className="flex gap-2">
          {m.meeting_url?.startsWith('https://') ? <a href={m.meeting_url} target="_blank" rel="noreferrer" className={cn(TEXT_LINK, 'self-center px-1')}>Join</a> : null}
          {b ? <Btn onClick={() => setOpen(!open)}>{open ? 'Hide brief' : 'View brief'}</Btn> : <Btn busy={write.isPending} onClick={() => write.mutate()}>Prepare brief</Btn>}
        </div>
      </div>
      <Err m={write} />
      {b && open ? (
        <div className="flex flex-col gap-3 rounded-lg bg-[color:var(--s3)] p-4">
          <H3><AiTitle>Pre-call brief</AiTitle></H3>
          <p className={INK}>{b.summary}</p>
          {SECTIONS.map(([k, t]) => b[k]?.length ? <div key={k} className="flex flex-col gap-1"><H3>{t}</H3><Bullets items={b[k]} /></div> : null)}
          {b.rehearsal_scenario ? <div className="flex flex-col gap-1"><H3>Rehearse</H3><p className={MUTED}>{b.rehearsal_scenario}</p></div> : null}
          <div className="flex flex-wrap gap-2">
            {rehearsal ? <Act label="Start Voice Rehearsal" href={rehearsal} /> : null}
            {m.deal_id ? <Act quiet label="Rehearse on the deal" href={l.deal(m.deal_id)} /> : null}
            <Btn busy={write.isPending} onClick={() => write.mutate()}>Rewrite brief</Btn>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function Meetings({ limit }: { limit?: number }) {
  const q = useRev<Meeting[]>(`/integrations/meetings?days=${limit ? 7 : 14}`);
  const ctx = useCtx().data;
  const l = useLinks();
  return (
    <Card title="Upcoming meetings" hint={`From connected calendars, next ${limit ? 7 : 14} days.`}>
      <Load q={q}>{(rows) => rows.length ? <ul className="divide-y divide-[color:var(--line)]">{rows.slice(0, limit).map((m) => <MeetingRow key={m.id} m={m} staff={ctx?.is_admin} />)}</ul>
        : <Empty icon={CalendarDays} title="No upcoming meetings" text="Connect a calendar to get a brief before each customer meeting." action={{ label: 'Connect a calendar', href: l.integrations }} />}</Load>
    </Card>
  );
}

export const MeetingsPage = () => <Screen title="Meeting Briefs" meta="Preparation for customer meetings on connected calendars."><Meetings /></Screen>;

// --- calls ---

function CallState({ c, pass }: { c: Call; pass?: number }) {
  if (c.evaluation_status === 'pending') return <Badge tone="blue">Scoring</Badge>;
  if (c.score == null && c.evaluation_status === 'failed') return <Badge tone="amber">Not scored</Badge>;
  return <Score v={c.score} pass={pass} />;
}

function CallList({ calls, pass, staff, onOpen }: { calls: Call[]; pass?: number; staff?: boolean; onOpen?: (id: string) => void }) {
  const l = useLinks();
  return (
    <ul className="divide-y divide-[color:var(--line)]">
      {calls.map((c) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate"><Strong>{callTitle(c)}</Strong></span>
              <span className="block truncate text-[12px] text-[color:var(--t3)]">{joined(staff && c.rep_name, SOURCE[c.source], when(c.occurred_at), callLength(c.duration_seconds), c.deal_title)}</span>
            </span>
            <CallState c={c} pass={pass} />
          </>
        );
        const cls = cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[color:var(--s3)] sm:px-5', FOCUS_RING);
        return <li key={c.id}>{onOpen ? <button type="button" className={cls} onClick={() => onOpen(c.id)}>{body}</button> : <Link href={l.call(c.id)} className={cls}>{body}</Link>}</li>;
      })}
    </ul>
  );
}

function LinkDeal({ callId }: { callId: string }) {
  const deals = useDeals('open');
  const [id, setId] = useState('');
  const toast = useToast();
  const link = useAct(() => rev.post(`/deals/${id}/calls`, { call_id: callId }), () => toast('Call linked to the deal'));
  if (!deals.data?.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <H3>Link to a deal</H3>
      <div className="flex gap-2">
        <Select label="Deal" value={id} onChange={setId} placeholder="Choose a deal" options={deals.data.map((d) => ({ id: d.id, label: d.title }))} />
        <Btn busy={link.isPending} disabled={!id} onClick={() => link.mutate()}>Link</Btn>
      </div>
      <Err m={link} />
    </div>
  );
}

function CallDrawer({ id, row, ctx, onClose }: { id: string; row?: Call; ctx?: Ctx; onClose: () => void }) {
  const q = useRev<CallDetail>(`/coaching/calls/${id}`);
  const l = useLinks();
  const skill = useSkill();
  const score = useAct(() => rev.post<CallDetail>('/coaching/evaluations', { activity_id: id }));
  const c = q.data;
  return (
    <Modal side wide title={c ? callTitle(c) : 'Call'} text={c ? joined(c.rep_name, SOURCE[c.source], when(c.occurred_at), callLength(c.duration_seconds)) : undefined} onClose={onClose}>
      <Load q={q} rows={6}>{(d) => {
        const done = d.evaluation_status === 'completed';
        return (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={cn('text-[24px] font-semibold tabular-nums', INK)}>{num(d.score)}</span>
                {d.passed != null ? <Badge tone={d.passed ? 'green' : 'amber'}>{d.passed ? 'Passed' : 'Below passing'}</Badge> : null}
                <Sub>{done ? d.scorecard_name : d.score != null ? 'Original score' : 'Not scored yet'}</Sub>
              </div>
              {!done || ctx?.is_admin ? <Btn primary={!done} busy={score.isPending} disabled={ctx?.ai_enabled === false} onClick={() => score.mutate()}>{done ? 'Rescore' : 'Score this call'}</Btn> : null}
            </div>
            {score.isPending ? <Sub>Scoring against the scorecard. This can take a minute.</Sub> : null}
            {ctx?.ai_enabled === false ? <Sub>AI scoring isn’t configured on this server.</Sub> : null}
            <Err m={score} />
            {!score.error && d.evaluation_status === 'failed' && d.evaluation_error ? <InlineError message={d.evaluation_error} /> : null}
            {d.drills.length ? (
              <div className="flex flex-col gap-2">
                <H3>Drills from this call</H3>
                {d.drills.map((x) => <div key={x.id} className="flex items-center justify-between gap-3"><span>{joined(skill(x.skill_id), x.duration_minutes ? `${x.duration_minutes} min` : null, human(x.status))}</span>{x.scenario_id && x.status === 'assigned' && d.rep_id === ctx?.user_id ? <Link href={l.play(x.scenario_id)} className={TEXT_LINK}>Start drill</Link> : <Link href={l.practice} className={TEXT_LINK}>Open drills</Link>}</div>)}
              </div>
            ) : null}
            {d.talk_ratio != null ? (
              <div className="flex flex-col gap-1.5">
                <H3>Talk ratio</H3>
                <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]"><div className="h-full bg-[color:var(--blue)]" style={{ width: `${Math.round(d.talk_ratio * 100)}%` }} /></div>
                <Sub>Rep {Math.round(d.talk_ratio * 100)}% · Buyer {100 - Math.round(d.talk_ratio * 100)}% of words spoken</Sub>
              </div>
            ) : null}
            <GradeView g={d} pass={ctx?.pass_score} skill={skill} />
            {d.competitors?.length ? <div><H3>Competitors mentioned</H3><p className={MUTED}>{d.competitors.join(', ')}</p></div> : null}
            {d.objections.length ? <div className="flex flex-col gap-1"><H3>Objections</H3><Bullets items={d.objections.map((o) => `${o.objection}${o.overcome == null ? '' : o.overcome ? ' (overcome)' : ' (unresolved)'}`)} /></div> : null}
            {row?.deal_id ? <div><H3>Deal</H3><Link href={l.deal(row.deal_id)} className={TEXT_LINK}>{row.deal_title}</Link></div> : row && d.source === 'real_call' ? <LinkDeal callId={id} /> : null}
            {d.transcript ? (
              <details>
                <summary className={cn('cursor-pointer rounded font-medium', INK, FOCUS_RING)}>Transcript</summary>
                <p className={cn('mt-2 whitespace-pre-wrap break-words', MUTED)}>{d.transcript}</p>
              </details>
            ) : <Sub>No transcript is available for this call.</Sub>}
          </>
        );
      }}</Load>
    </Modal>
  );
}

type Src = 'real' | 'practice' | 'all';
export function CallsPage() {
  const [src, setSrc] = useParam('source');
  const [open, setOpen] = useParam('call');
  const source: Src = src === 'practice' || src === 'all' ? src : 'real';
  const q = useRev<Call[]>(`/coaching/calls?source=${source}&days=90`, { keep: true });
  const ctx = useCtx().data;
  const l = useLinks();
  return (
    <Screen title={l.admin ? 'Scored Calls' : 'Real Calls'} meta="Scores, evidence, and follow-up drills from the last 90 days."
      actions={<><Segmented<Src> label="Call source" value={source} onChange={setSrc} options={[['real', 'Real calls'], ['practice', 'Practice'], ['all', 'All']]} /><Act label="Upload a call" href={l.capture} /></>}>
      <Card>
        <Load q={q} rows={6}>{(rows) => rows.length
          ? <Paged items={rows} size={20}>{(page) => <CallList calls={page} pass={ctx?.pass_score} staff={ctx?.is_admin} onOpen={setOpen} />}</Paged>
          : source === 'practice' ? <Empty icon={PhoneCall} title="No practice in the last 90 days" action={{ label: 'Start practicing', href: l.admin ? '/admin/roleplay/practice' : l.practice }} />
          : <Empty icon={PhoneCall} title="No real calls in the last 90 days" text="Connect a call recorder or dialer, or upload a recording, to get scored." action={{ label: 'Connect a recorder', href: l.integrations }} />}</Load>
      </Card>
      {open ? <CallDrawer key={open} id={open} row={q.data?.find((c) => c.id === open)} ctx={ctx} onClose={() => setOpen(null)} /> : null}
    </Screen>
  );
}

// --- practice ---

function DrillRow({ d }: { d: Drill }) {
  const l = useLinks();
  const skill = useSkill();
  const e = d.evidence;
  const done = d.status === 'completed';
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2"><Strong>{d.title}</Strong>{d.status === 'overdue' ? <Badge tone="red">Overdue</Badge> : done ? <Badge tone="green">Completed</Badge> : null}</div>
        <Sub>{joined(d.skill_id && skill(d.skill_id), d.duration_minutes ? `${d.duration_minutes} min` : null, done ? `Finished ${day(d.completed_at)}` : d.due_at && `Due ${day(d.due_at)}`)}</Sub>
        {d.note ? <p className={MUTED}>{d.note}</p> : null}
        {e?.quote && !done ? <Quote>{e.quote}</Quote> : null}
        {e?.source_id ? <Link href={l.call(e.source_id)} className={cn(LINK_BTN, 'w-fit')}>See the {e.source_type === 'real_call' ? 'call' : 'session'} this came from</Link> : null}
      </div>
      {!done && d.scenario_id ? <Act label="Start" href={l.play(d.scenario_id)} /> : null}
    </li>
  );
}

function NewDrill({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const [skill, setSkill] = useState(ctx.skills[0]?.id ?? '');
  const router = useRouter();
  const l = useLinks();
  const start = useAct(() => rev.post<{ scenario_id: string }>('/coaching/drills', { skill_id: skill }), (r) => router.push(l.play(r.scenario_id)));
  return (
    <Modal title="Start a drill" text="A short roleplay focused on one skill." onClose={onClose} onSubmit={() => start.mutate()} submit="Start drill" busy={start.isPending} error={start.error}>
      <Field label="Skill"><Select value={skill} onChange={setSkill} options={ctx.skills} /></Field>
    </Modal>
  );
}

function NewBot({ ctx, docs, onClose }: { ctx: Ctx; docs: Practice['documents']; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', call_type: '', difficulty: 'medium', language: ctx.languages[0]?.id ?? '', privacy_mode: 'private', persona_name: '', job_title: '', company: '', tone: '', situation: '', goal: '', opening_line: '', objections: '', stakeholders: '', screen_context: '' });
  const [refs, setRefs] = useState<string[]>([]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const t = (k: keyof typeof f, maxLength: number) => ({ value: f[k], maxLength, onChange: (e: { target: { value: string } }) => set(k)(e.target.value) });
  const save = useAct(() => {
    const { name, call_type, difficulty, language, privacy_mode, objections, stakeholders, ...p } = f;
    return rev.post<Bot>('/coaching/bots', { name, description: blank(p.goal), call_type: blank(call_type), difficulty, language: blank(language), privacy_mode, grounding_refs: refs,
      persona_config: { ...p, objections: lines(objections, 8), stakeholders: lines(stakeholders, 4) } });
  }, () => { toast('Bot created'); onClose(); });
  return (
    <Modal wide title="Build a buyer bot" onClose={onClose} onSubmit={() => save.mutate()} submit="Create bot" busy={save.isPending} error={save.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bot name"><Input required {...t('name', 120)} /></Field>
        <Field label="Call type"><Select value={f.call_type} onChange={set('call_type')} placeholder="Any" options={CALL_TYPES.map((c) => ({ id: c.id, label: c.one }))} /></Field>
        <Field label="Buyer name"><Input {...t('persona_name', 80)} /></Field>
        <Field label="Job title"><Input {...t('job_title', 120)} /></Field>
        <Field label="Company"><Input {...t('company', 120)} /></Field>
        <Field label="Tone"><Input placeholder="Skeptical and short on time" {...t('tone', 300)} /></Field>
        <Field label="Situation" hint="Where the conversation stands and what the buyer cares about." className="sm:col-span-2"><Area required minLength={10} {...t('situation', 3000)} /></Field>
        <Field label="Your goal"><Input {...t('goal', 500)} /></Field>
        <Field label="Buyer’s opening line"><Input placeholder="Optional" {...t('opening_line', 400)} /></Field>
        <Field label="Objections" hint="One per line, up to 8." className="sm:col-span-2"><Area rows={2} {...t('objections', 2400)} /></Field>
        {ctx.multi_party_enabled ? <Field label="Other stakeholders" hint="One per line, up to 4. For example: Dana, CFO: wants payback within a year." className="sm:col-span-2"><Area rows={2} {...t('stakeholders', 1200)} /></Field> : null}
        {ctx.screen_aware_enabled ? <Field label="What you’ll show on screen" hint="Describe your slides or demo so the buyer can question them. The bot doesn’t see your live screen." className="sm:col-span-2"><Area rows={2} {...t('screen_context', 1000)} /></Field> : null}
        <Field label="Difficulty"><Select value={f.difficulty} onChange={set('difficulty')} options={opts(['easy', 'medium', 'hard'], human)} /></Field>
        {ctx.languages.length > 1 ? <Field label="Language"><Select value={f.language} onChange={set('language')} options={ctx.languages} /></Field> : null}
        {ctx.is_admin ? <Field label="Who can use it"><Select value={f.privacy_mode} onChange={set('privacy_mode')} options={[['private', 'Only me'], ['public', 'Everyone']]} /></Field> : null}
      </div>
      {docs.length ? <div className="flex flex-col gap-1.5"><H3>Ground in knowledge</H3><Sub>Up to 5 documents the buyer draws on.</Sub><Checks max={5} value={refs} onChange={setRefs} options={docs.map((d) => ({ id: d.id, label: d.title }))} /></div> : null}
      {!ctx.multi_party_enabled || !ctx.screen_aware_enabled ? <Sub>{[!ctx.multi_party_enabled && 'Multi-party', !ctx.screen_aware_enabled && 'Screen-aware'].filter(Boolean).join(' and ')} roleplays are turned off. An admin can enable them in bot settings.</Sub> : null}
    </Modal>
  );
}

function BotRow({ b, ctx }: { b: Bot; ctx?: Ctx }) {
  const l = useLinks();
  const del = useAct(() => rev.del(`/coaching/bots/${b.id}`));
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-2">
          <Strong>{b.name}</Strong>
          {b.participants.length ? <Badge>{plural(b.participants.length + 1, 'buyer')}</Badge> : null}
          {b.screen_aware ? <Badge>Screen-aware</Badge> : null}
        </div>
        {b.description ? <p className={cn('line-clamp-2', MUTED)}>{b.description}</p> : null}
        <Sub>{joined(callTypeLabel(b.call_type), human(b.difficulty), b.is_mine ? 'Yours' : b.created_by_name, b.sessions ? plural(b.sessions, 'session') : 'Not played yet')}</Sub>
      </div>
      <div className="flex items-center gap-2">
        {b.avg_score != null ? <Score v={b.avg_score} pass={ctx?.pass_score} /> : null}
        {b.is_mine || ctx?.is_admin ? <Confirm label="Delete" title={`Delete ${b.name}?`} text="Past sessions stay in your history." run={() => del.mutateAsync()} /> : null}
        {b.scenario_id ? <Act quiet label="Practice" href={l.play(b.scenario_id, b.call_type)} /> : null}
      </div>
    </li>
  );
}

export function PracticePage() {
  const q = useRev<Practice>('/coaching/practice');
  const ctx = useCtx().data;
  const [dlg, setDlg] = useState<'drill' | 'bot' | null>(null);
  const close = () => setDlg(null);
  return (
    <Screen title="Roleplay & Micro-Drills" meta="Short drills built from moments in your own calls, plus buyer bots you can rehearse with."
      actions={ctx ? <><Act quiet label="Build a bot" onClick={() => setDlg('bot')} /><Act label="Start a drill" onClick={() => setDlg('drill')} /></> : null}>
      <Card title="Your drills" hint="A 3–5 minute drill is added when a skill on a scored call falls below your team’s threshold.">
        <Load q={q}>{(d) => d.drills.length ? <Paged items={d.drills} size={8}>{(page) => <ul className="divide-y divide-[color:var(--line)]">{page.map((x) => <DrillRow key={x.id} d={x} />)}</ul>}</Paged>
          : <Empty icon={Zap} title="No drills yet" text="Drills appear after a scored call, or you can pick a skill now." action={ctx ? { label: 'Start a drill', onClick: () => setDlg('drill') } : undefined} />}</Load>
      </Card>
      <Card title="Buyer bots" action={<Link href="/training" className={TEXT_LINK}>Training Hub</Link>}>
        <Load q={q}>{(d) => d.bots.length ? <Paged items={d.bots} size={10}>{(page) => <ul className="divide-y divide-[color:var(--line)]">{page.map((b) => <BotRow key={b.id} b={b} ctx={ctx} />)}</ul>}</Paged>
          : <Empty icon={BotIcon} title="No buyer bots yet" text="Build a private bot for a conversation you want to rehearse." action={ctx ? { label: 'Build a bot', onClick: () => setDlg('bot') } : undefined} />}</Load>
      </Card>
      {ctx && dlg === 'drill' ? <NewDrill ctx={ctx} onClose={close} /> : null}
      {ctx && dlg === 'bot' ? <NewBot ctx={ctx} docs={q.data?.documents ?? []} onClose={close} /> : null}
    </Screen>
  );
}
