/**
 * SANDBOX ONLY — static placeholder lesson content for /mockcourse.
 *
 * Not tied to any real course_id, module_id, org, or salesnest_new_hire data.
 * Safe to edit freely while iterating on teaching voice + layout.
 */

export const SANDBOX_MODULE_ID = 'sandbox-mockcourse';

export type SandboxLesson = {
  /** Local-only id — never a DB hatch_module_content_blocks.id */
  id: string;
  /**
   * Local block_type strings (sandbox_read_*). Intentionally NOT real
   * Objection Handling / new-hire types, so pilot gates stay untouched.
   */
  blockType: string;
  /** Shown in the sandbox lesson switcher */
  label: string;
  rawContent: Record<string, unknown>;
};

/**
 * Fake "Acme Widgets" objection-style lessons — representative shapes only.
 * Rewritten in a coach/teaching voice (v2) — second person, sequential,
 * sounds like someone walking you through it rather than a reference doc.
 */
export const SANDBOX_LESSONS: SandboxLesson[] = [
  {
    id: 'sandbox-sec-understanding',
    blockType: 'sandbox_read_understanding',
    label: '1 · Understanding (multi-section)',
    rawContent: {
      title: 'Lesson 1 — Understanding pushback',
      lessonLabel: 'Sandbox Lesson 1',
      sections: [
        {
          heading: 'Pushback is information',
          body:
            "Here's the first thing to get right about pushback: it's not about you. " +
            "When a prospect pushes back, they're almost never rejecting you personally. " +
            "What they're actually doing is handing you information — they're missing some context, " +
            "they're weighing a risk, or something else is competing for their attention right now. " +
            "So the next time you hear resistance, don't flinch. Ask yourself: what does this person " +
            "still need to know before they'll say yes?",
        },
        {
          heading: 'Three common sources',
          body:
            "Once you start listening for it, most pushback boils down to one of three things. " +
            "Hear a cost concern? They're probably not sure the ROI is real yet. Hear a timing objection? " +
            "That's often bandwidth talking, not budget. Hear \"we're fine with what we have\"? " +
            "That's usually just change feeling riskier than staying put. Learn to spot which one you're facing " +
            "and you'll know exactly where to steer the conversation next.",
          items: ['unclear value', 'timing / bandwidth', 'status quo comfort'],
        },
        {
          heading: 'What to do first',
          body:
            "Don't reach for a rebuttal — that's the move that backfires. Instead, pause. " +
            "Say the concern back to them in their own words, so they know you actually heard it. " +
            "Then ask one clarifying question to find out what's really underneath it. " +
            "Only once you've done that should you bridge to a proof point or a next step.",
        },
      ],
    },
  },
  {
    id: 'sandbox-sec-examples',
    blockType: 'sandbox_read_examples',
    label: '2 · Examples (good / bad dialogue)',
    rawContent: {
      title: 'Lesson 2 — Strong vs weak responses',
      lessonLabel: 'Sandbox Lesson 2',
      sections: [
        {
          heading: 'Price pushback — study the contrast',
          body:
            "Let's look at the same objection handled two different ways. " +
            "Watch what the strong line does: it stays curious and ties the cost back to an outcome. " +
            "Then watch the weak line cave straight into a discount. Same objection, two very different paths.",
          // Content-driven spot-the-shift source — labeled Buyer:/Rep: dialogue.
          // UNCHANGED verbatim — checkpoint detection depends on exact phrasing here.
          good_example:
            'Buyer: This seems expensive for what we need right now.\n' +
            'Rep: Fair — this can cut your ramp time in half, so how are you measuring that cost today?',
          bad_example:
            'Buyer: This seems expensive for what we need right now.\n' +
            'Rep: We can probably do a discount if you sign this month.',
        },
        {
          heading: 'Why the strong line works',
          body:
            "Notice the rep never got defensive — they acknowledged the concern, then handed the comparison " +
            "back to the buyer to define. That's what keeps you in a real conversation instead of a negotiation.",
        },
      ],
    },
  },
  {
    id: 'sandbox-sec-tips',
    blockType: 'sandbox_read_tips',
    label: '3 · Composure tips',
    rawContent: {
      title: 'Lesson 3 — Staying composed',
      lessonLabel: 'Sandbox Lesson 3',
      sections: [
        {
          heading: 'Slow the moment down',
          body:
            "When you're under pressure, your instinct is to fill the silence fast — resist it. " +
            "A short pause actually reads as confidence, not hesitation. Take a breath, echo one phrase " +
            "the buyer just used, and then answer the concern directly.",
        },
        {
          heading: 'Answer, then check',
          body:
            "Once you've responded, don't just move on — confirm you actually landed it. " +
            'Try: "Does that speak to what you were worried about, or is there another angle?" ' +
            "That one question saves you from arguing against an objection that was never the real one.",
        },
      ],
    },
  },
  {
    id: 'sandbox-cp-fill-blank',
    blockType: 'sandbox_cp_fill_blank',
    label: '4 · Checkpoint: Fill-in-the-blank',
    rawContent: {
      title: 'Fill in the blank',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Complete the talk track',
          body:
            "A strong price response acknowledges the concern, then reframes cost against an outcome. " +
            "Fill the blank with the word that does the reframe work.",
        },
      ],
      sandboxCheckpoint: {
        kind: 'fill-in-the-blank',
        sentence:
          'Fair — this can ___ your ramp time in half, so how are you measuring that cost today?',
        options: ['cut', 'discuss', 'discount'],
        correct: 'cut',
      },
    },
  },
  {
    id: 'sandbox-cp-drag-sort',
    blockType: 'sandbox_cp_traffic_light',
    label: '5 · Checkpoint: Traffic light',
    rawContent: {
      title: 'Traffic light sort',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Green, yellow, or red?',
          body:
            'Same price objection — four replies. Drag each into the bin that fits: keeps the deal moving, okay but risky, or kills the deal.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'traffic-light',
        prompt: 'Drag each line into Green, Yellow, or Red.',
        greenLabel: 'Green · keeps the deal moving',
        yellowLabel: 'Yellow · okay but risky',
        redLabel: 'Red · kills the deal',
        items: [
          {
            id: 'g1',
            text: 'Fair — compared to what outcome are you measuring cost?',
            zone: 'green',
          },
          {
            id: 'y1',
            text: "I get it — a lot of teams feel that way. Want me to send pricing anyway?",
            zone: 'yellow',
          },
          {
            id: 'r1',
            text: 'We can discount if you sign this month.',
            zone: 'red',
          },
          {
            id: 'g2',
            text: 'Totally hear you — what would a good ROI look like for your team?',
            zone: 'green',
          },
        ],
      },
    },
  },
  {
    id: 'sandbox-cp-predict',
    blockType: 'sandbox_cp_predict',
    label: '6 · Checkpoint: Predict-then-reveal',
    rawContent: {
      title: 'Predict, then reveal',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Guess before you see the tip',
          body:
            "Most 'we're fine with what we have' pushback isn't a hard rejection. " +
            'Take a guess — then we show the coaching point.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'predict-then-reveal',
        question: 'Is "we\'re fine with what we have" usually a real blocker, or a soft no?',
        options: ['Real blocker', 'Soft no / status-quo comfort'],
        correctIndex: 1,
        reveal:
          "It's usually status-quo comfort — change feels riskier than staying put. " +
          'Clarify the risk they feel before you pitch anything new.',
      },
    },
  },
  {
    id: 'sandbox-cp-tune-line',
    blockType: 'sandbox_cp_rotary_dial',
    label: '7 · Checkpoint: Rotary dial',
    rawContent: {
      title: 'Rotary dial',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Twist to the middle tone',
          body: 'Rotate the dial between too soft and too pushy. Land in the marked zone, then Check.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'rotary-dial',
        leftLabel: 'Too passive',
        rightLabel: 'Too pushy',
        variants: [
          'Yeah, pricing is confusing for a lot of folks — happy to send a deck whenever.',
          'Fair — this can cut your ramp time in half, so how are you measuring that cost today?',
          "Look, if budget is the issue we need a yes this week or I can't help.",
        ],
        correctMin: 38,
        correctMax: 62,
      },
    },
  },
  {
    id: 'sandbox-cp-match-pairs',
    blockType: 'sandbox_cp_connect_pairs',
    label: '8 · Checkpoint: Connect pairs',
    rawContent: {
      title: 'Connect the response',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Objection → best one-liner',
          body: 'Drag from an objection type on the left onto the response that fits it on the right.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'connect-pairs',
        prompt: 'Drag from left to right to draw a connecting line.',
        pairs: [
          {
            id: 'price',
            left: 'Price / expensive',
            right: 'Fair — compared to what outcome are you measuring cost?',
          },
          {
            id: 'timing',
            left: 'Timing / not now',
            right: 'What would need to be true for this to matter in the next 90 days?',
          },
          {
            id: 'status',
            left: 'Status quo',
            right: "What's the cost of leaving things as they are for another quarter?",
          },
        ],
      },
    },
  },
  {
    id: 'sandbox-cp-build-response',
    blockType: 'sandbox_cp_build_response',
    label: '9 · Checkpoint: Build-the-response',
    rawContent: {
      title: 'Build the response',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Assemble the talk track',
          body: 'Tap the phrase chips in the right order to build a full strong reply.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'build-the-response',
        prompt: 'Tap chips in order to assemble the reply.',
        chips: [
          'Fair — I hear the cost concern.',
          'This can cut your ramp time in half,',
          'so how are you measuring that cost today?',
        ],
      },
    },
  },
  {
    id: 'sandbox-cp-spot-flaw',
    blockType: 'sandbox_cp_spot_flaw',
    label: '10 · Checkpoint: Spot-the-flaw',
    rawContent: {
      title: 'Spot the flaw',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Find the undercut',
          body: 'This response mostly works — but one line quietly weakens it. Tap the flaw.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'spot-the-flaw',
        prompt: 'Tap the line that undercuts the rest.',
        lines: [
          'Fair — cost is a real question for most teams.',
          "I'm sorry if I came across as pushy earlier — that was my bad.",
          'This can cut ramp time in half once reps practice live scenarios.',
          'How are you measuring that cost against another quarter of slow ramp?',
        ],
        flawIndex: 1,
        explanation:
          'The apology invites the buyer to focus on your delivery instead of their outcome — skip it and stay on the value frame.',
      },
    },
  },
  {
    id: 'sandbox-cp-circle-category',
    blockType: 'sandbox_cp_circle_category',
    label: '11 · Checkpoint: Circle-the-category',
    rawContent: {
      title: 'Circle the category',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Name the objection type',
          body: 'Read the buyer line, then tap the category that fits best.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'circle-the-category',
        buyerLine: "We're locked into our current vendor through the end of the year.",
        categories: ['Price', 'Timing', 'Trust', 'Status quo'],
        correct: 'Timing',
      },
    },
  },
  {
    id: 'sandbox-cp-rank-priority',
    blockType: 'sandbox_cp_rank_priority',
    label: '12 · Checkpoint: Rank-by-priority',
    rawContent: {
      title: 'Rank by priority',
      lessonLabel: 'Sandbox checkpoint',
      sections: [
        {
          heading: 'Weight the signals',
          body:
            'When qualifying a prospect, which signals matter most? Drag to rank — highest priority at the top.',
        },
      ],
      sandboxCheckpoint: {
        kind: 'rank-by-priority',
        prompt: 'Rank by importance (top = most important). Not a sequence — a weighting.',
        items: [
          { id: 'pain', text: 'Clear pain tied to a business outcome' },
          { id: 'authority', text: 'Access to someone who can approve budget' },
          { id: 'timeline', text: 'A real timeline to change (not "someday")' },
          { id: 'logo', text: 'Whether their logo would look good on our site' },
        ],
      },
    },
  },
];
