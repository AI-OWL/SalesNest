import { redirect } from 'next/navigation';

export default function LegacyIndividualStep1Redirect() {
  redirect('/onboarding/individual?section=vertical');
}
