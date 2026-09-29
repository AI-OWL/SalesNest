import { redirect } from 'next/navigation';

/** Legacy Company Information onboarding — use the 3-step team flow. */
export default function CompanyDnaOnboardingPage() {
  redirect('/onboarding/team');
}
