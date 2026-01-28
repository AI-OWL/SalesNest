import { create } from "zustand";
import type { SellingToOption } from "../types/onboarding";

interface OnboardingState {
  step: number;

  organizationName: string;
  industry: string;
  whatTheySell: string;
  sellingTo: SellingToOption | ""; // Allow empty string for initial state

  setOrganizationName: (v: string) => void;
  setIndustry: (v: string) => void;
  setWhatTheySell: (v: string) => void;
  setSellingTo: (v: SellingToOption | "") => void;

  next: () => void;
  back: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  step: 1,

  organizationName: "",
  industry: "",
  whatTheySell: "",
  sellingTo: "", // Initial empty state

  setOrganizationName: (v) => set({ organizationName: v }),
  setIndustry: (v) => set({ industry: v }),
  setWhatTheySell: (v) => set({ whatTheySell: v }),
  setSellingTo: (v) => set({ sellingTo: v }),

  next: () => set((s) => ({ step: s.step + 1 })),
  back: () => set((s) => ({ step: s.step - 1 })),
}));