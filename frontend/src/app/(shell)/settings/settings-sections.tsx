'use client';

import { useState, useEffect, useCallback, useMemo, Suspense, type ComponentProps } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type TabId } from '@/components/settings/settings-menu-config';
import {
  US_PROFILE_TIMEZONE_OPTIONS,
  normalizeUsMainlandTimezone,
  timezoneSelectTextValue,
  type UsProfileTimezone,
} from '@/config/us-timezones';
import { HelpCenterContent } from '@/components/help/HelpCenterContent';
import { PricingPlansContent } from '@/components/billing/PricingPlansContent';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { api } from '@/lib/api/authFetch';
import { looksLikeEmail } from '@/lib/utils/display';
import { SettingsTeamInvitesSection } from '@/components/settings/SettingsTeamInvitesSection';
import { SettingsAdmin } from '@/features/owner-portfolio/settings-admin';
import { NOTIFICATION_PREFS_UPDATED_EVENT } from '@/lib/notifications/inboxEvents';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
  User, Shield, Users, Bell,
  Check, X, Loader2,
  AlertTriangle,
  Eye, EyeOff, Trash2, Search,
  BarChart2,
} from 'lucide-react';


// ── Types ────────────────────────────────────────────────────────────────────

function SettingsPrimaryButton({ className, style, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      className={cn(
        'rounded-lg border-[color:var(--bb)] bg-[color:var(--blue)] font-semibold text-white shadow-sm transition-opacity hover:bg-[color:var(--blue)] hover:opacity-[0.92] disabled:opacity-40',
        className,
      )}
      style={{ ...style }}
      {...props}
    />
  );
}

// ── Toast ────────────────────────────────────────────────────────────────────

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
        'fixed bottom-6 right-6 z-[600] flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-xl transition-all duration-300',
        toast.type === 'error' && 'bg-destructive text-destructive-foreground',
      )}
      style={
        toast.type === 'success'
          ? { background: 'var(--blue)', border: '1px solid var(--bb)' }
          : undefined
      }
    >
      {toast.type === 'success' ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
      {toast.message}
    </div>
  );
}

/** Default `Card` border + shadow read as a bright ring on dark backgrounds in settings. */
const settingsSurfaceCard = 'border-0 shadow-none';

// ── Section Wrapper ──────────────────────────────────────────────────────────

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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1">{description}</p>
        )}
      </div>
      <div className="h-px bg-border" />
      {children}
    </div>
  );
}

// ── Toggle Row ──────────────────────────────────────────────────────────────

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
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        checked ? 'bg-primary' : 'bg-muted',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
          checked ? 'translate-x-6' : 'translate-x-1'
        )}
      />
    </button>
  );
}

function NotificationPushRow({
  label,
  description,
  pushEnabled,
  onPushChange,
  locked,
}: {
  label: string;
  description?: string;
  pushEnabled: boolean;
  onPushChange: (v: boolean) => void;
  locked?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="flex flex-col items-center gap-1 shrink-0">
        <span className="text-[10px] font-bold text-muted-foreground tracking-wide">PUSH</span>
        <Toggle checked={pushEnabled} onChange={onPushChange} disabled={locked} />
      </div>
    </div>
  );
}

// ── SECTION 1: My Profile ────────────────────────────────────────────────────

type DefaultDifficulty = 'beginner' | 'intermediate' | 'advanced';

function ProfileSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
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
      if (!user) {
        setLoaded(false);
        return;
      }

      if (isLocalMode) {
        setFullName(user.user_metadata?.full_name || 'Dev User');
        setJobTitle('');
        setPhone('');
        setTimezone(
          normalizeUsMainlandTimezone(undefined, Intl.DateTimeFormat().resolvedOptions().timeZone)
        );
        setLanguage('en');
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

      const emailLower = (user.email || '').toLowerCase();
      let nameFromDb = typeof p?.full_name === 'string' ? p.full_name.trim() : '';
      const metaFn =
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
      if (nameFromDb && (nameFromDb.toLowerCase() === emailLower || looksLikeEmail(nameFromDb))) {
        nameFromDb = '';
      }
      const metaOk = metaFn && metaFn.toLowerCase() !== emailLower && !looksLikeEmail(metaFn) ? metaFn : '';
      setFullName(nameFromDb || metaOk || '');
      setJobTitle(typeof od.job_title === 'string' ? od.job_title : '');
      setPhone(typeof od.phone === 'string' ? od.phone : '');
      setTimezone(
        normalizeUsMainlandTimezone(
          typeof od.timezone === 'string' ? od.timezone : undefined,
          Intl.DateTimeFormat().resolvedOptions().timeZone
        )
      );
      setLanguage(typeof od.language === 'string' ? od.language : 'en');

      const fromOdDifficulty =
        typeof od.default_training_difficulty === 'string'
          ? od.default_training_difficulty
          : typeof od.default_difficulty === 'string'
            ? od.default_difficulty
            : undefined;
      const d = (p?.default_difficulty as string | undefined) ?? fromOdDifficulty;
      if (d === 'beginner' || d === 'intermediate' || d === 'advanced') {
        setDefaultDifficulty(d);
      } else {
        setDefaultDifficulty('intermediate');
      }

      setLoaded(true);
    };

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [user, fetchProfile]);

  const handleSave = async () => {
    if (isLocalMode) {
      showToast('Profile is not saved in local dev mode (no Supabase).', 'error');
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

    const { error } = await api.patch<{ profile?: Record<string, unknown> }>('/api/auth/me/profile', {
      full_name: fullName.trim(),
      job_title: jobTitle.trim(),
      phone: phone.trim(),
      timezone: timezone.trim(),
      language,
      default_difficulty: defaultDifficulty,
    });

    if (error) {
      setSaving(false);
      showToast(error, 'error');
      return;
    }

    await fetchProfile();
    setSaving(false);
    showToast('Profile saved!');
    setHasChanges(false);
  };

  const email = user?.email || profile?.email || '';
  const initials = (fullName || email)
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const avatarUrl = user?.user_metadata?.avatar_url;

  if (!loaded) {
    return (
      <SectionLayout title="My Profile">
        <div className="space-y-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </SectionLayout>
    );
  }

  return (
    <SectionLayout title="My Profile" description="Manage your personal information and preferences.">
      <Card className={settingsSurfaceCard}>
        <CardContent className="pt-6 space-y-6">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div className="relative">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={fullName}
                  className="w-20 h-20 rounded-full object-cover border-2 border-border"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-border bg-[color:var(--bt)] text-2xl font-bold text-[color:var(--blue)]">
                  {initials}
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{fullName || 'Your name'}</p>
              <p className="text-xs text-muted-foreground">{email}</p>
            </div>
          </div>

          {/* Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Full name *</Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setHasChanges(true); }}
                placeholder="Your full name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                value={email}
                disabled
                className="opacity-60 cursor-not-allowed"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="jobTitle">Job Title</Label>
              <Input
                id="jobTitle"
                value={jobTitle}
                onChange={(e) => { setJobTitle(e.target.value); setHasChanges(true); }}
                placeholder="e.g. Account Executive"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setHasChanges(true); }}
                placeholder="+1 (555) 000-0000"
                type="tel"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">Timezone</Label>
              <Select
                value={timezone}
                onValueChange={(v) => {
                  setTimezone(v as UsProfileTimezone);
                  setHasChanges(true);
                }}
              >
                <SelectTrigger id="timezone" className="w-full">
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
            <div className="space-y-2">
              <Label htmlFor="language">Language</Label>
              <Select value={language} onValueChange={(v) => { setLanguage(v); setHasChanges(true); }}>
                <SelectTrigger id="language" className="w-full">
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
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="defaultDifficulty">Default training difficulty</Label>
              <p className="text-xs text-muted-foreground">
                Used as your default level when starting training.
              </p>
              <Select
                value={defaultDifficulty}
                onValueChange={(v) => {
                  setDefaultDifficulty(v as DefaultDifficulty);
                  setHasChanges(true);
                }}
              >
                <SelectTrigger id="defaultDifficulty" className="max-w-md">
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

          <div className="flex items-center justify-between pt-2">
            {hasChanges && (
              <span className="text-xs text-warning font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Unsaved changes
              </span>
            )}
            <SettingsPrimaryButton
              onClick={() => void handleSave()}
              disabled={saving || !hasChanges}
              className="ml-auto"
            >
              {saving ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
              ) : (
                <><Check className="w-4 h-4 mr-2" />Save Profile</>
              )}
            </SettingsPrimaryButton>
          </div>
        </CardContent>
      </Card>
    </SectionLayout>
  );
}

// ── SECTION 2: Account & Security ────────────────────────────────────────────

function SecuritySection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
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
  const strengthColors = [
    '',
    'bg-destructive',
    'bg-warning',
    'bg-[color:var(--blue)]',
    'bg-[color:var(--blue)]',
  ];

  const handlePasswordChange = async () => {
    if (newPw !== confirmPw) { showToast('Passwords do not match', 'error'); return; }
    if (newPw.length < 8) { showToast('Password must be at least 8 characters', 'error'); return; }
    setSavingPw(true);
    const { error } = await changePasswordWithCurrent(currentPw, newPw);
    setSavingPw(false);
    if (error) {
      const msg =
        error && typeof error === 'object' && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Failed to update password';
      showToast(msg || 'Failed to update password', 'error');
    } else {
      showToast('Password updated!');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    }
  };

  return (
    <SectionLayout title="Account & Security" description="Manage your password and security settings.">
      {/* Email Card */}
      <Card className={settingsSurfaceCard}>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Email Address</CardTitle>
          <CardDescription>Your sign-in email address</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-3 bg-muted rounded-xl">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--bt)]">
              <User className="h-4 w-4 text-[color:var(--blue)]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{user?.email}</p>
            </div>
            <Badge variant="outline" className="ml-auto border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]">
              Verified
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Password Card */}
      <Card className={settingsSurfaceCard}>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Change Password</CardTitle>
          <CardDescription>Use a strong password to protect your account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Current Password</Label>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="••••••••"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label>New Password</Label>
            <Input
              type={showPw ? 'text' : 'password'}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="••••••••"
            />
            {newPw.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= strength ? strengthColors[strength] : 'bg-muted')}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {strength > 0 ? strengthLabels[strength] : ''}
                  {' '}— 8+ chars, uppercase, number, symbol
                </p>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>Confirm New Password</Label>
            <Input
              type={showPw ? 'text' : 'password'}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              placeholder="••••••••"
            />
            {confirmPw.length > 0 && confirmPw !== newPw && (
              <p className="text-xs text-destructive">Passwords do not match</p>
            )}
          </div>
          <SettingsPrimaryButton
            onClick={() => void handlePasswordChange()}
            disabled={savingPw || !currentPw || !newPw || !confirmPw}
          >
            {savingPw ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Updating...</> : 'Update Password'}
          </SettingsPrimaryButton>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className={cn(settingsSurfaceCard, 'bg-destructive/5 ring-1 ring-destructive/35')}>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-destructive tracking-tight flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Danger Zone
          </CardTitle>
          <CardDescription>Irreversible actions — proceed with caution</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl border border-border">
            <div>
              <p className="text-sm font-semibold text-foreground">Delete Account</p>
              <p className="text-xs text-muted-foreground">Permanently delete your account and all data</p>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setShowDeleteModal(true)}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Delete Confirm Modal */}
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
            <Input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteModal(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={deleteConfirm !== 'DELETE'}
              onClick={() => { showToast('Account deletion requested. Check your email.'); setShowDeleteModal(false); }}
            >
              Delete Forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}

// ── SECTION 4: Notifications ─────────────────────────────────────────────────

export function NotificationsSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const [prefs, setPrefs] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data, error } = await api.get<{ preferences: Record<string, any> }>(
        '/api/notifications/preferences',
      );
      if (data?.preferences && typeof data.preferences === 'object') {
        setPrefs(data.preferences);
      }
      if (error && process.env.NODE_ENV === 'development') {
        console.warn('[NotificationsSection] preferences load:', error);
      }
      setLoaded(true);
    };
    void load();
  }, []);

  const updatePref = async (key: string, channel: 'push' | 'single', value: boolean | string) => {
    const previous = prefs;
    const next = { ...prefs };
    if (channel === 'single') {
      next[key] = value;
    } else {
      next[key] = { ...(next[key] || {}), [channel]: value };
    }
    setPrefs(next);
    setSaving(true);
    const { error } = await api.patch<{ preferences?: Record<string, any> }>(
      '/api/notifications/preferences',
      { preferences: { [key]: next[key] } },
    );
    setSaving(false);
    if (error) {
      setPrefs(previous);
      showToast(error || 'Could not save notification settings', 'error');
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(NOTIFICATION_PREFS_UPDATED_EVENT, { detail: { preferences: next } }),
      );
    }
  };

  const pushPref = (key: string) => prefs[key]?.push === true;

  if (!loaded) {
    return (
      <SectionLayout title="Notifications">
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
        </div>
      </SectionLayout>
    );
  }

  const GROUP_CONFIG = [
    {
      label: 'Activity Alerts',
      icon: Bell,
      items: [
        { key: 'call_completed',    label: 'Call completed',               desc: 'After every practice call' },
        { key: 'call_score_ready',  label: 'Call score breakdown ready',   desc: 'When Hatch finishes scoring' },
        { key: 'perfect_call',      label: 'Perfect call achievement',     desc: 'When you hit 100% score' },
        { key: 'badge_earned',      label: 'New badge earned',             desc: 'Achievement unlocked' },
      ],
    },
    {
      label: 'Streak & Gamification',
      icon: BarChart2,
      items: [
        { key: 'streak_reminder',       label: 'Daily streak reminder',       desc: 'Remind me to keep my streak' },
        { key: 'streak_at_risk',        label: 'Streak at risk',              desc: '8pm warning before streak ends' },
        { key: 'streak_milestone',      label: 'Streak milestone reached',    desc: '7, 30, 100 day streaks' },
        { key: 'leaderboard_rank_change', label: 'Leaderboard rank change',   desc: 'When your rank moves up or down' },
        { key: 'weekly_leaderboard',    label: 'Weekly leaderboard summary',  desc: 'Every Monday morning' },
      ],
    },
    {
      label: 'Team & Collaboration',
      icon: Users,
      items: [
        { key: 'team_member_joined', label: 'Team member joined',    desc: 'When someone accepts your invite' },
        { key: 'invite_accepted',    label: 'Invite accepted',        desc: 'Your invitation was accepted' },
        { key: 'teammate_milestone', label: 'Teammate hit a milestone', desc: 'Celebrate team wins' },
      ],
    },
    {
      label: 'Research & Personas',
      icon: Search,
      items: [
        { key: 'research_complete',  label: 'Research pipeline complete', desc: 'Lead research finished' },
        { key: 'bulk_research_done', label: 'Bulk lead research done',    desc: 'All leads processed' },
        { key: 'persona_created',    label: 'Persona created',            desc: 'OCEAN profile ready' },
      ],
    },
    {
      label: 'System',
      icon: Shield,
      items: [
        { key: 'product_updates',      label: 'Product updates',       desc: 'New features and improvements' },
        { key: 'security_alerts',      label: 'Security alerts',       desc: 'New sign-ins and security events', locked: true },
        { key: 'billing_notifications', label: 'Billing notifications', desc: 'Receipts and plan changes' },
      ],
    },
  ];

  return (
    <SectionLayout title="Notifications" description="Control how and when SalesNest notifies you.">
      {/* Master toggle */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Mute All Notifications</p>
              <p className="text-xs text-muted-foreground mt-0.5">Temporarily silence all in-app push toasts</p>
            </div>
            <Toggle
              checked={prefs.mute_all ?? false}
              onChange={(v) => updatePref('mute_all', 'single', v)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Preference groups */}
      {GROUP_CONFIG.map(({ label, icon: GroupIcon, items }) => (
        <Card key={label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
              <GroupIcon className="w-4 h-4 text-primary shrink-0" />
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {items.map((item: { key: string; label: string; desc: string; locked?: boolean }) => (
              <NotificationPushRow
                key={item.key}
                label={item.label}
                description={item.desc}
                pushEnabled={item.locked ? true : pushPref(item.key)}
                onPushChange={(v) => updatePref(item.key, 'push', v)}
                locked={item.locked}
              />
            ))}
          </CardContent>
        </Card>
      ))}

      {saving && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border shadow-xl text-sm font-semibold text-muted-foreground">
          <Loader2 className="w-3 h-3 animate-spin" /> Saving...
        </div>
      )}
    </SectionLayout>
  );
}


export function SettingsSectionView({
  tab,
  showToast,
}: {
  tab: TabId;
  showToast: (message: string, type?: 'success' | 'error') => void;
}) {
  const sectionProps = { showToast };
  switch (tab) {
    case "profile":       return <ProfileSection {...sectionProps} />;
    case "security":      return <SecuritySection {...sectionProps} />;
    case "team":
      return (
        <SectionLayout
          title="Team & invites"
          description="Invite teammates and see who is on your roster."
        >
          <SettingsTeamInvitesSection />
        </SectionLayout>
      );
    case "pricing":
    case "billing":
      return <PricingPlansContent />;
    case "help":          return <HelpCenterContent embedded />;
    case "admin":
    case "owner_users":
      return <SettingsAdmin embedded section="users" />;
    case "owner_stores":
      return <SettingsAdmin embedded section="stores" />;
    case "owner_alerts":
      return <SettingsAdmin embedded section="notifications" />;
    case "owner_crm":
      return <SettingsAdmin embedded section="integrations" />;
    default:              return <ProfileSection {...sectionProps} />;
  }
}

export { useToast, Toast };
