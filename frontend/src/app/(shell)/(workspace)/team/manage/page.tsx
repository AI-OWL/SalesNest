import { redirect } from 'next/navigation';

/** Legacy route — manage is a tab on `/team`. */
export default function TeamManageRedirectPage() {
  redirect('/team?tab=connections');
}
