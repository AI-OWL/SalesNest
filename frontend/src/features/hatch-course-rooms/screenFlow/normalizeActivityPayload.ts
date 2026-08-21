/**
 * Coerce stored / LLM activity JSON into shapes the learner UI expects.
 * Mirrors backend activity_payload_coerce.py.
 */

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function boolish(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    return v === 'true' || v === '1' || v === 'yes' || v === 'strong' || v === 'right' || v === 'correct';
  }
  return false;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function unwrap(blockType: string, raw: unknown): JsonRecord {
  if (Array.isArray(raw)) {
    if (blockType === 'activity_pitch_judge') return { pitches: raw };
    return { rounds: raw };
  }

  let content = asRecord(raw);
  const nestedType = asRecord(content[blockType]);
  if (Object.keys(nestedType).length > 0 && Object.keys(content).length === 1) {
    content = nestedType;
  }

  for (const key of ['payload', 'content', 'data', 'screen'] as const) {
    const wrapped = asRecord(content[key]);
    if (
      Object.keys(wrapped).length > 0 &&
      (Object.keys(content).length === 1 ||
        'pitches' in wrapped ||
        'rounds' in wrapped ||
        'scenarios' in wrapped ||
        'script' in wrapped ||
        'transcript' in wrapped ||
        'featurePrompt' in wrapped ||
        'soWhatPrompts' in wrapped ||
        'prompts' in wrapped ||
        'questions' in wrapped)
    ) {
      content = wrapped;
      break;
    }
  }

  return content;
}

function coercePitchJudge(content: JsonRecord): JsonRecord {
  let raw = content.pitches;
  if (!Array.isArray(raw)) {
    raw = content.items ?? content.cards ?? content.examples ?? [];
  }

  const pitches = asList(raw)
    .map((item) => {
      if (typeof item === 'string' && item.trim()) {
        return { text: item.trim(), isStrong: false };
      }
      const row = asRecord(item);
      const text =
        str(row.text) || str(row.quote) || str(row.pitch) || str(row.content) || str(row.body);
      if (!text) return null;
      const isStrong =
        row.isStrong !== undefined
          ? boolish(row.isStrong)
          : boolish(row.is_strong ?? row.strong ?? row.correct);
      return {
        text,
        isStrong,
        ...(str(row.feedback) ? { feedback: str(row.feedback) } : {}),
        ...(str(row.tag) ? { tag: str(row.tag) } : {}),
        ...(str(row.verdict) ? { verdict: str(row.verdict) } : {}),
      };
    })
    .filter(Boolean);

  return pitches.length ? { ...content, pitches } : content;
}

function promptLine(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  const row = asRecord(value);
  return str(row.prompt) || str(row.text) || str(row.question) || str(row.body);
}

function coerceSoWhat(content: JsonRecord): JsonRecord {
  let prompts = asList(content.soWhatPrompts).map(promptLine).filter(Boolean);
  if (!prompts.length) {
    prompts = asList(content.prompts ?? content.questions ?? content.ladder)
      .map(promptLine)
      .filter(Boolean);
  }
  const featurePrompt =
    str(content.featurePrompt) ||
    str(content.feature_prompt) ||
    str(content.prompt) ||
    str(content.instruction) ||
    str(content.opening);
  const out: JsonRecord = { ...content };
  if (featurePrompt) out.featurePrompt = featurePrompt;
  if (prompts.length > 0) {
    while (prompts.length < 3) {
      prompts.push('So what does that mean for the buyer?');
    }
    out.soWhatPrompts = prompts.slice(0, 3);
  }
  return out;
}

function coerceSignalDecoder(content: JsonRecord): JsonRecord {
  let signals = asList(content.signals).map((s) => str(s)).filter(Boolean);
  let meanings = asList(content.meanings).map((m) => str(m)).filter(Boolean);
  if (!signals.length) {
    signals = asList(content.items ?? content.statements).map((s) => str(s)).filter(Boolean);
  }
  if (!meanings.length) {
    meanings = asList(content.decoded ?? content.intents).map((m) => str(m)).filter(Boolean);
  }
  const out: JsonRecord = { ...content };
  if (signals.length) out.signals = signals;
  if (meanings.length) out.meanings = meanings;
  if (Array.isArray(content.pairs)) out.pairs = content.pairs;
  return out;
}

function coerceIcebergDig(content: JsonRecord): JsonRecord {
  const out = coerceListField(content, 'rounds', ['items', 'layers']);
  const surface =
    str(content.initialSurface) || str(content.surface) || str(content.surfaceText) || str(content.opening);
  if (surface) out.initialSurface = surface;
  return out;
}

function coerceListField(content: JsonRecord, field: string, aliases: string[]): JsonRecord {
  let list = content[field];
  if (!Array.isArray(list)) {
    for (const alias of aliases) {
      if (Array.isArray(content[alias])) {
        list = content[alias];
        break;
      }
    }
  }
  return Array.isArray(list) && list.length ? { ...content, [field]: list } : content;
}

export function normalizeActivityPayload(
  blockType: string,
  raw: unknown,
): JsonRecord {
  if (!blockType.startsWith('activity_')) {
    return asRecord(raw);
  }

  const content = unwrap(blockType, raw);
  if (!Object.keys(content).length) return content;

  if (
    Array.isArray(content.learningContentItems) &&
    !content.pitches &&
    !content.rounds &&
    !content.scenarios
  ) {
    return content;
  }

  switch (blockType) {
    case 'activity_pitch_judge':
      return coercePitchJudge(content);
    case 'activity_so_what':
      return coerceSoWhat(content);
    case 'activity_personality_jukebox':
    case 'activity_iceberg_dig':
      return coerceIcebergDig(content);
    case 'activity_conversation_mix':
      return coerceListField(content, 'rounds', ['items', 'scenarios']);
    case 'activity_push_or_pause':
      return coerceListField(content, 'scenarios', ['items', 'rounds']);
    case 'activity_call_kill':
      return coerceListField(content, 'script', ['steps', 'rounds']);
    case 'activity_objection_autopsy':
      return coerceListField(content, 'transcript', ['lines', 'messages']);
    case 'activity_qualification_funnel':
      return coerceListField(content, 'prospects', ['items', 'cards']);
    case 'activity_linkedin_autopsy':
      return coerceListField(content, 'profileSections', ['sections', 'items']);
    case 'activity_wire_tap': {
      let out = coerceListField(content, 'lines', ['transcript', 'script']);
      out = coerceListField(out, 'signals', ['items']);
      return out;
    }
    case 'activity_signal_decoder':
      return coerceSignalDecoder(content);
    default:
      return content;
  }
}

export function activityPayloadHasContent(blockType: string, payload: JsonRecord): boolean {
  switch (blockType) {
    case 'activity_pitch_judge':
      return Array.isArray(payload.pitches) && payload.pitches.length > 0;
    case 'activity_so_what': {
      const prompts = asList(payload.soWhatPrompts);
      return (
        str(payload.featurePrompt).length > 0 ||
        prompts.some((p) => promptLine(p).length > 0)
      );
    }
    case 'activity_iceberg_dig':
      return (
        str(payload.initialSurface).length > 0 &&
        Array.isArray(payload.rounds) &&
        payload.rounds.length > 0
      );
    case 'activity_signal_decoder':
      return (
        Array.isArray(payload.signals) &&
        payload.signals.length > 0 &&
        Array.isArray(payload.meanings) &&
        payload.meanings.length > 0 &&
        Array.isArray(payload.pairs) &&
        payload.pairs.length > 0
      );
    case 'activity_wire_tap':
      return (
        Array.isArray(payload.lines) &&
        payload.lines.length > 0 &&
        Array.isArray(payload.signals) &&
        payload.signals.length > 0
      );
    case 'activity_push_or_pause':
      return Array.isArray(payload.scenarios) && payload.scenarios.length > 0;
    case 'activity_call_kill':
      return Array.isArray(payload.script) && payload.script.length > 0;
    case 'activity_objection_autopsy':
      return Array.isArray(payload.transcript) && payload.transcript.length > 0;
    case 'activity_qualification_funnel':
      return Array.isArray(payload.prospects) && payload.prospects.length > 0;
    case 'activity_linkedin_autopsy':
      return Array.isArray(payload.profileSections) && payload.profileSections.length > 0;
    default:
      return Array.isArray(payload.rounds) && payload.rounds.length > 0;
  }
}
