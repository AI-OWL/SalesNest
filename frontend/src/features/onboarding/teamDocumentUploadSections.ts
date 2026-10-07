import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  Package,
  Target,
  ShieldAlert,
  GitBranch,
  Users,
  PlusCircle,
} from 'lucide-react';

export type TeamDocumentUploadSectionId =
  | 'company'
  | 'product'
  | 'icp'
  | 'objections'
  | 'sales-process'
  | 'team-culture'
  | 'anything-else';

export type TeamDocumentUploadSection = {
  id: TeamDocumentUploadSectionId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  title: string;
  description: string;
  documentHints: string[];
  examples: string[];
};

export const TEAM_DOCUMENT_UPLOAD_SECTIONS: TeamDocumentUploadSection[] = [
  {
    id: 'company',
    label: 'Company',
    shortLabel: 'Company',
    icon: Building2,
    title: 'Company overview',
    description: 'Help us understand who you are, how you’re positioned, and what makes your business unique.',
    documentHints: ['Pitch decks', 'About us pages', 'Company one-pagers', 'Org charts'],
    examples: ['Company overview deck', 'Brand guidelines', 'Annual report excerpt'],
  },
  {
    id: 'product',
    label: 'Product',
    shortLabel: 'Product',
    icon: Package,
    title: 'Products & services',
    description: 'Upload materials that explain what you sell, how it works, and how you price it.',
    documentHints: ['Product sheets', 'Pricing pages', 'Feature lists', 'Demo scripts'],
    examples: ['Product catalog', 'Pricing one-pager', 'Feature comparison sheet'],
  },
  {
    id: 'icp',
    label: 'ICP',
    shortLabel: 'ICP',
    icon: Target,
    title: 'Ideal customer profile',
    description: 'Share who you sell to — buyer personas, firmographics, and the problems you solve for them.',
    documentHints: ['Buyer personas', 'ICP briefs', 'Market research', 'Segmentation docs'],
    examples: ['ICP worksheet', 'Persona profiles', 'Target account list criteria'],
  },
  {
    id: 'objections',
    label: 'Objections',
    shortLabel: 'Objections',
    icon: ShieldAlert,
    title: 'Objections & responses',
    description: 'Battle cards, objection handling guides, and competitive positioning help reps stay sharp.',
    documentHints: ['Battle cards', 'Objection guides', 'Competitive intel', 'FAQ docs'],
    examples: ['Objection handling playbook', 'Competitor battle card', 'Win/loss notes'],
  },
  {
    id: 'sales-process',
    label: 'Sales process',
    shortLabel: 'Process',
    icon: GitBranch,
    title: 'Sales process',
    description: 'Playbooks, stage definitions, and closing materials that show how deals move through your funnel.',
    documentHints: ['Sales playbooks', 'Stage definitions', 'Discovery guides', 'Closing scripts'],
    examples: ['Sales methodology doc', 'Discovery question bank', 'Proposal template'],
  },
  {
    id: 'team-culture',
    label: 'Team & culture',
    shortLabel: 'Team',
    icon: Users,
    title: 'Team & training',
    description: 'Onboarding materials, coaching notes, and culture docs that shape how your team sells.',
    documentHints: ['Training decks', 'Onboarding guides', 'Values docs', 'Coaching rubrics'],
    examples: ['New hire onboarding deck', 'Top performer profile', 'Communication standards'],
  },
  {
    id: 'anything-else',
    label: 'Anything else',
    shortLabel: 'More',
    icon: PlusCircle,
    title: 'Anything else',
    description: 'Optional — extra files or notes that don’t fit the topics above.',
    documentHints: ['Case studies', 'Customer stories', 'Internal memos', 'Other references'],
    examples: ['North America mid-market focus', 'Partner-led deals', 'Regional positioning notes'],
  },
];

export const TEAM_DOCUMENT_UPLOAD_SECTION_COUNT = TEAM_DOCUMENT_UPLOAD_SECTIONS.length;

export type QuickAnswerPrompt = { promptId: string; question: string };

export const QUICK_ANSWER_MAX_WORDS = 80;

/** Short structured prompts per topic. Ids and wording mirror apps/api quick_answers.py. */
export const QUICK_ANSWER_PROMPTS: Record<TeamDocumentUploadSectionId, QuickAnswerPrompt[]> = {
  company: [
    { promptId: 'company-one-liner', question: "How would you describe the company in one or two sentences today?" },
    { promptId: 'company-recent-change', question: "What has changed about the business recently that older materials might not reflect?" },
  ],
  product: [
    { promptId: 'product-what-sells', question: "What do most customers actually buy from you, and why?" },
    { promptId: 'product-pricing-now', question: "How do you price it today (model and typical deal size)?" },
    { promptId: 'product-competitors', question: "Who do you lose deals to most often?" },
  ],
  icp: [
    { promptId: 'icp-best-customer', question: "Describe your best-fit customer in a sentence or two." },
    { promptId: 'icp-buyer', question: "Who usually signs off, and who else gets pulled into the decision?" },
    { promptId: 'icp-trigger', question: "What usually happens at a company right before they start looking for you?" },
  ],
  objections: [
    { promptId: 'objections-pushback', question: "What's one thing buyers push back on that isn't in your documents?" },
    { promptId: 'objections-recent-change', question: "What's changed recently that your old materials might not reflect?" },
  ],
  'sales-process': [
    { promptId: 'process-motion', question: "How does a typical deal move from first call to signature, and how long does it take?" },
    { promptId: 'process-closing', question: "What do your best reps say or do to close?" },
  ],
  'team-culture': [
    { promptId: 'team-top-performer', question: "What separates your top performer from everyone else?" },
    { promptId: 'team-new-hire-struggle', question: "Where do new reps usually struggle in their first 90 days?" },
    { promptId: 'team-values', question: "Which values or habits should every rep show on calls?" },
  ],
  'anything-else': [],
};

export type QuickAnswers = Record<string, string>;

export function quickAnswerWordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function quickAnswerOverLimit(text: string): boolean {
  return quickAnswerWordCount(text) > QUICK_ANSWER_MAX_WORDS;
}

/** Non-blank answers for the ingest request, in topic order. */
export function buildQuickAnswerList(answers: QuickAnswers): { prompt_id: string; answer: string }[] {
  const out: { prompt_id: string; answer: string }[] = [];
  for (const section of TEAM_DOCUMENT_UPLOAD_SECTIONS) {
    for (const prompt of QUICK_ANSWER_PROMPTS[section.id]) {
      const answer = (answers[prompt.promptId] ?? '').trim();
      if (answer) out.push({ prompt_id: prompt.promptId, answer });
    }
  }
  return out;
}

export function hasQuickAnswerOverLimit(answers: QuickAnswers): boolean {
  return Object.values(answers).some(quickAnswerOverLimit);
}

export const TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX = TEAM_DOCUMENT_UPLOAD_SECTIONS.length - 1;
