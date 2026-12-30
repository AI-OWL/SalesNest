import Papa from 'papaparse';

export type InventoryUnitInput = {
  vin: string;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  days_on_lot: number;
  spiff_bonus: number | null;
  status: 'available' | 'sold' | 'pending';
};

const REQUIRED = ['vin', 'year', 'make', 'model', 'days_on_lot'];
const MAX_ROWS = 2000;
export const INVENTORY_TEMPLATE = 'vin,year,make,model,trim,days_on_lot,spiff_bonus,status\n';

const num = (v: string) => (v ? Number(v.replace(/[$,\s]/g, '')) : NaN);
const intIn = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

/** Mirrors the API's limits so problems are reported by row before upload. */
export function parseInventoryCsv(text: string): { units: InventoryUnitInput[]; errors: string[] } {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'),
  });
  const missing = REQUIRED.filter((c) => !parsed.meta.fields?.includes(c));
  if (missing.length) return { units: [], errors: [`Missing columns: ${missing.join(', ')}`] };
  if (!parsed.data.length) return { units: [], errors: ['This file has no vehicles.'] };
  if (parsed.data.length > MAX_ROWS) {
    return { units: [], errors: [`Import up to ${MAX_ROWS.toLocaleString()} vehicles at a time.`] };
  }

  const units: InventoryUnitInput[] = [];
  const errors: string[] = [];
  parsed.data.forEach((row, i) => {
    const get = (k: string) => (row[k] ?? '').trim();
    const spiff = get('spiff_bonus') ? num(get('spiff_bonus')) : null;
    const unit = {
      vin: get('vin'),
      year: num(get('year')),
      make: get('make'),
      model: get('model'),
      trim: get('trim') || null,
      days_on_lot: num(get('days_on_lot')),
      spiff_bonus: spiff,
      status: (get('status').toLowerCase() || 'available') as InventoryUnitInput['status'],
    };
    const bad = [
      !/^[A-Za-z0-9-]{5,32}$/.test(unit.vin) && 'vin',
      !intIn(unit.year, 1950, 2100) && 'year',
      (!unit.make || unit.make.length > 80) && 'make',
      (!unit.model || unit.model.length > 120) && 'model',
      (unit.trim?.length ?? 0) > 120 && 'trim',
      !intIn(unit.days_on_lot, 0, 5000) && 'days_on_lot',
      spiff !== null && !(spiff >= 0 && spiff <= 1_000_000) && 'spiff_bonus',
      !['available', 'sold', 'pending'].includes(unit.status) && 'status',
    ].filter(Boolean);
    if (bad.length) errors.push(`Row ${i + 2}: check ${bad.join(', ')}`);
    else units.push(unit);
  });
  return { units, errors };
}
