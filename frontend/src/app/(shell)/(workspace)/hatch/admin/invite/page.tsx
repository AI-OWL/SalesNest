import { redirect } from 'next/navigation';

type Props = {
  searchParams?: { email?: string };
};

/** Legacy Hatch invite URL , go straight to the team invite workspace. */
export default function HatchAdminInviteRedirectPage({ searchParams }: Props) {
  const email = searchParams?.email?.trim();
  if (email) {
    redirect(`/team/invite?email=${encodeURIComponent(email.toLowerCase())}`);
  }
  redirect('/team/invite');
}
