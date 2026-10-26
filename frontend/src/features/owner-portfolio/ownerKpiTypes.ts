export type OwnerKpiListItem = {
  id: string;
  title: string;
  detail?: string;
  chips?: string[];
  trailing?: string;
};

export type OwnerKpiStat = {
  label: string;
  value: string;
  hint?: string;
};

export type OwnerKpiGroup = {
  title: string;
  count?: number;
  hint?: string;
  items: OwnerKpiListItem[];
};

export type OwnerKpiChartBar = {
  label: string;
  value: number;
  display: string;
};

export type OwnerKpiPeopleFocus = {
  role: string;
  names: string[];
};

/** Shared KPI right drawer payload from page builders. */
export type OwnerKpiDrawerReport = {
  title: string;
  value: string;
  subtitle?: string;
  why: string;
  /** How to improve the metric. */
  ramp?: string[];
  listTitle: string;
  /** What to do next (shown as “Next plan”). */
  footer: string;
  empty: string;
  stats: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  chart?: OwnerKpiChartBar[];
  people?: OwnerKpiPeopleFocus;
  wide: boolean;
};
