'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Bell, BarChart2, Moon, Shield, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import {
  US_PROFILE_TIMEZONE_OPTIONS,
  normalizeUsMainlandTimezone,
} from '@/config/us-timezones';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  updateNotifications,
  type NotificationTrigger,
  type NotificationsTab as NotificationsTabData,
  type SettingsAdminPayload,
} from '../api';
import { formatExactDate } from '../shared';

const FREQUENCY_OPTIONS: Record<string, { value: string; label: string }[]> = {
  store_health_change: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Weekly digest only' },
  ],
  turnover_risk: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Weekly digest only' },
  ],
  manager_disengagement: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Weekly digest only' },
  ],
  dna_staleness: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Weekly digest only' },
  ],
  pending_approvals: [
    { value: 'remind_after_1_day', label: 'Remind after 1 day' },
    { value: 'remind_after_3_days', label: 'Remind after 3 days' },
    { value: 'remind_after_7_days', label: 'Remind after 7 days' },
  ],
  weekly_digest: [
    { value: 'weekly', label: 'Weekly' },
    { value: 'biweekly', label: 'Every two weeks' },
  ],
  benchmark_update: [
    { value: 'monthly', label: 'Monthly when peer data refreshes' },
    { value: 'quarterly', label: 'Quarterly' },
  ],
};

const TRIGGER_DESC: Record<string, string> = {
  store_health_change: 'When a rooftop moves into yellow or red',
  turnover_risk: 'When drop off or retention risk is flagged',
  manager_disengagement: 'When coaching lag at a store is high',
  dna_staleness: 'When Company Information is stale or weak',
  pending_approvals: 'When a DNA or module approval is still waiting',
  weekly_digest: 'Scheduled portfolio digest email and inbox rollup',
  benchmark_update: 'When peer comparison data refreshes (not sent until that feed exists)',
};

const GROUPS: { label: string; icon: typeof Bell; keys: string[] }[] = [
  {
    label: 'Portfolio alerts',
    icon: Bell,
    keys: ['store_health_change', 'turnover_risk', 'manager_disengagement'],
  },
  {
    label: 'Training and approvals',
    icon: Users,
    keys: ['dna_staleness', 'pending_approvals'],
  },
  {
    label: 'Digest and benchmarks',
    icon: BarChart2,
    keys: ['weekly_digest', 'benchmark_update'],
  },
];

export function NotificationsTab({
  data,
  onApplied,
  hideTitle = false,
}: {
  data: NotificationsTabData;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
  hideTitle?: boolean;
}) {
  const [triggers, setTriggers] = useState<NotificationTrigger[]>(data.triggers);
  const [digestFrequency, setDigestFrequency] = useState(
    data.global_settings.digest_frequency || 'weekly',
  );
  const [quietStart, setQuietStart] = useState(data.global_settings.quiet_hours.start);
  const [quietEnd, setQuietEnd] = useState(data.global_settings.quiet_hours.end);
  const [exemptHigh, setExemptHigh] = useState(
    data.global_settings.quiet_hours.exempt_high_severity,
  );
  const [muted, setMuted] = useState(Boolean(data.global_settings.master_mute_until));
  const [muteUntil, setMuteUntil] = useState(
    data.global_settings.master_mute_until
      ? data.global_settings.master_mute_until.slice(0, 10)
      : '',
  );
  const [timezone, setTimezone] = useState(() =>
    normalizeUsMainlandTimezone(
      data.global_settings.timezone || undefined,
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'America/New_York',
    ),
  );

  const save = useMutation({
    mutationFn: async () => {
      const masterMute =
        muted && muteUntil
          ? new Date(`${muteUntil}T23:59:59`).toISOString()
          : muted
            ? new Date(Date.now() + 7 * 86_400_000).toISOString()
            : null;
      const res = await updateNotifications({
        triggers,
        global_settings: {
          digest_frequency: digestFrequency,
          quiet_hours: {
            start: quietStart,
            end: quietEnd,
            exempt_high_severity: exemptHigh,
          },
          master_mute_until: masterMute,
          timezone,
        },
      });
      if (res.error || !res.data) throw new Error(res.error || 'Save failed');
      return res.data;
    },
    onSuccess: (payload) => onApplied(payload, 'Saved'),
  });

  const patchTrigger = (category: string, patch: Partial<NotificationTrigger>) => {
    setTriggers((prev) =>
      prev.map((t) => (t.trigger_category === category ? { ...t, ...patch } : t)),
    );
  };

  const patchChannel = (category: string, channel: 'email' | 'in_app', value: boolean) => {
    setTriggers((prev) =>
      prev.map((t) =>
        t.trigger_category === category
          ? { ...t, channels: { ...t.channels, [channel]: value } }
          : t,
      ),
    );
  };

  const byKey = Object.fromEntries(triggers.map((t) => [t.trigger_category, t]));

  return (
    <div className="space-y-6">
      {!hideTitle ? (
        <>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Notifications</h1>
            <p className="mt-1 text-muted-foreground">
              Control how and when SalesNest notifies you.
            </p>
          </div>
          <div className="h-px bg-border" />
        </>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Mute all notifications</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pause email and inbox rollups until the date you choose
              </p>
            </div>
            <Switch
              className="data-checked:bg-[color:var(--t1)]"
              checked={muted}
              onCheckedChange={(v) => {
                setMuted(v);
                if (v && !muteUntil) {
                  const d = new Date();
                  d.setDate(d.getDate() + 7);
                  setMuteUntil(d.toISOString().slice(0, 10));
                }
              }}
            />
          </div>
          {muted ? (
            <div className="mt-4 max-w-[12rem]">
              <label className="mb-1 block text-xs text-muted-foreground">Paused until</label>
              <input
                type="date"
                value={muteUntil}
                onChange={(e) => setMuteUntil(e.target.value)}
                className={SETTINGS_INPUT_CLASS}
              />
              {muteUntil ? (
                <p className="mt-1 text-xs text-[color:var(--a)]">
                  Paused until {formatExactDate(muteUntil)}
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {GROUPS.map(({ label, icon: GroupIcon, keys }) => (
        <Card key={label}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
              <GroupIcon className="h-4 w-4 shrink-0 text-[color:var(--t2)]" />
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {keys.map((key) => {
              const t = byKey[key];
              if (!t) return null;
              const freqs = FREQUENCY_OPTIONS[key] || [];
              return (
                <div key={key} className="border-b border-border py-4 last:border-0">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1 pr-4">
                      <p className="text-sm font-semibold text-foreground">{t.label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {TRIGGER_DESC[key] || ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <span className="text-sn-xs font-bold tracking-wide text-muted-foreground">
                        ON
                      </span>
                      <Switch
                        className="data-checked:bg-[color:var(--t1)]"
                        checked={t.enabled}
                        onCheckedChange={(v) => patchTrigger(key, { enabled: v })}
                      />
                    </div>
                  </div>
                  {t.enabled ? (
                    <div className="mt-3 flex flex-wrap items-end gap-4">
                      <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={Boolean(t.channels.email)}
                          onChange={(e) => patchChannel(key, 'email', e.target.checked)}
                        />
                        Email
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={Boolean(t.channels.in_app)}
                          onChange={(e) => patchChannel(key, 'in_app', e.target.checked)}
                        />
                        In app
                      </label>
                      {freqs.length > 0 ? (
                        <div className="min-w-[14rem] flex-1">
                          <OwnerSelect
                            value={t.frequency || freqs[0]?.value || ''}
                            onValueChange={(v) => patchTrigger(key, { frequency: v })}
                            ariaLabel="Frequency"
                            className="w-full"
                            options={freqs.map((f) => ({ value: f.value, label: f.label }))}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
            <Shield className="h-4 w-4 shrink-0 text-[color:var(--t2)]" />
            Delivery
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Digest frequency</label>
              <OwnerSelect
                value={digestFrequency}
                onValueChange={setDigestFrequency}
                ariaLabel="Digest frequency"
                className="w-full"
                options={[
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'biweekly', label: 'Every two weeks' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Timezone</label>
              <OwnerSelect
                value={timezone}
                onValueChange={(v) =>
                  setTimezone(normalizeUsMainlandTimezone(v, v))
                }
                ariaLabel="Timezone"
                className="w-full"
                options={US_PROFILE_TIMEZONE_OPTIONS.map((opt) => ({
                  value: opt.iana,
                  label: `${opt.shortcuts} · ${opt.title}`,
                }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Quiet hours start</label>
              <input
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Quiet hours end</label>
              <input
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm text-foreground">
            <span className="inline-flex items-center gap-2">
              <Moon className="size-3.5 text-muted-foreground" aria-hidden />
              High severity items still notify during quiet hours
            </span>
            <Switch
              className="data-checked:bg-[color:var(--t1)]"
              checked={exemptHigh}
              onCheckedChange={setExemptHigh}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Quiet hours use your timezone, not each store. SMS is not available yet.
          </p>
        </CardContent>
      </Card>

      <div className="sticky bottom-4 flex justify-end">
        <button
          type="button"
          className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2 text-sn-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)] disabled:opacity-50"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Saving…' : 'Save preferences'}
        </button>
      </div>
    </div>
  );
}
