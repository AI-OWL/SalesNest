import { redirect } from 'next/navigation';

/** Legacy Company DNA onboarding , use the 3-step team flow. */
export default function CompanyDnaOnboardingPage() {
  redirect('/onboarding/team');
}
