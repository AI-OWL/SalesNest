import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DateRangeKey, Density, RoleView, ZoneId } from '@/features/platform-ops/command-center/types';
import { DEFAULT_ZONE_ORDER, zoneOrderForRole } from '@/features/platform-ops/command-center/layout';

type CommandCenterState = {
  roleView: RoleView;
  range: DateRangeKey;
  density: Density;
  alertsOpen: boolean;
  detailKey: string | null;
  widgetOrder: ZoneId[];
  customOrder: boolean;
  setRoleView: (role: RoleView) => void;
  setRange: (range: DateRangeKey) => void;
  setDensity: (density: Density) => void;
  setAlertsOpen: (open: boolean) => void;
  openDetail: (key: string) => void;
  closeDetail: () => void;
  setWidgetOrder: (order: ZoneId[]) => void;
  resetLayout: () => void;
};

export const useCommandCenterStore = create<CommandCenterState>()(
  persist(
    (set, get) => ({
      roleView: 'all',
      range: '30d',
      density: 'comfortable',
      alertsOpen: false,
      detailKey: null,
      widgetOrder: [...DEFAULT_ZONE_ORDER],
      customOrder: false,
      setRoleView: (roleView) => {
        const customOrder = get().customOrder;
        set({
          roleView,
          widgetOrder: customOrder ? get().widgetOrder : zoneOrderForRole(roleView),
        });
      },
      setRange: (range) => set({ range }),
      setDensity: (density) => set({ density }),
      setAlertsOpen: (alertsOpen) => set({ alertsOpen }),
      openDetail: (detailKey) => set({ detailKey, alertsOpen: false }),
      closeDetail: () => set({ detailKey: null }),
      setWidgetOrder: (widgetOrder) => set({ widgetOrder, customOrder: true }),
      resetLayout: () =>
        set({
          customOrder: false,
          widgetOrder: zoneOrderForRole(get().roleView),
        }),
    }),
    {
      name: 'sn-command-center',
      partialize: (state) => ({
        roleView: state.roleView,
        range: state.range,
        density: state.density,
        widgetOrder: state.widgetOrder,
        customOrder: state.customOrder,
      }),
    },
  ),
);
