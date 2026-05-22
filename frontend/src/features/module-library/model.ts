import type { LabModule, ModuleSource, ModuleStatus, ModuleTrack, SkillCategory } from '@/lib/types/lab';

export type LibraryAccentKey =
  | 'cold_call'
  | 'enterprise'
  | 'objections'
  | 'closing'
  | 'new_hire'
  | 'coaching'
  | 'custom';

export type LibraryMainTab = 'all' | 'live' | 'drafts' | 'tracks' | 'archived';

export type LibraryCategoryFilter = 'all' | 'new_hire' | 'enterprise' | 'objections' | 'ai_generated';

export type LibrarySort = 'edited' | 'name' | 'status';

export const ACCENT: Record<
  LibraryAccentKey,
  { accent: string; back: string; mid: string; bg: string }
> = {
  cold_call: { accent: '#4F8EF7', back: '#1A2040', mid: '#253060', bg: '#151a2a' },
  enterprise: { accent: '#27A048', back: '#1A2A1A', mid: '#254025', bg: '#151c18' },
  objections: { accent: '#7C5CF6', back: '#1C1830', mid: '#2A2050', bg: '#181624' },
  closing: { accent: '#C04040', back: '#281414', mid: '#401A1A', bg: '#1a1212' },
  new_hire: { accent: '#A07020', back: '#1C1A14', mid: '#302810', bg: '#1a1812' },
  coaching: { accent: '#20829A', back: '#12222A', mid: '#1A3540', bg: '#121a1e' },
  custom: { accent: '#505058', back: '#1C1C20', mid: '#2A2A30', bg: '#18181c' },
};

export function accentKeyForModule(m: LabModule): LibraryAccentKey {
  const s = m.skillCategories ?? [];
  if (s.includes('objections')) return 'objections';
  if (s.includes('closing')) return 'closing';
  if (m.track === 'new_hire') return 'new_hire';
  if (s.includes('discovery') || s.includes('technical') || s.includes('competitor')) return 'enterprise';
  if (s.includes('pitch_flow')) return 'cold_call';
  if (m.track === 'experienced') return 'coaching';
  return 'custom';
}

const TRACK_LABEL: Record<ModuleTrack, string> = {
  new_hire: 'New hire',
  experienced: 'Enterprise',
  custom: 'Custom',
};

const SOURCE_LABEL: Record<ModuleSource, string> = {
  dna: 'Hatch-generated',
  wizard: 'Hatch-generated',
  upload: 'Upload',
  manual: 'Manual',
};

export function moduleTypeLabel(m: LabModule): string {
  const track = TRACK_LABEL[m.track];
  const src = SOURCE_LABEL[m.source];
  return `${track} · ${src}`;
}

export function moduleDescription(m: LabModule): string {
  const parts: string[] = [];
  if (m.skillCategories?.length) {
    parts.push(
      m.skillCategories
        .map((c) => c.replace(/_/g, ' '))
        .join(', ')
        .replace(/\b\w/g, (x) => x.toUpperCase()),
    );
  }
  parts.push(`${m.sectionCount} structured sections`);
  return parts.join(' — ');
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h << 5) - h + s.charCodeAt(i);
  return Math.abs(h);
}

const MOCK_NAMES = ['Sam R.', 'Jordan Lee', 'Priya N.', 'Marcus V.', 'Elena K.', 'Chris P.', 'Taylor M.'];

export function assignedRepInitials(moduleId: string): string[] {
  const h = hashString(moduleId);
  const n = h % 5;
  if (n === 0) return [];
  const start = h % MOCK_NAMES.length;
  const out: string[] = [];
  for (let i = 0; i < Math.min(3, n); i += 1) {
    out.push(MOCK_NAMES[(start + i) % MOCK_NAMES.length]);
  }
  return out;
}

export function moduleStatusBadge(s: ModuleStatus): { label: string; bg: string; fg: string } {
  if (s === 'live') return { label: 'Live', bg: 'var(--ml-gt)', fg: 'var(--ml-g)' };
  if (s === 'draft') return { label: 'Draft', bg: 'var(--ml-bt)', fg: 'var(--ml-blue)' };
  if (s === 'in_review') return { label: 'In review', bg: 'var(--ml-at)', fg: 'var(--ml-a)' };
  return { label: 'Archived', bg: 'var(--ml-s4)', fg: 'var(--ml-t3)' };
}

export function statusOrder(a: ModuleStatus, b: ModuleStatus): number {
  const order: ModuleStatus[] = ['live', 'in_review', 'draft', 'archived'];
  return order.indexOf(a) - order.indexOf(b);
}

export function filterByMainTab(modules: LabModule[], tab: LibraryMainTab): LabModule[] {
  if (tab === 'live') return modules.filter((m) => m.status === 'live');
  if (tab === 'drafts') return modules.filter((m) => m.status === 'draft' || m.status === 'in_review');
  if (tab === 'archived') return modules.filter((m) => m.status === 'archived');
  if (tab === 'tracks' || tab === 'all') return modules.filter((m) => m.status !== 'archived');
  return modules;
}

export function filterByCategoryPill(modules: LabModule[], pill: LibraryCategoryFilter): LabModule[] {
  if (pill === 'all') return modules;
  if (pill === 'new_hire') return modules.filter((m) => m.track === 'new_hire');
  if (pill === 'enterprise') return modules.filter((m) => m.skillCategories?.includes('discovery'));
  if (pill === 'objections') return modules.filter((m) => m.skillCategories?.includes('objections'));
  if (pill === 'ai_generated') return modules.filter((m) => m.source === 'dna' || m.source === 'wizard');
  return modules;
}

export function filterBySearch(modules: LabModule[], q: string): LabModule[] {
  const n = q.trim().toLowerCase();
  if (!n) return modules;
  return modules.filter((m) => m.title.toLowerCase().includes(n));
}

export function sortModules(modules: LabModule[], sort: LibrarySort): LabModule[] {
  const copy = [...modules];
  if (sort === 'name') {
    copy.sort((a, b) => a.title.localeCompare(b.title));
    return copy;
  }
  if (sort === 'status') {
    copy.sort((a, b) => statusOrder(a.status, b.status) || a.title.localeCompare(b.title));
    return copy;
  }
  copy.sort((a, b) => new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime());
  return copy;
}

export interface LibraryTrackRow {
  id: ModuleTrack;
  name: string;
  moduleCount: number;
  lessonCount: number;
  assignedReps: number;
  completionPct: number;
}

export function buildTrackRows(modules: LabModule[]): LibraryTrackRow[] {
  const defs: { id: ModuleTrack; name: string }[] = [
    { id: 'new_hire', name: 'New hire onboarding' },
    { id: 'experienced', name: 'Experienced reps' },
    { id: 'custom', name: 'Custom / one-off' },
  ];
  return defs.map((d) => {
    const rows = modules.filter((m) => m.track === d.id && m.status !== 'archived');
    const lessonCount = rows.reduce((a, m) => a + m.sectionCount, 0);
    const h = hashString(d.id);
    return {
      id: d.id,
      name: d.name,
      moduleCount: rows.length,
      lessonCount,
      assignedReps: 4 + (h % 8),
      completionPct: rows.length === 0 ? 0 : 35 + (h % 55),
    };
  });
}

export const ASSIGN_REP_ROWS: { id: string; name: string; subtitle: string; initials: string }[] = [
  { id: '1', name: 'Alex Chen', subtitle: 'Enterprise · Active', initials: 'AC' },
  { id: '2', name: 'Jordan Lee', subtitle: 'New hire · Active', initials: 'JL' },
  { id: '3', name: 'Priya Nair', subtitle: 'Enterprise · At risk', initials: 'PN' },
  { id: '4', name: 'Marcus Webb', subtitle: 'New hire · Active', initials: 'MW' },
  { id: '5', name: 'Sam Rivera', subtitle: 'Enterprise · Active', initials: 'SR' },
];
