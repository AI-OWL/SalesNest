'use client';

import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import type { PostReadCheck } from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointQuestionContract';
import type { CompanyExampleCard } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes';
import { HairlineField } from './HairlineField';
import { TutorLessonSectionsEditor } from './TutorLessonSectionsEditor';
import { ReadMomentsEditor } from './ReadMomentsEditor';
import { ExampleCardsEditor } from './ExampleCardsEditor';
import { PostReadCheckEditor } from './PostReadCheckEditor';
import { EditorSaveRow } from './EditorSaveRow';
import { editorGhostBtnClass } from './adminEditorStyles';

type ReadBlockEditorProps = {
  title: string;
  onTitleChange: (v: string) => void;
  eyebrow: string;
  onEyebrowChange: (v: string) => void;
  showEyebrow: boolean;
  mode: 'pages' | 'moments' | 'cards' | 'body';
  tutorSections: TutorReadSection[];
  onTutorSectionsChange: (s: TutorReadSection[]) => void;
  readMoments: import('@/features/hatch-course-rooms/screenFlow/standardReadTypes').StandardReadMoment[];
  onReadMomentsChange: (m: ReadBlockEditorProps['readMoments']) => void;
  exampleCards: CompanyExampleCard[];
  onExampleCardsChange: (c: CompanyExampleCard[]) => void;
  readBody: string;
  onReadBodyChange: (v: string) => void;
  onPromoteBodyToPages: () => void;
  postReadCheck: PostReadCheck | null;
  onPostReadCheckChange: (v: PostReadCheck | null) => void;
  saving: boolean;
  saved: boolean;
  onSave: () => void;
  readPreviewPageIndex?: number;
  onReadPreviewPageIndexChange?: (index: number) => void;
};

export function ReadBlockEditor({
  title,
  onTitleChange,
  eyebrow,
  onEyebrowChange,
  showEyebrow,
  mode,
  tutorSections,
  onTutorSectionsChange,
  readMoments,
  onReadMomentsChange,
  exampleCards,
  onExampleCardsChange,
  readBody,
  onReadBodyChange,
  onPromoteBodyToPages,
  postReadCheck,
  onPostReadCheckChange,
  saving,
  saved,
  onSave,
  readPreviewPageIndex = 0,
  onReadPreviewPageIndexChange,
}: ReadBlockEditorProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col gap-5">
      <HairlineField
        label="Title"
        variant="docTitle"
        showLabel={false}
        value={title}
        onChange={onTitleChange}
        placeholder=""
      />

      {showEyebrow ? (
        <HairlineField
          label="Section"
          showLabel={false}
          variant="line"
          value={eyebrow}
          onChange={onEyebrowChange}
          placeholder=""
        />
      ) : null}

      {mode === 'pages' ? (
        <TutorLessonSectionsEditor
          sections={tutorSections}
          onChange={onTutorSectionsChange}
          previewPageIndex={readPreviewPageIndex}
          onPreviewPageIndexChange={onReadPreviewPageIndexChange}
        />
      ) : null}

      {mode === 'moments' ? (
        <ReadMomentsEditor moments={readMoments} onChange={onReadMomentsChange} />
      ) : null}

      {mode === 'cards' ? (
        <ExampleCardsEditor cards={exampleCards} onChange={onExampleCardsChange} />
      ) : null}

      {mode === 'body' ? (
        <div className="space-y-4">
          <HairlineField
            label="Body"
            variant="docBody"
            showLabel={false}
            value={readBody}
            onChange={onReadBodyChange}
            placeholder="Write…"
            multiline
            rows={10}
          />
          <button type="button" className={editorGhostBtnClass} onClick={onPromoteBodyToPages}>
            Pages
          </button>
        </div>
      ) : null}

      {postReadCheck != null ? (
        <PostReadCheckEditor
          value={postReadCheck}
          onChange={onPostReadCheckChange}
          saving={saving}
          saved={saved}
          onSave={onSave}
          hideSaveRow
        />
      ) : null}

      <EditorSaveRow saving={saving} saved={saved} onSave={onSave} minimal />
    </div>
  );
}