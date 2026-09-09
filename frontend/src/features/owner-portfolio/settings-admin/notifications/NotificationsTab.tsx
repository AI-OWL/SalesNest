'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Bell, Moon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { cn } from '@/lib/utils';
import {
  updateNotifications,
  type NotificationTrigger,
  type NotificationsTab as NotificationsTabData,
  type SettingsAdminPayload,
} from '../api';
import { PANEL, formatExactDate } from '../shared';

const FREQUENCY_OPTIONS: Record<string, { value: string; label: string }[]> = {
  store_health_change: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Include in weekly digest only' },
  ],
  turnover_risk: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Include in weekly digest only' },
  ],
  manager_disengagement: [
    { value: 'immediate', label: 'Notify immediately' },
    { value: 'weekly', label: 'Include in weekly digest only' },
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
    { value: 'biweekly', label: 'Bi-weekly' },
  ],
  benchmark_update: [
    { value: 'monthly', label: 'Monthly when peer data refreshes' },
    { value: 'quarterly', label: 'Quarterly' },
  ],
};

export function NotificationsTab({
  data,
  onApplied,
}: {
  data: NotificationsTabData;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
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
  const [phone, setPhone] = useState(data.global_settings.phone_number || '');

  const smsAvailable = data.channel_availability.sms || Boolean(phone.trim());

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
          phone_number: phone.trim() || null,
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

  const patchChannel = (
    category: string,
    channel: 'email' | 'in_app' | 'sms',
    value: boolean,
  ) => {
    setTriggers((prev) =>
      prev.map((t) =>
        t.trigger_category === category
          ? { ...t, channels: { ...t.channels, [channel]: value } }
          : t,
      ),
    );
  };

  return (
    <div className="space-y-4">
      <div className={cn(PANEL, 'space-y-4')}>
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-[color:var(--blue)]" aria-hidden />
          <p className="text-[14px] font-semibold text-[color:var(--t1)]">Global controls</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Digest frequency
            </label>
            <OwnerSelect
              value={digestFrequency}
              onValueChange={setDigestFrequency}
              ariaLabel="Digest frequency"
              className="w-full"
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'biweekly', label: 'Bi-weekly' },
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Quiet hours start
            </label>
            <input
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Quiet hours end
            </label>
            <input
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 text-[13px] text-[color:var(--t1)]">
          <span className="inline-flex items-center gap-2">
            <Moon className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            High-severity items exempt from quiet hours
          </span>
          <Switch checked={exemptHigh} onCheckedChange={setExemptHigh} />
        </label>

        <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-3">
          <label className="flex items-center justify-between gap-3 text-[13px] font-semibold text-[color:var(--t1)]">
            Pause all notifications
            <Switch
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
          </label>
          {muted ? (
            <div className="mt-2">
              <label className="mb-1 block text-[12px] text-[color:var(--t2)]">
                Paused until
              </label>
              <input
                type="date"
                value={muteUntil}
                onChange={(e) => setMuteUntil(e.target.value)}
                className={cn(SETTINGS_INPUT_CLASS, 'max-w-[12rem]')}
              />
              {muteUntil ? (
                <p className="mt-1 text-[12px] text-[color:var(--a)]">
                  Paused until {formatExactDate(muteUntil)}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
            Phone number (for SMS)
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={cn(SETTINGS_INPUT_CLASS, 'max-w-sm')}
            placeholder="+1 555 0100"
          />
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
          By trigger
        </p>
        {triggers.map((t) => {
          const freqs = FREQUENCY_OPTIONS[t.trigger_category] || [];
          return (
            <div key={t.trigger_category} className={PANEL}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[14px] font-semibold text-[color:var(--t1)]">{t.label}</p>
                <Switch
                  checked={t.enabled}
                  onCheckedChange={(v) => patchTrigger(t.trigger_category, { enabled: v })}
                />
              </div>
              {t.enabled ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap gap-4 text-[13px]">
                    {(
                      [
                        ['email', 'Email', true],
                        ['in_app', 'In-App', true],
                        ['sms', 'SMS', smsAvailable],
                      ] as const
                    ).map(([key, label, available]) => (
                      <label
                        key={key}
                        className={cn(
                          'inline-flex items-center gap-2',
                          !available && 'opacity-50',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(t.channels[key])}
                          disabled={!available}
                          onChange={(e) =>
                            patchChannel(t.trigger_category, key, e.target.checked)
                          }
                        />
                        {label}
                        {key === 'sms' && !available ? (
                          <button
                            type="button"
                            className="text-[11px] font-medium text-[color:var(--blue)] underline"
                            onClick={() => {
                              const el = document.querySelector<HTMLInputElement>(
                                'input[placeholder="+1 555 0100"]',
                              );
                              el?.focus();
                            }}
                          >
                            add phone number to enable
                          </button>
                        ) : null}
                      </label>
                    ))}
                  </div>
                  {freqs.length > 0 ? (
                    <div className="max-w-xs">
                      <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                        Frequency
                      </label>
                      <OwnerSelect
                        value={t.frequency || freqs[0]?.value || ''}
                        onValueChange={(v) =>
                          patchTrigger(t.trigger_category, { frequency: v })
                        }
                        ariaLabel="Frequency"
                        className="w-full"
                        options={freqs.map((f) => ({
                          value: f.value,
                          label: f.label,
                        }))}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-4 flex justify-end">
        <button
          type="button"
          className={SETTINGS_PRIMARY_BUTTON}
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          Save preferences
        </button>
      </div>
    </div>
  );
}
