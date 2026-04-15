import { redirect } from 'next/navigation';

export default function LegacyTeamStep1Redirect() {
  redirect('/onboarding/team?section=company');
}
