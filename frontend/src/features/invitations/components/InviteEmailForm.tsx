'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Send, X } from 'lucide-react';
import type { SendInvitationsResponse } from '@/features/invitations/api';

interface InviteEmailFormProps {
  onSend: (
    emails: string[],
    role: string,
    hatchRequired: boolean
  ) => Promise<SendInvitationsResponse | null>;
  sending: boolean;
  disabled?: boolean;
  /** Prefill from query (e.g. Hatch setup → /team/invite?email=) */
  initialEmail?: string | null;
}

export function InviteEmailForm({ onSend, sending, disabled, initialEmail }: InviteEmailFormProps) {
  const [emailInput, setEmailInput] = useState('');
  const [emails, setEmails] = useState<string[]>([]);
  const [role, setRole] = useState('salesrep');
  const [hatchRequired, setHatchRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const e = initialEmail?.trim();
    if (!e) return;
    setEmailInput(e.toLowerCase());
  }, [initialEmail]);

  const addEmail = () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setError('Invalid email address');
      return;
    }
    if (emails.includes(trimmed)) {
      setError('Email already added');
      return;
    }
    if (emails.length >= 50) {
      setError('Maximum 50 emails per batch');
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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) addEmail();
    if (emails.length === 0 && !emailInput.trim()) {
      setError('Add at least one email');
      return;
    }
    const allEmails = emailInput.trim()
      ? [...emails, emailInput.trim().toLowerCase()]
      : emails;
    const result = await onSend(allEmails, role, hatchRequired);
    const failed = result?.failed ?? [];
    if (failed.length === 0) {
      setEmails([]);
      setEmailInput('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label>Email addresses</Label>
        <div className="flex gap-2">
          <Input
            type="text"
            placeholder="Enter email and press Enter"
            value={emailInput}
            onChange={(e) => {
              setEmailInput(e.target.value);
              setError(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={disabled || sending}
            className="h-10 border-input bg-background text-sm"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addEmail}
            disabled={disabled || sending}
          >
            Add
          </Button>
        </div>
        {emails.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {emails.map((email) => (
              <span
                key={email}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-muted text-sm"
              >
                {email}
                <button
                  type="button"
                  onClick={() => removeEmail(email)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        {error && (
          <Alert variant="destructive" className="mt-2">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)] md:items-end">
        <div className="space-y-2 max-w-[180px]">
          <Label>Role</Label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={disabled || sending}
            className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="salesrep">Sales Rep</option>
            <option value="manager">Manager</option>
          </select>
        </div>

        <div className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            id="hatch-required-email"
            checked={hatchRequired}
            onChange={(e) => setHatchRequired(e.target.checked)}
            disabled={disabled || sending}
            className="h-4 w-4 rounded border-border accent-emerald-600 dark:accent-emerald-500"
          />
          <Label htmlFor="hatch-required-email" className="text-sm">
            Require Hatch onboarding
          </Label>
        </div>
      </div>

      <Button
        type="submit"
        className="gap-2 font-semibold"
        disabled={disabled || sending || (emails.length === 0 && !emailInput.trim())}
      >
        {sending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sending…
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            Send invitations ({emails.length || (emailInput.trim() ? 1 : 0)})
          </>
        )}
      </Button>
    </form>
  );
}
