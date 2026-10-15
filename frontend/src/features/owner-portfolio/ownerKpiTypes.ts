export type OwnerKpiListItem = {
  id: string;
  title: string;
  detail?: string;
  chips?: string[];
  trailing?: string;
  onSelect?: () => void;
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
