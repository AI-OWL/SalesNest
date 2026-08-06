/**
 * Private sandbox route — NOT part of real Hatch course navigation.
 * Open at /mockcourse. Content is 100% local mock data.
 */

import { LessonVoiceSandbox } from '@/features/lesson-voice-sandbox/LessonVoiceSandbox';

export const metadata = {
  title: 'SANDBOX — Lesson voice playground',
  robots: { index: false, follow: false },
};

export default function MockCourseSandboxPage() {
  return <LessonVoiceSandbox />;
}
