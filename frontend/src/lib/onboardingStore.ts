import { create } from 'zustand';
import type {
  OnboardingPath,
  IndividualRoleType,
  ConnectionMethodOption,
  TeamInvite,
} from '@/types/onboarding';

interface OnboardingState {
  // Path selection
  path: OnboardingPath | null;

  // Individual path state
  roleType: IndividualRoleType | null;
  industries: string[];
  outreachTypes: string[];
  improvementGoals: string[];
  integrations: string[];
  commitmentAccepted: boolean;

  // Team path state
  organizationName: string;
  industry: string;
  whatSelling: string;
  teamSize: number | null;
  leadAcquisitionMethods: string[];
  connectionMethod: ConnectionMethodOption | null;
  teamComparisonEnabled: boolean;
  hatchEnabled: boolean;
  invitations: TeamInvite[];

  // Actions
  setPath: (path: OnboardingPath) => void;
  setRoleType: (roleType: IndividualRoleType) => void;
  setIndustries: (industries: string[]) => void;
  setOutreachTypes: (types: string[]) => void;
  setImprovementGoals: (goals: string[]) => void;
  setIntegrations: (integrations: string[]) => void;
  setCommitmentAccepted: (accepted: boolean) => void;
  setOrganizationName: (name: string) => void;
  setIndustry: (industry: string) => void;
  setWhatSelling: (value: string) => void;
  setTeamSize: (size: number) => void;
  setLeadAcquisitionMethods: (methods: string[]) => void;
  setConnectionMethod: (method: ConnectionMethodOption) => void;
  setTeamComparisonEnabled: (enabled: boolean) => void;
  setHatchEnabled: (enabled: boolean) => void;
  setInvitations: (invitations: TeamInvite[]) => void;
  reset: () => void;
}

const initialState = {
  path: null as OnboardingPath | null,
  roleType: null as IndividualRoleType | null,
  industries: [] as string[],
  outreachTypes: [] as string[],
  improvementGoals: [] as string[],
  integrations: [] as string[],
  commitmentAccepted: false,
  organizationName: '',
  industry: '',
  whatSelling: '',
  teamSize: null as number | null,
  leadAcquisitionMethods: [] as string[],
  connectionMethod: null as ConnectionMethodOption | null,
  teamComparisonEnabled: true,
  hatchEnabled: false,
  invitations: [] as TeamInvite[],
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  ...initialState,

  setPath: (path) => set({ path }),
  setRoleType: (roleType) => set({ roleType }),
  setIndustries: (industries) => set({ industries }),
  setOutreachTypes: (outreachTypes) => set({ outreachTypes }),
  setImprovementGoals: (improvementGoals) => set({ improvementGoals }),
  setIntegrations: (integrations) => set({ integrations }),
  setCommitmentAccepted: (commitmentAccepted) => set({ commitmentAccepted }),
  setOrganizationName: (organizationName) => set({ organizationName }),
  setIndustry: (industry) => set({ industry }),
  setWhatSelling: (whatSelling) => set({ whatSelling }),
  setTeamSize: (teamSize) => set({ teamSize }),
  setLeadAcquisitionMethods: (leadAcquisitionMethods) =>
    set({ leadAcquisitionMethods }),
  setConnectionMethod: (connectionMethod) => set({ connectionMethod }),
  setTeamComparisonEnabled: (teamComparisonEnabled) =>
    set({ teamComparisonEnabled }),
  setHatchEnabled: (hatchEnabled) => set({ hatchEnabled }),
  setInvitations: (invitations) => set({ invitations }),
  reset: () => set(initialState),
}));
