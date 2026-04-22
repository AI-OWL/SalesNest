import { redirect } from 'next/navigation';

/** The individual signup path is retired; land on the unified team onboarding. */
export default function IndividualOnboardingPage() {
  redirect('/onboarding/team');
}
