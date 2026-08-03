import { redirect } from 'next/navigation';

/** Legacy URL from older builds , AI Practice lives at /ai-practice */
export default function TrainingPlaygroundRedirectPage() {
  redirect('/ai-practice');
}
