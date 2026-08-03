import { redirect } from 'next/navigation';

/** Course hub , module library lives at `/library`. */
export default function CourseHubRedirectPage() {
  redirect('/library');
}
