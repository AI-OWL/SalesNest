import { redirect } from 'next/navigation';

export default function LegacyIndividualSignupRedirect() {
  redirect('/onboarding/individual?section=account');
}
