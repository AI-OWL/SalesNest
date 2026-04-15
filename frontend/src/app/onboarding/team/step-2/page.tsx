import { redirect } from 'next/navigation';

export default function LegacyTeamStep2Redirect() {
  redirect('/onboarding/team?section=offer');
}
