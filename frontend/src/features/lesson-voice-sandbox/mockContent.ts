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
];