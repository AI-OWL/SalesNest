import { redirect } from 'next/navigation';

/** Product dashboard lives at /home; /dashboard is a stable alias for links and CTAs. */
export default function DashboardAliasPage() {
  redirect('/home');
}
