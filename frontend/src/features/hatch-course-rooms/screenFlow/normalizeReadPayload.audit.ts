/**
 * Full DB-shape audit runner.
 * Regenerate input from repo root:
 *   cd apps/api && python3 -c "..."  (see team docs) or query hatch_module_content_blocks
 * Save as read_rows_audit.json alongside this file, then:
 *   npx tsx src/features/hatch-course-rooms/screenFlow/normalizeReadPayload.audit.ts
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeReadPayload, PENDING_TEXT } from './normalizeReadPayload';

type Row = { block_type: string; content: Record<string, unknown> };

const __dirname = dirname(fileURLToPath(import.meta.url));
const rows = JSON.parse(
  readFileSync(join(__dirname, 'read_rows_audit.json'), 'utf8'),
) as Row[];

function topKeys(obj: Record<string, unknown>): string {
  const keys = Object.keys(obj).sort();
  return keys.length ? keys.join(', ') : '(empty)';
}

const groups = new Map<string, { count: number; pending: number; types: Set<string> }>();

for (const { block_type, content } of rows) {
  const sig = topKeys(content);
  const result = normalizeReadPayload(block_type, content);
  const isPending =
    result.moments.length === 1 && result.moments[0].text === PENDING_TEXT;
  const g = groups.get(sig) ?? { count: 0, pending: 0, types: new Set<string>() };
  g.count += 1;
  if (isPending) g.pending += 1;
  g.types.add(block_type);
  groups.set(sig, g);
}

let totalPending = 0;
const unresolved: { sig: string; count: number; pending: number; types: string[] }[] = [];

for (const [sig, g] of groups) {
  totalPending += g.pending;
  if (g.pending > 0) {
    unresolved.push({
      sig,
      count: g.count,
      pending: g.pending,
      types: [...g.types].slice(0, 4),
    });
  }
}

unresolved.sort((a, b) => b.pending - a.pending);

console.log('TOTAL ROWS:', rows.length);
console.log('PENDING ROWS:', totalPending);
console.log('HANDLED ROWS:', rows.length - totalPending);
console.log('DISTINCT SIGNATURES:', groups.size);
console.log('SIGNATURES WITH ANY PENDING:', unresolved.length);
console.log('\nUNRESOLVED (pending > 0):');
for (const u of unresolved) {
  console.log(`  ${u.pending}/${u.count} | ${u.sig} | e.g. ${u.types.join(', ')}`);
}
