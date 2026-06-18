'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  SETTINGS_MENU_SECTIONS,
  MOBILE_SETTINGS_TABS,
  SALES_REP_CONNECTED_APPS_PATH,
  isSettingsTabVisibleForRole,
  normalizeSettingsTabQuery,
  type TabId,
} from '@/components/settings/settings-menu-config';
import {
  US_PROFILE_TIMEZONE_OPTIONS,
  normalizeUsMainlandTimezone,
  timezoneSelectTextValue,
  type UsProfileTimezone,
} from '@/config/us-timezones';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { HelpCenterContent } from '@/components/help/HelpCenterContent';
import { SettingsAppearanceSection } from '@/components/settings/AppearanceSection';
import { SettingsAssistantSection } from '@/components/settings/AssistantSection';
import { SettingsPrivacySection } from '@/components/settings/PrivacySection';
import { AppShell } from '@/components/layout';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { supabase } from '@/lib/supabase/client';
import { api } from '@/lib/api/authFetch';
import {
  formatInvitationSendFailures,
  type SendInvitationsResponse,
} from '@/features/invitations/api';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS, SETTINGS_SELECT_TRIGGER } from '@/components/settings/settingsFormTokens';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  User, Shield, Users, Bell, Bot, Lock,
  Check, X, Loader2,
  Send, Link2, Copy, XCircle, MoreHorizontal, Crown, AlertTriangle,
  Eye, EyeOff, Trash2, UserPlus, Search, RefreshCw,
  BarChart2, Plug, ChevronRight,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────────

interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: string;
  status: string;
  joined_at?: string;
  is_current_user: boolean;
}

// ── Design tokens (mirror dashboard/workspace) ─────────────────────────────────

const FLAT_PANEL = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm',
);

const WORKSPACE_CARD = cn(
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm',
);

const PRIMARY_BLUE_BUTTON =
  'bg-[color:var(--blue)] text-white hover:bg-[color:color-mix(in_oklab,var(--blue)_85%,black)]';

// ── Toast ──────────────────────────────────────────────────────────────────────

function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const show = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);
  return { toast, show };
}

function Toast({ toast }: { toast: { message: string; type: 'success' | 'error' } | null }) {
  if (!toast) return null;
  return (
    <div
      className={cn(
        'fixed bottom-6 right-6 z-[100] flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-xl transition-all duration-300',
        toast.type === 'success'
          ? 'text-white'
          : 'text-white',
      )}
      style={{
        background: toast.type === 'success' ? 'var(--g)' : 'var(--r)',
        border: `1px solid ${toast.type === 'success' ? 'var(--gb)' : 'rgba(255,69,58,0.4)'}`,
      }}
    >
      {toast.type === 'success' ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
      {toast.message}
    </div>
  );
}

// ── Section Wrapper ────────────────────────────────────────────────────────────

function SectionLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[20px] font-bold tracking-[-0.025em] text-[color:var(--t1)]">{title}</h2>
        {description && (
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">{description}</p>
        )}
      </div>
      <div className="h-px" style={{ background: 'var(--line)' }} />
      {children}
    </div>
  );
}

// ── Panel sub-components (replace shadcn Card) ─────────────────────────────────

function Panel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn(FLAT_PANEL, 'overflow-hidden', className)}>{children}</div>;
}

function PanelHeader({
  title,
  description,
  right,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5">
      <div>
        <p className="text-[14px] font-semibold tracking-tight text-[color:var(--t1)]">{title}</p>
        {description && (
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{description}</p>
        )}
      </div>
      {right}
    </div>
  );
}

function PanelBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('px-5 pb-5', className)}>{children}</div>;
}

// ── Toggle Row ─────────────────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus-visible:outline-none',
        disabled && 'cursor-not-allowed opacity-50',
      )}
      style={{ background: checked ? 'var(--blue)' : 'var(--s4)' }}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
          checked ? 'translate-x-6' : 'translate-x-1',
        )}
      />
    </button>
  );
}

function ToggleRow({
  label,
  description,
  pushEnabled,
  emailEnabled,
  onPushChange,
  onEmailChange,
  emailOnly,
  pushOnly,
  locked,
}: {
  label: string;
  description?: string;
  pushEnabled?: boolean;
  emailEnabled?: boolean;
  onPushChange?: (v: boolean) => void;
  onEmailChange?: (v: boolean) => void;
  emailOnly?: boolean;
  pushOnly?: boolean;
  locked?: boolean;
}) {
  return (
    <div
      className="flex items-center justify-between py-4 last:border-0"
      style={{ borderBottom: '1px solid var(--line)' }}
    >
      <div className="min-w-0 flex-1 pr-4">
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">{label}</p>
        {description && (
          <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{description}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        {!emailOnly && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t3)]">PUSH</span>
            <Toggle checked={pushEnabled ?? false} onChange={onPushChange ?? (() => {})} disabled={locked} />
          </div>
        )}
        {!pushOnly && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t3)]">EMAIL</span>
            <Toggle
              checked={emailEnabled ?? false}
              onChange={onEmailChange ?? (() => {})}
              disabled={locked && label.toLowerCase().includes('security')}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ── SECTION 1: My Profile ──────────────────────────────────────────────────────

type DefaultDifficulty = 'beginner' | 'intermediate' | 'advanced';

function ProfileSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { user, profile, fetchProfile } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState<UsProfileTimezone>('America/New_York');
  const [language, setLanguage] = useState('en');
  const [defaultDifficulty, setDefaultDifficulty] = useState<DefaultDifficulty>('intermediate');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadProfile = async () => {
      if (!user) { setLoaded(false); return; }
      if (isLocalMode) {
        setFullName(user.user_metadata?.full_name || 'Dev User');
        setJobTitle(''); setPhone('');
        setTimezone(normalizeUsMainlandTimezone(undefined, Intl.DateTimeFormat().resolvedOptions().timeZone));
        setLanguage('en'); setDefaultDifficulty('intermediate');
        if (!cancelled) setLoaded(true);
        return;
      }
      await fetchProfile();
      if (cancelled) return;
      const p = useAuthStore.getState().profile;
      const od =
        p?.onboarding_data && typeof p.onboarding_data === 'object' && !Array.isArray(p.onboarding_data)
          ? (p.onboarding_data as Record<string, unknown>)
          : {};
      setFullName((typeof p?.full_name === 'string' && p.full_name) || user.user_metadata?.full_name || '');
      setJobTitle(typeof od.job_title === 'string' ? od.job_title : '');
      setPhone(typeof od.phone === 'string' ? od.phone : '');
      setTimezone(normalizeUsMainlandTimezone(typeof od.timezone === 'string' ? od.timezone : undefined, Intl.DateTimeFormat().resolvedOptions().timeZone));
      setLanguage(typeof od.language === 'string' ? od.language : 'en');
      const d = p?.default_difficulty;
      setDefaultDifficulty(d === 'beginner' || d === 'intermediate' || d === 'advanced' ? d : 'intermediate');
      setLoaded(true);
    };
    void loadProfile();
    return () => { cancelled = true; };
  }, [user, fetchProfile]);

  const handleSave = async () => {
    if (isLocalMode) { showToast('Profile is not saved in local dev mode.', 'error'); return; }
    if (!user?.id) { showToast('Not signed in.', 'error'); return; }
    if (!fullName.trim()) { showToast('Full name is required.', 'error'); return; }
    setSaving(true);
    const current = useAuthStore.getState().profile;
    const prevOd =
      current?.onboarding_data && typeof current.onboarding_data === 'object' && !Array.isArray(current.onboarding_data)
        ? { ...(current.onboarding_data as Record<string, unknown>) }
        : {};
    const onboarding_data = { ...prevOd, job_title: jobTitle.trim(), phone: phone.trim(), timezone: timezone.trim(), language };
    const { data: updatedRow, error: profileError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), email: user.email ?? current?.email ?? null, default_difficulty: defaultDifficulty, onboarding_data })
      .eq('id', user.id).select('id').maybeSingle();
    if (profileError) { setSaving(false); showToast(profileError.message || 'Could not save profile', 'error'); return; }
    if (!updatedRow) { setSaving(false); showToast('No profile row found. Contact support.', 'error'); return; }
    const { error: authMetaError } = await supabase.auth.updateUser({ data: { full_name: fullName.trim() } });
    if (authMetaError && process.env.NODE_ENV === 'development') console.warn('[ProfileSection] auth.updateUser metadata:', authMetaError);
    await fetchProfile();
    setSaving(false);
    showToast('Profile saved!');
    setHasChanges(false);
  };

  const email = user?.email || profile?.email || '';
  const initials = (fullName || email).split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || '?';
  const avatarUrl = user?.user_metadata?.avatar_url;

  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts?: { disabled?: boolean; placeholder?: string; type?: string; autoComplete?: string },
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[12px] font-semibold text-[color:var(--t2)] uppercase tracking-[0.04em]">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={opts?.disabled}
        placeholder={opts?.placeholder}
        type={opts?.type}
        autoComplete={opts?.autoComplete}
        className={cn(SETTINGS_INPUT_CLASS, opts?.disabled && 'cursor-not-allowed opacity-50')}
      />
    </div>
  );

  if (!loaded) {
    return (
      <SectionLayout title="My Profile">
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}
        </div>
      </SectionLayout>
    );
  }

  return (
    <SectionLayout title="My Profile" description="Manage your personal information and preferences.">
      {/* Identity */}
      <Panel>
        <PanelHeader title="Identity" description="Your public profile details" />
        <PanelBody className="space-y-5">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={fullName} className="h-16 w-16 rounded-full object-cover" style={{ border: '2px solid var(--line2)' }} />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold text-white"
                  style={{ background: 'linear-gradient(135deg, var(--blue) 0%, var(--pu) 100%)' }}
                >
                  {initials}
                </div>
              )}
            </div>
            <div>
              <p className="text-[14px] font-semibold text-[color:var(--t1)]">{fullName || 'Your name'}</p>
              <p className="text-[12px] text-[color:var(--t2)]">{email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field('fullName', 'Full name *', fullName, (v) => { setFullName(v); setHasChanges(true); }, { placeholder: 'Your full name' })}
            {field('email', 'Email', email, () => {}, { disabled: true, autoComplete: 'email' })}
            {field('jobTitle', 'Job title', jobTitle, (v) => { setJobTitle(v); setHasChanges(true); }, { placeholder: 'e.g. Account Executive' })}
            {field('phone', 'Phone number', phone, (v) => { setPhone(v); setHasChanges(true); }, { placeholder: '+1 (555) 000-0000', type: 'tel' })}

            <div className="space-y-1.5">
              <label htmlFor="timezone" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Timezone</label>
              <Select value={timezone} onValueChange={(v) => { setTimezone(v as UsProfileTimezone); setHasChanges(true); }}>
                <SelectTrigger id="timezone" className={cn(SETTINGS_SELECT_TRIGGER, 'w-full')}>
                  <SelectValue placeholder="Select time zone" />
                </SelectTrigger>
                <SelectContent>
                  {US_PROFILE_TIMEZONE_OPTIONS.map((z) => {
                    const label = timezoneSelectTextValue(z);
                    return <SelectItem key={z.iana} value={z.iana} textValue={label}>{label}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="language" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Language</label>
              <Select value={language} onValueChange={(v) => { setLanguage(v); setHasChanges(true); }}>
                <SelectTrigger id="language" className={cn(SETTINGS_SELECT_TRIGGER, 'w-full')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="es">Español</SelectItem>
                  <SelectItem value="fr">Français</SelectItem>
                  <SelectItem value="de">Deutsch</SelectItem>
                  <SelectItem value="hi">हिंदी</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="defaultDifficulty" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">
                Default training difficulty
              </label>
              <p className="text-[11px] text-[color:var(--t3)]">Used as your default level when starting training.</p>
              <Select value={defaultDifficulty} onValueChange={(v) => { setDefaultDifficulty(v as DefaultDifficulty); setHasChanges(true); }}>
                <SelectTrigger id="defaultDifficulty" className={cn(SETTINGS_SELECT_TRIGGER, 'max-w-md')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">Beginner</SelectItem>
                  <SelectItem value="intermediate">Intermediate</SelectItem>
                  <SelectItem value="advanced">Advanced</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between border-t pt-4" style={{ borderColor: 'var(--line)' }}>
            {hasChanges ? (
              <span className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--a)' }}>
                <AlertTriangle className="h-3 w-3" /> Unsaved changes
              </span>
            ) : <span />}
            <Button onClick={handleSave} disabled={saving || !hasChanges} className={PRIMARY_BLUE_BUTTON}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving…</> : <><Check className="mr-2 h-4 w-4" />Save Profile</>}
            </Button>
          </div>
        </PanelBody>
      </Panel>
    </SectionLayout>
  );
}

// ── SECTION 2: Account & Security ─────────────────────────────────────────────

function SecuritySection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { user, changePasswordWithCurrent } = useAuthStore();
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const pwStrength = (pw: string) => {
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return score;
  };
  const strength = pwStrength(newPw);
  const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['', 'var(--r)', 'var(--a)', 'var(--blue)', 'var(--g)'];

  const handlePasswordChange = async () => {
    if (newPw !== confirmPw) { showToast('Passwords do not match', 'error'); return; }
    if (newPw.length < 8) { showToast('Password must be at least 8 characters', 'error'); return; }
    setSavingPw(true);
    const { error } = await changePasswordWithCurrent(currentPw, newPw);
    setSavingPw(false);
    if (error) {
      const msg = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : 'Failed to update password';
      showToast(msg || 'Failed to update password', 'error');
    } else {
      showToast('Password updated!');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    }
  };

  return (
    <SectionLayout title="Account & Security" description="Manage your password and security settings.">
      {/* Email */}
      <Panel>
        <PanelHeader title="Email Address" description="Your sign-in email address" />
        <PanelBody>
          <div className="flex items-center gap-3 rounded-xl p-3" style={{ background: 'var(--s3)', border: '1px solid var(--line2)' }}>
            <div className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: 'var(--bt)' }}>
              <User className="h-4 w-4" style={{ color: 'var(--blue)' }} />
            </div>
            <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[color:var(--t1)]">{user?.email}</p>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: 'var(--gt)', color: 'var(--g)', border: '1px solid var(--gb)' }}
            >
              Verified
            </span>
          </div>
        </PanelBody>
      </Panel>

      {/* Password */}
      <Panel>
        <PanelHeader title="Change Password" description="Use a strong password to protect your account" />
        <PanelBody className="space-y-4">
          <form
            className="relative space-y-4"
            autoComplete="on"
            onSubmit={(e) => {
              e.preventDefault();
              void handlePasswordChange();
            }}
          >
          {/*
            Browsers/password managers look for a username near password fields. Without one, they
            may autofill the first text input in the document (sidebar nav search). Decoy + form scope fixes that.
          */}
          {user?.email ? (
            <>
              <label htmlFor="sn-settings-security-username" className="sr-only">
                Account email
              </label>
              <input
                id="sn-settings-security-username"
                type="email"
                name="sn_settings_account_email"
                autoComplete="username"
                value={user.email}
                readOnly
                tabIndex={-1}
                aria-hidden
                className="pointer-events-none absolute left-0 top-0 h-px w-px overflow-hidden border-0 p-0 opacity-0"
              />
            </>
          ) : null}
          <div className="space-y-1.5">
            <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Current Password</label>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className={cn(SETTINGS_INPUT_CLASS, 'pr-10')}
              />
              <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--t2)] hover:text-[color:var(--t1)]">
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">New Password</label>
            <Input type={showPw ? 'text' : 'password'} value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="••••••••" autoComplete="new-password" className={SETTINGS_INPUT_CLASS} />
            {newPw.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-1.5 flex-1 rounded-full transition-colors" style={{ background: i <= strength ? strengthColors[strength] : 'var(--s4)' }} />
                  ))}
                </div>
                <p className="text-[11px] text-[color:var(--t2)]">{strength > 0 ? strengthLabels[strength] : ''} — 8+ chars, uppercase, number, symbol</p>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Confirm New Password</label>
            <Input type={showPw ? 'text' : 'password'} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} placeholder="••••••••" autoComplete="new-password" className={SETTINGS_INPUT_CLASS} />
            {confirmPw.length > 0 && confirmPw !== newPw && (
              <p className="text-[11px]" style={{ color: 'var(--r)' }}>Passwords do not match</p>
            )}
          </div>
          <Button type="submit" disabled={savingPw || !currentPw || !newPw || !confirmPw} className={PRIMARY_BLUE_BUTTON}>
            {savingPw ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Updating…</> : 'Update Password'}
          </Button>
          </form>
        </PanelBody>
      </Panel>

      {/* Danger Zone */}
      <div className="overflow-hidden rounded-2xl shadow-sm" style={{ border: '1px solid rgba(255,69,58,0.3)', background: 'rgba(255,69,58,0.04)' }}>
        <div className="px-5 pb-3 pt-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold tracking-tight" style={{ color: 'var(--r)' }}>
            <AlertTriangle className="h-4 w-4" /> Danger Zone
          </p>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Irreversible actions — proceed with caution</p>
        </div>
        <div className="px-5 pb-5">
          <div className="flex items-center justify-between rounded-xl p-4" style={{ border: '1px solid var(--line2)', background: 'var(--s3)' }}>
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">Delete Account</p>
              <p className="text-[11px] text-[color:var(--t2)]">Permanently delete your account and all data</p>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setShowDeleteModal(true)}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete Account</DialogTitle>
            <DialogDescription>
              This will permanently delete your account, all training sessions, leads, and data. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Type <strong className="text-foreground">DELETE</strong> to confirm:</p>
            <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="DELETE" className={SETTINGS_INPUT_CLASS} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteModal(false)}>Cancel</Button>
            <Button variant="destructive" disabled={deleteConfirm !== 'DELETE'} onClick={() => { showToast('Account deletion requested. Check your email.'); setShowDeleteModal(false); }}>
              Delete Forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}

// ── SECTION 3: Team & Invites ──────────────────────────────────────────────────

function TeamSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { profile } = useAuthStore();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [emailChips, setEmailChips] = useState<string[]>([]);
  const [inviteRole, setInviteRole] = useState('rep');
  const [hatchRequired, setHatchRequired] = useState(false);
  const [sending, setSending] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [linkRole, setLinkRole] = useState('rep');
  const [linkMaxUses, setLinkMaxUses] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('7');
  const [linkHatchRequired, setLinkHatchRequired] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteLinks, setInviteLinks] = useState<any[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const canManage = profile && ['admin'].includes(profile.role || '');

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    const { data } = await api.get<{ members: TeamMember[] }>('/api/settings/team/members');
    if (data?.members) setMembers(data.members);
    setMembersLoading(false);
  }, []);

  const loadInvitations = useCallback(async () => {
    setInvitesLoading(true);
    const { data } = await api.get<{ invitations: any[]; invite_links: any[] }>('/api/invitations/list');
    if (data) { setInvitations(data.invitations || []); setInviteLinks(data.invite_links || []); }
    setInvitesLoading(false);
  }, []);

  useEffect(() => { loadMembers(); loadInvitations(); }, [loadMembers, loadInvitations]);

  const addEmail = (raw: string) => {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { showToast('Invalid email', 'error'); return; }
    if (emailChips.includes(trimmed)) { showToast('Already added', 'error'); return; }
    if (emailChips.length >= 10) { showToast('Max 10 emails', 'error'); return; }
    setEmailChips((prev) => [...prev, trimmed]);
    setEmailInput('');
  };

  const handleEmailKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addEmail(emailInput); }
  };

  const sendInvitations = async () => {
    if (emailChips.length === 0 && !emailInput.trim()) { showToast('Add at least one email', 'error'); return; }
    const all = emailInput.trim() ? [...emailChips, emailInput.trim()] : emailChips;
    setSending(true);
    const { data, error } = await api.post<SendInvitationsResponse>('/api/invitations/send', { emails: all, role: inviteRole, hatch_required: hatchRequired });
    setSending(false);
    if (error) { showToast(error, 'error'); return; }
    if (data?.requires_payment) { showToast('Upgrade your plan to invite more members.', 'error'); return; }
    const failed = data?.failed ?? [];
    const sent = data?.sent ?? [];
    if (failed.length) showToast(formatInvitationSendFailures(failed), 'error');
    if (sent.length) { showToast(`${sent.length} invitation(s) sent!`); setEmailChips([]); setEmailInput(''); }
    if (sent.length || failed.length) loadInvitations();
  };

  const generateLink = async () => {
    setGeneratingLink(true);
    const { data, error } = await api.post<{ url: string }>('/api/invitations/create-link', { role: linkRole, max_uses: linkMaxUses ? parseInt(linkMaxUses) : null, expires_in_days: linkExpiry ? parseInt(linkExpiry) : null, hatch_required: linkHatchRequired });
    setGeneratingLink(false);
    if (error) { showToast(error, 'error'); return; }
    if (data?.url) { setInviteLink(data.url); loadInvitations(); }
  };

  const copyLink = async () => {
    if (!inviteLink) return;
    await navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast('Link copied!');
  };

  const revokeInvitation = async (id: string) => {
    await api.post(`/api/invitations/revoke/${id}`);
    showToast('Invitation revoked');
    loadInvitations();
  };

  const changeMemberRole = async (memberId: string, role: string) => {
    const { error } = await api.patch(`/api/settings/team/members/${memberId}/role`, { role });
    if (error) { showToast(error, 'error'); } else { showToast('Role updated!'); loadMembers(); }
    setActiveMenu(null);
  };

  const removeMember = async (member: TeamMember) => {
    const { error } = await api.delete(`/api/settings/team/members/${member.id}`);
    if (error) { showToast(error, 'error'); } else { showToast(`${member.full_name} removed from team`); loadMembers(); }
    setRemoveTarget(null);
  };

  const roleStyle = (role: string) => {
    if (role === 'admin') return { color: 'var(--a)', background: 'var(--at)', border: '1px solid var(--ab)' };
    return { color: 'var(--t2)', background: 'var(--s4)', border: '1px solid var(--line2)' };
  };

  const pendingInvites = invitations.filter((i) => i.status === 'pending');
  const expiredInvites = invitations.filter((i) => i.status !== 'pending');

  return (
    <SectionLayout title="Team & Invites" description="Manage your team members and send invitations.">
      {/* Members */}
      <Panel>
        <PanelHeader
          title="Team Members"
          description={`${members.length} member${members.length !== 1 ? 's' : ''}`}
          right={canManage ? (
            <Button size="sm" onClick={() => document.getElementById('invite-email-input')?.focus()} className={PRIMARY_BLUE_BUTTON}>
              <UserPlus className="mr-1 h-4 w-4" /> Invite
            </Button>
          ) : undefined}
        />
        <PanelBody>
          {membersLoading ? (
            <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
          ) : members.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[color:var(--t2)]">No team members yet. Invite your colleagues below.</p>
          ) : (
            <div className="space-y-2">
              {members.map((member) => (
                <div key={member.id} className="flex items-center gap-3 rounded-xl p-3 transition-colors" style={{ border: '1px solid var(--line)', background: 'var(--s3)' }}>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white" style={{ background: 'linear-gradient(135deg, var(--blue) 0%, var(--pu) 100%)' }}>
                    {member.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                      {member.full_name}
                      {member.is_current_user && <span className="ml-2 text-[11px] font-normal text-[color:var(--t2)]">(You)</span>}
                    </p>
                    <p className="truncate text-[11px] text-[color:var(--t2)]">{member.email}</p>
                  </div>
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize" style={roleStyle(member.role)}>
                    {member.role === 'admin' && <Crown className="mr-1 inline h-3 w-3" />}{member.role}
                  </span>
                  <div className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--g)' }} title="Active" />
                  {canManage && !member.is_current_user && member.role !== 'admin' && (
                    <div className="relative">
                      <button onClick={() => setActiveMenu(activeMenu === member.id ? null : member.id)} className="rounded-lg p-1.5 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {activeMenu === member.id && (
                        <div className="absolute right-0 top-8 z-20 w-44 overflow-hidden rounded-xl shadow-xl" style={{ background: 'var(--s2)', border: '1px solid var(--line2)' }}>
                          <div className="p-1">
                            <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">Change Role</p>
                            {['rep', 'manager', 'admin'].map((r) => (
                              <button key={r} onClick={() => changeMemberRole(member.id, r)} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors hover:bg-[color:var(--s3)]', member.role === r ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]')}>
                                {member.role === r && <Check className="h-3 w-3 shrink-0" />}
                                <span className="capitalize">{r}</span>
                              </button>
                            ))}
                            <div className="my-1 h-px" style={{ background: 'var(--line)' }} />
                            <button onClick={() => { setRemoveTarget(member); setActiveMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors" style={{ color: 'var(--r)' }}>
                              <XCircle className="h-3 w-3" /> Remove from team
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </PanelBody>
      </Panel>

      {canManage && (
        <Panel>
          <PanelHeader title="Invite by Email" description="Send an invitation link to join your team" />
          <PanelBody className="space-y-4">
            <div className="space-y-2">
              <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Email addresses</label>
              <div className="flex gap-2">
                <Input
                  id="invite-email-input"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={handleEmailKeyDown}
                  placeholder="email@company.com, press Enter to add"
                  className={cn(SETTINGS_INPUT_CLASS, 'flex-1')}
                />
                <Button type="button" variant="outline" onClick={() => addEmail(emailInput)}>Add</Button>
              </div>
              {emailChips.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {emailChips.map((e) => (
                    <span key={e} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium" style={{ background: 'var(--bt)', color: 'var(--blue)', border: '1px solid var(--bb)' }}>
                      {e}
                      <button onClick={() => setEmailChips((prev) => prev.filter((x) => x !== e))}><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-[140px] space-y-1.5">
                <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Role</label>
                <Select value={inviteRole} onValueChange={setInviteRole}>
                  <SelectTrigger className={SETTINGS_SELECT_TRIGGER}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rep">Sales Rep</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex cursor-pointer items-center gap-2 pb-2">
                <input type="checkbox" checked={hatchRequired} onChange={(e) => setHatchRequired(e.target.checked)} className="rounded" />
                <span className="text-[12px] text-[color:var(--t2)]">Require Hatch onboarding</span>
              </label>
            </div>
            <Button onClick={sendInvitations} disabled={sending || (emailChips.length === 0 && !emailInput.trim())} className={PRIMARY_BLUE_BUTTON}>
              {sending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending…</> : <><Send className="mr-2 h-4 w-4" />Send {emailChips.length > 0 ? `${emailChips.length} Invite${emailChips.length > 1 ? 's' : ''}` : 'Invite'}</>}
            </Button>
          </PanelBody>
        </Panel>
      )}

      {canManage && (
        <Panel>
          <PanelHeader title={<span className="flex items-center gap-2"><Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--blue)' }} /> Shareable Invite Link</span>} description="Generate a link anyone can use to join your team" />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-[140px] space-y-1.5">
                <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Role</label>
                <Select value={linkRole} onValueChange={setLinkRole}>
                  <SelectTrigger className={SETTINGS_SELECT_TRIGGER}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rep">Sales Rep</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-28 space-y-1.5">
                <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Max uses</label>
                <Input type="number" placeholder="∞" value={linkMaxUses} onChange={(e) => setLinkMaxUses(e.target.value)} min={1} className={SETTINGS_INPUT_CLASS} />
              </div>
              <div className="w-32 space-y-1.5">
                <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">Expires (days)</label>
                <Input type="number" placeholder="Never" value={linkExpiry} onChange={(e) => setLinkExpiry(e.target.value)} min={1} className={SETTINGS_INPUT_CLASS} />
              </div>
              <label className="flex cursor-pointer items-center gap-2 pb-2">
                <input type="checkbox" checked={linkHatchRequired} onChange={(e) => setLinkHatchRequired(e.target.checked)} className="rounded" />
                <span className="text-[12px] text-[color:var(--t2)]">Require Hatch</span>
              </label>
            </div>
            <Button variant="outline" onClick={generateLink} disabled={generatingLink}>
              {generatingLink ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Generating…</> : <><RefreshCw className="mr-2 h-4 w-4" />Generate Link</>}
            </Button>
            {inviteLink && (
              <div className="flex items-center gap-2 rounded-xl p-3" style={{ background: 'var(--s3)', border: '1px solid var(--line2)' }}>
                <code className="min-w-0 flex-1 truncate text-[11px] text-[color:var(--t1)]">{inviteLink}</code>
                <button onClick={copyLink} className="rounded-lg p-1.5 transition-colors hover:bg-[color:var(--s4)]" style={{ color: 'var(--t2)' }}>
                  {copied ? <Check className="h-4 w-4" style={{ color: 'var(--g)' }} /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            )}
          </PanelBody>
        </Panel>
      )}

      {/* Pending Invitations */}
      <Panel>
        <PanelHeader title="Pending Invitations" description={invitesLoading ? '…' : `${pendingInvites.length} pending`} />
        <PanelBody>
          {invitesLoading ? (
            <Skeleton className="h-24 rounded-xl" />
          ) : pendingInvites.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[color:var(--t2)]">No pending invitations.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line2)' }}>
                    {['Email', 'Role', 'Status', 'Actions'].map((h, i) => (
                      <th key={h} className={cn('py-2 px-3 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]', i === 3 ? 'text-right' : 'text-left')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...pendingInvites, ...expiredInvites].map((inv) => {
                    const isExpired = inv.status === 'expired' || (inv.expires_at && new Date(inv.expires_at) < new Date());
                    return (
                      <tr key={inv.id} className={cn('last:border-0', isExpired && 'opacity-50')} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td className="px-3 py-2.5 font-medium text-[color:var(--t1)]">{inv.email}</td>
                        <td className="px-3 py-2.5 capitalize text-[color:var(--t2)]">{inv.role}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={isExpired ? { color: 'var(--t2)', background: 'var(--s4)', border: '1px solid var(--line2)' } : { color: 'var(--a)', background: 'var(--at)', border: '1px solid var(--ab)' }}>
                            {isExpired ? 'Expired' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button onClick={() => revokeInvitation(inv.id)} className="text-[11px] hover:underline" style={{ color: 'var(--r)' }}>Revoke</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      </Panel>

      {inviteLinks.length > 0 && (
        <Panel>
          <PanelHeader title="Active Invite Links" description={`${inviteLinks.filter((l) => l.active).length} active link(s)`} />
          <PanelBody>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line2)' }}>
                    {['Link', 'Role', 'Uses', 'Status', 'Actions'].map((h, i) => (
                      <th key={h} className={cn('py-2 px-3 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]', i === 4 ? 'text-right' : 'text-left')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {inviteLinks.map((link) => (
                    <tr key={link.id} style={{ borderBottom: '1px solid var(--line)' }} className="last:border-0">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <code className="max-w-[160px] truncate text-[11px] text-[color:var(--t2)]">{link.url}</code>
                          <button onClick={async () => { await navigator.clipboard.writeText(link.url); showToast('Link copied!'); }} style={{ color: 'var(--t2)' }}><Copy className="h-3 w-3" /></button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 capitalize text-[color:var(--t2)]">{link.role}</td>
                      <td className="px-3 py-2.5 text-[color:var(--t2)]">{link.use_count}{link.max_uses ? ` / ${link.max_uses}` : ''}</td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={link.active ? { color: 'var(--g)', background: 'var(--gt)', border: '1px solid var(--gb)' } : { color: 'var(--t2)', background: 'var(--s4)', border: '1px solid var(--line2)' }}>
                          {link.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {link.active && <button onClick={() => revokeInvitation(link.id)} className="text-[11px] hover:underline" style={{ color: 'var(--r)' }}>Deactivate</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PanelBody>
        </Panel>
      )}

      <Dialog open={!!removeTarget} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Team Member</DialogTitle>
            <DialogDescription>Remove <strong>{removeTarget?.full_name}</strong> from your team? They will lose access immediately.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => removeTarget && removeMember(removeTarget)}>Remove Member</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}

// ── SECTION 4: Notifications ───────────────────────────────────────────────────

function NotificationsSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [prefs, setPrefs] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data, error } = await api.get<{ preferences: Record<string, any> }>('/api/notifications/preferences');
      if (data?.preferences && typeof data.preferences === 'object') setPrefs(data.preferences);
      if (error && process.env.NODE_ENV === 'development') console.warn('[NotificationsSection] preferences load:', error);
      setLoaded(true);
    };
    void load();
  }, []);

  const updatePref = async (key: string, channel: 'push' | 'email' | 'single', value: boolean | string) => {
    const previous = prefs;
    const next = { ...prefs };
    if (channel === 'single') { next[key] = value; } else { next[key] = { ...(next[key] || {}), [channel]: value }; }
    setPrefs(next);
    setSaving(true);
    const { error } = await api.patch<{ preferences?: Record<string, any> }>('/api/notifications/preferences', { preferences: { [key]: next[key] } });
    setSaving(false);
    if (error) { setPrefs(previous); showToast(error || 'Could not save notification settings', 'error'); }
  };

  const channelPref = (key: string, channel: 'push' | 'email') => prefs[key]?.[channel] ?? true;

  if (!loaded) {
    return (
      <SectionLayout title="Notifications">
        <div className="space-y-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
      </SectionLayout>
    );
  }

  const GROUP_CONFIG = [
    {
      label: 'Activity Alerts', icon: Bell,
      items: [
        { key: 'call_completed', label: 'Call completed', desc: 'After every practice call' },
        { key: 'call_score_ready', label: 'Call score breakdown ready', desc: 'When Hatch finishes scoring' },
        { key: 'perfect_call', label: 'Perfect call achievement', desc: 'When you hit 100% score' },
        { key: 'badge_earned', label: 'New badge earned', desc: 'Achievement unlocked' },
      ],
    },
    {
      label: 'Streak & Gamification', icon: BarChart2,
      items: [
        { key: 'streak_reminder', label: 'Daily streak reminder', desc: 'Remind me to keep my streak' },
        { key: 'streak_at_risk', label: 'Streak at risk', desc: '8pm warning before streak ends' },
        { key: 'streak_milestone', label: 'Streak milestone reached', desc: '7, 30, 100 day streaks' },
        { key: 'leaderboard_rank_change', label: 'Leaderboard rank change', desc: 'When your rank moves up or down' },
        { key: 'weekly_leaderboard', label: 'Weekly leaderboard summary', desc: 'Every Monday morning', emailOnly: true },
      ],
    },
    {
      label: 'Team & Collaboration', icon: Users,
      items: [
        { key: 'team_member_joined', label: 'Team member joined', desc: 'When someone accepts your invite' },
        { key: 'invite_accepted', label: 'Invite accepted', desc: 'Your invitation was accepted' },
        { key: 'teammate_milestone', label: 'Teammate hit a milestone', desc: 'Celebrate team wins' },
      ],
    },
    {
      label: 'Research & Personas', icon: Search,
      items: [
        { key: 'research_complete', label: 'Research pipeline complete', desc: 'Lead research finished' },
        { key: 'bulk_research_done', label: 'Bulk lead research done', desc: 'All leads processed' },
        { key: 'persona_created', label: 'Persona created', desc: 'OCEAN profile ready' },
      ],
    },
    {
      label: 'System', icon: Shield,
      items: [
        { key: 'product_updates', label: 'Product updates', desc: 'New features and improvements', emailOnly: true },
        { key: 'security_alerts', label: 'Security alerts', desc: 'New sign-ins and security events', locked: true },
        { key: 'billing_notifications', label: 'Billing notifications', desc: 'Receipts and plan changes', emailOnly: true },
      ],
    },
  ];

  return (
    <SectionLayout title="Notifications" description="Control how and when SalesNest notifies you.">
      {/* Master toggle */}
      <Panel>
        <PanelBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">Mute All Notifications</p>
              <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">Temporarily silence all push and email notifications</p>
            </div>
            <Toggle checked={prefs.mute_all ?? false} onChange={(v) => updatePref('mute_all', 'single', v)} />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <p className="shrink-0 text-[13px] font-semibold text-[color:var(--t1)]">Notification frequency</p>
            <div className="flex flex-wrap gap-2">
              {(['realtime', 'daily', 'weekly'] as const).map((f) => {
                const active = (prefs.frequency || 'realtime') === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => updatePref('frequency', 'single', f)}
                    className="rounded-full px-4 py-2 text-[12px] font-semibold transition-colors"
                    style={active ? { background: 'var(--bt)', color: 'var(--blue)', border: '1px solid var(--bb)' } : { background: 'var(--s3)', color: 'var(--t2)', border: '1px solid var(--line2)' }}
                  >
                    {f === 'realtime' ? 'Real-time' : f === 'daily' ? 'Daily digest' : 'Weekly digest'}
                  </button>
                );
              })}
            </div>
          </div>
        </PanelBody>
      </Panel>

      {GROUP_CONFIG.map(({ label, icon: GroupIcon, items }) => (
        <Panel key={label}>
          <PanelHeader title={<span className="flex items-center gap-2"><GroupIcon className="h-4 w-4 shrink-0" style={{ color: 'var(--blue)' }} />{label}</span>} />
          <PanelBody>
            {items.map((item: any) => (
              <ToggleRow
                key={item.key}
                label={item.label}
                description={item.desc}
                pushEnabled={item.emailOnly ? undefined : channelPref(item.key, 'push')}
                emailEnabled={item.pushOnly ? undefined : channelPref(item.key, 'email')}
                onPushChange={item.emailOnly ? undefined : (v) => updatePref(item.key, 'push', v)}
                onEmailChange={item.pushOnly ? undefined : (v) => updatePref(item.key, 'email', v)}
                emailOnly={item.emailOnly}
                pushOnly={item.pushOnly}
                locked={item.locked}
              />
            ))}
          </PanelBody>
        </Panel>
      ))}

      {saving && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold shadow-xl" style={{ background: 'var(--s2)', border: '1px solid var(--line2)', color: 'var(--t2)' }}>
          <Loader2 className="h-3 w-3 animate-spin" /> Saving…
        </div>
      )}
    </SectionLayout>
  );
}

// ── Horizontal Tab Nav ─────────────────────────────────────────────────────────

const ALL_TABS = SETTINGS_MENU_SECTIONS.flatMap((s) =>
  s.rows.filter((r): r is Extract<typeof r, { kind: 'tab' }> => r.kind === 'tab'),
);

function getVisibleSettingsTabs(isSalesRep: boolean) {
  if (!isSalesRep) return ALL_TABS;
  return ALL_TABS.filter((tab) => isSettingsTabVisibleForRole(tab.id, 'salesrep'));
}

function getVisibleMobileSettingsTabs(isSalesRep: boolean) {
  if (!isSalesRep) return MOBILE_SETTINGS_TABS;
  return MOBILE_SETTINGS_TABS.filter((tab) => isSettingsTabVisibleForRole(tab.id, 'salesrep'));
}

function SalesRepProfileSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { user, profile, fetchProfile } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [timezone, setTimezone] = useState<UsProfileTimezone>('America/New_York');
  const [defaultDifficulty, setDefaultDifficulty] = useState<DefaultDifficulty>('intermediate');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadProfile = async () => {
      if (!user) {
        setLoaded(false);
        return;
      }
      if (isLocalMode) {
        setFullName(user.user_metadata?.full_name || 'Sales Rep');
        setJobTitle('');
        setTimezone(normalizeUsMainlandTimezone(undefined, Intl.DateTimeFormat().resolvedOptions().timeZone));
        setDefaultDifficulty('intermediate');
        if (!cancelled) setLoaded(true);
        return;
      }
      await fetchProfile();
      if (cancelled) return;
      const p = useAuthStore.getState().profile;
      const od =
        p?.onboarding_data && typeof p.onboarding_data === 'object' && !Array.isArray(p.onboarding_data)
          ? (p.onboarding_data as Record<string, unknown>)
          : {};
      setFullName((typeof p?.full_name === 'string' && p.full_name) || user.user_metadata?.full_name || '');
      setJobTitle(typeof od.job_title === 'string' ? od.job_title : '');
      setTimezone(
        normalizeUsMainlandTimezone(
          typeof od.timezone === 'string' ? od.timezone : undefined,
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        ),
      );
      const d = p?.default_difficulty;
      setDefaultDifficulty(d === 'beginner' || d === 'intermediate' || d === 'advanced' ? d : 'intermediate');
      setLoaded(true);
    };
    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [user, fetchProfile]);

  const handleSave = async () => {
    if (isLocalMode) {
      showToast('Profile is not saved in local dev mode.', 'error');
      return;
    }
    if (!user?.id) {
      showToast('Not signed in.', 'error');
      return;
    }
    if (!fullName.trim()) {
      showToast('Full name is required.', 'error');
      return;
    }

    setSaving(true);
    const current = useAuthStore.getState().profile;
    const prevOd =
      current?.onboarding_data && typeof current.onboarding_data === 'object' && !Array.isArray(current.onboarding_data)
        ? { ...(current.onboarding_data as Record<string, unknown>) }
        : {};
    const onboarding_data = {
      ...prevOd,
      job_title: jobTitle.trim(),
      timezone: timezone.trim(),
    };
    const { data: updatedRow, error: profileError } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        email: user.email ?? current?.email ?? null,
        default_difficulty: defaultDifficulty,
        onboarding_data,
      })
      .eq('id', user.id)
      .select('id')
      .maybeSingle();
    if (profileError || !updatedRow) {
      setSaving(false);
      showToast(profileError?.message || 'Could not save profile', 'error');
      return;
    }
    const { error: authMetaError } = await supabase.auth.updateUser({ data: { full_name: fullName.trim() } });
    if (authMetaError && process.env.NODE_ENV === 'development') {
      console.warn('[SalesRepProfileSection] auth.updateUser metadata:', authMetaError);
    }
    await fetchProfile();
    setSaving(false);
    setHasChanges(false);
    showToast('Learner profile saved!');
  };

  const email = user?.email || profile?.email || '';
  const avatarUrl = user?.user_metadata?.avatar_url;
  const initials =
    (fullName || email)
      .split(' ')
      .map((n: string) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'SR';

  if (!loaded) {
    return (
      <SectionLayout title=" Profile">
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
      </SectionLayout>
    );
  }

  return (
    <SectionLayout title=" Profile" description="Manage your profile and practice preferences.">
      <Panel>
        <PanelHeader title="Sales Rep Identity" description="How your profile appears in training and leaderboards" />
        <PanelBody className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-4">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={fullName || 'Profile avatar'} className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bt)] text-lg font-semibold text-[var(--blue)]">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-[color:var(--t1)]">{fullName || 'Your name'}</p>
              <p className="truncate text-[12px] text-[color:var(--t2)]">{email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="sr-fullName" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">
                Full name *
              </label>
              <Input
                id="sr-fullName"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setHasChanges(true);
                }}
                placeholder="Your full name"
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sr-email" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">
                Email
              </label>
              <Input id="sr-email" value={email} disabled className={cn(SETTINGS_INPUT_CLASS, 'cursor-not-allowed opacity-60')} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sr-jobTitle" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">
                Role title
              </label>
              <Input
                id="sr-jobTitle"
                value={jobTitle}
                onChange={(e) => {
                  setJobTitle(e.target.value);
                  setHasChanges(true);
                }}
                placeholder="e.g. SDR, AE"
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sr-timezone" className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]">
                Timezone
              </label>
              <Select
                value={timezone}
                onValueChange={(v) => {
                  setTimezone(v as UsProfileTimezone);
                  setHasChanges(true);
                }}
              >
                <SelectTrigger id="sr-timezone" className={SETTINGS_SELECT_TRIGGER}>
                  <SelectValue placeholder="Select time zone" />
                </SelectTrigger>
                <SelectContent>
                  {US_PROFILE_TIMEZONE_OPTIONS.map((z) => {
                    const label = timezoneSelectTextValue(z);
                    return (
                      <SelectItem key={z.iana} value={z.iana} textValue={label}>
                        {label}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader
          title="Practice Defaults"
          description="Set your default challenge level for new training sessions"
        />
        <PanelBody>
          <Select
            value={defaultDifficulty}
            onValueChange={(v) => {
              setDefaultDifficulty(v as DefaultDifficulty);
              setHasChanges(true);
            }}
          >
            <SelectTrigger className={cn(SETTINGS_SELECT_TRIGGER, 'max-w-md')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="beginner">Beginner</SelectItem>
              <SelectItem value="intermediate">Intermediate</SelectItem>
              <SelectItem value="advanced">Advanced</SelectItem>
            </SelectContent>
          </Select>
          <p className="mt-2 text-[11px] text-[color:var(--t3)]">You can still change level per module when you train.</p>
        </PanelBody>
      </Panel>

      <div className="flex items-center justify-between border-t pt-4" style={{ borderColor: 'var(--line)' }}>
        {hasChanges ? (
          <span className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--a)' }}>
            <AlertTriangle className="h-3 w-3" /> Unsaved changes
          </span>
        ) : (
          <span />
        )}
        <Button onClick={handleSave} disabled={saving || !hasChanges} className={PRIMARY_BLUE_BUTTON}>
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Check className="mr-2 h-4 w-4" />
              Save Learner Profile
            </>
          )}
        </Button>
      </div>
    </SectionLayout>
  );
}

function TabNav({
  currentTab,
  onSelect,
  tabs,
}: {
  currentTab: TabId;
  onSelect: (t: TabId) => void;
  tabs: typeof ALL_TABS;
}) {
  return (
    <nav
      className="flex shrink-0 flex-wrap gap-1 rounded-[12px] p-1"
      style={{ background: 'var(--s2)', border: '1px solid var(--line2)' }}
      aria-label="Settings navigation"
    >
      {tabs.map((tab) => {
        const active = currentTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            className="flex cursor-pointer items-center gap-2 rounded-[8px] px-3.5 py-2 text-[12px] font-semibold transition-all duration-150"
            style={
              active
                ? { background: 'var(--bt)', color: 'var(--blue)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)' }
                : { background: 'transparent', color: 'var(--t2)' }
            }
            onMouseEnter={(e) => {
              if (!active) {
                (e.currentTarget as HTMLElement).style.background = 'var(--s3)';
                (e.currentTarget as HTMLElement).style.color = 'var(--t1)';
              }
            }}
            onMouseLeave={(e) => {
              if (!active) {
                (e.currentTarget as HTMLElement).style.background = 'transparent';
                (e.currentTarget as HTMLElement).style.color = 'var(--t2)';
              }
            }}
          >
            <tab.icon className="h-3.5 w-3.5 shrink-0" />
            <span>{tab.label}</span>
            {'badge' in tab && tab.badge && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                style={{ background: 'var(--blue)', color: '#fff' }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

// ── MAIN PAGE ──────────────────────────────────────────────────────────────────

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signOut, role } = useAuthStore();
  const { toast, show: showToast } = useToast();
  const isSalesRep = role === 'salesrep';
  const settingsEyebrow = isSalesRep ? 'Learner' : 'Account';
  const settingsSubtitle = isSalesRep
    ? 'Manage your profile, connected apps, and notifications'
    : 'Manage your account, team, and preferences';
  const visibleTabs = useMemo(() => getVisibleSettingsTabs(isSalesRep), [isSalesRep]);
  const visibleMobileTabs = useMemo(() => getVisibleMobileSettingsTabs(isSalesRep), [isSalesRep]);

  const searchTab = searchParams.get('tab');
  const currentTab = normalizeSettingsTabQuery(searchTab);
  const effectiveTab = useMemo<TabId>(() => {
    if (isSalesRep && !isSettingsTabVisibleForRole(currentTab, 'salesrep')) return 'profile';
    return currentTab;
  }, [currentTab, isSalesRep]);

  const setTab = useCallback(
    (tab: TabId) => { router.push(`/settings?tab=${tab}`, { scroll: false }); },
    [router],
  );

  useEffect(() => {
    if (searchTab === 'audit') {
      router.replace('/settings?tab=profile', { scroll: false });
    }
    if (searchTab === 'integrations') {
      router.replace(
        isSalesRep ? SALES_REP_CONNECTED_APPS_PATH : '/settings?tab=profile',
        { scroll: false },
      );
    }
  }, [searchTab, router, isSalesRep]);

  useEffect(() => {
    if (isSalesRep && !isSettingsTabVisibleForRole(currentTab, 'salesrep')) {
      router.replace('/settings?tab=profile', { scroll: false });
    }
  }, [isSalesRep, currentTab, router]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('sn-settings-visited');
      const prev = new Set<string>(stored ? JSON.parse(stored) : []);
      if (prev.has(effectiveTab)) return;
      prev.add(effectiveTab);
      localStorage.setItem('sn-settings-visited', JSON.stringify([...prev]));
    } catch { /* ignore */ }
  }, [effectiveTab]);

  const sectionProps = { showToast };

  const renderSection = () => {
    switch (effectiveTab) {
      case 'profile':       return isSalesRep ? <SalesRepProfileSection {...sectionProps} /> : <ProfileSection {...sectionProps} />;
      case 'security':      return <SecuritySection {...sectionProps} />;
      case 'team':          return <TeamSection {...sectionProps} />;
      case 'notifications': return <NotificationsSection {...sectionProps} />;
      case 'appearance':    return <SettingsAppearanceSection {...sectionProps} />;
      case 'assistant':     return <SettingsAssistantSection {...sectionProps} />;
      case 'privacy':       return <SettingsPrivacySection {...sectionProps} />;
      case 'help':          return <HelpCenterContent embedded />;
      default:              return <ProfileSection {...sectionProps} />;
    }
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      style={{ background: 'var(--bg)' }}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-12 pt-0">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-[18px] px-4 pb-2 sm:px-6 md:max-w-6xl md:px-8 lg:max-w-7xl 2xl:max-w-screen-2xl">

        {/* ── Page header ──────────────────────────────────────────── */}
        <header className="flex w-full min-w-0 shrink-0 items-end justify-between gap-4 pt-7">
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              {settingsEyebrow}
            </p>
            <h1 className="mb-1 text-[26px] font-bold leading-[1.05] tracking-[-0.035em] text-[color:var(--t1)]">
              Settings
            </h1>
            <p className="text-[13px] leading-snug text-[color:var(--t2)]">{settingsSubtitle}</p>
          </div>
          {/* Mobile: sign-out link */}
          <button
            type="button"
            onClick={() => signOut('/auth/login')}
            className="mb-1 hidden shrink-0 text-[12px] font-medium sm:block"
            style={{ color: 'var(--r)' }}
          >
            Log out
          </button>
        </header>

        {/* ── Tab strip ────────────────────────────────────────────── */}
        {/* Desktop: full horizontal tab bar */}
        <div className="hidden shrink-0 flex-wrap items-center gap-2 md:flex">
          <TabNav currentTab={effectiveTab} onSelect={setTab} tabs={visibleTabs} />
          {isSalesRep ? (
            <Link
              href={SALES_REP_CONNECTED_APPS_PATH}
              className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <Plug className="size-3.5 shrink-0" aria-hidden />
              Connected apps
              <ChevronRight className="size-3.5 shrink-0 opacity-60" aria-hidden />
            </Link>
          ) : null}
        </div>

        {/* Mobile: compact select */}
        <div className="shrink-0 md:hidden">
          <Select value={effectiveTab} onValueChange={(v) => setTab(v as TabId)}>
            <SelectTrigger className={cn(SETTINGS_SELECT_TRIGGER, 'h-10 w-full')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {visibleMobileTabs.map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isSalesRep ? (
            <Link
              href={SALES_REP_CONNECTED_APPS_PATH}
              className="mt-2 flex h-10 w-full items-center justify-between rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
            >
              <span className="inline-flex items-center gap-2">
                <Plug className="size-4 text-[color:var(--blue)]" aria-hidden />
                Connected apps
              </span>
              <ChevronRight className="size-4 text-[color:var(--t3)]" aria-hidden />
            </Link>
          ) : null}
        </div>

        {/* ── Divider ──────────────────────────────────────────────── */}
        <div className="h-px w-full shrink-0" style={{ background: 'var(--line)' }} />

        {/* ── Section content ──────────────────────────────────────── */}
        <div className="w-full">{renderSection()}</div>
        </div>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <Suspense
          fallback={
            <div className="flex h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--blue)' }} />
            </div>
          }
        >
          <SettingsContent />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}
