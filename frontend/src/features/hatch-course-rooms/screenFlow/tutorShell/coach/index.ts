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
  COACH_LANE_WIDTH,
} from './spokenBeats';
export {
  resolvePracticeCoachBeats,
  padPracticeBeats,
} from './practiceCoachBeats';
export type { PracticeCoachBeats } from './practiceCoachBeats';
export {
  unlockCoachAudio,
  stopCoachSpeech,
  prefetchCoachBeat,
  speakCoachBeats,
} from './speakBeats';
