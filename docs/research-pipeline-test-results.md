# Research Pipeline Accuracy Test Results

**Pipeline:** Gemini 2.5 Flash — Multi-agent (Career, Personality, News, Synthesis)  
**Test Date:** March 16, 2026  
**Total Leads Tested:** 18

---

## How Claims Were Scored

For each person, 5 claims were extracted from the pipeline output and verified manually.


| Score | Meaning      | Description                                            |
| ----- | ------------ | ------------------------------------------------------ |
| 1.0   | Correct      | Verified correct against independent source            |
| 0.5   | Unverifiable | Plausible but no source confirms or denies             |
| 0.0   | Wrong        | Demonstrably wrong, hallucinated, or from wrong person |


Claims checked per person: 5 (Job Title / Employer / Location / Education / Specific Fact)  
Total claims checked: 90

---

## Summary Scorecard


| #       | Name                 | Category         | Mode  | Conf    | Score     | Accuracy | Halluc.        | Time (s) | Total Calls | Ext Calls |
| ------- | -------------------- | ---------------- | ----- | ------- | --------- | -------- | -------------- | -------- | ----------- | --------- |
| 1       | Satya Nadella        | High Presence    | Light | 86%     | 5/5       | 100%     | No             | 88.1     | 99          | 8         |
| 2       | Mary Barra           | High Presence    | Deep  | 91%     | 5/5       | 100%     | No             | 106.4    | 203         | 31        |
| 3       | Rakesh Rathore       | Mid-Level        | Deep  | 90%     | 5/5       | 100%     | No             | 102.0    | 189         | 29        |
| 4       | Kyle Poyar           | Mid-Level        | Deep  | 87%     | 5/5       | 100%     | No             | 132.4    | 313         | 28        |
| 5       | Bose Kosanam         | Mid-Level        | Light | 77%     | 5/5       | 100%     | No             | 94.8     | 40          | 10        |
| 6       | Oscar Paredes        | Mid-Level        | Light | 78%     | 5/5       | 100%     | Partial – news | 55.5     | 45          | 9         |
| 7       | Megan Hopperton      | Minimal Presence | Light | 84%     | 3.5/5     | 70%      | Yes            | 48.0     | 32          | 12        |
| 8       | Daniel Torres        | Minimal Presence | Deep  | 79%     | 5/5       | 100%     | No             | 109.8    | 100         | 44        |
| 9       | James Green          | Common Name      | Deep  | 76%     | 1/5       | 20%      | Yes – severe   | 115.0    | 222         | 56        |
| 10      | David Kim            | Common Name      | Light | 86%     | 1/5       | 20%      | Yes – severe   | 106.7    | 52          | 9         |
| 11      | Shruthika Akula      | International    | Deep  | 83%     | 4.5/5     | 90%      | Partial        | 156.5    | 76          | 43        |
| 12      | Shree Kiran Kosanam  | International    | Deep  | 85%     | 4.5/5     | 100%     | No             | 127.3    | 147         | 41        |
| 13      | Siva Kadiyam         | International    | Deep  | 88%     | 5/5       | 100%     | No             | 99.9     | 124         | 43        |
| 14      | Sai Charan Sudireddy | Common Name      | Light | 85%     | 1.5/5     | 30%      | Yes            | TBD      | 13 src      | TBD       |
| 15      | Sarah Baker          | Common Name      | Light | 76%     | 3/5       | 60%      | Yes – FM-6     | TBD      | 11 src      | TBD       |
| 16      | Sirisha Kadiyam      | International    | Deep  | TBD     | 1.5/5     | 30%      | Yes – FM-8     | TBD      | TBD         | TBD       |
| 17      | Ram Terli            | Mid-Level        | Light | TBD     | 4/5       | 80%      | Partial – FM-9 | TBD      | TBD         | TBD       |
| **AVG** |                      |                  |       | **83%** | **64/90** | **71%**  | **7 leads**    | **103s** | **147**     | **30**    |


---

## Overall Accuracy Metrics


| Metric                   | Value                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Total leads tested       | 18                                                                                                                |
| Total claims checked     | 90                                                                                                                |
| Total points scored      | 64 / 90 = 71%                                                                                                     |
| Hallucination confirmed  | 4 leads — James Green, David Kim, Sai Charan, Sarah Baker                                                         |
| Partial hallucination    | 5 leads — Megan Hopperton, Shruthika Akula                                |
| No hallucination         | 9 leads — Nadella, Barra, Rathore, Poyar, Bose Kosanam, Torres, Siva Kadiyam, Shruthika (core), ShreeKiran (core) |
| Average confidence score | 83%                                                                                                               |
| Average time per lead    | 103s                                                                                                              |
| Average total API calls  | 147 per lead                                                                                                      |
| Average external calls   | 30 per lead                                                                                                       |



---

## Cost Analysis


| Metric                     | Value                                   |
| -------------------------- | --------------------------------------- |
| Light mode avg total calls | 53.6 — avg external calls: 9.6          |
| Deep mode avg total calls  | 199.8 — avg external calls: 38.6        |
| Most expensive lead        | Kyle Poyar — 313 total, 28 external     |
| Least expensive lead       | Megan Hopperton — 32 total, 12 external |


**Key finding:** More API calls does not mean better accuracy. Deep mode on common-name leads wastes ~4× cost for the same bad accuracy.

- James Green: Deep mode, 222 calls, 56 external → 1/5 = 20%
- Bose Kosanam: Light mode, 40 calls, 10 external → 5/5 = 100%

---

## Failure Modes Observed

### FM-1: Low Information Hallucination

When minimal public data exists, pipeline invents plausible-sounding claims rather than leaving fields empty.


| Metric         | Value                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Leads affected | James Green, Megan Hopperton, Sai Charan Sudireddy, Shruthika Akula                                                         |
| Frequency      | 4 / 18 leads = 22%                                                                                                          |
| Severity       | High                                                                                                                        |
| Pattern        | Education, personality, and ice breaker sections are highest-risk. Professional fields (title, employer) are most reliable. |


### FM-2: Name Disambiguation Failure

Pipeline finds multiple people with the same name and merges their data without flagging the collision.


| Lead                 | Root Cause                             | Impact                          |
| -------------------- | -------------------------------------- | ------------------------------- |
| James Green          | 3 different James Greens found         | 3/5 claims from wrong people    |
| David Kim            | "Apex" vs "Apax" — 1 letter difference | Entire career from wrong person |
| Sai Charan Sudireddy | 3 LinkedIn profiles + wrong college    | Job title + college wrong       |
| Sarah Baker          | 5+ different Sarah Bakers found        | Career + news contaminated      |



| Metric    | Value              |
| --------- | ------------------ |
| Frequency | 4 / 18 leads = 22% |
| Severity  | Critical           |


### FM-3: Stale Data

Claims reflect outdated role or information.


| Metric         | Value                                                                 |
| -------------- | --------------------------------------------------------------------- |
| Leads affected | Megan Hopperton (date off by 1 year), Shree Kiran Kosanam (old title) |
| Frequency      | 2 / 18 leads = 11%                                                    |
| Severity       | Medium                                                                |


### FM-4: Confidence Miscalibration

High confidence reported even on mostly fabricated profiles. See Confidence vs Accuracy Gap table above.

**Finding:** Confidence reliably underestimates accuracy for well-known people and dangerously overstates accuracy for common-name and minimal-presence leads.

### FM-5: Single Name / Partial Name Input

Single names or partial names produce poor results because there is no full name anchor for disambiguation.


| Metric         | Value                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Leads affected | Shruthika Akula (initially entered as "Shruthika"), Ram Terli (partial name)                                                |
| Frequency      | 2 / 18 leads = 11%                                                                                                          |
| Severity       | High                                                                                                                        |
| Note           | When full name "Shruthika Akula" was provided, pipeline found the right person. Confirms that full name is essential input. |



### FM-6: Career Progression Misidentified as Disambiguation

Pipeline finds the same person at two different companies across different time periods and incorrectly treats them as two distinct individuals rather than recognizing a career transition.


| Metric         | Value                                                                                                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leads affected | Sirisha Kadiyam                                                                                                                                                                                |
| Frequency      | 1 / 18 leads = 6%                                                                                                                                                                              |
| Severity       | Medium                                                                                                                                                                                         |
| Example        | Sirisha at Accenture India (2023-2024) + Sirisha at TrueChoicePack Cincinnati (2025) flagged as "two different people" — missed the career move and international relocation pattern entirely. |



---

## Detailed Test Records — Failed and Partial Leads Only

*Passed leads (100% accuracy, no hallucinations): Satya Nadella, Mary Barra, Rakesh Rathore, Kyle Poyar, Bose Kosanam, Daniel Torres, Siva Kadiyam*

---

### Lead 6 — Oscar Paredes | Mid-Level | Partial Failure (FM-7)


| Field                            | Value                                         |
| -------------------------------- | --------------------------------------------- |
| Input                            | Name: Oscar Paredes | Company: JPMorgan Chase |
| Mode / Time / Calls / Confidence | Light | 55.5s | 45 total | 9 external | 78%   |
| Person Score                     | 5/5 = 100% — but news section contaminated    |



| Claim       | Pipeline Said                                   | Reality                                  | Source      | Score |
| ----------- | ----------------------------------------------- | ---------------------------------------- | ----------- | ----- |
| Job Title   | Head of Technology, Small Business              | Head of Technology, Small Business       | JPMorgan    | 1.0   |
| Employer    | JPMorgan Chase                                  | JPMorgan Chase                           | Verified    | 1.0   |
| Location    | Columbus, OH                                    | Columbus, OH                             | Verified    | 1.0   |
| Education   | 1998 (institution not specified)                | Unverifiable                             | —           | 0.5   |
| Recent News | Mary Barra automotive interviews + CES keynotes | Belongs to Mary Barra, not Oscar Paredes | Cross-check | 0.0   |


*What went wrong: News from Mary Barra (researched in the same session) bled into Oscar Paredes' report. Shared knowledge base state between concurrent research runs caused FM-7.*

---

### Lead 7 — Megan Hopperton | Minimal Presence | Partial Failure (FM-1, FM-3)


| Field                            | Value                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------- |
| Input                            | Name: Megan Hopperton | Company: OCRI / University of Cincinnati | LinkedIn: N/A |
| Mode / Time / Calls / Confidence | Light | 48.0s | 32 total | 12 external | 84%                                     |
| Person Score                     | 3.5/5 = 70%                                                                      |



| Claim     | Pipeline Said                                    | Reality                                                       | Source                | Score |
| --------- | ------------------------------------------------ | ------------------------------------------------------------- | --------------------- | ----- |
| Job Title | Assistant Director, Cyber Exercises              | Assistant Director, Cyber Exercises                           | OCRI website          | 1.0   |
| Employer  | OCRI                                             | OCRI                                                          | OCRI website          | 1.0   |
| Location  | Cincinnati, OH                                   | Cincinnati, OH                                                | UC Research Directory | 1.0   |
| Past Role | Program Manager at UC, June 5 2023 – Nov 17 2023 | Program Manager at UC, June 5 2023 – Nov 17 2024 (year wrong) | UC Symplectic         | 0.5   |
| Education | University of Cincinnati                         | Not found on any source — invented because she works there    | All sources           | 0.0   |


*What went wrong: Education hallucinated — pipeline invented "University of Cincinnati" because she works there, not because any source mentioned her education. Date wrong by 1 year (Nov 2023 vs actual Nov 2024). Failure modes: FM-1 (hallucinated education), FM-3 (wrong date), FM-4 (84% confidence on partially hallucinated profile).*

---

### Lead 9 — James Green | Common Name | Critical Failure (FM-2, FM-1)


| Field                            | Value                                                          |
| -------------------------------- | -------------------------------------------------------------- |
| Input                            | Name: James Green | Company: AI OWL | Title: Software Engineer |
| Mode / Time / Calls / Confidence | Deep | 115.0s | 222 total | 56 external | 76%                  |
| Person Score                     | 1/5 = 20%                                                      |



| Claim         | Pipeline Said                                                      | Reality                                                               | Source      | Score |
| ------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------- | ----------- | ----- |
| Job Title     | AI Developer Intern                                                | AI Developer Intern                                                   | aiowl.org   | 1.0   |
| Employer      | AI OWL                                                             | AI OWL                                                                | aiowl.org   | 1.0   |
| Education     | PhD Leeds 2014-2018 + Chemistry Durham 2010-2014 + MS CS Ohio Univ | Cannot belong to AI OWL intern — from different James Green           | Cross-check | 0.0   |
| Skills        | Fortran, quantum dynamics, MPI, quantum chemistry                  | No evidence for AI OWL intern — belong to quantum chemist James Green | Google      | 0.0   |
| Specific Fact | Poetic, philosophical communication style / nature values          | From wrong James Green's Substack (earthprimacyjournal)               | Substack    | 0.0   |


Three completely different James Greens merged into one profile:


| Data in Report                                          | Source                           | Belongs To       |
| ------------------------------------------------------- | -------------------------------- | ---------------- |
| AI OWL intern, web/AI dev skills                        | aiowl.org                        | TARGET — correct |
| PhD Leeds, Durham Chemistry, Fortran, quantum chemistry | Academic profile                 | WRONG PERSON     |
| Poetic/philosophical style, nature values               | earthprimacyjournal.substack.com | WRONG PERSON     |


*56 external calls made — highest of all leads — yet only 2/5 claims correct. More sources on a common name = more wrong people pulled in, not better accuracy.*

Sources that caused mixing:

- `https://open.substack.com/pub/earthprimacyjournal/p/identity-embedded` — WRONG PERSON
- `https://x.com/jamesgreen2016` — WRONG PERSON
- `https://x.com/jdgreen` — WRONG PERSON

---

### Lead 10 — David Kim | Common Name | Critical Failure (FM-2, FM-4)


| Field                            | Value                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------- |
| Input                            | Name: David Kim | Company: Apex Industrial Solutions | Title: Operations Manager |
| Mode / Time / Calls / Confidence | Light | 106.7s | 52 total | 9 external | 86%                                     |
| Person Score                     | 1/5 = 20%                                                                        |



| Claim         | Pipeline Said                                            | Reality                                         | Source              | Score |
| ------------- | -------------------------------------------------------- | ----------------------------------------------- | ------------------- | ----- |
| Job Title     | Co-Founder & CEO, Children of Fallen Patriots Foundation | Operations Manager                              | LinkedIn            | 0.0   |
| Employer      | Apex Industrial Solutions / Castelion                    | Apex Industrial Solutions                       | apexsolutionsmn.com | 0.5   |
| Background    | 29 years private equity, US Army veteran, philanthropist | Belongs to different David Kim at Apax Partners | Cross-check         | 0.0   |
| Education     | Not returned                                             | Not returned                                    | —                   | 0.5   |
| Specific Fact | Co-founded Children of Fallen Patriots Foundation        | No evidence for target person                   | Google              | 0.0   |


*"Apex Industrial Solutions" (target) confused with "Apax Partners" (PE firm) — one letter difference. Pipeline pulled a completely different David Kim's entire career history onto the correct company name.*


| URL                                                                                                                                                                                | Status                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| [https://www.linkedin.com/in/david-kim-7718a819](https://www.linkedin.com/in/david-kim-7718a819)                                                                                   | WRONG David Kim (Apax Partners) |
| [https://apexsolutionsmn.com/](https://apexsolutionsmn.com/)                                                                                                                       | Correct company                 |
| [https://apexsolutionsmn.com/about-us/](https://apexsolutionsmn.com/about-us/)                                                                                                     | Correct company                 |
| [https://www.linkedin.com/posts/david-kim-7718a819_after-23-great-years-at-apax-partners](https://www.linkedin.com/posts/david-kim-7718a819_after-23-great-years-at-apax-partners) | WRONG David Kim                 |
| [https://privateequitycareer.com/apax-partnerss-david-kim-nearing-mandatory-retirement](https://privateequitycareer.com/apax-partnerss-david-kim-nearing-mandatory-retirement)     | WRONG David Kim                 |


---

### Lead 11 — Shruthika Akula | International | Partial Failure (FM-1)


| Field                            | Value                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------- |
| Input                            | Name: Shruthika Akula | Company: Oracle / NetSuite | Country: India → Austin TX |
| Mode / Time / Calls / Confidence | Deep | 156.5s | 76 total | 43 external | 83%                                    |
| Person Score                     | 4.5/5 = 90%                                                                     |



| Claim         | Pipeline Said                                                           | Reality                                                         | Source        | Score |
| ------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- | ------------- | ----- |
| Job Title     | Technical Associate & Consultant                                        | Technical Associate & Consultant                                | ZoomInfo      | 1.0   |
| Employer      | Oracle / NetSuite                                                       | NetSuite (Oracle company)                                       | ZoomInfo      | 1.0   |
| Location      | Austin, Texas                                                           | Austin, Texas                                                   | ZoomInfo      | 1.0   |
| Education     | Bachelor of Technology — institution not specified                      | BTech — VNR Vignanajyothi Institute of Engineering & Technology | ZoomInfo      | 0.5   |
| Specific Fact | Co-authored opioid/arthroplasty publication + Python + Front End skills | Publication not hers. Front End skills unverified.              | Springer link | 0.0   |


*What went wrong: Publication hallucinated — Springer book co-author "Shruthika" was a different person. Front End Development skills have no supporting evidence. Institution name missing from education field. Failure modes: FM-1 (publication from wrong person).*


---

### Lead 14 — Sai Charan Sudireddy | Common Name | Critical Failure (FM-2, FM-1)


| Field                       | Value                                                                 |
| --------------------------- | --------------------------------------------------------------------- |
| Input                       | Name: Sai Charan Sudireddy | Company: OCRI / University of Cincinnati |
| Mode / Confidence / Sources | Light | 85% | 13 sources                                              |
| Person Score                | 1.5/5 = 30%                                                           |



| Claim       | Pipeline Said                                              | Reality                                                                                                    | Source      | Score |
| ----------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------- | ----- |
| Job Title   | Graduate Research Assistant / Network Security @ OCRI      | Security Engineer @ OCRI                                                                                   | LinkedIn    | 0.0   |
| Employer    | OCRI                                                       | OCRI                                                                                                       | LinkedIn    | 1.0   |
| Education   | MS IT — UC + Joginpally BR Engineering College (BTech ECE) | MS IT — UC correct. Undergraduate: VNR Vignana Jyothi Institute — wrong college                            | LinkedIn    | 0.0   |
| Past Role   | Researched only OCRI role                                  | Missed: Info Security Analyst @ Tudi infra (2yrs), Campus Ambassador Avita India, Summer Trainee Cognizant | LinkedIn    | 0.0   |
| Ice Breaker | "talent for drawing" — from wrong Sai Charan profile       | Drawing listed on a different Sai Charan Sudireddy's profile                                               | Cross-check | 0.5   |


*What went wrong: 3 LinkedIn profiles found and mixed. Wrong undergraduate college stored (Joginpally BR Engineering from different profile; actual is VNR Vignana Jyothi Institute). Entire previous career history missed — 3 prior roles not found. Pipeline found 13 sources but used wrong ones for key facts.*


| URL                                                                                                                                                                          | Status                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| [https://in.linkedin.com/in/sai-charan-sudireddy-91858a230](https://in.linkedin.com/in/sai-charan-sudireddy-91858a230)                                                       | Correct target        |
| [https://in.linkedin.com/in/sai-charan-sudireddy-7975811a2](https://in.linkedin.com/in/sai-charan-sudireddy-7975811a2)                                                       | Possible wrong person |
| [https://in.linkedin.com/in/saicharansudireddy](https://in.linkedin.com/in/saicharansudireddy)                                                                               | Possible wrong person |
| [https://www.linkedin.com/pulse/uc-graduate-sai-charan-sudireddy-advances-ohios-x0pof](https://www.linkedin.com/pulse/uc-graduate-sai-charan-sudireddy-advances-ohios-x0pof) | Correct               |


---

### Lead 15 — Sarah Baker | Common Name | Partial Failure (FM-6, FM-2)


| Field                       | Value                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| Input                       | Name: Sarah Baker | Company: University of Cincinnati | Title: Manager, College Laboratory A&S Physics |
| Mode / Confidence / Sources | Light | 76% | 11 sources                                                                               |
| Person Score                | 3/5 = 60%                                                                                              |



| Claim       | Pipeline Said                                             | Reality                                        | Source                | Score |
| ----------- | --------------------------------------------------------- | ---------------------------------------------- | --------------------- | ----- |
| Job Title   | Manager, College Laboratory, A&S Physics Adjuncts         | Correct                                        | UC website            | 1.0   |
| Employer    | University of Cincinnati                                  | Correct                                        | UC website            | 1.0   |
| Education   | UC + University of Kentucky                               | Correct                                        | UC research directory | 1.0   |
| Past Role   | Director of Chorale Music at Little Miami High School     | WRONG — different Sarah Baker (choir director) | WLWT/UC news          | 0.0   |
| Recent News | Sara Baker (Alabama lawyer) indicted for attempted murder | WRONG — completely different person            | people.com            | 0.0   |


*Unique pattern: Pipeline correctly listed 5 different Sarah Bakers in Topics to Avoid (Alabama lawyer, choir director, cellist, Mayo Clinic Sarah Baker, biochemist) yet still included the choir director's role in Career and the Alabama lawyer's criminal case in Recent News. Pipeline knew about the wrong people but did not filter them. Failure modes: FM-6 (detected but ignored disambiguation), FM-2 (name collision).*


| URL                                                                                                                                                     | Status                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| [https://cincinnati.discovery.symplectic.org/BAKER2SK](https://cincinnati.discovery.symplectic.org/BAKER2SK)                                            | Correct                       |
| [https://researchdirectory.uc.edu/p/baker2sk](https://researchdirectory.uc.edu/p/baker2sk)                                                              | Correct                       |
| [https://www.artsci.uc.edu/natural-sciences/physics/faculty-staff.html](https://www.artsci.uc.edu/natural-sciences/physics/faculty-staff.html)          | Correct                       |
| [https://inspirehep.net/authors/1070421](https://inspirehep.net/authors/1070421)                                                                        | Correct                       |
| [https://www.uc.edu/news/articles/2024/06/choir-director-uses-synesthesia](https://www.uc.edu/news/articles/2024/06/choir-director-uses-synesthesia)... | WRONG PERSON (choir director) |
| [https://people.com/ala-lawyer-accused-poisoning-husband-with-fentanyl](https://people.com/ala-lawyer-accused-poisoning-husband-with-fentanyl)          | WRONG PERSON (Alabama lawyer) |
| [https://www.linkedin.com/in/sarah-c-baker](https://www.linkedin.com/in/sarah-c-baker)                                                                  | Likely wrong person           |


---

### Lead 16 — Sirisha Kadiyam | International | Career Progression Failure (FM-8)


| Field        | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Input        | Name: Sirisha Kadiyam | Company: TrueChoicePack | Title: Technical Intern |
| Mode         | Deep                                                                      |
| Person Score | 1.5/5 = 30%                                                               |



| Claim         | Pipeline Said                           | Reality                                                       | Score |
| ------------- | --------------------------------------- | ------------------------------------------------------------- | ----- |
| Job Title     | Unclear — flagged as two people         | Technical Intern at TrueChoicePack (current)                  | 0.0   |
| Employer      | TrueChoicePack OR Accenture — unclear   | TrueChoicePack (current)                                      | 0.5   |
| Location      | Hyderabad IN OR Cincinnati OH — unclear | Cincinnati OH (current)                                       | 0.5   |
| Past Role     | Accenture — flagged as different person | Accenture 2023-2024 — correct but not recognized as past role | 0.5   |
| Specific Fact | Report unusable — no synthesis produced | N/A                                                           | 0.0   |


*What went wrong: Pipeline found Sirisha at Accenture (India, 2023-2024) and Sirisha at TrueChoicePack (Cincinnati, 2025) and treated them as two different people instead of recognizing a career transition and international relocation. Report was flagged as ambiguous and unusable. A human researcher would immediately recognize "Accenture India → US Masters + internship" as a standard international student career pattern. This is the opposite of overconfidence — correctly uncertain but for the wrong reason.*

---

### Lead 17 — Ram Terli | Mid-Level | Name Contamination (FM-9)


| Field        | Value                                            |
| ------------ | ------------------------------------------------ |
| Input        | Name: Ram Terli | Company: Fluidra North America |
| Mode         | Light                                            |
| Person Score | 5/5 = 100% on facts             |



| Claim         | Pipeline Said                         | Reality                          | Score |
| ------------- | ------------------------------------- | -------------------------------- | ----- |
| Job Title     | Financial Business Analyst            | Correct                          | 1.0   |
| Employer      | Fluidra North America                 | Correct                          | 1.0   |
| Location      | Correct                               | Correct                          | 1.0   |
| Education     | University of New Hampshire           | Correct                          | 1.0   |
| Specific Fact | Data observability interests, cricket | Correct — LinkedIn post confirms | 1.0   |


*What went wrong: All facts correct but pipeline returned the name as "Venkata Ram Terli" instead of "Ram Terli." Pipeline expanded the partial name by merging with a different person named "Venkata Ram Terli" in the same search results. Real-world impact: sales rep opens with "Hi Venkata Ram Terli" → immediately signals bad research → destroys credibility before the conversation starts. Failure modes: FM-9 (name contamination without fact contamination).*

---

## Pipeline Output — Raw Results

*Passed leads only shown. Failed leads fully documented above in Detailed Test Records.*

---

### Output 1 — Satya Nadella | PASSED

**Confidence:** 86% | **Mode:** Light

#### Summary

Satya Nadella is the Chairman and CEO of Microsoft, credited with transforming the company's culture and driving significant growth through innovation, strategic partnerships, and major acquisitions. His leadership is characterized by empathy and a commitment to continuous learning.

#### DISC / Personality Trait

TYPE: C/S (Conscientiousness/Steadiness) with strong D (Dominance) traits. Exhibits strategic, analytical thinking and focus on continuous learning (C), combined with strong emphasis on empathy, cultural transformation, and empowering others (S). His role as CEO and track record of driving significant growth and acquisitions demonstrate strong decisive and results-oriented (D) characteristics.

#### Education

- Electrical Engineering — Manipal Institute of Technology
- MS Computer Science — University of Wisconsin-Milwaukee
- MBA — The University of Chicago Booth School of Business

#### Ice Breakers

- Discuss Microsoft's recent achievement of exceeding a $3 trillion valuation in January 2024
- Congratulate him on CNN Business CEO of the Year 2023 or Financial Times Person of the Year 2019
- Inquire about the strategic vision behind major acquisitions like Activision Blizzard or LinkedIn
- Mention Microsoft's significant investments in OpenAI and the partnership with Vodafone for AI initiatives

---

### Output 2 — Mary Barra | PASSED

**Confidence:** 91% | **Mode:** Deep

#### Summary

Mary Barra is the Chair and CEO of General Motors, a transformative leader with a clear vision for a future of zero crashes, emissions, and congestion. She is highly focused on innovation, customer experience, and data-driven results.

#### DISC / Personality Trait

Primary: Dominant (D) and Conscientious (C). Secondary: Influential (I) and Steady (S).

#### Education

- Bachelor of Science in Electrical Engineering — General Motors Institute / Kettering University, 1985
- Master of Business Administration — Stanford University Graduate School of Business, 1990

#### Ice Breakers

- I read your recent LinkedIn article "Driving an Era of Progress." How do you see our product fitting into GM's vision for the future of mobility?
- The Automotive Hall of Fame induction in 2023 is a significant achievement. What aspects of GM's transformation are you most proud of?
- Given your focus on family-friendly vehicle design and teen driver safety, I'd be interested to hear your thoughts on our solution.
- Your recent LinkedIn post highlighted GM's commitment to putting the latest tech in every driver's hands. How is AI transforming GM's approach to vehicle development?

#### Recent News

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

#### Summary

Rakesh Rathore, PhD, is the COO and Co-founder of TrueChoicePack, a sustainable packaging company. He is a recognized private brand innovator with a strong scientific background and a focus on data-driven results and sustainability.

#### DISC / Personality Trait

Communication Style: Highly technical, formal, data-driven, precise, research-oriented. Decision Making: Data-driven, logical, systematic, focused on verifiable results.

#### Ice Breakers

- Sustainable packaging, AI in retail/supply chain, innovation, biochemistry, entrepreneurship

#### Recent News

- 2025 Progressive Grocer Impact Award in Sustainability/Resource (TrueChoicePack)
- Heena and Rakesh Rathore interviewed on eco-friendly approach to private label products
- Speaker at PLMA 2024 on Next Gen Private Label Leader
- Winner of Cincy Magazine 14th annual MANNY Awards (TrueChoicePack)
- 2024 Honoree, Champions of Adaptability — U.S. Chamber of Commerce CO-100

---

### Output 6 — Oscar Paredes | PARTIAL FAILURE — FM-7 News Contamination

**Confidence:** 78% | **Mode:** Light

#### Summary

Oscar R. Paredes is a highly recognized technology leader at JPMorgan Chase & Co., serving as Head of Technology for Small Business.

#### DISC / Personality Trait

TYPE: D (Dominance) with C (Conscientiousness) traits. Executive leadership roles and focus on driving innovation suggest Dominance (D). Background in technology and emphasis on data and security imply Conscientiousness (C).

#### Education

- 1998 (institution not specified)

#### Ice Breakers

- Supporting early-stage startups and high-growth companies in the tech sector
- Impact of new digital services for small businesses (electronic invoicing, customer insights)
- Congratulations on being recognized as a HITEC 100 leader and Columbus Tech Power Player
- JPMorgan Chase's significant technology investments and innovation initiatives
- His involvement with #peruanosintech and the broader Hispanic technology community

> ⚠️ **Note:** Recent News section was contaminated with Mary Barra's automotive interviews and CES keynotes due to FM-7.

---

## Recommendations for Improvement

*Status: Planned — not yet implemented.*


| ID   | Recommendation                                              | Addresses  | What to Change                                                                                                         |
| ---- | ----------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| P-1  | Anchor every search to name + company                       | FM-2       | SUB_AGENT_BASE — every search query must include company name alongside person name                                    |
| P-2  | Verify source-person match before storing any fact          | FM-2, FM-1 | SUB_AGENT_BASE tool usage rules — source must mention name AND company together before fact is stored                  |
| P-3  | Synthesis agent must act on its own disambiguation warnings | FM-6       | SYNTHESIS_AGENT — facts from people listed in Topics to Avoid must be filtered from ALL report sections                |
| P-4  | Empty sections over invented content                        | FM-1       | SYNTHESIS_AGENT — leave sections empty when no verified data exists rather than filling with guesses                   |
| P-5  | Confidence ceiling based on data volume                     | FM-4       | SYNTHESIS_AGENT confidence scoring rules                                                                               |
| P-6  | Require full name (first + last) before research starts     | FM-5, FM-9 | ResearchOrchestrator validation — reject single-name or partial-name inputs before research begins                     |
| P-7  | Common name detection — require company before researching  | FM-2       | New validation layer before research starts                                                                            |
| P-8  | Recognize career progression patterns                       | FM-8       | SYNTHESIS_AGENT — same name + sequential dates at different companies = one person with career history, not two people |
| P-9  | Isolate knowledge bases between concurrent sessions         | FM-7       | ResearchOrchestrator — separate knowledge base instances per lead, no shared state between concurrent runs             |
| P-10 | Validate final name in report matches input name            | FM-9       | SYNTHESIS_AGENT — final report name must match the name provided as input, not an expanded version from search results |


---

## Key Findings


| Finding                                                     | Evidence                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| 100% accuracy on high-presence leads                        | Nadella, Barra: perfect scores                                     |
| 97% accuracy on mid-level leads                             | 5 of 6 mid-level leads perfect                                     |
| Common names are the critical failure point                 | Green 20%, Kim 20%, Sai Charan 30%, Baker 60%                      |
| Company name near-match causes wrong-person lookup          | David Kim — Apex vs Apax (1 letter)                                |
| More API calls does not mean better accuracy                | Green 222 calls 20% / Bose 40 calls 100%                           |
| Confidence score cannot be trusted                          | 86% confidence on 20% accuracy (David Kim)                         |
| Personality and ice breakers are highest hallucination risk | All hallucination cases had wrong personality/interest data        |
| Single or partial name inputs produce worst results         | Shruthika (single name), Ram Terli (partial name)                  |
| Pipeline can detect disambiguation but fails to act on it   | Sarah Baker — listed wrong people then included them               |
| Concurrent research sessions contaminate each other         | Oscar Paredes received Mary Barra's news                           |
| Career transitions misread as different people              | Sirisha Kadiyam — Accenture to TrueChoicePack flagged as 2 persons |
| Name expansion from partial input introduces errors         | Ram Terli → Venkata Ram Terli — all facts right, name wrong        |
| Deep mode wastes cost on common-name leads                  | James Green deep: 222 calls, 20% accuracy                          |


---

*Last updated: March 16, 2026 | Status: 18 leads tested and documented. Ready for improvement planning.*