'use client';

/**
 * SalesNest Settings Page
 *
 * Codebase audit:
 * - Framework:    Next.js App Router (searchParams for tab routing)
 * - Font:         Inter (next/font in root layout)
 * - Theme:        CSS variables (--background, --card, --primary, --muted, --border, etc.)
 * - Dark mode:    .dark class on <html>, toggled by ThemeToggle
 * - Icons:        Lucide React
 * - Components:   shadcn/ui (Button, Card, Input, Label, Badge, Dialog, Tabs)
 * - State:        Zustand (useAuthStore)
 * - API:          api.get/post/patch via authFetch.ts
 * - Auth:         Supabase via useAuthStore
 * - Existing inv: /api/invitations/ (send, create-link, list, validate, accept, check-paywall)
 */

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MOBILE_SETTINGS_TABS,
  SETTINGS_MENU_SECTIONS,
  normalizeSettingsTabQuery,
  type TabId,
} from '@/components/settings/settings-menu-config';
import {
  US_PROFILE_TIMEZONE_OPTIONS,
  normalizeUsMainlandTimezone,
  timezoneSelectTextValue,
  type UsProfileTimezone,
} from '@/config/us-timezones';
import { HelpCenterContent } from '@/components/help/HelpCenterContent';
import { SettingsAppearanceSection } from '@/components/settings/AppearanceSection';
import { SettingsAssistantSection } from '@/components/settings/AssistantSection';
import { SettingsPrivacySection } from '@/components/settings/PrivacySection';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { supabase } from '@/lib/supabase/client';
import { api } from '@/lib/api/authFetch';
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
  User, Shield, Users, Bell, Palette, Bot, Lock,
  ChevronRight, Check, X, Loader2,
  Send, Link2, Copy, XCircle, MoreHorizontal, Crown, AlertTriangle,
  Eye, EyeOff, Trash2, UserPlus, Search, RefreshCw,
  BarChart2,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: string;
  status: string;
  joined_at?: string;
  is_current_user: boolean;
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
    <div className={cn(
      'fixed bottom-6 right-6 z-[100] flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold shadow-xl transition-all duration-300',
      toast.type === 'success'
        ? 'bg-success text-success-foreground'
        : 'bg-destructive text-destructive-foreground'
    )}>
      {toast.type === 'success' ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
      {toast.message}
    </div>
  );
}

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
    <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="flex items-center gap-4 shrink-0">
        {!emailOnly && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold text-muted-foreground tracking-wide">PUSH</span>
            <Toggle
              checked={pushEnabled ?? false}
              onChange={onPushChange ?? (() => {})}
              disabled={locked}
            />
          </div>
        )}
        {!pushOnly && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold text-muted-foreground tracking-wide">EMAIL</span>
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

      setFullName(
        (typeof p?.full_name === 'string' && p.full_name) || user.user_metadata?.full_name || ''
      );
      setJobTitle(typeof od.job_title === 'string' ? od.job_title : '');
      setPhone(typeof od.phone === 'string' ? od.phone : '');
      setTimezone(
        normalizeUsMainlandTimezone(
          typeof od.timezone === 'string' ? od.timezone : undefined,
          Intl.DateTimeFormat().resolvedOptions().timeZone
        )
      );
      setLanguage(typeof od.language === 'string' ? od.language : 'en');

      const d = p?.default_difficulty;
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

    const current = useAuthStore.getState().profile;
    const prevOd =
      current?.onboarding_data &&
      typeof current.onboarding_data === 'object' &&
      !Array.isArray(current.onboarding_data)
        ? { ...(current.onboarding_data as Record<string, unknown>) }
        : {};

    const onboarding_data = {
      ...prevOd,
      job_title: jobTitle.trim(),
      phone: phone.trim(),
      timezone: timezone.trim(),
      language,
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

    if (profileError) {
      setSaving(false);
      showToast(profileError.message || 'Could not save profile', 'error');
      return;
    }
    if (!updatedRow) {
      setSaving(false);
      showToast('No profile row found for your account. Contact support or try signing in again.', 'error');
      return;
    }

    const { error: authMetaError } = await supabase.auth.updateUser({
      data: { full_name: fullName.trim() },
    });
    if (authMetaError && process.env.NODE_ENV === 'development') {
      console.warn('[ProfileSection] auth.updateUser metadata:', authMetaError);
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
      <Card>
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
                <div className="w-20 h-20 rounded-full bg-primary/10 border-2 border-border flex items-center justify-center text-primary font-bold text-2xl">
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
            <Button
              onClick={handleSave}
              disabled={saving || !hasChanges}
              className="ml-auto"
            >
              {saving ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
              ) : (
                <><Check className="w-4 h-4 mr-2" />Save Profile</>
              )}
            </Button>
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
  const strengthColors = ['', 'bg-destructive', 'bg-warning', 'bg-primary', 'bg-success'];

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
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Email Address</CardTitle>
          <CardDescription>Your sign-in email address</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-3 bg-muted rounded-xl">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{user?.email}</p>
            </div>
            <Badge variant="secondary" className="ml-auto">Verified</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Password Card */}
      <Card>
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
          <Button
            onClick={handlePasswordChange}
            disabled={savingPw || !currentPw || !newPw || !confirmPw}
          >
            {savingPw ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Updating...</> : 'Update Password'}
          </Button>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-destructive/30 bg-destructive/5">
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

// ── SECTION 3: Team & Invites ────────────────────────────────────────────────

function TeamSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const { profile } = useAuthStore();

  // Members state
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);

  // Invite state
  const [emailInput, setEmailInput] = useState('');
  const [emailChips, setEmailChips] = useState<string[]>([]);
  const [inviteRole, setInviteRole] = useState('rep');
  const [hatchRequired, setHatchRequired] = useState(false);
  const [sending, setSending] = useState(false);

  // Invite link state
  const [inviteLink, setInviteLink] = useState('');
  const [linkRole, setLinkRole] = useState('rep');
  const [linkMaxUses, setLinkMaxUses] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('7');
  const [linkHatchRequired, setLinkHatchRequired] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copied, setCopied] = useState(false);

  // Pending invites state
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteLinks, setInviteLinks] = useState<any[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);

  // Member action state
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const canManage = profile && ['owner', 'admin', 'manager'].includes(profile.role || '');

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    const { data } = await api.get<{ members: TeamMember[] }>('/api/settings/team/members');
    if (data?.members) setMembers(data.members);
    setMembersLoading(false);
  }, []);

  const loadInvitations = useCallback(async () => {
    setInvitesLoading(true);
    const { data } = await api.get<{ invitations: any[]; invite_links: any[] }>('/api/invitations/list');
    if (data) {
      setInvitations(data.invitations || []);
      setInviteLinks(data.invite_links || []);
    }
    setInvitesLoading(false);
  }, []);

  useEffect(() => {
    loadMembers();
    loadInvitations();
  }, [loadMembers, loadInvitations]);

  // Email chip logic
  const addEmail = (raw: string) => {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return;
    const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRx.test(trimmed)) { showToast('Invalid email', 'error'); return; }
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
    const { data, error } = await api.post<{ total_sent: number; requires_payment: boolean }>(
      '/api/invitations/send',
      { emails: all, role: inviteRole, hatch_required: hatchRequired }
    );
    setSending(false);
    if (error) { showToast(error, 'error'); return; }
    if (data?.requires_payment) { showToast('Upgrade your plan to invite more members.', 'error'); return; }
    showToast(`${data?.total_sent ?? all.length} invitation(s) sent!`);
    setEmailChips([]);
    setEmailInput('');
    loadInvitations();
  };

  const generateLink = async () => {
    setGeneratingLink(true);
    const { data, error } = await api.post<{ url: string }>(
      '/api/invitations/create-link',
      {
        role: linkRole,
        max_uses: linkMaxUses ? parseInt(linkMaxUses) : null,
        expires_in_days: linkExpiry ? parseInt(linkExpiry) : null,
        hatch_required: linkHatchRequired,
      }
    );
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

  const roleColor = (role: string) => {
    if (role === 'owner') return 'text-level-gold border-level-gold/30 bg-level-gold/10';
    if (role === 'admin') return 'text-primary border-primary/30 bg-primary/10';
    if (role === 'manager') return 'text-accent border-accent/30 bg-accent/10';
    return 'text-muted-foreground border-border bg-muted';
  };

  const pendingInvites = invitations.filter((i) => i.status === 'pending');
  const expiredInvites = invitations.filter((i) => i.status !== 'pending');

  return (
    <SectionLayout title="Team & Invites" description="Manage your team members and send invitations.">
      {/* Team Members */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-foreground tracking-tight">Team Members</CardTitle>
            <CardDescription>{members.length} member{members.length !== 1 ? 's' : ''}</CardDescription>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => document.getElementById('invite-email-input')?.focus()}>
              <UserPlus className="w-4 h-4 mr-1" /> Invite
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {membersLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
            </div>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No team members yet. Invite your colleagues below.
            </p>
          ) : (
            <div className="space-y-2">
              {members.map((member) => (
                <div key={member.id} className="flex items-center gap-3 p-3 rounded-xl border border-border hover:bg-muted/50 transition-colors">
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                    {member.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {member.full_name}
                      {member.is_current_user && (
                        <span className="ml-2 text-xs text-muted-foreground font-normal">(You)</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                  </div>
                  <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border capitalize', roleColor(member.role))}>
                    {member.role === 'owner' && <Crown className="w-3 h-3 inline mr-1" />}
                    {member.role}
                  </span>
                  <div className="w-2 h-2 rounded-full bg-success shrink-0" title="Active" />

                  {canManage && !member.is_current_user && member.role !== 'owner' && (
                    <div className="relative">
                      <button
                        onClick={() => setActiveMenu(activeMenu === member.id ? null : member.id)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {activeMenu === member.id && (
                        <div className="absolute right-0 top-8 z-20 w-44 bg-card border border-border rounded-xl shadow-xl overflow-hidden">
                          <div className="p-1">
                            <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Change Role</p>
                            {['rep', 'manager', 'admin'].map((r) => (
                              <button
                                key={r}
                                onClick={() => changeMemberRole(member.id, r)}
                                className={cn(
                                  'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg hover:bg-muted transition-colors text-left',
                                  member.role === r && 'text-primary bg-primary/5'
                                )}
                              >
                                {member.role === r && <Check className="w-3 h-3 shrink-0" />}
                                <span className="capitalize">{r}</span>
                              </button>
                            ))}
                            <div className="h-px bg-border my-1" />
                            <button
                              onClick={() => { setRemoveTarget(member); setActiveMenu(null); }}
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg hover:bg-destructive/10 text-destructive transition-colors text-left"
                            >
                              <XCircle className="w-3 h-3" /> Remove from team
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
        </CardContent>
      </Card>

      {/* Invite by Email */}
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-foreground tracking-tight">Invite by Email</CardTitle>
            <CardDescription>Send an invitation link to join your team</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Email addresses</Label>
              <div className="flex gap-2">
                <Input
                  id="invite-email-input"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={handleEmailKeyDown}
                  placeholder="email@company.com, press Enter to add"
                  className="flex-1"
                />
                <Button type="button" variant="outline" onClick={() => addEmail(emailInput)}>Add</Button>
              </div>
              {emailChips.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {emailChips.map((email) => (
                    <span key={email} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium border border-primary/20">
                      {email}
                      <button onClick={() => setEmailChips((prev) => prev.filter((e) => e !== email))}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-4 items-end flex-wrap">
              <div className="space-y-2 min-w-[140px]">
                <Label>Role</Label>
                <Select value={inviteRole} onValueChange={setInviteRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rep">Sales Rep</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-2 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hatchRequired}
                  onChange={(e) => setHatchRequired(e.target.checked)}
                  className="rounded border-border"
                />
                <span className="text-sm text-muted-foreground">Require Hatch onboarding</span>
              </label>
            </div>

            <Button onClick={sendInvitations} disabled={sending || (emailChips.length === 0 && !emailInput.trim())}>
              {sending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending...</>
              ) : (
                <><Send className="w-4 h-4 mr-2" />Send {emailChips.length > 0 ? `${emailChips.length} Invite${emailChips.length > 1 ? 's' : ''}` : 'Invite'}</>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Invite Link */}
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
              <Link2 className="w-4 h-4 text-primary shrink-0" /> Shareable Invite Link
            </CardTitle>
            <CardDescription>Generate a link anyone can use to join your team</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-4 items-end flex-wrap">
              <div className="space-y-2 min-w-[140px]">
                <Label>Role</Label>
                <Select value={linkRole} onValueChange={setLinkRole}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rep">Sales Rep</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-28">
                <Label>Max uses</Label>
                <Input
                  type="number"
                  placeholder="∞"
                  value={linkMaxUses}
                  onChange={(e) => setLinkMaxUses(e.target.value)}
                  min={1}
                />
              </div>
              <div className="space-y-2 w-32">
                <Label>Expires (days)</Label>
                <Input
                  type="number"
                  placeholder="Never"
                  value={linkExpiry}
                  onChange={(e) => setLinkExpiry(e.target.value)}
                  min={1}
                />
              </div>
              <label className="flex items-center gap-2 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={linkHatchRequired}
                  onChange={(e) => setLinkHatchRequired(e.target.checked)}
                  className="rounded border-border"
                />
                <span className="text-sm text-muted-foreground">Require Hatch</span>
              </label>
            </div>

            <Button variant="outline" onClick={generateLink} disabled={generatingLink}>
              {generatingLink ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating...</>
              ) : (
                <><RefreshCw className="w-4 h-4 mr-2" />Generate Link</>
              )}
            </Button>

            {inviteLink && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-muted border border-border">
                <code className="flex-1 text-xs truncate text-foreground">{inviteLink}</code>
                <button
                  onClick={copyLink}
                  className="p-1.5 rounded-lg hover:bg-card transition-colors text-muted-foreground hover:text-foreground"
                >
                  {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pending Invitations */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Pending Invitations</CardTitle>
          <CardDescription>
            {invitesLoading ? '...' : `${pendingInvites.length} pending`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invitesLoading ? (
            <Skeleton className="h-24 rounded-xl" />
          ) : pendingInvites.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No pending invitations.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Email</th>
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Role</th>
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Status</th>
                    <th className="text-right py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...pendingInvites, ...expiredInvites].map((inv) => {
                    const isExpired = inv.status === 'expired' || (inv.expires_at && new Date(inv.expires_at) < new Date());
                    return (
                      <tr key={inv.id} className={cn('border-b border-border/50 last:border-0', isExpired && 'opacity-50')}>
                        <td className="py-2.5 px-3 font-medium">{inv.email}</td>
                        <td className="py-2.5 px-3 capitalize text-muted-foreground">{inv.role}</td>
                        <td className="py-2.5 px-3">
                          <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border',
                            inv.status === 'pending' ? 'text-warning border-warning/30 bg-warning/10' : 'text-muted-foreground border-border bg-muted'
                          )}>
                            {isExpired ? 'Expired' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => revokeInvitation(inv.id)}
                            className="text-xs text-destructive hover:underline"
                          >
                            Revoke
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Invite Links */}
      {inviteLinks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-foreground tracking-tight">Active Invite Links</CardTitle>
            <CardDescription>{inviteLinks.filter((l) => l.active).length} active link(s)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Link</th>
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Role</th>
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Uses</th>
                    <th className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Status</th>
                    <th className="text-right py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {inviteLinks.map((link) => (
                    <tr key={link.id} className="border-b border-border/50 last:border-0">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <code className="text-xs truncate max-w-[160px] text-muted-foreground">{link.url}</code>
                          <button
                            onClick={async () => {
                              await navigator.clipboard.writeText(link.url);
                              showToast('Link copied!');
                            }}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 capitalize text-muted-foreground">{link.role}</td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        {link.use_count}{link.max_uses ? ` / ${link.max_uses}` : ''}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border',
                          link.active ? 'text-success border-success/30 bg-success/10' : 'text-muted-foreground border-border bg-muted'
                        )}>
                          {link.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {link.active && (
                          <button
                            onClick={() => revokeInvitation(link.id)}
                            className="text-xs text-destructive hover:underline"
                          >
                            Deactivate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Remove member confirmation */}
      <Dialog open={!!removeTarget} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Team Member</DialogTitle>
            <DialogDescription>
              Remove <strong>{removeTarget?.full_name}</strong> from your team? They will lose access immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => removeTarget && removeMember(removeTarget)}>
              Remove Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}

// ── SECTION 4: Notifications ─────────────────────────────────────────────────

function NotificationsSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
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

  const updatePref = async (key: string, channel: 'push' | 'email' | 'single', value: boolean | string) => {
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
    }
  };

  const channelPref = (key: string, channel: 'push' | 'email') =>
    prefs[key]?.[channel] ?? true;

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
        { key: 'call_score_ready',  label: 'Call score breakdown ready',   desc: 'When AI finishes scoring' },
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
        { key: 'weekly_leaderboard',    label: 'Weekly leaderboard summary',  desc: 'Every Monday morning', emailOnly: true },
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
        { key: 'product_updates',      label: 'Product updates',       desc: 'New features and improvements', emailOnly: true },
        { key: 'security_alerts',      label: 'Security alerts',       desc: 'New sign-ins and security events', locked: true },
        { key: 'billing_notifications', label: 'Billing notifications', desc: 'Receipts and plan changes', emailOnly: true },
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
              <p className="text-xs text-muted-foreground mt-0.5">Temporarily silence all push and email notifications</p>
            </div>
            <Toggle
              checked={prefs.mute_all ?? false}
              onChange={(v) => updatePref('mute_all', 'single', v)}
            />
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <p className="text-sm font-semibold text-foreground shrink-0">Notification frequency</p>
            <div className="flex flex-wrap gap-2">
              {(['realtime', 'daily', 'weekly'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => updatePref('frequency', 'single', f)}
                  className={cn(
                    'px-4 py-2 rounded-full text-xs font-semibold transition-colors',
                    (prefs.frequency || 'realtime') === f
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                  )}
                >
                  {f === 'realtime' ? 'Real-time' : f === 'daily' ? 'Daily digest' : 'Weekly digest'}
                </button>
              ))}
            </div>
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

// ── Shared section renderer (full page + modal) ─────────────────────────────

function SettingsSectionSwitch({
  tab,
  showToast,
}: {
  tab: TabId;
  showToast: (message: string, type?: 'success' | 'error') => void;
}) {
  const sectionProps = { showToast };
  switch (tab) {
    case 'profile':
      return <ProfileSection {...sectionProps} />;
    case 'security':
      return <SecuritySection {...sectionProps} />;
    case 'team':
      return <TeamSection {...sectionProps} />;
    case 'notifications':
      return <NotificationsSection {...sectionProps} />;
    case 'appearance':
      return <SettingsAppearanceSection {...sectionProps} />;
    case 'assistant':
      return <SettingsAssistantSection {...sectionProps} />;
    case 'privacy':
      return <SettingsPrivacySection {...sectionProps} />;
    case 'help':
      return <HelpCenterContent embedded />;
    default:
      return <ProfileSection {...sectionProps} />;
  }
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────

export function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signOut } = useAuthStore();
  const { toast, show: showToast } = useToast();

  const searchTab = searchParams.get('tab');
  const currentTab = normalizeSettingsTabQuery(searchTab);

  const setTab = useCallback(
    (tab: TabId) => {
      router.push(`/settings?tab=${tab}`, { scroll: false });
    },
    [router]
  );

  useEffect(() => {
    if (searchTab === 'audit' || searchTab === 'integrations') {
      router.replace('/settings?tab=profile', { scroll: false });
    }
  }, [searchTab, router]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('sn-settings-visited');
      const prev = new Set<string>(stored ? JSON.parse(stored) : []);
      if (prev.has(currentTab)) return;
      prev.add(currentTab);
      localStorage.setItem('sn-settings-visited', JSON.stringify([...prev]));
    } catch {
      /* ignore */
    }
  }, [currentTab]);

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-background">
      {/* ── MOBILE NAV ── */}
      <div className="md:hidden w-full shrink-0 border-b border-border bg-card">
        <div className="px-4 py-3 flex items-center gap-3">
          <p className="text-sm font-semibold text-foreground shrink-0">Settings</p>
          <Select value={currentTab} onValueChange={(v) => setTab(v as TabId)}>
            <SelectTrigger className="flex-1 h-9 rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MOBILE_SETTINGS_TABS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 text-sm border-t border-border/60 pt-2">
          <Link href="/settings?tab=help" className="text-muted-foreground hover:text-foreground font-medium">
            Get help
          </Link>
          <Link href="/pricing" className="text-muted-foreground hover:text-foreground font-medium">
            Upgrade plan
          </Link>
          <button
            type="button"
            onClick={() => signOut('/auth/login')}
            className="text-destructive font-medium hover:underline"
          >
            Log out
          </button>
        </div>
      </div>

      {/* ── CONTENT PANEL (desktop: use profile menu in sidebar for navigation) ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1280px] px-8 py-8">
          <SettingsSectionSwitch tab={currentTab} showToast={showToast} />
        </div>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

// ── Centered modal body (two-column, ChatGPT-style) ──────────────────────────

export function SettingsModalBody({
  tab: tabProp,
  onTabChange,
  onClose,
}: {
  tab: TabId;
  onTabChange: (t: TabId) => void;
  onClose: () => void;
}) {
  const tab = normalizeSettingsTabQuery(String(tabProp));

  const { signOut } = useAuthStore();
  const { toast, show: showToast } = useToast();

  useEffect(() => {
    try {
      const stored = localStorage.getItem('sn-settings-visited');
      const prev = new Set<string>(stored ? JSON.parse(stored) : []);
      if (prev.has(tab)) return;
      prev.add(tab);
      localStorage.setItem('sn-settings-visited', JSON.stringify([...prev]));
    } catch {
      /* ignore */
    }
  }, [tab]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-background sm:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-border sm:w-[220px] sm:border-b-0 sm:border-r">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5 sm:border-0 sm:px-2 sm:pt-3">
          <p className="text-sm font-semibold text-foreground sm:px-2">Settings</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex max-h-[40vh] flex-col gap-0.5 overflow-y-auto px-2 pb-3 sm:max-h-none sm:flex-1 sm:min-h-0">
          {SETTINGS_MENU_SECTIONS.map((section, si) => (
            <div key={si}>
              {si > 0 && <div className="my-2 h-px bg-border" role="separator" />}
              <div className="space-y-0.5">
                {section.rows.map((row, ri) => {
                  const key = `${si}-${ri}-${row.kind}-${'id' in row ? row.id : 'href' in row ? row.href : row.label}`;
                  if (row.kind === 'tab') {
                    const isActive = tab === row.id;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onTabChange(row.id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                        )}
                      >
                        <row.icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{row.label}</span>
                      </button>
                    );
                  }
                  if (row.kind === 'link') {
                    return (
                      <Link
                        key={key}
                        href={row.href}
                        onClick={onClose}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted-foreground no-underline transition-colors hover:bg-muted/70 hover:text-foreground'
                        )}
                      >
                        <row.icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{row.label}</span>
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onClose();
                        signOut('/auth/login');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <row.icon className="h-4 w-4 shrink-0" aria-hidden />
                      <span className="truncate">{row.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8">
          <SettingsSectionSwitch tab={tab} showToast={showToast} />
        </div>
      </div>
      <Toast toast={toast} />
    </div>
  );
}
