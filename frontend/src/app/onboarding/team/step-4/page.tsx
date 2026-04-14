import { redirect } from 'next/navigation';

export default function LegacyTeamStep4Redirect() {
  redirect('/onboarding/team?section=crm');
}
