import { redirect } from 'next/navigation';

export default function LegacyIndividualStep5Redirect() {
  redirect('/onboarding/individual?section=tools');
}
