'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, Plus, Send, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import type { SendInvitationsResponse } from '@/features/invitations/api';
import {
  SETTINGS_FIELD_LABEL,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';

interface InviteEmailFormProps {
  onSend: (emails: string[], role: string) => Promise<SendInvitationsResponse | null>;
  sending: boolean;
  disabled?: boolean;
  initialEmail?: string | null;
  embedded?: boolean;
  /** Standalone invite page — no outer panel or duplicate heading. */
  plain?: boolean;
  /** Stretch form to fill a flex parent (invite page two-column layout). */
  fillHeight?: boolean;
}

const ROLES = [
  {
    value: 'salesrep',
    label: 'Sales rep',
    shortLabel: 'Rep',
    description: 'Practice calls, courses, and personal progress',
    icon: Users,
  },
  {
    value: 'manager',
    label: 'Manager',
    shortLabel: 'Manager',
    description: 'Team visibility, assignments, and analytics',
    icon: UserCog,
  },
] as const;

const TEAM_PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';

const ROLE_TRACK_CLASS =
  'inline-flex w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] p-0.5 sm:w-auto dark:bg-[color:var(--s3)]';

const ROLE_OPTION_SELECTED_CLASS =
  'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-[color:var(--bb)] dark:bg-[color:var(--s2)] dark:text-[color:var(--t1)] dark:shadow-none dark:ring-[color:var(--line2)]';

const ROLE_OPTION_DEFAULT_CLASS =
  'text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--s1)_55%,transparent)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s4)]';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function InviteEmailForm({
  onSend,
  sending,
  disabled,
  initialEmail,
  embedded = false,
  plain = false,
  fillHeight = false,
}: InviteEmailFormProps) {
  const [emailInput, setEmailInput] = useState('');
  const [emails, setEmails] = useState<string[]>([]);
  const [role, setRole] = useState('salesrep');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const e = initialEmail?.trim().toLowerCase();
    if (!e) return;
    setEmailInput(e);
  }, [initialEmail]);

  const pendingCount = useMemo(() => {
    const normalized = emailInput.trim().toLowerCase();
    if (!normalized || !isValidEmail(normalized) || emails.includes(normalized)) {
      return emails.length;
    }
    return emails.length + 1;
  }, [emailInput, emails]);

  const addEmail = () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;

    if (!isValidEmail(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }
    if (emails.includes(trimmed)) {
      setError('That email is already on the list.');
      return;
    }
    if (emails.length >= 50) {
      setError('Maximum 50 emails per batch.');
      return;
    }

    setEmails([...emails, trimmed]);
    setEmailInput('');
    setError(null);
  };

  const removeEmail = (email: string) => {
    setEmails(emails.filter((e) => e !== email));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addEmail();
    }
    if (e.key === 'Backspace' && !emailInput && emails.length > 0) {
      setEmails(emails.slice(0, -1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) addEmail();
    const normalized = emailInput.trim().toLowerCase();
    const allEmails =
      normalized && isValidEmail(normalized) && !emails.includes(normalized)
        ? [...emails, normalized]
        : emails;
    if (allEmails.length === 0) {
      setError('Add at least one email address.');
      return;
    }
    const result = await onSend(allEmails, role);
    const failed = result?.failed ?? [];
    if (failed.length === 0) {
      setEmails([]);
      setEmailInput('');
      setError(null);
    } else {
      setError(failed.map((item) => `${item.email}: ${item.error}`).join(' · '));
    }
  };

  const formDisabled = disabled || sending;
  const labelClass =
    embedded || plain
      ? SETTINGS_FIELD_LABEL
      : 'text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]';

  const roleAndSubmit = (
    <div
      className={cn(
        plain
          ? 'flex flex-col gap-4 border-t border-[color:var(--line2)] pt-5 sm:flex-row sm:items-end sm:justify-between'
          : 'space-y-1.5',
        fillHeight && 'mt-auto shrink-0',
      )}
    >
      <div className={cn(plain ? 'min-w-0 flex-1 space-y-1.5' : undefined)}>
        <p className={labelClass}>Role</p>
        <div className={ROLE_TRACK_CLASS} role="radiogroup" aria-label="Invite role">
          {ROLES.map((option) => {
            const Icon = option.icon;
            const selected = role === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={formDisabled}
                onClick={() => setRole(option.value)}
                className={cn(
                  'inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-[12px] font-semibold transition-all sm:flex-none sm:px-4',
                  selected ? ROLE_OPTION_SELECTED_CLASS : ROLE_OPTION_DEFAULT_CLASS,
                  formDisabled && 'opacity-50',
                )}
              >
                <Icon
                  className={cn(
                    'size-3.5 shrink-0',
                    selected ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
                  )}
                  aria-hidden
                />
                <span className="sm:hidden">{option.shortLabel}</span>
                <span className="hidden sm:inline">{option.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[color:var(--t3)]">
          {ROLES.find((r) => r.value === role)?.description ?? ''}
        </p>
      </div>

      {plain ? (
        <button
          type="submit"
          disabled={formDisabled || pendingCount === 0}
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-6 text-[13px] font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
        >
          {sending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Sending…
            </>
          ) : (
            <>
              <Send className="size-3.5" aria-hidden />
              Send invites
            </>
          )}
        </button>
      ) : null}
    </div>
  );

  const form = (
    <form
      onSubmit={handleSubmit}
      className={cn(
        fillHeight ? 'flex h-full min-h-0 flex-1 flex-col' : 'space-y-4',
        plain && !fillHeight && 'space-y-5',
        fillHeight && 'gap-5',
      )}
    >
      <div className={cn('space-y-1.5', fillHeight && 'min-h-0 flex-1 space-y-4')}>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="team-invite-email-input" className={labelClass}>
            Email addresses
          </label>
          {emails.length > 0 ? (
            <span className="text-[11px] font-semibold tabular-nums text-[color:var(--blue)]">
              {emails.length} added
            </span>
          ) : null}
        </div>

        <div className="flex gap-2">
          <div
            className={cn(
              'flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1.5',
              'transition-[border-color] duration-150 focus-within:border-[color:var(--bb)] focus-within:ring-2 focus-within:ring-[color:var(--bb)] focus-within:ring-offset-0',
            )}
          >
            {emails.map((email) => (
              <span
                key={email}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] py-0.5 pl-2 pr-0.5 text-[11px] font-medium text-[color:var(--t1)]"
              >
                <span className="max-w-[180px] truncate">{email}</span>
                <button
                  type="button"
                  onClick={() => removeEmail(email)}
                  disabled={formDisabled}
                  className="rounded p-0.5 text-[color:var(--t3)] hover:text-[color:var(--t1)] disabled:opacity-50"
                  aria-label={`Remove ${email}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <input
              id="team-invite-email-input"
              type="email"
              autoComplete="off"
              placeholder={emails.length === 0 ? 'name@company.com' : 'Add another…'}
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setError(null);
              }}
              onKeyDown={handleKeyDown}
              disabled={formDisabled}
              className="min-w-[120px] flex-1 border-0 bg-transparent py-0.5 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:outline-none focus:ring-0"
            />
          </div>
          <button
            type="button"
            onClick={addEmail}
            disabled={formDisabled || !emailInput.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Add</span>
          </button>
        </div>
        {!plain ? (
          <p className="text-[11px] text-[color:var(--t3)]">
            Press Enter or comma to add multiple addresses.
          </p>
        ) : null}

        {error ? (
          <p
            className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-3 py-2 text-[12px] leading-snug text-[color:var(--r)]"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {disabled ? (
          <div className="flex items-start gap-2 rounded-[10px] border border-[color:color-mix(in_oklab,var(--a)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_6%,var(--s2))] px-3 py-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />
            <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
              Upgrade your plan to invite more team members.
            </p>
          </div>
        ) : null}
      </div>

      {roleAndSubmit}

      {!plain ? (
        <div
          className={cn(
            'flex flex-col gap-3 pt-1 sm:flex-row sm:items-center',
            embedded ? 'sm:justify-end' : 'border-t border-[color:var(--line2)] pt-4 sm:justify-between',
          )}
        >
          {!embedded ? (
            <p className="text-[11px] text-[color:var(--t2)]">
              {pendingCount > 0 ? (
                <>
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">{pendingCount}</span>{' '}
                  {pendingCount === 1 ? 'invite' : 'invites'} ready to send
                </>
              ) : (
                'Add at least one email to continue'
              )}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={formDisabled || pendingCount === 0}
            className={cn(
              embedded
                ? cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex h-10 w-full items-center justify-center gap-2 px-5 sm:w-auto')
                : 'inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 sm:w-auto',
            )}
          >
            {sending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Sending…
              </>
            ) : (
              <>
                <Send className="size-3.5" aria-hidden />
                Send invites
              </>
            )}
          </button>
        </div>
      ) : null}
    </form>
  );

  if (embedded || plain) return form;

  return (
    <section id="team-invite-form" className={TEAM_PANEL}>
      <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-4">
        <div>
          <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Invite by email</h3>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
            We email login credentials — teammates join your roster after they accept.
          </p>
        </div>
        <Mail className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
      </div>
      <div className="px-5 py-5">{form}</div>
    </section>
  );
}
