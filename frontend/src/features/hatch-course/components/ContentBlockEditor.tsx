'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { normalizeBlockContentForEditor } from '@/features/hatch-course-rooms/adapter';
import { isCheckpointBlockType } from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointTypes';
import type { StandardReadMoment, StandardReadMomentKind } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes';
import type { CompanyExampleCard } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes';
import { ExampleCardsEditor } from './ExampleCardsEditor';
import { JsonContentEditor } from './JsonContentEditor';
import { CheckpointBlockForm } from './CheckpointBlockForm';
import { PostReadCheckEditor } from './PostReadCheckEditor';
import type { PostReadCheck } from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointQuestionContract';
import { isValidPostReadCheck } from '@/features/hatch-course-rooms/screenFlow/checkpoints/postReadCheck';
import { SoWhatBlockForm } from './SoWhatBlockForm';
import { AdminLearnerStepPreview, isLearnerPreviewOnlyBlock } from './AdminLearnerStepPreview';
import { ReadMomentsEditor } from './ReadMomentsEditor';
import { EditorField } from './EditorField';
import { HairlineField } from './HairlineField';
import { BulletListEditor } from './BulletListEditor';
import { EditorSaveRow } from './EditorSaveRow';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';
import { editorFieldLabel, editorInputClass, editorTextareaClass, editorNestedCardClass, editorDashedAddBtnClass } from './adminEditorStyles';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';
import {
  ArenaCallForm,
  ArenaIntroForm,
  ArenaMentorForm,
  ConversationMixForm,
  IcebergDigForm,
  PersonalityJukeboxForm,
  PushOrPauseForm,
  SituationBriefForm,
  WireTapForm,
  canUseCatalogStructuredForm,
  isCatalogStructuredFormType,
} from './catalogForms';

const BLOCK_TYPE_LABELS: Record<string, string> = {
  intro: 'Introduction',
  read: 'Read',
  quiz: 'Quiz',
  complete: 'Complete',
  activity_so_what: 'So What',
  activity_pitch_judge: 'Pitch Judge',
  activity_signal_decoder: 'Signal Decoder',
  activity_call_kill: 'Call Kill',
  activity_objection_autopsy: 'Objection Autopsy',
  activity_qualification_funnel: 'Qualification Funnel',
  activity_linkedin_autopsy: 'LinkedIn Autopsy',
  activity_personality_jukebox: 'Personality Jukebox',
  activity_iceberg_dig: 'Iceberg Dig',
  activity_push_or_pause: 'Push or Pause',
  activity_wire_tap: 'Wire Tap',
  activity_conversation_mix: 'Conversation Mix',
  arena_intro: 'Arena Intro',
  situation_brief: 'Situation Brief',
  situation_brief_2: 'Situation Brief 2',
  arena_call: 'Arena Call',
  arena_mentor: 'Arena Mentor',
  module_assessment: 'Module assessment',
  module_assessment_report: 'Mentor debrief',
  read_personality_types: 'Read (personality types)',
  note_icp_verify: 'ICP checkpoint',
  note_personality_adapt: 'Personality mindset',
  checkpoint_fill_blank: 'Fill in the blank',
  checkpoint_traffic_light: 'Traffic light',
  checkpoint_predict_reveal: 'Predict then reveal',
  checkpoint_tune_the_line: 'Tune the line',
  checkpoint_build_response: 'Build the response',
  checkpoint_circle_category: 'Circle the category',
  checkpoint_rank_priority: 'Rank by priority',
  checkpoint_mcq: 'Multiple choice',
  checkpoint_true_false: 'True or false',
  checkpoint_type_answer: 'Type the answer',
};

const fieldLabelClass = editorFieldLabel;

const inputClass = editorInputClass;

const textareaClass = editorTextareaClass;

function getString(obj: Record<string, unknown>, key: string, fallback = ''): string {
  const v = obj[key];
  return typeof v === 'string' ? v : fallback;
}

function getArray(obj: Record<string, unknown>, key: string): unknown[] {
  const v = obj[key];
  return Array.isArray(v) ? v : [];
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function readBodyFromContent(content: Record<string, unknown>): string {
  const blocks = getArray(content, 'blocks');
  const first = (blocks[0] ?? {}) as Record<string, unknown>;
  const fromBlocks = getString(first, 'content');
  if (fromBlocks.trim()) return fromBlocks;

  const moments = getArray(content, 'moments');
  if (moments.length > 0) {
    return moments
      .map((m) => {
        if (!m || typeof m !== 'object') return '';
        const rec = m as Record<string, unknown>;
        const label = getString(rec, 'label');
        const text = getString(rec, 'text');
        if (!text.trim()) return '';
        return label.trim() ? `${label.trim()}: ${text}` : text;
      })
      .filter(Boolean)
      .join('\n\n');
  }

  const cards = getArray(content, 'cards');
  if (cards.length > 0) {
    return cards
      .map((c) => {
        if (!c || typeof c !== 'object') return '';
        const rec = c as Record<string, unknown>;
        const heading = getString(rec, 'heading') || getString(rec, 'title');
        const body = getString(rec, 'body') || getString(rec, 'text');
        if (!body.trim()) return heading;
        return heading.trim() ? `${heading.trim()}\n${body}` : body;
      })
      .filter(Boolean)
      .join('\n\n');
  }

  return getString(content, 'body');
}

function isReadLikeBlockType(blockType: string): boolean {
  return blockType === 'read' || blockType === 'read_personality_types' || blockType.startsWith('read_');
}

function parseMomentsFromContent(content: Record<string, unknown>): StandardReadMoment[] {
  return getArray(content, 'moments')
    .filter((m) => m && typeof m === 'object')
    .map((m) => {
      const rec = m as Record<string, unknown>;
      const kindRaw = rec.kind;
      const kind: StandardReadMomentKind =
        kindRaw === 'quote' || kindRaw === 'avoid' ? kindRaw : 'point';
      return {
        kind,
        label: typeof rec.label === 'string' ? rec.label : undefined,
        text: typeof rec.text === 'string' ? rec.text : '',
        caption: typeof rec.caption === 'string' ? rec.caption : undefined,
      };
    });
}

function parseCardsFromContent(content: Record<string, unknown>): CompanyExampleCard[] {
  return getArray(content, 'cards')
    .filter((c) => c && typeof c === 'object')
    .map((c) => {
      const rec = c as Record<string, unknown>;
      return {
        topic: typeof rec.topic === 'string' ? rec.topic : undefined,
        prospectQuestion: typeof rec.prospectQuestion === 'string' ? rec.prospectQuestion : '',
        goodResponse: typeof rec.goodResponse === 'string' ? rec.goodResponse : '',
        goodWhyItems: getArray(rec, 'goodWhyItems').filter((x) => typeof x === 'string') as string[],
        badResponse: typeof rec.badResponse === 'string' ? rec.badResponse : '',
        badWhyItems: getArray(rec, 'badWhyItems').filter((x) => typeof x === 'string') as string[],
      };
    })
    .filter(
      (c) =>
        Boolean(c.topic?.trim()) ||
        Boolean(c.prospectQuestion.trim()) ||
        Boolean(c.goodResponse.trim()) ||
        Boolean(c.badResponse.trim()),
    );
}

function cardsLookLikeCompanyExamples(content: Record<string, unknown>): boolean {
  return getArray(content, 'cards').some((c) => {
    if (!c || typeof c !== 'object') return false;
    const rec = c as Record<string, unknown>;
    return Boolean(
      (typeof rec.prospectQuestion === 'string' && rec.prospectQuestion.trim()) ||
        (typeof rec.goodResponse === 'string' && rec.goodResponse.trim()) ||
        (typeof rec.badResponse === 'string' && rec.badResponse.trim()) ||
        (typeof rec.topic === 'string' &&
          rec.topic.trim() &&
          !(typeof rec.text === 'string' && rec.text.trim()) &&
          !(typeof rec.body === 'string' && rec.body.trim())),
    );
  });
}

interface ContentBlockEditorProps {
  block: ContentBlock;
  moduleId: string;
  courseId: string;
  /** Live draft for Overleaf-style preview pane. */
  onDraftChange?: (content: Record<string, unknown>) => void;
  /** Reports whether the local form differs from the persisted block content. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Fires when the user focuses an editable field (opens style notepad). */
  onEditorFocus?: () => void;
  /** Called after a save attempt finishes. */
  onSaved?: (ok: boolean) => void;
}

export function ContentBlockEditor({
  block,
  moduleId,
  courseId: _courseId,
  onDraftChange,
  onDirtyChange,
  onEditorFocus,
  onSaved,
}: ContentBlockEditorProps) {
  const { updateContentBlock, saving } = useHatchCourseStore();
  const [saved, setSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockType = (block as { block_type: string }).block_type;
  const blockContent = useMemo(
    () => normalizeBlockContentForEditor(blockType, block.content),
    [blockType, block.content],
  );

  const [introTitle, setIntroTitle] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'title')
  );
  const [introBody, setIntroBody] = useState(() => {
    const c = blockContent as Record<string, unknown>;
    return getString(c, 'body') || getString(c, 'subtitle');
  });
  const [introBullets, setIntroBullets] = useState<string[]>(() => {
    const c = blockContent as Record<string, unknown>;
    const fromBullets = getArray(c, 'whatYoullDo')
      .map((b) => (typeof b === 'string' ? b : ''))
      .filter(Boolean);
    if (fromBullets.length > 0) return fromBullets;
    return getArray(c, 'objectives')
      .map((o) => {
        if (typeof o === 'string') return o;
        if (o && typeof o === 'object') return getString(o as Record<string, unknown>, 'text');
        return '';
      })
      .filter(Boolean);
  });

  const [readTitle, setReadTitle] = useState(() => getString(blockContent, 'title'));
  const [readEyebrow, setReadEyebrow] = useState(() => getString(blockContent, 'eyebrow'));
  const [readBody, setReadBody] = useState(() => readBodyFromContent(blockContent));
  const [readMoments, setReadMoments] = useState<StandardReadMoment[]>(() => parseMomentsFromContent(blockContent));
  const [exampleCards, setExampleCards] = useState<CompanyExampleCard[]>(() => parseCardsFromContent(blockContent));
  const [postReadCheck, setPostReadCheck] = useState<PostReadCheck | null>(() => {
    const raw = (blockContent as Record<string, unknown>).postReadCheck;
    return isValidPostReadCheck(raw) ? raw : null;
  });
  const usesMomentsEditor = readMoments.length > 0 || getArray(blockContent, 'moments').length > 0;
  const usesCardsEditor =
    cardsLookLikeCompanyExamples(blockContent) ||
    exampleCards.some(
      (c) =>
        Boolean(c.topic?.trim()) ||
        Boolean(c.prospectQuestion.trim()) ||
        Boolean(c.goodResponse.trim()) ||
        Boolean(c.badResponse.trim()),
    );

  const [quizQuestion, setQuizQuestion] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'question')
  );
  const [quizOptions, setQuizOptions] = useState<string[]>(() => {
    const opts = getArray(blockContent as Record<string, unknown>, 'options');
    const normalized = opts.map((o) => (typeof o === 'string' ? o : '')).slice(0, 4);
    while (normalized.length < 4) normalized.push('');
    return normalized;
  });
  const [quizCorrectIndex, setQuizCorrectIndex] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['correctIndex'];
    return typeof v === 'number' && v >= 0 && v < 4 ? v : 0;
  });
  const [quizFeedbackRight, setQuizFeedbackRight] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'feedbackRight')
  );
  const [quizFeedbackWrong, setQuizFeedbackWrong] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'feedbackWrong')
  );

  // activity_signal_decoder
  const [decoderSignalsText, setDecoderSignalsText] = useState(() => {
    const signals = getArray(blockContent as Record<string, unknown>, 'signals')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean);
    return signals.join('\n');
  });
  const [decoderMeaningsText, setDecoderMeaningsText] = useState(() => {
    const meanings = getArray(blockContent as Record<string, unknown>, 'meanings')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean);
    return meanings.join('\n');
  });
  const [decoderMapping, setDecoderMapping] = useState<number[]>(() => {
    // pairs: [[signalIndex, meaningIndex], ...]
    const pairs = getArray(blockContent as Record<string, unknown>, 'pairs') as unknown[];
    const out: number[] = [];
    for (const p of pairs) {
      if (Array.isArray(p) && p.length === 2) {
        const si = typeof p[0] === 'number' ? p[0] : -1;
        const mi = typeof p[1] === 'number' ? p[1] : -1;
        if (si >= 0 && mi >= 0) out[si] = mi;
      }
    }
    return out;
  });

  // activity_linkedin_autopsy
  type LinkedInSection = { title: string; content: string; isSignal: boolean };
  const [liName, setLiName] = useState(() => getString(blockContent as Record<string, unknown>, 'profileName'));
  const [liHeadline, setLiHeadline] = useState(() => getString(blockContent as Record<string, unknown>, 'profileHeadline'));
  const [liSections, setLiSections] = useState<LinkedInSection[]>(() => {
    const sectionsRaw = getArray(blockContent as Record<string, unknown>, 'profileSections') as unknown[];
    const signalIdx = new Set(
      getArray(blockContent as Record<string, unknown>, 'signalIndices')
        .map((n) => (typeof n === 'number' ? n : -1))
        .filter((n) => n >= 0)
    );
    const sections = sectionsRaw
      .map((s, idx) => {
        const sec = (s ?? {}) as Record<string, unknown>;
        return {
          title: getString(sec, 'title'),
          content: getString(sec, 'content'),
          isSignal: signalIdx.has(idx),
        };
      })
      .filter((s) => s.title || s.content);
    return sections.length > 0
      ? sections
      : [
          { title: 'Headline', content: '', isSignal: false },
          { title: 'About', content: '', isSignal: false },
        ];
  });

  // activity_pitch_judge
  type PitchItem = { text: string; isStrong: boolean; feedback?: string; tag?: string };
  const [pitches, setPitches] = useState<PitchItem[]>(() => {
    const raw = getArray(blockContent as Record<string, unknown>, 'pitches') as unknown[];
    const withNulls = raw.map((p) => {
      const obj = (p ?? {}) as Record<string, unknown>;
      const text = getString(obj, 'text') || getString(obj, 'quote') || getString(obj, 'pitch');
      if (!text) return null;
      return {
        text,
        isStrong: Boolean(obj['isStrong'] ?? obj['strong'] ?? obj['is_strong'] ?? obj['correct']),
        feedback: getString(obj, 'feedback'),
        tag: getString(obj, 'tag'),
      } as PitchItem;
    });
    const mapped = withNulls.filter((p): p is PitchItem => p != null);
    return mapped.length ? mapped : [{ text: '', isStrong: true }];
  });

  // activity_call_kill
  const [callKillSuccessMessage, setCallKillSuccessMessage] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'successMessage'),
  );

  // activity_objection_autopsy (Call analysis)
  type AutopsyLine = {
    speaker: 'rep' | 'prospect';
    text: string;
    timestamp: string;
  };
  const [autopsyLines, setAutopsyLines] = useState<AutopsyLine[]>(() => {
    const transcript = getArray(blockContent as Record<string, unknown>, 'transcript');
    const parsed = transcript
      .map((line) => {
        if (typeof line === 'string') {
          const rep = line.match(/^Rep:\s*(.+)$/i);
          if (rep) return { speaker: 'rep' as const, text: rep[1].trim(), timestamp: '' };
          const prospect = line.match(/^Prospect:\s*(.+)$/i);
          if (prospect) {
            return { speaker: 'prospect' as const, text: prospect[1].trim(), timestamp: '' };
          }
          return { speaker: 'prospect' as const, text: line.trim(), timestamp: '' };
        }
        if (line && typeof line === 'object') {
          const obj = line as Record<string, unknown>;
          return {
            speaker: getString(obj, 'speaker') === 'rep' ? ('rep' as const) : ('prospect' as const),
            text: getString(obj, 'text'),
            timestamp: getString(obj, 'timestamp'),
          };
        }
        return null;
      })
      .filter((l): l is AutopsyLine => l != null && (l.text.trim().length > 0 || l.timestamp.trim().length > 0));
    return parsed.length
      ? parsed
      : [{ speaker: 'prospect', text: '', timestamp: '' }];
  });
  const [autopsyKillerIndex, setAutopsyKillerIndex] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['killerLineIndex'];
    return typeof v === 'number' ? v : 0;
  });
  const [autopsyCaseLabel, setAutopsyCaseLabel] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'caseLabel'),
  );
  const [autopsyFinding, setAutopsyFinding] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['verdict'];
    if (v && typeof v === 'object') return getString(v as Record<string, unknown>, 'finding');
    return '';
  });
  const [autopsyFix, setAutopsyFix] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['verdict'];
    if (v && typeof v === 'object') return getString(v as Record<string, unknown>, 'fix');
    if (typeof v === 'string') return v;
    return '';
  });

  // activity_qualification_funnel
  type QfProspect = {
    displayName: string;
    painOrGoal: string;
    styleCue: string;
    personalStake: string;
    correctVerdict: 'qualify' | 'disqualify';
    hint?: string;
  };
  const [qfInstruction, setQfInstruction] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'instruction'),
  );
  const [qfInitialScore, setQfInitialScore] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['initialScore'];
    return typeof v === 'number' ? v : 0;
  });
  const [qfProspects, setQfProspects] = useState<QfProspect[]>(() => {
    const raw = getArray(blockContent as Record<string, unknown>, 'prospects') as unknown[];
    const withNulls = raw.map((p) => {
      const obj = (p ?? {}) as Record<string, unknown>;
      const displayName = getString(obj, 'displayName');
      const painOrGoal = getString(obj, 'painOrGoal');
      const styleCue = getString(obj, 'styleCue');
      const personalStake = getString(obj, 'personalStake');
      const legacyRow =
        !painOrGoal && !styleCue && !personalStake
          ? {
              painOrGoal: getString(obj, 'companySize'),
              styleCue: getString(obj, 'techStack'),
              personalStake: getString(obj, 'teamStructure'),
            }
          : { painOrGoal, styleCue, personalStake };
      if (!displayName && !legacyRow.painOrGoal && !legacyRow.styleCue && !legacyRow.personalStake) return null;
      return {
        displayName,
        painOrGoal: legacyRow.painOrGoal,
        styleCue: legacyRow.styleCue,
        personalStake: legacyRow.personalStake,
        correctVerdict: (getString(obj, 'correctVerdict') === 'disqualify' ? 'disqualify' : 'qualify') as 'qualify' | 'disqualify',
        hint: getString(obj, 'hint') || undefined,
      } as QfProspect;
    });
    const mapped = withNulls.filter((p): p is QfProspect => p != null);
    return mapped.length
      ? mapped
      : [{ displayName: '', painOrGoal: '', styleCue: '', personalStake: '', correctVerdict: 'qualify' as const }];
  });

  // note_icp_verify
  type IcpFieldRow = { label: string; placeholder: string };
  const [icpPromptText, setIcpPromptText] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'promptText'),
  );
  const [icpFields, setIcpFields] = useState<IcpFieldRow[]>(() => {
    const raw = getArray(blockContent as Record<string, unknown>, 'fields') as unknown[];
    const rows = raw.map((f) => {
      const o = (f ?? {}) as Record<string, unknown>;
      return { label: getString(o, 'label'), placeholder: getString(o, 'placeholder') };
    });
    return rows.length ? rows : [{ label: '', placeholder: '' }];
  });

  // note_personality_adapt
  const [persAdaptPrompt, setPersAdaptPrompt] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'promptText'),
  );
  const [persAdaptTypesText, setPersAdaptTypesText] = useState(() => {
    const arr = getArray(blockContent as Record<string, unknown>, 'personalityTypes')
      .map((t) => (typeof t === 'string' ? t : ''))
      .filter(Boolean);
    return arr.length ? arr.join('\n') : '';
  });

  const hasCatalogForm =
    isCatalogStructuredFormType(blockType) &&
    canUseCatalogStructuredForm(blockType, blockContent as Record<string, unknown>);

  const hasFormSupport = useMemo(
    () =>
      blockType === 'intro' ||
      isReadLikeBlockType(blockType) ||
      blockType === 'quiz' ||
      blockType === 'activity_signal_decoder' ||
      blockType === 'activity_linkedin_autopsy' ||
      blockType === 'activity_so_what' ||
      blockType === 'activity_pitch_judge' ||
      blockType === 'activity_call_kill' ||
      blockType === 'activity_objection_autopsy' ||
      blockType === 'activity_qualification_funnel' ||
      blockType === 'note_icp_verify' ||
      blockType === 'note_personality_adapt' ||
      isCheckpointBlockType(blockType) ||
      hasCatalogForm,
    [blockType, hasCatalogForm]
  );

  const buildDraftContent = useCallback((): Record<string, unknown> => {
    let content: Record<string, unknown> = { ...(blockContent as Record<string, unknown>) };

    if (blockType === 'intro') {
      content = {
        ...content,
        title: introTitle || 'Introduction',
        body: introBody,
        whatYoullDo: introBullets.filter((b) => b.trim().length > 0),
      };
    } else if (isReadLikeBlockType(blockType)) {
      if (usesMomentsEditor || readMoments.length > 0) {
        content = {
          ...content,
          title: readTitle || getString(content, 'title') || 'Read',
          ...(readEyebrow.trim() ? { eyebrow: readEyebrow.trim() } : {}),
          moments: readMoments.filter((m) => m.text.trim()),
        };
      } else if (usesCardsEditor || exampleCards.length > 0) {
        const filteredCards = exampleCards.filter(
          (c) => c.prospectQuestion.trim() || c.goodResponse.trim() || c.badResponse.trim(),
        );
        const originalCards = getArray(content, 'cards');
        content = {
          ...content,
          title: readTitle || getString(content, 'title') || 'Read',
          // Prefer structured company-example edits; otherwise keep generator {title,text} cards.
          cards: filteredCards.length > 0 ? filteredCards : originalCards,
        };
      } else {
        const preservedCards = getArray(content, 'cards');
        content = {
          ...content,
          title: readTitle || 'Read',
          ...(preservedCards.length
            ? { cards: preservedCards }
            : {
                blocks: [
                  {
                    type: 'paragraph',
                    content: readBody,
                  },
                ],
              }),
        };
      }
      if (postReadCheck && isValidPostReadCheck(postReadCheck)) {
        content = { ...content, postReadCheck };
      } else if ('postReadCheck' in content) {
        // Keep prior invalid draft out of silent drops only when still present on block;
        // clearing uses explicit editor Load placeholder / edits.
        delete content.postReadCheck;
      }
    } else if (blockType === 'quiz') {
      content = {
        ...content,
        question: quizQuestion,
        options: quizOptions,
        correctIndex: quizCorrectIndex,
        feedbackRight: quizFeedbackRight,
        feedbackWrong: quizFeedbackWrong,
      };
    } else if (blockType === 'activity_signal_decoder') {
      const signals = decoderSignalsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const meanings = decoderMeaningsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const pairs: number[][] = [];
      signals.forEach((_, signalIndex) => {
        const meaningIndexRaw = decoderMapping[signalIndex];
        const meaningIndex = typeof meaningIndexRaw === 'number' ? meaningIndexRaw : 0;
        pairs.push([signalIndex, clampInt(meaningIndex, 0, Math.max(0, meanings.length - 1))]);
      });
      content = {
        ...content,
        signals,
        meanings,
        pairs,
      };
    } else if (blockType === 'activity_linkedin_autopsy') {
      const profileSections = liSections
        .map((s) => ({ title: s.title || undefined, content: s.content }))
        .filter((s) => (s.title ?? '').trim() || (s.content ?? '').trim());
      const signalIndices = liSections
        .map((s, idx) => (s.isSignal ? idx : -1))
        .filter((idx) => idx >= 0);
      content = {
        ...content,
        profileName: liName,
        profileHeadline: liHeadline,
        profileSections,
        signalIndices,
      };
    } else if (blockType === 'activity_pitch_judge') {
      const cleaned = pitches.filter((p) => p.text.trim().length > 0);
      content = {
        ...content,
        pitches: cleaned.length ? cleaned : [{ text: '', isStrong: true }],
      };
    } else if (blockType === 'activity_call_kill') {
      content = {
        ...content,
        successMessage: callKillSuccessMessage || undefined,
      };
    } else if (blockType === 'activity_objection_autopsy') {
      const transcript = autopsyLines
        .filter((l) => l.text.trim().length > 0)
        .map((l) => ({
          speaker: l.speaker,
          text: l.text.trim(),
          ...(l.timestamp.trim() ? { timestamp: l.timestamp.trim() } : {}),
        }));
      const next: Record<string, unknown> = {
        ...content,
        transcript: transcript.length
          ? transcript
          : [{ speaker: 'prospect' as const, text: '' }],
        killerLineIndex: clampInt(autopsyKillerIndex, 0, Math.max(0, transcript.length - 1)),
      };
      if (autopsyCaseLabel.trim()) next.caseLabel = autopsyCaseLabel.trim();
      if (autopsyFinding.trim() || autopsyFix.trim()) {
        next.verdict = {
          ...(autopsyFinding.trim() ? { finding: autopsyFinding.trim() } : {}),
          ...(autopsyFix.trim() ? { fix: autopsyFix.trim() } : {}),
        };
      }
      content = next;
    } else if (blockType === 'activity_qualification_funnel') {
      const prospects = qfProspects
        .filter(
          (p) =>
            p.displayName.trim() ||
            p.painOrGoal.trim() ||
            p.styleCue.trim() ||
            p.personalStake.trim(),
        )
        .map((p) => ({
          displayName: p.displayName.trim() || 'Prospect',
          painOrGoal: p.painOrGoal.trim(),
          styleCue: p.styleCue.trim(),
          personalStake: p.personalStake.trim(),
          correctVerdict: p.correctVerdict,
          ...(p.hint?.trim() ? { hint: p.hint.trim() } : {}),
        }));
      content = {
        ...content,
        instruction: qfInstruction || undefined,
        initialScore: qfInitialScore,
        prospects: prospects.length ? prospects : [],
      };
    } else if (blockType === 'note_icp_verify') {
      const fields = icpFields
        .filter((f) => f.label.trim() || f.placeholder.trim())
        .map((f) => ({ label: f.label.trim(), placeholder: f.placeholder.trim() }));
      content = {
        ...content,
        promptText: icpPromptText,
        fields: fields.length ? fields : [{ label: 'Field', placeholder: '' }],
      };
    } else if (blockType === 'note_personality_adapt') {
      const personalityTypes = persAdaptTypesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      content = {
        ...content,
        promptText: persAdaptPrompt,
        personalityTypes: personalityTypes.length
          ? personalityTypes
          : ['Driver', 'Expressive', 'Analytical', 'Amiable'],
      };
    }

    return content;
  }, [
    autopsyCaseLabel,
    autopsyFinding,
    autopsyFix,
    autopsyKillerIndex,
    autopsyLines,
    blockContent,
    blockType,
    callKillSuccessMessage,
    decoderMapping,
    decoderMeaningsText,
    decoderSignalsText,
    exampleCards,
    icpFields,
    icpPromptText,
    introBody,
    introBullets,
    introTitle,
    liHeadline,
    liName,
    liSections,
    persAdaptPrompt,
    persAdaptTypesText,
    pitches,
    qfInitialScore,
    qfInstruction,
    qfProspects,
    quizCorrectIndex,
    quizFeedbackRight,
    quizFeedbackWrong,
    quizOptions,
    quizQuestion,
    readBody,
    readEyebrow,
    readMoments,
    readTitle,
    postReadCheck,
    usesCardsEditor,
    usesMomentsEditor,
  ]);

  useEffect(() => {
    // Catalog / checkpoint structured forms own draft/dirty via onDraftChange — don't overwrite them.
    if (hasCatalogForm || isCheckpointBlockType(blockType) || blockType === 'activity_so_what') return;
    const next = buildDraftContent();
    onDraftChange?.(next);
  }, [blockType, buildDraftContent, hasCatalogForm, onDraftChange]);

  const handleSaveForm = async () => {
    const content = buildDraftContent();
    const ok = await updateContentBlock(moduleId, block.id, { content });
    if (ok) {
      setSaved(true);
      onDirtyChange?.(false);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2800);
    }
    onSaved?.(ok);
  };

  const handleSaveJson = async (next: Record<string, unknown>) => {
    const ok = await updateContentBlock(moduleId, block.id, { content: next });
    if (ok) {
      setSaved(true);
      onDirtyChange?.(false);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2800);
    }
    onSaved?.(ok);
  };


  return (
    <div
      onFocusCapture={() => onEditorFocus?.()}
      className="min-h-0 w-full"
    >
      {isLearnerPreviewOnlyBlock(blockType) ? (
        <AdminLearnerStepPreview block={block} moduleId={moduleId} />
      ) : hasFormSupport ? (
        <div>
            {blockType === 'intro' && (
              <div className="flex w-full min-h-0 flex-col gap-5">
                <div className="w-full shrink-0 space-y-3 pb-2">
                  <HairlineField
                    label="Title"
                    variant="docTitle"
                    value={introTitle}
                    onChange={setIntroTitle}
                    placeholder="Untitled intro"
                  />
                </div>
                <HairlineField
                  className="w-full"
                  label="Body"
                  variant="docBody"
                  value={introBody}
                  onChange={setIntroBody}
                  placeholder="Start writing the welcome copy…"
                  multiline
                  rows={5}
                />
                <BulletListEditor
                  className="w-full"
                  label="What you'll do"
                  items={introBullets.length > 0 ? introBullets : ['']}
                  onChange={setIntroBullets}
                  placeholder="Add a bullet"
                />
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {isReadLikeBlockType(blockType) && (
              <div className="flex min-h-0 flex-col gap-5">
                <div className="shrink-0 space-y-3 pb-2">
                  <HairlineField
                    label="Title"
                    variant="docTitle"
                    value={readTitle}
                    onChange={setReadTitle}
                    placeholder="Untitled lesson"
                  />
                  {(usesMomentsEditor || readMoments.length > 0) &&
                  (readEyebrow.trim() || usesMomentsEditor) ? (
                    <HairlineField
                      label="Section label"
                      value={readEyebrow}
                      onChange={setReadEyebrow}
                      placeholder="Optional section label (e.g. Company Information)"
                    />
                  ) : null}
                </div>

                {(usesMomentsEditor || readMoments.length > 0) ? (
                  <ReadMomentsEditor moments={readMoments} onChange={setReadMoments} />
                ) : (usesCardsEditor || exampleCards.length > 0) ? (
                  <ExampleCardsEditor cards={exampleCards} onChange={setExampleCards} />
                ) : (
                  <div className="space-y-4">
                    <HairlineField
                      label="Body"
                      variant="docBody"
                      value={readBody}
                      onChange={setReadBody}
                      placeholder="Start writing…"
                      multiline
                      rows={12}
                    />
                    <button
                      type="button"
                      className="text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
                      onClick={() =>
                        setReadMoments([
                          { kind: 'point', text: readBody.trim() || '' },
                        ])
                      }
                    >
                      Split into shorter sections
                    </button>
                  </div>
                )}

                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />

                <PostReadCheckEditor
                  value={postReadCheck}
                  onChange={(next) => setPostReadCheck(next)}
                  saving={saving}
                  saved={saved}
                  onSave={() => void handleSaveForm()}
                />
              </div>
            )}

            {blockType === 'quiz' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Question</Label>
                  <EditorExpandableTextarea
                    modalTitle="Question"
                    className={textareaClass}
                    rows={3}
                    value={quizQuestion}
                    onChange={(e) => setQuizQuestion(e.target.value)}
                    placeholder="Scenario based question"
                  />
                </div>
                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Options</Label>
                  {quizOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2 rounded-lg bg-[color:var(--s2)] px-3 py-2">
                      <input
                        type="radio"
                        name={`quiz-correct-${block.id}`}
                        className="h-4 w-4 accent-[color:var(--blue)]"
                        checked={quizCorrectIndex === idx}
                        onChange={() => setQuizCorrectIndex(idx)}
                      />
                      <input
                        className={cn(inputClass, 'flex-1')}
                        value={opt}
                        onChange={(e) => {
                          const next = [...quizOptions];
                          next[idx] = e.target.value;
                          setQuizOptions(next);
                        }}
                        placeholder={`Option ${idx + 1}`}
                      />
                    </div>
                  ))}
                  <p className="text-sn-xs text-[color:var(--t3)]">
                    Select the correct option using the radio button.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Feedback (correct answer)
                  </Label>
                  <EditorExpandableTextarea
                    modalTitle="Feedback (correct answer)"
                    className={textareaClass}
                    rows={2}
                    value={quizFeedbackRight}
                    onChange={(e) => setQuizFeedbackRight(e.target.value)}
                    placeholder="Feedback shown when learner is correct"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Feedback (wrong answer)
                  </Label>
                  <EditorExpandableTextarea
                    modalTitle="Feedback (wrong answer)"
                    className={textareaClass}
                    rows={2}
                    value={quizFeedbackWrong}
                    onChange={(e) => setQuizFeedbackWrong(e.target.value)}
                    placeholder="Feedback shown when learner is wrong"
                  />
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_signal_decoder' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Signals (one per line)</Label>
                  <EditorExpandableTextarea
                    modalTitle="Signals"
                    className={textareaClass}
                    rows={5}
                    value={decoderSignalsText}
                    onChange={(e) => setDecoderSignalsText(e.target.value)}
                    placeholder="We're just exploring options right now.\nCan you send me some materials?\n..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Meanings (one per line)</Label>
                  <EditorExpandableTextarea
                    modalTitle="Meanings"
                    className={textareaClass}
                    rows={5}
                    value={decoderMeaningsText}
                    onChange={(e) => setDecoderMeaningsText(e.target.value)}
                    placeholder="They're actively evaluating and might have a timeline.\nThey're trying to end the call politely.\n..."
                  />
                </div>

                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Correct matches</Label>
                  <div className="space-y-2">
                    {decoderSignalsText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((signal, signalIndex) => {
                        const meanings = decoderMeaningsText
                          .split('\n')
                          .map((m) => m.trim())
                          .filter(Boolean);
                        const current = decoderMapping[signalIndex] ?? 0;
                        return (
                          <div key={signalIndex} className="flex items-start gap-2">
                            <div className="flex-1 text-xs text-[color:var(--t1)]/90 leading-snug pt-2">
                              {signalIndex + 1}. {signal}
                            </div>
                            <select
                              className={cn(inputClass, 'w-[240px]')}
                              value={String(clampInt(current, 0, Math.max(0, meanings.length - 1)))}
                              onChange={(e) => {
                                const next = [...decoderMapping];
                                next[signalIndex] = Number(e.target.value);
                                setDecoderMapping(next);
                              }}
                              disabled={meanings.length === 0}
                            >
                              {meanings.length === 0 ? (
                                <option value="0">Add meanings first</option>
                              ) : (
                                meanings.map((m, idx) => (
                                  <option key={idx} value={String(idx)}>
                                    {idx + 1}. {m.length > 60 ? `${m.slice(0, 60)}…` : m}
                                  </option>
                                ))
                              )}
                            </select>
                          </div>
                        );
                      })}
                  </div>
                </div>

                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_linkedin_autopsy' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Profile name (optional)</Label>
                    <input
                      className={inputClass}
                      value={liName}
                      onChange={(e) => setLiName(e.target.value)}
                      placeholder="Jamie Torres"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Profile headline (optional)</Label>
                    <input
                      className={inputClass}
                      value={liHeadline}
                      onChange={(e) => setLiHeadline(e.target.value)}
                      placeholder="VP RevOps | Scaling B2B SaaS"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Profile sections</Label>
                  <div className="space-y-3">
                    {liSections.map((sec, idx) => (
                      <div key={idx} className={cn(editorNestedCardClass, 'p-3 space-y-2')}>
                        <div className="flex items-center justify-between gap-2">
                          <input
                            className={cn(inputClass, 'flex-1')}
                            value={sec.title}
                            onChange={(e) => {
                              const next = [...liSections];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setLiSections(next);
                            }}
                            placeholder="Section title (e.g. About, Experience)"
                          />
                          <label className="flex items-center gap-2 text-xs text-[color:var(--t3)] whitespace-nowrap">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[color:var(--blue)]"
                              checked={sec.isSignal}
                              onChange={(e) => {
                                const next = [...liSections];
                                next[idx] = { ...next[idx], isSignal: e.target.checked };
                                setLiSections(next);
                              }}
                            />
                            Signal
                          </label>
                          <button
                            type="button"
                            className="text-xs text-[color:var(--t3)] hover:text-[color:var(--r)] transition-colors"
                            onClick={() => setLiSections((prev) => prev.filter((_, i) => i !== idx))}
                            disabled={liSections.length <= 1}
                          >
                            Remove
                          </button>
                        </div>
                        <EditorExpandableTextarea
                          modalTitle="Section content"
                          className={textareaClass}
                          rows={3}
                          value={sec.content}
                          onChange={(e) => {
                            const next = [...liSections];
                            next[idx] = { ...next[idx], content: e.target.value };
                            setLiSections(next);
                          }}
                          placeholder="Section content…"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={editorDashedAddBtnClass}
                    onClick={() => setLiSections((prev) => [...prev, { title: '', content: '', isSignal: false }])}
                  >
                    + Add section
                  </button>
                </div>

                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}
            {blockType === 'activity_pitch_judge' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Pitches</Label>
                  <div className="space-y-2">
                    {pitches.map((pitch, idx) => (
                      <div
                        key={idx}
                        className={cn(editorNestedCardClass, 'p-3 space-y-2')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[color:var(--t3)]">
                            Pitch {idx + 1}
                          </span>
                          <label className="flex items-center gap-2 text-xs text-[color:var(--t3)]">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[color:var(--blue)]"
                              checked={pitch.isStrong}
                              onChange={(e) => {
                                const next = [...pitches];
                                next[idx] = { ...next[idx], isStrong: e.target.checked };
                                setPitches(next);
                              }}
                            />
                            Strong pitch
                          </label>
                        </div>
                        <EditorExpandableTextarea
                          modalTitle="Pitch text"
                          className={textareaClass}
                          rows={3}
                          value={pitch.text}
                          onChange={(e) => {
                            const next = [...pitches];
                            next[idx] = { ...next[idx], text: e.target.value };
                            setPitches(next);
                          }}
                          placeholder="Pitch text"
                        />
                        <EditorExpandableTextarea
                          modalTitle="Pitch feedback"
                          className={textareaClass}
                          rows={2}
                          value={pitch.feedback ?? ''}
                          onChange={(e) => {
                            const next = [...pitches];
                            next[idx] = { ...next[idx], feedback: e.target.value };
                            setPitches(next);
                          }}
                          placeholder="Feedback (optional)"
                        />
                        <input
                          className={inputClass}
                          value={pitch.tag ?? ''}
                          onChange={(e) => {
                            const next = [...pitches];
                            next[idx] = { ...next[idx], tag: e.target.value };
                            setPitches(next);
                          }}
                          placeholder="Tag (e.g. Outcome, Tactic)"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={cn(editorDashedAddBtnClass, 'mt-2')}
                    onClick={() =>
                      setPitches((prev) => [...prev, { text: '', isStrong: false }])
                    }
                  >
                    + Add pitch
                  </button>
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_call_kill' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Success message (shown when learner completes)
                  </Label>
                  <EditorExpandableTextarea
                    modalTitle="Success message"
                    className={textareaClass}
                    rows={3}
                    value={callKillSuccessMessage}
                    onChange={(e) => setCallKillSuccessMessage(e.target.value)}
                    placeholder="What should the learner see when they succeed?"
                  />
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_objection_autopsy' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[color:var(--t3)]">
                  Call analysis — learners read the transcript and tap the killer line where the rep went wrong.
                </p>

                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Case label (optional)</Label>
                  <input
                    className={inputClass}
                    value={autopsyCaseLabel}
                    onChange={(e) => setAutopsyCaseLabel(e.target.value)}
                    placeholder="Case #1: The Budget Blind Spot"
                  />
                </div>

                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Transcript</Label>
                  <div className="space-y-2">
                    {autopsyLines.map((line, idx) => (
                      <div
                        key={idx}
                        className={cn(editorNestedCardClass, 'space-y-2 p-3')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[color:var(--t3)]">
                            Line {idx + 1}
                            {idx === autopsyKillerIndex ? ' · killer' : ''}
                          </span>
                          <button
                            type="button"
                            className="text-xs text-[color:var(--t3)] hover:text-[color:var(--r)] transition-colors"
                            onClick={() => {
                              setAutopsyLines((prev) => prev.filter((_, i) => i !== idx));
                              setAutopsyKillerIndex((k) => {
                                if (idx < k) return Math.max(0, k - 1);
                                if (idx === k) return Math.max(0, Math.min(k, autopsyLines.length - 2));
                                return k;
                              });
                            }}
                            disabled={autopsyLines.length <= 1}
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div className="space-y-1">
                            <span className="text-sn-xs text-[color:var(--t3)]">Speaker</span>
                            <select
                              className={cn(
                                inputClass,
                                'cursor-pointer appearance-none rounded-lg bg-[color:var(--s1)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]',
                              )}
                              value={line.speaker}
                              onChange={(e) => {
                                const speaker = e.target.value === 'rep' ? 'rep' : 'prospect';
                                setAutopsyLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, speaker } : l)),
                                );
                              }}
                            >
                              <option value="prospect">prospect</option>
                              <option value="rep">rep</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <span className="text-sn-xs text-[color:var(--t3)]">Timestamp (optional)</span>
                            <input
                              className={inputClass}
                              value={line.timestamp}
                              onChange={(e) => {
                                const timestamp = e.target.value;
                                setAutopsyLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, timestamp } : l)),
                                );
                              }}
                              placeholder="0:35"
                            />
                          </div>
                          <label className="flex items-end gap-2 pb-2 text-sn-sm text-[color:var(--t2)]">
                            <input
                              type="radio"
                              name="autopsy-killer"
                              className="accent-[color:var(--blue)]"
                              checked={autopsyKillerIndex === idx}
                              onChange={() => setAutopsyKillerIndex(idx)}
                            />
                            Killer line
                          </label>
                        </div>
                        <EditorExpandableTextarea
                          modalTitle={`Transcript line ${idx + 1}`}
                          className={textareaClass}
                          rows={2}
                          value={line.text}
                          onChange={(e) => {
                            const text = e.target.value;
                            setAutopsyLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, text } : l)),
                            );
                          }}
                          placeholder="What they say…"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={cn(editorDashedAddBtnClass, 'mt-2')}
                    onClick={() =>
                      setAutopsyLines((prev) => [
                        ...prev,
                        { speaker: 'prospect', text: '', timestamp: '' },
                      ])
                    }
                  >
                    + Add transcript line
                  </button>
                </div>

                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Verdict — finding</Label>
                  <EditorExpandableTextarea
                    modalTitle="Finding"
                    className={textareaClass}
                    rows={2}
                    value={autopsyFinding}
                    onChange={(e) => setAutopsyFinding(e.target.value)}
                    placeholder="What went wrong on the killer line…"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Verdict — fix</Label>
                  <EditorExpandableTextarea
                    modalTitle="Fix"
                    className={textareaClass}
                    rows={2}
                    value={autopsyFix}
                    onChange={(e) => setAutopsyFix(e.target.value)}
                    placeholder="What the rep should have done instead…"
                  />
                </div>

                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_qualification_funnel' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[color:var(--t3)]">
                  Each profile is a <span className="font-medium text-[color:var(--t1)]">person</span>: their need, how they
                  buy, and what is at stake for them. Learners qualify from human fit — not company size or tech stack
                  alone.
                </p>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Instruction</Label>
                  <EditorExpandableTextarea
                    modalTitle="Instruction"
                    className={textareaClass}
                    rows={3}
                    value={qfInstruction}
                    onChange={(e) => setQfInstruction(e.target.value)}
                    placeholder="e.g. Qualify from what you know about the person — need, how they buy, and what’s at stake."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Initial score (optional)</Label>
                  <input
                    type="number"
                    min={0}
                    className={inputClass}
                    value={qfInitialScore}
                    onChange={(e) => setQfInitialScore(Number(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Prospects</Label>
                  <div className="space-y-3">
                    {qfProspects.map((prospect, idx) => (
                      <div
                        key={idx}
                        className={cn(editorNestedCardClass, 'p-3 space-y-2')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[color:var(--t3)]">
                            Prospect {idx + 1}
                          </span>
                          <button
                            type="button"
                            className="text-xs text-[color:var(--t3)] hover:text-[color:var(--r)] transition-colors"
                            onClick={() => setQfProspects((prev) => prev.filter((_, i) => i !== idx))}
                            disabled={qfProspects.length <= 1}
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            className={inputClass}
                            value={prospect.displayName}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], displayName: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="Display name"
                          />
                          <input
                            className={inputClass}
                            value={prospect.painOrGoal}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], painOrGoal: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="Their need (pain or outcome they care about)"
                          />
                          <input
                            className={cn(inputClass, 'sm:col-span-2')}
                            value={prospect.styleCue}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], styleCue: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="How they buy (pace, proof, consensus, risk…)"
                          />
                          <input
                            className={cn(inputClass, 'sm:col-span-2')}
                            value={prospect.personalStake}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], personalStake: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="What’s at stake for them (quota, reputation, career risk…)"
                          />
                          <select
                            className={inputClass}
                            value={prospect.correctVerdict}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = {
                                ...next[idx],
                                correctVerdict: e.target.value as 'qualify' | 'disqualify',
                              };
                              setQfProspects(next);
                            }}
                          >
                            <option value="qualify">Qualify</option>
                            <option value="disqualify">Disqualify</option>
                          </select>
                          <input
                            className={inputClass}
                            value={prospect.hint ?? ''}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], hint: e.target.value || undefined };
                              setQfProspects(next);
                            }}
                            placeholder="Hint (optional)"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={editorDashedAddBtnClass}
                    onClick={() =>
                      setQfProspects((prev) => [
                        ...prev,
                        {
                          displayName: '',
                          painOrGoal: '',
                          styleCue: '',
                          personalStake: '',
                          correctVerdict: 'qualify' as const,
                        },
                      ])
                    }
                  >
                    + Add prospect
                  </button>
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'note_icp_verify' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Prompt text</Label>
                  <EditorExpandableTextarea
                    modalTitle="Prompt text"
                    className={textareaClass}
                    rows={3}
                    value={icpPromptText}
                    onChange={(e) => setIcpPromptText(e.target.value)}
                    placeholder="Checkpoint instructions for the rep"
                  />
                </div>
                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Fields (label + placeholder)</Label>
                  {icpFields.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        className={inputClass}
                        value={row.label}
                        onChange={(e) => {
                          const next = [...icpFields];
                          next[idx] = { ...row, label: e.target.value };
                          setIcpFields(next);
                        }}
                        placeholder="Label"
                      />
                      <input
                        className={inputClass}
                        value={row.placeholder}
                        onChange={(e) => {
                          const next = [...icpFields];
                          next[idx] = { ...row, placeholder: e.target.value };
                          setIcpFields(next);
                        }}
                        placeholder="Placeholder"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setIcpFields([...icpFields, { label: '', placeholder: '' }])}
                  >
                    + Add field
                  </button>
                  {icpFields.length > 1 ? (
                    <button
                      type="button"
                      className="ml-3 text-xs text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                      onClick={() => setIcpFields(icpFields.slice(0, -1))}
                    >
                      Remove last
                    </button>
                  ) : null}
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'note_personality_adapt' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Prompt text</Label>
                  <EditorExpandableTextarea
                    modalTitle="Prompt text"
                    className={textareaClass}
                    rows={3}
                    value={persAdaptPrompt}
                    onChange={(e) => setPersAdaptPrompt(e.target.value)}
                    placeholder="Ask the rep to pick a personality type"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Personality types (one per line)
                  </Label>
                  <EditorExpandableTextarea
                    modalTitle="Personality types"
                    className={textareaClass}
                    rows={5}
                    value={persAdaptTypesText}
                    onChange={(e) => setPersAdaptTypesText(e.target.value)}
                    placeholder={'Driver\nExpressive\nAnalytical\nAmiable'}
                  />
                </div>
                <EditorSaveRow saving={saving} saved={saved} onSave={() => void handleSaveForm()} />
              </div>
            )}

            {blockType === 'activity_personality_jukebox' && hasCatalogForm && (
              <PersonalityJukeboxForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'activity_push_or_pause' && hasCatalogForm && (
              <PushOrPauseForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'activity_wire_tap' && hasCatalogForm && (
              <WireTapForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'arena_intro' && hasCatalogForm && (
              <ArenaIntroForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'activity_iceberg_dig' && hasCatalogForm && (
              <IcebergDigForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'activity_conversation_mix' && hasCatalogForm && (
              <ConversationMixForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {(blockType === 'situation_brief' || blockType === 'situation_brief_2') && hasCatalogForm && (
              <SituationBriefForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
                variant={blockType}
              />
            )}

            {blockType === 'arena_call' && hasCatalogForm && (
              <ArenaCallForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'arena_mentor' && hasCatalogForm && (
              <ArenaMentorForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {isCheckpointBlockType(blockType) && (
              <CheckpointBlockForm
                blockId={block.id}
                blockType={blockType}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

            {blockType === 'activity_so_what' && (
              <SoWhatBlockForm
                blockId={block.id}
                content={blockContent as Record<string, unknown>}
                saving={saving}
                saved={saved}
                onDraftChange={onDraftChange}
                onDirtyChange={onDirtyChange}
                onSave={handleSaveJson}
              />
            )}

          </div>
      ) : (
        <JsonContentEditor
          blockId={block.id}
          value={blockContent}
          saving={saving}
          saved={saved}
          onDraftChange={onDraftChange}
          onDirtyChange={onDirtyChange}
          onSave={handleSaveJson}
        />
      )}
    </div>
  );
}
