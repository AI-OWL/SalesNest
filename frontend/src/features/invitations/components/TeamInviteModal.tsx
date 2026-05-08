'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Link2, Mail, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { InviteLinkResponse, SendInvitationsResponse } from '@/features/invitations/api';

type InviteTab = 'email' | 'link';

interface TeamInviteModalProps {
  open: boolean;
  onClose: () => void;
  sending: boolean;
  initialEmail?: string | null;
  onSendInvites: (
    emails: string[],
    role: string,
    hatchRequired: boolean
  ) => Promise<SendInvitationsResponse | null>;
  onCreateInviteLink: (config: {
    role: string;
    max_uses?: number | null;
    expires_in_days?: number | null;
    hatch_required: boolean;
  }) => Promise<InviteLinkResponse | null>;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function TeamInviteModal({
  open,
  onClose,
  sending,
  initialEmail,
  onSendInvites,
  onCreateInviteLink,
}: TeamInviteModalProps) {
  const [tab, setTab] = useState<InviteTab>('email');
  const [emailInput, setEmailInput] = useState('');
  const [emails, setEmails] = useState<string[]>([]);
  const [role, setRole] = useState('salesrep');
  const [hatchRequired, setHatchRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [maxUsesInput, setMaxUsesInput] = useState('');
  const [expiresInDaysInput, setExpiresInDaysInput] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab('email');
    setError(null);
    setCopied(false);
    if (initialEmail) {
      const normalized = initialEmail.trim().toLowerCase();
      setEmailInput(normalized);
    }
  }, [open, initialEmail]);

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open, onClose]);

  const addEmail = () => {
    const normalized = emailInput.trim().toLowerCase();
    if (!normalized) return;
    if (!isValidEmail(normalized)) {
      setError('Enter a valid email address.');
      return;
    }
    if (emails.includes(normalized)) {
      setError('Email already added.');
      return;
    }
    setEmails((prev) => [...prev, normalized]);
    setEmailInput('');
    setError(null);
  };

  const allEmails = useMemo(() => {
    const normalized = emailInput.trim().toLowerCase();
    if (!normalized) return emails;
    if (!isValidEmail(normalized) || emails.includes(normalized)) return emails;
    return [...emails, normalized];
  }, [emailInput, emails]);

  const removeEmail = (email: string) => {
    setEmails((prev) => prev.filter((value) => value !== email));
  };

  const handleEmailSubmit = async () => {
    if (emailInput.trim()) addEmail();
    if (allEmails.length === 0) {
      setError('Add at least one email.');
      return;
    }
    const result = await onSendInvites(allEmails, role, hatchRequired);
    if (!result) return;
    if ((result.failed ?? []).length === 0) {
      setEmails([]);
      setEmailInput('');
      setError(null);
      onClose();
      return;
    }
    setError(result.failed.map((item) => `${item.email}: ${item.error}`).join(' · '));
  };

  const handleCreateLink = async () => {
    const result = await onCreateInviteLink({
      role,
      max_uses: maxUsesInput ? Number(maxUsesInput) : null,
      expires_in_days: expiresInDaysInput ? Number(expiresInDaysInput) : null,
      hatch_required: hatchRequired,
    });
    if (!result) return;
    setGeneratedUrl(result.url);
    setError(null);
  };

  const handleCopy = async () => {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        aria-label="Close invite modal backdrop"
      />
      <div className="relative w-full max-w-2xl rounded-2xl border border-[#242B35] bg-[#151A21] shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
        <div className="flex items-start justify-between border-b border-[#232A35] px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-white">Invite Member</h3>
            <p className="mt-1 text-sm text-slate-400">
              Invite reps by email or create a shareable link.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-slate-300 transition-all hover:bg-[#202734] hover:text-white"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="px-6 pt-4">
          <div className="flex border-b border-[#232A35]">
            <button
              type="button"
              onClick={() => setTab('email')}
              className={`relative px-3 pb-3 text-sm font-medium transition-all ${
                tab === 'email' ? 'text-[#58A6FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              By Email
              {tab === 'email' ? (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-[#58A6FF]" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setTab('link')}
              className={`relative px-3 pb-3 text-sm font-medium transition-all ${
                tab === 'link' ? 'text-[#58A6FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              By Link
              {tab === 'link' ? (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-[#58A6FF]" />
              ) : null}
            </button>
          </div>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-slate-300">Role</Label>
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className="h-10 w-full rounded-lg border border-[#232A35] bg-[#10151C] px-3 text-sm text-white"
              >
                <option value="salesrep">Sales Rep</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <label className="mt-7 inline-flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={hatchRequired}
                onChange={(event) => setHatchRequired(event.target.checked)}
                className="h-4 w-4 rounded border-[#2D333B] bg-[#0F1115] accent-[#58A6FF]"
              />
              Require Hatch onboarding
            </label>
          </div>

          {tab === 'email' ? (
            <div className="space-y-3">
              <Label className="text-slate-300">Email</Label>
              <div className="flex gap-2">
                <Input
                  value={emailInput}
                  onChange={(event) => {
                    setEmailInput(event.target.value);
                    setError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ',') {
                      event.preventDefault();
                      addEmail();
                    }
                  }}
                  placeholder="name@company.com and press Enter"
                  className="h-10 border-[#232A35] bg-[#10151C] text-white placeholder:text-slate-500"
                />
                <Button
                  type="button"
                  onClick={addEmail}
                  className="h-10 border border-[#232A35] bg-[#10151C] text-slate-200 transition-all hover:bg-[#202734]"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add
                </Button>
              </div>
              {emails.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {emails.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1 rounded-full border border-[#28303C] bg-[#10151C] px-3 py-1 text-xs text-slate-200"
                    >
                      {email}
                      <button
                        type="button"
                        onClick={() => removeEmail(email)}
                        className="text-slate-400 transition-all hover:text-white"
                        aria-label={`Remove ${email}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <Button
                type="button"
                onClick={handleEmailSubmit}
                disabled={sending || allEmails.length === 0}
                className="h-10 bg-[#58A6FF] text-white transition-all hover:bg-[#67B0FF] active:scale-[0.99]"
              >
                <Mail className="mr-2 h-4 w-4" />
                Add Member
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-slate-300">Max Uses</Label>
                  <Input
                    type="number"
                    min={1}
                    value={maxUsesInput}
                    onChange={(event) => setMaxUsesInput(event.target.value)}
                    placeholder="Unlimited"
                    className="h-10 border-[#232A35] bg-[#10151C] text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">Expires (days)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={expiresInDaysInput}
                    onChange={(event) => setExpiresInDaysInput(event.target.value)}
                    placeholder="Never"
                    className="h-10 border-[#232A35] bg-[#10151C] text-white placeholder:text-slate-500"
                  />
                </div>
              </div>
              <Button
                type="button"
                onClick={handleCreateLink}
                disabled={sending}
                className="h-10 bg-[#58A6FF] text-white transition-all hover:bg-[#67B0FF] active:scale-[0.99]"
              >
                <Link2 className="mr-2 h-4 w-4" />
                Generate Invite Link
              </Button>
              {generatedUrl ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#232A35] bg-[#10151C] p-2.5">
                  <Input
                    readOnly
                    value={generatedUrl}
                    className="h-9 border-[#232A35] bg-transparent text-white"
                  />
                  <Button
                    type="button"
                    onClick={handleCopy}
                    className="h-9 bg-[#58A6FF] px-3 text-white transition-all hover:bg-[#67B0FF]"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              ) : null}
            </div>
          )}

          {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
