'use client';

import type { IntroEditorModel } from '@/features/hatch-course/lib/introEditorModel';
import { HairlineField } from './HairlineField';
import { EditorSaveRow } from './EditorSaveRow';
import { docTitleInputClass } from './adminEditorStyles';
import { cn } from '@/lib/utils';

type IntroBlockEditorProps = {
  model: IntroEditorModel;
  onChange: (model: IntroEditorModel) => void;
  moduleDisplayTitle?: string | null;
  saving: boolean;
  saved: boolean;
  onSave: () => void;
};

export function IntroBlockEditor({
  model,
  onChange,
  moduleDisplayTitle,
  saving,
  saved,
  onSave,
}: IntroBlockEditorProps) {
  const moduleHeading = (moduleDisplayTitle ?? '').trim();

  return (
    <div className="flex min-h-full flex-1 w-full flex-col gap-5">
      <HairlineField
        label="Eyebrow"
        showLabel={false}
        variant="line"
        value={model.floorLabel}
        onChange={(floorLabel) => onChange({ ...model, floorLabel })}
        placeholder="Module overview"
      />

      {moduleHeading ? (
        <p className={cn(docTitleInputClass, 'pointer-events-none cursor-default')}>{moduleHeading}</p>
      ) : (
        <HairlineField
          label="Title"
          variant="docTitle"
          showLabel={false}
          value={model.contentTitle}
          onChange={(contentTitle) => onChange({ ...model, contentTitle })}
          placeholder="Title"
        />
      )}

      <div className="flex flex-col gap-2">
        {model.pathSteps.map((step, i) => (
          <HairlineField
            key={i}
            label={`Step ${i + 1}`}
            showLabel={false}
            variant="line"
            value={step}
            onChange={(text) => {
              const pathSteps = [...model.pathSteps] as IntroEditorModel['pathSteps'];
              pathSteps[i] = text;
              onChange({ ...model, pathSteps });
            }}
            placeholder={`${i + 1}.`}
          />
        ))}
      </div>

      <HairlineField
        label="Footer"
        showLabel={false}
        variant="line"
        value={model.rewardText}
        onChange={(rewardText) => onChange({ ...model, rewardText })}
        placeholder="Footer"
      />

      <EditorSaveRow saving={saving} saved={saved} onSave={onSave} minimal />
    </div>
  );
}