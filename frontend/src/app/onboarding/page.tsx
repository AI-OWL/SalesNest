import { redirect } from 'next/navigation';

/** Team path + organization contact live in `/onboarding/team` (unified). */
export default function OnboardingPage() {
  redirect('/onboarding/team');
}
