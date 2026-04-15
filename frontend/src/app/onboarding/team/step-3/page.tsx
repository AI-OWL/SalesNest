import { redirect } from 'next/navigation';

export default function LegacyTeamStep3Redirect() {
  redirect('/onboarding/team?section=leads');
}
