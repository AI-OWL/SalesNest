/**
 * Pilot check against template + live-shaped payloads.
 *   npx tsx src/features/hatch-course-rooms/screenFlow/resolveInteractionFormat.pilot.ts
 */
import { normalizeReadPayload } from './normalizeReadPayload';
import {
  ORDER_FLOW_BLOCK_TYPES,
  resolveInteractionFormat,
  SPECTRUM_BLOCK_TYPES,
} from './resolveInteractionFormat';

console.log('SPECTRUM_BLOCK_TYPES', SPECTRUM_BLOCK_TYPES);
console.log('ORDER_FLOW_BLOCK_TYPES', ORDER_FLOW_BLOCK_TYPES);

const liveObjection: Record<string, Record<string, unknown>> = {
  read_objection_understanding: {
    title: 'Understanding Customer Objections',
    content: [
      {
        heading: 'The Importance of Listening for Clarity',
        body: 'To address objections effectively, start by listening carefully.',
      },
    ],
  },
  read_objection_listening: {
    title: 'Effective Listening Techniques',
    content: [{ section_heading: 'Practice Active Listening', section_body: '…' }],
    good_example: {
      dialogue:
        "Customer: 'I don't think Kia has the variety I'm looking for.'\nRep: 'I hear you - it sounds like having a good selection is really important to you.'",
    },
    bad_example: {
      dialogue:
        "Customer: 'I'm worried about the previous reputation of Kia.'\nRep: 'I understand, but I think you'll find our vehicles are quite reliable these days.'",
    },
  },
  read_objection_common: {
    title: 'Common Objections',
    content: [{ heading: 'Lack of Variety in Color', body: 'Many customers mention…' }],
  },
  read_objection_confidence: {
    content: {
      body: [{ text: 'Role-playing…', heading: 'Practice Makes Perfect' }],
    },
  },
  read_objection_redirect: {
    title: 'Redirecting Objections to Value Propositions',
    content: [{ heading: 'Reframing Objections Positively', body: 'When you encounter…' }],
    good_examples: [{ dialogue: "Rep: 'I understand, style is important!'" }],
    bad_examples: [{ dialogue: "Rep: 'Well, we have some options…'" }],
  },
  read_objection_examples: {
    title: 'Effective Objection Handling Examples',
    content: [
      {
        heading: 'Understanding Buyer Hesitations',
        body:
          "Buyers like Sarah often express concerns. A strong response is: 'I completely understand, Sarah. Many of our customers felt the same way, but they found that our 10-year/100,000-mile powertrain warranty provides exceptional peace of mind.' A weak response would be, 'Don't worry about the price; we have financing options.' This lacks connection.",
      },
    ],
  },
  read_objection_practice_intro: {
    content: {
      body: [{ text: 'Practice matters.', heading: 'Real-Life Scenarios Matter' }],
    },
  },
};

const livePitch = {
  title: 'Lesson 3 — Tone, Pacing & Delivery',
  sections: [
    {
      heading: 'The Power of Tone',
      body:
        "Your tone sets the stage. For example, instead of saying, 'We have some models available,' say, 'I'm excited to share our amazing selection of Kia vehicles that fit your needs perfectly!'",
    },
    {
      heading: 'Matching Pacing and Volume',
      body:
        "If a buyer enthusiastically asks about safety features, you could respond, 'Absolutely! The Kia Telluride comes with top safety ratings—let's dive into those details together!'",
    },
  ],
};

console.log('\n=== LIVE Objection Handling flow ===');
for (const [bt, raw] of Object.entries(liveObjection)) {
  const payload = normalizeReadPayload(bt, raw);
  const clusters = resolveInteractionFormat({
    moments: payload.moments,
    rawContent: raw,
    blockType: bt,
  });
  console.log(`\n${bt}`);
  for (const c of clusters) {
    if (c.format === 'order_the_flow') {
      console.log(`  → ${c.format}: ${c.items.join(' > ')}`);
    } else if (c.format === 'annotate_example') {
      console.log(`  → ${c.format}: ${JSON.stringify(c.quote.text).slice(0, 100)}`);
    } else if (c.format === 'flip_card_stack') {
      console.log(`  → ${c.format} x${c.moments.length}`);
    } else {
      console.log(`  → ${c.format}`);
    }
  }
}

const pitchPayload = normalizeReadPayload('read_pitch_delivery', livePitch);
const pitchClusters = resolveInteractionFormat({
  moments: pitchPayload.moments,
  rawContent: livePitch,
  blockType: 'read_pitch_delivery',
});
console.log('\n=== LIVE Your Pitch / read_pitch_delivery ===');
console.log('  →', pitchClusters.map((c) => c.format).join(', '));
