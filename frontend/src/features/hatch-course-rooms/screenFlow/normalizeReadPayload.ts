/**
 * Maps legacy read block JSON into StandardReadPayload for StandardReadLesson.
 */

import type { StandardReadMoment, StandardReadPayload, StandardReadMomentKind } from './standardReadTypes';
import { sanitizeMomentCaption, sanitizeReadMoments } from './sanitizeReadCaptions';

type JsonRecord = Record<string, unknown>;

const PENDING_TEXT = 'Lesson content is being prepared.';

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function joinLines(parts: string[]): string {
  return parts.filter(Boolean).join('\n');
}

function humanizeField(name: string): string {
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

function isGoodLabel(label: string): boolean {
  const l = label.toLowerCase();
  return /\b(good|strong|effective|prefer)\b/.test(l);
}

function isBadLabel(label: string): boolean {
  const l = label.toLowerCase();
  return /\b(bad|weak|ineffective|avoid|poor)\b/.test(l);
}

/** Collapse excess blank lines; keep ## / bullets / numbers for renderStyledBlock. */
function stripBlockMarkdownMarkers(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n').trim()
}

/** Labels only — strip inline marks so section titles stay clean. */
function stripMarkdownSyntax(text: string): string {
  return stripBlockMarkdownMarkers(text)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[•*-]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/<\/?u>/gi, '')
    .trim()
}

function objectValuesToSections(obj: JsonRecord): JsonRecord[] {
  const out: JsonRecord[] = [];
  for (const [key, value] of Object.entries(obj)) {
    // Feature 1 nested pack — not a teaching section.
    if (key === 'postReadCheck') continue;
    const row = asRecord(value);
    if (str(row.heading) || str(row.body) || str(row.content)) {
      out.push(row);
    }
  }
  return out;
}

function hasInnerStructure(obj: JsonRecord): boolean {
  return (
    asList(obj.sections).length > 0 ||
    asList(obj.reading_sections).length > 0 ||
    asList(obj.read).length > 0 ||
    asList(obj.cards).length > 0 ||
    asList(obj.columns).length > 0 ||
    asList(obj.blocks).length > 0 ||
    asList(obj.learningContentItems).length > 0 ||
    Array.isArray(obj.lesson) ||
    !!str(obj.body) ||
    obj.concepts != null ||
    obj.traits != null ||
    objectValuesToSections(obj).length > 0
  );
}

function promoteSectionArrays(obj: JsonRecord): JsonRecord {
  const next = { ...obj };
  if (!asList(next.sections).length) {
    if (asList(next.reading_sections).length) {
      next.sections = next.reading_sections;
    } else if (Array.isArray(next.read)) {
      next.sections = next.read;
    } else {
      const readNode = asRecord(next.read);
      if (asList(readNode.sections).length) {
        next.sections = readNode.sections;
      }
    }
    if (!asList(next.sections).length && Array.isArray(next.lesson)) {
      next.sections = next.lesson;
    }
    if (!asList(next.sections).length) {
      const derived = objectValuesToSections(next);
      if (derived.length) next.sections = derived;
    }
  }
  return next;
}

function mergeUnwrapped(current: JsonRecord, inner: JsonRecord, titleFallback?: string): JsonRecord {
  const next = { ...current, ...inner };
  const title =
    str(inner.title) ||
    str(current.title) ||
    str(titleFallback) ||
    str(current.screen_title) ||
    str(current.screenTitle);
  if (title) next.title = title;
  return next;
}

/** Descend into screen / content / lesson wrappers before shape detection. */
function unwrapReadPayload(raw: JsonRecord): JsonRecord {
  let current = { ...raw };

  for (let depth = 0; depth < 8; depth++) {
    let changed = false;

    const screen = asRecord(current.screen);
    if (Object.keys(screen).length) {
      const title = str(screen.title) || str(current.title);
      const screenContentRaw = screen.content;

      if (Array.isArray(screenContentRaw)) {
        current = mergeUnwrapped(current, { sections: screenContentRaw, title });
        for (const key of ['good_example', 'bad_example', 'goodExample', 'badExample'] as const) {
          if (screen[key] !== undefined) current[key] = screen[key];
        }
        delete current.screen;
        changed = true;
      } else {
        const screenContent = promoteSectionArrays(asRecord(screenContentRaw));
        if (asList(screenContent.sections).length) {
          current = mergeUnwrapped(current, { ...screenContent, title });
          delete current.screen;
          changed = true;
        } else if (hasInnerStructure(screenContent)) {
          current = mergeUnwrapped(current, promoteSectionArrays({ ...screenContent, title }));
          delete current.screen;
          changed = true;
        } else if (hasInnerStructure(screen)) {
          current = mergeUnwrapped(current, promoteSectionArrays({ ...screen, title }));
          delete current.screen;
          changed = true;
        }
      }
    }

    if (!changed) {
      const lesson = asRecord(current.lesson);
      if (Object.keys(lesson).length) {
        const title = str(lesson.title) || str(current.title);
        const next: JsonRecord = { ...current, title };
        const lessonContent = lesson.content;
        if (Array.isArray(lessonContent)) {
          next.sections = lessonContent;
        } else {
          const lc = asRecord(lessonContent);
          if (asList(lc.sections).length) {
            Object.assign(next, lc);
          } else {
            const derived = objectValuesToSections(lc);
            if (derived.length) next.sections = derived;
          }
        }
        for (const key of ['good_example', 'bad_example', 'goodExample', 'badExample'] as const) {
          if (lesson[key] !== undefined) next[key] = lesson[key];
        }
        delete next.lesson;
        current = next;
        changed = true;
      }
    }

    if (!changed && current.content !== undefined) {
      const contentVal = current.content;
      if (Array.isArray(contentVal)) {
        current = { ...current, sections: contentVal };
        delete current.content;
        changed = true;
      } else if (typeof contentVal === 'object' && contentVal !== null) {
        const contentObj = promoteSectionArrays(asRecord(contentVal));
        if (Object.keys(contentObj).length) {
          const title = str(contentObj.title) || str(current.title);
          if (asList(contentObj.sections).length) {
            current = mergeUnwrapped(current, { ...contentObj, title });
            delete current.content;
            changed = true;
          } else {
            const derived = objectValuesToSections(contentObj);
            if (derived.length) {
              current = { ...current, title, sections: derived };
              delete current.content;
              changed = true;
            }
          }
        }
      }
    }

    if (!changed) {
      const lessonContent = asRecord(current.lesson_content);
      if (Object.keys(lessonContent).length) {
        const promoted = promoteSectionArrays(lessonContent);
        if (asList(promoted.sections).length) {
          current = {
            ...current,
            ...promoted,
            title: str(promoted.title) || str(current.screen_title) || str(current.screenTitle) || str(current.title),
          };
          delete current.lesson_content;
          changed = true;
        } else {
          const derived = objectValuesToSections(lessonContent);
          if (derived.length) {
            current = {
              ...current,
              sections: derived,
              title: str(lessonContent.title) || str(current.screen_title) || str(current.screenTitle) || str(current.title),
            };
            delete current.lesson_content;
            changed = true;
          }
        }
      }
    }

    if (!changed) break;
  }

  if (!str(current.title)) {
    const promoted = str(current.screen_title) || str(current.screenTitle);
    if (promoted) current.title = promoted;
  }

  return current;
}

function normalizeMarkdown(raw: JsonRecord): StandardReadMoment[] {
  const md = str(raw.markdown);
  if (!md) return [];

  const parts = md.split(/(?=^#{1,2}\s)/m).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) {
    // Keep **bold** / _italic_ / <u> for StandardReadLesson inline rendering.
    const text = stripBlockMarkdownMarkers(md);
    return text ? [{ kind: 'point', text }] : [];
  }

  const moments: StandardReadMoment[] = [];
  for (const part of parts) {
    const lines = part.split('\n');
    const headerMatch = lines[0]?.match(/^#{1,2}\s+(.*)/);
    const label = headerMatch ? stripMarkdownSyntax(headerMatch[1]) : undefined;
    const bodyText = stripBlockMarkdownMarkers(
      (headerMatch ? lines.slice(1) : lines).join('\n').trim(),
    );
    if (bodyText) {
      moments.push({ kind: 'point', ...(label ? { label } : {}), text: bodyText });
    }
  }
  return moments;
}

function finalize(payload: StandardReadPayload): StandardReadPayload {
  const title = str(payload.title) || 'Read';
  const moments = sanitizeReadMoments(
    payload.moments.filter((m) => {
      const text = str(m.text);
      return text.length > 0 && text !== title;
    }),
  );
  if (!moments.length) {
    return { title, eyebrow: payload.eyebrow, moments: [{ kind: 'point', text: PENDING_TEXT }] };
  }
  return { title, eyebrow: payload.eyebrow, moments };
}

function baseMeta(raw: JsonRecord, blockTitle?: string): Pick<StandardReadPayload, 'title' | 'eyebrow'> {
  return {
    title:
      str(raw.title) ||
      str(raw.screen_title) ||
      str(raw.screenTitle) ||
      str(raw.lesson_title) ||
      str(raw.topic) ||
      str(raw.__blockTitle) ||
      str(blockTitle) ||
      'Read',
    eyebrow: str(raw.eyebrow) || str(raw.lessonLabel) || str(raw.label) || undefined,
  };
}

const CANONICAL_MOMENT_KINDS = new Set<StandardReadMomentKind>(['point', 'quote', 'avoid']);

/** Passthrough for payloads already in canonical { title, eyebrow, moments } shape. */
function normalizeCanonicalMoments(raw: JsonRecord): StandardReadMoment[] | null {
  const momentsRaw = raw.moments;
  if (!Array.isArray(momentsRaw) || momentsRaw.length === 0) {
    return null;
  }

  const valid = momentsRaw.every((m) => {
    const row = asRecord(m);
    return (
      CANONICAL_MOMENT_KINDS.has(row.kind as StandardReadMomentKind) &&
      typeof row.text === 'string' &&
      row.text.trim().length > 0
    );
  });
  if (!valid) {
    return null;
  }

  return momentsRaw.map((m) => {
    const row = asRecord(m);
    const kind = row.kind as StandardReadMomentKind;
    const caption = sanitizeMomentCaption(
      kind,
      typeof row.caption === 'string' ? row.caption : undefined,
    );
    return {
      kind,
      text: str(row.text),
      ...(typeof row.label === 'string' && row.label.trim() ? { label: row.label.trim() } : {}),
      ...(caption ? { caption } : {}),
    };
  });
}

function joinListItems(items: string[]): string {
  return items
    .map((item) => item.replace(/^\s*[•*-]\s+/, '').trim())
    .filter(Boolean)
    .map((item) => `• ${item}`)
    .join('\n');
}

function pushLabeledItems(
  moments: StandardReadMoment[],
  label: string | undefined,
  items: unknown[],
): void {
  const lines = items.map((item) => str(item)).filter(Boolean);
  if (!lines.length) return;
  moments.push({
    kind: 'point',
    ...(label ? { label } : {}),
    text: joinListItems(lines),
  });
}

function pushListMoments(
  moments: StandardReadMoment[],
  items: unknown[],
  defaultLabel?: string,
): void {
  for (const item of items) {
    if (typeof item === 'string') {
      const text = str(item);
      if (text) {
        moments.push({
          kind: 'point',
          ...(defaultLabel ? { label: defaultLabel } : {}),
          text,
        });
      }
      continue;
    }
    const row = asRecord(item);
    const text = str(row.body) || str(row.content) || str(row.text);
    const label = str(row.heading) || str(row.title) || defaultLabel;
    if (text) {
      moments.push({
        kind: 'point',
        ...(label ? { label } : {}),
        text,
      });
    }
  }
}

function hasConceptsShape(raw: JsonRecord): boolean {
  return !!(raw.concepts || raw.keyTakeaway || raw.painSignals || raw.prospectDossier);
}

function normalizeConceptsShape(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  if (str(raw.body)) {
    moments.push({ kind: 'point', text: str(raw.body) });
  }
  pushListMoments(moments, asList(raw.concepts), 'Key concepts');
  pushListMoments(moments, asList(raw.examples), 'Example');
  if (str(raw.keyTakeaway)) {
    moments.push({ kind: 'point', label: 'Key takeaway', text: str(raw.keyTakeaway) });
  }
  const pains = asList(raw.painSignals).map((x) => str(x)).filter(Boolean);
  if (pains.length) {
    moments.push({ kind: 'point', label: 'Pain signals', text: pains.join('\n') });
  }
  const dossier = asRecord(raw.prospectDossier);
  if (Object.keys(dossier).length) {
    const lines = Object.entries(dossier)
      .map(([k, v]) => {
        const s = str(v);
        return s ? `${humanizeField(k)}: ${s}` : '';
      })
      .filter(Boolean);
    if (lines.length) {
      moments.push({ kind: 'point', label: 'Prospect profile', text: lines.join('\n') });
    }
  }
  return moments;
}

function normalizeColumns(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  for (const col of asList(raw.columns)) {
    const row = asRecord(col);

    const role = str(row.role);
    const responsibilities = str(row.responsibilities);
    if (role && responsibilities) {
      const customerExperience = str(row.customer_experience);
      moments.push({
        kind: 'point',
        label: role,
        text: joinLines([responsibilities, customerExperience].filter(Boolean)),
      });
      continue;
    }

    const heading = str(row.heading) || str(row.title) || str(row.label);
    const body =
      str(row.body) ||
      str(row.text) ||
      str(row.copy) ||
      (typeof row.content === 'string' ? str(row.content) : '');
    if (body) {
      moments.push({
        kind: 'point',
        ...(heading ? { label: heading } : {}),
        text: body,
      });
    }
    pushLabeledItems(moments, str(row.introduceLabel) || (heading ? `${heading} — introduce` : undefined), asList(row.introduceItems));
    pushLabeledItems(moments, str(row.explainLabel) || (heading ? `${heading} — explain` : undefined), asList(row.explainItems));
    pushLabeledItems(moments, str(row.focusLabel) || (heading ? `${heading} — focus` : undefined), asList(row.focusItems));
  }
  return moments;
}

function normalizeLegacySinglePair(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  const good = str(raw.goodExample);
  const bad = str(raw.badExample);
  if (good) {
    const goodCaption = sanitizeMomentCaption('quote', str(raw.goodWhy) || undefined);
    moments.push({
      kind: 'quote',
      label: 'Say this:',
      text: good,
      ...(goodCaption ? { caption: goodCaption } : {}),
    });
  }
  if (bad) {
    const badCaption = sanitizeMomentCaption(
      'avoid',
      asList(raw.badWhyItems)
        .map((x) => str(x))
        .filter(Boolean)
        .join('\n') || undefined,
    );
    moments.push({
      kind: 'avoid',
      label: 'Not this:',
      text: bad,
      ...(badCaption ? { caption: badCaption } : {}),
    });
  }
  return moments;
}

function extractCardContentValue(card: JsonRecord): {
  text: string;
  label?: string;
  kind: StandardReadMomentKind;
  caption?: string;
} | null {
  const direct = card.content;
  if (typeof direct === 'string') {
    const text = str(direct);
    return text ? { text, kind: 'point' } : null;
  }
  const co = asRecord(direct);
  if (Object.keys(co).length) {
    const labelHint = str(co.label) || str(co.title);
    const text = str(co.script) || str(co.body) || str(co.content);
    if (!text) return null;
    if (isGoodLabel(labelHint)) {
      return { text, label: 'Say this:', kind: 'quote' };
    }
    if (isBadLabel(labelHint)) {
      return { text, label: 'Not this:', kind: 'avoid' };
    }
    return { text, label: labelHint || undefined, kind: 'point' };
  }
  return null;
}

function normalizeCardsArray(cards: unknown[], _raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];

  for (const item of cards) {
    if (typeof item === 'string' && item.trim()) {
      moments.push({ kind: 'point', text: item.trim() });
      continue;
    }
    const card = asRecord(item);

    const sayThis = str(card.say_this) || str(card.sayThis);
    const notThis = str(card.not_this) || str(card.notThis);
    if (sayThis || notThis) {
      if (sayThis) {
        moments.push({ kind: 'quote', label: 'Say this:', text: sayThis });
      }
      if (notThis) {
        moments.push({ kind: 'avoid', label: 'Not this:', text: notThis });
      }
      continue;
    }

    const situation = str(card.situation);
    const goodResp = str(card.good_response) || str(card.goodResponse);
    const badResp = str(card.bad_response) || str(card.badResponse);
    if (situation || goodResp || badResp) {
      if (situation) {
        moments.push({ kind: 'point', label: 'Situation', text: situation });
      }
      if (goodResp) {
        moments.push({ kind: 'quote', label: 'Say this:', text: goodResp });
      }
      if (badResp) {
        moments.push({ kind: 'avoid', label: 'Not this:', text: badResp });
      }
      continue;
    }

    if (str(card.prospectQuestion) || str(card.goodResponse) || str(card.badResponse)) {
      const pq = str(card.prospectQuestion);
      const tag = str(card.topic);
      if (pq || tag) {
        moments.push({
          kind: 'point',
          label: tag || 'Prospect asks:',
          text: pq || tag,
        });
      }
      if (str(card.goodResponse)) {
        moments.push({
          kind: 'quote',
          label: 'Say this:',
          text: str(card.goodResponse),
          caption:
            asList(card.goodWhyItems)
              .map((x) => str(x))
              .filter(Boolean)
              .join('\n') || undefined,
        });
      }
      if (str(card.badResponse)) {
        moments.push({
          kind: 'avoid',
          label: 'Not this:',
          text: str(card.badResponse),
          caption:
            asList(card.badWhyItems)
              .map((x) => str(x))
              .filter(Boolean)
              .join('\n') || undefined,
        });
      }
      continue;
    }

    const cardHeader = str(card.header);
    const headerContent = extractCardContentValue({ content: card.content });
    if (cardHeader && headerContent) {
      moments.push({ kind: 'point', label: cardHeader, text: headerContent.text });
      continue;
    }

    const label = str(card.label);
    const stringContent = typeof card.content === 'string' ? str(card.content) : '';
    if (label && stringContent) {
      if (isGoodLabel(label)) {
        moments.push({ kind: 'quote', label: 'Say this:', text: stringContent });
      } else if (isBadLabel(label)) {
        moments.push({ kind: 'avoid', label: 'Not this:', text: stringContent });
      } else {
        moments.push({ kind: 'point', label, text: stringContent });
      }
      continue;
    }

    const nestedContent = extractCardContentValue(card);
    if (nestedContent) {
      moments.push({
        kind: nestedContent.kind,
        ...(nestedContent.label ? { label: nestedContent.label } : {}),
        text: nestedContent.text,
        ...(nestedContent.caption ? { caption: nestedContent.caption } : {}),
      });
      continue;
    }

    // Common generator shapes: { title, body }, { title, text }, { type: "example", ... }
    const heading =
      str(card.heading) || str(card.title) || str(card.label) || str(card.name);
    const body =
      str(card.body) ||
      str(card.text) ||
      str(card.copy) ||
      (typeof card.content === 'string' ? str(card.content) : '');
    if (body) {
      const titleHint = `${heading} ${str(card.type)}`.toLowerCase();
      let kind: StandardReadMomentKind = 'point';
      if (
        isBadLabel(titleHint) ||
        /\bweak\b|\bbad\b|\bavoid\b|\bnot this\b/.test(titleHint)
      ) {
        kind = 'avoid';
      } else if (
        isGoodLabel(titleHint) ||
        /\bstrong\b|\bgood\b|\bsay this\b/.test(titleHint)
      ) {
        kind = 'quote';
      }
      moments.push({
        kind,
        ...(kind === 'quote'
          ? { label: 'Say this:', ...(heading ? { caption: heading } : {}) }
          : kind === 'avoid'
            ? { label: 'Not this:', ...(heading ? { caption: heading } : {}) }
            : heading
              ? { label: heading }
              : {}),
        text: body,
      });
      continue;
    }

    const quote = str(card.quote);
    if (quote) {
      const cardLabel = str(card.label);
      const kind = isBadLabel(cardLabel) ? 'avoid' : isGoodLabel(cardLabel) ? 'quote' : 'point';
      moments.push({
        kind,
        label:
          kind === 'quote' ? 'Say this:' : kind === 'avoid' ? 'Not this:' : cardLabel || undefined,
        text: quote,
        ...(str(card.why) ? { caption: str(card.why) } : {}),
      });
    }
  }

  return moments;
}

function sectionItemBody(row: JsonRecord): string {
  return str(row.body) || str(row.content);
}

function normalizeSections(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];

  for (const item of asList(raw.learningContentItems)) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (text) moments.push({ kind: 'point', text });
      continue;
    }
    const row = asRecord(item);
    const heading = str(row.heading);
    const body = sectionItemBody(row);
    if (body) {
      moments.push({
        kind: 'point',
        ...(heading ? { label: heading } : {}),
        text: body,
      });
    }
  }

  if (str(raw.body)) {
    moments.push({ kind: 'point', text: str(raw.body) });
  } else if (str(raw.text)) {
    moments.push({ kind: 'point', text: str(raw.text) });
  } else if (str(raw.copy)) {
    moments.push({ kind: 'point', text: str(raw.copy) });
  }

  const sectionList = asList(raw.sections).length
    ? asList(raw.sections)
    : asList(raw.reading_sections);

  for (const sec of sectionList) {
    const row = asRecord(sec);
    const heading = str(row.heading);
    const body = sectionItemBody(row);
    const items = asList(row.items)
      .map((x) => str(x))
      .filter(Boolean);
    const text = joinLines([body, items.length ? joinListItems(items) : ''].filter(Boolean));
    if (text) {
      moments.push({
        kind: 'point',
        ...(heading ? { label: heading } : {}),
        text,
      });
    }
  }

  return moments;
}

function normalizeBlocks(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  for (const block of asList(raw.blocks)) {
    const row = asRecord(block);
    const type = str(row.type);

    if (type === 'paragraph') {
      const content = str(row.content);
      if (content) moments.push({ kind: 'point', text: content });
      continue;
    }

    if (type === 'steps') {
      const steps = asList(row.steps).map((s) => str(s)).filter(Boolean);
      steps.forEach((step, i) => {
        moments.push({
          kind: 'point',
          ...(i === 0 ? { label: 'Key points' } : {}),
          text: step,
        });
      });
      continue;
    }

    if (type === 'example_pair') {
      const good = str(row.good);
      const bad = str(row.bad);
      if (good) moments.push({ kind: 'quote', label: 'Say this:', text: good });
      if (bad) moments.push({ kind: 'avoid', label: 'Not this:', text: bad });
      continue;
    }

    if (type === 'rule') {
      const content = str(row.content);
      if (content) {
        moments.push({
          kind: 'point',
          label: str(row.ruleLabel) || 'Bottom line',
          text: content.replace(/<(?!\/?u\b)[^>]+>/gi, ''),
        });
      }
    }
  }
  return moments;
}

function normalizePersonality(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  const fields: { key: string; multiline?: boolean }[] = [
    { key: 'traits' },
    { key: 'oftenPrioritizes' },
    { key: 'whatThisSoundsLike', multiline: true },
    { key: 'communicationTips' },
  ];

  for (const { key, multiline } of fields) {
    const items = asList(raw[key]).map((x) => str(x)).filter(Boolean);
    if (!items.length) continue;
    const label = humanizeField(key);
    moments.push({
      kind: 'point',
      label,
      text: multiline
        ? items.map((line) => line.replace(/^["']|["']$/g, '')).join('\n')
        : joinListItems(items),
    });
  }
  return moments;
}

function exampleFieldText(value: unknown): { text: string; caption?: string } | null {
  if (typeof value === 'string') {
    const text = str(value);
    return text ? { text } : null;
  }
  if (Array.isArray(value)) {
    const lines = value
      .map((item) => {
        if (typeof item === 'string') return str(item);
        const row = asRecord(item);
        return str(row.dialogue) || str(row.body) || str(row.text);
      })
      .filter(Boolean);
    return lines.length ? { text: lines.join('\n') } : null;
  }
  const obj = asRecord(value);
  const text = str(obj.dialogue) || str(obj.body) || str(obj.text) || str(obj.content);
  if (!text) return null;
  const caption = str(obj.analysis) || str(obj.why);
  return caption ? { text, caption } : { text };
}

function normalizeExampleFields(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  const specs: { keys: string[]; kind: StandardReadMomentKind; label: string }[] = [
    { keys: ['good_example', 'goodExample', 'good_examples', 'goodExamples'], kind: 'quote', label: 'Say this:' },
    { keys: ['bad_example', 'badExample', 'bad_examples', 'badExamples'], kind: 'avoid', label: 'Not this:' },
  ];

  for (const { keys, kind, label } of specs) {
    for (const key of keys) {
      if (raw[key] === undefined) continue;
      const parsed = exampleFieldText(raw[key]);
      if (parsed) {
        moments.push({
          kind,
          label,
          text: parsed.text,
          ...(parsed.caption ? { caption: parsed.caption } : {}),
        });
      }
      break;
    }
  }
  return moments;
}

function extractNestedExampleBlocks(obj: JsonRecord, moments: StandardReadMoment[]): void {
  for (const [key, val] of Object.entries(obj)) {
    const row = asRecord(val);
    const kl = key.toLowerCase();
    const body = str(row.body) || str(row.dialogue) || str(row.text) || str(row.content);
    const heading = str(row.title) || str(row.heading);

    if (kl.includes('good') && !kl.includes('bad') && body) {
      moments.push({ kind: 'quote', label: 'Say this:', text: body });
    } else if (kl.includes('bad') && body) {
      moments.push({ kind: 'avoid', label: 'Not this:', text: body });
    } else if (body) {
      moments.push({
        kind: 'point',
        ...(heading ? { label: heading } : {}),
        text: body,
      });
    } else if (Array.isArray(val)) {
      pushListMoments(moments, val, heading || undefined);
    } else if (Object.keys(row).length) {
      extractNestedExampleBlocks(row, moments);
    }
  }
}

function normalizeGenericExtras(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];
  for (const key of ['learning_content', 'good_vs_bad_examples', 'good_vs_bad_dialogue'] as const) {
    const obj = asRecord(raw[key]);
    if (Object.keys(obj).length) {
      extractNestedExampleBlocks(obj, moments);
    }
  }
  if (Array.isArray(raw.examples)) {
    pushListMoments(moments, raw.examples, 'Example');
  }
  if (Array.isArray(raw.good_examples)) {
    for (const item of raw.good_examples) {
      const parsed = exampleFieldText(item);
      if (parsed) moments.push({ kind: 'quote', label: 'Say this:', text: parsed.text });
    }
  }
  return moments;
}

function normalizeGenericContent(raw: JsonRecord): StandardReadMoment[] {
  const moments: StandardReadMoment[] = [];

  const prose =
    str(raw.text) ||
    str(raw.body) ||
    str(raw.copy) ||
    str(raw.message) ||
    (typeof raw.content === 'string' ? str(raw.content) : '');
  if (prose) {
    moments.push({ kind: 'point', text: prose });
  }

  // Avoid duplicating title-like topic when we already have real prose.
  if (!prose && str(raw.topic)) {
    moments.push({ kind: 'point', text: str(raw.topic) });
  }

  if (str(raw.purpose)) {
    moments.push({ kind: 'point', label: 'Purpose', text: str(raw.purpose) });
  }

  return moments;
}

function detectAndNormalize(blockType: string, raw: JsonRecord): StandardReadMoment[] {
  const canonical = normalizeCanonicalMoments(raw);
  if (canonical) {
    return canonical;
  }

  if (str(raw.markdown)) {
    return normalizeMarkdown(raw);
  }

  if (asList(raw.blocks).length) {
    return normalizeBlocks(raw);
  }

  if (asList(raw.columns).length) {
    return normalizeColumns(raw);
  }

  if (asList(raw.cards).length) {
    return normalizeCardsArray(asList(raw.cards), raw);
  }

  if (str(raw.goodExample) || str(raw.badExample)) {
    return normalizeLegacySinglePair(raw);
  }

  const moments: StandardReadMoment[] = [];

  if (hasConceptsShape(raw)) {
    moments.push(...normalizeConceptsShape(raw));
  } else if (
    asList(raw.sections).length ||
    asList(raw.reading_sections).length ||
    asList(raw.learningContentItems).length ||
    str(raw.body) ||
    str(raw.text) ||
    str(raw.learningContentHeading)
  ) {
    moments.push(...normalizeSections(raw));
  }

  moments.push(...normalizeExampleFields(raw));
  moments.push(...normalizeGenericExtras(raw));

  if (blockType.startsWith('read_icp_personality_') || raw.traits || raw.whatThisSoundsLike) {
    moments.push(...normalizePersonality(raw));
  }

  if (!moments.length) {
    moments.push(...normalizeGenericContent(raw));
  }

  return moments;
}

/** Coerce screen payload or API content into StandardReadPayload. */
export function normalizeReadPayload(
  blockType: string,
  rawContent: unknown,
  options?: { blockTitle?: string | null },
): StandardReadPayload {
  let raw = asRecord(rawContent);
  // Feature 1: ignore nested post-read check when building lesson moments.
  if ('postReadCheck' in raw) {
    const { postReadCheck: _prc, ...rest } = raw;
    void _prc;
    raw = rest;
  }
  const nested = asRecord(raw.payload);
  if (Object.keys(nested).length > 0) {
    const { postReadCheck: _nestedPrc, ...nestedRest } = nested;
    void _nestedPrc;
    raw = nestedRest;
  }

  raw = unwrapReadPayload(raw);
  const meta = baseMeta(raw, options?.blockTitle ?? undefined);
  const moments = detectAndNormalize(blockType, raw);

  return finalize({ ...meta, moments });
}

export { PENDING_TEXT };
