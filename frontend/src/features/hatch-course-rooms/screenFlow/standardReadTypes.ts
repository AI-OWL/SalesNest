/**
 * Canonical read-lesson payload — single shape for all read / read_* block types.
 */

export type StandardReadMomentKind = 'point' | 'quote' | 'avoid';

export interface StandardReadMoment {
  kind: StandardReadMomentKind;
  /** Optional caption above the line (e.g. "Say this when they ask what you do:"). */
  label?: string;
  text: string;
  /** Optional why-note below quote/avoid only — never on teaching points. */
  caption?: string;
}

export interface StandardReadPayload {
  title: string;
  /** Category context above the title (e.g. "Company Information"). */
  eyebrow?: string;
  moments: StandardReadMoment[];
}

export interface StandardReadScreen {
  id: string;
  type: string;
  payload: StandardReadPayload;
}

/** True for generic read, all read_* types, and legacy reading (pre-adapter). */
export function isReadScreenType(type: string): boolean {
  return type === 'read' || type === 'reading' || type.startsWith('read_');
}
