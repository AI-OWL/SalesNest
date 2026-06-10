---
title: SalesNest — Product & Sales Rep Guide
subtitle: End-to-end overview and rep journey
date: May 2026
---

<div class="cover-meta">

**Document type:** Product overview & rep playbook  
**Audience:** Sales reps, enablement, managers, and stakeholders  
**Version:** 1.0

</div>

---

## Executive summary

**SalesNest** is an AI-powered sales training platform that helps revenue teams practice realistic buyer conversations before they matter on live deals. The product combines **Company DNA** (your real positioning, ICP, objections, and proof), **structured Hatch learning paths**, and **live voice roleplay** with AI buyers shaped by DISC personality, industry context, and scenario type.

Reps learn the company motion in sequence, prove mastery through quizzes and interactive drills, and graduate to full voice assessments and open practice in the Training Hub. Managers and owners configure the org, build courses, and monitor readiness through analytics and team dashboards.

---

## 1. What SalesNest does

| Capability | What it delivers |
|------------|------------------|
| **Company DNA** | Central source of truth from website, documents, CRM, and internal notes—used to generate on-brand modules and roleplays |
| **Hatch courses** | AI-built, sequential learning paths (company → ICP → pitch → discovery → close → arena) |
| **Voice training** | Real-time calls with AI prospects via WebSocket + OpenAI; sentiment, objections, and phase-aware dialogue |
| **Training Hub** | Ad-hoc practice: scenario catalog, playground custom prompts, coach-recommended reps |
| **Scoring & coaching** | Post-call report cards: tonality, pacing, talk/listen ratio, objection handling, clips, mentor debrief |
| **Lead intelligence** | CRM import, enrichment, scouting reports (primarily manager/owner; informs DNA and scenarios) |
| **CRM integrations** | HubSpot, Salesforce, Follow Up Boss |
| **Gamification** | XP, streaks, achievements, leaderboard, daily challenge, certifications |

---

## 2. Who uses the platform

| Role | Home | Primary responsibilities |
|------|------|-------------------------|
| **Owner / Admin** | `/workspace` | Org setup, Company DNA, course creation, invites, enterprise dashboard |
| **Manager** | `/home` | Team analytics, library oversight, coaching visibility, integrations |
| **Sales rep** | `/home` | Complete Hatch path, voice practice, skills tracking, leaderboard |

Authentication is via **Supabase Auth** (JWT). All API routes verify tokens on each request. Data is multi-tenant by organization.

---

## 3. Platform architecture (high level)

```
┌─────────────────────────────────────────────────────────────────┐
│                        Sales rep / Manager UI                    │
│              Next.js 14 · TypeScript · Tailwind · Zustand        │
└────────────────────────────┬────────────────────────────────────┘
                             │ REST + WebSocket
┌────────────────────────────▼────────────────────────────────────┐
│                     FastAPI backend (Python 3.11+)               │
│  auth · training · hatch_learning · personas · scoring · crm     │
│  intelligence · hatch_courses · feedback · gamification          │
└────────────────────────────┬────────────────────────────────────┘
                             │
        ┌────────────────────┼────────────────────┐
        ▼                    ▼                    ▼
  Supabase Postgres    OpenAI (chat +      AWS ECR / EC2
  (RLS, profiles)      realtime voice)     (production deploy)
```

**Production:** Frontend and backend run as Docker containers on AWS EC2, images pushed via GitHub Actions to ECR, deployed with Systems Manager Run Command.

---

## 4. The Hatch learning model

### 4.1 Default sales ramp (rep course map)

Modules are completed **in order**. Later modules stay locked until the previous one is finished.

1. **Company Context** — Mission, products, market, how we talk about the business  
2. **Your Impact** — Role, goals, professional presence  
3. **Ideal Customer Profile** — Who we serve, pain, motivations, buyer personalities  
4. **Your Pitch** — Structure, delivery, customer-focused messaging  
5. **Discovery Questions** — Uncover needs and priorities  
6. **Solution Mapping** — Position offerings against pain  
7. **Closing Strategy** — Committees, timing, push vs. pause  
8. **Building Rapport** — Trust and relationship skills  
9. **Follow Up** — Momentum and next steps  
10. **Conversation Arena** — Full-cycle live AI conversation (capstone)

### 4.2 Inside each module (screen flow)

Reps progress through **blocks** rendered as screens:

| Screen type | Purpose |
|-------------|---------|
| **Intro** | Module overview and “what you’ll do” |
| **Read** | Company-specific lessons (including DNA-shaped content) |
| **Quiz** | Knowledge checks |
| **Activities** | Interactive drills (e.g. So What Machine, Pitch Judge, Objection Autopsy, Personality Jukebox) |
| **Module assessment** | Live voice call with AI prospect |
| **Module assessment report** | AI mentor debrief from transcript |
| **Complete** | Module done; unlock next |

### 4.3 Placement (optional)

When enabled by the org, new hires take a **placement** path: short quiz → practice calls → results → tailored starting point on the course map.

---

## 5. Voice training & scoring

### 5.1 How a call works

1. Rep selects a scenario (Training Hub, module assessment, or playground).  
2. Backend creates a **training session** and attaches persona / scenario metadata.  
3. Browser opens a **WebSocket** to the voice endpoint.  
4. AI buyer speaks with DISC-aligned tone, objections, and conversation phase logic.  
5. Rep speaks naturally; system tracks transcript, sentiment, and turn metrics.  
6. On end, session moves to **scoring** and **report card** generation.

### 5.2 What reps see after a call

- Overall and dimension scores (tonality, pacing, objection handling, talk/listen ratio)  
- Objection moments with replay clips where available  
- Personality / Big5 alignment notes  
- Coaching summary and “do this next”  
- XP and streak updates  

### 5.3 AI coaching on rep home

The **rep-home coaching brief** analyzes module scores and practice history to return:

- Weak module to focus on  
- Recommended DISC buyer type (driver, influencer, steady, conscientious)  
- Difficulty (beginner / intermediate / advanced)  
- Scenario title, buyer snapshot, opener script, success checks  

---

## 6. Sales rep journey — end to end

### Phase A — Join & onboard

1. **Sign up / SSO** (email or Google via Supabase).  
2. **Individual onboarding** (if applicable): role, industry vertical, outreach channels, goals, offer context, optional tool connections.  
3. **Enrollment** in a Hatch course assigned by the manager.  
4. **Placement** (if enabled): quiz + short calls → personalized path.

### Phase B — Learn (Hatch)

| Step | Route | Action |
|------|-------|--------|
| 1 | `/home` | View course map, streak, XP, AI coaching card |
| 2 | `/home/programs` | See enrolled programs; select active course |
| 3 | `/hatch/learn` | Module list with progress and unlock rules |
| 4 | `/hatch/learn/modules/[id]` | Complete read → quiz → activities in the immersive player |
| 5 | Voice block | Launch module assessment call; finish debrief; return to module |
| 6 | Repeat | Until Arena and course completion |

**Rep sidebar:** Workspace · Courses · Analytics · Leaderboard

### Phase C — Practice (Training Hub)

| Step | Route | Action |
|------|-------|--------|
| 1 | `/training` | Browse scenarios by industry/category (reps only) |
| 2 | Preparation | Review scenario brief, buyer context |
| 3 | Live call | WebSocket voice session |
| 4 | `/training/[id]/results` | Scores, transcript, coaching, XP |

**Playground:** Rep describes a custom situation → AI generates scenarios → practice.

### Phase D — Improve & compete

- **`/hatch/learn/analytics`** — Module and skill trends  
- **Skill radar** — 8-axis profile  
- **Voice mirror** — WPM, fillers, pacing  
- **Leaderboard, daily challenge, certifications, power-up shop**  
- **Streak reminders** — Nudge to complete a module or practice to maintain streak  

### Phase E — What reps do not do in-app

- Build courses or edit Company DNA (owner/manager/admin)  
- Configure org-wide CRM OAuth (manager settings)  
- Access owner **workspace** command center (`/workspace`)

---

## 7. Rep playbook — behaviors that win

Use this on every voice assessment and Training Hub call:

1. **Open with purpose** — Why you’re on the call and how it connects to their world.  
2. **Discover before you pitch** — Ask; listen; follow up once before advancing.  
3. **Handle objections with proof** — Stories and specifics, not volume.  
4. **Mirror their priorities** — Recap what matters to them in their words.  
5. **Close with a mutual next step** — Owner, action, and timeframe.

**DISC-aware practice**

| Buyer style | Rep should practice |
|-------------|---------------------|
| **Driver** | ROI, pressure, decisive close |
| **Influencer** | Vision, energy, big-picture pitch |
| **Steady** | Rapport, low-pressure discovery, confidence |
| **Conscientious** | Data, skepticism, detailed objections |

---

## 8. Master context prompt (for AI assistants & enablement)

Copy the block below when onboarding reps or configuring internal copilots:

```
You are assisting a SALES REP on SalesNest.

PRODUCT: AI sales training—company-specific Hatch courses + live voice roleplay with AI buyers (DISC, industry, objections).

REP GOALS: Complete sequential Hatch modules; pass quizzes/activities; ace voice assessments; improve scores; maintain streaks; use Training Hub for extra reps on weak skills.

NAVIGATION: Home (course map + coaching) · Courses (programs) · Hatch learn (modules) · Training Hub (ad-hoc practice) · Analytics · Leaderboard.

TYPICAL SESSION: Resume module → read/quiz/activity → voice assessment if required → debrief → optional Training Hub rep on coach recommendation → check analytics/streak.

CALL RULES: Purposeful open · discover before pitch · proof-based objections · mirror priorities · mutual next step.

REPS DO NOT: Build courses, edit Company DNA, or manage org CRM settings.

SUCCESS: Module completion %, assessment scores, practice scores, skill radar, streak days, leaderboard, certifications.
```

---

## 9. Manager & owner view (brief)

| Area | Capabilities |
|------|----------------|
| **Workspace** | Enterprise Hatch dashboard, org health |
| **Company DNA** | Ingest and curate training source material |
| **Library / course builder** | Create modules, blocks, publish courses |
| **Team** | Invites, rankings, activity |
| **Analytics** | Team skills, module journey, readiness |
| **Integrations** | HubSpot, Salesforce, Follow Up Boss |
| **Company intelligence** | Research briefs for owners (market, competitors, playbooks) |

---

## 10. Glossary

| Term | Definition |
|------|------------|
| **Hatch** | Structured, AI-generated learning product inside SalesNest |
| **Company DNA** | Org knowledge graph feeding module and roleplay content |
| **Training session** | A single voice practice call with stored transcript and scores |
| **Persona** | AI buyer profile (DISC, industry, objections, voice) |
| **Arena** | Capstone full-cycle conversation module |
| **Placement** | Optional pre-course skills assessment |
| **Training Hub** | Rep-only open practice area (`/training`) |

---

## Document control

| Field | Value |
|-------|-------|
| Product | SalesNest |
| Maintainer | AIOWL / SalesNest team |
| Source | Application codebase & product architecture (May 2026) |

*Proprietary — All rights reserved.*
