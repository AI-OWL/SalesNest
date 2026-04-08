'use client';

import { useState, useMemo } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';

const BLOCK_TYPE_LABELS: Record<string, string> = {
  intro: 'Introduction',
  read: 'Read',
  quiz: 'Quiz',
  complete: 'Complete',
  activity_so_what: 'So What',
  activity_pitch_judge: 'Pitch Judge',
  activity_prospect_newspaper: 'Prospect Newspaper',
  activity_signal_decoder: 'Signal Decoder',
  activity_call_kill: 'Call Kill',
  activity_objection_autopsy: 'Objection Autopsy',
  activity_qualification_funnel: 'Qualification Funnel',
  activity_linkedin_autopsy: 'LinkedIn Autopsy',
  activity_discovery_call_scanner: 'Discovery Call Scanner',
  arena_intro: 'Arena Intro',
  situation_brief: 'Situation Brief',
  situation_brief_2: 'Situation Brief 2',
  arena_call: 'Arena Call',
  arena_mentor: 'Arena Mentor',
  read_personality_types: 'Read (personality types)',
  note_icp_verify: 'ICP checkpoint',
  note_personality_adapt: 'Personality mindset',
  activity_bridge_builder: 'Bridge Builder',
};

const fieldLabelClass = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground';

const inputClass = cn(
  'w-full rounded-lg border border-border/80 bg-background px-3 py-2.5 text-sm text-foreground shadow-sm',
  'placeholder:text-muted-foreground/70 focus:border-primary/45 focus:outline-none focus:ring-2 focus:ring-primary/15',
);

const textareaClass = cn(inputClass, 'min-h-[5rem] resize-y sn-scrollbar-none');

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

interface ContentBlockEditorProps {
  block: ContentBlock;
  moduleId: string;
  courseId: string;
}

export function ContentBlockEditor({
  block,
  moduleId,
  courseId,
}: ContentBlockEditorProps) {
  const { updateContentBlock, deleteContentBlock, saving } = useHatchCourseStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const blockType = (block as { block_type: string }).block_type;
  const blockContent = (block as { content?: Record<string, unknown> }).content ?? {};

  const [introTitle, setIntroTitle] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'title')
  );
  const [introBody, setIntroBody] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'body')
  );
  const [introBullets, setIntroBullets] = useState<string[]>(() => {
    const arr = getArray(blockContent as Record<string, unknown>, 'whatYoullDo');
    return arr.map((b) => (typeof b === 'string' ? b : '')).filter(Boolean);
  });

  const [readTitle, setReadTitle] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'title')
  );
  const [readBody, setReadBody] = useState(() => {
    const blocks = getArray(blockContent as Record<string, unknown>, 'blocks');
    const first = (blocks[0] ?? {}) as Record<string, unknown>;
    return getString(first, 'content');
  });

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

  // activity_so_what
  const [soWhatFeaturePrompt, setSoWhatFeaturePrompt] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'featurePrompt'),
  );
  const [soWhatPrompts, setSoWhatPrompts] = useState<[string, string, string]>(() => {
    const arr = getArray(blockContent as Record<string, unknown>, 'soWhatPrompts');
    const normalized = [0, 1, 2].map((i) => (typeof arr[i] === 'string' ? (arr[i] as string) : ''));
    return [normalized[0], normalized[1], normalized[2]];
  });

  // activity_pitch_judge
  type PitchItem = { text: string; isStrong: boolean; feedback?: string; tag?: string };
  const [pitches, setPitches] = useState<PitchItem[]>(() => {
    const raw = getArray(blockContent as Record<string, unknown>, 'pitches') as unknown[];
    const withNulls = raw.map((p) => {
      const obj = (p ?? {}) as Record<string, unknown>;
      const text = getString(obj, 'text');
      if (!text) return null;
      return {
        text,
        isStrong: Boolean(obj['isStrong']),
        feedback: getString(obj, 'feedback'),
        tag: getString(obj, 'tag'),
      } as PitchItem;
    });
    const mapped = withNulls.filter((p): p is PitchItem => p != null);
    return mapped.length ? mapped : [{ text: '', isStrong: true }];
  });

  // activity_prospect_newspaper
  const [npHeadlinesText, setNpHeadlinesText] = useState(() => {
    const headlines = getArray(blockContent as Record<string, unknown>, 'headlines')
      .map((h) => (typeof h === 'string' ? h : ''))
      .filter(Boolean);
    return headlines.join('\n');
  });
  const [npInstruction, setNpInstruction] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'instruction'),
  );
  const [npAccountName, setNpAccountName] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'accountName'),
  );
  const [npAccountMeta, setNpAccountMeta] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'accountMeta'),
  );

  // activity_call_kill
  const [callKillSuccessMessage, setCallKillSuccessMessage] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'successMessage'),
  );

  // activity_objection_autopsy
  const [autopsyTranscriptText, setAutopsyTranscriptText] = useState(() => {
    const transcript = getArray(blockContent as Record<string, unknown>, 'transcript');
    const lines = transcript
      .map((line) => {
        if (typeof line === 'string') return line;
        if (line && typeof line === 'object') {
          const obj = line as Record<string, unknown>;
          const speaker = getString(obj, 'speaker');
          const text = getString(obj, 'text');
          return speaker && text ? `${speaker.toUpperCase()}: ${text}` : text;
        }
        return '';
      })
      .filter(Boolean) as string[];
    return lines.join('\n');
  });
  const [autopsyKillerIndex, setAutopsyKillerIndex] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['killerLineIndex'];
    return typeof v === 'number' ? v : 0;
  });
  const [autopsyVerdict, setAutopsyVerdict] = useState(() => {
    const v = (blockContent as Record<string, unknown>)['verdict'];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      const finding = getString(obj, 'finding');
      const fix = getString(obj, 'fix');
      return [finding, fix].filter(Boolean).join('\n\n');
    }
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
    /** Shown in the activity as supplemental only — not used to fill person columns. */
    companySize?: string;
    techStack?: string;
    teamStructure?: string;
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
      const companySize = getString(obj, 'companySize');
      const techStack = getString(obj, 'techStack');
      const teamStructure = getString(obj, 'teamStructure');
      const hasRow =
        displayName.trim() ||
        painOrGoal.trim() ||
        styleCue.trim() ||
        personalStake.trim() ||
        companySize.trim() ||
        techStack.trim() ||
        teamStructure.trim();
      if (!hasRow) return null;
      return {
        displayName,
        painOrGoal,
        styleCue,
        personalStake,
        correctVerdict: (getString(obj, 'correctVerdict') === 'disqualify' ? 'disqualify' : 'qualify') as 'qualify' | 'disqualify',
        hint: getString(obj, 'hint') || undefined,
        ...(companySize.trim() ? { companySize } : {}),
        ...(techStack.trim() ? { techStack } : {}),
        ...(teamStructure.trim() ? { teamStructure } : {}),
      } as QfProspect;
    });
    const mapped = withNulls.filter((p): p is QfProspect => p != null);
    return mapped.length
      ? mapped
      : [{ displayName: '', painOrGoal: '', styleCue: '', personalStake: '', correctVerdict: 'qualify' as const }];
  });

  // activity_discovery_call_scanner
  const [dcTranscriptText, setDcTranscriptText] = useState(() => {
    const transcript = getArray(blockContent as Record<string, unknown>, 'transcript')
      .map((l) => (typeof l === 'string' ? l : ''))
      .filter(Boolean);
    return transcript.join('\n');
  });
  const [dcSignalIndicesText, setDcSignalIndicesText] = useState(() => {
    const indices = getArray(blockContent as Record<string, unknown>, 'signalSentenceIndices')
      .map((n) => (typeof n === 'number' ? n : -1))
      .filter((n) => n >= 0);
    return indices.join(', ');
  });
  const [dcInstruction, setDcInstruction] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'instruction'),
  );
  const [dcCallTitle, setDcCallTitle] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'callTitle'),
  );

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

  // activity_bridge_builder
  const [bbScenario, setBbScenario] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'scenario'),
  );
  const [bbProspectName, setBbProspectName] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'prospectName'),
  );
  const [bbLastTouch, setBbLastTouch] = useState(() =>
    getString(blockContent as Record<string, unknown>, 'lastTouchSummary'),
  );
  const [bbBridgeOpts, setBbBridgeOpts] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'bridgeOptions')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean)
      .join('\n'),
  );
  const [bbReasonOpts, setBbReasonOpts] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'reasonOptions')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean)
      .join('\n'),
  );
  const [bbNextOpts, setBbNextOpts] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'nextStepOptions')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean)
      .join('\n'),
  );
  const [bbJargon, setBbJargon] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'jargonTriggers')
      .map((s) => (typeof s === 'string' ? s : ''))
      .filter(Boolean)
      .join('\n'),
  );
  const [bbCorrectBridge, setBbCorrectBridge] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'correctBridgeIds')
      .map((n) => (typeof n === 'number' ? n : -1))
      .filter((n) => n >= 0)
      .join(', '),
  );
  const [bbCorrectReason, setBbCorrectReason] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'correctReasonIds')
      .map((n) => (typeof n === 'number' ? n : -1))
      .filter((n) => n >= 0)
      .join(', '),
  );
  const [bbCorrectNext, setBbCorrectNext] = useState(() =>
    getArray(blockContent as Record<string, unknown>, 'correctNextStepIds')
      .map((n) => (typeof n === 'number' ? n : -1))
      .filter((n) => n >= 0)
      .join(', '),
  );

  const hasFormSupport = useMemo(
    () =>
      blockType === 'intro' ||
      blockType === 'read' ||
      blockType === 'read_personality_types' ||
      blockType === 'quiz' ||
      blockType === 'activity_signal_decoder' ||
      blockType === 'activity_linkedin_autopsy' ||
      blockType === 'activity_so_what' ||
      blockType === 'activity_pitch_judge' ||
      blockType === 'activity_prospect_newspaper' ||
      blockType === 'activity_call_kill' ||
      blockType === 'activity_objection_autopsy' ||
      blockType === 'activity_qualification_funnel' ||
      blockType === 'activity_discovery_call_scanner' ||
      blockType === 'note_icp_verify' ||
      blockType === 'note_personality_adapt' ||
      blockType === 'activity_bridge_builder',
    [blockType]
  );

  const handleSaveForm = async () => {
    let content: Record<string, unknown> = blockContent as Record<string, unknown>;

    if (blockType === 'intro') {
      content = {
        ...content,
        title: introTitle || 'Introduction',
        body: introBody,
        whatYoullDo: introBullets.filter((b) => b.trim().length > 0),
      };
    } else if (blockType === 'read' || blockType === 'read_personality_types') {
      content = {
        ...content,
        title: readTitle || 'Read',
        blocks: [
          {
            type: 'paragraph',
            content: readBody,
          },
        ],
      };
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
    } else if (blockType === 'activity_so_what') {
      const prompts: [string, string, string] = [
        soWhatPrompts[0] ?? '',
        soWhatPrompts[1] ?? '',
        soWhatPrompts[2] ?? '',
      ];
      content = {
        ...content,
        featurePrompt: soWhatFeaturePrompt,
        soWhatPrompts: prompts,
      };
    } else if (blockType === 'activity_pitch_judge') {
      const cleaned = pitches.filter((p) => p.text.trim().length > 0);
      content = {
        ...content,
        pitches: cleaned.length ? cleaned : [{ text: '', isStrong: true }],
      };
    } else if (blockType === 'activity_prospect_newspaper') {
      const headlines = npHeadlinesText
        .split('\n')
        .map((h) => h.trim())
        .filter(Boolean);
      content = {
        ...content,
        headlines,
        instruction: npInstruction || undefined,
        accountName: npAccountName || undefined,
        accountMeta: npAccountMeta || undefined,
      };
    } else if (blockType === 'activity_call_kill') {
      content = {
        ...content,
        successMessage: callKillSuccessMessage || undefined,
      };
    } else if (blockType === 'activity_objection_autopsy') {
      const transcriptLines = autopsyTranscriptText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      content = {
        ...content,
        transcript: transcriptLines,
        killerLineIndex: autopsyKillerIndex,
        verdict: autopsyVerdict || undefined,
      };
    } else if (blockType === 'activity_qualification_funnel') {
      const prospects = qfProspects
        .filter(
          (p) =>
            p.displayName.trim() ||
            p.painOrGoal.trim() ||
            p.styleCue.trim() ||
            p.personalStake.trim() ||
            p.companySize?.trim() ||
            p.techStack?.trim() ||
            p.teamStructure?.trim(),
        )
        .map((p) => ({
          displayName: p.displayName.trim() || 'Prospect',
          painOrGoal: p.painOrGoal.trim(),
          styleCue: p.styleCue.trim(),
          personalStake: p.personalStake.trim(),
          correctVerdict: p.correctVerdict,
          ...(p.hint?.trim() ? { hint: p.hint.trim() } : {}),
          ...(p.companySize?.trim() ? { companySize: p.companySize.trim() } : {}),
          ...(p.techStack?.trim() ? { techStack: p.techStack.trim() } : {}),
          ...(p.teamStructure?.trim() ? { teamStructure: p.teamStructure.trim() } : {}),
        }));
      content = {
        ...content,
        instruction: qfInstruction || undefined,
        initialScore: qfInitialScore,
        prospects: prospects.length ? prospects : [],
      };
    } else if (blockType === 'activity_discovery_call_scanner') {
      const transcript = dcTranscriptText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const indices = dcSignalIndicesText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0);
      content = {
        ...content,
        transcript,
        signalSentenceIndices: indices,
        instruction: dcInstruction || undefined,
        callTitle: dcCallTitle || undefined,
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
    } else if (blockType === 'activity_bridge_builder') {
      const parseIdxLine = (s: string) =>
        s
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isFinite(n) && n >= 0);
      content = {
        ...content,
        scenario: bbScenario,
        prospectName: bbProspectName,
        lastTouchSummary: bbLastTouch,
        bridgeOptions: bbBridgeOpts.split('\n').map((l) => l.trim()).filter(Boolean),
        reasonOptions: bbReasonOpts.split('\n').map((l) => l.trim()).filter(Boolean),
        nextStepOptions: bbNextOpts.split('\n').map((l) => l.trim()).filter(Boolean),
        jargonTriggers: bbJargon.split('\n').map((l) => l.trim()).filter(Boolean),
        correctBridgeIds: parseIdxLine(bbCorrectBridge),
        correctReasonIds: parseIdxLine(bbCorrectReason),
        correctNextStepIds: parseIdxLine(bbCorrectNext),
      };
    }

    await updateContentBlock(moduleId, block.id, { content });
  };

  const handleDeleteClick = () => {
    if (confirmDelete) {
      deleteContentBlock(moduleId, block.id);
      setConfirmDelete(false);
    } else {
      setConfirmDelete(true);
    }
  };

  const handleCancelDelete = () => {
    setConfirmDelete(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
        <Badge variant="secondary" className="font-semibold">
          {BLOCK_TYPE_LABELS[blockType] ?? blockType}
        </Badge>
        <div className="flex items-center gap-2">
          {confirmDelete && (
            <Button type="button" variant="ghost" size="sm" onClick={handleCancelDelete}>
              Cancel
            </Button>
          )}
          <Button
            type="button"
            variant={confirmDelete ? 'destructive' : 'outline'}
            size="sm"
            onClick={handleDeleteClick}
            className="gap-1.5"
          >
            <Trash2 className="h-4 w-4" />
            {confirmDelete ? 'Confirm delete' : 'Delete block'}
          </Button>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Fill in the fields, then click <span className="font-medium text-foreground">Save changes</span>. For
        larger rewrites, use the AI assistant in the side panel.
      </p>

      {hasFormSupport ? (
        <div className="space-y-8 rounded-xl border border-border/50 bg-muted/10 p-4 sm:p-5">
            {blockType === 'intro' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Title</Label>
                  <input
                    className={inputClass}
                    value={introTitle}
                    onChange={(e) => setIntroTitle(e.target.value)}
                    placeholder="Module intro title"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Body</Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={introBody}
                    onChange={(e) => setIntroBody(e.target.value)}
                    placeholder="Welcome copy (2–3 sentences)"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    What you&apos;ll do (one per line)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={introBullets.join('\n')}
                    onChange={(e) =>
                      setIntroBullets(
                        e.target.value.split('\n').map((b) => b.trim())
                      )
                    }
                    placeholder={'Bullet 1\nBullet 2\nBullet 3'}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveForm}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {(blockType === 'read' || blockType === 'read_personality_types') && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Title</Label>
                  <input
                    className={inputClass}
                    value={readTitle}
                    onChange={(e) => setReadTitle(e.target.value)}
                    placeholder={
                      blockType === 'read_personality_types'
                        ? 'Personality types read title'
                        : 'Read screen title'
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Body</Label>
                  <textarea
                    className={textareaClass}
                    rows={6}
                    value={readBody}
                    onChange={(e) => setReadBody(e.target.value)}
                    placeholder="Main body (saved as first paragraph block)"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveForm}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'quiz' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Question</Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={quizQuestion}
                    onChange={(e) => setQuizQuestion(e.target.value)}
                    placeholder="Scenario-based question"
                  />
                </div>
                <div className="space-y-2">
                  <Label className={fieldLabelClass}>Options</Label>
                  {quizOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`quiz-correct-${block.id}`}
                        className="h-4 w-4 accent-primary"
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
                  <p className="text-[11px] text-muted-foreground">
                    Select the correct option using the radio button.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Feedback (correct answer)
                  </Label>
                  <textarea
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
                  <textarea
                    className={textareaClass}
                    rows={2}
                    value={quizFeedbackWrong}
                    onChange={(e) => setQuizFeedbackWrong(e.target.value)}
                    placeholder="Feedback shown when learner is wrong"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveForm}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_signal_decoder' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Signals (one per line)</Label>
                  <textarea
                    className={textareaClass}
                    rows={5}
                    value={decoderSignalsText}
                    onChange={(e) => setDecoderSignalsText(e.target.value)}
                    placeholder="We're just exploring options right now.\nCan you send me some materials?\n..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Meanings (one per line)</Label>
                  <textarea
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
                            <div className="flex-1 text-xs text-foreground/90 leading-snug pt-2">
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

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveForm}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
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
                      <div key={idx} className="rounded-lg border border-border bg-background p-3 space-y-2">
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
                          <label className="flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-primary"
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
                            className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                            onClick={() => setLiSections((prev) => prev.filter((_, i) => i !== idx))}
                            disabled={liSections.length <= 1}
                          >
                            Remove
                          </button>
                        </div>
                        <textarea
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
                    className="w-full text-left px-3 py-2 rounded-lg border-2 border-dashed border-border text-muted-foreground text-xs hover:border-primary/40 hover:text-primary transition-all"
                    onClick={() => setLiSections((prev) => [...prev, { title: '', content: '', isSignal: false }])}
                  >
                    + Add section
                  </button>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveForm}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}
            {blockType === 'activity_so_what' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Feature prompt</Label>
                  <textarea
                    className={textareaClass}
                    rows={2}
                    value={soWhatFeaturePrompt}
                    onChange={(e) => setSoWhatFeaturePrompt(e.target.value)}
                    placeholder="Describe the feature the rep starts with"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>So what prompts (ladder)</Label>
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      className={inputClass}
                      value={soWhatPrompts[idx]}
                      onChange={(e) => {
                        const next: [string, string, string] = [...soWhatPrompts] as [
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setSoWhatPrompts(next);
                      }}
                      placeholder={`Prompt ${idx + 1}`}
                    />
                  ))}
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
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
                        className="rounded-lg border border-border bg-background p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">
                            Pitch {idx + 1}
                          </span>
                          <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-primary"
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
                        <textarea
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
                        <textarea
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
                    className="mt-2 w-full text-left px-3 py-2 rounded-lg border-2 border-dashed border-border text-muted-foreground text-xs hover:border-primary/40 hover:text-primary transition-all"
                    onClick={() =>
                      setPitches((prev) => [...prev, { text: '', isStrong: false }])
                    }
                  >
                    + Add pitch
                  </button>
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_prospect_newspaper' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Headlines (one per line)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={4}
                    value={npHeadlinesText}
                    onChange={(e) => setNpHeadlinesText(e.target.value)}
                    placeholder="Headline 1&#10;Headline 2&#10;Headline 3"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Instruction (optional)</Label>
                  <textarea
                    className={textareaClass}
                    rows={2}
                    value={npInstruction}
                    onChange={(e) => setNpInstruction(e.target.value)}
                    placeholder="What should the learner do in this exercise?"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Account name and meta (optional)
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      className={inputClass}
                      value={npAccountName}
                      onChange={(e) => setNpAccountName(e.target.value)}
                      placeholder="Account name"
                    />
                    <input
                      className={inputClass}
                      value={npAccountMeta}
                      onChange={(e) => setNpAccountMeta(e.target.value)}
                      placeholder="Account meta (e.g. ARR, region)"
                    />
                  </div>
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_call_kill' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Success message (shown when learner completes)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={callKillSuccessMessage}
                    onChange={(e) => setCallKillSuccessMessage(e.target.value)}
                    placeholder="What should the learner see when they succeed?"
                  />
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_objection_autopsy' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Transcript (one utterance per line)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={6}
                    value={autopsyTranscriptText}
                    onChange={(e) => setAutopsyTranscriptText(e.target.value)}
                    placeholder="REP: Opening line&#10;PROSPECT: Objection&#10;..."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>
                      Killer line index (0-based)
                    </Label>
                    <input
                      type="number"
                      className={inputClass}
                      value={autopsyKillerIndex}
                      onChange={(e) =>
                        setAutopsyKillerIndex(Number.isNaN(Number(e.target.value)) ? 0 : Number(e.target.value))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Verdict / coaching</Label>
                    <textarea
                      className={textareaClass}
                      rows={3}
                      value={autopsyVerdict}
                      onChange={(e) => setAutopsyVerdict(e.target.value)}
                      placeholder="What went wrong and how to fix it?"
                    />
                  </div>
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_qualification_funnel' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Build each profile from the <span className="font-medium text-foreground">person</span>: need,
                  buying style, and personal stake. Learners qualify on human fit — not company size, headcount, or
                  tech stack as the main story. Legacy org fields (if any) appear only as supplemental context in the
                  activity.
                </p>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Instruction</Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={qfInstruction}
                    onChange={(e) => setQfInstruction(e.target.value)}
                    placeholder="e.g. Qualify from what you know about the person — need, how they buy, and what’s at stake for them."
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
                        className="rounded-lg border border-border bg-background p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            Prospect {idx + 1}
                          </span>
                          <button
                            type="button"
                            className="text-xs text-muted-foreground hover:text-destructive transition-colors"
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
                            placeholder="Their need (problem or outcome they care about)"
                          />
                          <input
                            className={cn(inputClass, 'sm:col-span-2')}
                            value={prospect.styleCue}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], styleCue: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="How they buy (tone, proof, urgency, consensus…)"
                          />
                          <input
                            className={cn(inputClass, 'sm:col-span-2')}
                            value={prospect.personalStake}
                            onChange={(e) => {
                              const next = [...qfProspects];
                              next[idx] = { ...next[idx], personalStake: e.target.value };
                              setQfProspects(next);
                            }}
                            placeholder="What’s at stake for them (reputation, quota, career risk…)"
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
                        <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-2 py-2 space-y-2">
                          <p className="text-[11px] font-medium text-muted-foreground">
                            Optional company context (supplemental in the activity — not the main qualify story)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              className={inputClass}
                              value={prospect.companySize ?? ''}
                              onChange={(e) => {
                                const next = [...qfProspects];
                                next[idx] = { ...next[idx], companySize: e.target.value || undefined };
                                setQfProspects(next);
                              }}
                              placeholder="e.g. company size (optional)"
                            />
                            <input
                              className={inputClass}
                              value={prospect.techStack ?? ''}
                              onChange={(e) => {
                                const next = [...qfProspects];
                                next[idx] = { ...next[idx], techStack: e.target.value || undefined };
                                setQfProspects(next);
                              }}
                              placeholder="Tech stack (optional)"
                            />
                            <input
                              className={inputClass}
                              value={prospect.teamStructure ?? ''}
                              onChange={(e) => {
                                const next = [...qfProspects];
                                next[idx] = { ...next[idx], teamStructure: e.target.value || undefined };
                                setQfProspects(next);
                              }}
                              placeholder="Team structure (optional)"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 rounded-lg border-2 border-dashed border-border text-muted-foreground text-xs hover:border-primary/40 hover:text-primary transition-all"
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
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'activity_discovery_call_scanner' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Transcript (one sentence per line)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={6}
                    value={dcTranscriptText}
                    onChange={(e) => setDcTranscriptText(e.target.value)}
                    placeholder="Line 1&#10;Line 2&#10;Line 3"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>
                      Signal sentence indices (comma-separated)
                    </Label>
                    <input
                      className={inputClass}
                      value={dcSignalIndicesText}
                      onChange={(e) => setDcSignalIndicesText(e.target.value)}
                      placeholder="e.g. 1, 3, 4"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Call title (optional)</Label>
                    <input
                      className={inputClass}
                      value={dcCallTitle}
                      onChange={(e) => setDcCallTitle(e.target.value)}
                      placeholder="Discovery call with Acme"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Instruction (optional)</Label>
                  <textarea
                    className={textareaClass}
                    rows={2}
                    value={dcInstruction}
                    onChange={(e) => setDcInstruction(e.target.value)}
                    placeholder="Explain what signals the learner should highlight."
                  />
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Save changes'
                  )}
                </Button>
              </div>
            )}

            {blockType === 'note_icp_verify' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Prompt text</Label>
                  <textarea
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
                      className="ml-3 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setIcpFields(icpFields.slice(0, -1))}
                    >
                      Remove last
                    </button>
                  ) : null}
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save changes'}
                </Button>
              </div>
            )}

            {blockType === 'note_personality_adapt' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Prompt text</Label>
                  <textarea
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
                  <textarea
                    className={textareaClass}
                    rows={5}
                    value={persAdaptTypesText}
                    onChange={(e) => setPersAdaptTypesText(e.target.value)}
                    placeholder={'Driver\nExpressive\nAnalytical\nAmiable'}
                  />
                </div>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save changes'}
                </Button>
              </div>
            )}

            {blockType === 'activity_bridge_builder' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Scenario</Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={bbScenario}
                    onChange={(e) => setBbScenario(e.target.value)}
                    placeholder="Follow-up context"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Prospect name</Label>
                    <input
                      className={inputClass}
                      value={bbProspectName}
                      onChange={(e) => setBbProspectName(e.target.value)}
                      placeholder="Name"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className={fieldLabelClass}>Last touch summary</Label>
                    <textarea
                      className={textareaClass}
                      rows={2}
                      value={bbLastTouch}
                      onChange={(e) => setBbLastTouch(e.target.value)}
                      placeholder="What happened last conversation"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Bridge options (one per line)</Label>
                  <textarea
                    className={textareaClass}
                    rows={4}
                    value={bbBridgeOpts}
                    onChange={(e) => setBbBridgeOpts(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Reason options (one per line)</Label>
                  <textarea
                    className={textareaClass}
                    rows={4}
                    value={bbReasonOpts}
                    onChange={(e) => setBbReasonOpts(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>Next step options (one per line)</Label>
                  <textarea
                    className={textareaClass}
                    rows={4}
                    value={bbNextOpts}
                    onChange={(e) => setBbNextOpts(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={fieldLabelClass}>
                    Jargon triggers (one per line, substring match)
                  </Label>
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={bbJargon}
                    onChange={(e) => setBbJargon(e.target.value)}
                    placeholder="just following up"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Correct bridge indices</Label>
                    <input
                      className={inputClass}
                      value={bbCorrectBridge}
                      onChange={(e) => setBbCorrectBridge(e.target.value)}
                      placeholder="0, 2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Correct reason indices</Label>
                    <input
                      className={inputClass}
                      value={bbCorrectReason}
                      onChange={(e) => setBbCorrectReason(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={fieldLabelClass}>Correct next-step indices</Label>
                    <input
                      className={inputClass}
                      value={bbCorrectNext}
                      onChange={(e) => setBbCorrectNext(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Indices are 0-based, comma-separated. Multiple acceptable answers allowed per step.
                </p>
                <Button type="button" size="sm" onClick={handleSaveForm} disabled={saving}>
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save changes'}
                </Button>
              </div>
            )}
          </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border/60 bg-muted/10 px-4 py-10 text-center text-sm leading-relaxed text-muted-foreground">
          No form fields for this block type yet. Use the AI assistant to draft or update content.
        </div>
      )}
    </div>
  );
}
