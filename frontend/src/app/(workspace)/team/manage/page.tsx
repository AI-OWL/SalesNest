import { redirect } from 'next/navigation';

/** Legacy route — workspace connections live under Call coaching. */
export default function TeamManageRedirectPage() {
  redirect('/home/call-insights?tab=connections');
}
