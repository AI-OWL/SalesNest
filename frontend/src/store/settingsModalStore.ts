'use client';

import { create } from 'zustand';
import type { TabId } from '@/components/settings/settings-menu-config';

type State = {
  open: boolean;
  tab: TabId;
  openModal: (tab?: TabId) => void;
  closeModal: () => void;
  setTab: (tab: TabId) => void;
};

export const useSettingsModalStore = create<State>((set) => ({
  open: false,
  tab: 'profile',
  openModal: (tab) =>
    set(() => ({
      open: true,
      ...(tab !== undefined ? { tab } : {}),
    })),
  closeModal: () => set({ open: false }),
  setTab: (tab) => set({ tab }),
}));

/** Imperative open for links and command palette (no hook). */
export function openSettingsToTab(tab: TabId) {
  useSettingsModalStore.setState({ open: true, tab });
}
