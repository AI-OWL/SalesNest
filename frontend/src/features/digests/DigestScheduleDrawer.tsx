'use client';

import { useMemo, useState } from 'react';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Field, INK, Input, Load, Modal, Select, Sub, Toggle } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import type { Cadence, Channel, Schedule, ScheduleList, ScheduleUpdate } from './useDailyDigests';

export const CADENCE_NAME: Record<Cadence, string> = { morning: 'Morning briefing', evening: 'Evening wrap-up' };
export const CHANNELS: [Channel, string][] = [['in_app', 'In-App'], ['slack', 'Slack'], ['email', 'Email']];
export const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

const HOURS = Array.from({ length: 24 }, (_, h): [string, string] => [String(h), hourLabel(h)]);
const SLACK_ID = /^[CG][A-Z0-9]{6,20}$/;

type Save = UseMutationResult<void, Error, { id: string; body: ScheduleUpdate }[]>;

const bodyOf = ({ timezone, run_hour, channels, slack_channel_id, enabled }: Schedule): ScheduleUpdate => ({
  timezone, run_hour, channels, slack_channel_id: slack_channel_id?.trim() || null, enabled,
});

function problemOf(s: Schedule, list: ScheduleList) {
  const b = bodyOf(s);
  if (!b.channels.length) return 'Choose at least one delivery channel.';
  if (b.slack_channel_id && !SLACK_ID.test(b.slack_channel_id)) return 'Slack channel IDs look like C0123ABCDEF.';
  if (b.enabled && b.channels.includes('slack') && list.slack_available && list.slack_target === 'channel' && !b.slack_channel_id)
    return 'Enter a Slack channel ID.';
  return null;
}

export function DigestScheduleDrawer({ q, save, onClose }: { q: UseQueryResult<ScheduleList>; save: Save; onClose: () => void }) {
  const close = () => { save.reset(); onClose(); };
  if (!q.data) {
    return <Modal side title="Digest schedule" onClose={close}><Load q={q}>{() => null}</Load></Modal>;
  }
  return <ScheduleForm list={q.data} save={save} onClose={close} />;
}

function ScheduleForm({ list, save, onClose }: { list: ScheduleList; save: Save; onClose: () => void }) {
  const [draft, setDraft] = useState(list.schedules);
  const zone = draft[0]?.timezone ?? 'America/New_York';
  const zones = useMemo(() => {
    const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return Array.from(new Set([zone, here, 'UTC', ...all])).sort().map((z): [string, string] => [z, z.replace(/_/g, ' ')]);
  }, [zone]);

  const set = (id: string, patch: Partial<Schedule>) => setDraft((d) => d.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const changes = draft
    .filter((s) => {
      const old = list.schedules.find((o) => o.id === s.id);
      return !old || JSON.stringify(bodyOf(old)) !== JSON.stringify(bodyOf(s));
    })
    .map((s) => ({ id: s.id, body: bodyOf(s) }));
  const invalid = draft.some((s) => problemOf(s, list));

  const available: Record<Channel, boolean> = { in_app: true, slack: list.slack_available, email: list.email_available };
  const slackHint = {
    channel: 'Posts to the channel you choose.',
    webhook: 'Posts to the channel your workspace webhook is set up for.',
    dm: 'Sent to you as a direct message.',
  }[list.slack_target];
  const hint: Record<Channel, string> = {
    in_app: 'A notification in SalesNest.',
    slack: list.slack_available ? slackHint : 'Slack posting isn’t connected for this workspace.',
    email: list.email_available ? 'Sent to your account email.' : 'Email isn’t set up on this server.',
  };

  return (
    <Modal
      side
      title="Digest schedule"
      text={draft[0]?.role_scope === 'admin'
        ? 'This schedule is shared by every admin with access to all workspace data.'
        : 'Choose when your digests are built and where they go.'}
      onClose={onClose}
      onSubmit={() => save.mutate(changes, { onSuccess: onClose })}
      busy={save.isPending}
      disabled={!changes.length || invalid}
      error={save.error}
    >
      <Field label="Timezone" hint="Applies to both digests.">
        <Select value={zone} options={zones} onChange={(timezone) => setDraft((d) => d.map((s) => ({ ...s, timezone })))} />
      </Field>

      {draft.map((s) => {
        const problem = problemOf(s, list);
        return (
          <fieldset key={s.id} className="flex min-w-0 flex-col gap-4 rounded-xl border border-[color:var(--line2)] p-4">
            <legend className="sr-only">{CADENCE_NAME[s.cadence]}</legend>
            <Toggle
              label={CADENCE_NAME[s.cadence]}
              hint={s.enabled ? `Every day at ${hourLabel(s.run_hour)}` : 'Off'}
              checked={s.enabled}
              onChange={(enabled) => set(s.id, { enabled })}
            />
            {s.enabled || problem ? (
              <>
                <Field label="Time">
                  <Select value={String(s.run_hour)} options={HOURS} onChange={(h) => set(s.id, { run_hour: Number(h) })} />
                </Field>
                <div role="group" aria-label="Delivery channels" className="flex flex-col gap-2.5">
                  <span className={cn('text-[12px] font-medium', INK)}>Deliver to</span>
                  {CHANNELS.map(([ch, label]) => {
                    const on = s.channels.includes(ch);
                    const off = !on && !available[ch];
                    return (
                      <label key={ch} className={cn('flex items-start gap-2.5', off ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-[color:var(--blue)]"
                          checked={on}
                          disabled={off}
                          onChange={() => set(s.id, { channels: on ? s.channels.filter((c) => c !== ch) : [...s.channels, ch] })}
                        />
                        <span>
                          <span className={cn('block font-medium', INK)}>{label}</span>
                          <span className="block text-[12px] text-[color:var(--t3)]">{hint[ch]}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {s.channels.includes('slack') && list.slack_target === 'channel' ? (
                  <Field label="Slack channel ID" hint="Find it at the bottom of the channel’s About tab, and invite the SalesNest bot to that channel.">
                    <Input
                      value={s.slack_channel_id ?? ''}
                      placeholder="C0123ABCDEF"
                      maxLength={21}
                      onChange={(e) => set(s.id, { slack_channel_id: e.target.value.trim().toUpperCase() })}
                    />
                  </Field>
                ) : null}
                {problem ? <p role="alert" className="text-[12px] text-[color:var(--r)]">{problem}</p> : null}
              </>
            ) : null}
          </fieldset>
        );
      })}
      <Sub>Digests with no activity aren’t sent.</Sub>
    </Modal>
  );
}
