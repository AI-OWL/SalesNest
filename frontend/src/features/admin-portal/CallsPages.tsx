'use client';

import Link from 'next/link';
import { CalendarClock, Download, FileText, Headset, Trash2 } from 'lucide-react';
import { adminApi, saveBlob, toCsv, useAdminContext, useAdminMutation, useAdminQuery, useUpcomingMeetings } from './api';
import { AssignmentTable } from './OverviewPages';
import type { Assignment, Brief, CrmPreview, CrmSource, SkillKey } from './types';
import { Card, Empty, Field, InlineError, Input, joined, Load, MUTED, NumField, Page, Paged, plural, PRIMARY_BTN, QUIET_BTN, Row, Rows, Select, SettingsForm, Strong, Sub, Table, TD, Toggle, useToast, when } from './ui';

const CRM: [CrmSource, string][] = [['summary', 'Call summary'], ['outcome', 'Outcome'], ['overall', 'Overall score'], ['objections', 'Objections'], ['client_name', 'Client name'], ['occurred_at', 'Call date'], ['weakest_skill', 'Weakest skill']];
const Remove = ({ onClick }: { onClick: () => void }) => <button type="button" aria-label="Remove rule" className={`${QUIET_BTN} w-8 px-0`} onClick={onClick}><Trash2 className="size-3.5" aria-hidden /></button>;

export function CrmRules() {
  const q = useAdminQuery<CrmPreview>('/crm-preview');
  return (
    <>
      <SettingsForm section="automation_rules" title="CRM auto-fill rules" hint="Map call insights to CRM fields. SalesNest prepares the values for export and doesn’t write to your CRM." valid={(v) => new Set(v.crm_rules.map((r) => r.target_field.trim().toLowerCase())).size < v.crm_rules.length ? 'Each CRM field can be mapped once.' : null}>
        {(v, set) => {
          const edit = (i: number, p: object) => set({ crm_rules: v.crm_rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
          return <>
            {!v.crm_rules.length ? <p className={MUTED}>No mappings yet. Add one to choose which insight fills which CRM field.</p> : null}
            {v.crm_rules.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input type="checkbox" aria-label="Enabled" className="accent-[color:var(--blue)]" checked={r.enabled} onChange={(e) => edit(i, { enabled: e.target.checked })} />
                <Select label="Insight" className="w-44" value={r.source} options={CRM} onChange={(source) => edit(i, { source })} />
                <span aria-hidden className={MUTED}>→</span>
                <Input required aria-label="CRM field" placeholder="CRM field name" maxLength={120} className="w-56 flex-1" value={r.target_field} onChange={(e) => edit(i, { target_field: e.target.value })} />
                <Remove onClick={() => set({ crm_rules: v.crm_rules.filter((_, j) => j !== i) })} />
              </div>
            ))}
            <div><button type="button" className={QUIET_BTN} disabled={v.crm_rules.length >= 20} onClick={() => set({ crm_rules: [...v.crm_rules, { source: 'summary', target_field: '', enabled: true }] })}>Add mapping</button></div>
          </>;
        }}
      </SettingsForm>
      <Card title="CRM preview" hint="Latest scored calls" action={q.data?.crm_preview.length ? (
        <button type="button" className={QUIET_BTN} onClick={() => { const rows = q.data!.crm_preview; saveBlob(toCsv([['Call', 'Date', ...rows[0].fields.map((f) => f.target_field)], ...rows.map((r) => [r.label, r.occurred_at, ...r.fields.map((f) => f.value)])]), 'crm-fields.csv'); }}>
          <Download className="size-3.5" aria-hidden />Export CSV
        </button>) : null}>
        <Load q={q}>{(d) => !d.analyzed ? <Empty icon={Headset} title="No scored calls yet" text={`Nothing from the last ${d.window_days} days. Connect a call provider or upload a transcript.`} action={{ label: 'Connect call providers', href: '/admin/settings/integrations?tab=call-capture' }} /> : !d.crm_preview.length ? <Empty title="Nothing to preview" text="Save at least one enabled mapping above." action={{ label: 'Open Integrations', href: '/admin/settings/integrations' }} /> : (
          <Paged items={d.crm_preview} size={10}>{(page) => (
            <Table head={['Call', ...d.crm_preview[0].fields.map((f) => f.target_field)]}>
              {page.map((r) => <tr key={r.call_id}><td className={`${TD} whitespace-nowrap`}><Strong>{r.label}</Strong><Sub>{when(r.occurred_at)}</Sub></td>{r.fields.map((f, i) => <td key={i} className={TD}><p className="line-clamp-3 min-w-[120px] max-w-sm">{f.value ?? '—'}</p></td>)}</tr>)}
            </Table>
          )}</Paged>
        )}</Load>
      </Card>
    </>
  );
}

export function DrillTriggers() {
  const skills = useAdminContext().data?.skills ?? [];
  const q = useAdminQuery<Assignment[]>('/assignments');
  return (
    <>
      <SettingsForm section="automation_rules" title="Micro-drill triggers" hint="Assigns a skill drill when a rep scores low. Checked every 5 minutes for calls from the last two days. Each call assigns at most one drill, for its weakest skill."
        valid={(v) => new Set(v.drill_triggers.map((t) => t.skill_id)).size < v.drill_triggers.length ? 'Use one trigger per skill.' : null}>
        {(v, set) => {
          const edit = (i: number, p: object) => set({ drill_triggers: v.drill_triggers.map((t, j) => (j === i ? { ...t, ...p } : t)) });
          const free = skills.find((s) => !v.drill_triggers.some((t) => t.skill_id === s.id));
          return <>
            {!v.drill_triggers.length ? <p className={MUTED}>No triggers yet. Reps only get the drills you assign by hand.</p> : null}
            {v.drill_triggers.map((t, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input type="checkbox" aria-label="Enabled" className="accent-[color:var(--blue)]" checked={t.enabled} onChange={(e) => edit(i, { enabled: e.target.checked })} />
                When <Select label="Skill" className="w-48" value={t.skill_id} options={skills} onChange={(skill_id) => edit(i, { skill_id })} />
                scores below <NumField aria-label="Threshold" className="w-20" value={t.below} onChange={(below) => edit(i, { below })} />
                <Remove onClick={() => set({ drill_triggers: v.drill_triggers.filter((_, j) => j !== i) })} />
              </div>
            ))}
            <div><button type="button" className={QUIET_BTN} disabled={!free} onClick={() => free && set({ drill_triggers: [...v.drill_triggers, { skill_id: free.id as SkillKey, below: 50, enabled: true }] })}>Add trigger</button></div>
          </>;
        }}
      </SettingsForm>
      <Card title="Auto-assigned drills">
        <Load q={q}>{(rows) => {
          const auto = rows.filter((a) => a.source_type === 'micro_drill');
          return auto.length ? <AssignmentTable items={auto} /> : <Empty title="No drills auto-assigned yet" text="Drills appear here after a real call crosses one of your triggers." action={{ label: 'Review real calls', href: '/admin/calls' }} />;
        }}</Load>
      </Card>
    </>
  );
}

// --- calendar ---

const CONNECT_CAL = { label: 'Connect Calendar', href: '/admin/settings/integrations' };

const safeLink = (url?: string | null) => (url?.startsWith('https://') ? url : null);

function useCalendar() {
  const toast = useToast();
  const ctx = useAdminContext().data;
  const limited = Boolean(ctx && ctx.visibility !== 'all_data');
  const q = useUpcomingMeetings();
  const briefs = useAdminQuery<Brief[]>(ctx && !limited ? '/calendar/briefs' : null);
  const brief = useAdminMutation((event_id: string) => adminApi.ai<Brief>('/calendar/briefs', { event_id }), () => toast('Brief ready'));
  const ahead = (q.data?.meetings ?? []).filter((m) => m.status !== 'cancelled' && Date.parse(m.start_at) >= Date.now());
  return { q, briefs, brief, ahead, limited, error: brief.error ? <InlineError message={brief.error.message} onDismiss={brief.reset} /> : null };
}

const meetingTime = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function CalendarPage() {
  const { q, briefs, brief, ahead, limited, error } = useCalendar();
  const ai = useAdminContext().data?.ai_enabled !== false;
  const d = q.data;
  const failed = d?.connected && d.message;
  return (
    <Page title="Upcoming Meetings" meta={d?.connected ? joined(d.source === 'google_meet' ? 'Google Meet' : 'Google Calendar', failed ? ahead.length > 0 && `Last synced ${when(d.synced_at)}` : `Updated ${when(d.synced_at)}`) : 'Meetings for the next 14 days'}
      actions={d?.connected ? <button type="button" className={QUIET_BTN} disabled={q.isFetching} onClick={() => void q.refetch()}>{q.isFetching ? 'Refreshing…' : 'Refresh'}</button> : null}>
      {failed ? <InlineError message={ahead.length ? "Couldn't reach Google Calendar, so these meetings are from the last sync. Reconnect it in Integrations if this continues." : "Couldn't reach Google Calendar. Reconnect it in Integrations if this continues."} onRetry={() => void q.refetch()} /> : null}
      {briefs.error ? <InlineError message={briefs.error.message} onRetry={() => void briefs.refetch()} /> : null}
      {limited ? <Sub>Preparing briefs requires access to all workspace data.</Sub> : null}
      {error}
      <Card title="Upcoming meetings">
        <Load q={q} rows={5}>{(cal) => !cal.connected ? <Empty icon={CalendarClock} title="No calendar connected" text="Connect Google Calendar to see upcoming meetings and prepare briefs." action={CONNECT_CAL} />
          : !ahead.length ? <Empty icon={CalendarClock} title="No meetings in the next 14 days" action={{ label: 'Manage connection', href: CONNECT_CAL.href }} /> : (
            <Rows>{ahead.map((m) => {
              const link = safeLink(m.meet_url) ?? safeLink(m.html_link);
              const has = briefs.data?.some((b) => b.event_id === m.event_id);
              return (
                <Row key={m.event_id}>
                  <div className="min-w-0"><Strong>{m.title}</Strong><Sub className="tabular-nums">{joined(meetingTime(m.start_at), m.has_conflict && 'Overlaps another meeting')}</Sub></div>
                  <div className="flex gap-2">
                    {link ? <a href={link} target="_blank" rel="noreferrer" className={QUIET_BTN}>Open</a> : null}
                    {has ? <Link href="/admin/calendar/briefs" className={QUIET_BTN}>View brief</Link> : null}
                    {limited ? null : (
                      <button type="button" className={has ? QUIET_BTN : PRIMARY_BTN} disabled={!ai || brief.isPending} onClick={() => brief.mutate(m.event_id)}>
                        {brief.isPending && brief.variables === m.event_id ? 'Preparing…' : has ? 'Refresh' : 'Prepare brief'}
                      </button>
                    )}
                  </div>
                </Row>
              );
            })}</Rows>
          )}</Load>
      </Card>
    </Page>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) => items.length ? (
  <div><p className="mb-1 font-medium">{title}</p><ul className={`list-disc space-y-1 pl-4 ${MUTED}`}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
) : null;

export function BriefsPage() {
  const cal = useCalendar();
  return (
    <Page title="Automated Pre-Call Briefs" meta="Briefs built from past calls with the same client and your company knowledge">
      <SettingsForm section="automation_rules" title="Automation">
        {(v, set) => <>
          <Toggle label="Prepare briefs automatically" hint="Uses the calendar connected to this workspace or to the admin who last saved settings." checked={v.auto_briefs} onChange={(auto_briefs) => set({ auto_briefs })} />
          <Field label="Hours before the meeting" className="max-w-[200px]"><NumField min={1} max={72} value={v.brief_lead_hours} onChange={(brief_lead_hours) => set({ brief_lead_hours })} /></Field>
        </>}
      </SettingsForm>
      {cal.error}
      {cal.limited ? <Card><Empty icon={FileText} title="Briefs aren’t available to you" text="Pre-call briefs require access to all workspace data." /></Card> : !cal.briefs.data?.length ? (
        <Card><Load q={cal.briefs}>{() => <Empty icon={FileText} title="No briefs yet" text="Prepare one for an upcoming meeting, or turn on automation." action={cal.q.data?.connected === false ? CONNECT_CAL : { label: 'See upcoming meetings', href: '/admin/calendar' }} />}</Load></Card>
      ) : cal.briefs.data.map((b) => (
        <Card key={b.id} pad title={b.meeting_title} hint={joined(meetingTime(b.meeting_at), b.related_calls ? `Based on ${plural(b.related_calls, 'past call')}` : 'No past calls with this client')}
          action={cal.ahead.some((m) => m.event_id === b.event_id) ? <button type="button" className={QUIET_BTN} disabled={cal.brief.isPending} onClick={() => cal.brief.mutate(b.event_id)}>Refresh</button> : null}>
          <p>{b.summary}</p>
          <div className="grid gap-4 md:grid-cols-3"><List title="Talking points" items={b.talking_points} /><List title="Questions to ask" items={b.questions} /><List title="Risks" items={b.risks} /></div>
        </Card>
      ))}
    </Page>
  );
}
