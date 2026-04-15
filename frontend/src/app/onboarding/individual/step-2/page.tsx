import { redirect } from 'next/navigation';

export default function LegacyIndividualStep2Redirect() {
  redirect('/onboarding/individual?section=outreach');
}
