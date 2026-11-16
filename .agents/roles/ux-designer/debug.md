# UX debugging: why users struggle
Base: `.agents/shared/debugging-method.md`. UX version:
1. Define the behavior problem with numbers: where do users drop (funnel step), what do they do instead, which segment (new/returning, device, locale, plan)?
2. Evidence ladder: analytics -> session recordings/heatmaps -> support tickets -> usability test -> interviews. Don't skip to redesign.
3. Hypothesis classes: Comprehension (don't understand), Findability (can't see/find), Motivation (don't care/trust), Ability (too hard/slow), Technical (bug, slow, broken state), Context (wrong time/device), Expectation (conflicts with convention).
4. Quick diagnostics: heuristic review (Nielsen 10), 5-second test, first-click test, think-aloud with 3 users, a11y pass (keyboard-only, screen reader, 200% zoom), copy read-aloud, state audit (every empty/error/loading).
5. Rule out technical causes with frontend-engineer first: console errors, slow LCP, layout shift moving the button, broken validation.
6. Change one thing, measure with a predefined metric; A/B only if traffic allows, else before/after with guardrail metrics.
Common root causes: unclear primary action, jargon labels, hidden affordance, validation after submit, error without a fix, too many options, small mobile tap targets, no feedback on async actions, inconsistent patterns, dead-end empty states, surprise costs/permissions.
Close: Observed behavior / Root cause (evidence) / Change / Metric to confirm / Risk.
