import { redirect } from 'next/navigation';

export default function LegacyIndividualStep3Redirect() {
  redirect('/onboarding/individual?section=goals');
}
