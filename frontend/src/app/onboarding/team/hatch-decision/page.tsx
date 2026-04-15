import { redirect } from 'next/navigation';

export default function LegacyHatchDecisionRedirect() {
  redirect('/onboarding/team?section=hatch');
}
