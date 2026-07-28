/**
 * Exploratory battlecard deck — client-side only (localStorage).
 * Pilot artifact; may reshape or drop after live review. No Supabase table.
 */

import type { InteractionFormat } from './screenFlow/resolveInteractionFormat';

const STORAGE_KEY = 'hatch-battlecard-deck';

export type BattlecardSourceFormat = InteractionFormat | 'mixed';

export interface Battlecard {
  id: string;
  repId: string;
  moduleId: string;
  blockId: string;
  sourceFormat: BattlecardSourceFormat;
  harvestedContent: string;
  createdAt: string;
}

function loadAll(): Battlecard[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Battlecard[]) : [];
  } catch {
    return [];
  }
}

function saveAll(cards: Battlecard[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // ignore quota / private mode
  }
}

export function listBattlecards(repId?: string): Battlecard[] {
  const all = loadAll();
  if (!repId) return all.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return all
    .filter((c) => c.repId === repId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addBattlecard(
  input: Omit<Battlecard, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): Battlecard {
  const card: Battlecard = {
    id: input.id ?? `bc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    repId: input.repId,
    moduleId: input.moduleId,
    blockId: input.blockId,
    sourceFormat: input.sourceFormat,
    harvestedContent: input.harvestedContent,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  const next = [card, ...loadAll()];
  saveAll(next);
  return card;
}

export function clearBattlecards(repId?: string): void {
  if (!repId) {
    saveAll([]);
    return;
  }
  saveAll(loadAll().filter((c) => c.repId !== repId));
}

export function removeBattlecard(id: string): void {
  saveAll(loadAll().filter((c) => c.id !== id));
}
