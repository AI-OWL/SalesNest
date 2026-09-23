import type { CompanyOverviewBrief, IntroScreenPayload } from "./screenFlowTypes";

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((x) => String(x).trim()).filter(Boolean);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function parseCompanyOverview(rec: Record<string, unknown> | null): CompanyOverviewBrief | undefined {
  if (!rec) return undefined;
  const learnItems = stringArray(rec.learnItems);
  const outcomes = stringArray(rec.outcomes);
  const certificationCriteria = stringArray(rec.certificationCriteria);
  if (learnItems.length === 0 && outcomes.length === 0 && certificationCriteria.length === 0) {
    return undefined;
  }
  return {
    learnHeading: typeof rec.learnHeading === "string" ? rec.learnHeading : undefined,
    learnItems,
    outcomesHeading: typeof rec.outcomesHeading === "string" ? rec.outcomesHeading : undefined,
    outcomes,
    certificationHeading:
      typeof rec.certificationHeading === "string" ? rec.certificationHeading : undefined,
    certificationIntro: typeof rec.certificationIntro === "string" ? rec.certificationIntro : undefined,
    certificationCriteriaHeading:
      typeof rec.certificationCriteriaHeading === "string"
        ? rec.certificationCriteriaHeading
        : undefined,
    certificationCriteria,
  };
}

/** Unwrap nested `payload` and hoist company-overview fields for intro screens. */
export function normalizeIntroPayload(raw: Record<string, unknown>): IntroScreenPayload {
  let p: Record<string, unknown> = { ...raw };
  const nested = asRecord(p.payload);
  if (nested) {
    p = { ...nested, ...p };
    delete p.payload;
  }

  const rawTitle = String(p.title ?? "Module intro").trim() || "Module intro";
  const titleAccent =
    typeof p.titleAccent === "string" && p.titleAccent.trim()
      ? p.titleAccent.trim()
      : undefined;
  // Reconstruct full module name when generators split first word into title / rest into titleAccent.
  const title =
    titleAccent && !rawTitle.toLowerCase().includes(titleAccent.toLowerCase())
      ? `${rawTitle} ${titleAccent}`.trim()
      : rawTitle;
  const body = typeof p.body === "string" ? p.body : "";
  const subtitle = typeof p.subtitle === "string" ? p.subtitle : undefined;
  const whatYoullDo = stringArray(p.whatYoullDo);

  let companyOverview = parseCompanyOverview(asRecord(p.companyOverview));
  const topLearn = stringArray(p.learnItems);
  const topOutcomes = stringArray(p.outcomes);

  if (!companyOverview && (topLearn.length > 0 || topOutcomes.length > 0)) {
    companyOverview = {
      learnHeading: "In this module, you'll learn:",
      learnItems: topLearn,
      outcomesHeading: "By the end of this module you should be able to:",
      outcomes: topOutcomes,
      certificationHeading: "Certification preview",
      certificationIntro:
        typeof p.certificationIntro === "string" ? p.certificationIntro : undefined,
      certificationCriteriaHeading:
        typeof p.certificationCriteriaHeading === "string"
          ? p.certificationCriteriaHeading
          : undefined,
      certificationCriteria: stringArray(p.certificationCriteria),
    };
  }

  const existingObjectives = Array.isArray(p.objectives)
    ? (p.objectives as Array<{ num?: string; text?: string; tag?: string }>)
        .map((o, i) => ({
          num: String(o.num ?? i + 1).padStart(2, "0"),
          text: String(o.text ?? "").trim(),
          tag: String(o.tag ?? ""),
        }))
        .filter((o) => o.text.length > 0)
    : [];

  let objectives = existingObjectives;
  if (objectives.length === 0 && whatYoullDo.length > 0) {
    objectives = whatYoullDo.map((text, i) => ({
      num: String(i + 1).padStart(2, "0"),
      text,
      tag: "",
    }));
  }
  if (objectives.length === 0 && companyOverview?.outcomes?.length) {
    objectives = companyOverview.outcomes.map((text, i) => ({
      num: String(i + 1).padStart(2, "0"),
      text,
      tag: "",
    }));
  }
  if (objectives.length === 0 && companyOverview?.learnItems?.length) {
    objectives = companyOverview.learnItems.map((text, i) => ({
      num: String(i + 1).padStart(2, "0"),
      text,
      tag: "LEARN",
    }));
  }

  const rewardRaw = asRecord(p.reward);
  const reward =
    rewardRaw && typeof rewardRaw.text === "string"
      ? {
          icon: String(rewardRaw.icon ?? "🎯"),
          label: String(rewardRaw.label ?? "Reward"),
          text: String(rewardRaw.text),
        }
      : undefined;

  return {
    title,
    body,
    subtitle,
    titleAccent: undefined,
    moduleLabel: typeof p.moduleLabel === "string" ? p.moduleLabel : undefined,
    whatYoullDo: whatYoullDo.length ? whatYoullDo : undefined,
    companyOverview,
    objectives: objectives.length ? objectives : undefined,
    reward,
    accentColor: p.accentColor === "red" || p.accentColor === "cyan" ? p.accentColor : undefined,
    buildingSvg: p.buildingSvg as IntroScreenPayload["buildingSvg"],
    onEnter: typeof p.onEnter === "function" ? (p.onEnter as () => void) : undefined,
    floorLabel:
      typeof p.floorLabel === "string" && p.floorLabel.trim()
        ? p.floorLabel.trim()
        : "Module overview",
    missionTitle:
      typeof p.missionTitle === "string" && p.missionTitle.trim()
        ? p.missionTitle.trim()
        : objectives.length
          ? "What you'll do"
          : "About this module",
    estimatedMinutes:
      typeof p.estimatedMinutes === "number" && Number.isFinite(p.estimatedMinutes)
        ? Math.max(0, Math.round(p.estimatedMinutes))
        : typeof p.estMinutes === "number" && Number.isFinite(p.estMinutes)
          ? Math.max(0, Math.round(p.estMinutes as number))
          : undefined,
  };
}
