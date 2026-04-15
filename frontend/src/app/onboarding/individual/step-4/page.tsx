import { redirect } from 'next/navigation';

export default function LegacyIndividualStep4Redirect() {
  redirect('/onboarding/individual?section=context');
}
