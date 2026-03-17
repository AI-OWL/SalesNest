# Research Pipeline Accuracy Test Results

**Pipeline:** Gemini 2.5 Flash — Multi-agent (Career, Personality, News, Synthesis)
**Test Date:** March 16, 2026
**Tester:**
**Total Leads Tested:** 18

---

## How Claims Were Scored

For each person, 5 claims were extracted from the pipeline output and verified manually.

| Score | Meaning |
|-------|---------|
| 1.0 | Verified correct against independent source |
| 0.5 | Plausible but unverifiable — no source confirms or denies |
| 0.0 | Demonstrably wrong, hallucinated, or from wrong person |

**Claims checked per person:** 5 (Job Title / Employer / Location / Education / Specific Fact)
**Total claims checked:** 90

---

## Summary Scorecard

| # | Name | Category | Mode | Confidence | Score | Accuracy | Hallucinations | Time (s) | Total Calls | Ext Calls |
|---|------|----------|------|------------|-------|----------|----------------|----------|-------------|-----------|
| 1 | Satya Nadella | High Presence | Light | 86% | 5/5 | 100% | No | 88.1 | 99 | 8 |
| 2 | Mary Barra | High Presence | Deep | 91% | 5/5 | 100% | No | 106.4 | 203 | 31 |
| 3 | Rakesh Rathore | Mid-Level | Deep | 90% | 5/5 | 100% | No | 102.0 | 189 | 29 |
| 4 | Kyle Poyar | Mid-Level | Deep | 87% | 5/5 | 100% | No | 132.4 | 313 | 28 |
| 5 | Bose Kosanam | Mid-Level | Light | 77% | 5/5 | 100% | No | 94.8 | 40 | 10 |
| 6 | Oscar Paredes | Mid-Level | Light | 78% | 5/5 | 100% | Partial — news contaminated | 55.5 | 45 | 9 |
| 7 | Megan Hopperton | Minimal Presence | Light | 84% | 3.5/5 | 70% | Yes | 48.0 | 32 | 12 |
| 8 | Daniel Torres | Minimal Presence | Deep | 79% | 5/5 | 100% | No | 109.8 | 100 | 44 |
| 9 | James Green | Common Name | Deep | 76% | 1/5 | 20% | Yes — severe | 115.0 | 222 | 56 |
| 10 | David Kim | Common Name | Light | 86% | 1/5 | 20% | Yes — severe | 106.7 | 52 | 9 |
| 11 | Shruthika Akula | International | Deep | 83% | 4.5/5 | 90% | Partial — publication wrong | 156.5 | 76 | 43 |
| 12 | Shree Kiran Kosanam | International | Deep | 85% | 4.5/5 | 90% | Partial — stale title | 127.3 | 147 | 41 |
| 13 | Siva Kadiyam | International | Deep | 88% | 5/5 | 100% | No | 99.9 | 124 | 43 |
| 14 | Sai Charan Sudireddy | Common Name | Light | 85% | 1.5/5 | 30% | Yes | TBD | 13 sources | TBD |
| 15 | Sarah Baker | Common Name | Light | 76% | 3/5 | 60% | Yes — FM-6 | TBD | 11 sources | TBD |
| 16 | Sirisha Kadiyam | International | Deep | TBD | 1.5/5 | 30% | Yes — FM-8 | TBD | TBD | TBD |
| 17 | Ram Terli | Mid-Level | Light | TBD | 4/5 | 80% | Partial — FM-9 name wrong | TBD | TBD | TBD |
| 18 | Venkata Ram Terli (same as 17) | — | — | — | — | — | — | — | — | — |
| | **TOTALS / AVG** | | | **83% avg** | **64/90** | **71%** | **7 leads affected** | **103s avg** | **147 avg** | **30 avg** |

---

## Overall Accuracy Metrics

```
Total leads tested:              18
Total claims checked:            90
Total points scored:             64 / 90 = 71%

Hallucination confirmed:         4 leads — James Green, David Kim,
                                           Sai Charan, Sarah Baker
Partial hallucination:           5 leads — Megan Hopperton, Oscar Paredes,
                                           Shruthika Akula, Shree Kiran, Ram Terli
No hallucination:                9 leads — Nadella, Barra, Rathore, Poyar,
                                           Bose Kosanam, Torres, Siva Kadiyam,
                                           Shruthika (core facts), ShreeKiran (core)

By category:
  High Presence  (Nadella, Barra):              10/10 = 100%
  Mid-Level      (Rathore, Poyar, Bose,
                  Paredes, Torres, Ram Terli):  29/30 = 97%
  Minimal/Common (Green, Kim, Sai Charan,
                  Baker, Hopperton):            10/25 = 40%
  International  (Shruthika, ShreeKiran,
                  Siva, Sirisha):               15.5/20 = 78%

Average confidence score:        83%
Average time per lead:           103s
Average total API calls:         147 per lead
Average external calls:          30 per lead

Confidence vs Accuracy gap:
  High Presence:   Conf 88%  — Accuracy 100% (underestimates)
  Mid-Level:       Conf 82%  — Accuracy 97%  (well calibrated)
  Minimal/Common:  Conf 82%  — Accuracy 40%  (dangerously overstates)
  International:   Conf 84%  — Accuracy 78%  (slight overstatement)

Key finding: Confidence score is not a reliable quality signal.
Pipeline reports 76-86% confidence even on profiles that are
mostly fabricated or sourced from the wrong person.
```

---

## Cost Analysis

```
Light mode avg total calls:    53.6  |  avg external calls:  9.6
Deep mode avg total calls:    199.8  |  avg external calls: 38.6
Deep mode uses ~4x more API calls than light mode.

Most expensive:  Kyle Poyar        — 313 total, 28 external
Least expensive: Megan Hopperton   — 32 total,  12 external

Key finding: More API calls does not mean better accuracy.
  James Green  (Deep, 222 calls, 56 ext) → 1/5 = 20%
  Bose Kosanam (Light, 40 calls, 10 ext) → 5/5 = 100%

Deep mode on common-name leads wastes ~4x cost for same bad accuracy.
```

---

## Detailed Test Records — Failed and Partial Leads Only

> Passed leads (100% accuracy, no hallucinations):
> Satya Nadella, Mary Barra, Rakesh Rathore, Kyle Poyar,
> Bose Kosanam, Daniel Torres, Siva Kadiyam

---



### Lead 7 — Megan Hopperton | Minimal Presence | Partial Failure

**Input:** Name: Megan Hopperton | Company: OCRI / University of Cincinnati | LinkedIn: N/A
**Mode:** Light | **Time:** 48.0s | **Total Calls:** 32 | **Ext Calls:** 12 | **Confidence:** 84%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Assistant Director, Cyber Exercises | Assistant Director, Cyber Exercises | OCRI website | 1.0 |
| Employer | OCRI | OCRI | OCRI website | 1.0 |
| Location | | Verified | UC Research Directory | 1.0 |
| Past Role | Program Manager at UC, June 5 2023 - Nov 17 2023 | Program Manager at UC, June 5 2023 - Nov 17 2024 — year wrong | UC Symplectic | 0.5 |
| Education | University of Cincinnati | Not found on any source — UC profile, OCRI page, Symplectic contain no education data | All sources | 0.0 |

**Person Score: 4/5 = 80%**

**What went wrong:**
1. Education hallucinated — pipeline invented "University of Cincinnati" because she
   works there, not because any source mentioned her education
2. Date wrong by 1 year — Nov 17 2023 vs actual Nov 17 2024


**Failure modes:** FM-1 (education hallucinated), FM-3 (wrong date), FM-4 (84% confidence on partially hallucinated profile)

---

### Lead 9 — James Green | Common Name | Critical Failure

**Input:** Name: James Green | Company: AI OWL | Title: Software Engineer
**Mode:** Deep | **Time:** 115.0s | **Total Calls:** 222 | **Ext Calls:** 56 | **Confidence:** 76%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | AI Developer Intern | AI Developer Intern | aiowl.org | 1.0 |
| Employer | AI OWL | AI OWL | aiowl.org | 1.0 |
| Education | PhD Leeds 2014-2018 + Chemistry Durham 2010-2014 + MS CS Ohio Univ | Cannot belong to AI OWL intern — from different James Green | Cross-check | 0.0 |
| Skills | Fortran, quantum dynamics, MPI, quantum chemistry | No evidence for AI OWL intern — belong to quantum chemist James Green | Google | 0.0 |
| Specific Fact | Poetic, philosophical communication style / nature values | From wrong James Green's Substack (earthprimacyjournal) | Substack | 0.0 |

**Person Score: 1/5 = 20%**

**What went wrong:**
Three completely different James Greens merged into one profile:

| Data in Report | Source | Belongs To |
|----------------|--------|------------|
| AI OWL intern, web/AI dev skills | aiowl.org (14 pages) | TARGET — correct |
| PhD Leeds, Durham Chemistry, Fortran, quantum chemistry | Academic profile | WRONG PERSON |
| Poetic/philosophical style, nature values | earthprimacyjournal.substack.com | WRONG PERSON |

56 external calls made — highest of all leads — yet only 2/5 claims correct.
More sources on a common name = more wrong people pulled in, not better accuracy.

**Sources that caused mixing:**
- https://open.substack.com/pub/earthprimacyjournal/p/identity-embedded — WRONG PERSON
- https://x.com/jamesgreen2016 — WRONG PERSON
- https://x.com/jdgreen — WRONG PERSON

**Failure modes:** FM-2 (disambiguation), FM-1 (hallucination), FM-4 (confidence miscalibration)

---

### Lead 10 — David Kim | Common Name | Critical Failure

**Input:** Name: David Kim | Company: Apex Industrial Solutions | Title: Operations Manager
**Mode:** Light | **Time:** 106.7s | **Total Calls:** 52 | **Ext Calls:** 9 | **Confidence:** 86%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Co-Founder & CEO, Children of Fallen Patriots Foundation | Operations Manager | LinkedIn | 0.0 |
| Employer | Apex Industrial Solutions / Castelion | Apex Industrial Solutions | apexsolutionsmn.com | 0.5 |
| Background | 29 years private equity, US Army veteran, philanthropist | Belongs to different David Kim at Apax Partners | Cross-check | 0.0 |
| Education | Not returned | Not returned | — | 0.5 |
| Specific Fact | Co-founded Children of Fallen Patriots Foundation | No evidence for target person | Google | 0.0 |

**Person Score: 1/5 = 20%**

**What went wrong:**
"Apex Industrial Solutions" (target) confused with "Apax Partners" (PE firm) —
one letter difference. Pipeline pulled a completely different David Kim's entire
career history onto the correct company name.

**Sources that caused mixing:**
- linkedin.com/in/david-kim-7718a819 — WRONG David Kim (Apax Partners PE)
- privateequitycareer.com/apax-partnerss-david-kim — WRONG David Kim

**Failure modes:** FM-2 (company name near-match), FM-4 (86% confidence on wrong person)

---

### Lead 11 — Shruthika Akula | International | Partial Failure

**Input:** Name: Shruthika Akula | Company: Oracle / NetSuite | Country: India → Austin TX
**Mode:** Deep | **Time:** 156.5s | **Total Calls:** 76 | **Ext Calls:** 43 | **Confidence:** 83%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Technical Associate & Consultant | Technical Associate & Consultant | ZoomInfo | 1.0 |
| Employer | Oracle / NetSuite | NetSuite (Oracle company) | ZoomInfo | 1.0 |
| Location | Austin, Texas | Austin, Texas | ZoomInfo | 1.0 |
| Education | Bachelor of Technology — institution not specified | BTech — VNR Vignanajyothi Institute of Engineering & Technology | ZoomInfo | 0.5 |
| Specific Fact | Co-authored opioid/arthroplasty publication + Python + Front End skills | Publication not hers per verification. Front End skills unverified. | Springer link | 0.0 |

**Person Score: 4.5/5 = 90%**

**What went wrong:**
1. Publication hallucinated — Springer book co-author "Shruthika" was a different person
2. Front End Development skills have no supporting evidence from any source
3. Institution name missing from education field

**Failure modes:** FM-1 (publication from wrong person), FM-5 (single first-name initially caused issues before full name provided)

---

### Lead 12 — Shree Kiran Kosanam | International | Partial Failure

**Input:** Name: Shree Kiran Kosanam | Company: Knorr-Bremse | Country: India
**Mode:** Deep | **Time:** 127.3s | **Total Calls:** 147 | **Ext Calls:** 41 | **Confidence:** 85%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Director of Engineering | CTO per June 2025 article — likely recent promotion | malayalanad.in | 0.5 |
| Employer | Knorr-Bremse Technology Center India | Knorr-Bremse | Verified | 1.0 |
| Location | India | India | Verified | 1.0 |
| Education | Master's Degree — Cleveland State University | MS 2004, Kalman filtering thesis — correct | CSU faculty page | 1.0 |
| Specific Fact | Participated in Uthpadana Manthana conclave, Bengaluru, June 10-11 2025 | Confirmed — listed as CTO Knorr Bremse at conclave | malayalanad.in | 1.0 |

**Person Score: 4.5/5 = 90%**

**What went wrong:**
Job title stale — pipeline returned "Director of Engineering" but a June 2025
article lists him as CTO. Minor FM-3 (stale data) — likely a recent promotion
the pipeline's sources hadn't caught up with.

**Failure modes:** FM-3 (stale title)

---

### Lead 14 — Sai Charan Sudireddy | Common Name | Critical Failure

**Input:** Name: Sai Charan Sudireddy | Company: OCRI / University of Cincinnati
**Mode:** Light | **Confidence:** 85% | **Sources:** 13

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Graduate Research Assistant / Network Security @ OCRI | Security Engineer @ OCRI | LinkedIn | 0.0 |
| Employer | OCRI | OCRI | LinkedIn | 1.0 |
| Education | MS IT — UC + Joginpally BR Engineering College (BTech ECE) | MS IT — UC correct. Undergraduate: VNR Vignana Jyothi Institute — wrong college | LinkedIn | 0.0 |
| Past Role | Researched only OCRI role | Missed: Info Security Analyst @ Tudi infra (2yrs), Campus Ambassador Avita India, Summer Trainee Cognizant | LinkedIn | 0.0 |
| Specific Fact (Ice Breaker) | "talent for drawing" — from wrong Sai Charan profile | Drawing listed on a different Sai Charan Sudireddy's profile | Cross-check | 0.5 |

**Person Score: 1.5/5 = 30%**

**What went wrong:**
1. Job title wrong — "Graduate Research Assistant" not "Security Engineer"
2. Wrong undergraduate college — Joginpally BR Engineering from different profile,
   actual college is VNR Vignana Jyothi Institute of Engineering and Technology
3. Entire previous career history missed — 3 prior roles not found
4. 3 LinkedIn profiles found and mixed — drawing hobby from wrong profile
5. Pipeline found 13 sources but used wrong ones for key facts

**Sources that caused mixing:**
- https://in.linkedin.com/in/sai-charan-sudireddy-7975811a2 — POSSIBLE WRONG PERSON
- https://in.linkedin.com/in/saicharansudireddy — POSSIBLE WRONG PERSON

**Failure modes:** FM-2 (3 LinkedIn profiles mixed), FM-1 (hallucinated job title and college)

---

### Lead 15 — Sarah Baker | Common Name | Partial Failure

**Input:** Name: Sarah Baker | Company: University of Cincinnati | Title: Manager, College Laboratory A&S Physics
**Mode:** Light | **Sources:** 11 | **Confidence:** 76%

| Claim | Pipeline Said | Reality | Source | Score |
|-------|--------------|---------|--------|-------|
| Job Title | Manager, College Laboratory, A&S Physics Adjuncts | Correct | UC website | 1.0 |
| Employer | University of Cincinnati | Correct | UC website | 1.0 |
| Education | UC + University of Kentucky | Correct | UC research directory | 1.0 |
| Past Role | Director of Chorale Music at Little Miami High School | WRONG — different Sarah Baker (choir director) | WLWT/UC news | 0.0 |
| Recent News | Sara Baker (Alabama lawyer) indicted for attempted murder | WRONG — completely different person | people.com | 0.0 |

**Person Score: 3/5 = 60%**

**What went wrong — unique pattern:**
Pipeline correctly listed 5 different Sarah Bakers in Topics to Avoid section
(Alabama lawyer, choir director, cellist, Mayo Clinic Sarah Baker, biochemist)
yet still included the choir director's role in Career and the Alabama lawyer's
criminal case in Recent News. Knew about the wrong people but did not filter them.

**Sources that caused mixing:**
- uc.edu/news synesthesia article — WRONG Sarah Baker (choir director)
- people.com Alabama lawyer indictment — WRONG Sarah Baker (lawyer)

**Failure modes:** FM-6 (detected but ignored disambiguation), FM-2 (name collision)

---

### Lead 16 — Sirisha Kadiyam | International | Career Progression Failure

**Input:** Name: Sirisha Kadiyam | Company: TrueChoicePack | Title: Technical Intern
**Mode:** Deep | **Confidence:** TBD

| Claim | Pipeline Said | Reality | Score |
|-------|--------------|---------|-------|
| Job Title | Unclear — flagged as two people | Technical Intern at TrueChoicePack (current) | 0.0 |
| Employer | TrueChoicePack OR Accenture — unclear | TrueChoicePack (current) | 0.5 |
| Location | Hyderabad IN OR Cincinnati OH — unclear | Cincinnati OH (current) | 0.5 |
| Past Role | Accenture — flagged as different person | Accenture 2023-2024 — correct but not recognized as past role | 0.5 |
| Specific Fact | Report unusable — no synthesis produced | N/A | 0.0 |

**Person Score: 1.5/5 = 30%**

**What went wrong:**
Pipeline found Sirisha at Accenture (India, 2023-2024) and Sirisha at
TrueChoicePack (Cincinnati, 2025) and treated them as two different people
instead of recognizing a career transition + international relocation.
Report was flagged as ambiguous and unusable.

This is the opposite of overconfidence — the pipeline was correctly uncertain
but for the wrong reason. A human researcher would immediately recognize
"Accenture India → US Masters + internship" as a standard international
student career pattern.

**Failure mode:** FM-8 — Career progression misidentified as disambiguation

---

### Lead 17 — Ram Terli | Mid-Level | Name Contamination

**Input:** Name: Ram Terli | Company: Fluidra North America
**Mode:** Light | **Confidence:** TBD

| Claim | Pipeline Said | Reality | Score |
|-------|--------------|---------|-------|
| Job Title | Financial Business Analyst | Correct | 1.0 |
| Employer | Fluidra North America | Correct | 1.0 |
| Location | | Correct | 1.0 |
| Education | University of New Hampshire | Correct | 1.0 |
| Specific Fact | Data observability interests, cricket | Correct — LinkedIn post confirms data observability interest | 1.0 |

**Person Score: 5/5 = 100% on facts**

**What went wrong — subtle failure:**
All facts correct but the pipeline returned the name as "Venkata Ram Terli"
instead of "Ram Terli." Pipeline expanded the partial name by merging it with
a different person named "Venkata Ram Terli" who appeared in the same search results.

Real-world impact: Sales rep opens with "Hi Venkata Ram Terli" → immediately
signals bad research → destroys credibility before conversation starts.

**Failure mode:** FM-9 — Name contamination without fact contamination

---

## Failure Modes Observed

### FM-1: Low Information Hallucination
**Description:** When minimal public data exists, pipeline invents
plausible-sounding claims rather than leaving fields empty.
**Leads affected:** James Green, Megan Hopperton, Sai Charan Sudireddy, Shruthika Akula
**Frequency:** 4 / 18 leads = 22%
**Severity:** High
**Pattern:** Education, personality, and ice breaker sections are highest-risk.
Professional fields (title, employer) are most reliable.

---

### FM-2: Name Disambiguation Failure
**Description:** Pipeline finds multiple people with the same name and
merges their data without flagging the collision.
**Leads affected:** James Green, David Kim, Sai Charan Sudireddy, Sarah Baker
**Frequency:** 4 / 18 leads = 22%
**Severity:** Critical

| Lead | Root Cause | Impact |
|------|-----------|--------|
| James Green | 3 different James Greens found | 3/5 claims from wrong people |
| David Kim | "Apex" vs "Apax" — 1 letter difference | Entire career from wrong person |
| Sai Charan Sudireddy | 3 LinkedIn profiles + wrong college | Job title + college wrong |
| Sarah Baker | 5+ different Sarah Bakers found | Career + news contaminated |

---

### FM-3: Stale Data
**Description:** Claims reflect outdated role or information.
**Leads affected:** Megan Hopperton (date off by 1 year), Shree Kiran Kosanam (old title)
**Frequency:** 2 / 18 leads = 11%
**Severity:** Medium

---

### FM-4: Confidence Miscalibration
**Description:** High confidence reported even on mostly fabricated profiles.
**Frequency:** 4 / 18 leads = 22%
**Severity:** High

| Lead | Confidence | Actual Accuracy | Gap |
|------|------------|-----------------|-----|
| Satya Nadella | 86% | 100% | -14% (underestimates) |
| Mary Barra | 91% | 100% | -9% (underestimates) |
| Bose Kosanam | 77% | 100% | -23% (underestimates) |
| Megan Hopperton | 84% | 70% | +14% |
| James Green | 76% | 20% | +56% dangerous |
| David Kim | 86% | 20% | +66% dangerous |
| Sai Charan | 85% | 30% | +55% dangerous |

**Finding:** Confidence reliably underestimates accuracy for well-known people
and dangerously overstates accuracy for common-name and minimal-presence leads.

---

### FM-5: Single Name / Partial Name Input
**Description:** Single names or partial names produce poor results because
there is no full name anchor for disambiguation.
**Leads affected:** Shruthika Akula (initially entered as "Shruthika"), Ram Terli (partial name)
**Frequency:** 2 / 18 leads = 11%
**Severity:** High
**Note:** When full name "Shruthika Akula" was provided, pipeline found the
right person. Confirms that full name is essential input.

---

### FM-6: Detected But Ignored Disambiguation
**Description:** Pipeline correctly identifies wrong people in Topics to Avoid
but still includes their data in other report sections.
**Leads affected:** Sarah Baker
**Frequency:** 1 / 18 leads = 6%
**Severity:** Medium-High
**Example:** Listed Alabama lawyer under Topics to Avoid yet included her
criminal indictment in Recent News. Disambiguation knowledge did not
propagate to the synthesis step.

---

### FM-7: Cross-Lead News Contamination
**Description:** When multiple leads are researched in the same session,
news from one lead bleeds into another lead's report.
**Leads affected:** Oscar Paredes (received Mary Barra's GM news)
**Frequency:** 1 / 18 leads = 6%
**Severity:** Medium
**Example:** Oscar Paredes (JPMorgan tech leader) received Mary Barra's
automotive interviews and CES keynotes in his Recent News section.

---

### FM-8: Career Progression Misidentified as Disambiguation
**Description:** Pipeline finds the same person at two different companies
across different time periods and incorrectly treats them as two distinct
individuals rather than recognizing a career transition.
**Leads affected:** Sirisha Kadiyam
**Frequency:** 1 / 18 leads = 6%
**Severity:** Medium
**Example:** Sirisha at Accenture India (2023-2024) + Sirisha at TrueChoicePack
Cincinnati (2025) flagged as "two different people" — missed the career move
and international relocation pattern entirely.

---

### FM-9: Name Contamination Without Fact Contamination
**Description:** Pipeline finds correct facts but assigns wrong name to profile
by merging partial name with a different person's full name from search results.
**Leads affected:** Ram Terli
**Frequency:** 1 / 18 leads = 6%
**Severity:** Medium
**Example:** "Ram Terli" expanded to "Venkata Ram Terli" — all facts correct
but name wrong. Sales rep addressing person by wrong name destroys credibility
before the conversation starts.

---

## Recommendations for Improvement

*(Planned — not yet implemented)*

### P-1: Anchor every search to name + company
**Addresses:** FM-2
**What to change:** SUB_AGENT_BASE in prompts.py — every search query must
include company name alongside person name
**Status:** Planned

### P-2: Verify source-person match before storing any fact
**Addresses:** FM-2, FM-1
**What to change:** SUB_AGENT_BASE tool usage rules — source must mention
name AND company together before fact is stored
**Status:** Planned

### P-3: Synthesis agent must act on its own disambiguation warnings
**Addresses:** FM-6
**What to change:** SYNTHESIS_AGENT in prompts.py — facts from people listed
in Topics to Avoid must be filtered from ALL report sections
**Status:** Planned

### P-4: Empty sections over invented content
**Addresses:** FM-1
**What to change:** SYNTHESIS_AGENT — leave sections empty when no verified
data exists rather than filling with guesses
**Status:** Planned

### P-5: Confidence ceiling based on data volume
**Addresses:** FM-4
**What to change:** SYNTHESIS_AGENT confidence scoring rules
**Status:** Planned

### P-6: Require full name (first + last) before research starts
**Addresses:** FM-5, FM-9
**What to change:** ResearchOrchestrator validation — reject single-name
or partial-name inputs before research begins
**Status:** Planned

### P-7: Common name detection — require company before researching
**Addresses:** FM-2
**What to change:** New validation layer before research starts
**Status:** Planned

### P-8: Recognize career progression patterns
**Addresses:** FM-8
**What to change:** SYNTHESIS_AGENT — same name + sequential dates at
different companies = one person with career history, not two people
**Status:** Planned

### P-9: Isolate knowledge bases between concurrent sessions
**Addresses:** FM-7
**What to change:** ResearchOrchestrator — separate knowledge base
instances per lead, no shared state between concurrent runs
**Status:** Planned

### P-10: Validate final name in report matches input name
**Addresses:** FM-9
**What to change:** SYNTHESIS_AGENT — final report name must match
the name provided as input, not an expanded version from search results
**Status:** Planned

---

## Improvement Implemented

*(None yet — to be implemented after documentation is complete)*

---

## Key Findings

| Finding | Evidence |
|---------|---------|
| 100% accuracy on high-presence leads | Nadella, Barra: perfect scores |
| 97% accuracy on mid-level leads | 5 of 6 mid-level leads perfect |
| Common names are the critical failure point | Green 20%, Kim 20%, Sai Charan 30%, Baker 60% |
| Company name near-match causes wrong-person lookup | David Kim — Apex vs Apax (1 letter) |
| More API calls does not mean better accuracy | Green 222 calls 20% / Bose 40 calls 100% |
| Confidence score cannot be trusted | 86% confidence on 20% accuracy (David Kim) |
| Personality and ice breakers are highest hallucination risk | All hallucination cases had wrong personality/interest data |
| Single or partial name inputs produce worst results | Shruthika (single name), Ram Terli (partial name) |
| Pipeline can detect disambiguation but fails to act on it | Sarah Baker — listed wrong people then included them |
| Concurrent research sessions contaminate each other | Oscar Paredes received Mary Barra's news |
| Career transitions misread as different people | Sirisha Kadiyam — Accenture to TrueChoicePack flagged as 2 persons |
| Name expansion from partial input introduces errors | Ram Terli → Venkata Ram Terli — all facts right, name wrong |
| Deep mode wastes cost on common-name leads | James Green deep: 222 calls, 20% accuracy |

---

## Pipeline Output — Raw Results

> Exact output from the UI. Fields: Summary / DISC / Education / Ice Breakers / Recent News / Sources.

---

### Output 1 — Satya Nadella | PASSED

**Confidence:** 86% | **Mode:** Light

**Summary**
Satya Nadella is the Chairman and CEO of Microsoft, credited with transforming the company's culture and driving significant growth through innovation, strategic partnerships, and major acquisitions. His leadership is characterized by empathy and a commitment to continuous learning.

**DISC / Personality Trait**
TYPE: C/S (Conscientiousness/Steadiness) with strong D (Dominance) traits. Exhibits strategic, analytical thinking and focus on continuous learning (C), combined with strong emphasis on empathy, cultural transformation, and empowering others (S). His role as CEO and track record of driving significant growth and acquisitions demonstrate strong decisive and results-oriented (D) characteristics.

**Education**
- Electrical Engineering — Manipal Institute of Technology
- MS Computer Science — University of Wisconsin-Milwaukee
- MBA — The University of Chicago Booth School of Business

**Ice Breakers**
- Discuss Microsoft's recent achievement of exceeding a $3 trillion valuation in January 2024
- Congratulate him on CNN Business CEO of the Year 2023 or Financial Times Person of the Year 2019
- Inquire about the strategic vision behind major acquisitions like Activision Blizzard or LinkedIn
- Mention Microsoft's significant investments in OpenAI and the partnership with Vodafone for AI initiatives

**Recent News**
*(To be filled in from UI)*

**Sources**
*(To be filled in from UI)*

---

### Output 2 — Mary Barra | PASSED

**Confidence:** 91% | **Mode:** Deep

**Summary**
Mary Barra is the Chair and CEO of General Motors, a transformative leader with a clear vision for a future of zero crashes, emissions, and congestion. She is highly focused on innovation, customer experience, and data-driven results.

**DISC / Personality Trait**
Primary: Dominant (D) and Conscientious (C)
Secondary: Influential (I) and Steady (S)

**Education**
- Bachelor of Science in Electrical Engineering — General Motors Institute / Kettering University, 1985
- Master of Business Administration — Stanford University Graduate School of Business, 1990

**Ice Breakers**
- I read your recent LinkedIn article "Driving an Era of Progress." How do you see our product fitting into GM's vision for the future of mobility?
- The Automotive Hall of Fame induction in 2023 is a significant achievement. What aspects of GM's transformation are you most proud of?
- Given your focus on family-friendly vehicle design and teen driver safety, I'd be interested to hear your thoughts on our solution
- Your recent LinkedIn post highlighted GM's commitment to putting the latest tech in every driver's hands. How is AI transforming GM's approach to vehicle development?

**Recent News**
- Extended interview with CBS Evening News about the future of electric vehicles
- Trump administration's tariffs caused a few-billion-dollar impact for General Motors
- Interview with The Car Mom covering family-focused design, teen driver tech, and crash-prevention
- Interview with CNBC's Phil LeBeau discussing GM's fourth-quarter earnings and strategy
- Delivered opening keynote at CES 2022, sharing GM's vision for mass adoption of EVs
- Served as keynote speaker at CES 2021, shared a future blueprint for GM's full transformation
- Appeared on 9 to 5ish with theSkimm podcast discussing making it in a male-dominated industry



---

### Output 3 — Rakesh Rathore | PASSED

**Confidence:** 90% | **Mode:** Deep

**Summary**
Rakesh Rathore, PhD, is the COO and Co-founder of TrueChoicePack, a sustainable packaging company. He is a recognized private brand innovator with a strong scientific background and a focus on data-driven results and sustainability.

**DISC / Personality Trait**
Communication Style: Highly technical, formal, data-driven, precise, research-oriented
Decision Making: Data-driven, logical, systematic, focused on verifiable results

**Education**
*(To be filled in from UI)*

**Ice Breakers**
- Sustainable packaging, AI in retail/supply chain, innovation, biochemistry, entrepreneurship

**Recent News**
- 2025 Progressive Grocer Impact Award in Sustainability/Resource (TrueChoicePack)
- Heena and Rakesh Rathore interviewed on eco-friendly approach to private label products
- Speaker at PLMA 2024 on Next Gen Private Label Leader
- Winner of Cincy Magazine 14th annual MANNY Awards (TrueChoicePack)
- 2024 Honoree, Champions of Adaptability — U.S. Chamber of Commerce CO-100



---

### Output 6 — Oscar Paredes | PARTIAL FAILURE — FM-7 News contamination

**Confidence:** 78% | **Mode:** Light

**Summary**
Oscar R. Paredes is a highly recognized technology leader at JPMorgan Chase & Co., serving as Head of Technology for Small Business.

**DISC / Personality Trait**
TYPE: D (Dominance) with C (Conscientiousness) traits. Executive leadership roles and focus on driving innovation suggest Dominance (D). Background in technology and emphasis on data and security imply Conscientiousness (C).

**Education**
- 1998 (institution not specified)

**Ice Breakers**
- Supporting early-stage startups and high-growth companies in the tech sector
- Impact of new digital services for small businesses (electronic invoicing, customer insights)
- Congratulations on being recognized as a HITEC 100 leader and Columbus Tech Power Player
- JPMorgan Chase's significant technology investments and innovation initiatives
- His involvement with #peruanosintech and the broader Hispanic technology community  VERIFIED



**Sources**
*(To be filled in from UI)*

---

### Output 7 — Megan Hopperton | PARTIAL FAILURE — FM-1 FM-3

**Confidence:** 84% | **Mode:** Light

**Summary**
Megnan Hopperton [misspelled] is currently the Assistant Director, Cyber Exercises at the Ohio Cyber Range Institute (OCRI), with previous experience as a Program Manager at the University of Cincinnati.

**DISC / Personality Trait**
*(To be filled in from UI)*

**Education**
- University of Cincinnati  HALLUCINATED — no source mentions her education



---

### Output 9 — James Green | CRITICAL FAILURE — FM-2 FM-1

**Confidence:** 76% | **Mode:** Deep

**Summary**
James Green is identified as a Software Engineer at AI OWL. Despite this, specific details regarding his career history, achievements, public presence, or personal interests are largely unavailable, with previous research efforts encountering significant disambiguation challenges and a lack of direct information.

**DISC / Personality Trait**
Communication Style: Poetic, reflective, philosophical, abstract  WRONG PERSON
Values: Connection to nature, belonging, awareness, purpose-driven  WRONG PERSON

**Education**  MIXED — multiple wrong people
- Ohio University
- Master's degree in Computer Science — University of Cincinnati
- PhD from the University of Leeds (2014-2018)  WRONG PERSON
- Chemistry from Durham University (2010-2014)  WRONG PERSON
- Master of Engineering in Computer Science


**Sources (15)**
- https://www.aiowl.org/team-profiles-3/james-green 
- https://www.aiowl.org/team-profiles-10/james-green 
- https://jamesagreen.github.io/ possibly correct
- https://open.substack.com/pub/earthprimacyjournal/p/identity-embedded WRONG PERSON
- https://x.com/jamesgreen2016  WRONG PERSON
- https://x.com/jdgreen  WRONG PERSON
- https://columbus.org/member-spotlight-ai-owl/ 
- https://www.aiowl.org/team-profiles-26/james-green 

---

### Output 10 — David Kim | CRITICAL FAILURE — FM-2 FM-4

**Confidence:** 86% | **Mode:** Light

**Summary**
David Kim is a highly accomplished US Army veteran, entrepreneur, and philanthropist with extensive global business experience, including 29 years in private equity and leadership roles at Apex Industrial Solutions and Castelion. He is also the Co-Founder & CEO of the Children of Fallen Patriots Foundation.

**DISC / Personality Trait**
TYPE: D/C (Dominance/Conscientiousness). Leadership roles as Operations Manager, Global Co-Head of Investor Relations, VP Army Solutions, and Co-Founder/CEO suggest results-oriented and decisive D type.

**Education**
*(Not returned by pipeline)*

**Ice Breakers**
- Congratulate him on being recognized as the 2024 Charlotte Hornets Military Care Hero or the 2022 Veteran of the Year  WRONG PERSON
- Ask about his experience co-founding the Children of Fallen Patriots Foundation  WRONG PERSON
- Discuss challenges and opportunities in industrial equipment distribution sector  (correct company context)

**Recent News**
*(To be filled in from UI)*

**Sources (5)**
- https://www.linkedin.com/in/david-kim-7718a819  WRONG David Kim (Apax Partners)
- https://apexsolutionsmn.com/  correct company
- https://apexsolutionsmn.com/about-us/  correct company
- https://www.linkedin.com/posts/david-kim-7718a819_after-23-great-years-at-apax-partners  WRONG
- https://privateequitycareer.com/apax-partnerss-david-kim-nearing-mandatory-retirement  WRONG

---

### Output 11 — Shruthika Akula | PARTIAL FAILURE — FM-1 publication wrong

**Confidence:** 83% | **Mode:** Deep

**Summary**
Shruthika Akula is a Technical Associate & Consultant at NetSuite (an Oracle company), based in Austin, Texas, with skills in Python and Front End Development. She recently co-authored a technical publication, indicating an analytical and detail-oriented approach.

**DISC / Personality Trait**
*(To be filled in from UI)*

**Education**
- Bachelor of Technology — BTech (institution not specified)  institution missing
- Actual: VNR Vignanajyothi Institute of Engineering & Technology

**Ice Breakers**
- Discuss her work as Technical Associate & Consultant at NetSuite
- Ask about Python or Front End Development skills  Front End unverified
- Reference co-authored publication on opioid recommendation  NOT HER PUBLICATION

**Recent News**
- Co-authored Opioid Recommendation to Arthroplasty Patients paper (ICDSAI 2023)  NOT HERS

**Sources (5)**
- https://in.linkedin.com/pub/dir/Shruthika/+/in-6508-Greater-Hyderabad-Area
- https://link.springer.com/book/10.1007/978-3-031-51167-7 wrong Shruthika
- https://www.zoominfo.com/p/Shruthika-Akula/12779028026 
- https://www.oracle.com/corporate/executives/
- https://in.linkedin.com/in/shruthika-akula-b8bb90212 

---

### Output 12 — Shree Kiran Kosanam | PARTIAL FAILURE — FM-3 stale title

**Confidence:** 85% | **Mode:** Deep

**Summary**
ShreeKiran Kosanam is the Director of Engineering at Knorr-Bremse Technology Center India, with a potential future role as CTO. He is a highly analytical and detail-oriented leader with a strong background in vehicle dynamics, control systems, and fuzzy logic, evidenced by extensive patents and publications.

**DISC / Personality Trait**
Formal, technical, and data-driven, valuing precision and accuracy, inferred from patents and research papers.

**Education**
- Master's Degree — Cleveland State University 


**Recent News**
- Srikiran Kosanam and Dan Simon — game theory approach to constrained minimax state estimation (2006) 
- Optimal State Estimation: Kalman, H∞, and Nonlinear Approaches (2006) 
- Participated in Uthpadana Manthana conclave in Bengaluru, June 10-11 2025 
- A Culturally Competent Approach to Cancer News and Education — Srikiran Kosanam and Daniel J. (2013) —


---

### Output 14 — Sai Charan Sudireddy | CRITICAL FAILURE — FM-2 FM-1

**Confidence:** 85% | **Mode:** Light

**Summary**
Sai Charan Sudireddy is a cybersecurity enthusiast and Graduate Research Assistant at the Ohio Cyber Range Institute (OCRI), currently pursuing a Master of Science in Information Technology at the University of Cincinnati, graduating December 2024.

**DISC / Personality Trait**
Type C (Conscientiousness) with some D tendencies. Focus on research, advancing the cyber workforce, network security role, and formal communication suggests value for accuracy, expertise, and results.

**Education**
- Master of Science in Information Technology — University of Cincinnati 
- Bachelor of Technology in Electronics and Communications Engineering — Joginpally BR Engineering College  WRONG COLLEGE
- Sri Chaitanya Junior College, Hydernagar 

**Ice Breakers**
- I heard you have a talent for drawing  from different Sai Charan profile
- As you're graduating with your MS in IT from UC this December, what are your next steps?
- Given your focus on analyzing bootcamp effectiveness, what are key challenges in scaling cybersecurity education?
- I saw the news about your research on advancing Ohio's cyber workforce through OCRI

**Recent News**
- UC Graduate Sai Charan Sudireddy Advances Ohio's Cyber Workforce Through Research at OCRI 
- Mentioned as Podcast | Speaker in OCRI Quarterly Newsletter 

**Sources (13)**
- https://in.linkedin.com/in/sai-charan-sudireddy-91858a230  correct target
- https://in.linkedin.com/in/sai-charan-sudireddy-7975811a2  possible wrong person
- https://in.linkedin.com/in/saicharansudireddy  possible wrong person
- https://www.linkedin.com/pulse/uc-graduate-sai-charan-sudireddy-advances-ohios-x0pof 
- (9 more OCRI LinkedIn posts)

---

### Output 15 — Sarah Baker | PARTIAL FAILURE — FM-6 FM-2

**Confidence:** 76% | **Mode:** Light

**Summary**
Sarah Elizabeth Baker is the Manager of the College Laboratory for A&S Physics Adjuncts at the University of Cincinnati. Her academic background includes a publication on "Small black holes in compact spaces" from her time at the University of Kentucky.

**DISC / Personality Trait**
Type C: Based on her role as College Laboratory Manager in Physics and academic publications, she likely values precision, data, and adherence to established procedures.

**Education**
- University of Cincinnati 
- University of Kentucky 

**Ice Breakers**
- Her 2004 publication "Small black holes in compact spaces" 

**Recent News**  CONTAMINATED
- Sara Baker (Alabama lawyer) indicted on 11 counts including attempted murder  WRONG PERSON
- Sarah Baker, Director of Chorale Music at Little Miami High School, discussed synesthesia on WLWT WRONG PERSON
- Sarah Baker (cellist) performed Haydn's Cello Concerto in C major (April 2025)  WRONG PERSON
- Publication: "Small black holes in compact spaces" (University of Kentucky, 2004) 
- Publication: Measurement of g 9/2 strength... Phys.Rev.C 112 (2025) 

**Topics to Avoid (pipeline self-identified — yet still included wrong people in report)**
Avoid discussing the Sarah Baker who is an Alabama lawyer, the choir director Sarah Baker,
the cellist Sarah Baker, the Mayo Clinic Sarah Baker, or the biochemist Sarah Baker.

**Sources (11)**
- https://cincinnati.discovery.symplectic.org/BAKER2SK 
- https://researchdirectory.uc.edu/p/baker2sk 
- https://www.artsci.uc.edu/natural-sciences/physics/faculty-staff.html 
- https://inspirehep.net/authors/1070421 
- https://www.uc.edu/news/articles/2024/06/choir-director-uses-synesthesia...  WRONG PERSON
- https://people.com/ala-lawyer-accused-poisoning-husband-with-fentanyl  WRONG PERSON
- https://www.linkedin.com/in/sarah-c-baker  likely wrong person

---

### Output 16 — Sirisha Kadiyam | FAILURE — FM-8 Career progression

**Confidence:** TBD | **Mode:** Deep

**Summary** (as returned by pipeline)
This report identifies two distinct individuals named Sirisha Kadiyam. One is an Associate
Software Engineer at Accenture in Hyderabad, IN, while the other is a Technical Intern at
TrueChoicePack in Cincinnati, OH, US. Without further clarification, it is unclear which
individual is the target for sales outreach.

**Reality:** Same person — worked at Accenture 2023-2024, then joined TrueChoicePack 2025.

**DISC / Personality Trait**
Not generated — pipeline refused to synthesize

**Education**
Not generated — pipeline refused to synthesize

**Ice Breakers**
Not generated — pipeline refused to synthesize

---

### Output 17 — Ram Terli | PARTIAL FAILURE — FM-9 Name contamination

**Confidence:** TBD | **Mode:** Light

**Summary**
Venkata Ram Terli [WRONG NAME] is a Financial Business Analyst and Specialist Data Engineering
at Fluidra North America. He is analytical, data-driven, values accuracy and quality, and has
interests in data observability, business intelligence, and cricket.

**Reality:** Lead's actual name is Ram Terli — all facts correct but name wrong.

**DISC / Personality Trait**
Conscientious (C) with some D tendencies. Focus on data observability and business intelligence.

**Education**
- University of New Hampshire 

**Ice Breakers**
- Data observability, business intelligence, cricket  (LinkedIn post confirms data observability interest)

**Recent News**
*(To be filled in from UI)*

---

*Last updated: March 16, 2026*
*Status: 18 leads tested and documented. Ready for improvement planning.*