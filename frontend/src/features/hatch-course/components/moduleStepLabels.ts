export const BLOCK_TYPE_LABELS: Record<string, string> = {
  intro: 'Introduction',
  read: 'Read',
  quiz: 'Quiz',
  complete: 'Complete',
  activity_so_what: 'Practice',
  activity_pitch_judge: 'Practice',
  activity_prospect_newspaper: 'Practice',
  activity_signal_decoder: 'Practice',
  activity_call_kill: 'Practice',
  activity_objection_autopsy: 'Practice',
  activity_qualification_funnel: 'Practice',
  activity_linkedin_autopsy: 'Practice',
  activity_discovery_call_scanner: 'Practice',
  activity_personality_jukebox: 'Practice',
  activity_iceberg_dig: 'Practice',
  activity_push_or_pause: 'Practice',
  activity_wire_tap: 'Practice',
  activity_dressing_room: 'Practice',
  arena_intro: 'Arena',
  situation_brief: 'Brief',
  situation_brief_2: 'Brief',
  arena_call: 'Call',
  arena_mentor: 'Mentor',
  module_assessment: 'Certification',
  module_assessment_report: 'Debrief',
  read_personality_types: 'Read',
  read_company_who_we_are: 'Who we are',
  read_company_mission_values: 'Mission & values',
  read_company_examples: 'Examples',
  read_role_understanding: 'Understanding your role',
  read_role_examples: 'Role examples',
  read_role_business_impact: 'Business impact',
  read_role_performance: 'Performance & KPIs',
  read_role_kpi_examples: 'KPI examples',
  note_icp_verify: 'Checkpoint',
  note_personality_adapt: 'Mindset',
};

export function blockLabel(blockType: string): string {
  if (BLOCK_TYPE_LABELS[blockType]) return BLOCK_TYPE_LABELS[blockType];
  return blockType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function blockKind(blockType: string): string {
  const t = blockType.toLowerCase();
  if (t === 'intro') return 'Intro';
  if (t.startsWith('read')) return 'Lesson';
  if (t.includes('quiz')) return 'Quiz';
  if (t.includes('assessment')) return 'Cert';
  if (t.startsWith('activity_')) return 'Practice';
  if (t === 'complete') return 'Done';
  return 'Step';
}

export function stepSummary(content: unknown, blockType: string): string {
  const c = content && typeof content === 'object' ? (content as Record<string, unknown>) : {};
  const title = typeof c.title === 'string' ? c.title.trim() : '';
  if (title) return title.length > 64 ? `${title.slice(0, 61)}…` : title;

  for (const key of ['question', 'subtitle', 'heading', 'body', 'prompt', 'situation']) {
    const v = c[key];
    if (typeof v === 'string' && v.trim()) {
      const s = v.trim().replace(/\s+/g, ' ');
      return s.length > 64 ? `${s.slice(0, 61)}…` : s;
    }
  }

  return blockLabel(blockType);
}
