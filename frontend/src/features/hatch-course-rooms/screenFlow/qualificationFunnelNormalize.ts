import type { QualificationFunnelProspect } from "./screenFlowTypes";

/** Read first non-empty string among alternate JSON keys (API / legacy shapes). */
function pickStr(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

/** Some generators nest cues under `characteristics` / `characteristic`. */
function nestedCueBag(o: Record<string, unknown>): Record<string, unknown> | null {
  const ch = o.characteristics ?? o.characteristic;
  if (ch && typeof ch === "object" && !Array.isArray(ch)) {
    return ch as Record<string, unknown>;
  }
  return null;
}

function pickPersonField(
  o: Record<string, unknown>,
  nested: Record<string, unknown> | null,
  keys: string[]
): string {
  const a = pickStr(o, keys);
  if (a) return a;
  return nested ? pickStr(nested, keys) : "";
}

/**
 * Raw `prospects` array from block content — top-level or under `payload` (LLM / copy-paste shapes).
 */
export function qualificationFunnelProspectsRawFromContent(content: Record<string, unknown>): unknown[] {
  const top = content.prospects;
  if (Array.isArray(top) && top.length > 0) return top;
  const payload = content.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const inner = (payload as Record<string, unknown>).prospects;
    if (Array.isArray(inner)) return inner;
  }
  return Array.isArray(top) ? top : [];
}

/**
 * Normalize a single prospect from stored block content so the funnel UI always
 * receives person-first fields regardless of camelCase vs snake_case or older key names.
 */
export function normalizeQualificationProspect(raw: unknown): QualificationFunnelProspect {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const nested = nestedCueBag(o);
  const displayName = pickStr(o, ["displayName", "display_name", "name"]);
  const painOrGoal = pickPersonField(o, nested, [
    "painOrGoal",
    "pain_or_goal",
    "painGoal",
    "need",
    "pain",
    "goal",
    "pain_goal",
    "theirNeed",
    "their_need",
  ]);
  const styleCue = pickPersonField(o, nested, [
    "styleCue",
    "style_cue",
    "howTheyBuy",
    "how_they_buy",
    "buyingStyle",
    "buying_style",
    "style",
    "buyingStyleCue",
    "buying_style_cue",
  ]);
  const personalStake = pickPersonField(o, nested, [
    "personalStake",
    "personal_stake",
    "stake",
    "whatsAtStake",
    "whats_at_stake",
    "accountability",
    "whatsAtStakeForThem",
    "what_s_at_stake",
  ]);
  const hint = pickStr(o, ["hint"]) || undefined;
  const companySize = pickStr(o, ["companySize", "company_size"]) || undefined;
  const techStack = pickStr(o, ["techStack", "tech_stack"]) || undefined;
  const teamStructure = pickStr(o, ["teamStructure", "team_structure"]) || undefined;
  const verdictRaw = pickStr(o, ["correctVerdict", "correct_verdict"]).toLowerCase();
  const correctVerdict: "qualify" | "disqualify" =
    verdictRaw === "disqualify" ? "disqualify" : "qualify";

  return {
    displayName: displayName || "Prospect",
    painOrGoal: painOrGoal || undefined,
    styleCue: styleCue || undefined,
    personalStake: personalStake || undefined,
    correctVerdict,
    hint,
    companySize,
    techStack,
    teamStructure,
  };
}

export function normalizeQualificationFunnelContent(
  content: Record<string, unknown>
): Record<string, unknown> {
  const raw = qualificationFunnelProspectsRawFromContent(content);
  const payload = content.payload;
  const inner =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  const instruction =
    (typeof content.instruction === "string" && content.instruction.trim()
      ? content.instruction
      : undefined) ??
    (inner && typeof inner.instruction === "string" ? inner.instruction : undefined);
  const initialRaw =
    content.initialScore ??
    (inner ? (inner.initialScore ?? inner.initial_score) : undefined);
  const initialScore = typeof initialRaw === "number" ? initialRaw : undefined;

  const { payload: _omit, ...rest } = content;
  return {
    ...rest,
    ...(instruction !== undefined ? { instruction } : {}),
    ...(initialScore !== undefined ? { initialScore } : {}),
    prospects: raw.map((p) => normalizeQualificationProspect(p)),
  };
}

/** True if raw JSON has any editable qualification-funnel prospect data. */
export function rawQualificationProspectHasData(raw: unknown): boolean {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const nested = nestedCueBag(o);
  const personKeys = [
    ["displayName", "display_name", "name"],
    [
      "painOrGoal",
      "pain_or_goal",
      "painGoal",
      "need",
      "pain",
      "goal",
      "pain_goal",
      "theirNeed",
      "their_need",
    ],
    [
      "styleCue",
      "style_cue",
      "howTheyBuy",
      "how_they_buy",
      "buyingStyle",
      "buying_style",
      "style",
      "buyingStyleCue",
      "buying_style_cue",
    ],
    [
      "personalStake",
      "personal_stake",
      "stake",
      "whatsAtStake",
      "whats_at_stake",
      "accountability",
      "whatsAtStakeForThem",
      "what_s_at_stake",
    ],
  ] as const;
  const hasPerson = personKeys.some(
    (keys) => pickStr(o, [...keys]) || (nested ? pickStr(nested, [...keys]) : "")
  );
  return Boolean(
    hasPerson ||
      pickStr(o, ["companySize", "company_size"]) ||
      pickStr(o, ["techStack", "tech_stack"]) ||
      pickStr(o, ["teamStructure", "team_structure"])
  );
}
