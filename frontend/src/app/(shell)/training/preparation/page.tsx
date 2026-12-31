import { redirect } from 'next/navigation';

/** This page only ever showed a sample scenario; real prep happens in the practice hub. */
export default function Page() {
  redirect('/training');
}
