**SalesNest**

**Pricing Plan & Usage Metering Enforcement Spec**

Purpose: this covers both the proposed pricing plan itself (what it is, why it's structured this way, how it compares to the market) and the build spec for turning it into something actually enforced in code, per-tenant, with cost attribution.

# 0\. Proposed pricing plan, explained

## The plan

| Plan | Price/rep/mo | Min seats | Voice minutes included | Call-capture calls included | Course generation |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Starter | $69 | 3 | 50/rep/mo | 4/rep/mo | Full AI generation, 3 courses/org/mo |
| Growth | $99 | 3 | 100/rep/mo | 8/rep/mo | Full AI generation, 8 courses/org/mo |
| Pro | $149 | 3 | 175/rep/mo | 15/rep/mo, priority analysis | Full AI generation, effectively unlimited |
| Enterprise | Custom | Custom | Custom | Custom | Custom, plus SSO, SLA, dedicated capacity |

Overage, once minute or call caps are hit: voice at roughly $0.12–$0.15/min, call-capture at roughly $0.60–$0.75/call, Hatch course regeneration at $0.87/course (per the existing founder cost model). Exact overage rates still need a final decision (see Section 6).

## Why it's structured this way

Every tier gets the full product, not a stripped-down version of it. Company Information enrichment, onboarding, and full AI course generation are included starting at Starter, because they're cheap to serve (a few cents per event) and they're the actual reason a customer buys SalesNest over a generic LMS. What differs between tiers is usage volume (voice minutes, call-capture depth) and, at Enterprise, procurement-driven access features like SSO and dedicated capacity. That's a deliberate departure from gating the core AI generation behind higher tiers, which the earlier draft did.

Seat minimums are also flattened to 3 across every plan, rather than climbing to 15, 25, and 50 seats on higher tiers. Given customer org size varies a lot, seat-count cliffs would have forced a mismatch between a customer's actual team size and the tier that fits their usage needs.

## Billing terms

No onboarding or setup fee on any tier, including Enterprise. This is a deliberate call, not an oversight: it's a live differentiator against Second Nature's \~2-month, \~$20K-minimum onboarding and Highspot's $10K–50K implementation fees, and it backs up the “onboarded in days” story as part of what makes SalesNest the fast, low-friction option in this category.

Annual prepay discount: 10% off, billed once per year, on Starter, Growth, and Pro. Enterprise is negotiated per deal and typically already assumes an annual term.

| Plan | Monthly | Annual, effective $/rep/mo | Annual, billed once |
| :---- | :---- | :---- | :---- |
| Starter | $69 | $62.10 | $745.20/rep |
| Growth | $99 | $89.10 | $1,069.20/rep |
| Pro | $149 | $134.10 | $1,609.20/rep |

10% off is a clean, easy-to-say number that still delivers the cash-flow benefit of prepay without giving away as much as typical SaaS annual discounts (TalentLMS, for comparison, prices monthly billing about 20% above its annual rate). Since every deal already goes through a sales call rather than self-serve signup, the discount doesn't need to carry the persuasion on its own, a human is already making the case. The same risk still applies: a full year of seats locked at this rate also locks in exposure to vendor cost changes (LiveKit, Deepgram, OpenAI pricing) for that whole period, since the founder cost model runs on pinned unit prices that can move. Worth revisiting the annual rate if any of those vendors reprice materially mid-contract.

## How it compares to the market

Monthly cost for a representative 10-rep team, at list price:

| Tool | Structure | Monthly cost (10 reps) | What's included |
| :---- | :---- | :---- | :---- |
| TalentLMS | Flat org tier, active users | \~$119 (Core, up to 40 users) | Generic LMS, no AI roleplay or course generation |
| Kendo AI | Per-seat, published | \~$550 ($55/seat) | Roleplay only, no DNA personalization or course authoring |
| SalesHood | Per-seat, published starting price | \~$450+ ($45/seat) | Broader enablement platform, not AI-roleplay-native |
| **SalesNest, Starter** | Per-seat, published | **$690** | Full AI course gen, DNA personalization, voice roleplay, call-capture |
| **SalesNest, Growth** | Per-seat, published | **$990** | Same, higher usage volume |
| Second Nature | Per-seat \+ annual minimum | \~$1,667 effective minimum | Roleplay, avatars, certification; \~$20K/yr floor locks out small teams |
| Highspot | Per-seat \+ implementation fee | $500–$1,000+, plus $10K–$50K setup | Enterprise content/enablement suite, different category |

The read: SalesNest sits above the roleplay-only tools (Kendo, SalesHood) because it does meaningfully more per seat, but well below Second Nature's effective floor and without Highspot's implementation tax. Almost every direct AI-roleplay competitor is either quote-only or has a five-figure minimum that excludes a single dealership rooftop or telecom branch; publishing real starting prices and having no seat-count cliff is the actual differentiator against that field, not just the price number itself.

## Upgrade triggers, by tier

**Starter → Growth**

* Voice minutes: reps are consistently near or over the included allotment most months.

* Call-capture: the manager wants call review to be a regular habit, not occasional, and is bumping against the 4 calls/rep/mo ceiling.

* Course volume: the org is standing up more than 3 distinct courses a month (new roles, new products, a second department).

**Growth → Pro**

* Call-capture becomes central to how the team runs coaching, not a side feature. 8 calls/rep/mo stops being enough, and priority (faster) analysis turnaround starts to matter for managers who want to review a call the same day it happened.

* Voice usage keeps climbing past the Growth ceiling as rep headcount grows.

* Org is consistently at or near the 8 courses/org/mo cap.

**Pro → Enterprise**

* Procurement-driven: SSO, a formal SLA, or a security review becomes a hard requirement, independent of usage. Can trigger straight from Starter if a telecom's IT team requires it on day one, it doesn't wait for a cap to be hit.

* Multi-location: the buyer is a dealership group or telecom network buying for multiple sites under one contract, not a single rooftop.

* Custom DNA agents or vertical-specific configuration (e.g., compliance-driven scripting for a regulated telecom product line).

* Rep count approaching the \~150-250 range where the founder cost model's infra assumptions change (second voice worker, etc.), which is where dedicated capacity starts to matter operationally, not just as a sales feature.

## Selling points per tier

**Starter → Growth:** you're already paying overage most months. Growth's included minutes cover what you're actually using and gives you room to grow the team without it costing more per rep.

**Growth → Pro:** priority call-capture analysis means a manager can review this morning's calls before this afternoon's shift, not three days later. That's the difference between coaching that changes tomorrow's calls and coaching that's just a report.

**Pro → Enterprise:** one contract, one SLA, across every location, and DNA that's tuned to your specific compliance requirements instead of a generic script.

## Stress-testing the trigger logic

The one that matters most: the voice-minute cap driving the Starter→Growth trigger runs against something decided earlier, and for good reason. Rep usage is naturally heaviest in the first 2-4 weeks of onboarding and tapers off after, which is exactly why the original pricing logic rejected monthly session caps on voice and used course count as the margin guardrail instead, with voice left effectively unlimited within whatever courses were available. A hard 50-minute monthly ceiling on Starter does the opposite. A brand-new rep ramping hard in week one could blow through the month's allotment in a few days, right in the highest-value window, and land in overage before their first live call. That's not really an upgrade trigger, it's friction at the exact moment SalesNest is supposed to feel most useful.

Two ways to resolve this, worth deciding rather than leaving both mechanisms live at once:

* **Revert to the original logic.** Make voice minutes generous enough to function as unlimited in practice (or genuinely unlimited), and let course count and call-capture volume be the real tier levers, matching what was decided before. Voice becomes a cost-monitoring line in the metering spec, not a customer-facing cap.

* **Keep voice metered, but reframe it as a feature, not a fence.** If minutes stay capped, don't lead with “you're out of practice minutes,” lead with “your reps used 3x more than average and it's translating to faster ramp, here's what more capacity looks like.” Same cap, different sales framing.

Right now the doc has landed on option 2's mechanics without option 2's framing decided. Worth being intentional about which one this actually is before it's in front of a customer.

Second, smaller thing: performance analytics was named earlier as a primary upgrade lever alongside call-capture, but there's no analytics-depth feature built into any tier right now, just volume caps and a “priority” label at Pro. If analytics depth (trend dashboards, objection-pattern reporting across a team, whatever the feature ends up being) is supposed to do real selling work at the Growth→Pro or Pro→Enterprise boundary, it needs to exist as a differentiated capability, not just faster processing of the same output.

Third: Enterprise has no further expansion trigger built in. That's fine since it's the ceiling, but worth naming so sales doesn't try to force a “tier up” motion on an Enterprise account. The trigger there is land-and-expand (more locations, more seats on the existing contract), not a plan change.

## Where this could go wrong

This is a price increase from the original draft ($49/$79/$119 to $69/$99/$149), justified by folding in features that used to be gated, but it should be tested against what current customers actually push back on in live calls before it's treated as final. It's also currently unenforceable: none of the caps below exist in code yet, so every account is still effectively running on the honor system until Section 2 onward gets built.

# 1\. Tier reference (source of truth for caps)

| Plan | Price/rep/mo | Min seats | Voice min/rep/mo | Call-capture calls/rep/mo | Hatch course gen | Lesson video |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| Starter | $69 | 3 | 50 | 4 | Full gen, 3 courses/org/mo | Included |
| Growth | $99 | 3 | 100 | 8 | Full gen, 8 courses/org/mo | Included |
| Pro | $149 | 3 | 175 | 15, priority analysis | Full gen, effectively unlimited (soft cap 20 courses/org/mo) | Included |
| Enterprise | Custom | Custom | Custom | Custom | Custom | Included |

DNA enrichment and onboarding RAG are **not gated** at any tier. They're cheap enough ($0.0226/run and $0.0094/session) that metering them for billing purposes isn't worth the engineering cost. Still worth logging for cost attribution/observability (see Section 4), just not for cap enforcement.

# 2\. Billable events to track

Each event should be logged per-tenant and per-rep, with enough metadata to roll up to org-level and bill-period-level totals.

| Event type | Unit | COGS/unit | Metered for cap? | Metered for cost attribution? |
| :---- | :---- | :---- | :---- | :---- |
| voice\_minute\_used | minute | $0.0268 | Yes, hard cap \+ overage | Yes |
| call\_capture\_completed | call (≤30 min) | $0.1533 | Yes, hard cap \+ overage | Yes |
| hatch\_course\_generated | course | $0.2885 | Yes, soft cap at org level | Yes |
| lesson\_video\_rendered | video | $0.0593 | No (bundled with course gen) | Yes |
| dna\_enrichment\_run | run | $0.0226 | No | Yes (observability only) |
| onboarding\_rag\_session | session | $0.0094 | No | Yes (observability only) |

Each event record needs at minimum: tenant\_id, rep\_id (nullable for org-level events like Hatch gen), event\_type, unit\_count, cogs\_at\_time\_of\_event (snapshot the pinned unit price at the time, since vendor pricing changes over time and you'll want historical accuracy), billing\_period\_id, timestamp.

# 3\. Cap enforcement logic

## Per-rep caps (voice minutes, call-capture calls)

* Track running total against the rep's plan allotment for the current billing period.

* At 80% of cap: soft warning surfaced in-app to the rep or their manager, no blocking.

* At 100% of cap: two possible behaviors, needs a decision from you before build:

  * **Auto-overage billing** (recommended): usage continues uninterrupted, overage minutes/calls billed at the overage rate at period close.

  * **Hard stop**: feature disabled until next period or manual upgrade. Higher friction, but zero billing surprise risk.

* Overage rate for voice: **$0.12–$0.15/min** (roughly 5x COGS, positioned below Kendo's $0.33/min published overage but well above the doc's original 2.5x suggestion).

* Overage rate for call-capture: needs a number. Suggest similar multiple, roughly $0.60–$0.75/call (4-5x COGS).

## Org-level soft caps (Hatch course generation)

* These are bursty, not linear, so a hard per-rep cap doesn't make sense. Track at org level against the monthly quota.

* At quota: don't hard-block. Either allow overage at the per-course overage rate ($0.87/regen, per the existing doc) or route to a “contact us” prompt for Pro/Enterprise upsell, depending on which tier the org is on.

## Reset cadence

* All caps reset on the tenant's billing period boundary, not calendar month, since billing periods may not align across tenants depending on signup date.

# 4\. Data model (high-level, not literal schema)

* usage\_events table: append-only log of every billable event, as defined in Section 2\.

* billing\_period\_rollups table: pre-aggregated per-tenant, per-rep totals per period, computed on a scheduled job (hourly or on-demand) rather than querying raw events at read time. This is what powers both the admin usage dashboard and the overage billing calculation.

* plan\_entitlements table: current plan, seat count, and cap values per tenant, versioned so a mid-period plan change doesn't corrupt historical billing.

* pinned\_unit\_costs table: the COGS/unit figures from the founder cost model, versioned by effective date, so historical cost attribution stays accurate even after vendor price changes.

# 5\. Reporting requirements

* **Admin-facing usage dashboard** (internal, for you/your team): per-tenant COGS vs revenue, live margin per account, which accounts are near or over cap.

* **Customer-facing usage view** (in-app, per org): seats used, voice minutes used vs included, call-capture calls used vs included, so there's no billing surprise and upgrade prompts feel earned rather than punitive.

* **Alerting**: flag any tenant whose realized COGS is trending to exceed their plan's revenue for that period. This is your early warning for margin leakage, especially relevant since Hatch gen and call-capture are currently only soft-capped.

# 6\. Open decisions needed before this gets built

1. **Auto-overage billing** vs hard stop, for both voice and call-capture (Section 3).

2. Exact overage rate for call-capture calls (currently just a suggested range above).

   * 15 Cents per minute

3. Whether Hatch course overage is billed per-regen or routed to a manual upgrade conversation.

Users get 3 regenerations of courses

4. Whether plan changes mid-billing-period prorate immediately or take effect next cycle.

5. Grandfathering logic for any existing customers on the old $49/$79/$119 pricing, if this new structure goes live.