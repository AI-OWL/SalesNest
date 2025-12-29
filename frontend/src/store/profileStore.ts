/**
 * Profile Store
 *
 * Zustand store for managing user profile and preferences
 * Frontend-only implementation with no backend integration
 */

import { create } from 'zustand';

// Mock profile data
const mockProfile: Profile = {
  id: '00000000-0000-0000-0000-000000000001',
  full_name: 'Dev User',
  organization_id: null,
  role: 'rep',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  show_on_leaderboard: true,
  profile_visibility: 'public',
  share_statistics: true,
  default_difficulty: 'intermediate',
  preferred_industries: ['Technology', 'Finance'],
  session_duration_preference: 15,
  daily_reminders: true,
  achievement_notifications: true,
  milestone_alerts: true,
  theme: 'system',
  show_streak: true,
  show_success_rate: true,
};

export interface ProfilePreferencesUpdate {
  show_on_leaderboard?: boolean;
  profile_visibility?: 'public' | 'private';
  share_statistics?: boolean;
  default_difficulty?: 'beginner' | 'intermediate' | 'advanced';
  preferred_industries?: string[];
  session_duration_preference?: number;
  daily_reminders?: boolean;
  achievement_notifications?: boolean;
  milestone_alerts?: boolean;
  theme?: 'light' | 'dark' | 'system';
  show_streak?: boolean;
  show_success_rate?: boolean;
}

export interface Profile {
  id: string;
  full_name: string | null;
  organization_id: string | null;
  role: string;
  created_at: string;
  updated_at: string;
  show_on_leaderboard: boolean;
  profile_visibility: 'public' | 'private';
  share_statistics: boolean;
  default_difficulty: 'beginner' | 'intermediate' | 'advanced';
  preferred_industries: string[];
  session_duration_preference: number;
  daily_reminders: boolean;
  achievement_notifications: boolean;
  milestone_alerts: boolean;
  theme: 'light' | 'dark' | 'system';
  show_streak: boolean;
  show_success_rate: boolean;
}

interface ProfileState {
  profile: Profile | null;
  loading: boolean;
  error: string | null;

  // Actions
  fetchProfile: () => Promise<void>;
  updatePreferences: (preferences: ProfilePreferencesUpdate) => Promise<void>;
  clearError: () => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  loading: false,
  error: null,

  fetchProfile: async () => {
    set({ loading: true, error: null });
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // Initialize with mock data if profile doesn't exist
    const currentProfile = get().profile;
    if (!currentProfile) {
      set({ 
        profile: { ...mockProfile },
        loading: false 
      });
    } else {
      set({ loading: false });
    }
  },

  updatePreferences: async (preferences: ProfilePreferencesUpdate) => {
    set({ loading: true, error: null });
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const currentProfile = get().profile || mockProfile;
    const updatedProfile: Profile = {
      ...currentProfile,
      ...preferences,
      updated_at: new Date().toISOString(),
    };
    
    set({ 
      profile: updatedProfile,
      loading: false 
    });
  },

  clearError: () => set({ error: null }),
}));

