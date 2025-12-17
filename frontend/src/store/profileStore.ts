/**
 * Profile Store
 *
 * Zustand store for managing user profile and preferences
 * Supports mock mode for development without backend connection
 */

import { create } from 'zustand';
import { api } from '@/lib/api';

// Check if we're in mock mode
const isMockMode = process.env.NEXT_PUBLIC_PROFILE_MODE === 'mock' || 
                   process.env.NEXT_PUBLIC_AUTH_MODE === 'local';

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
  fetchProfile: (token: string) => Promise<void>;
  updatePreferences: (token: string, preferences: ProfilePreferencesUpdate) => Promise<void>;
  clearError: () => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  loading: false,
  error: null,

  fetchProfile: async (token: string) => {
    set({ loading: true, error: null });
    
    // Mock mode: return mock data immediately
    if (isMockMode) {
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, 300));
      set({ 
        profile: { ...mockProfile },
        loading: false 
      });
      return;
    }

    // Real mode: fetch from API with timeout and fallback to mock on error
    try {
      // Add timeout to prevent hanging (5 seconds)
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout - using mock data')), 5000)
      );
      
      const apiCall = api.get<Profile>('/api/profiles/me');
      const result = await Promise.race([apiCall, timeoutPromise]);
      const { data, error } = result as any;
      
      if (error) {
        // If API fails, fall back to mock mode
        console.warn('API call failed, using mock data:', error);
        await new Promise(resolve => setTimeout(resolve, 300));
        set({ 
          profile: { ...mockProfile },
          loading: false,
          error: null // Clear error since we're using mock data
        });
        return;
      }
      if (data) {
        set({ profile: data, loading: false });
      }
    } catch (err) {
      // If API call fails completely or times out, fall back to mock mode
      console.warn('API call failed or timed out, using mock data:', err);
      await new Promise(resolve => setTimeout(resolve, 300));
      set({ 
        profile: { ...mockProfile },
        loading: false,
        error: null // Clear error since we're using mock data
      });
    }
  },

  updatePreferences: async (token: string, preferences: ProfilePreferencesUpdate) => {
    set({ loading: true, error: null });
    
    // Mock mode: update local state
    if (isMockMode) {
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
      return;
    }

    // Real mode: update via API with timeout and fallback to local update on error
    try {
      // Add timeout to prevent hanging (5 seconds)
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout - updating local state')), 5000)
      );
      
      const apiCall = api.patch<Profile>('/api/profiles/me', preferences);
      const result = await Promise.race([apiCall, timeoutPromise]);
      const { data, error } = result as any;
      
      if (error) {
        // If API fails, update local state anyway (mock mode fallback)
        console.warn('API update failed, updating local state:', error);
        const currentProfile = get().profile || mockProfile;
        const updatedProfile: Profile = {
          ...currentProfile,
          ...preferences,
          updated_at: new Date().toISOString(),
        };
        set({ 
          profile: updatedProfile,
          loading: false,
          error: null
        });
        return;
      }
      if (data) {
        set({ profile: data, loading: false });
      }
    } catch (err) {
      // If API call fails completely or times out, update local state anyway
      console.warn('API update failed or timed out, updating local state:', err);
      const currentProfile = get().profile || mockProfile;
      const updatedProfile: Profile = {
        ...currentProfile,
        ...preferences,
        updated_at: new Date().toISOString(),
      };
      set({ 
        profile: updatedProfile,
        loading: false,
        error: null
      });
    }
  },

  clearError: () => set({ error: null }),
}));

