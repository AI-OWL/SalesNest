/**
 * Deterministic “AI coach” copy for the Hatch setup wizard (no extra API calls).
 * Tuned for clarity and next-best-action on each step.
 */

export type DnaStepKey = 'basics' | 'about' | 'target' | 'sales';

/** Short, contextual tips (no API) , shown beside the form to guide the next keystroke. */
export function getDnaLiveAiTipLines(input: {
  step: DnaStepKey;
  companyName: string;
  industry: string;
  companyWebsite: string;
  companyDescription: string;
  companyOnePager: string;
  icpDescription: string;
  prospectRolesCount: number;
  salesMethodology: string;
}): string[] {
  const lines: string[] = [];
  switch (input.step) {
    case 'basics': {
      if (!input.companyName.trim()) {
        lines.push('Use the name customers see on contracts , it anchors personas and scenarios.');
      }
      if (!input.industry.trim()) {
        lines.push('Industry steers vocabulary in drills (e.g. Automotive → lot talk, financing).');
      } else if (!input.companyWebsite.trim()) {
        lines.push('Paste your site and leave the field , we can pull a public blurb to seed “About”.');
      } else {
        lines.push('Company size is optional but helps benchmark teams similar to yours.');
      }
      break;
    }
    case 'about': {
      if (!input.companyDescription.trim()) {
        lines.push('Three sentences beat a novel: what you sell, for whom, and the outcome they get.');
      } else if (!input.companyOnePager.trim()) {
        lines.push('“What makes you different?” is the line reps repeat on calls , make it concrete.');
      } else {
        lines.push('Use “Improve with Hatch” to tighten wording without losing your voice.');
      }
      break;
    }
    case 'target': {
      if (input.prospectRolesCount === 0) {
        lines.push('Add 2 to 4 real titles (e.g. VP Ops, CFO) , not departments.');
      }
      if (!input.icpDescription.trim()) {
        lines.push('ICP = firmographics + pain + trigger , one short paragraph is enough.');
      } else {
        lines.push('Match target company size to deals your team actually works.');
      }
      break;
    }
    case 'sales': {
      if (!input.salesMethodology.trim()) {
        lines.push('Pick the closest framework, then customize , coaching aligns to what you select.');
      } else {
        lines.push('Generate insights after save , objections reflect your saved DNA + methodology.');
      }
      break;
    }
    default:
      break;
  }
  return lines.slice(0, 3);
}

export function getDnaCoachInsight(input: {
  step: DnaStepKey;
  companyName: string;
  hasWebsite: boolean;
  hasDescription: boolean;
}): string {
  switch (input.step) {
    case 'basics':
      return input.companyName.trim()
        ? 'Add your website if you have one , we can suggest richer DNA from public context.'
        : 'Start with your legal name and industry so modules and scenarios match how you sell.';
    case 'about':
      return input.hasDescription
        ? 'Tighten your story to outcomes buyers care about , voice drills will reference this language.'
        : 'Write 3 to 5 sentences on what you sell and who it’s for; Hatch polish is available on each field.';
    case 'target':
      return 'List real titles and company sizes your reps pursue , the simulator will use them in drills.';
    case 'sales':
      return 'Pick a methodology or describe your own mix , coaching insights align to how your team actually sells.';
    default:
      return 'Complete each section , later steps reuse this context automatically.';
  }
}

export function getProductMessagingCoachInsight(input: {
  productFilled: boolean;
  valueFilled: boolean;
  objectionCount: number;
}): string {
  if (!input.productFilled || !input.valueFilled) {
    return 'Product + value prop are required , they anchor every generated module and objection drill.';
  }
  if (input.objectionCount < 2) {
    return 'Add a few real objections your reps hear , Hatch will rehearse answers with this list.';
  }
  return 'Strong narrative , scenarios and pills below help reps practice the conversations you actually have.';
}

export function getConfigureTrainingCoachInsight(input: {
  duration: string;
  mustCompleteAll: boolean;
}): string {
  if (input.duration === 'fast_track') {
    return 'Fast track suits small teams or urgent launches , you can relax pacing later if reps need more time.';
  }
  if (input.duration === 'deep_ramp') {
    return 'Deep ramp spreads cognitive load , best when certification or compliance matters.';
  }
  return 'Standard is the balanced default , completion rules on the left control how strict the path is.';
}

export function getCourseCreateCoachInsight(): string {
  return 'Guided wizard asks a few questions; DNA generation is fastest when Chapter 1 to 3 are already solid.';
}

export function getInviteCoachInsight(input: {
  setupReady: boolean;
  invitedCount: number;
}): string {
  if (!input.setupReady) {
    return 'Finish earlier checklist items first , invites work best when your course and rules are ready.';
  }
  if (input.invitedCount === 0) {
    return 'Start with managers or a pilot team , they’ll surface gaps before a wide rollout.';
  }
  return `${input.invitedCount} invite${input.invitedCount === 1 ? '' : 's'} sent , add peers from the same segment so feedback is comparable.`;
}
