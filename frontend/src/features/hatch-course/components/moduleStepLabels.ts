import { blockContentRecord } from '@/lib/hatch/normalizeBlockContent'

export const BLOCK_TYPE_LABELS: Record<string, string> = {
  intro: 'Introduction',
  read: 'Read',
  quiz: 'Quiz',
  knowledge_check: 'Checkpoint',
  lesson_sequence: 'Lesson',
  complete: 'Complete',
  activity_so_what: 'Practice',
  activity_pitch_judge: 'Practice',
  activity_signal_decoder: 'Practice',
  activity_call_kill: 'Practice',
  activity_objection_autopsy: 'Practice',
  activity_qualification_funnel: 'Practice',
  activity_linkedin_autopsy: 'Practice',
  activity_personality_jukebox: 'Practice',
  activity_iceberg_dig: 'Practice',
  activity_push_or_pause: 'Practice',
  activity_wire_tap: 'Practice',
  activity_conversation_mix: 'Practice',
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
  read_icp_prospect: 'Understanding your prospect',
  read_icp_examples: 'ICP examples',
  read_icp_pain: 'Customer pain points',
  read_icp_emotions: 'Emotions & decisions',
  read_icp_pain_examples: 'Pain point examples',
  read_icp_motivations: 'Customer motivations',
  read_icp_motivation_examples: 'Motivation examples',
  read_icp_communication: 'Communication adaptability',
  read_icp_personality_conscientious: 'The Conscientious',
  read_icp_personality_dominant: 'The Dominant',
  read_icp_personality_influencer: 'The Influencer',
  read_icp_personality_skeptical: 'The Skeptical Customer',
  read_icp_personality_steady: 'The Steady Customer',
  read_pitch_structure: 'Pitch structure',
  read_pitch_examples: 'Pitch examples',
  read_pitch_practice_intro: 'Guided practice — opens',
  read_pitch_delivery: 'Tone & delivery',
  read_pitch_delivery_examples: 'Delivery examples',
  read_pitch_delivery_practice: 'Guided practice — delivery',
  read_pitch_customer_focus: 'Customer-focused pitch',
  read_pitch_customer_examples: 'Customer focus examples',
  read_pitch_engagement_practice: 'Guided practice — engagement',
  note_icp_verify: 'Checkpoint',
  note_personality_adapt: 'Mindset',
  checkpoint_fill_blank: 'Fill in the blank',
  checkpoint_traffic_light: 'Traffic light',
  checkpoint_predict_reveal: 'Predict then reveal',
  checkpoint_tune_the_line: 'Tune the line',
  checkpoint_build_response: 'Build the response',
  checkpoint_circle_category: 'Circle the category',
  checkpoint_rank_priority: 'Rank by priority',
  checkpoint_mcq: 'Multiple choice',
  checkpoint_true_false: 'True or false',
  checkpoint_type_answer: 'Type the answer',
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
  if (t.startsWith('checkpoint_') || t.startsWith('note_')) return 'Checkpoint';
  if (t === 'complete') return 'Done';
  return 'Step';
}

export function stepSummary(content: unknown, blockType: string): string {
  const c = blockContentRecord(content);
  const title = typeof c.title === 'string' ? c.title.trim() : '';
  if (title) return title.length > 64 ? `${title.slice(0, 61)}…` : title;

  const moments = c.moments;
  if (Array.isArray(moments) && moments.length > 0) {
    const first = moments[0];
    if (first && typeof first === 'object') {
      const text = String((first as Record<string, unknown>).text ?? '').trim().replace(/\s+/g, ' ');
      if (text) return text.length > 64 ? `${text.slice(0, 61)}…` : text;
    }
  }

  for (const key of ['question', 'sentence', 'buyerLine', 'subtitle', 'heading', 'body', 'prompt', 'situation', 'featurePrompt', 'initialSurface']) {
    const v = c[key];
    if (typeof v === 'string' && v.trim()) {
      const s = v.trim().replace(/\s+/g, ' ');
      return s.length > 64 ? `${s.slice(0, 61)}…` : s;
    }
  }

  const pitches = c.pitches;
  if (Array.isArray(pitches) && pitches.length > 0) {
    const first = pitches[0];
    if (first && typeof first === 'object' && typeof (first as Record<string, unknown>).text === 'string') {
      const s = String((first as Record<string, unknown>).text).trim().replace(/\s+/g, ' ');
      if (s) return s.length > 64 ? `${s.slice(0, 61)}…` : s;
    }
  }

  const rounds = c.rounds;
  if (Array.isArray(rounds) && rounds.length > 0) {
    const first = rounds[0];
    if (first && typeof first === 'object') {
      const r = first as Record<string, unknown>;
      for (const key of ['scenario', 'prospectName', 'situation']) {
        const v = r[key];
        if (typeof v === 'string' && v.trim()) {
          const s = v.trim().replace(/\s+/g, ' ');
          return s.length > 64 ? `${s.slice(0, 61)}…` : s;
        }
      }
    }
  }

  const scenarios = c.scenarios;
  if (Array.isArray(scenarios) && scenarios.length > 0) {
    const first = scenarios[0];
    if (first && typeof first === 'object') {
      const s = String((first as Record<string, unknown>).situation ?? '').trim().replace(/\s+/g, ' ');
      if (s) return s.length > 64 ? `${s.slice(0, 61)}…` : s;
    }
  }

  const transcript = c.transcript;
  if (Array.isArray(transcript) && transcript.length > 0) {
    const first = transcript[0];
    if (first && typeof first === 'object') {
      const s = String((first as Record<string, unknown>).text ?? '').trim().replace(/\s+/g, ' ');
      if (s) return s.length > 64 ? `${s.slice(0, 61)}…` : s;
    }
  }

  return blockLabel(blockType);
}
