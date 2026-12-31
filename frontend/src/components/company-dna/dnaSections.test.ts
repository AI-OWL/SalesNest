/** Run: npx tsx src/components/company-dna/dnaSections.test.ts */
import assert from 'node:assert/strict'
import type { CRMConnection } from '@/types'
import type { CompanyDnaWire } from '@/types/companyDna'
import { ago, applyEdits, buildSourceRows, buildTools, cleanLines, DNA_SECTIONS, latest, resolveDnaTab, summarizeSection } from './dnaSections'

assert.equal(resolveDnaTab(new URLSearchParams('dna_tab=tools')), 'tools')
assert.equal(resolveDnaTab(new URLSearchParams('callback=true')), 'tools')
assert.equal(resolveDnaTab(new URLSearchParams(), 'company-dna-sources'), 'sources')
assert.equal(resolveDnaTab(new URLSearchParams('dna_tab=nope')), 'knowledge')

assert.deepEqual(cleanLines('— Web snapshot (a.com):\n- **Fast** setup\n2. Cheap'), ['Fast setup', 'Cheap'])
assert.deepEqual(cleanLines('Mine\n\n— From website —\nTheirs'), ['Mine', 'Theirs'])

const sec = (id: string) => DNA_SECTIONS.find((s) => s.id === id)!
const dna = { objections: [{ text: 'Too pricey', ai_response: 'Show ROI' }], competitors: [] } as unknown as CompanyDnaWire
const obj = summarizeSection(sec('objections'), { common_objections: 'Too pricey\ntoo pricey\nNot now' }, dna)
assert.equal(obj.badge, '2 objections')
assert.equal(obj.items[0].detail, 'Show ROI')
assert.equal(summarizeSection(sec('competitors'), { top_competitors: 'A, B' }, dna).items.length, 2)
assert.equal(summarizeSection(sec('pricing'), { pricing_model: 'Monthly' }).badge, '1/3 filled')
assert.equal(summarizeSection(sec('pricing'), {}).badge, null)

const crm = (provider: string) => ({ provider, status: 'connected', auto_sync_enabled: true }) as CRMConnection
const tools = buildTools([crm('salesforce'), crm('hubspot')], [], ['google_drive'])
assert.deepEqual(tools.filter((t) => t.autoSync).map((t) => t.id), ['hubspot'])
assert.ok(tools.find((t) => t.id === 'salesforce')?.note)

const rows = buildSourceRows([
  { id: 'crm-hubspot', kind: 'crm', title: 'Hubspot CRM', origin: 'dna_library', pipeline: 'HubSpot' },
  { id: '1', kind: 'url', title: 'https://www.a.com/', url: 'https://www.a.com/', origin: 'dna_library', pipeline: '' },
  { id: 'onb', kind: 'document', title: 'deck.pdf', origin: 'onboarding', pipeline: '' },
], tools, (id) => id)
assert.equal(rows.length, 4)
assert.deepEqual([rows[2].title, rows[2].removable, rows[3].type, rows[3].removable], ['a.com', true, 'PDF', false])

const now = Date.parse('2026-12-30T12:00:00Z')
assert.equal(ago('2026-12-30T10:00:00Z', now), '2h ago')
assert.equal(latest([null, '2026-01-01', '2026-02-01']), '2026-02-01')
assert.deepEqual(applyEdits({ a: '', b: 'x', c: 'keep' }, { a: 'crm', b: 'x', c: 'keep' }, { a: 'crm', b: 'y', c: 'keep' }), { a: '', b: 'y', c: 'keep' })
console.log('dnaSections ok')
