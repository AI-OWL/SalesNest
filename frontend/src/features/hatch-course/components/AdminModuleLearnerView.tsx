/* eslint-disable react-hooks/rules-of-hooks */
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ModuleFlowConfig, Screen } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes';
import { adaptBlock } from '@/features/hatch-course-rooms/adapter';
import {
  ensureModuleAssessmentReportInFlow,
  ensureTutorWelcomeInFlow,
  isFirstCourseModule,
} from '@/features/hatch-course-rooms/screenFlow/useModuleFlow';
import { expandReadBlocksIntoLessons, parentBlockIdOfScreen } from '@/features/hatch-course-rooms/screenFlow/expandReadLessons';
import { isLessonVideoBlockType } from '@/features/hatch-course/lib/filterLessonVideoBlocks';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';
import { pickEditorModule } from '@/lib/hatch/pickEditorModule';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { AdminScreenFlowRenderer } from './AdminScreenFlowRenderer';

interface AdminModuleLearnerViewProps {
  moduleId: string;
  courseId: string;
  /** Render inside admin module page (non-fullscreen shell). */
  embedded?: boolean;
  /** When embedded, top "back" returns to editor instead of leaving the course. */
  onExitLearnerView?: () => void;
}

/**
 * AdminModuleLearnerView
 *
 * Renders the current module using the same screen-based learner experience
 * inside the admin editor, and exposes lightweight editing controls for the
 * currently active screen (intro + read) so admins have concrete editing tools
 * in the same context.
 */
export function AdminModuleLearnerView({
  moduleId,
  courseId,
  embedded = false,
  onExitLearnerView,
}: AdminModuleLearnerViewProps) {
  const router = useRouter();
  const { course, currentModule, updateContentBlock, saving } = useHatchCourseStore();

  const moduleData = pickEditorModule(course?.modules, currentModule, moduleId);

  const [activeScreen, setActiveScreen] = useState<Screen | undefined>(undefined);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  const flow: ModuleFlowConfig | null = useMemo(() => {
    if (!moduleData) return null;
    const screens = expandReadBlocksIntoLessons(
      ensureTutorWelcomeInFlow(
        ensureModuleAssessmentReportInFlow(
          [...(moduleData.content_blocks ?? [])]
            .filter((cb) => !isLessonVideoBlockType(cb.block_type))
            .sort((a, b) => a.order_index - b.order_index)
            .map((cb) =>
              adaptBlock({
                id: cb.id,
                block_type: cb.block_type,
                order_index: cb.order_index,
                title: null,
                content: cb.content ?? {},
              }),
            ),
          moduleData.title,
        ),
        moduleData.title,
        { isFirstModule: isFirstCourseModule(moduleData.order_index) },
      ),
    );

    return {
      moduleId: moduleData.id,
      screens,
    };
  }, [moduleData]);

  // Sync local editing fields when the active screen changes
  useEffect(() => {
    if (!activeScreen) return;
    if (activeScreen.type === 'intro') {
      setEditTitle(activeScreen.payload.title ?? '');
      setEditBody(activeScreen.payload.body ?? '');
    } else if (activeScreen.type === 'read') {
      const firstBlock = activeScreen.payload.blocks?.[0];
      setEditTitle(activeScreen.payload.title ?? '');
      setEditBody(
        firstBlock && firstBlock.type === 'paragraph' && typeof firstBlock.content === 'string'
          ? firstBlock.content
          : '',
      );
    } else {
      setEditTitle('');
      setEditBody('');
    }
  }, [activeScreen]);

  const handleSaveForActiveScreen = async () => {
    if (!moduleData || !activeScreen) return;
    const blockId = parentBlockIdOfScreen(activeScreen) ?? activeScreen.id;
    const block = moduleData.content_blocks.find((b: ContentBlock) => b.id === blockId);
    if (!block) return;

    const originalContent = (block.content ?? {}) as Record<string, any>;
    let content: Record<string, any> = { ...originalContent };

    if (activeScreen.type === 'intro') {
      content = {
        ...content,
        title: editTitle || 'Introduction',
        body: editBody,
      };
    } else if (activeScreen.type === 'read') {
      const blocks = Array.isArray(originalContent.blocks)
        ? [...originalContent.blocks]
        : [];
      const first = (blocks[0] ?? {}) as Record<string, any>;
      const updatedFirst = {
        ...first,
        type: 'paragraph',
        content: editBody,
      };
      const nextBlocks = [updatedFirst, ...blocks.slice(1)];

      content = {
        ...content,
        title: editTitle || 'Read',
        blocks: nextBlocks,
      };
    } else {
      return;
    }

    await updateContentBlock(moduleId, block.id, { content });
  };

  if (!moduleData || !flow || flow.screens.length === 0) {
    return (
      <div
        className={cn(
          'flex min-h-[280px] flex-col gap-3',
          embedded && 'min-h-0 flex-1',
        )}
      >
        {embedded && (
          <div className="shrink-0 rounded-xl border border-border/50 bg-muted/30 px-3 py-2.5 text-center sm:text-left">
            <p className="text-xs leading-snug text-foreground">
              <span className="font-semibold">Learner preview</span>
              <span className="text-muted-foreground">
                {' '}
                — Add blocks in <span className="font-medium text-foreground">Editor</span> to build the lesson
                flow.
              </span>
            </p>
          </div>
        )}
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border bg-card/40 px-4 text-center text-sm text-muted-foreground">
          This module has no blocks yet. Switch to Editor and use Add block to get started.
        </div>
      </div>
    );
  }

  const showSimpleEditor =
    !embedded &&
    activeScreen &&
    (activeScreen.type === 'intro' || activeScreen.type === 'read');

  const handleFlowBack = () => {
    if (embedded && onExitLearnerView) {
      onExitLearnerView();
      return;
    }
    router.push('/library');
  };

  return (
    <div
      className={cn(
        embedded
          ? 'flex min-h-0 min-w-0 flex-1 flex-col'
          : 'overflow-hidden rounded-2xl border border-border bg-background shadow-soft',
      )}
    >
      {embedded && (
        <div className="mb-3 shrink-0 rounded-xl border border-border/50 bg-muted/30 px-3 py-2.5 text-center sm:text-left">
          <p className="text-xs leading-snug text-foreground">
            <span className="font-semibold">Learner preview</span>
            <span className="text-muted-foreground">
              {' '}
              — You&apos;re seeing the rep experience. Switch to{' '}
              <span className="font-medium text-foreground">Editor</span> in the header to add, reorder, or edit
              blocks.
            </span>
          </p>
        </div>
      )}
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', embedded && 'rounded-xl')}>
      <AdminScreenFlowRenderer
        flow={flow}
        onBack={handleFlowBack}
        onCompleteModule={() => {
          // Admin preview: no-op
        }}
        onActiveScreenChange={(screen) => setActiveScreen(screen)}
        embedded={embedded}
        embeddedBackLabel="Back to editor"
      />
      </div>

      {showSimpleEditor && (
        <div className="border-t border-border bg-card/60 px-5 py-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground tracking-tight">
              Edit this {activeScreen?.type === 'intro' ? 'intro' : 'read'} screen
            </p>
            <p className="text-[11px] text-muted-foreground">
              Changes save back to the underlying content block.
            </p>
          </div>
          <div className="space-y-2">
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Title"
              className="text-sm"
            />
            <textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              placeholder={activeScreen?.type === 'intro' ? 'Intro body' : 'Read body'}
              rows={4}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveForActiveScreen}
              disabled={saving}
              className="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


