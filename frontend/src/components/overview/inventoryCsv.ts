import Papa from 'papaparse';

type Status = 'available' | 'sold' | 'pending';

export type InventoryUnitInput = {
  vin: string;
  year: number;
  make: string;
  model: string;
  days_on_lot: number;
  // Left out when the file has no such column, so saved values are kept.
  trim?: string | null;
  spiff_bonus?: number | null;
  status?: Status;
};

export type InventoryIssue = { row: number; vin: string; problems: string[] };

export type ParsedInventory = {
  /** One per VIN, in huddle order: available first, then longest on the lot. */
  units: InventoryUnitInput[];
  issues: InventoryIssue[];
  /** A problem with the whole file. */
  error: string | null;
  missing: string[];
  ignored: string[];
  duplicates: number;
  columns: string[];
};

export const INVENTORY_COLUMNS = [
  { key: 'vin', label: 'VIN', required: true, hint: '5 to 32 letters or numbers' },
  { key: 'year', label: 'Year', required: true, hint: 'Four digit model year' },
  { key: 'make', label: 'Make', required: true, hint: 'Manufacturer' },
  { key: 'model', label: 'Model', required: true, hint: 'Model name' },
  { key: 'days_on_lot', label: 'Days on lot', required: true, hint: 'Whole number, or an In stock date column' },
  { key: 'trim', label: 'Trim', required: false, hint: 'Trim level' },
  { key: 'spiff_bonus', label: 'Spiff bonus', required: false, hint: 'Dollar amount' },
  { key: 'status', label: 'Status', required: false, hint: 'Available, pending, or sold' },
] as const;

export const MAX_ROWS = 2000;
export const INVENTORY_TEMPLATE = `${INVENTORY_COLUMNS.map((c) => c.key).join(',')}\n`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const lookup = (groups: Record<string, string[]>) =>
  new Map(Object.entries(groups).flatMap(([k, names]) => [k, ...names].map((n) => [norm(n), k] as const)));

// Common headers in dealer inventory exports. Earlier names win when a file has several.
const HEADERS: Record<string, string[]> = {
  vin: ['vin number', 'vin no', 'vehicle vin', 'vehicle identification number'],
  year: ['model year', 'yr', 'vehicle year'],
  make: ['vehicle make', 'manufacturer'],
  model: ['vehicle model', 'model name'],
  days_on_lot: ['days in stock', 'days in inventory', 'days in lot', 'inventory age', 'days on market', 'age', 'age days', 'age in days', 'days aged', 'days on ground', 'dol', 'days'],
  stock_date: ['in stock date', 'date in stock', 'inventory date', 'stock in date', 'stock date', 'date in inventory', 'received date', 'date received'],
  trim: ['trim level', 'vehicle trim', 'series'],
  spiff_bonus: ['spiff', 'spiff amount', 'bonus', 'bonus cash'],
  status: ['inventory status', 'vehicle status', 'availability'],
};
const HEADER_KEY = lookup(HEADERS);
const rank = (key: string, raw: string) => [key, ...HEADERS[key]!].findIndex((n) => norm(n) === norm(raw));

const STATUS = lookup({
  available: ['in stock', 'active', 'live', 'on lot', 'in inventory', 'for sale', 'ready', 'on ground'],
  pending: ['sale pending', 'pending sale', 'deal pending', 'on hold', 'hold', 'reserved', 'in transit'],
  sold: ['delivered', 'sold delivered'],
});

const BLANK = /^(-+|n\/?a|none|null)$/i;

function num(v: string) {
  const s = v.replace(/^\$\s*/, '').replace(/,(?=\d{3}\b)/g, '').replace(/\s*days?$/i, '');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
}
const intIn = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

/** Days between an in stock date (YYYY-MM-DD or M/D/YYYY) and today. */
function daysSince(v: string, today: Date) {
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/.exec(v);
  const us = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})(?: .*)?$/.exec(v);
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : null;
  if (!parts) return NaN;
  const [rawYear, m, d] = parts.map(Number) as [number, number, number];
  const y = rawYear < 100 ? rawYear + 2000 : rawYear;
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return NaN;
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((now - at.getTime()) / 86_400_000);
}

/** Excel often saves CSV as Windows 1252 or UTF 16, which `file.text()` garbles. */
export function decodeCsv(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1252').decode(b);
  }
}

export const failedImport = (error: string, missing: string[] = []): ParsedInventory => ({
  units: [], issues: [], error, missing, ignored: [], duplicates: 0, columns: [],
});

/** Mirrors the API's limits so problems are reported by row before upload. */
export function parseInventoryCsv(text: string, today = new Date()): ParsedInventory {
  const clean = text.replace(/^﻿/, '').split('\u0000').join('');
  if (!clean.trim()) return failedImport('This file is empty.');
  if (clean.startsWith('PK\u0003\u0004')) return failedImport('This looks like an Excel workbook. Save it as CSV and try again.');

  const parsed = Papa.parse<string[]>(clean, { delimitersToGuess: [',', ';', '\t', '|'] });
  const rows = parsed.data
    .map((cells, i) => ({ cells: cells.map((c) => c.trim()), line: i + 1 }))
    .filter((r) => r.cells.some(Boolean));
  if (!rows.length) return failedImport('This file is empty.');

  // Some exports put a report title above the header row.
  const known = (cells: string[]) => cells.filter((c) => HEADER_KEY.has(norm(c))).length;
  const headAt = Math.max(0, rows.slice(0, 10).findIndex((r) => known(r.cells) >= 3));
  const head = rows[headAt]!.cells;

  const at: Record<string, number> = {};
  head.forEach((h, i) => {
    const key = HEADER_KEY.get(norm(h));
    if (key && (at[key] === undefined || rank(key, h) < rank(key, head[at[key]!]!))) at[key] = i;
  });
  const has = (k: string) => at[k] !== undefined;
  const missing = INVENTORY_COLUMNS.filter(
    (c) => c.required && !has(c.key) && !(c.key === 'days_on_lot' && has('stock_date')),
  );
  if (missing.length) {
    const what = missing.length === 1 ? 'a required column' : 'required columns';
    return failedImport(
      `This file is missing ${what}: ${missing.map((c) => c.label).join(', ')}.`,
      missing.map((c) => c.key),
    );
  }
  const body = rows.slice(headAt + 1);
  if (!body.length) return failedImport('This file has column headers but no vehicles.');
  if (body.length > MAX_ROWS) {
    return failedImport(
      `This file has ${body.length.toLocaleString()} rows. Import up to ${MAX_ROWS.toLocaleString()} vehicles at a time.`,
    );
  }

  const byVin = new Map<string, InventoryUnitInput>();
  const issues: InventoryIssue[] = [];
  let duplicates = 0;

  for (const { cells, line } of body) {
    const get = (k: string) => (has(k) ? (cells[at[k]!] ?? '') : '');
    const opt = (k: string) => (BLANK.test(get(k)) ? '' : get(k));
    const problems: string[] = [];
    const check = (ok: boolean, name: string, value: string, rule: string) => {
      if (!ok) problems.push(value ? `${name} "${value.slice(0, 40)}" ${rule}` : `${name} is empty`);
    };

    const vin = get('vin').toUpperCase();
    const year = num(get('year'));
    const make = get('make');
    const model = get('model');
    const useDays = has('days_on_lot') && (get('days_on_lot') !== '' || !has('stock_date'));
    const days = useDays ? num(get('days_on_lot')) : daysSince(get('stock_date'), today);

    check(/^[A-Z0-9-]{5,32}$/.test(vin), 'VIN', vin, 'must be 5 to 32 letters or numbers');
    check(intIn(year, 1950, 2100), 'Year', get('year'), 'must be a four digit year');
    check(Boolean(make) && make.length <= 80, 'Make', make, 'is too long');
    check(Boolean(model) && model.length <= 120, 'Model', model, 'is too long');
    if (useDays) check(intIn(days, 0, 5000), 'Days on lot', get('days_on_lot'), 'must be a whole number up to 5000');
    else check(intIn(days, 0, 5000), 'In stock date', get('stock_date'), 'must be a past date like 2026-03-15 or 3/15/2026');

    const unit: InventoryUnitInput = { vin, year, make, model, days_on_lot: days };
    if (has('trim')) {
      const trim = opt('trim');
      check(trim.length <= 120, 'Trim', trim, 'is too long');
      unit.trim = trim || null;
    }
    if (has('spiff_bonus')) {
      const raw = opt('spiff_bonus');
      const spiff = raw ? num(raw) : null;
      check(spiff === null || (spiff >= 0 && spiff <= 1_000_000), 'Spiff bonus', raw, 'must be a dollar amount');
      unit.spiff_bonus = spiff === null ? null : Math.round(spiff * 100) / 100;
    }
    if (has('status')) {
      const raw = opt('status');
      const status = raw ? STATUS.get(norm(raw)) : 'available';
      check(Boolean(status), 'Status', raw, 'must be available, pending, or sold');
      unit.status = status as Status;
    }

    if (problems.length) {
      issues.push({ row: line, vin, problems });
      continue;
    }
    if (byVin.has(vin)) duplicates += 1;
    byVin.set(vin, unit);
  }

  const away = (u: InventoryUnitInput) => (u.status && u.status !== 'available' ? 1 : 0);
  const used = new Set(Object.values(at));
  return {
    units: [...byVin.values()].sort((a, b) => away(a) - away(b) || b.days_on_lot - a.days_on_lot),
    issues,
    error: null,
    missing: [],
    ignored: head.filter((h, i) => h && !used.has(i)),
    duplicates,
    columns: Object.keys(at),
  };
}
