export { CoachNarrationController } from './CoachNarrationController';
export { CoachPracticeChrome } from './CoachPracticeChrome';
export type { PracticeCoachStatus } from './CoachPracticeChrome';
export { CoachDock } from './CoachDock';
export { TutorAvatar } from './TutorAvatar';
export type { TutorAvatarState } from './TutorAvatar';
export { CoachTranscriptPanel, COACH_PANEL_WIDTH } from './CoachTranscriptPanel';
export { CoachSettingsPopover } from './CoachSettingsPopover';
export {
  CoachApplyCheck,
  spokenClosingTeasesApply,
} from './CoachApplyCheck';
export {
  contentHasSpokenBeats,
  normalizeSpokenBeats,
  peekSpokenBeatsFromPayload,
  expandSpokenBeatsWithBody,
  pickTeachHighlights,
  splitBodyIntoSentences,
  compactCoachBeats,
  chunkNarratableText,
  fitsCleanCoachBeat,
  lintOverlongCoachBeats,
  warnOverlongCoachBeats,
  buildScopedPageBeats,
  buildExamplePageSpokenBeats,
  exampleOpeningLines,
  classifyNextHandoff,
  alignSpokenCloseToNext,
  sanitizeCoachAffordanceLine,
  COACH_BEAT_MAX_LEN,
  COACH_CLEAN_BEAT_MAX_LEN,
  COACH_LANE_WIDTH,
} from './spokenBeats';
export type { CoachHandoff } from './spokenBeats';
export {
  resolvePracticeCoachBeats,
  padPracticeBeats,
} from './practiceCoachBeats';
export type { PracticeCoachBeats } from './practiceCoachBeats';
export {
  buildOutcomeBeatScript,
  parseCoachBeatCues,
  talkTextsFromScript,
  COACH_POST_REACTION_PAUSE_MS,
  DEFAULT_WRONG_REACTION_LINE,
  DEFAULT_CORRECT_REACTION_LINE,
  DEFAULT_WRONG_GUIDE_LINE,
  DEFAULT_CORRECT_GUIDE_LINE,
} from './coachBeatScript';
export type { CoachBeatCue, CoachReactionOutcome } from './coachBeatScript';
export {
  unlockCoachAudio,
  stopCoachSpeech,
  prefetchCoachBeat,
  speakCoachBeats,
} from './speakBeats';
