'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Link2, Mail, Plus, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  /** Called after all email invites sent successfully, before the modal closes. */
  onSendSuccess?: () => void;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Neutral surface + product blue focus — overrides shadcn Input focus ring (avoids teal/green hatch accent bleed). */
const MODAL_FIELD =
  'h-10 rounded-md border border-white/[0.09] bg-[#161618] text-[#f5f5f7] placeholder:text-[#86868b] shadow-none transition-colors ' +
  'focus-visible:border-[#4f8ef7] focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/25 focus-visible:ring-offset-0 ' +
  'focus-visible:outline-none md:text-sm';

export function TeamInviteModal({
  open,
  onClose,
  sending,
  initialEmail,
  onSendInvites,
  onCreateInviteLink,
  onSendSuccess,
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
      onSendSuccess?.();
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

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] isolate flex items-center justify-center p-4 sm:p-6">
      {/* Heavy dim + strong blur — portal + z-[200] so we sit above AppShell DNA strip (z-12) and other chrome */}
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-[28px] backdrop-saturate-50 [backdrop-filter:blur(28px)] [-webkit-backdrop-filter:blur(28px)]"
        aria-label="Close invite modal backdrop"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-modal-title"
        className="relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1c1c1f] shadow-[0_32px_90px_rgba(0,0,0,0.58)] sm:max-w-xl md:max-w-2xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.09] bg-[#161618] px-5 py-5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#1c1c1f]">
              <UserPlus className="h-5 w-5 text-[#4f8ef7]" aria-hidden />
            </div>
            <div className="min-w-0">
              <h3 id="invite-modal-title" className="text-lg font-semibold text-[#f5f5f7]">
                Invite Member
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#86868b]">
                Invite reps by email or create a shareable link.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 text-[#86868b] transition-all hover:bg-white/[0.06] hover:text-[#f5f5f7]"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="shrink-0 px-5 pb-0 pt-2 sm:px-6">
          <div className="flex gap-2 border-b border-white/[0.09]">
            <button
              type="button"
              onClick={() => setTab('email')}
              className={`relative px-3 pb-3 text-sm font-medium transition-all ${
                tab === 'email' ? 'text-[#4f8ef7]' : 'text-[#86868b] hover:text-[#f5f5f7]'
              }`}
            >
              By Email
              {tab === 'email' ? (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-[#4f8ef7]" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setTab('link')}
              className={`relative px-3 pb-3 text-sm font-medium transition-all ${
                tab === 'link' ? 'text-[#4f8ef7]' : 'text-[#86868b] hover:text-[#f5f5f7]'
              }`}
            >
              By Link
              {tab === 'link' ? (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-[#4f8ef7]" />
              ) : null}
            </button>
          </div>
        </div>

        {/* Height follows content; scroll only when chips / link output need space */}
        <div className="max-h-[min(72vh,calc(100vh-10rem))] overflow-y-auto px-5 pb-6 pt-5 sm:px-6 sm:pb-6">
          <div className="space-y-6">
            <div className="space-y-2.5">
              <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[#86868b]">
                Role
              </Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
                <div className="min-w-0">
                  <Select value={role} onValueChange={setRole}>
                    <SelectTrigger className="h-10 w-full rounded-md border border-white/[0.09] bg-[#161618] text-[#f5f5f7] shadow-none hover:bg-[#232326] focus-visible:border-[#4f8ef7] focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/25 focus-visible:ring-offset-0 [&_svg]:text-[#86868b]">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent className="z-[250] border border-white/[0.09] bg-[#1c1c1f] text-[#f5f5f7] shadow-xl">
                      <SelectItem value="salesrep" className="focus:bg-[#2a2a2e] focus:text-white">
                        Sales Rep
                      </SelectItem>
                      <SelectItem value="manager" className="focus:bg-[#2a2a2e] focus:text-white">
                        Manager
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex h-10 max-w-full cursor-pointer items-center gap-2.5 self-start text-sm text-[#86868b] transition-colors hover:text-[#f5f5f7] sm:max-w-[260px] sm:justify-self-end sm:pl-2">
                  <input
                    type="checkbox"
                    checked={hatchRequired}
                    onChange={(event) => setHatchRequired(event.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-white/[0.12] bg-[#161618] accent-[#4f8ef7]"
                  />
                  <span className="leading-tight">Require Hatch onboarding</span>
                </label>
              </div>
            </div>

            {tab === 'email' ? (
              <div className="space-y-2.5">
                <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[#86868b]">
                  Email
                </Label>
                <div className="flex min-w-0 items-center gap-2.5">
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
                    placeholder="name@company.com"
                    className={`min-w-0 flex-1 ${MODAL_FIELD}`}
                  />
                  <Button
                    type="button"
                    onClick={addEmail}
                    className="h-10 shrink-0 rounded-md border border-white/[0.09] bg-[#161618] px-3.5 text-sm font-medium text-[#f5f5f7] shadow-none transition-all hover:bg-[#232326] focus-visible:border-[#4f8ef7] focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/25 focus-visible:ring-offset-0 sm:px-4"
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    Add
                  </Button>
                </div>
                <p className="text-xs leading-normal text-[#616163]">
                  Press Enter or comma after each address.
                </p>
                {emails.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {emails.map((email) => (
                      <span
                        key={email}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-[#161618] px-3 py-1 text-xs text-[#f5f5f7]"
                      >
                        {email}
                        <button
                          type="button"
                          onClick={() => removeEmail(email)}
                          className="text-[#86868b] transition-all hover:text-[#f5f5f7]"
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
                  className="mt-3 flex h-11 w-full items-center justify-center rounded-lg border-0 bg-[#4f8ef7] text-[15px] font-medium text-white shadow-none transition-all hover:bg-[#3d7de0] active:scale-[0.99] disabled:opacity-40"
                >
                  <Mail className="mr-2 h-4 w-4 shrink-0" />
                  Add Member
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2.5">
                    <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[#86868b]">
                      Max uses
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      value={maxUsesInput}
                      onChange={(event) => setMaxUsesInput(event.target.value)}
                      placeholder="Unlimited"
                      className={MODAL_FIELD}
                    />
                  </div>
                  <div className="space-y-2.5">
                    <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[#86868b]">
                      Expires (days)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      value={expiresInDaysInput}
                      onChange={(event) => setExpiresInDaysInput(event.target.value)}
                      placeholder="Never"
                      className={MODAL_FIELD}
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handleCreateLink}
                  disabled={sending}
                  className="flex h-11 w-full items-center justify-center rounded-lg border-0 bg-[#4f8ef7] text-[15px] font-medium text-white shadow-none transition-all hover:bg-[#3d7de0] active:scale-[0.99] disabled:opacity-40"
                >
                  <Link2 className="mr-2 h-4 w-4 shrink-0" />
                  Generate Invite Link
                </Button>
                {generatedUrl ? (
                  <div className="flex min-w-0 items-stretch gap-2 rounded-xl border border-white/[0.09] bg-[#161618] p-2 sm:p-2.5">
                    <Input
                      readOnly
                      value={generatedUrl}
                      className={`min-w-0 flex-1 ${MODAL_FIELD} h-9 border-0 bg-transparent px-1 focus-visible:ring-0`}
                    />
                    <Button
                      type="button"
                      onClick={handleCopy}
                      className="h-9 shrink-0 border-0 bg-[#4f8ef7] px-3 text-white shadow-none transition-all hover:bg-[#3d7de0]"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                ) : null}
              </div>
            )}

            {error ? (
              <p className="rounded-lg border border-[#ff453a]/25 bg-[#ff453a]/10 px-3 py-2 text-sm text-[#ff6961]">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
