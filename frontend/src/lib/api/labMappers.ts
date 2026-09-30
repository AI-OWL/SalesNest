import type { CompanyDna } from '@/features/hatch-admin/api';
import type {
  AIRecommendation,
  LabActivity,
  LabActivityType,
  LabModule,
  LabPageData,
  LabStats,
  LabWorkspaceMeta,
  ModuleSource,
  ModuleStatus,
  ModuleTrack,
  SkillCategory,
} from '@/lib/types/lab';
import type { ContentBlock, Course, Module } from '@/store/hatchCourseStore';

const DEFAULT_SKILLS: SkillCategory[] = ['discovery'];

function moduleRecord(m: Module): Record<string, unknown> {
  return m as unknown as Record<string, unknown>;
}

function readLabMeta(m: Module): { track?: ModuleTrack; source?: ModuleSource; skills?: SkillCategory[] } {
  const meta = moduleRecord(m).module_metadata as Record<string, unknown> | null | undefined;
  const lab = meta && typeof meta.lab === 'object' && meta.lab !== null ? (meta.lab as Record<string, unknown>) : null;
  if (!lab) return {};
  const track = typeof lab.track === 'string' ? (lab.track as ModuleTrack) : undefined;
  const source = typeof lab.source === 'string' ? (lab.source as ModuleSource) : undefined;
  const skills = Array.isArray(lab.skills) ? (lab.skills.filter((x) => typeof x === 'string') as SkillCategory[]) : undefined;
  return { track, source, skills };
}

function trackFromModule(m: Module, course: Course): ModuleTrack {
  const t = readLabMeta(m).track;
  if (t === 'new_hire' || t === 'experienced' || t === 'custom') return t;
  if (moduleRecord(m).archetype === 'arena') return 'experienced';
  if (course.title?.toLowerCase().includes('new hire')) return 'new_hire';
  return 'custom';
}

function sourceFromModule(m: Module): ModuleSource {
  const s = readLabMeta(m).source;
  if (s === 'dna' || s === 'wizard' || s === 'upload' || s === 'manual') return s;
  return 'manual';
}

function blockHasContent(block: ContentBlock): boolean {
  const c = block.content;
  if (!c || typeof c !== 'object') return false;
  return Object.keys(c as object).length > 0;
}

function mapModuleStatus(m: Module, course: Course): ModuleStatus {
  if (course.status === 'archived') return 'archived';
  if (m.status === 'published') return 'live';
  const blocks = m.content_blocks ?? [];
  if (blocks.length > 0 && blocks.some(blockHasContent)) return 'in_review';
  return 'draft';
}

function completionPct(m: Module): number {
  const blocks = m.content_blocks ?? [];
  if (blocks.length === 0) return 0;
  const filled = blocks.filter(blockHasContent).length;
  return Math.min(100, Math.round((filled / blocks.length) * 100));
}

function estimatedMins(m: Module): number {
  const n = (m.content_blocks ?? []).length;
  return Math.max(5, Math.round(n * 2.5));
}

function coverForTrack(track: ModuleTrack): string {
  if (track === 'new_hire') return 'var(--rose)';
  if (track === 'experienced') return 'var(--pivot)';
  return 'var(--lab-sig)';
}

export function buildWorkspace(dna: CompanyDna | null | undefined): LabWorkspaceMeta {
  if (!dna) {
    return { name: 'Your workspace', industry: '—', dnaLastRefreshed: null };
  }
  return {
    name: dna.company_name?.trim() || 'Your workspace',
    industry: dna.industry?.trim() || '—',
    dnaLastRefreshed: dna.updated_at || null,
  };
}

export function buildLabModulesFromCourses(courses: Course[]): LabModule[] {
  const rows: LabModule[] = [];
  for (const course of courses) {
    const mods = [...(course.modules ?? [])].sort((a, b) => a.order_index - b.order_index);
    for (const m of mods) {
      const track = trackFromModule(m, course);
      const source = sourceFromModule(m);
      const metaSkills = readLabMeta(m).skills;
      const skillCategories =
        metaSkills && metaSkills.length > 0 ? metaSkills : DEFAULT_SKILLS;
      const status = mapModuleStatus(m, course);
      rows.push({
        id: m.id,
        courseId: course.id,
        title: m.title,
        track,
        source,
        status,
        skillCategories,
        sectionCount: (m.content_blocks ?? []).length,
        estimatedMins: estimatedMins(m),
        completionPct: completionPct(m),
        avgScore: null,
        sessionCount: 0,
        lastUpdatedAt: m.updated_at,
        createdAt: m.created_at,
        createdBy: course.created_by ? `User ${String(course.created_by).slice(0, 8)}` : 'Program admin',
        publishedAt: status === 'live' ? course.published_at ?? m.updated_at : null,
        coverColor: coverForTrack(track),
        hasMilestoneCall: Boolean(m.has_milestone_call),
        hasAssessmentQuiz: Boolean(m.has_assessment_quiz),
      });
    }
  }
  rows.sort((a, b) => new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime());
  return rows;
}

export function buildLabStats(modules: LabModule[]): LabStats {
  const publishedCount = modules.filter((m) => m.status === 'live').length;
  const draftCount = modules.filter((m) => m.status === 'draft').length;
  const reviewCount = modules.filter((m) => m.status === 'in_review').length;
  const liveMods = modules.filter((m) => m.status === 'live');
  const avgCompletion =
    liveMods.length === 0
      ? null
      : Math.round(liveMods.reduce((a, m) => a + m.completionPct, 0) / liveMods.length);
  return {
    publishedCount,
    draftCount,
    reviewCount,
    avgScore: null,
    aiQualityScore: publishedCount === 0 ? null : avgCompletion,
    totalModules: modules.length,
  };
}

function activityColor(type: LabActivityType): string {
  const map: Record<LabActivityType, string> = {
    created: 'var(--signal)',
    published: 'var(--lab-grn)',
    updated: 'var(--lab-inf)',
    reviewed: 'var(--lab-piv)',
    generated: 'var(--signal)',
    dna_refresh: 'var(--lab-inf)',
  };
  return map[type];
}

export function buildActivity(
  modules: LabModule[],
  courses: Course[],
  dna: CompanyDna | null | undefined,
): LabActivity[] {
  const items: LabActivity[] = [];
  for (const c of courses) {
    if (c.published_at) {
      items.push({
        id: `course-pub-${c.id}`,
        type: 'published',
        title: c.title,
        description: 'Program version published for reps',
        occurredAt: c.published_at,
        accentColor: activityColor('published'),
      });
    }
  }
  if (dna?.updated_at) {
    items.push({
      id: `dna-${dna.id}`,
      type: 'dna_refresh',
      title: 'Company Information',
      description: 'Workspace buyer and product context updated',
      occurredAt: dna.updated_at,
      accentColor: activityColor('dna_refresh'),
    });
  }
  for (const m of modules.slice(0, 8)) {
    items.push({
      id: `mod-${m.id}`,
      type: 'updated',
      title: m.title,
      description:
        m.status === 'live'
          ? 'Live module in catalog'
          : m.status === 'in_review'
            ? 'Screens in progress — review before publish'
            : 'Draft module',
      occurredAt: m.lastUpdatedAt,
      accentColor: activityColor('updated'),
    });
  }
  return items
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 12);
}

export function buildRecommendations(
  modules: LabModule[],
  courses: Course[],
  dna: CompanyDna | null | undefined,
): AIRecommendation[] {
  const recs: AIRecommendation[] = [];
  const drafts = modules.filter((m) => m.status === 'draft' || m.status === 'in_review');
  const firstDraft = drafts[0];
  if (firstDraft) {
    recs.push({
      id: 'rec-publish',
      type: 'publish_draft',
      title: drafts.length > 1 ? `${drafts.length} modules need a final pass` : 'Finish your in-progress module',
      body: 'Mark screens ready, then publish so reps can train against the latest version.',
      ctaLabel: 'Open module',
      ctaHref: `/hatch/admin/course/modules/${firstDraft.id}`,
      severity: 'pivot',
      source: 'Workspace coverage scan',
    });
  }
  const objections = dna?.ai_generated_objections?.length ?? 0;
  if (objections > 0) {
    recs.push({
      id: 'rec-dna',
      type: 'generate_module',
      title: 'Turn DNA objections into practice',
      body: `You have ${objections} modeled objections in Company Information — spin up a short voice-practice module from the strongest one.`,
      ctaLabel: 'Open Company Information',
      ctaHref: '/hatch/admin/company-dna',
      severity: 'signal',
      source: 'Company Information library',
    });
  }
  const published = courses.find((c) => c.status === 'published');
  if (published && modules.filter((m) => m.status === 'live').length > 0) {
    recs.push({
      id: 'rec-sessions',
      type: 'assign_review',
      title: 'Review live performance',
      body: 'See how reps are scoring on published modules and assign follow-up where scores dip.',
      ctaLabel: 'View sessions',
      ctaHref: '/team',
      severity: 'info',
      source: 'Training operations',
    });
  }
  return recs.slice(0, 5);
}

export function buildLabPageData(courses: Course[], dna: CompanyDna | null | undefined): LabPageData {
  const workspace = buildWorkspace(dna);
  const modules = buildLabModulesFromCourses(courses);
  const stats = buildLabStats(modules);
  const recentActivity = buildActivity(modules, courses, dna);
  const recommendations = buildRecommendations(modules, courses, dna);
  return { stats, modules, recentActivity, recommendations, workspace };
}
