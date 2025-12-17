'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useProfileStore, ProfilePreferencesUpdate } from '@/store/profileStore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { 
  User, 
  Settings, 
  Shield, 
  Bell, 
  Palette, 
  Target,
  Zap,
  Camera,
  Check,
  X,
  Globe,
  Lock,
  TrendingUp,
  Award,
  Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';

const INDUSTRIES = [
  'Technology',
  'Healthcare',
  'Finance',
  'Real Estate',
  'Manufacturing',
  'Retail',
  'Education',
  'Professional Services',
  'Construction',
  'Hospitality',
];

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, getToken } = useAuthStore();
  const { profile, loading, error, fetchProfile, updatePreferences } = useProfileStore();
  
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  
  // Local state for form
  const [formData, setFormData] = useState<ProfilePreferencesUpdate>({});

  // Check if we're in mock mode
  const isMockMode = process.env.NEXT_PUBLIC_PROFILE_MODE === 'mock' || 
                     process.env.NEXT_PUBLIC_AUTH_MODE === 'local';

  useEffect(() => {
    // Only redirect to login if not in mock mode
    if (!isMockMode && !authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router, isMockMode]);

  useEffect(() => {
    const loadProfile = async () => {
      // In mock mode, load immediately without waiting for token
      if (isMockMode && !profile && !loading) {
        try {
          await fetchProfile('mock-token');
        } catch (err) {
          console.error('Error loading profile:', err);
        }
        return;
      }
      
      // Real mode: wait for token
      const token = await getToken();
      if (token && !profile && !loading) {
        try {
          await fetchProfile(token);
        } catch (err) {
          console.error('Error loading profile:', err);
        }
      }
    };
    
    // Load profile if we have a user OR if we're in mock mode
    if ((user || isMockMode) && !profile && !loading) {
      loadProfile();
    }
  }, [user, profile, loading, getToken, fetchProfile, isMockMode]);

  // Update error message when store error changes
  useEffect(() => {
    if (error) {
      setErrorMessage(error);
    }
  }, [error]);

  useEffect(() => {
    if (profile) {
      setFormData({
        show_on_leaderboard: profile.show_on_leaderboard,
        profile_visibility: profile.profile_visibility,
        share_statistics: profile.share_statistics,
        default_difficulty: profile.default_difficulty,
        preferred_industries: profile.preferred_industries,
        session_duration_preference: profile.session_duration_preference,
        daily_reminders: profile.daily_reminders,
        achievement_notifications: profile.achievement_notifications,
        milestone_alerts: profile.milestone_alerts,
        theme: profile.theme,
        show_streak: profile.show_streak,
        show_success_rate: profile.show_success_rate,
      });
    }
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    setSuccessMessage('');
    
    try {
      const token = await getToken();
      const authToken = token || (isMockMode ? 'mock-token' : null);
      if (!authToken) throw new Error('Not authenticated');
      
      await updatePreferences(authToken, formData);
      setSuccessMessage('Profile updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (error) {
      console.error('Error saving preferences:', error);
      setErrorMessage('Failed to save preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggleIndustry = (industry: string) => {
    const current = formData.preferred_industries || [];
    if (current.includes(industry)) {
      setFormData({
        ...formData,
        preferred_industries: current.filter(i => i !== industry),
      });
    } else {
      setFormData({
        ...formData,
        preferred_industries: [...current, industry],
      });
    }
  };

  // Get user initials for avatar
  const getUserInitials = () => {
    if (profile?.full_name) {
      return profile.full_name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    if (user?.email) {
      return user.email.split('@')[0].slice(0, 2).toUpperCase();
    }
    return 'SN';
  };

  // Get role badge variant
  const getRoleBadgeVariant = (role: string) => {
    switch (role?.toLowerCase()) {
      case 'admin': return 'gold';
      case 'manager': return 'accent';
      default: return 'default';
    }
  };

  return (
    <ProtectedRoute>
      {authLoading || loading ? (
        <AppShell>
          <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
            <div className="text-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
                <User className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Loading Profile...</h2>
              <p className="text-muted-foreground">Fetching your information</p>
            </div>
          </div>
        </AppShell>
      ) : !profile ? (
        <AppShell>
          <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
            <Card>
              <CardContent className="pt-6 text-center">
                <div className="text-destructive mb-4">Failed to load profile</div>
                <Button onClick={() => window.location.reload()}>Retry</Button>
              </CardContent>
            </Card>
          </div>
        </AppShell>
      ) : (
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          <div className="container mx-auto px-4 py-8">
            {/* Profile Header */}
            <Card className="mb-8 border-primary/20 bg-gradient-surface">
              <CardContent className="pt-8 pb-6">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
                  {/* Avatar Section */}
                  <div className="relative">
                    <Avatar className="h-24 w-24 border-4 border-primary/30 shadow-elevated">
                      <AvatarImage src="" alt={profile.full_name || 'User'} />
                      <AvatarFallback className="bg-gradient-primary text-white text-2xl font-bold">
                        {getUserInitials()}
                      </AvatarFallback>
                    </Avatar>
                    <button className="absolute bottom-0 right-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center border-2 border-background shadow-lg hover:bg-primary/90 transition-colors">
                      <Camera className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  {/* User Info */}
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h1 className="text-3xl font-bold text-foreground">
                        {profile.full_name || user?.email?.split('@')[0] || 'User'}
                      </h1>
                      <Badge variant={getRoleBadgeVariant(profile.role)} size="lg">
                        {profile.role.toUpperCase()}
                      </Badge>
                      {isMockMode && (
                        <Badge variant="warning" size="sm">
                          Mock Mode
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground mb-4">
                      {user?.email || 'user@example.com'}
                    </p>
                    
                    {/* Quick Stats */}
                    <div className="flex flex-wrap gap-4">
                      <div className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 rounded-full bg-success" />
                        <span className="text-muted-foreground">Active</span>
                      </div>
                      {profile.show_on_leaderboard && (
                        <div className="flex items-center gap-2 text-sm">
                          <TrendingUp className="w-4 h-4 text-primary" />
                          <span className="text-muted-foreground">On Leaderboard</span>
                        </div>
                      )}
                      {profile.preferred_industries && profile.preferred_industries.length > 0 && (
                        <div className="flex items-center gap-2 text-sm">
                          <Target className="w-4 h-4 text-accent" />
                          <span className="text-muted-foreground">
                            {profile.preferred_industries.length} Industries
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Success/Error Messages */}
            {successMessage && (
              <Card className="mb-6 border-success/50 bg-success/10">
                <CardContent className="py-4">
                  <div className="flex items-center gap-3 text-success">
                    <Check className="w-5 h-5" />
                    <span className="font-medium">{successMessage}</span>
                  </div>
                </CardContent>
              </Card>
            )}

            {errorMessage && (
              <Card className="mb-6 border-destructive/50 bg-destructive/10">
                <CardContent className="py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 text-destructive">
                      <X className="w-5 h-5" />
                      <div>
                        <p className="font-medium">Error</p>
                        <p className="text-sm">{errorMessage}</p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        setErrorMessage('');
                        const token = await getToken();
                        if (token || isMockMode) {
                          await fetchProfile(token || 'mock-token');
                        }
                      }}
                    >
                      Retry
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main Content */}
              <div className="lg:col-span-2 space-y-6">
                {/* Privacy & Sharing */}
                <Card variant="elevated">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Shield className="w-5 h-5 text-primary" />
                      Privacy & Sharing
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-lg bg-surface hover:bg-surface-alt transition-colors">
                      <div className="flex-1">
                        <label className="font-semibold text-foreground block mb-1">
                          Show on Leaderboards
                        </label>
                        <p className="text-sm text-muted-foreground">
                          Display your progress on public leaderboards
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.show_on_leaderboard ?? false}
                          onChange={(e) => setFormData({ ...formData, show_on_leaderboard: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-border rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                      </label>
                    </div>

                    <div className="p-4 rounded-lg bg-surface">
                      <label className="font-semibold text-foreground block mb-2">
                        Profile Visibility
                      </label>
                      <p className="text-sm text-muted-foreground mb-3">
                        Control who can view your profile
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setFormData({ ...formData, profile_visibility: 'public' })}
                          className={cn(
                            "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition-all",
                            formData.profile_visibility === 'public'
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border hover:border-border-strong"
                          )}
                        >
                          <Globe className="w-4 h-4" />
                          Public
                        </button>
                        <button
                          onClick={() => setFormData({ ...formData, profile_visibility: 'private' })}
                          className={cn(
                            "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition-all",
                            formData.profile_visibility === 'private'
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border hover:border-border-strong"
                          )}
                        >
                          <Lock className="w-4 h-4" />
                          Private
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-lg bg-surface hover:bg-surface-alt transition-colors">
                      <div className="flex-1">
                        <label className="font-semibold text-foreground block mb-1">
                          Share Statistics
                        </label>
                        <p className="text-sm text-muted-foreground">
                          Allow others to see your call statistics
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.share_statistics ?? false}
                          onChange={(e) => setFormData({ ...formData, share_statistics: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-border rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                      </label>
                    </div>
                  </CardContent>
                </Card>

                {/* Training Preferences */}
                <Card variant="elevated">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-accent" />
                      Training Preferences
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="font-semibold text-foreground block mb-4">
                        Default Difficulty Level
                      </label>
                      
                      {/* Difficulty Slider */}
                      <div className="space-y-4">
                        <div className="relative">
                          <input
                            type="range"
                            min="0"
                            max="2"
                            step="1"
                            value={
                              formData.default_difficulty === 'beginner' ? 0 :
                              formData.default_difficulty === 'intermediate' ? 1 :
                              formData.default_difficulty === 'advanced' ? 2 : 1
                            }
                            onChange={(e) => {
                              const value = parseInt(e.target.value);
                              const difficulty = value === 0 ? 'beginner' : value === 1 ? 'intermediate' : 'advanced';
                              setFormData({ ...formData, default_difficulty: difficulty as any });
                            }}
                            className="w-full h-3 bg-border rounded-lg appearance-none cursor-pointer slider-primary"
                            style={{
                              background: `linear-gradient(to right, 
                                ${formData.default_difficulty === 'beginner' ? '#8B5CF6' : '#E9D5FF'} 0%, 
                                ${formData.default_difficulty === 'intermediate' ? '#8B5CF6' : '#E9D5FF'} 50%, 
                                ${formData.default_difficulty === 'advanced' ? '#8B5CF6' : '#E9D5FF'} 100%)`
                            }}
                          />
                        </div>
                        
                        {/* Difficulty Labels */}
                        <div className="flex justify-between items-center px-1">
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, default_difficulty: 'beginner' as any })}
                            className={cn(
                              "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                              formData.default_difficulty === 'beginner'
                                ? "bg-primary text-primary-foreground shadow-glow"
                                : "text-muted-foreground hover:text-foreground hover:bg-surface-alt"
                            )}
                          >
                            Beginner
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, default_difficulty: 'intermediate' as any })}
                            className={cn(
                              "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                              formData.default_difficulty === 'intermediate'
                                ? "bg-primary text-primary-foreground shadow-glow"
                                : "text-muted-foreground hover:text-foreground hover:bg-surface-alt"
                            )}
                          >
                            Intermediate
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, default_difficulty: 'advanced' as any })}
                            className={cn(
                              "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                              formData.default_difficulty === 'advanced'
                                ? "bg-primary text-primary-foreground shadow-glow"
                                : "text-muted-foreground hover:text-foreground hover:bg-surface-alt"
                            )}
                          >
                            Advanced
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-foreground block mb-2">
                        Session Duration (minutes)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="120"
                        value={formData.session_duration_preference ?? 15}
                        onChange={(e) => setFormData({ ...formData, session_duration_preference: parseInt(e.target.value) })}
                        className="w-full border-2 border-border rounded-lg px-4 py-2 bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-foreground block mb-3">
                        Preferred Industries
                      </label>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                        {INDUSTRIES.map((industry) => {
                          const isSelected = formData.preferred_industries?.includes(industry);
                          return (
                            <button
                              key={industry}
                              onClick={() => toggleIndustry(industry)}
                              className={cn(
                                "px-4 py-2 rounded-lg text-sm font-medium transition-all border-2",
                                isSelected
                                  ? "bg-primary text-primary-foreground border-primary shadow-glow"
                                  : "bg-surface text-foreground border-border hover:border-primary/50 hover:bg-surface-alt"
                              )}
                            >
                              {industry}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Notifications */}
                <Card variant="elevated">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Bell className="w-5 h-5 text-secondary" />
                      Notifications
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { key: 'daily_reminders', label: 'Daily Reminders', desc: 'Get reminded to practice every day' },
                      { key: 'achievement_notifications', label: 'Achievement Notifications', desc: 'Get notified when you unlock achievements' },
                      { key: 'milestone_alerts', label: 'Milestone Alerts', desc: 'Celebrate when you reach progress milestones' },
                    ].map(({ key, label, desc }) => (
                      <div key={key} className="flex items-center justify-between p-4 rounded-lg bg-surface hover:bg-surface-alt transition-colors">
                        <div className="flex-1">
                          <label className="font-semibold text-foreground block mb-1">
                            {label}
                          </label>
                          <p className="text-sm text-muted-foreground">{desc}</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData[key as keyof ProfilePreferencesUpdate] as boolean ?? false}
                            onChange={(e) => setFormData({ ...formData, [key]: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-border rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                        </label>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Display Settings */}
                <Card variant="elevated">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Palette className="w-5 h-5 text-secondary" />
                      Display Settings
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="font-semibold text-foreground block mb-2">
                        Theme
                      </label>
                      <select
                        value={formData.theme ?? 'system'}
                        onChange={(e) => setFormData({ ...formData, theme: e.target.value as any })}
                        className="w-full border-2 border-border rounded-lg px-4 py-2 bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                      >
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                        <option value="system">System</option>
                      </select>
                    </div>

                    {[
                      { key: 'show_streak', label: 'Show Streak Counter', desc: 'Display your current practice streak' },
                      { key: 'show_success_rate', label: 'Show Success Rate', desc: 'Display your call success percentage' },
                    ].map(({ key, label, desc }) => (
                      <div key={key} className="flex items-center justify-between p-4 rounded-lg bg-surface hover:bg-surface-alt transition-colors">
                        <div className="flex-1">
                          <label className="font-semibold text-foreground block mb-1">
                            {label}
                          </label>
                          <p className="text-sm text-muted-foreground">{desc}</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData[key as keyof ProfilePreferencesUpdate] as boolean ?? false}
                            onChange={(e) => setFormData({ ...formData, [key]: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-border rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                        </label>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Quick Stats Card */}
                <Card variant="gradient">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-primary" />
                      Quick Stats
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-center p-4 rounded-lg bg-background/50">
                      <div className="text-3xl font-bold text-gradient-primary mb-1">
                        {profile.preferred_industries?.length || 0}
                      </div>
                      <div className="text-sm text-muted-foreground">Industries</div>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-background/50">
                      <div className="text-3xl font-bold text-gradient-primary mb-1">
                        {profile.session_duration_preference || 15}m
                      </div>
                      <div className="text-sm text-muted-foreground">Session Duration</div>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-background/50">
                      <div className="text-3xl font-bold text-gradient-primary mb-1">
                        {profile.default_difficulty?.charAt(0).toUpperCase() + profile.default_difficulty?.slice(1) || 'Intermediate'}
                      </div>
                      <div className="text-sm text-muted-foreground">Difficulty</div>
                    </div>
                  </CardContent>
                </Card>

                {/* Save Button */}
                <Card>
                  <CardContent className="pt-6">
                    <Button
                      onClick={handleSave}
                      disabled={saving}
                      variant="gradient"
                      size="lg"
                      className="w-full gap-2"
                    >
                      {saving ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Check className="w-5 h-5" />
                          Save Preferences
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
      )}
    </ProtectedRoute>
  );
}
