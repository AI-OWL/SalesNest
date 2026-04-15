import { redirect } from 'next/navigation';

export default function LegacyIndividualStep0Redirect() {
  redirect('/onboarding/individual?section=role');
}
