import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LabTopTab = 'modules' | 'tracks' | 'drafts';

type LabUiState = {
  topTab: LabTopTab;
  setTopTab: (t: LabTopTab) => void;
};

export const useLabUiStore = create<LabUiState>()(
  persist(
    (set) => ({
      topTab: 'modules',
      setTopTab: (topTab) => set({ topTab }),
    }),
    { name: 'salesnest-lab-ui' },
  ),
);
