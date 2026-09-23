import type { RoleView, ZoneId } from '@/features/platform-ops/command-center/types';
import { ZONE_IDS } from '@/features/platform-ops/command-center/types';

export const DEFAULT_ZONE_ORDER: ZoneId[] = [...ZONE_IDS];

const ROLE_ORDER: Record<RoleView, ZoneId[]> = {
  all: ['business', 'clients', 'llm', 'infra', 'people', 'marketing'],
  founder: ['business', 'clients', 'llm', 'infra', 'people', 'marketing'],
  ceo: ['business', 'clients', 'people', 'marketing', 'llm', 'infra'],
  cto: ['llm', 'infra', 'business', 'clients', 'people', 'marketing'],
  cmo: ['marketing', 'clients', 'business', 'people', 'llm', 'infra'],
};

export function zoneOrderForRole(role: RoleView): ZoneId[] {
  return [...(ROLE_ORDER[role] ?? DEFAULT_ZONE_ORDER)];
}

export const ZONE_META: Record<ZoneId, { title: string; roles: RoleView[] }> = {
  business: { title: 'Revenue & profitability', roles: ['ceo', 'founder', 'cmo'] },
  clients: { title: 'Client portfolio', roles: ['ceo', 'founder', 'cmo'] },
  llm: { title: 'LLM operations', roles: ['cto', 'founder'] },
  infra: { title: 'Infrastructure', roles: ['cto', 'founder'] },
  people: { title: 'Team & people', roles: ['founder', 'ceo'] },
  marketing: { title: 'Marketing & pipeline', roles: ['cmo', 'founder', 'ceo'] },
};

export const RANGE_OPTIONS: { id: DateRangeKeyLike; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: 'qtd', label: 'QTD' },
  { id: 'ytd', label: 'YTD' },
];

type DateRangeKeyLike = 'today' | '7d' | '30d' | 'qtd' | 'ytd';

export const ROLE_OPTIONS: { id: RoleView; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'founder', label: 'Founder' },
  { id: 'ceo', label: 'CEO' },
  { id: 'cto', label: 'CTO' },
  { id: 'cmo', label: 'CMO' },
];

export const SERIES_COLORS = [
  'var(--blue)',
  'var(--g)',
  'var(--a)',
  'color-mix(in oklab, var(--blue) 55%, #94a3b8)',
  'var(--t2)',
] as const;

export const TONE_COLOR: Record<string, string> = {
  green: 'var(--g)',
  amber: 'var(--a)',
  red: 'var(--r)',
  info: 'var(--blue)',
  neutral: 'var(--t2)',
};
