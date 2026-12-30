import { redirect } from 'next/navigation';

/** Legacy route — connected accounts live under call insights. */
export default function TeamManageRedirectPage() {
  redirect('/home/call-insights?tab=connections');
}
