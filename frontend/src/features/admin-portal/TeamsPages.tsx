'use client';

import { useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { adminApi, useAdminContext, useAdminMutation, useAdminQuery } from './api';
import { CrmRules, DrillTriggers } from './CallsPages';
import { ActivityFeed } from './OverviewPages';
import { MoreLink } from './shared';
import type { Visibility, VisibilityData } from './types';
import { Card, Empty, Field, human, InlineError, Input, Load, NumField, Page, Paged, QUIET_BTN, Select, SettingsForm, Strong, Sub, Submit, Table, TD, Toggle, useToast } from './ui';

const INVITE = { label: 'Invite Rep', href: '/admin/teams/invites' };
const roleName = (r: string) => (r === 'salesrep' ? 'Rep' : human(r));

const SCOPES: [Visibility, string][] = [['all_data', 'All data'], ['team_only', 'Team only'], ['personal_only', 'Personal only']];
const scopeName = (v: string) => SCOPES.find((s) => s[0] === v)?.[1] ?? v;

export function VisibilityPage() {
  const q = useAdminQuery<VisibilityData>('/visibility');
  const me = useAdminContext().data;
  const canEdit = me?.visibility === 'all_data';
  const toast = useToast();
  const [form, setForm] = useState({ user_id: '', team_id: '', visibility_scope: 'team_only' });
  const add = useAdminMutation(() => adminApi.post('/visibility/managers', form), () => { toast('Access saved'); setForm({ ...form, user_id: '' }); });
  const change = useAdminMutation(({ id, body }: { id: string; body?: object }) => body ? adminApi.patch(`/visibility/memberships/${id}`, body) : adminApi.del(`/visibility/memberships/${id}`), () => toast('Access updated'));
  return (
    <Page title="Role-Based Data Visibility" meta={me ? `Your access: ${scopeName(me.visibility)}` : 'Decide whose data each admin can see'}>
      <Card pad><p className="text-[color:var(--t2)]">Admins see all data until you scope them to a team. Owners always see everything, and reps see only their own data. These limits apply to Coaching Moments, Assignments, Report Builder, Kota, and the other newly added pages. Overview, Analytics, Your Team, and Real Call Capture still show the whole workspace.</p></Card>
      {change.error ? <InlineError message={change.error.message} onDismiss={change.reset} /> : null}
      {q.data && me && canEdit ? (
        <Card title="Scope an admin to a team">
          {!me.teams.length ? <Empty icon={Users} title="Create a team first" action={{ label: 'Create team', href: '/admin/teams?tab=teams&create=1' }} /> : (() => {
            const admins = q.data.admins;
            if (!admins.length) return <Empty icon={ShieldCheck} title="No other admins to scope" text="Invite another admin to limit what they can see." action={{ label: 'Invite teammate', href: INVITE.href }} />;
            return (
              <form className="flex flex-col gap-3 p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
                <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <Field label="Admin"><Select value={form.user_id} placeholder="Choose an admin" options={admins} onChange={(user_id) => setForm({ ...form, user_id })} /></Field>
                  <Field label="Team"><Select value={form.team_id} placeholder="Choose a team" options={me.teams} onChange={(team_id) => setForm({ ...form, team_id })} /></Field>
                  <Field label="Can see"><Select value={form.visibility_scope} options={SCOPES} onChange={(visibility_scope) => setForm({ ...form, visibility_scope })} /></Field>
                  <Submit busy={add.isPending} disabled={!form.user_id || !form.team_id}>Save access</Submit>
                </div>
                {add.error ? <InlineError message={add.error.message} /> : null}
              </form>
            );
          })()}
        </Card>
      ) : null}
      <Card title="Team memberships">
        <Load q={q} rows={5}>{(d) => d.memberships.length ? (
          <Paged items={d.memberships}>{(page) => (
            <Table head={['Person', 'Team', 'Team role', 'Can see', '']}>
              {page.map((m) => {
                const rep = m.workspace_role === 'salesrep';
                const edit = canEdit && m.user_id !== me?.user_id;
                return (
                  <tr key={m.id}>
                    <td className={TD}><Strong>{m.name}</Strong><Sub>{roleName(m.workspace_role)}</Sub></td>
                    <td className={TD}>{m.team_name}</td>
                    <td className={TD}>{edit && rep ? <Select label={`Role for ${m.name}`} className="h-8 w-28" disabled={change.isPending} value={m.role} options={[['member', 'Member'], ['lead', 'Lead']]} onChange={(role) => change.mutate({ id: m.id, body: { role } })} /> : human(m.role)}</td>
                    <td className={TD}>{edit && !rep ? <Select label={`Access for ${m.name}`} className="h-8 w-36" disabled={change.isPending} value={m.visibility_scope} options={SCOPES} onChange={(visibility_scope) => change.mutate({ id: m.id, body: { visibility_scope } })} /> : scopeName(m.visibility_scope)}</td>
                    <td className={`${TD} text-right`}>{canEdit && m.role === 'manager' ? <button type="button" className={QUIET_BTN} disabled={change.isPending} onClick={() => change.mutate({ id: m.id })}>Remove scope</button> : null}</td>
                  </tr>
                );
              })}
            </Table>
          )}</Paged>
        ) : <Empty icon={Users} title="Nobody is on a team yet" action={{ label: 'Manage teams', href: '/admin/teams?tab=teams' }} />}</Load>
      </Card>
    </Page>
  );
}

// --- settings ---

export function WorkspaceSettingsPage() {
  const ctx = useAdminContext();
  return (
    <Page title="Workspace Settings" meta={ctx.data?.org_name ?? 'Defaults for this workspace'}>
      <SettingsForm section="defaults" title="Scoring defaults" hint="Used in Coaching Moments, Report Builder, Kota, and assignments. Overview and Analytics keep their own scoring.">
        {(v, set) => (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Pass score" hint="Calls at or above this pass in reports."><NumField value={v.pass_score} onChange={(pass_score) => set({ pass_score })} /></Field>
            <Field label="Concern threshold" hint="Calls below this become coaching moments."><NumField value={v.concern_score} onChange={(concern_score) => set({ concern_score })} /></Field>
            <Field label="Default days to finish a drill"><NumField min={1} max={90} value={v.default_due_days} onChange={(default_due_days) => set({ default_due_days })} /></Field>
          </div>
        )}
      </SettingsForm>
      <ActivityFeed limit={8} />
    </Page>
  );
}

const SCOPE = 'Applies to Coaching Moments, Playlists, Report Builder, Kota, and automations';

export const TriggersPage = () => <Page title="Drill Triggers" meta="Assign practice automatically after a weak real call"><DrillTriggers /></Page>;
export const CrmRulesPage = () => <Page title="CRM Auto-Fill" meta="Turn call insights into CRM-ready fields"><CrmRules /></Page>;

export function RoutingPage() {
  const ctx = useAdminContext();
  return (
    <Page title="Routing Settings" meta={SCOPE} actions={<MoreLink href="/admin/settings/integrations?tab=call-capture">Manage call providers</MoreLink>}>
      <SettingsForm section="routing_rules" title="Routing rules" hint="Excluded calls stay in Real Call Capture, Overview, and Analytics.">
        {(v, set) => <>
          <Field label="Minimum call length (seconds)" className="max-w-xs"><NumField max={3600} value={v.min_duration_seconds} onChange={(min_duration_seconds) => set({ min_duration_seconds })} /></Field>
          <div className="flex flex-col gap-2">
            <p className="text-[12px] font-medium">Excluded channels</p>
            <Load q={ctx} rows={1}>{(d) => {
              const all = [...new Set([...d.channels, ...v.excluded_channels])];
              return all.length ? all.map((ch) => (
                <label key={ch} className="flex w-fit cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[color:var(--blue)]" checked={v.excluded_channels.includes(ch)} onChange={(e) => set({ excluded_channels: e.target.checked ? [...v.excluded_channels, ch] : v.excluded_channels.filter((x) => x !== ch) })} />{human(ch)}</label>
              )) : <Sub>Channels appear after your first real call. <MoreLink href="/admin/settings/integrations?tab=call-capture">Connect call providers</MoreLink></Sub>;
            }}</Load>
          </div>
        </>}
      </SettingsForm>
    </Page>
  );
}

export function CallPrivacyPage() {
  return (
    <Page title="Privacy Settings" meta={SCOPE}>
      <SettingsForm section="privacy_rules" title="Privacy and retention">
        {(v, set) => <>
          <Toggle label="Hide client names" hint="Client names are removed from these views, report exports, and Kota answers. Real Call Capture still shows them." checked={v.hide_client_names} onChange={(hide_client_names) => set({ hide_client_names })} />
          <Field label="Show calls from the last (days)" hint="Leave blank to keep all history. Older calls are hidden from these views. The original recordings aren’t deleted." className="max-w-md">
            <Input type="number" min={7} max={3650} step={1} placeholder="No limit" value={v.retention_days ?? ''} onChange={(e) => set({ retention_days: e.target.value === '' ? null : e.target.valueAsNumber })} />
          </Field>
        </>}
      </SettingsForm>
    </Page>
  );
}
