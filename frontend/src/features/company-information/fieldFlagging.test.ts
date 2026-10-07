import assert from 'node:assert/strict';
import type { FieldFlag } from '@/lib/api/companyInformation';
import {
  DNA_STEP_FIELD_RAG_KEY,
  dnaFieldHealth,
  flagFormError,
  flagResultMessage,
  flaggedFieldFromQuery,
  groupOpenFlags,
  practiceFieldForSituation,
  ragKeyForDnaField,
} from '@/features/company-information/fieldFlagging';
import { notificationVisibleForRole } from '@/lib/notifications/roleFilter';
import { notificationActivityVisual } from '@/lib/notifications/activityVisual';

// Practice situation -> field
assert.equal(practiceFieldForSituation('objection'), 'icp.common_objections');
assert.equal(practiceFieldForSituation(' Competitor '), 'products.top_competitors');
assert.equal(practiceFieldForSituation('buyer'), 'icp.primary_buyer_persona');
assert.equal(practiceFieldForSituation('committee'), 'icp.secondary_personas');
assert.equal(practiceFieldForSituation('pain'), 'icp.pain_points');
assert.equal(practiceFieldForSituation('trigger'), 'icp.trigger_events');
assert.equal(practiceFieldForSituation('other'), null, '"other" lets the rep pick');
assert.equal(practiceFieldForSituation(undefined), null);
assert.equal(practiceFieldForSituation('unknown_kind'), null);

// Admin view step/field -> field key
assert.equal(ragKeyForDnaField('culture', 'off_limits'), 'communication.off_limits_topics');
assert.equal(ragKeyForDnaField('company_identity', 'geography_markets'), 'sales_team.geography');
assert.equal(ragKeyForDnaField('company_identity', 'company_website'), null, 'unmapped fields get no badge');
assert.ok(Object.keys(DNA_STEP_FIELD_RAG_KEY).length >= 20);
const health = {
  fields: {
    'products.pricing_model': {
      field_key: 'products.pricing_model',
      field_label: 'Pricing model',
      freshness: 'manually_flagged' as const,
      confidence: 0.9,
      topic: 'pricing',
      value_source: 'extraction',
      open_flags: 2,
    },
  },
  fields_evaluated: 1,
  freshness_pct: 0,
  confidence_avg: 90,
  freshness_counts: {},
  unresolved_conflicts: 0,
  deferred_conflicts: 0,
};
assert.equal(dnaFieldHealth('what_you_sell', 'pricing_model', health)?.open_flags, 2);
assert.equal(dnaFieldHealth('what_you_sell', 'acv_deal_size', health), null);
assert.equal(dnaFieldHealth('what_you_sell', 'pricing_model', null), null);

// Form validation mirrors API limits
assert.match(flagFormError({ fieldKey: '', reason: 'x', correction: '' }) ?? '', /Pick the field/);
assert.match(flagFormError({ fieldKey: 'icp.pain_points', reason: '   ', correction: '' }) ?? '', /what you heard/);
assert.match(flagFormError({ fieldKey: 'icp.pain_points', reason: 'a'.repeat(1001), correction: '' }) ?? '', /1000/);
assert.match(flagFormError({ fieldKey: 'icp.pain_points', reason: 'ok', correction: 'b'.repeat(2001) }) ?? '', /2000/);
assert.equal(flagFormError({ fieldKey: 'icp.pain_points', reason: 'Buyers ask about SSO', correction: '' }), null);

// Result copy covers first flag, join, and idempotent repeat
const flag = { id: 'f1', field_key: 'k', field_label: 'K', reason: 'r', origin: 'practice_feedback', status: 'open' } as FieldFlag;
assert.match(flagResultMessage({ flag, created: true, admins_notified: true }), /admins were notified/);
assert.match(flagResultMessage({ flag, created: true, admins_notified: false }), /Added to an open flag/);
assert.match(flagResultMessage({ flag, created: false, admins_notified: false }), /already flagged/);

// Deep link accepts only known keys
assert.equal(flaggedFieldFromQuery('icp.pain_points', ['icp.pain_points']), 'icp.pain_points');
assert.equal(flaggedFieldFromQuery('<script>', ['icp.pain_points']), null);
assert.equal(flaggedFieldFromQuery(null, ['icp.pain_points']), null);

// Grouping: open only, deep-linked field first, oldest first within a field
const mk = (id: string, key: string, at: string, status: FieldFlag['status'] = 'open'): FieldFlag => ({
  id, field_key: key, field_label: key, reason: id, origin: 'company_information', status, created_at: at,
});
const groups = groupOpenFlags(
  [
    mk('a', 'icp.pain_points', '2026-01-03'),
    mk('b', 'products.pricing_model', '2026-01-05'),
    mk('c', 'icp.pain_points', '2026-01-01'),
    mk('d', 'icp.trigger_events', '2026-01-02', 'corrected'),
  ],
  'products.pricing_model',
);
assert.deepEqual(groups.map((g) => g.fieldKey), ['products.pricing_model', 'icp.pain_points']);
assert.deepEqual(groups[1].flags.map((f) => f.id), ['c', 'a']);
assert.deepEqual(groupOpenFlags([mk('a', 'x', '2026-01-02'), mk('b', 'y', '2026-01-01')]).map((g) => g.fieldKey), ['y', 'x']);

// Notification: admins only, amber like other needs-review events
assert.equal(notificationVisibleForRole('company_info.field_flagged', 'admin'), true);
assert.equal(notificationVisibleForRole('company_info.field_flagged', 'owner'), true);
assert.equal(notificationVisibleForRole('company_info.field_flagged', 'salesrep'), false);
assert.equal(notificationActivityVisual('company_info.field_flagged').tone, 'amber');

console.log('fieldFlagging tests passed');
