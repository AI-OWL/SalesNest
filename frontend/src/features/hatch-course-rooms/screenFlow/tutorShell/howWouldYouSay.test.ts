/**
 * Run: npx tsx src/features/hatch-course-rooms/screenFlow/tutorShell/howWouldYouSay.test.ts
 */

import assert from 'node:assert/strict';
import { normalizeReadPayload } from '../normalizeReadPayload';
import { resolveTutorReadSections } from './tutorReadSections';
import {
  buildHowWouldYouSayConfig,
  buildScenarioSentence,
  extractPreExampleContext,
  withPreExampleCheckpoints,
} from './howWouldYouSay';

// Company Information mission card
const companyDnaMissionCard = {
  title: 'Examples',
  cards: [
    {
      topic: "SalesNest's Mission: Confidence Through Practice",
      prospectQuestion: 'What does your company stand for?',
      goodResponse:
        'Our mission is to help revenue teams show up confident and prepared before they talk to real buyers — through practice that mirrors your actual sales motion.',
      badResponse:
        'We strive to leverage scalable onboarding infrastructures and innovative sales enablement systems.',
      goodWhyItems: ['clear', 'conversational'],
      badWhyItems: ['overly corporate'],
    },
  ],
};

const missionPayload = normalizeReadPayload(
  'read_company_examples',
  companyDnaMissionCard,
);
const { sections } = resolveTutorReadSections(missionPayload, companyDnaMissionCard);

const checkpoint = sections.find((s) => s.howWouldYouSay);
assert.ok(checkpoint, 'expected a try-first checkpoint before the example page');

const hwys = checkpoint!.howWouldYouSay!;
assert.equal(hwys.prompt, 'How would you respond?');
assert.equal(hwys.scenario, 'What does your company stand for?');
assert.equal(hwys.scenarioLabel, 'Prospect asks');
assert.ok(
  !hwys.scenario.includes('leverage scalable'),
  'scenario must not leak the upcoming weak example line',
);
assert.match(
  checkpoint!.heading ?? '',
  /SalesNest's Mission: Confidence Through Practice/,
);

// Topic-only preceding section — show a situation sentence + short prompt.
const topicOnly = extractPreExampleContext({
  id: 'teach',
  heading: 'Our Mission',
  moments: [
    {
      kind: 'point',
      text:
        'We help revenue teams show up confident through practice before real buyer calls.',
    },
  ],
});
assert.equal(topicOnly.topic, 'Our Mission');
assert.ok(topicOnly.situation?.includes('revenue teams'));
const topicConfig = buildHowWouldYouSayConfig(topicOnly);
assert.equal(topicConfig.prompt, 'How would you respond?');
assert.equal(
  topicConfig.scenario,
  'We help revenue teams show up confident through practice before real buyer calls.',
);
assert.equal(topicConfig.scenarioLabel, 'Situation');

// Generic heading still yields a sentence (block title fallback via merge).
const generic = buildHowWouldYouSayConfig({});
assert.equal(generic.prompt, 'How would you respond?');
assert.ok(generic.scenario.length > 10);

// Legacy good/bad pair with block title.
const legacyRaw = {
  title: 'Effective Communication Examples',
  goodExample:
    "SalesNest's simulated role-play lets you practice objection handling with AI before facing real prospects.",
  badExample: 'We provide training software that helps with sales.',
};
const legacyPayload = normalizeReadPayload('read_company_examples', legacyRaw);
const legacySections = resolveTutorReadSections(
  legacyPayload,
  legacyRaw,
  'Effective Communication Examples',
).sections;
const legacyCheckpoint = legacySections.find((s) => s.howWouldYouSay);
assert.ok(legacyCheckpoint, 'legacy good/bad should get a checkpoint');
assert.equal(legacyCheckpoint!.howWouldYouSay!.prompt, 'How would you respond?');
assert.match(
  legacyCheckpoint!.howWouldYouSay!.scenario,
  /Effective Communication/i,
);

// withPreExampleCheckpoints uses preceding teaching page.
const paired = withPreExampleCheckpoints([
  {
    id: 'teach-0',
    heading: 'Mission & values',
    moments: [
      {
        kind: 'point',
        label: 'Mission & values',
        text: 'What does your company stand for?',
      },
    ],
  },
  {
    id: 'ex-0',
    heading: 'Example',
    moments: [],
    goodBad: {
      good: 'We help teams practice before real calls.',
      bad: 'We leverage innovative infrastructures.',
    },
  },
]);
const pairedHwys = paired.find((s) => s.howWouldYouSay);
assert.ok(pairedHwys);
assert.equal(pairedHwys!.howWouldYouSay!.scenario, 'What does your company stand for?');
assert.equal(pairedHwys!.howWouldYouSay!.prompt, 'How would you respond?');
assert.equal(pairedHwys!.heading, 'Mission & values · Your turn');

console.log('howWouldYouSay.test.ts — all assertions passed');
console.log('Sample UI:');
console.log('  Prompt:', hwys.prompt);
console.log('  Scenario:', hwys.scenario);
