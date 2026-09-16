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
  settingsTabLabel,
  adminSectionFromOwnerSettingsTab,
  isOwnerPortfolioSettingsTab,
  ownerSettingsTabFromAdminSection,
  type TabId,
} from '@/components/settings/settings-menu-config';
import {
  US_PROFILE_TIMEZONE_OPTIONS,
  normalizeUsMainlandTimezone,
  timezoneSelectTextValue,
  type UsProfileTimezone,
} from '@/config/us-timezones';
import { HelpCenterContent } from '@/components/help/HelpCenterContent';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { supabase } from '@/lib/supabase/client';
import { api } from '@/lib/api/authFetch';
import { SettingsTeamInvitesSection } from '@/components/settings/SettingsTeamInvitesSection';
import { SettingsAppearanceSection } from '@/components/settings/AppearanceSection';
import { SettingsAssistantSection } from '@/components/settings/AssistantSection';
import { SettingsPrivacySection } from '@/components/settings/PrivacySection';
import { SettingsAdmin } from '@/features/owner-portfolio/settings-admin';
import { BillingWorkspace } from '@/features/billing/BillingWorkspace';
import { isOwnerRole } from '@/lib/auth/roles';
import {
  OWNER_PAGE_EYEBROW_CLASS,
  OWNER_PAGE_SUBTITLE_CLASS,
  OWNER_PAGE_TITLE_CLASS,
} from '@/features/owner-portfolio/OwnerPageHeader';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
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
  User, Shield, Users,
  Check, X, Loader2,
  AlertTriangle,
  Eye, EyeOff, Trash2,
  Plug, ChevronRight, Mail, Lock,
} from 'lucide-react';

// ── Design tokens (workspace / analytics) ─────────────────────────────────────

const SETTINGS_PANEL = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
);

const SETTINGS_INSET = cn(
  'rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
);

const FIELD_LABEL =
  'block text-[12px] font-medium text-[color:var(--t2)]';

const PRIMARY_BLUE_BUTTON = cn(
  'rounded-xl bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50',
);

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
    <div className="flex flex-col gap-[14px]">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
          {title}
        </h2>
        {description ? (
          <p className="mt-1.5 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            {description}
          </p>
        ) : null}
      </div>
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
  return <div className={cn(SETTINGS_PANEL, 'overflow-hidden', className)}>{children}</div>;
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
    <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-5 py-4">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{description}</p>
        ) : null}
      </div>
      {right}
    </div>
  );
}

function PanelBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('px-5 py-5', className)}>{children}</div>;
}

// ── SECTION 1: My Profile ──────────────────────────────────────────────────────

type DefaultDifficulty = 'beginner' | 'intermediate' | 'advanced';

function ProfileSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { user, profile, fetchProfile, role } = useAuthStore();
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
      <label htmlFor={id} className={FIELD_LABEL}>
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
              <label htmlFor="timezone" className={FIELD_LABEL}>Timezone</label>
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
              {isOwnerRole(role) ? (
                <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
                  Quiet hours and the weekly digest use this timezone.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="language" className={FIELD_LABEL}>Language</label>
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
              <label htmlFor="defaultDifficulty" className={FIELD_LABEL}>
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

          <div className="flex items-center justify-between border-t border-[color:var(--line2)] pt-4">
            {hasChanges ? (
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--a)]">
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

const PW_STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'] as const;

function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

function strengthBarClass(strength: number, segment: number) {
  if (segment > strength) return 'bg-[color:var(--s4)]';
  if (strength <= 1) return 'bg-[color:var(--r)]';
  if (strength === 2) return 'bg-[color:var(--a)]';
  if (strength === 3) return 'bg-[color:var(--blue)]';
  return 'bg-[color:var(--g)]';
}

function SecurityPasswordField({
  id,
  label,
  value,
  onChange,
  show,
  placeholder = '••••••••',
  autoComplete,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
      </label>
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={SETTINGS_INPUT_CLASS}
      />
      {error ? <p className="text-[11px] text-[color:var(--r)]">{error}</p> : null}
    </div>
  );
}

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

  const strength = passwordStrength(newPw);
  const pwRequirements = [
    { label: 'At least 8 characters', met: newPw.length >= 8 },
    { label: 'One uppercase letter', met: /[A-Z]/.test(newPw) },
    { label: 'One number', met: /[0-9]/.test(newPw) },
    { label: 'One symbol', met: /[^A-Za-z0-9]/.test(newPw) },
  ];
  const passwordsMatch = confirmPw.length === 0 || confirmPw === newPw;
  const canUpdatePassword =
    Boolean(currentPw && newPw && confirmPw && passwordsMatch && strength >= 4);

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
    <SectionLayout title="Account & Security" description="Manage sign-in details and protect your account.">
      <Panel>
        <PanelHeader
          title="Sign-in email"
          description="The address you use to log in"
        />
        <PanelBody className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]">
              <Mail className="size-5 text-[color:var(--blue)]" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-[color:var(--t1)]">{user?.email ?? '—'}</p>
              <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Primary account email</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[color:var(--gb)] bg-[color:var(--gt)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--g)]">
              <Check className="size-3" aria-hidden />
              Verified
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
            To change your email, contact your workspace admin or support.
          </p>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader
          title="Password"
          description="Choose a strong password you do not use elsewhere"
          right={
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              {showPw ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
              {showPw ? 'Hide' : 'Show'}
            </button>
          }
        />
        <PanelBody>
          <form
            className="relative space-y-5"
            autoComplete="on"
            onSubmit={(e) => {
              e.preventDefault();
              void handlePasswordChange();
            }}
          >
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

            <SecurityPasswordField
              id="current-password"
              label="Current password"
              value={currentPw}
              onChange={setCurrentPw}
              show={showPw}
              autoComplete="current-password"
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SecurityPasswordField
                id="new-password"
                label="New password"
                value={newPw}
                onChange={setNewPw}
                show={showPw}
                autoComplete="new-password"
              />
              <SecurityPasswordField
                id="confirm-password"
                label="Confirm new password"
                value={confirmPw}
                onChange={setConfirmPw}
                show={showPw}
                autoComplete="new-password"
                error={!passwordsMatch ? 'Passwords do not match' : undefined}
              />
            </div>

            {newPw.length > 0 ? (
              <div className={cn('space-y-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4')}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-1 gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={cn('h-1 flex-1 rounded-full transition-colors', strengthBarClass(strength, i))}
                      />
                    ))}
                  </div>
                  {strength > 0 ? (
                    <span className="shrink-0 text-[11px] font-semibold text-[color:var(--t2)]">
                      {PW_STRENGTH_LABELS[strength]}
                    </span>
                  ) : null}
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {pwRequirements.map((req) => (
                    <li key={req.label} className="flex items-center gap-2 text-[11px]">
                      <span
                        className={cn(
                          'flex size-4 shrink-0 items-center justify-center rounded-full',
                          req.met
                            ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                            : 'bg-[color:var(--s4)] text-[color:var(--t3)]',
                        )}
                      >
                        <Check className="size-2.5" aria-hidden />
                      </span>
                      <span className={req.met ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]'}>
                        {req.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex items-center justify-end border-t border-[color:var(--line2)] pt-4">
              <Button type="submit" disabled={savingPw || !canUpdatePassword} className={PRIMARY_BLUE_BUTTON}>
                {savingPw ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Updating…
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 size-4" />
                    Update password
                  </>
                )}
              </Button>
            </div>
          </form>
        </PanelBody>
      </Panel>

      <Panel className="border-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]">
        <PanelHeader
          title={
            <span className="inline-flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))]">
                <AlertTriangle className="size-3.5 text-[color:var(--r)]" aria-hidden />
              </span>
              Danger zone
            </span>
          }
          description="Permanent actions that cannot be undone"
        />
        <PanelBody>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">Delete account</p>
              <p className="mt-1 max-w-[48ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
                Permanently remove your account, training history, and all associated data.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleteModal(true)}
              className="shrink-0 border-[color:color-mix(in_oklab,var(--r)_35%,var(--line2))] text-[color:var(--r)] hover:bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] hover:text-[color:var(--r)]"
            >
              <Trash2 className="mr-1.5 size-4" />
              Delete account
            </Button>
          </div>
        </PanelBody>
      </Panel>

      <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <DialogContent className="border-[color:var(--line2)] bg-[color:var(--s2)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[color:var(--r)]">
              <AlertTriangle className="size-4" aria-hidden />
              Delete account
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              This will permanently delete your account, all training sessions, leads, and data. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <label htmlFor="delete-confirm" className={FIELD_LABEL}>
              Type <span className="font-semibold text-[color:var(--t1)]">DELETE</span> to confirm
            </label>
            <Input
              id="delete-confirm"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE"
              className={SETTINGS_INPUT_CLASS}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => setShowDeleteModal(false)}
              className="border-[color:var(--line2)] bg-transparent text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteConfirm !== 'DELETE'}
              onClick={() => {
                showToast('Account deletion requested. Check your email.');
                setShowDeleteModal(false);
              }}
            >
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}


// ── Horizontal Tab Nav ─────────────────────────────────────────────────────────

const ALL_TABS = SETTINGS_MENU_SECTIONS.flatMap((s) =>
  s.rows.filter((r): r is Extract<typeof r, { kind: 'tab' }> => r.kind === 'tab'),
);

function getVisibleSettingsTabs(role: string | null | undefined) {
  return ALL_TABS.filter((tab) => isSettingsTabVisibleForRole(tab.id, role)).map((tab) => {
    const label = settingsTabLabel(tab.id, role);
    return label ? { ...tab, label } : tab;
  });
}

function getVisibleMobileSettingsTabs(role: string | null | undefined) {
  return MOBILE_SETTINGS_TABS.filter((tab) => isSettingsTabVisibleForRole(tab.id, role)).map((tab) => {
    const label = settingsTabLabel(tab.id, role);
    return label ? { ...tab, label } : tab;
  });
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
      <SectionLayout title="Profile">
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
      </SectionLayout>
    );
  }

  return (
    <SectionLayout title="Profile" description="Manage your profile and practice preferences.">
      <Panel>
        <PanelHeader title="Your profile" description="How you appear in training and on leaderboards" />
        <PanelBody className="space-y-5">
          <div className={cn('flex items-center gap-4 p-4', SETTINGS_INSET)}>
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
              <label htmlFor="sr-fullName" className={FIELD_LABEL}>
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
              <label htmlFor="sr-email" className={FIELD_LABEL}>
                Email
              </label>
              <Input id="sr-email" value={email} disabled className={cn(SETTINGS_INPUT_CLASS, 'cursor-not-allowed opacity-60')} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sr-jobTitle" className={FIELD_LABEL}>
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
              <label htmlFor="sr-timezone" className={FIELD_LABEL}>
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
          title="Practice defaults"
          description="Default challenge level for new training sessions"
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

      <div className="flex items-center justify-between border-t border-[color:var(--line2)] pt-4">
        {hasChanges ? (
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--a)]">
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
      className="-mb-px flex shrink-0 flex-wrap gap-1"
      aria-label="Settings navigation"
    >
      {tabs.map((tab) => {
        const active = currentTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors',
              active
                ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                : 'border-transparent text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:text-[color:var(--t1)]',
            )}
          >
            <tab.icon className="size-4 shrink-0" aria-hidden />
            <span>{tab.label}</span>
            {'badge' in tab && tab.badge ? (
              <span className="rounded-full bg-[color:var(--blue)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                {tab.badge}
              </span>
            ) : null}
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
  const isOwner = isOwnerRole(role);
  const settingsEyebrow = isSalesRep ? 'Learner' : isOwner ? 'Settings' : 'Account';
  const settingsSubtitle = isSalesRep
    ? 'Manage your profile and connected apps'
    : isOwner
      ? 'Your account, rooftop access, alert prefs, and live CRM connections'
      : 'Manage your account, team, and preferences';
  const visibleTabs = useMemo(() => getVisibleSettingsTabs(role), [role]);
  const visibleMobileTabs = useMemo(() => getVisibleMobileSettingsTabs(role), [role]);

  const searchTab = searchParams.get('tab');
  const currentTab = normalizeSettingsTabQuery(searchTab);
  const effectiveTab = useMemo<TabId>(() => {
    if (isOwner && currentTab === 'admin') {
      return ownerSettingsTabFromAdminSection(searchParams.get('section'));
    }
    if (!searchTab && isOwner) return 'owner_users';
    if (!isSettingsTabVisibleForRole(currentTab, role)) return isOwner ? 'owner_users' : 'profile';
    return currentTab;
  }, [currentTab, role, isOwner, searchTab, searchParams]);

  const setTab = useCallback(
    (tab: TabId) => { router.push(`/settings?tab=${tab}`, { scroll: false }); },
    [router],
  );

  useEffect(() => {
    if (searchTab === 'audit') {
      router.replace('/settings?tab=profile', { scroll: false });
    }
    if (searchTab === 'notifications') {
      router.replace('/notifications', { scroll: false });
    }
    if (searchTab === 'integrations') {
      router.replace(
        isOwner
          ? '/settings?tab=owner_crm'
          : isSalesRep
            ? SALES_REP_CONNECTED_APPS_PATH
            : '/settings?tab=profile',
        { scroll: false },
      );
    }
    if (isOwner && searchTab === 'admin') {
      router.replace(
        `/settings?tab=${ownerSettingsTabFromAdminSection(searchParams.get('section'))}`,
        { scroll: false },
      );
    }
    if (isOwner && (!searchTab || searchTab === 'team')) {
      router.replace('/settings?tab=owner_users', { scroll: false });
    }
  }, [searchTab, router, isSalesRep, isOwner, searchParams]);

  useEffect(() => {
    if (isOwner && currentTab === 'admin') return;
    if (!isSettingsTabVisibleForRole(currentTab, role)) {
      router.replace(isOwner ? '/settings?tab=owner_users' : '/settings?tab=profile', { scroll: false });
    }
  }, [role, currentTab, router, isOwner]);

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
      case 'team':
        return (
          <SectionLayout
            title="Team & invites"
            description="Invite teammates and see who is on your roster."
          >
            <SettingsTeamInvitesSection />
          </SectionLayout>
        );
      case 'billing':
      case 'pricing':
        return <BillingWorkspace />;
      case 'help':          return <HelpCenterContent embedded />;
      case 'admin':
      case 'owner_users':
      case 'owner_stores':
      case 'owner_alerts':
      case 'owner_crm':
        return (
          <SettingsAdmin
            embedded
            section={
              isOwnerPortfolioSettingsTab(effectiveTab)
                ? adminSectionFromOwnerSettingsTab(effectiveTab)
                : searchParams.get('section')
            }
          />
        );
      case 'appearance':    return <SettingsAppearanceSection {...sectionProps} />;
      case 'assistant':     return <SettingsAssistantSection {...sectionProps} />;
      case 'privacy':       return <SettingsPrivacySection {...sectionProps} />;
      default:              return <ProfileSection {...sectionProps} />;
    }
  };

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              {isOwner ? (
                <>
                  <p className={OWNER_PAGE_EYEBROW_CLASS}>Owner · {settingsEyebrow}</p>
                  <h1 className={OWNER_PAGE_TITLE_CLASS}>Settings</h1>
                  <p className={OWNER_PAGE_SUBTITLE_CLASS}>{settingsSubtitle}</p>
                </>
              ) : (
                <>
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                    {settingsEyebrow}
                  </p>
                  <h1 className="mt-1 text-[clamp(1.35rem,2.8vw,1.75rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                    Settings
                  </h1>
                  <p className="mt-1.5 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                    {settingsSubtitle}
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => signOut('/auth/login')}
              className="hidden shrink-0 text-[12px] font-medium text-[color:var(--r)] hover:opacity-80 sm:block"
            >
              Log out
            </button>
          </div>

          <div className="hidden flex-col gap-3 md:flex">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <TabNav currentTab={effectiveTab} onSelect={setTab} tabs={visibleTabs} />
              {isSalesRep ? (
                <Link
                  href={SALES_REP_CONNECTED_APPS_PATH}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                >
                  <Plug className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                  Connected apps
                  <ChevronRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                </Link>
              ) : null}
            </div>
          </div>

          <div className="md:hidden">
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
        </header>

        <div className="w-full min-w-0">{renderSection()}</div>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className={cn('flex min-h-0 flex-1 items-center justify-center bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <Loader2 className="size-8 animate-spin text-[color:var(--blue)]" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
