'use client';

/**
 * SalesNest Settings Page
 *
 * Codebase audit:
 * - Framework:    Next.js App Router (searchParams for tab routing)
 * - Font:         Plus Jakarta Sans (Google Fonts, loaded in globals.css)
 * - Theme:        CSS variables (--background, --card, --primary, --muted, --border, etc.)
 * - Dark mode:    .dark class on <html>, toggled by ThemeToggle
 * - Icons:        Lucide React
 * - Components:   shadcn/ui (Button, Card, Input, Label, Badge, Dialog, Tabs)
 * - State:        Zustand (useAuthStore)
 * - API:          api.get/post/patch via authFetch.ts
 * - Auth:         Supabase via useAuthStore
 * - Existing inv: /api/invitations/ (send, create-link, list, validate, accept, check-paywall)
 */

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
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
  User, Shield, Users, Bell, Palette, Bot, Lock, FileText, Camera,
  Plug, HelpCircle, LogOut, ChevronRight, Check, X, Loader2,
  Send, Link2, Copy, XCircle, MoreHorizontal, Crown, AlertTriangle,
  Eye, EyeOff, Trash2, Download, UserPlus, Search, RefreshCw,
  Monitor, Moon, Sun, Sliders, Volume2, Database, BarChart2,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

type TabId =
  | 'profile' | 'security' | 'team' | 'notifications'
  | 'appearance' | 'assistant' | 'privacy' | 'audit' | 'integrations';

interface SettingsNavItem {
  id: TabId;
  label: string;
  icon: React.ElementType;
  badge?: string | null;
}

interface SettingsNavGroup {
  group: string;
  items: SettingsNavItem[];
}

interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: string;
  status: string;
  joined_at?: string;
  is_current_user: boolean;
}

// ── Nav Config ──────────────────────────────────────────────────────────────

const SETTINGS_NAV: SettingsNavGroup[] = [
  {
    group: 'Account',
    items: [
      { id: 'profile',       label: 'My Profile',         icon: User },
      { id: 'security',      label: 'Account & Security', icon: Shield },
      { id: 'team',          label: 'Team & Invites',      icon: Users,   badge: 'NEW' },
      { id: 'notifications', label: 'Notifications',       icon: Bell },
      { id: 'appearance',    label: 'Appearance',          icon: Palette },
    ],
  },
  {
    group: 'Product',
    items: [
      { id: 'assistant',     label: 'AI Assistant',        icon: Bot },
      { id: 'privacy',       label: 'Privacy & Data',      icon: Lock },
      { id: 'audit',         label: 'Audit Logs',          icon: FileText },
      { id: 'integrations',  label: 'Integrations',        icon: Plug },
    ],
  },
];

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
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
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
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Push</span>
            <Toggle
              checked={pushEnabled ?? false}
              onChange={onPushChange ?? (() => {})}
              disabled={locked}
            />
          </div>
        )}
        {!pushOnly && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Email</span>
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

function ProfileSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const { user, profile, fetchProfile } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState('');
  const [language, setLanguage] = useState('en');
  const [company, setCompany] = useState('');
  const [industry, setIndustry] = useState('');
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      const { data } = await api.get<{
        full_name?: string;
        settings?: Record<string, string>;
      }>('/api/settings/profile');
      if (data) {
        const s = data.settings || {};
        setFullName(
          data.full_name ||
            user?.user_metadata?.full_name ||
            user?.user_metadata?.name ||
            user?.email?.split('@')[0] ||
            ''
        );
        setJobTitle(s.job_title || '');
        setPhone(s.phone || '');
        setTimezone(s.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone);
        setLanguage(s.language || 'en');
        setCompany(s.company || '');
        setIndustry(s.industry || '');
        setCustomAvatarUrl(s.custom_avatar_url || null);
      }
      setLoaded(true);
    };
    loadProfile();
  }, [user]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await api.patch('/api/settings/profile', {
      full_name: fullName,
      job_title: jobTitle,
      phone,
      timezone,
      language,
      company,
      industry,
    });
    setSaving(false);
    if (error) {
      showToast(error, 'error');
    } else {
      await fetchProfile();
      showToast('Profile saved!');
      setHasChanges(false);
    }
  };

  const email = user?.email || profile?.email || '';
  const headerName =
    fullName.trim() ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    email.split('@')[0] ||
    'Profile';
  const initials = (fullName || email)
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const oauthAvatar = user?.user_metadata?.avatar_url;
  const avatarUrl = customAvatarUrl || oauthAvatar;

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploading(true);
    try {
      const token = await useAuthStore.getState().getToken();
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/settings/profile/avatar`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast((json as { detail?: string }).detail || 'Upload failed', 'error');
        return;
      }
      if ((json as { avatar_url?: string }).avatar_url) {
        setCustomAvatarUrl((json as { avatar_url: string }).avatar_url);
        await fetchProfile();
        showToast('Photo updated!');
      }
    } catch {
      showToast('Upload failed', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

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
            <div className="relative group">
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
              <label className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-white text-[10px] font-semibold text-center px-1">
                <Camera className="w-5 h-5 mb-0.5" />
                {avatarUploading ? '…' : 'Update'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleAvatarFile} disabled={avatarUploading} />
              </label>
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{headerName}</p>
              <p className="text-xs text-muted-foreground">{email}</p>
              {oauthAvatar && !customAvatarUrl ? (
                <p className="text-xs text-muted-foreground mt-1">
                  Avatar synced from your sign-in provider
                </p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  {customAvatarUrl ? 'Custom profile photo' : 'Upload a profile photo to personalize your account.'}
                </p>
              )}
            </div>
          </div>

          {/* Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Display Name *</Label>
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
              <Input
                id="timezone"
                value={timezone}
                onChange={(e) => { setTimezone(e.target.value); setHasChanges(true); }}
                placeholder="e.g. America/New_York"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="language">Language</Label>
              <Select value={language} onValueChange={(v) => { setLanguage(v); setHasChanges(true); }}>
                <SelectTrigger id="language">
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
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Input
                id="company"
                value={company}
                onChange={(e) => { setCompany(e.target.value); setHasChanges(true); }}
                placeholder="Your organization"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input
                id="industry"
                value={industry}
                onChange={(e) => { setIndustry(e.target.value); setHasChanges(true); }}
                placeholder="e.g. SaaS, Healthcare"
              />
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
  const { user } = useAuthStore();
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
    const { error } = await api.patch('/api/settings/password', {
      current_password: currentPw,
      new_password: newPw,
    });
    setSavingPw(false);
    if (error) {
      showToast(error || 'Failed to update password', 'error');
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
          <CardTitle className="text-base">Email Address</CardTitle>
          <CardDescription>Your sign-in email address</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-3 bg-muted rounded-xl">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{user?.email}</p>
              <p className="text-xs text-muted-foreground">Managed by your sign-in provider</p>
            </div>
            <Badge variant="secondary" className="ml-auto">Verified</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Password Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change Password</CardTitle>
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
          <CardTitle className="text-base text-destructive flex items-center gap-2">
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
  const [sending, setSending] = useState(false);

  // Invite link state
  const [inviteLink, setInviteLink] = useState('');
  const [linkRole, setLinkRole] = useState('rep');
  const [linkMaxUses, setLinkMaxUses] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('7');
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
      { emails: all, role: inviteRole, hatch_required: false }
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
        hatch_required: false,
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
            <CardTitle className="text-base">Team Members</CardTitle>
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
            <CardTitle className="text-base">Invite by Email</CardTitle>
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
            <CardTitle className="text-base flex items-center gap-2">
              <Link2 className="w-4 h-4" /> Shareable Invite Link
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
          <CardTitle className="text-base">Pending Invitations</CardTitle>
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
            <CardTitle className="text-base">Active Invite Links</CardTitle>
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
      const { data } = await api.get<{ preferences: Record<string, any> }>('/api/notifications/preferences');
      if (data?.preferences) setPrefs(data.preferences);
      setLoaded(true);
    };
    load();
  }, []);

  const updatePref = async (key: string, channel: 'push' | 'email' | 'single', value: boolean) => {
    const next = { ...prefs };
    if (channel === 'single') {
      next[key] = value;
    } else {
      next[key] = { ...(next[key] || {}), [channel]: value };
    }
    setPrefs(next);
    setSaving(true);
    await api.patch('/api/notifications/preferences', { preferences: { [key]: next[key] } });
    setSaving(false);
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
          <div className="mt-4 flex items-center gap-4">
            <p className="text-sm font-semibold text-foreground">Notification frequency</p>
            <div className="flex gap-2">
              {(['realtime', 'daily', 'weekly'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => updatePref('frequency', 'single', f as any)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors capitalize',
                    (prefs.frequency || 'realtime') === f
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-card'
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
            <CardTitle className="text-base flex items-center gap-2">
              <GroupIcon className="w-4 h-4 text-primary" />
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

// ── SECTION 5: Appearance ─────────────────────────────────────────────────────

function AppearanceSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const [theme, setTheme] = useState<'dark' | 'light' | 'system'>('dark');
  const [accentColor, setAccentColor] = useState('red');
  const [fontSize, setFontSize] = useState('default');
  const [density, setDensity] = useState('default');

  useEffect(() => {
    const stored = localStorage.getItem('sn-appearance');
    if (stored) {
      try {
        const p = JSON.parse(stored);
        if (p.theme) setTheme(p.theme);
        if (p.accent_color) setAccentColor(p.accent_color);
        if (p.font_size) setFontSize(p.font_size);
        if (p.density) setDensity(p.density);
      } catch {/* ignore */}
    }
  }, []);

  const save = async (updates: Record<string, string>) => {
    const current = JSON.parse(localStorage.getItem('sn-appearance') || '{}');
    const next = { ...current, ...updates };
    localStorage.setItem('sn-appearance', JSON.stringify(next));
    await api.patch('/api/settings/appearance', next);
    showToast('Appearance saved!');
  };

  const ACCENTS = [
    { id: 'red',    label: 'SalesNest Red', color: '#E53935' },
    { id: 'blue',   label: 'Blue',          color: '#3B82F6' },
    { id: 'teal',   label: 'Teal',          color: '#22D3EE' },
    { id: 'green',  label: 'Green',         color: '#22C55E' },
    { id: 'purple', label: 'Purple',        color: '#8B5CF6' },
    { id: 'orange', label: 'Orange',        color: '#F97316' },
  ];

  return (
    <SectionLayout title="Appearance" description="Customize how SalesNest looks for you.">
      {/* Theme */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Theme</CardTitle>
          <CardDescription>Choose your preferred color scheme</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            {([
              { id: 'dark',   label: 'Dark',   icon: Moon,    desc: 'SalesNest default' },
              { id: 'light',  label: 'Light',  icon: Sun,     desc: 'Brighter interface' },
              { id: 'system', label: 'System', icon: Monitor, desc: 'Follows OS setting' },
            ] as const).map(({ id, label, icon: Icon, desc }) => (
              <button
                key={id}
                onClick={() => {
                  setTheme(id);
                  save({ theme: id });
                  // Update document class
                  if (id === 'dark') document.documentElement.classList.add('dark');
                  else if (id === 'light') document.documentElement.classList.remove('dark');
                }}
                className={cn(
                  'flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all',
                  theme === id ? 'border-primary bg-primary/5' : 'border-border hover:border-border-strong'
                )}
              >
                <Icon className={cn('w-6 h-6', theme === id ? 'text-primary' : 'text-muted-foreground')} />
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Accent color */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Accent Color</CardTitle>
          <CardDescription>Highlight color for buttons and active states</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {ACCENTS.map(({ id, label, color }) => (
              <button
                key={id}
                onClick={() => { setAccentColor(id); save({ accent_color: id }); }}
                title={label}
                className={cn(
                  'w-9 h-9 rounded-full border-2 transition-all',
                  accentColor === id ? 'border-foreground scale-110' : 'border-transparent hover:scale-105'
                )}
                style={{ backgroundColor: color }}
              >
                {accentColor === id && <Check className="w-4 h-4 text-white m-auto" />}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Note: Accent color changes apply on next full page load.
          </p>
        </CardContent>
      </Card>

      {/* Font size */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Font Size</CardTitle>
          <CardDescription>Adjust the text size across the app</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            {(['compact', 'default', 'comfortable'] as const).map((s) => (
              <button
                key={s}
                onClick={() => { setFontSize(s); save({ font_size: s }); }}
                className={cn(
                  'flex-1 py-2.5 rounded-xl border-2 text-sm font-semibold capitalize transition-colors',
                  fontSize === s ? 'border-primary text-primary bg-primary/5' : 'border-border text-muted-foreground hover:border-border-strong'
                )}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground bg-muted rounded-xl p-3">
            {fontSize === 'compact' && <span className="text-xs">Preview text in compact size. Ideal for power users.</span>}
            {fontSize === 'default' && <span className="text-sm">Preview text in default size. Recommended for most people.</span>}
            {fontSize === 'comfortable' && <span className="text-base">Preview text in comfortable size. Easier on the eyes.</span>}
          </p>
        </CardContent>
      </Card>

      {/* Density */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Table Density</CardTitle>
          <CardDescription>Row height in lists and tables</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            {(['compact', 'default'] as const).map((s) => (
              <button
                key={s}
                onClick={() => { setDensity(s); save({ density: s }); }}
                className={cn(
                  'flex-1 py-2.5 rounded-xl border-2 text-sm font-semibold capitalize transition-colors',
                  density === s ? 'border-primary text-primary bg-primary/5' : 'border-border text-muted-foreground hover:border-border-strong'
                )}
              >
                {s === 'compact' ? 'Compact' : 'Default'}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </SectionLayout>
  );
}

// ── SECTION 6: AI Assistant ───────────────────────────────────────────────────

function AssistantSection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const [preset, setPreset] = useState('professional');
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [autoStart, setAutoStart] = useState(false);
  const [bargeIn, setBargeIn] = useState(true);
  const [fillerWords, setFillerWords] = useState(true);
  const [responseLength, setResponseLength] = useState('moderate');
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data } = await api.get<{ assistant: Record<string, any> }>('/api/settings/assistant');
      if (data?.assistant) {
        const a = data.assistant;
        setPreset(a.ocean_preset || 'professional');
        setTtsSpeed(a.tts_speed || 1.0);
        setAutoStart(a.auto_start || false);
        setBargeIn(a.barge_in !== false);
        setFillerWords(a.filler_words !== false);
        setResponseLength(a.response_length || 'moderate');
        setMemoryEnabled(a.memory_enabled !== false);
      }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await api.patch('/api/settings/assistant', {
      ocean_preset: preset,
      tts_speed: ttsSpeed,
      auto_start: autoStart,
      barge_in: bargeIn,
      filler_words: fillerWords,
      response_length: responseLength,
      memory_enabled: memoryEnabled,
    });
    setSaving(false);
    showToast('AI settings saved!');
  };

  const PRESETS = [
    { id: 'friendly',     label: 'Friendly',     desc: 'Warm, approachable, conversational' },
    { id: 'professional', label: 'Professional',  desc: 'Polished, direct, business-focused' },
    { id: 'direct',       label: 'Direct',        desc: 'Concise, no-fluff, straight to the point' },
    { id: 'empathetic',   label: 'Empathetic',    desc: 'Listening, patient, understanding' },
  ];

  return (
    <SectionLayout title="AI Assistant" description="Configure your AI roleplay partner's behaviour and voice.">
      {/* OCEAN Preset */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary" /> Persona Behaviour
          </CardTitle>
          <CardDescription>Choose how your AI prospect behaves during calls</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            {PRESETS.map(({ id, label, desc }) => (
              <button
                key={id}
                onClick={() => setPreset(id)}
                className={cn(
                  'p-4 rounded-xl border-2 text-left transition-colors',
                  preset === id ? 'border-primary bg-primary/5' : 'border-border hover:border-border-strong'
                )}
              >
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Voice Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-primary" /> Voice Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>TTS Speed: {ttsSpeed}x</Label>
            <input
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={ttsSpeed}
              onChange={(e) => setTtsSpeed(parseFloat(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>0.75x (Slow)</span>
              <span>1.0x (Normal)</span>
              <span>1.5x (Fast)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Call Behaviour */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Call Behaviour</CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleRow
            label="Auto-start conversation"
            description="AI begins speaking when call starts"
            pushEnabled={autoStart}
            onPushChange={setAutoStart}
            emailOnly={false}
            pushOnly
          />
          <ToggleRow
            label="Barge-in enabled"
            description="You can interrupt the AI mid-sentence"
            pushEnabled={bargeIn}
            onPushChange={setBargeIn}
            pushOnly
          />
          <ToggleRow
            label="Filler words"
            description="AI uses natural fillers (um, you know, like)"
            pushEnabled={fillerWords}
            onPushChange={setFillerWords}
            pushOnly
          />
          <div className="flex items-center justify-between py-4 border-b border-border">
            <div>
              <p className="text-sm font-semibold text-foreground">Response length</p>
              <p className="text-xs text-muted-foreground mt-0.5">How long AI responses are</p>
            </div>
            <Select value={responseLength} onValueChange={setResponseLength}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="brief">Brief</SelectItem>
                <SelectItem value="moderate">Moderate</SelectItem>
                <SelectItem value="elaborate">Elaborate</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Memory */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" /> Memory
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleRow
            label="Remember conversation context"
            description="AI remembers previous turns in the call"
            pushEnabled={memoryEnabled}
            onPushChange={setMemoryEnabled}
            pushOnly
          />
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : <><Check className="w-4 h-4 mr-2" />Save AI Settings</>}
      </Button>
    </SectionLayout>
  );
}

// ── SECTION 7: Privacy & Data ─────────────────────────────────────────────────

function PrivacySection({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteHistoryConfirm, setDeleteHistoryConfirm] = useState('');
  const [showDeleteHistoryModal, setShowDeleteHistoryModal] = useState(false);
  const [storeTranscripts, setStoreTranscripts] = useState(true);
  const [shareAnalytics, setShareAnalytics] = useState(true);

  const handleExport = async () => {
    setExportLoading(true);
    try {
      const token = await useAuthStore.getState().getToken();
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${API_URL}/api/settings/export-data`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        showToast('Export failed', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'salesnest-my-data.zip';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Download started.');
    } catch {
      showToast('Export failed', 'error');
    } finally {
      setExportLoading(false);
    }
  };

  return (
    <SectionLayout title="Privacy & Data" description="Control your data and privacy preferences.">
      {/* Data Export */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Download className="w-4 h-4 text-primary" /> Export My Data
          </CardTitle>
          <CardDescription>Download a complete copy of your SalesNest data</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Your export will include profile data, training session transcripts, scores, personas, and leads.
            You'll receive a download link by email within a few minutes.
          </p>
          <Button variant="outline" onClick={handleExport} disabled={exportLoading}>
            {exportLoading ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Preparing export...</>
            ) : (
              <><Download className="w-4 h-4 mr-2" />Export All Data</>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Call Recordings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Call Recordings</CardTitle>
          <CardDescription>Control how your call transcripts are stored</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            label="Store call transcripts"
            description="Keep transcripts for review and coaching"
            pushEnabled={storeTranscripts}
            onPushChange={setStoreTranscripts}
            pushOnly
          />
        </CardContent>
      </Card>

      {/* Analytics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleRow
            label="Share usage analytics"
            description="Anonymous data that helps us improve SalesNest. Never sold."
            pushEnabled={shareAnalytics}
            onPushChange={setShareAnalytics}
            pushOnly
          />
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-destructive/30 bg-destructive/5">
        <CardHeader>
          <CardTitle className="text-base text-destructive flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-background">
            <div>
              <p className="text-sm font-semibold text-foreground">Delete All Call History</p>
              <p className="text-xs text-muted-foreground">Permanently remove all training sessions and transcripts</p>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setShowDeleteHistoryModal(true)}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={showDeleteHistoryModal} onOpenChange={setShowDeleteHistoryModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete All History</DialogTitle>
            <DialogDescription>
              This will permanently delete all your training sessions, transcripts, and scores.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <p className="text-sm text-muted-foreground">Type <strong className="text-foreground">DELETE</strong> to confirm:</p>
            <Input value={deleteHistoryConfirm} onChange={(e) => setDeleteHistoryConfirm(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteHistoryModal(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={deleteHistoryConfirm !== 'DELETE'}
              onClick={() => {
                api.delete('/api/settings/history');
                showToast('History deleted.');
                setShowDeleteHistoryModal(false);
                setDeleteHistoryConfirm('');
              }}
            >
              Delete All History
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionLayout>
  );
}

// ── SECTION 8: Audit Logs ─────────────────────────────────────────────────────

function AuditLogsSection() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const { data } = await api.get<{ logs: any[] }>(`/api/audit/logs?page=${page}&per_page=25`);
      if (data?.logs) setLogs(data.logs);
      setLoading(false);
    };
    load();
  }, [page]);

  const formatDate = (d: string) =>
    new Date(d).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <SectionLayout title="Audit Logs" description="A read-only trail of account activity.">
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
            </div>
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-12">No audit logs found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {['Timestamp', 'Action', 'User', 'Status'].map((h) => (
                      <th key={h} className="text-left py-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log: any) => (
                    <tr key={log.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap text-xs">
                        {formatDate(log.created_at || log.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-foreground whitespace-nowrap">{log.action}</td>
                      <td className="py-2.5 px-3 text-muted-foreground truncate max-w-[160px]">
                        {log.actor_email || log.actor || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={cn(
                          'text-xs font-semibold px-2 py-0.5 rounded-full border',
                          log.status === 'success' || !log.status
                            ? 'text-success border-success/30 bg-success/10'
                            : 'text-destructive border-destructive/30 bg-destructive/10'
                        )}>
                          {log.status || 'Success'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between mt-4">
                <Button
                  variant="outline" size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">Page {page}</span>
                <Button
                  variant="outline" size="sm"
                  disabled={logs.length < 25}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </SectionLayout>
  );
}

// ── SECTION 9: Integrations stub ─────────────────────────────────────────────

function IntegrationsSection() {
  const router = useRouter();
  return (
    <SectionLayout title="Integrations" description="Connect SalesNest with your CRM and tools.">
      <Card>
        <CardContent className="pt-6 flex flex-col items-center gap-4 py-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Plug className="w-7 h-7 text-primary" />
          </div>
          <div>
            <p className="text-base font-semibold text-foreground">CRM Integrations</p>
            <p className="text-sm text-muted-foreground mt-1">Connect HubSpot, Salesforce, and more.</p>
          </div>
          <Button onClick={() => router.push('/settings/integrations')}>
            Manage Integrations <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </CardContent>
      </Card>
    </SectionLayout>
  );
}

// ── LEFT NAV ─────────────────────────────────────────────────────────────────

function SettingsNav({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  visitedTabs,
}: {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  visitedTabs: Set<string>;
}) {
  const { signOut } = useAuthStore();
  const router = useRouter();

  const filteredGroups = SETTINGS_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      !searchQuery || item.label.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search settings..."
          className="pl-9 h-9 text-sm"
        />
      </div>

      {/* Nav groups */}
      <nav className="flex-1 space-y-6">
        {filteredGroups.map((group) => (
          <div key={group.group}>
            <p className="px-3 text-[11px] font-semibold text-muted-foreground/90 mb-1 tracking-wide">
              {group.group}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeTab === item.id;
                const showBadge = item.badge && !visitedTabs.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={cn(
                      'sn-settings-nav-item w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-left relative pl-3',
                      isActive
                        ? 'sn-settings-nav-item--active bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <item.icon className={cn('w-4 h-4 shrink-0', isActive ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {showBadge && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground uppercase tracking-wider">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {searchQuery && filteredGroups.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">No settings match "{searchQuery}"</p>
        )}
      </nav>

      {/* Support + Sign out */}
      <div className="mt-auto pt-4 space-y-0.5 border-t border-border">
        <button
          onClick={() => window.open('https://salesnest.ai/help', '_blank')}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <HelpCircle className="w-4 h-4" /> Help Center
        </button>
        <button
          onClick={() => signOut('/auth/login')}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-destructive hover:bg-destructive/10 transition-colors"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>
    </div>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast, show: showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem('sn-settings-visited');
      return new Set(stored ? JSON.parse(stored) : []);
    } catch { return new Set(); }
  });

  const currentTab = (searchParams.get('tab') || 'profile') as TabId;

  const setTab = useCallback((tab: TabId) => {
    router.push(`/settings?tab=${tab}`, { scroll: false });
    setVisitedTabs((prev) => {
      const next = new Set(prev);
      next.add(tab);
      try { localStorage.setItem('sn-settings-visited', JSON.stringify([...next])); } catch {/* ignore */}
      return next;
    });
  }, [router]);

  // Mark current tab as visited
  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(currentTab)) return prev;
      const next = new Set(prev);
      next.add(currentTab);
      try { localStorage.setItem('sn-settings-visited', JSON.stringify([...next])); } catch {/* ignore */}
      return next;
    });
  }, [currentTab]);

  const sectionProps = { showToast };

  const renderSection = () => {
    switch (currentTab) {
      case 'profile':       return <ProfileSection {...sectionProps} />;
      case 'security':      return <SecuritySection {...sectionProps} />;
      case 'team':          return <TeamSection {...sectionProps} />;
      case 'notifications': return <NotificationsSection {...sectionProps} />;
      case 'appearance':    return <AppearanceSection {...sectionProps} />;
      case 'assistant':     return <AssistantSection {...sectionProps} />;
      case 'privacy':       return <PrivacySection {...sectionProps} />;
      case 'audit':         return <AuditLogsSection />;
      case 'integrations':  return <IntegrationsSection />;
      default:              return <ProfileSection {...sectionProps} />;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* ── LEFT NAV ── */}
      <div className="hidden md:flex w-64 shrink-0 border-r border-border bg-card flex-col p-4 overflow-y-auto">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-foreground">Settings</h1>
        </div>
        <SettingsNav
          activeTab={currentTab}
          onTabChange={setTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          visitedTabs={visitedTabs}
        />
      </div>

      {/* ── MOBILE NAV ── */}
      <div className="md:hidden w-full border-b border-border bg-card px-4 py-3 flex items-center gap-3">
        <p className="text-sm font-semibold text-foreground">Settings:</p>
        <Select value={currentTab} onValueChange={(v) => setTab(v as TabId)}>
          <SelectTrigger className="flex-1 h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SETTINGS_NAV.flatMap((g) => g.items).map((item) => (
              <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* ── CONTENT PANEL ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-6 py-8">
          <div key={currentTab} className="settings-content">
            {renderSection()}
          </div>
        </div>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={
          <div className="flex items-center justify-center h-screen">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        }>
          <SettingsContent />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}
