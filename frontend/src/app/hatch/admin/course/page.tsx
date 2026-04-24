import { redirect } from 'next/navigation';

/** Legacy hub URL — module workspace lives at `/lab`. */
export default function CourseHubRedirectPage() {
  redirect('/lab');
}
