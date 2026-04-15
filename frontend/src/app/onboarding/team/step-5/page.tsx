import { redirect } from 'next/navigation';

export default function LegacyTeamStep5Redirect() {
  redirect('/onboarding/team?section=prefs');
}
