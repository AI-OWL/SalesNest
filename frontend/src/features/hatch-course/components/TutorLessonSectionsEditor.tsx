'use client';

import { Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HowWouldYouSayConfig } from '@/features/hatch-course-rooms/screenFlow/tutorShell/howWouldYouSay';
import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import { isTutorHowWouldYouSaySection } from '@/features/hatch-course/lib/lessonEditorRouting';
import {
  isExampleStyleSection,
  teachingSectionSubheading,
} from '@/features/hatch-course/lib/tutorSectionEditorShape';
import { HairlineField } from './HairlineField';
import { editorGhostBtnClass } from './adminEditorStyles';

type TutorLessonSectionsEditorProps = {
  sections: TutorReadSection[];
  onChange: (sections: TutorReadSection[]) => void;
  /** Same page the learner preview is showing (0-based). */
  previewPageIndex?: number;
  onPreviewPageIndexChange?: (index: number) => void;
};

function emptySection(index: number): TutorReadSection {
  return {
    id: `tutor-sec-${index}-${Date.now()}`,
    moments: [{ kind: 'point', text: '' }],
  };
}

function sectionBodyText(section: TutorReadSection): string {
  return (section.moments ?? [])
    .map((m) => String(m.text ?? '').trim())
    .filter(Boolean)
    .join('\n\n');
}

function applySectionBody(section: TutorReadSection, text: string): TutorReadSection {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ...section, moments: [{ kind: 'point', text: '' }] };
  }
  const chunks = trimmed.split(/\n\n+/).filter(Boolean);
  const moments = chunks.map((t) => ({ kind: 'point' as const, text: t }));
  return { ...section, moments };
}

function HowWouldYouSayFields({
  section,
  onChange,
}: {
  section: TutorReadSection;
  onChange: (next: TutorReadSection) => void;
}) {
  const cfg: HowWouldYouSayConfig =
    section.howWouldYouSay ?? {
      prompt: 'How would you respond?',
      scenario: '',
      scenarioLabel: 'Situation',
    };

  const patchConfig = (patch: Partial<HowWouldYouSayConfig>) => {
    onChange({
      ...section,
      howWouldYouSay: { ...cfg, ...patch },
    });
  };

  return (
    <div className="space-y-5">
      <HairlineField
        label="Checkpoint prompt"
        showLabel={false}
        variant="docTitle"
        value={cfg.prompt}
        onChange={(prompt) => patchConfig({ prompt })}
        placeholder=""
      />
      <HairlineField
        label="Scenario label"
        showLabel={false}
        variant="line"
        value={cfg.scenarioLabel}
        onChange={(scenarioLabel) => patchConfig({ scenarioLabel })}
        placeholder=""
      />
      <HairlineField
        label="Scenario"
        showLabel={false}
        variant="docBody"
        value={cfg.scenario}
        onChange={(scenario) => patchConfig({ scenario })}
        placeholder=""
        multiline
        rows={4}
      />
    </div>
  );
}

function SectionFields({
  section,
  onChange,
}: {
  section: TutorReadSection;
  onChange: (next: TutorReadSection) => void;
}) {
  const examplePage = isExampleStyleSection(section);
  const subheading = teachingSectionSubheading(section);
  const gb = section.goodBad ?? { good: '', bad: '' };

  const updateGoodBad = (field: 'good' | 'bad', value: string) => {
    const prev = section.goodBad;
    const good = field === 'good' ? value : (prev?.good ?? '');
    const bad = field === 'bad' ? value : (prev?.bad ?? '');
    onChange({
      ...section,
      goodBad: {
        good,
        bad: bad || undefined,
        goodWhy: prev?.goodWhy,
        badWhy: prev?.badWhy,
      },
    });
  };

  const updateSubheading = (heading: string) => {
    onChange({
      ...section,
      heading: heading.trim() ? heading.trim() : undefined,
    });
  };

  if (examplePage) {
    return (
      <div className="flex flex-col gap-6">
        <HairlineField
          label="Say this"
          showLabel={false}
          variant="docBody"
          value={gb.good ?? ''}
          onChange={(v) => updateGoodBad('good', v)}
          placeholder=""
          multiline
          rows={3}
        />
        <HairlineField
          label="Not this"
          showLabel={false}
          variant="docBody"
          value={gb.bad ?? ''}
          onChange={(v) => updateGoodBad('bad', v)}
          placeholder=""
          multiline
          rows={3}
        />
      </div>
    );
  }

  const showSubheading = Boolean(subheading);

  return (
    <div className="flex flex-col gap-5">
      {showSubheading ? (
        <HairlineField
          label="Subheading"
          showLabel={false}
          variant="docTitle"
          value={subheading}
          onChange={updateSubheading}
          placeholder=""
        />
      ) : null}
      <HairlineField
        label="Body"
        showLabel={false}
        variant="docBody"
        value={sectionBodyText(section)}
        onChange={(text) => onChange(applySectionBody(section, text))}
        placeholder=""
        multiline
        rows={6}
      />
      {section.goodBad?.good?.trim() || section.goodBad?.bad?.trim() ? (
        <div className="flex flex-col gap-6 border-t border-[color:var(--line)] pt-5">
          <HairlineField
            label="Say this"
            showLabel={false}
            variant="docBody"
            value={section.goodBad?.good ?? ''}
            onChange={(v) => updateGoodBad('good', v)}
            placeholder=""
            multiline
            rows={3}
          />
          <HairlineField
            label="Not this"
            showLabel={false}
            variant="docBody"
            value={section.goodBad?.bad ?? ''}
            onChange={(v) => updateGoodBad('bad', v)}
            placeholder=""
            multiline
            rows={3}
          />
        </div>
      ) : null}
    </div>
  );
}

export function TutorLessonSectionsEditor({
  sections,
  onChange,
  previewPageIndex = 0,
  onPreviewPageIndexChange,
}: TutorLessonSectionsEditorProps) {
  const pageCount = sections.length;
  const pageIndex = pageCount > 0 ? Math.min(Math.max(previewPageIndex, 0), pageCount - 1) : 0;

  const updateAt = (index: number, patch: Partial<TutorReadSection>) => {
    onChange(sections.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const removeAt = (index: number) => {
    if (sections.length <= 1) return;
    const next = sections.filter((_, i) => i !== index);
    onChange(next);
    const nextIndex = Math.min(index, next.length - 1);
    onPreviewPageIndexChange?.(nextIndex);
  };

  const addSection = () => {
    const next = [...sections, emptySection(sections.length)];
    onChange(next);
    onPreviewPageIndexChange?.(next.length - 1);
  };

  if (sections.length === 0) {
    return (
      <button type="button" onClick={() => onChange([emptySection(0)])} className={editorGhostBtnClass}>
        <Plus className="size-3.5" aria-hidden />
        Section
      </button>
    );
  }

  const section = sections[pageIndex]!;

  return (
    <div className="flex flex-col gap-4">
      {isTutorHowWouldYouSaySection(section) ? (
        <HowWouldYouSayFields section={section} onChange={(next) => updateAt(pageIndex, next)} />
      ) : (
        <SectionFields section={section} onChange={(next) => updateAt(pageIndex, next)} />
      )}

      {pageCount > 1 && !isTutorHowWouldYouSaySection(section) ? (
        <button
          type="button"
          onClick={() => removeAt(pageIndex)}
          className={cn(editorGhostBtnClass, 'self-start text-[color:var(--t3)]')}
        >
          <Trash2 className="size-3.5" aria-hidden />
          Remove section
        </button>
      ) : null}

      {!isTutorHowWouldYouSaySection(section) ? (
        <button type="button" onClick={addSection} className={cn(editorGhostBtnClass, 'self-start text-[color:var(--t3)]')}>
          <Plus className="size-3.5" aria-hidden />
          Section
        </button>
      ) : null}
    </div>
  );
}