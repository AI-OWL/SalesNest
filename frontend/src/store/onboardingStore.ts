import { create } from "zustand";

type SellingTo =
  | "businesses"
  | "consumers"
  | "employees"
  | "mixed"
  | "";

interface OnboardingState {
  step: number;

  organizationName: string;
  industry: string;
  whatTheySell: string;
  sellingTo: SellingTo;

  setOrganizationName: (v: string) => void;
  setIndustry: (v: string) => void;
  setWhatTheySell: (v: string) => void;
  setSellingTo: (v: SellingTo) => void;

  next: () => void;
  back: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  step: 1,

  organizationName: "",
  industry: "",
  whatTheySell: "",
  sellingTo: "",

  setOrganizationName: (v) => set({ organizationName: v }),
  setIndustry: (v) => set({ industry: v }),
  setWhatTheySell: (v) => set({ whatTheySell: v }),
  setSellingTo: (v) => set({ sellingTo: v }),

  next: () => set((s) => ({ step: s.step + 1 })),
  back: () => set((s) => ({ step: s.step - 1 })),
}));
