'use client';

import { useMemo, useState } from 'react';
import type { LibraryCourse } from '@/types/module';
import { SalesRepLibraryCoursesPanel } from '@/features/module-library/SalesRepLibraryCoursesPanel';
import {
  Search,
  X,
  MessageSquare,
  ShieldAlert,
  Swords,
  HelpCircle,
  Trophy,
  Pin,
  StickyNote,
  Plus,
  Pencil,
  Copy,
  Bookmark,
  BookmarkCheck,
  ArrowRight,
  SlidersHorizontal,
  Sparkles,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const BRAND_BLUE = 'var(--sn-dash-brand)';
const BRAND_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';

/* ─────────────────────────────────────────────────────────────────────── */
/* Types                                                                    */
/* ─────────────────────────────────────────────────────────────────────── */

type CategorySlug =
  | 'all'
  | 'talk-tracks'
  | 'objections'
  | 'battlecards'
  | 'discovery'
  | 'closing'
  | 'manager-pins'
  | 'my-notes';

interface CategoryDef {
  slug: CategorySlug;
  label: string;
  short: string;
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
  text: string;
  description: string;
  emptyHint: string;
}

interface LibraryItem {
  id: string;
  category: Exclude<CategorySlug, 'all'>;
  title: string;
  preview: string;
  body: string;
  tags: string[];
  source?: { kind: 'module' | 'manager' | 'self'; label: string };
  updatedAt: string;
  bookmarked: boolean;
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Categories                                                               */
/* ─────────────────────────────────────────────────────────────────────── */

const CATEGORIES: CategoryDef[] = [
  {
    slug: 'all',
    label: 'All resources',
    short: 'All',
    icon: SlidersHorizontal,
    bg: 'bg-muted/40',
    text: 'text-foreground',
    description: 'Everything in your library',
    emptyHint: '',
  },
  {
    slug: 'talk-tracks',
    label: 'Talk tracks',
    short: 'Talk tracks',
    icon: MessageSquare,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Reusable scripts for openers, value pitches, and follow-ups',
    emptyHint: 'Talk tracks from completed modules will appear here.',
  },
  {
    slug: 'objections',
    label: 'Objection responses',
    short: 'Objections',
    icon: ShieldAlert,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Proven responses for pushback on price, timing, fit, and more',
    emptyHint: 'Save objection-handling tracks as you complete the Guardian module.',
  },
  {
    slug: 'battlecards',
    label: 'Battlecards',
    short: 'Battlecards',
    icon: Swords,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Per-ICP and per-competitor cheat sheets you can scan before a call',
    emptyHint: 'Battlecards your manager pins or you create will live here.',
  },
  {
    slug: 'discovery',
    label: 'Discovery questions',
    short: 'Discovery',
    icon: HelpCircle,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Question banks for first calls, problem identification, and qualifying',
    emptyHint: 'Discovery question sets unlock as you progress through Detective.',
  },
  {
    slug: 'closing',
    label: 'Closing scripts',
    short: 'Closing',
    icon: Trophy,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Closing sequences, signature pushes, and contract conversation tracks',
    emptyHint: 'Complete the Closer module to populate this section.',
  },
  {
    slug: 'manager-pins',
    label: 'Manager pins',
    short: 'Pinned',
    icon: Pin,
    bg: 'bg-[color:var(--sn-dash-brand-subtle)]',
    text: 'text-[color:var(--sn-dash-text-brand)]',
    description: 'Resources your manager has flagged as required reading',
    emptyHint: 'When your manager pins something, it shows up here.',
  },
  {
    slug: 'my-notes',
    label: 'My notes',
    short: 'My notes',
    icon: StickyNote,
    bg: 'bg-slate-500/10',
    text: 'text-slate-500 dark:text-slate-400',
    description: 'Notes you write for yourself during modules and practice',
    emptyHint: 'Click + Add note to capture thoughts you want to revisit.',
  },
];

/* ─────────────────────────────────────────────────────────────────────── */
/* Mock data                                                                */
/* TODO: replace with fetch from /api/hatch/library or similar              */
/* ─────────────────────────────────────────────────────────────────────── */

const ITEMS: LibraryItem[] = [
  // ── Talk tracks ─────────────────────────────────────────────────────────
  {
    id: 'tt-1',
    category: 'talk-tracks',
    title: 'The 30-second opener',
    preview: "A pattern interrupt opener that earns the next 5 minutes of the prospect's attention without sounding like every other rep.",
    body: `THE 30-SECOND OPENER

"Hi [Name], this is [You] from [Company]. I'll be honest — this is a cold call. Want to give me 30 seconds and then you can decide if it's worth a real conversation?"

[Wait for "okay"]

"I work with [VP of Sales / Head of RevOps] at companies like [3 relevant peer companies]. The pattern I keep seeing is [specific pain — one sentence, no jargon].

Last quarter we helped [peer company] go from [before metric] to [after metric] in [timeframe].

I have no idea if that's relevant to you — but if it is, would 15 minutes next week be worth exploring?"

WHY IT WORKS
• Honesty earns trust ("this is a cold call")
• Permission asked + given makes them lean in
• Peer reference creates pattern recognition
• Specific outcome > vague claims
• Low-commitment ask ("15 minutes")

WHEN NOT TO USE
• If they sound rushed — switch to "I'll be quick: would [specific outcome] be worth 15 min next week?"
• If they're hostile — don't push, ask for a better time and end the call clean.`,
    tags: ['cold call', 'opener', 'pattern interrupt'],
    source: { kind: 'module', label: 'Module 02 · Diplomat — Your Role & Impact' },
    updatedAt: '3 days ago',
    bookmarked: true,
  },
  {
    id: 'tt-2',
    category: 'talk-tracks',
    title: 'Value narrative — problem → outcome',
    preview: 'A 3-beat structure for explaining what you do without listing features. Follows the "before, breakthrough, after" pattern.',
    body: `VALUE NARRATIVE — 3 BEATS

BEAT 1: BEFORE (the world without you)
"Most [target role] teams we talk to are stuck doing [painful thing] manually. They spend [X hours/week] on it, and the data is always [stale / incomplete / wrong]."

BEAT 2: BREAKTHROUGH (what changes)
"What we built lets them [specific capability] in [specific time]. So instead of [old painful workflow], they [new better workflow]."

BEAT 3: AFTER (the world with you)
"Our customers — like [name 1] and [name 2] — are now [specific outcome]. [Customer name] told us last month they [specific testimonial moment]."

DELIVERY NOTES
• Don't list features. Lead with the change in the prospect's day.
• Use "they" / "we helped them" — not "our product does X."
• End with a real customer name + a real moment, not a stat.`,
    tags: ['pitch', 'value prop', 'narrative'],
    source: { kind: 'module', label: 'Module 04 · Detective — Your Pitch' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },
  {
    id: 'tt-3',
    category: 'talk-tracks',
    title: 'Voicemail that actually gets returned',
    preview: 'Sub-25-second voicemail script. Specific, short, ends with a real reason to call back.',
    body: `VOICEMAIL — UNDER 25 SECONDS

"Hi [Name], [You] at [Company]. Quick reason for the call —

I noticed [specific trigger event from their company: news, hiring, announcement, etc.].

We just helped [peer company] navigate the same thing and the result was [specific outcome].

Wanted to share what worked for them. I'll send a 2-line email after this with the gist. If it's useful, hit reply. If not, no worries.

Thanks [Name]."

THE 3 RULES
1. Trigger event, not generic "I wanted to reach out"
2. Always pair with an email — voicemail alone is dead
3. Give them an off-ramp ("if not, no worries") so they don't feel chased`,
    tags: ['voicemail', 'follow-up', 'cold outreach'],
    source: { kind: 'module', label: 'Module 09 · Closer — Follow Up' },
    updatedAt: '2 weeks ago',
    bookmarked: true,
  },
  {
    id: 'tt-4',
    category: 'talk-tracks',
    title: 'The "polite no" reframe',
    preview: 'When prospect says "we already have something like that," redirect to a comparison conversation without sounding desperate.',
    body: `WHEN THEY SAY "WE ALREADY HAVE SOMETHING"

"That makes sense — most teams at your stage do.

Quick question: are you happy with how it's working? Most of the people we end up working with had [Competitor X] in place — they didn't switch because [Competitor X] was bad, they switched because [specific limitation that's a fair criticism, not a hatchet job].

If [your tool] is doing what you need, that's great. But if any of that sounds familiar, it might be worth a 15-min comparison call."

WHY IT WORKS
• Doesn't trash the competitor (you'll lose credibility)
• Acknowledges they made a smart choice at the time
• Plants a real, fair limitation
• Low-pressure off-ramp`,
    tags: ['competitive', 'reframe', 'objection'],
    source: { kind: 'module', label: 'Module 06 · Guardian — Pain Killers' },
    updatedAt: '4 days ago',
    bookmarked: false,
  },

  // ── Objection responses ─────────────────────────────────────────────────
  {
    id: 'obj-1',
    category: 'objections',
    title: '"It\'s too expensive"',
    preview: 'Three responses depending on whether the price objection is real, a stalling tactic, or a negotiation opener.',
    body: `"IT'S TOO EXPENSIVE"

This usually means one of three things. Diagnose before you respond.

OPTION A — IF IT'S A REAL BUDGET CONSTRAINT
"Totally fair. Help me understand — is this a 'not now' or 'not at this price ever'? Because the answer changes what I'd recommend.

If it's timing, let's set up a check-in for [next quarter / new fiscal year].

If it's price, walk me through what you'd need it to be — and I'll be honest about whether we can get there or not."

OPTION B — IF IT'S A STALL
"I hear you. Just so I don't waste your time — if cost weren't an issue, would this be the right solution for [specific outcome they care about]?"

[If yes → talk ROI / phased rollout]
[If no → the price isn't actually the problem]

OPTION C — IF IT'S A NEGOTIATION
"What were you hoping to land at?"

Then shut up. Let them name the number first.

GOLDEN RULE
Never drop the price without getting something in return: longer term, faster decision, expanded scope, case study rights.`,
    tags: ['price', 'pushback', 'negotiation'],
    source: { kind: 'module', label: 'Module 06 · Guardian — Objections' },
    updatedAt: '5 days ago',
    bookmarked: true,
  },
  {
    id: 'obj-2',
    category: 'objections',
    title: '"We need to think about it"',
    preview: 'The most common stall in B2B sales. Diagnose what they\'re actually thinking about and surface the real blocker.',
    body: `"WE NEED TO THINK ABOUT IT"

This is almost never about thinking. It's about an unspoken concern.

THE RESPONSE
"Of course — this is a real decision. Mind if I ask: what specifically do you need to think through? It usually comes down to one of three things — fit, timing, or buy-in from someone else. Which is closest?"

THEN BRANCH:

IF FIT → "What's the part you're not sure about? Let's pressure-test it now."

IF TIMING → "What needs to be true in [timeframe] for this to be right? Let's plan for that."

IF BUY-IN → "Who else needs to be comfortable with this? Can we set up a call with them so I can answer their questions directly?"

WHAT NOT TO DO
• Don't say "great, when should I follow up?" — you're handing them an exit
• Don't immediately offer a discount — you're training them that hesitation = price drops
• Don't summarize the value prop again — they heard it`,
    tags: ['stall', 'follow-up', 'multi-stakeholder'],
    source: { kind: 'module', label: 'Module 06 · Guardian — Objections' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },
  {
    id: 'obj-3',
    category: 'objections',
    title: '"Send me some information"',
    preview: 'Don\'t take the bait. This is a polite brush-off 80% of the time. Here\'s how to convert it into a real next step.',
    body: `"JUST SEND ME SOME INFORMATION"

The prospect is being polite. They want you off the phone.

Sending generic info = your email gets ignored. Sending nothing = you're rude.

THE PIVOT
"Happy to. Quick question first so I send the right thing — what specifically are you trying to solve? I have one-pagers for [3 different use cases], and I don't want to send the wrong one."

[They tell you. Now you have qualifying info.]

"Got it. I'll send over the [specific] case study and the [specific] one-pager. After you've had a chance to skim it, what's a good time next week to spend 15 minutes on whether it's a fit?"

WHY IT WORKS
• You sound helpful, not pushy
• You qualify them with a single question
• You set up the next call before sending — so they have a reason to read

IF THEY WON'T COMMIT TO A NEXT CALL
"No problem. I'll send it over. If after reading it you think it's worth a deeper conversation, just hit reply. If not, no hard feelings."

Then: send it. Send a tight 2-day follow-up. Move on.`,
    tags: ['stall', 'qualification', 'follow-up'],
    source: { kind: 'module', label: 'Module 06 · Guardian — Objections' },
    updatedAt: '2 weeks ago',
    bookmarked: false,
  },
  {
    id: 'obj-4',
    category: 'objections',
    title: '"We\'re happy with our current vendor"',
    preview: 'Don\'t attack the incumbent. Plant doubt about a specific limitation and offer a comparison frame.',
    body: `"WE'RE HAPPY WITH [INCUMBENT]"

NEVER trash the competitor. You'll sound desperate and they'll defend the relationship out of reflex.

THE FRAME
"That's good to hear — [Incumbent] is a solid choice for [specific use case].

Just so I understand fit: most teams that switch from [Incumbent] to us did it because of [specific, real limitation — be honest, not exaggerated]. Is that something you've run into?"

[If yes → you have an opening]
[If no → "Sounds like they're a great fit. If anything changes, you know where to find me." End clean.]

WHAT TO PLANT
• A real limitation you can prove with a customer story
• Not a feature gap — talk about what it costs them in time/money/quality
• Specific is better than general ("their reporting takes 3 days to update" vs "their reporting is slow")

THE CLOSING MOVE
"If it's worth 15 minutes to compare, I can show you exactly where we're different — and where they're better. I'll be honest both ways."

The "I'll tell you where we're worse too" line makes you instantly more credible.`,
    tags: ['competitive', 'incumbent', 'displacement'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '3 days ago',
    bookmarked: true,
  },

  // ── Battlecards ─────────────────────────────────────────────────────────
  {
    id: 'bc-1',
    category: 'battlecards',
    title: 'ICP: Mid-market RevOps leaders',
    preview: 'Profile of our highest-converting buyer persona — including pains, triggers, and language they use.',
    body: `IDEAL CUSTOMER PROFILE — MID-MARKET REVOPS

WHO
• Title: VP/Director/Head of RevOps, Sales Ops, or Revenue
• Company: 100–800 employees, B2B SaaS, $20M–$200M ARR
• Stage: Series B–D, just hired their first dedicated ops leader

WHAT THEY OWN
• Pipeline data quality
• Sales/CS/Marketing tooling stack
• Forecasting and reporting to leadership
• Comp and territory design

PAINS THAT WIN DEALS
1. Forecast accuracy — they're getting beat up by the CEO every QBR
2. Stitching data across HubSpot/Salesforce + Gong + LinkedIn = 3 days/week
3. AE adoption — reps don't update CRM, so reports are wrong
4. Hiring — they got headcount approved but can't find good people

TRIGGER EVENTS
• Just raised a round
• Hired a new CRO
• Shifted from PLG to sales-led (or vice versa)
• Got dinged on a forecast miss in a board meeting

LANGUAGE THEY USE
• "Source of truth"
• "Forecast accuracy"
• "Rep productivity"
• "Time-to-insight"

LANGUAGE TO AVOID
• "Synergies", "leverage", "best-of-breed" — corporate speak
• "Hatch-powered" without specifics — they've heard it 100x
• Anything that sounds like a marketing landing page`,
    tags: ['ICP', 'RevOps', 'mid-market', 'persona'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '1 day ago',
    bookmarked: true,
  },
  {
    id: 'bc-2',
    category: 'battlecards',
    title: 'Competitor: Salesforce vs. us',
    preview: 'Where Salesforce wins, where we win, and the 3 specific moments to bring up the comparison.',
    body: `SALESFORCE COMPARISON

WHERE SALESFORCE WINS — DON'T FIGHT THESE
• Enterprise scale (10k+ users)
• Customization depth (any workflow, any object)
• Ecosystem (every integration on earth)
• Brand safety (no one gets fired for buying SFDC)

WHERE WE WIN — LEAD WITH THESE
• Time-to-value: live in 2 weeks, not 6 months
• Total cost: 60% lower at our typical customer size
• AE adoption: reps actually use it (we have data)
• Mobile-first: SFDC mobile is universally hated

THE 3 MOMENTS TO BRING UP THE COMPARISON
1. When they mention "we tried Salesforce" → "What didn't work?"
2. When they say budget concern → "Compared to what?"
3. When the deal is stalling → "Are you also evaluating SFDC? Let me show you where we'd be a worse fit so you can decide."

PROOF POINTS
• [Customer A]: switched off SFDC, saved $400k/yr, 3x AE engagement
• [Customer B]: chose us over SFDC, live in 12 days, NPS +71
• [Analyst quote] from G2: "the modern Salesforce alternative"

THE HONESTY MOVE
If asked "should we just go with Salesforce?", say:
"If you're a Fortune 500 with 5,000 reps and 10 years of customizations to migrate — yes, probably. If you're a 200-person company that needs to move fast, that's where we win."

Sounds humble, lands as confidence.`,
    tags: ['competitor', 'Salesforce', 'comparison'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '5 days ago',
    bookmarked: true,
  },
  {
    id: 'bc-3',
    category: 'battlecards',
    title: 'Industry: B2B SaaS post-Series B',
    preview: 'Vertical-specific context, common stack, and the 5 questions that move these deals.',
    body: `VERTICAL: B2B SaaS, POST-SERIES B

CONTEXT
• Just raised, scaling go-to-market team
• Hiring AEs, building sales infrastructure for the first time
• CEO/CRO under board pressure to hit numbers and prove the model

TYPICAL STACK
• HubSpot or Salesforce (50/50 split)
• Outreach or Salesloft for sequencing
• Gong or Chorus for call recording
• Looker or Tableau for reporting

THE 5 QUESTIONS THAT MOVE DEALS
1. "How are you forecasting today, and how confident is your CRO in those numbers?"
2. "What's your AE-to-pipeline ratio look like? Are reps creating their own?"
3. "When the board asks how the quarter is shaping up — how long does it take you to answer?"
4. "What broke in the last quarter that shouldn't have broken?"
5. "If you had to fix one thing in your sales motion before next quarter, what would it be?"

WATCH-OUTS
• They've been pitched by 50 vendors — be different, not louder
• Decision usually involves CRO + RevOps + sometimes CFO for spend
• Implementation timeline is the real blocker, not price`,
    tags: ['vertical', 'SaaS', 'post-Series-B'],
    source: { kind: 'module', label: 'Module 03 · Marksman — Company ICP' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },

  // ── Discovery questions ─────────────────────────────────────────────────
  {
    id: 'dq-1',
    category: 'discovery',
    title: 'First-call discovery — the 7 essentials',
    preview: 'The seven questions every first call should answer. Skip one and you\'ll be back asking it on call two.',
    body: `FIRST-CALL DISCOVERY — THE 7 ESSENTIALS

By the end of call one, you should know:

1. PROBLEM
"What made you take this meeting? What's not working today?"

2. CURRENT STATE
"How are you handling [problem] right now? What's that costing you?"

3. IMPACT
"What happens if this doesn't get fixed in the next 6 months?"

4. AUTHORITY
"Walk me through how decisions like this typically get made at [company]?"

5. TIMELINE
"Is there a specific event driving this — board meeting, fiscal year, project kickoff?"

6. BUDGET (CONTEXT, NOT NUMBER)
"Have you started looking at solutions, or is this still in the 'is this even a thing' stage?"

7. CHAMPION SIGNAL
"What would success look like 90 days after solving this?"

THE GOLDEN ORDER
Don't ask in this order. Earn each question with the previous one.
Problem → Current state → Impact → Timeline → Authority → Budget → Champion

THE FAILURE MODE
Asking budget too early. They'll think you're a vendor, not a partner.`,
    tags: ['discovery', 'first call', 'qualification'],
    source: { kind: 'module', label: 'Module 04 · Detective — Discovery' },
    updatedAt: '1 week ago',
    bookmarked: true,
  },
  {
    id: 'dq-2',
    category: 'discovery',
    title: 'Pain-funnel questions',
    preview: 'Five layers deep — go from "we have a problem" to "here\'s exactly what it costs us in dollars and people."',
    body: `THE PAIN FUNNEL

LAYER 1 — SURFACE
"Tell me about [topic]."
[Listen]

LAYER 2 — SPECIFICITY
"Can you give me a recent example?"
[Now you have a story, not a generality]

LAYER 3 — IMPACT
"When that happened, what did it cost you?" (time / money / people / deals)

LAYER 4 — ESCALATION
"How does that affect [your boss / your team / the company]?"

LAYER 5 — STAKES
"If this kept happening for the next year, what would change?"

THE RULE
Don't pitch until you've gotten to layer 4 minimum.

If they say "this is fine, we'll just keep doing it" at layer 5 — they're not a real prospect right now. End the call clean and move on.`,
    tags: ['discovery', 'pain', 'qualification'],
    source: { kind: 'module', label: 'Module 04 · Detective — Discovery' },
    updatedAt: '2 weeks ago',
    bookmarked: false,
  },
  {
    id: 'dq-3',
    category: 'discovery',
    title: 'Champion-building questions',
    preview: 'Questions that turn a contact into an internal advocate who sells for you when you\'re not in the room.',
    body: `CHAMPION-BUILDING QUESTIONS

A champion isn't someone who likes you. A champion is someone whose career gets better if your deal closes.

QUESTIONS TO IDENTIFY THEM
"What would solving this mean for you personally?"
"Whose problem does this become if it doesn't get fixed?"
"Who else on your team is feeling this?"

QUESTIONS TO ARM THEM
"If you had to pitch this to your CFO, what would you need from me?"
"What questions has [decision maker] asked in past projects that I should be ready for?"
"What's the strongest objection you'll get internally — and how do you want to answer it?"

QUESTIONS TO TEST THEM
"Would you be comfortable forwarding the proposal to [decision maker] with your endorsement?"
"Can we set up a 15-min call with [decision maker] in the next two weeks?"

If they hedge on either of those — they're not a champion yet. They're a contact.

THE TELL
Real champions ask YOU questions about how to get the deal done. Contacts wait for you to drive everything.`,
    tags: ['champion', 'multi-thread', 'enterprise'],
    source: { kind: 'module', label: 'Module 04 · Detective — Discovery' },
    updatedAt: '4 days ago',
    bookmarked: false,
  },

  // ── Closing scripts ─────────────────────────────────────────────────────
  {
    id: 'cl-1',
    category: 'closing',
    title: 'The "is there any reason" close',
    preview: 'Low-pressure trial close that surfaces every remaining objection without forcing a yes/no.',
    body: `THE "IS THERE ANY REASON" CLOSE

USE WHEN
You've done discovery, pitched, handled objections. You think they're ready but haven't asked.

THE LINE
"Based on everything we've talked about, is there any reason we wouldn't move forward together?"

WHY IT WORKS
• It's not "are you ready?" (too pushy)
• It's not "what do you think?" (too vague)
• It surfaces hidden objections you haven't addressed
• If they say "no reason" — they've just verbally committed

THE BRANCHES

IF THEY SAY "NO, I'M IN"
"Great. Let's talk paperwork. I'll send the agreement over today — what's the best email?"

IF THEY HEDGE ("I just need to...")
"Of course. Help me understand what specifically you need to confirm — and let's see if we can resolve it on this call."
[Now you have the real objection]

IF THEY GO QUIET
"It's okay if there's a concern — I'd rather hear it now than have you sign and regret it. What's on your mind?"

THE DON'T
Don't ask this 5 minutes into the call. Earn the right.`,
    tags: ['closing', 'trial close', 'commitment'],
    source: { kind: 'module', label: 'Module 09 · Closer — Closing' },
    updatedAt: '6 days ago',
    bookmarked: true,
  },
  {
    id: 'cl-2',
    category: 'closing',
    title: 'Signature push — overcoming the last 1%',
    preview: 'They\'ve verbally agreed but the contract is sitting in their inbox unsigned for 4 days. Use this.',
    body: `THE SIGNATURE PUSH

CONTEXT
Verbal yes given. Contract sent. Days passing. Crickets.

DAY 2 — LIGHT TOUCH
"Hey [Name] — just bumping this up. Anything you need from me to get this across the line?"

DAY 4 — DIRECT
"Hi [Name], wanted to check in. The agreement is still sitting in your inbox — is there a blocker on your end I can help with?

Quick question: are we still aligned on starting [date]? If something changed, that's okay — I'd rather know now than guess."

DAY 7 — THE HONEST MOVE
"[Name], I'll be honest — the radio silence has me wondering if priorities shifted. Totally understand if they did.

If you're still in: just need 30 seconds of your time to sign.
If you're out or paused: just tell me — no hard feelings, and we can revisit when timing is better.

Either way, I'd rather know."

DAY 10 — THE BREAK-UP
"[Name] — closing the loop on this since I haven't heard back. Assuming priorities shifted, which is totally normal.

I'll close out the file on my end. If anything changes in the next quarter, you know where to find me.

Thanks for the conversations — wishing you the best."

WHY THE BREAK-UP WORKS
• It's not aggressive
• It removes the obligation they feel to respond
• 40% of break-ups get a response: "wait, no, here's what's going on..."

If you don't hear back after the break-up — they were never closing.`,
    tags: ['closing', 'follow-up', 'signature', 'break-up'],
    source: { kind: 'module', label: 'Module 09 · Closer — Closing' },
    updatedAt: '3 days ago',
    bookmarked: false,
  },
  {
    id: 'cl-3',
    category: 'closing',
    title: 'Multi-stakeholder closing checklist',
    preview: 'Before pushing for signature, confirm all five gates have been cleared — or you\'ll get a "we need to take this back to..."',
    body: `MULTI-STAKEHOLDER CLOSING — THE 5 GATES

Before asking for signature, confirm each:

GATE 1 — ECONOMIC BUYER
"Does [Name] have authority to sign at this dollar amount?"
Verify: get a "yes" on the call, not from your champion.

GATE 2 — SECURITY / LEGAL
"Has [Security/Legal] reviewed?"
Common timeline killer. Check on day one of the procurement cycle.

GATE 3 — IT / IMPLEMENTATION
"Has IT confirmed they can support this stack?"
If they haven't, schedule a 30-min IT call before paper.

GATE 4 — FINANCE
"Is the budget allocated this quarter or do we need to wait?"
Get the PO process clear: who creates, who approves, how long.

GATE 5 — END USERS
"Have the people who'll actually use this signed off?"
End-user resistance is the silent deal killer.

THE CONFIRM-ALL CALL
Before final paper, run a 15-min "alignment call" with champion:
"I want to make sure we're set up for a clean close. Can you walk me through where each of these gates is?"

If even one is fuzzy — don't push paper. Fix the gate first.`,
    tags: ['closing', 'enterprise', 'multi-stakeholder', 'procurement'],
    source: { kind: 'module', label: 'Module 09 · Closer — Closing' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },

  // ── Manager pins ────────────────────────────────────────────────────────
  {
    id: 'mp-1',
    category: 'manager-pins',
    title: 'Q4 messaging update — please read by Friday',
    preview: 'New positioning landed for Q4. Three changes to how we talk about ourselves, with talking points for objections.',
    body: `Q4 MESSAGING UPDATE

Hi team — leadership locked the Q4 narrative on Monday. Three changes effective immediately:

1. NEW HEADLINE
OLD: "The modern revenue platform"
NEW: "The forecasting platform sales leaders actually trust"

WHY: We tested both with 12 customers. The new line gets a follow-up question 3x more often. Forecasting > generic "revenue."

2. PRIMARY USE CASE FOCUS
We're leaning hard into forecasting accuracy this quarter. Lead every conversation with that — not pipeline visibility, not rep productivity.

3. PRICING CONVERSATION
New floor: $40k/year for any deal under 50 seats. No exceptions without VP approval. We're walking from low-margin business this quarter.

EXPECTED OBJECTION
"That's higher than [last quote / competitor X]"
RESPONSE: "Our pricing reflects what we now charge new customers — and we've doubled investment in forecasting features. Happy to share the roadmap that justifies it."

QUESTIONS? Hit me on Slack.

— Sarah`,
    tags: ['Q4', 'messaging', 'pricing'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '2 days ago',
    bookmarked: true,
  },
  {
    id: 'mp-2',
    category: 'manager-pins',
    title: 'Required: Demo flow v3 walkthrough',
    preview: 'Updated demo script for the new dashboard. Watch the recording, practice once, then run it on a real call.',
    body: `DEMO FLOW v3 — REQUIRED VIEWING

The product team rebuilt the forecasting dashboard. Old demo flow doesn't show off the new stuff.

NEW FLOW (15 min)

MIN 0–2: SETUP
Don't open the product. Confirm one more time: "Before I show this — what's the one thing you most want to see?"

MIN 2–6: FORECASTING DASHBOARD (THE NEW STAR)
Lead here. This is where we beat everyone now.
Walk through: real-time pipeline → Hatch-flagged at-risk deals → roll-up view.
Pause for reactions every 90 seconds.

MIN 6–10: DEAL DETAIL VIEW
Click into one deal from the dashboard. Show the activity timeline + email sentiment scoring.
This is the "wow" moment in 3/5 of our recent demos.

MIN 10–13: REP COCKPIT
Show what an AE sees daily. This wins the RevOps person who's worried about adoption.

MIN 13–15: WRAP
"Based on what you saw, what would change for you in the first 30 days?"
Don't ask for next steps until they answer that.

PRACTICE BEFORE RUNNING IT LIVE
Record yourself doing it once. Send it to me, I'll give 5 min of feedback.

— Sarah`,
    tags: ['demo', 'product update', 'required'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '5 days ago',
    bookmarked: true,
  },
  {
    id: 'mp-3',
    category: 'manager-pins',
    title: 'Customer story: Acme — perfect for forecasting deals',
    preview: 'New case study. Use this in any deal where forecasting accuracy comes up.',
    body: `CUSTOMER STORY — ACME CO.

WHO
Series C B2B SaaS, ~400 employees. RevOps team of 6.

THE BEFORE
• Forecast accuracy was ±18% (industry avg is ±10%)
• CRO got blindsided 3 quarters in a row
• Reports took 3 days to compile every Monday

WHAT WE DID
Implemented in 9 days. AE adoption hit 91% in week 2.

THE AFTER (90 days post-launch)
• Forecast accuracy: ±4%
• Monday reports: automated, ready by 8am
• CRO told the board: "first quarter in two years I felt confident in the number"

THE QUOTE
"We were skeptical of another tool. Eight weeks in, it's the only thing my team won't let me cancel."
— [VP RevOps, Acme]

WHEN TO USE
• Any deal where forecasting accuracy is a stated pain
• Any deal where the prospect mentions "blindsided" or "missed" forecasts
• Anyone Series B–D B2B SaaS

WHEN NOT TO USE
• Enterprise deals (Acme is mid-market — wrong scale)
• Deals where the buyer cares more about marketing attribution

ASK ME for the full case study PDF if a prospect wants more detail.

— Sarah`,
    tags: ['case study', 'forecasting', 'mid-market'],
    source: { kind: 'manager', label: 'Pinned by Sarah K.' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },

  // ── My notes ────────────────────────────────────────────────────────────
  {
    id: 'mn-1',
    category: 'my-notes',
    title: 'My discovery call hit list',
    preview: 'Personal cheat sheet I keep open during every first call. Combination of best questions from training + things that have worked for me.',
    body: `MY FIRST-CALL HIT LIST

ALWAYS ASK THESE
- "What made you take the meeting?" (find the trigger)
- "Walk me through how this would get prioritized internally"
- "What's the one thing you most want to be true 90 days from now?"

QUESTIONS THAT HAVE LANDED RECENTLY
- "If we ended this call and you decided to do nothing — what would change in your day?"
   → asked this on the [Customer X] call, they paused for 10 seconds, said "honestly nothing fast enough"
- "What did you try before this that didn't work?"
   → almost always opens up the real story

NEVER FORGET
- Ask about budget LAST
- Get a date on the calendar before ending the call
- Send the recap email same day

WORKING ON
- I keep talking too much in min 8–12. Need to shut up more.
- Practice the "is there any reason..." trial close.`,
    tags: ['personal', 'discovery'],
    source: { kind: 'self', label: 'Created by you' },
    updatedAt: 'Yesterday',
    bookmarked: true,
  },
  {
    id: 'mn-2',
    category: 'my-notes',
    title: 'Things I keep getting stuck on',
    preview: 'Running list of objections and moments I freeze up — to bring to next 1:1 with Sarah.',
    body: `WHERE I'M GETTING STUCK

PATTERN 1 — WHEN THEY ASK ABOUT INTEGRATIONS I DON'T KNOW
I default to "let me get back to you" too often. Need a better holding response.

Try: "We've built this kind of integration before. Let me confirm specifics with our solutions team and have an answer in your inbox by EOD — what would be the deal-breaker on integrations for you?"
(Turns the question back into discovery while still being honest about the gap)

PATTERN 2 — WHEN THE BUYER GOES SILENT MID-CALL
I fill the silence. Bad habit.

Try: count to 5 in my head before saying anything.

PATTERN 3 — WHEN PRICE COMES UP TOO EARLY
I either dodge it (looks shifty) or quote a number (loses leverage).

Try: "Happy to share pricing — but only if it'll actually be useful. Mind if I ask 2 questions first so I quote you the right thing?"

BRING TO 1:1
- Pattern 2 specifically. Sarah said she does the 5-count.`,
    tags: ['personal', 'reflection', 'coaching'],
    source: { kind: 'self', label: 'Created by you' },
    updatedAt: '3 days ago',
    bookmarked: false,
  },
  {
    id: 'mn-3',
    category: 'my-notes',
    title: 'Voicemail script — version 4',
    preview: 'Iterating on my voicemail until callbacks hit 15%. Currently at 8%.',
    body: `VOICEMAIL — V4 (current)

"Hi [Name], [me] from SalesNest. Quick reason for the call —

Saw [trigger event]. We just helped [peer company] navigate the same thing — they cut their forecast variance in half.

I'll send a 2-line email after this with the gist. If it's useful, hit reply. If not, no worries.

Thanks [Name]."

CALLBACK RATES BY VERSION
- V1: 3% (too long, too generic)
- V2: 5% (added trigger event — helped)
- V3: 6% (cut to under 30 sec)
- V4: 8% (added the "no worries" off-ramp)

NEXT TO TRY (V5)
- Drop the company name in the opener
- Be even more specific on the peer reference

GOAL: 15% by end of month.`,
    tags: ['personal', 'voicemail', 'experiment'],
    source: { kind: 'self', label: 'Created by you' },
    updatedAt: '1 week ago',
    bookmarked: false,
  },
];

/* ─────────────────────────────────────────────────────────────────────── */
/* Helpers                                                                  */
/* ─────────────────────────────────────────────────────────────────────── */

function getCategoryDef(slug: CategorySlug): CategoryDef {
  return CATEGORIES.find((c) => c.slug === slug) ?? CATEGORIES[0];
}

function categoryItemCount(slug: CategorySlug, items: LibraryItem[]): number {
  if (slug === 'all') return items.length;
  return items.filter((i) => i.category === slug).length;
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Main page                                                                */
/* ─────────────────────────────────────────────────────────────────────── */

type SalesRepLibraryTab = 'programs' | 'resources';

type SalesRepLibraryPageProps = {
  initialCourses?: LibraryCourse[];
};

export function SalesRepLibraryPage({ initialCourses = [] }: SalesRepLibraryPageProps) {
  const [libraryTab, setLibraryTab] = useState<SalesRepLibraryTab>('programs');
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategorySlug>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [selectedItem, setSelectedItem] = useState<LibraryItem | null>(null);

  const filteredItems = useMemo(() => {
    let items = ITEMS;
    if (activeCategory !== 'all') {
      items = items.filter((i) => i.category === activeCategory);
    }
    if (bookmarkedOnly) {
      items = items.filter((i) => i.bookmarked);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.preview.toLowerCase().includes(q) ||
          i.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return items;
  }, [activeCategory, query, bookmarkedOnly]);

  const activeDef = getCategoryDef(activeCategory);

  return (
    <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full min-w-0 flex-1 flex-col overflow-x-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">

      <div
        className="pointer-events-none absolute left-1/2 top-0 -z-0 h-[420px] w-[820px] -translate-x-1/2 opacity-50 blur-[120px]"
        style={{ background: `radial-gradient(closest-side, ${BRAND_BLUE_SUBTLE}, transparent)` }}
        aria-hidden
      />

      <div className="relative mx-auto flex w-full max-w-[min(100%,92rem)] flex-1 flex-col px-4 pb-16 pt-8 sm:px-5 sm:pt-10 md:px-6 lg:px-8">

        {/* ════ Header ════ */}
        <header className="mb-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                Knowledge base
              </p>
              <h1 className="mt-2 text-balance text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Sales library
              </h1>
              <p className="mt-2 max-w-xl text-[13px] font-normal leading-snug text-[color:var(--t2)]">
                {libraryTab === 'programs'
                  ? 'Training programs assigned to you — same layout as your manager’s library. Open a program to browse modules.'
                  : 'Talk tracks, battlecards, and proven scripts you can grab before any call.'}
              </p>
            </div>

            {libraryTab === 'resources' ? (
              <button
                className="group inline-flex items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-sm font-semibold text-[color:var(--t1)] transition-all hover:border-[color:var(--sn-dash-brand-border)]"
                onClick={() => {
                  console.log('TODO: open new note dialog');
                }}
              >
                <Plus className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                Add note
              </button>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-b border-[color:var(--line2)] pb-0">
            {(
              [
                { id: 'programs' as const, label: 'Training programs' },
                { id: 'resources' as const, label: 'Sales resources' },
              ] as const
            ).map((tab) => {
              const on = libraryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryTab(tab.id)}
                  className={cn(
                    '-mb-px border-b-2 px-4 pb-2.5 text-[13px] font-semibold transition-colors',
                    on
                      ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                      : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {libraryTab === 'resources' ? (
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--t3)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search talk tracks, objections, battlecards…"
                  className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] py-3 pl-11 pr-12 text-sm text-[color:var(--t1)] outline-none transition-all placeholder:text-[color:var(--t3)] focus:border-[color:var(--sn-dash-brand-border)]"
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                onClick={() => setBookmarkedOnly((b) => !b)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium shadow-sm transition-all',
                  bookmarkedOnly
                    ? 'text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground hover:border-[color:var(--sn-dash-brand-border)]',
                )}
                style={
                  bookmarkedOnly
                    ? { backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER, color: BRAND_TEXT }
                    : undefined
                }
              >
                {bookmarkedOnly ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                Saved only
              </button>
            </div>
          ) : null}
        </header>

        {libraryTab === 'programs' ? (
          <div className="-mx-4 sm:-mx-5 md:-mx-6 lg:-mx-8">
            <SalesRepLibraryCoursesPanel initialCourses={initialCourses} />
          </div>
        ) : null}

        {/* Smart suggestion strip */}
        {libraryTab === 'resources' && !query && activeCategory === 'all' && !bookmarkedOnly && (
          <div className="mb-6 overflow-hidden rounded-2xl border bg-gradient-to-r from-card via-card to-card/50 p-4" style={{ borderColor: BRAND_BORDER }}>
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">Smart suggestions</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Based on your recent practice sessions, these resources might help you most right now.
                </p>
              </div>
              <span className="hidden shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider sm:inline-flex"
                style={{ backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }}>
                Soon
              </span>
            </div>
          </div>
        )}

        {/* ════ Layout ════ */}
        {libraryTab === 'resources' ? (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">

          {/* Sidebar */}
          <aside className="lg:sticky lg:top-6 lg:w-64 lg:shrink-0">
            <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-3">
              <p className="section-label px-3 pb-2 pt-1 !text-[10px] !tracking-[0.15em]">
                Categories
              </p>
              <nav className="flex flex-col gap-0.5">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isActive = activeCategory === cat.slug;
                  const count = categoryItemCount(cat.slug, ITEMS);
                  return (
                    <button
                      key={cat.slug}
                      onClick={() => setActiveCategory(cat.slug)}
                      className={cn(
                        'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all',
                        isActive ? '' : 'hover:bg-muted/50',
                      )}
                      style={
                        isActive
                          ? { backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT }
                          : undefined
                      }
                    >
                      <div
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                          isActive ? 'bg-white/40 dark:bg-white/10' : cat.bg,
                        )}
                      >
                        <Icon className={cn('h-4 w-4', isActive ? '' : cat.text)} />
                      </div>
                      <span className={cn('flex-1 text-sm font-medium', isActive ? '' : 'text-[color:var(--t1)]')}>
                        {cat.short}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-xs font-semibold tabular-nums',
                          isActive ? 'opacity-70' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="mt-4 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
              <p className="text-xs font-semibold text-foreground">Tip</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Press <kbd className="rounded border border-border bg-card px-1 py-0.5 text-[10px] font-mono">/</kbd> from anywhere to jump to search.
              </p>
            </div>
          </aside>

          {/* Main content */}
          <main className="min-w-0 flex-1">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-[color:var(--t1)]">{activeDef.label}</h2>
                {activeDef.description && (
                  <p className="mt-0.5 truncate text-xs text-[color:var(--t2)]">{activeDef.description}</p>
                )}
              </div>
              <span className="shrink-0 text-xs font-medium text-[color:var(--t2)]">
                {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {filteredItems.length === 0 ? (
              <EmptyState
                category={activeDef}
                hasQuery={!!query}
                bookmarkedOnly={bookmarkedOnly}
                onClearQuery={() => setQuery('')}
                onClearBookmark={() => setBookmarkedOnly(false)}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredItems.map((item) => (
                  <LibraryCard
                    key={item.id}
                    item={item}
                    onClick={() => setSelectedItem(item)}
                  />
                ))}
              </div>
            )}
          </main>
        </div>
        ) : null}
      </div>

      {/* Side panel */}
      {libraryTab === 'resources' && selectedItem && (
        <DetailPanel
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Library card                                                             */
/* ─────────────────────────────────────────────────────────────────────── */

function LibraryCard({ item, onClick }: { item: LibraryItem; onClick: () => void }) {
  const cat = getCategoryDef(item.category);
  const Icon = cat.icon;

  return (
    <button
      onClick={onClick}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[color:var(--sn-dash-brand-border)]"
    >
      {item.bookmarked && (
        <div className="absolute right-4 top-4">
          <BookmarkCheck className="h-4 w-4" style={{ color: BRAND_TEXT }} />
        </div>
      )}

      <div className="mb-3 flex items-center gap-2">
        <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', cat.bg)}>
          <Icon className={cn('h-3.5 w-3.5', cat.text)} />
        </div>
        <span className={cn('text-[10px] font-bold uppercase tracking-wider', cat.text)}>
          {cat.short}
        </span>
      </div>

      <h3 className="text-base font-bold text-foreground line-clamp-2">{item.title}</h3>

      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground line-clamp-3">
        {item.preview}
      </p>

      {item.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {item.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              {tag}
            </span>
          ))}
          {item.tags.length > 3 && (
            <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              +{item.tags.length - 3}
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 truncate">
          <Clock className="h-3 w-3 shrink-0" />
          <span className="truncate">{item.updatedAt}</span>
        </div>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: BRAND_TEXT }} />
      </div>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Empty state                                                              */
/* ─────────────────────────────────────────────────────────────────────── */

function EmptyState({
  category,
  hasQuery,
  bookmarkedOnly,
  onClearQuery,
  onClearBookmark,
}: {
  category: CategoryDef;
  hasQuery: boolean;
  bookmarkedOnly: boolean;
  onClearQuery: () => void;
  onClearBookmark: () => void;
}) {
  const Icon = category.icon;
  const isFiltered = hasQuery || bookmarkedOnly;

  if (isFiltered) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-8 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/60">
          <Search className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-foreground">No matches</h3>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
          {hasQuery
            ? "We couldn't find anything matching your search. Try different keywords or clear your filters."
            : "You haven't bookmarked anything in this category yet."}
        </p>
        <div className="mt-5 flex items-center gap-2">
          {hasQuery && (
            <button
              onClick={onClearQuery}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60"
            >
              <X className="h-3 w-3" /> Clear search
            </button>
          )}
          {bookmarkedOnly && (
            <button
              onClick={onClearBookmark}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60"
            >
              <Bookmark className="h-3 w-3" /> Show all
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-8 py-16 text-center">
      <div className={cn('flex h-16 w-16 items-center justify-center rounded-2xl', category.bg)}>
        <Icon className={cn('h-7 w-7', category.text)} />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">
        Your {category.label.toLowerCase()} will live here
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        {category.emptyHint || 'Resources will populate here as you complete modules and your manager adds new content.'}
      </p>

      {category.slug === 'my-notes' && (
        <button
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md"
          style={{ backgroundColor: BRAND_BLUE }}
          onClick={() => console.log('TODO: open new note dialog')}
        >
          <Plus className="h-3.5 w-3.5" />
          Create your first note
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Detail panel                                                             */
/* ─────────────────────────────────────────────────────────────────────── */

function DetailPanel({ item, onClose }: { item: LibraryItem; onClose: () => void }) {
  const cat = getCategoryDef(item.category);
  const Icon = cat.icon;
  const [bookmarked, setBookmarked] = useState(item.bookmarked);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.warn('Clipboard not available');
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
        style={{ animation: 'fade-in 0.2s ease' }}
      />
      <aside
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-2xl"
        style={{ animation: 'slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}
        role="dialog"
        aria-modal="true"
      >
        <style>{`
          @keyframes slide-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
          @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        `}</style>

        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', cat.bg)}>
              <Icon className={cn('h-5 w-5', cat.text)} />
            </div>
            <div className="min-w-0">
              <span className={cn('text-[10px] font-bold uppercase tracking-wider', cat.text)}>
                {cat.short}
              </span>
              <h2 className="text-lg font-bold text-foreground line-clamp-2">{item.title}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-border px-6 py-3">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60"
          >
            <Copy className="h-3 w-3" />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={() => setBookmarked((b) => !b)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
              bookmarked
                ? 'border-[color:var(--sn-dash-brand-border)]'
                : 'border-border bg-card text-foreground hover:bg-muted/60',
            )}
            style={bookmarked ? { backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT } : undefined}
          >
            {bookmarked ? <BookmarkCheck className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
            {bookmarked ? 'Saved' : 'Save'}
          </button>
          {item.category === 'my-notes' && (
            <button className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60">
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          )}
          <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {item.updatedAt}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {item.source && (
            <div className="mb-5 flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">From</span>
              <span className="text-xs font-semibold text-foreground">{item.source.label}</span>
              {item.source.kind === 'module' && (
                <button className="ml-auto inline-flex items-center gap-1 text-xs font-semibold" style={{ color: BRAND_TEXT }}>
                  Open module <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {item.body}
          </div>

          {item.tags.length > 0 && (
            <div className="mt-6 border-t border-border pt-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tags</p>
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}