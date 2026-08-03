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
    description: 'Share who you sell to , buyer personas, firmographics, and the problems you solve for them.',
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
    description: 'Optional , extra files or notes that don’t fit the topics above.',
    documentHints: ['Case studies', 'Customer stories', 'Internal memos', 'Other references'],
    examples: ['North America mid-market focus', 'Partner-led deals', 'Regional positioning notes'],
  },
];

export const TEAM_DOCUMENT_UPLOAD_SECTION_COUNT = TEAM_DOCUMENT_UPLOAD_SECTIONS.length;

export const TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX = TEAM_DOCUMENT_UPLOAD_SECTIONS.length - 1;
