export type SellingToOption =
  | 'businesses'
  | 'consumers'
  | 'employees'
  | 'mixed';

export type OnboardingPath = 'individual' | 'team' | 'organization';

export type IndividualRoleType = 'individual_rep' | 'manager';

export type IndustryOption =
  | 'SaaS'
  | 'Real Estate'
  | 'Healthcare'
  | 'Finance'
  | 'Staffing'
  | 'Ecommerce'
  | 'Automotive'
  | 'Insurance'
  | 'Consulting'
  | 'Other';

export type OutreachTypeOption =
  | 'Cold Calls'
  | 'Cold Emails'
  | 'LinkedIn Outreach'
  | 'In-Person'
  | 'Referrals'
  | 'Warm Intros'
  | 'Inbound Leads'
  | 'Events / Trade Shows';

export type LeadAcquisitionOption =
  | 'Inbound Marketing'
  | 'Walk-in Leads'
  | 'Outbound Prospecting'
  | 'Referrals'
  | 'LinkedIn'
  | 'Events'
  | 'Partners'
  | 'Cold Email'
  | 'Cold Calls';

export type ConnectionMethodOption = 'email' | 'crm' | 'manual';

export type ImprovementGoal =
  | 'Close More Deals'
  | 'Improve Discovery Calls'
  | 'Handle Objections Better'
  | 'Build Stronger Relationships'
  | 'Increase Pipeline'
  | 'Shorten Sales Cycles'
  | 'Improve Follow-Up'
  | 'Better Presentations';

export interface TeamInvite {
  email: string;
  role: 'rep' | 'manager';
}

export interface OnboardingStatus {
  completed: boolean;
  account_type: string | null;
  onboarding_path: string | null;
  onboarding_data: Record<string, unknown> | null;
}
