'use client';

import { useRouter } from 'next/navigation';
import { ScreenFlowRenderer } from '@/features/hatch-course-rooms/screenFlow';
import { lessonUiTestFlow } from '@/features/hatch-course-rooms/screenFlow/lessonUiTestFlow';

export default function LessonUiTestPage() {
  const router = useRouter();

  return (
    <div className="fixed inset-0 z-[100] flex min-h-0 flex-col bg-[color:var(--bg)]">
      <ScreenFlowRenderer
        flow={lessonUiTestFlow}
        onBack={() => router.push('/library')}
        onCompleteModule={() => router.push('/library')}
        backLabel="Back to library"
        uiTestMode
      />
    </div>
  );
}
