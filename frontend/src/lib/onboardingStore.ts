import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  OnboardingPath,
  IndividualRoleType,
  ConnectionMethodOption,
} from '@/types/onboarding';

export type OnboardingEntryHandoff = {
  entrySourcesCompleted: boolean;
  teamCompanyWebsite: string;
  teamLinkedUrls: string[];
  teamExtraNotes: string;
  onboardingEnrichment: Record<string, unknown> | null;
  entryVerticalId?: string;
  entryCustomVertical?: string;
  entryIndustrySubvertical?: string;
  organizationName?: string;
  whatSelling?: string;
};

interface OnboardingState {
  path: OnboardingPath | null;
  roleType: IndividualRoleType | null;
  industries: string[];
  outreachTypes: string[];
  improvementGoals: string[];
  individualWhatSelling: string;
  individualWhoYouSellTo: string;
  individualCompanyWebsite: string;
  integrations: string[];
  organizationName: string;
  teamCompanyWebsite: string;
  teamLinkedUrls: string[];
  teamExtraNotes: string;
  industry: string;
  whatSelling: string;
  teamSize: number | null;
  leadAcquisitionMethods: string[];
  connectionMethod: ConnectionMethodOption | null;
  teamComparisonEnabled: boolean;
  hatchEnabled: boolean;
  entrySourcesCompleted: boolean;
  onboardingEnrichment: Record<string, unknown> | null;
  entryVerticalId: string;
  entryCustomVertical: string;
  entryIndustrySubvertical: string;

  setPath: (path: OnboardingPath) => void;
  setRoleType: (roleType: IndividualRoleType) => void;
  setIndustries: (industries: string[]) => void;
  setOutreachTypes: (types: string[]) => void;
  setImprovementGoals: (goals: string[]) => void;
  setIndividualWhatSelling: (value: string) => void;
  setIndividualWhoYouSellTo: (value: string) => void;
  setIndividualCompanyWebsite: (value: string) => void;
  setIntegrations: (integrations: string[]) => void;
  setOrganizationName: (name: string) => void;
  setTeamCompanyWebsite: (url: string) => void;
  setTeamLinkedUrls: (urls: string[]) => void;
  setTeamExtraNotes: (notes: string) => void;
  setIndustry: (industry: string) => void;
  setWhatSelling: (value: string) => void;
  setTeamSize: (size: number) => void;
  setEntryHandoff: (handoff: OnboardingEntryHandoff) => void;
  setLeadAcquisitionMethods: (methods: string[]) => void;
  setConnectionMethod: (method: ConnectionMethodOption) => void;
  setTeamComparisonEnabled: (enabled: boolean) => void;
  setHatchEnabled: (enabled: boolean) => void;
  reset: () => void;
}

const initialState = {
  path: null as OnboardingPath | null,
  roleType: null as IndividualRoleType | null,
  industries: [] as string[],
  outreachTypes: [] as string[],
  improvementGoals: [] as string[],
  individualWhatSelling: '',
  individualWhoYouSellTo: '',
  individualCompanyWebsite: '',
  integrations: [] as string[],
  organizationName: '',
  teamCompanyWebsite: '',
  teamLinkedUrls: [] as string[],
  teamExtraNotes: '',
  industry: '',
  whatSelling: '',
  teamSize: null as number | null,
  entrySourcesCompleted: false,
  onboardingEnrichment: null as Record<string, unknown> | null,
  entryVerticalId: '',
  entryCustomVertical: '',
  entryIndustrySubvertical: '',
  leadAcquisitionMethods: [] as string[],
  connectionMethod: null as ConnectionMethodOption | null,
  teamComparisonEnabled: true,
  hatchEnabled: false,
};

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...initialState,

      setPath: (path) => set({ path }),
      setRoleType: (roleType) => set({ roleType }),
      setIndustries: (industries) => set({ industries }),
      setOutreachTypes: (outreachTypes) => set({ outreachTypes }),
      setImprovementGoals: (improvementGoals) => set({ improvementGoals }),
      setIndividualWhatSelling: (individualWhatSelling) => set({ individualWhatSelling }),
      setIndividualWhoYouSellTo: (individualWhoYouSellTo) => set({ individualWhoYouSellTo }),
      setIndividualCompanyWebsite: (individualCompanyWebsite) => set({ individualCompanyWebsite }),
      setIntegrations: (integrations) => set({ integrations }),
      setOrganizationName: (organizationName) => set({ organizationName }),
      setTeamCompanyWebsite: (teamCompanyWebsite) => set({ teamCompanyWebsite }),
      setTeamLinkedUrls: (teamLinkedUrls) => set({ teamLinkedUrls }),
      setTeamExtraNotes: (teamExtraNotes) => set({ teamExtraNotes }),
      setIndustry: (industry) => set({ industry }),
      setWhatSelling: (whatSelling) => set({ whatSelling }),
      setTeamSize: (teamSize) => set({ teamSize }),
      setEntryHandoff: (handoff) =>
        set({
          entrySourcesCompleted: handoff.entrySourcesCompleted,
          teamCompanyWebsite: handoff.teamCompanyWebsite,
          teamLinkedUrls: handoff.teamLinkedUrls,
          teamExtraNotes: handoff.teamExtraNotes,
          onboardingEnrichment: handoff.onboardingEnrichment,
          entryVerticalId: handoff.entryVerticalId ?? '',
          entryCustomVertical: handoff.entryCustomVertical ?? '',
          entryIndustrySubvertical: handoff.entryIndustrySubvertical ?? '',
          ...(handoff.organizationName != null ? { organizationName: handoff.organizationName } : {}),
          ...(handoff.whatSelling != null ? { whatSelling: handoff.whatSelling } : {}),
        }),
      setLeadAcquisitionMethods: (leadAcquisitionMethods) => set({ leadAcquisitionMethods }),
      setConnectionMethod: (connectionMethod) => set({ connectionMethod }),
      setTeamComparisonEnabled: (teamComparisonEnabled) => set({ teamComparisonEnabled }),
      setHatchEnabled: (hatchEnabled) => set({ hatchEnabled }),
      reset: () => set(initialState),
    }),
    {
      name: 'sn-onboarding-store',
      // Only persist the fields needed to survive OAuth redirect and call complete-team
      partialize: (state) => ({
        path: state.path,
        organizationName: state.organizationName,
        teamCompanyWebsite: state.teamCompanyWebsite,
        teamLinkedUrls: state.teamLinkedUrls,
        teamExtraNotes: state.teamExtraNotes,
        industry: state.industry,
        whatSelling: state.whatSelling,
        teamSize: state.teamSize,
        entrySourcesCompleted: state.entrySourcesCompleted,
        onboardingEnrichment: state.onboardingEnrichment,
        entryVerticalId: state.entryVerticalId,
        entryCustomVertical: state.entryCustomVertical,
        entryIndustrySubvertical: state.entryIndustrySubvertical,
        leadAcquisitionMethods: state.leadAcquisitionMethods,
        connectionMethod: state.connectionMethod,
        teamComparisonEnabled: state.teamComparisonEnabled,
        hatchEnabled: state.hatchEnabled,
        // Individual path fields
        roleType: state.roleType,
        industries: state.industries,
        outreachTypes: state.outreachTypes,
        improvementGoals: state.improvementGoals,
        individualWhatSelling: state.individualWhatSelling,
        individualWhoYouSellTo: state.individualWhoYouSellTo,
        individualCompanyWebsite: state.individualCompanyWebsite,
        integrations: state.integrations,
      }),
    },
  ),
);