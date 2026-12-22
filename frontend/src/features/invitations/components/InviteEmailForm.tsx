'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Mail, Plus, Send, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import type { InvitePersonInput, SendInvitationsResponse } from '@/features/invitations/api';
import {
  SETTINGS_FIELD_LABEL,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';

interface InviteEmailFormProps {
  onSend: (invitees: InvitePersonInput[], role: string) => Promise<SendInvitationsResponse | null>;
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
    value: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Full workspace access, team, and settings',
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

const FIELD_CLASS =
  'h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:var(--bb)]';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function nameError(value: string, label: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (/\d/.test(trimmed)) return `${label} cannot contain numbers.`;
  if (!/^[A-Za-z][A-Za-z .'-]*$/.test(trimmed)) return `Enter a valid ${label.toLowerCase()}.`;
  return null;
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
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [invitees, setInvitees] = useState<InvitePersonInput[]>([]);
  const [role, setRole] = useState('salesrep');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const e = initialEmail?.trim().toLowerCase();
    if (!e) return;
    setEmailInput(e);
  }, [initialEmail]);

  const readDraft = (): InvitePersonInput | null => {
    const first = firstName.trim();
    const last = lastName.trim();
    const email = emailInput.trim().toLowerCase();
    if (!first && !last && !email) return null;
    const firstErr = nameError(first, 'First name');
    if (firstErr) {
      setError(firstErr);
      return null;
    }
    const lastErr = nameError(last, 'Last name');
    if (lastErr) {
      setError(lastErr);
      return null;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return null;
    }
    if (invitees.some((person) => person.email === email)) {
      setError('That email is already on the list.');
      return null;
    }
    if (invitees.length >= 50) {
      setError('Maximum 50 invites per batch.');
      return null;
    }
    return { first_name: first, last_name: last, email };
  };

  const addInvitee = () => {
    const person = readDraft();
    if (!person) return;
    setInvitees([...invitees, person]);
    setFirstName('');
    setLastName('');
    setEmailInput('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const draftStarted = Boolean(firstName.trim() || lastName.trim() || emailInput.trim());
    const draft = draftStarted ? readDraft() : null;
    if (draftStarted && !draft) return;
    const people = draft ? [...invitees, draft] : invitees;
    if (people.length === 0) {
      setError('Add a first name, last name, and email.');
      return;
    }
    const result = await onSend(people, role);
    const failed = result?.failed ?? [];
    if (failed.length === 0) {
      setInvitees([]);
      setFirstName('');
      setLastName('');
      setEmailInput('');
      setError(null);
    } else {
      setError(failed.map((item) => `${item.email}: ${item.error}`).join(' · '));
    }
  };

  const formDisabled = disabled || sending;
  const pendingCount = invitees.length + (firstName.trim() && lastName.trim() && emailInput.trim() ? 1 : 0);
  const labelClass =
    embedded || plain
      ? SETTINGS_FIELD_LABEL
      : 'text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t3)]';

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
                  'inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-sn-xs font-semibold transition-all sm:flex-none sm:px-4',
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
        <p className="text-sn-xs text-[color:var(--t3)]">
          {ROLES.find((r) => r.value === role)?.description ?? ''}
        </p>
      </div>

      {plain ? (
        <button
          type="submit"
          disabled={formDisabled || pendingCount === 0}
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-6 text-sn-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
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
      <div className={cn('space-y-3', fillHeight && 'min-h-0 flex-1')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="team-invite-first-name" className={labelClass}>
              First name
            </label>
            <input
              id="team-invite-first-name"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                setError(null);
              }}
              disabled={formDisabled}
              className={FIELD_CLASS}
              placeholder="Jane"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="team-invite-last-name" className={labelClass}>
              Last name
            </label>
            <input
              id="team-invite-last-name"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                setError(null);
              }}
              disabled={formDisabled}
              className={FIELD_CLASS}
              placeholder="Smith"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="team-invite-email-input" className={labelClass}>
            Email
          </label>
          <div className="flex gap-2">
            <input
              id="team-invite-email-input"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setError(null);
              }}
              disabled={formDisabled}
              className={FIELD_CLASS}
            />
            <button
              type="button"
              onClick={addInvitee}
              disabled={formDisabled || !emailInput.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] disabled:opacity-40"
            >
              <Plus className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Add</span>
            </button>
          </div>
        </div>

        {invitees.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {invitees.map((person) => (
              <li
                key={person.email}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] py-0.5 pl-2 pr-0.5 text-sn-xs font-medium text-[color:var(--t1)]"
              >
                <span className="max-w-[220px] truncate">
                  {person.first_name} {person.last_name} · {person.email}
                </span>
                <button
                  type="button"
                  onClick={() => setInvitees(invitees.filter((item) => item.email !== person.email))}
                  disabled={formDisabled}
                  className="rounded p-0.5 text-[color:var(--t3)] hover:text-[color:var(--t1)] disabled:opacity-50"
                  aria-label={`Remove ${person.email}`}
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {error ? (
          <p
            className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-3 py-2 text-sn-xs leading-snug text-[color:var(--r)]"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {disabled ? (
          <div className="flex flex-col gap-2 rounded-[10px] border border-[color:color-mix(in_oklab,var(--a)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_6%,var(--s2))] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />
              <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">
                This workspace is out of seats.
              </p>
            </div>
            <Link
              href="/billing?adjust=seats"
              className="inline-flex shrink-0 items-center justify-center rounded-[8px] bg-[color:var(--blue)] px-3 py-1.5 text-sn-xs font-semibold text-white hover:brightness-110"
            >
              Upgrade seats
            </Link>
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
            <p className="text-sn-xs text-[color:var(--t2)]">
              {pendingCount > 0 ? (
                <>
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">{pendingCount}</span>{' '}
                  {pendingCount === 1 ? 'invite' : 'invites'} ready to send
                </>
              ) : (
                'Add a first name, last name, and email to continue'
              )}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={formDisabled || pendingCount === 0}
            className={cn(
              embedded
                ? cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex h-10 w-full items-center justify-center gap-2 px-5 sm:w-auto')
                : 'inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 text-sn-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 sm:w-auto',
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
          <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Invite by email</h3>
          <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
            Enter first name, last name, and email. Teammates join after they accept.
          </p>
        </div>
        <Mail className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
      </div>
      <div className="px-5 py-5">{form}</div>
    </section>
  );
}
