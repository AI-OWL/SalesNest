import {
  asNumber,
  asString,
  isConversationMoveId,
  isPersonalityType,
  isPushPause,
  isRecord,
  isTensionLevel,
  type CatalogStructuredFormType,
} from './catalogFormShared'

function arrayOfRecords(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord)
}

/** True when content is empty/new or matches the expected catalog shape well enough for the form. */
export function canUseCatalogStructuredForm(
  blockType: CatalogStructuredFormType,
  content: Record<string, unknown>,
): boolean {
  switch (blockType) {
    case 'activity_personality_jukebox':
      return canEditPersonalityJukebox(content)
    case 'activity_push_or_pause':
      return canEditPushOrPause(content)
    case 'activity_wire_tap':
      return canEditWireTap(content)
    case 'arena_intro':
      return canEditArenaIntro(content)
    case 'activity_iceberg_dig':
      return canEditIcebergDig(content)
    case 'activity_conversation_mix':
      return canEditConversationMix(content)
    case 'situation_brief':
    case 'situation_brief_2':
      return canEditSituationBrief(content)
    case 'arena_call':
      return canEditArenaCall(content)
    case 'arena_mentor':
      return canEditArenaMentor(content)
    default:
      return false
  }
}

export function canEditPersonalityJukebox(content: Record<string, unknown>): boolean {
  if (!('rounds' in content) || content.rounds == null) return true
  if (!Array.isArray(content.rounds)) return false
  for (const round of content.rounds) {
    if (!isRecord(round)) return false
    if ('tracks' in round && round.tracks != null) {
      if (!Array.isArray(round.tracks)) return false
      if (round.tracks.length !== 0 && round.tracks.length !== 4) return false
      if (!round.tracks.every(isRecord)) return false
    }
  }
  return true
}

export function canEditPushOrPause(content: Record<string, unknown>): boolean {
  if (!('scenarios' in content) || content.scenarios == null) return true
  if (!Array.isArray(content.scenarios)) return false
  for (const row of content.scenarios) {
    if (!isRecord(row)) return false
    if ('tension' in row && row.tension != null && !isTensionLevel(row.tension) && asString(row.tension) !== '') {
      // allow empty string during edit; reject unknown enums
      if (typeof row.tension === 'string' && row.tension.trim() && !isTensionLevel(row.tension)) return false
    }
    if ('correct' in row && row.correct != null && asString(row.correct) !== '') {
      if (!isPushPause(row.correct)) return false
    }
  }
  return true
}

export function canEditWireTap(content: Record<string, unknown>): boolean {
  if ('lines' in content && content.lines != null && !Array.isArray(content.lines)) return false
  if ('signals' in content && content.signals != null && !Array.isArray(content.signals)) return false
  if (Array.isArray(content.lines) && !content.lines.every(isRecord)) return false
  if (Array.isArray(content.signals) && !content.signals.every(isRecord)) return false
  if ('totalDuration' in content && content.totalDuration != null) {
    if (typeof content.totalDuration !== 'number' && typeof content.totalDuration !== 'string') return false
  }
  return true
}

export function canEditArenaIntro(content: Record<string, unknown>): boolean {
  if ('stages' in content && content.stages != null) {
    if (!Array.isArray(content.stages)) return false
    if (!content.stages.every(isRecord)) return false
  }
  return true
}

export function canEditIcebergDig(content: Record<string, unknown>): boolean {
  if ('rounds' in content && content.rounds != null) {
    if (!Array.isArray(content.rounds)) return false
    for (const round of content.rounds) {
      if (!isRecord(round)) return false
      if ('probes' in round && round.probes != null) {
        if (!Array.isArray(round.probes)) return false
        if (round.probes.length !== 0 && round.probes.length !== 3) return false
        if (!round.probes.every(isRecord)) return false
      }
    }
  }
  return true
}

export function canEditConversationMix(content: Record<string, unknown>): boolean {
  if (!('rounds' in content) || content.rounds == null) return true
  if (!Array.isArray(content.rounds)) return false
  for (const round of content.rounds) {
    if (!isRecord(round)) return false
    if ('personality' in round && round.personality != null && asString(round.personality) !== '') {
      if (!isPersonalityType(round.personality)) return false
    }
    if ('cues' in round && round.cues != null) {
      if (!Array.isArray(round.cues)) return false
      if (round.cues.length !== 0 && round.cues.length !== 3) return false
      if (!round.cues.every((c) => typeof c === 'string')) return false
    }
    if ('correctItemIds' in round && round.correctItemIds != null) {
      if (!Array.isArray(round.correctItemIds)) return false
      if (round.correctItemIds.some((id) => typeof id === 'string' && id && !isConversationMoveId(id))) {
        return false
      }
    }
    if ('optionIds' in round && round.optionIds != null) {
      if (!Array.isArray(round.optionIds)) return false
      if (round.optionIds.some((id) => typeof id === 'string' && id && !isConversationMoveId(id))) {
        return false
      }
    }
  }
  return true
}

export function canEditSituationBrief(content: Record<string, unknown>): boolean {
  if ('profile' in content && content.profile != null) {
    if (!isRecord(content.profile)) return false
    const profile = content.profile
    if ('experience' in profile && profile.experience != null) {
      if (!arrayOfRecords(profile.experience)) return false
    }
    if ('intelPills' in profile && profile.intelPills != null) {
      if (!arrayOfRecords(profile.intelPills)) return false
    }
    if ('stressLevel' in profile && profile.stressLevel != null) {
      const n = asNumber(profile.stressLevel, NaN)
      if (!Number.isFinite(n)) return false
    }
  }
  if ('stageIndex' in content && content.stageIndex != null) {
    if (typeof content.stageIndex !== 'number' && typeof content.stageIndex !== 'string') return false
  }
  return true
}

export function canEditArenaCall(content: Record<string, unknown>): boolean {
  // Flat object , reject only if a known field has a clearly wrong type
  if ('timeLimitSeconds' in content && content.timeLimitSeconds != null) {
    if (typeof content.timeLimitSeconds !== 'number' && typeof content.timeLimitSeconds !== 'string') {
      return false
    }
  }
  for (const key of ['stageTitle', 'prospectName', 'prospectSubtitle', 'instruction', 'voicePlaceholder'] as const) {
    if (key in content && content[key] != null && typeof content[key] !== 'string') return false
  }
  return true
}

export function canEditArenaMentor(content: Record<string, unknown>): boolean {
  if ('quickQuestions' in content && content.quickQuestions != null) {
    if (!Array.isArray(content.quickQuestions)) return false
    if (!content.quickQuestions.every((q) => typeof q === 'string')) return false
  }
  if ('isLastStage' in content && content.isLastStage != null && typeof content.isLastStage !== 'boolean') {
    return false
  }
  return true
}
