import { redirect } from 'next/navigation';

export default function LegacyTeamSignupRedirect() {
  redirect('/onboarding/team?section=account');
}
