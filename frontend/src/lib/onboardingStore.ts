import { create } from 'zustand';
import type { SellingToOption } from '@/types/onboarding';

interface OnboardingState {
  organizationName?: string;
  industry?: string;
  whatTheySell?: string;
  sellingTo?: SellingToOption;

  setOrganizationName: (name: string) => void;
  setIndustry: (industry: string) => void;
  setWhatTheySell: (value: string) => void;
  setSellingTo: (value: SellingToOption) => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  organizationName: undefined,
  industry: undefined,
  whatTheySell: undefined,
  sellingTo: undefined,

  setOrganizationName: (organizationName) =>
    set({ organizationName }),

  setIndustry: (industry) =>
    set({ industry }),

  setWhatTheySell: (whatTheySell) =>
    set({ whatTheySell }),

  setSellingTo: (sellingTo) =>
    set({ sellingTo }),
}));
