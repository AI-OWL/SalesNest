# Typography

SalesNest uses two typefaces. Inter is the UI font. Newsreader is only for page titles, hero headlines, and empty-state headlines.

This is the source of truth. New UI should use these tokens. Do not add a third typeface, a one-off `font-size`, or a `font-family` on a component.

## Fonts

Loaded in `frontend/src/app/layout.tsx` with `next/font`:

- **Inter** 400, 500, 600, 700. Body, labels, buttons, inputs, nav, numbers.
- **Newsreader** 500, roman and italic. Page titles and empty-state headlines only. Never for body copy, buttons, or anything smaller than 20px.

`next/font` exposes the real family names as `--font-inter` and `--font-newsreader`. The public tokens include those variables first so the loaded files are what the browser uses:

```css
--font-sans: var(--font-inter), 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
--font-display: var(--font-newsreader), 'Newsreader', serif;
--text-dim: var(--t2);
```

Defined on `html` in `frontend/src/app/globals.css` and in `frontend/src/styles/sn-tokens-v3.css`.

Mono (`--font-mono`, JetBrains Mono) stays available for code and technical readouts. It is not a UI face. Plus Jakarta Sans, Syne, and DM Sans are no longer loaded.

## Type scale

Use the Tailwind classes. They read the CSS variables, so sizes stay in one place.

| Token | Size | Line height | Class | Use |
| --- | --- | --- | --- | --- |
| `--text-xs` | 12px | 1.4 | `text-sn-xs` | Meta, timestamps, captions |
| `--text-sm` | 13px | 1.5 | `text-sn-sm` | Secondary text, descriptions, nav |
| `--text-base` | 14.5px | 1.5 | `text-sn-base` | Body, form inputs |
| `--text-md` | 16.5px | 1.4 | `text-sn-md` | Card titles, list titles |
| `--text-lg` | 20px | 1.3 | `text-sn-lg` | Section headings |
| `--text-xl` | 24–30px | 1.2 | `text-sn-xl` | Page titles. Pair with Newsreader. |
| `--text-2xl` | 36–40px | 1.1 | `text-sn-2xl` | Hero headline only. Pair with Newsreader. |

Page titles: class `sn-page-title` (Newsreader 500).
Empty states: class `sn-empty-title` (Newsreader italic 500).
Heroes: class `sn-hero-title` or `sn-home-welcome-title`.

## Weights

| Weight | Use |
| --- | --- |
| 400 `font-normal` | Body, descriptions |
| 500 `font-medium` | Labels, nav, names, Newsreader titles |
| 600 `font-semibold` | Titles, buttons, primary actions, stats |
| 700 `font-bold` | Hero headline only. Do not use it on labels or buttons. |

## Rules

- Headings use letter-spacing between `-0.01em` and `-0.02em`.
- Do not set labels in all caps, and do not use wide tracking (`uppercase`, `tracking-wide`, `tracking-[0.08em]`) for hierarchy. Use sentence case, `--text-dim`, and weight 500.
- Descriptions use `var(--text-dim)` (the same color as `--t2`), not a pale gray.
- Body and description lines stay under about 80 characters. Class: `sn-measure` (`max-width: 65ch`).
- Counts, stats, and prices use `tabular-nums`.
- Components inherit `font-family`. Do not set `font-family` on a component.
- `--text-0` through `--text-4` in `sn-tokens-v3.css` are **colors**, not sizes. Sizes are `--text-xs` and up.

## How to apply this

```tsx
<h1 className="sn-page-title text-[color:var(--t1)]">Training Hub</h1>
<p className="sn-measure text-sn-sm text-[color:var(--text-dim)]">
  Practice a customer conversation, then read the review.
</p>
<p className="sn-empty-title">No call reviews yet</p>
<span className="text-sn-lg font-semibold tabular-nums">86</span>
```

Buttons, inputs, and nav stay Inter at `text-sn-sm` or `text-sn-base`.

## What changed

- Global tokens, Tailwind `text-sn-*` utilities, and heading classes now follow this scale.
- Hardcoded `text-[Npx]` utilities that sat on the scale (10–40px, including 11.5, 12.5, 13.5) now use `text-sn-*`.
- Component `font-family` overrides that forced Inter, DM Sans, or Rubik Wide now inherit the tokens.
- Landing headlines (`.lp-h1`) use the hero token instead of a 52px / weight-800 lockup.
- All-caps labels and wide tracking were **not** restyled. They are listed below for review.

## Review: all caps and wide tracking

These were left as they are. The shared ones to look at first:

- `frontend/src/components/layout/RepPageHeader.tsx` — role label is uppercase with `tracking-[0.07em]`.
- `frontend/src/components/ui/PageHeader.tsx` — overline is uppercase with `tracking-[0.12em]`.
- `frontend/src/components/hatch/HatchPageHeader.tsx` — badge is uppercase.
- `frontend/src/app/globals.css` — `.section-label` is still uppercase with `letter-spacing: 0.08em`.
- `frontend/src/styles/obsidian-cosmos.css` — `.section-eyebrow` is still an uppercase eyebrow.

Suggested replacement when you restyle one: sentence case, `text-sn-xs font-medium text-[color:var(--text-dim)]`, no tracking.


### Full list

Occurrences left unchanged: 1277 across 454 files.

- `frontend/src/components/company-dna/DnaOnboardingSteps.tsx` (28)
- `frontend/src/features/leaderboard/LeaderboardClient.tsx` (28)
- `frontend/src/components/intelligence/LocationIntelligencePanel.tsx` (24)
- `frontend/src/components/post-call/ReportCard.tsx` (22)
- `frontend/src/components/library/module-create/ModuleCreateFlows.tsx` (17)
- `frontend/src/features/hatch-admin/components/company-research/ResearchOwnerBrief.tsx` (17)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/company-intelligence/page.tsx` (14)
- `frontend/src/components/analytics/WeeklyIntelligencePanel.tsx` (14)
- `frontend/src/features/hatch-course/components/VersionPreviewDialog.tsx` (14)
- `frontend/src/features/call-capture/components/CallCoachingAdminReport.tsx` (13)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/company-dna/CompanyDnaPageClient.tsx` (11)
- `frontend/src/components/library/module-create/ModuleCreateChatExperience.tsx` (11)
- `frontend/src/components/sections/VoiceShowcase.tsx` (11)
- `frontend/src/features/hatch-admin/components/HatchManagerCommandCenter.tsx` (11)
- `frontend/src/features/home/ManagerHomeContent.tsx` (11)
- `frontend/src/app/(shell)/training/preparation/TrainingPreparationClient.tsx` (10)
- `frontend/src/components/company-dna/CompanyDnaDashboardOverview.tsx` (10)
- `frontend/src/app/(shell)/(workspace)/hatch/learn/analytics/page.tsx` (9)
- `frontend/src/components/library/LibraryModuleDetailPage.tsx` (9)
- `frontend/src/components/library/module-create/CourseCreationWizard.tsx` (9)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityConversationMix.tsx` (9)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityWireTap.tsx` (9)
- `frontend/src/features/leaderboard/RankingsTabContent.tsx` (9)
- `frontend/src/components/training/SessionReviewView.tsx` (8)
- `frontend/src/features/hatch-admin/crm-enrichment/CrmEnrichmentPage.tsx` (8)
- `frontend/src/features/hatch-course-rooms/components/blocks/GamePlanBlockCard.tsx` (8)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityIcebergDig.tsx` (8)
- `frontend/src/features/leaderboard/rankInsight.tsx` (8)
- `frontend/src/features/onboarding/company-dna-create/CompanyDnaCreateScreen.tsx` (8)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/progress/page.tsx` (7)
- `frontend/src/app/ai-practice/results/AIPracticeResultsClient.tsx` (7)
- `frontend/src/components/analytics/adminPage/DnaMatrixAreaDetailDialog.tsx` (7)
- `frontend/src/components/help/HelpCenterContent.tsx` (7)
- `frontend/src/components/library/DnaCompanyProfileHint.tsx` (7)
- `frontend/src/components/library/LibraryCourseAboutTab.tsx` (7)
- `frontend/src/components/library/LibraryCourseCurriculum.tsx` (7)
- `frontend/src/components/sections/PainPoints.module.css` (7)
- `frontend/src/components/training/PracticeAnalysisSections.tsx` (7)
- `frontend/src/components/ui/server-management-table.tsx` (7)
- `frontend/src/features/hatch-admin/components/company-research/ResearchLocalSalesPanel.tsx` (7)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityPersonalityJukebox.tsx` (7)
- `frontend/src/features/module-library/SalesRepLibraryPage.tsx` (7)
- `frontend/src/app/(shell)/(workspace)/hatch/(owner)/company-research/page.tsx` (6)
- `frontend/src/components/analytics/adminPage/adminAnalyticsShared.tsx` (6)
- `frontend/src/components/sessions/SessionTable.tsx` (6)
- `frontend/src/components/training/PerformanceWebDetail.tsx` (6)
- `frontend/src/features/crm/components/CRMDnaMappingModal.tsx` (6)
- `frontend/src/features/hatch-admin/components/RepDetailDrawer.tsx` (6)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ObjectionAutopsy.tsx` (6)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/PitchJudge.tsx` (6)
- `frontend/src/features/hatch-learning/components/HatchLearnCourseLanding.tsx` (6)
- `frontend/src/features/onboarding/TeamDocumentUploadStep.tsx` (6)
- `frontend/src/features/platform-ops/command-center/DetailDrawer.tsx` (6)
- `frontend/src/features/platform-ops/components/InfraKpiDetailDrawer.tsx` (6)
- `frontend/src/features/training/components/PracticeResultsExperience.tsx` (6)
- `frontend/src/features/training/components/ScenarioPreviewDialog.tsx` (6)
- `frontend/src/app/(shell)/(workspace)/hatch/(owner)/team-progress/page.tsx` (5)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/product-context/page.tsx` (5)
- `frontend/src/components/sessions/SessionAnalysisModal.tsx` (5)
- `frontend/src/components/ui/integrations-component.tsx` (5)
- `frontend/src/features/crm/components/ManageCRMModal.tsx` (5)
- `frontend/src/features/hatch-admin/components/AdminCoachingBrief.tsx` (5)
- `frontend/src/features/hatch-admin/components/RepProgressTable.tsx` (5)
- `frontend/src/features/hatch-admin/components/TeamSkillRadar.tsx` (5)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityPushOrPause.tsx` (5)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCall.tsx` (5)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCallLive.tsx` (5)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaMentor.tsx` (5)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ReadCard.tsx` (5)
- `frontend/src/features/home/RepHomeMyLearningSection.tsx` (5)
- `frontend/src/features/onboarding/TeamOnboardingFinalReview.tsx` (5)
- `frontend/src/features/owner-portfolio/AddBranchDialog.tsx` (5)
- `frontend/src/features/owner-portfolio/briefing/history/AlertsHistoryTab.tsx` (5)
- `frontend/src/features/training/TrainingHubBrowse.tsx` (5)
- `frontend/src/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsPanels.tsx` (4)
- `frontend/src/components/analytics/AnalyticsEmptyState.tsx` (4)
- `frontend/src/components/call-capture/CallConnectPage.tsx` (4)
- `frontend/src/components/library/module-create/ParsedProgramOutline.tsx` (4)
- `frontend/src/components/nav/ProductMegaMenuPanel.tsx` (4)
- `frontend/src/components/scoring/ScoreHero.tsx` (4)
- `frontend/src/components/workspace/QuickActions.tsx` (4)
- `frontend/src/features/call-capture/components/PostCallReview.tsx` (4)
- `frontend/src/features/call-capture/components/postCallReviewTabs.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/components/LessonXpToast.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCallEnded.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaIntro.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/LinkedInAutopsy.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SituationBrief.tsx` (4)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SoWhatMachine.tsx` (4)
- `frontend/src/features/hatch-course/components/AiEditPanel.tsx` (4)
- `frontend/src/features/module-library/ModuleLibraryExperience.tsx` (4)
- `frontend/src/features/onboarding/TeamSalesTeamStructureStep.tsx` (4)
- `frontend/src/features/owner-portfolio/OwnerLocationPicker.tsx` (4)
- `frontend/src/features/owner-portfolio/leaderboards/LeaderboardReportDrawer.tsx` (4)
- `frontend/src/features/owner-portfolio/overview/StoreReportDialog.tsx` (4)
- `frontend/src/features/owner-portfolio/people-readiness/TurnoverRiskTab.tsx` (4)
- `frontend/src/features/training/TrainingPracticeHistoryClient.tsx` (4)
- `frontend/src/app/(shell)/(workspace)/analytics/skills/PersonalSkillsAnalyticsView.tsx` (3)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/settings/page.tsx` (3)
- `frontend/src/app/(shell)/(workspace)/hatch/learn/training/[sessionId]/transcript/page.tsx` (3)
- `frontend/src/components/analytics/CourseModuleJourneyCard.tsx` (3)
- `frontend/src/components/analytics/adminPage/CoursesModuleDetailDialog.tsx` (3)
- `frontend/src/components/analytics/adminPage/TeamAnalyticsSection.tsx` (3)
- `frontend/src/components/company-dna/companyDnaTokens.ts` (3)
- `frontend/src/components/company-dna/dashboard/CompanyIntelModal.tsx` (3)
- `frontend/src/components/lab/CreateModuleModal.tsx` (3)
- `frontend/src/components/library/LessonContentPreview.tsx` (3)
- `frontend/src/components/library/LibraryCoursesSection.tsx` (3)
- `frontend/src/components/nav/CompanyMegaMenuPanel.tsx` (3)
- `frontend/src/components/scoring/FeedbackCards.tsx` (3)
- `frontend/src/components/session/LiveEmotionPanel.tsx` (3)
- `frontend/src/components/sessions/ExpandedSession.tsx` (3)
- `frontend/src/components/ui/program-cohort-cards.tsx` (3)
- `frontend/src/components/ui/radial-orbital-timeline.tsx` (3)
- `frontend/src/features/billing/BillingWorkspace.tsx` (3)
- `frontend/src/features/call-capture/components/ManageCallCaptureModal.tsx` (3)
- `frontend/src/features/call-capture/components/RepPostCallReview.tsx` (3)
- `frontend/src/features/crm/components/CRMConnectGuideModal.tsx` (3)
- `frontend/src/features/hatch-admin/components/HatchAdminTrainingPaths.tsx` (3)
- `frontend/src/features/hatch-admin/components/company-research/ResearchMindMap.tsx` (3)
- `frontend/src/features/hatch-admin/components/overview/HatchProgramSnapshotCard.tsx` (3)
- `frontend/src/features/hatch-course-rooms/components/CourseRoomsOverview.tsx` (3)
- `frontend/src/features/hatch-course-rooms/components/SalesFloorMap.tsx` (3)
- `frontend/src/features/hatch-course-rooms/components/SnakeCityPath.tsx` (3)
- `frontend/src/features/hatch-course-rooms/components/blocks/DebriefBlockCard.tsx` (3)
- `frontend/src/features/hatch-course-rooms/components/blocks/SignalMatchCard.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/TuneTheLineCheckpoint.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/components/ActionBar.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/CallKillSimulator.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ModuleAssessment.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/NotePersonalityAdapt.tsx` (3)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/QualificationFunnel.tsx` (3)
- `frontend/src/features/hatch-course/components/CourseStructurePanel.tsx` (3)
- `frontend/src/features/hatch-course/components/HatchStructureDetailModal.tsx` (3)
- `frontend/src/features/hatch-course/components/ModuleCard.tsx` (3)
- `frontend/src/features/hatch-course/components/PostReadCheckEditor.tsx` (3)
- `frontend/src/features/module-library/ModuleDetailPage.tsx` (3)
- `frontend/src/features/onboarding/TeamCultureStep.tsx` (3)
- `frontend/src/features/onboarding/TeamGreatLooksStep.tsx` (3)
- `frontend/src/features/onboarding/TeamIcpStep.tsx` (3)
- `frontend/src/features/onboarding/TeamOnboardingReviewStep.tsx` (3)
- `frontend/src/features/onboarding/TeamWhatYouSellStep.tsx` (3)
- `frontend/src/features/onboarding/teamBlockReview.tsx` (3)
- `frontend/src/features/owner-portfolio/branch-picker/BranchCard.tsx` (3)
- `frontend/src/features/owner-portfolio/overview/BiggestRisksTab.tsx` (3)
- `frontend/src/features/owner-portfolio/overview/StoreSnapshotCard.tsx` (3)
- `frontend/src/features/owner-portfolio/settings-admin/users/UsersRolesTab.tsx` (3)
- `frontend/src/features/owner-portfolio/training-dna/dna/DnaItemCard.tsx` (3)
- `frontend/src/features/owner-portfolio/training-dna/modules/ModuleLibraryTab.tsx` (3)
- `frontend/src/features/platform-ops/command-center/gauges.tsx` (3)
- `frontend/src/features/platform-ops/components/InfraDbTelemetryPanel.tsx` (3)
- `frontend/src/features/profile/AdminOwnerProfilePage.tsx` (3)
- `frontend/src/features/profile/SalesRepProfilePage.tsx` (3)
- `frontend/src/features/team/TeamTabContent.tsx` (3)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/team/page.tsx` (2)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/training-structure/page.tsx` (2)
- `frontend/src/app/(shell)/(workspace)/hatch/learn/capstone/page.tsx` (2)
- `frontend/src/app/(shell)/(workspace)/hatch/learn/leaderboard/page.tsx` (2)
- `frontend/src/app/(shell)/settings/page.tsx` (2)
- `frontend/src/app/(shell)/settings/settings-sections.tsx` (2)
- `frontend/src/app/globals.css` (2)
- `frontend/src/app/invite/[token]/page.tsx` (2)
- `frontend/src/app/onboarding/onboardingBlockTheme.ts` (2)
- `frontend/src/app/onboarding/personal-setup/page.tsx` (2)
- `frontend/src/app/reports/weekly/page.tsx` (2)
- `frontend/src/app/sessions/[sessionId]/page.tsx` (2)
- `frontend/src/components/analytics/AnalyticsDateRangeControl.tsx` (2)
- `frontend/src/components/analytics/adminPage/CoursesAnalyticsSection.tsx` (2)
- `frontend/src/components/analytics/adminPage/CoursesLessonHealthPanel.tsx` (2)
- `frontend/src/components/analytics/adminPage/CrmSyncHealthPanel.tsx` (2)
- `frontend/src/components/analytics/adminPage/VoiceRepDetailDialog.tsx` (2)
- `frontend/src/components/analytics/analyticsUi.tsx` (2)
- `frontend/src/components/company-dna/AddContentModal.tsx` (2)
- `frontend/src/components/cosmos/CosmosFlowBoundary.module.css` (2)
- `frontend/src/components/integrations/IntegrationCard.module.css` (2)
- `frontend/src/components/library/DnaHeaderOngoingKpis.tsx` (2)
- `frontend/src/components/library/LibraryCourseDetailAdminClient.tsx` (2)
- `frontend/src/components/library/LibraryScenarioCreateClient.tsx` (2)
- `frontend/src/components/library/ModuleCreatePageClient.tsx` (2)
- `frontend/src/components/library/module-create/ProgramOutlineOverviewCard.tsx` (2)
- `frontend/src/components/nav/ProductPlatformMockup.tsx` (2)
- `frontend/src/components/sections/Hero.module.css` (2)
- `frontend/src/components/sections/Journey.module.css` (2)
- `frontend/src/components/sections/PricingClose.tsx` (2)
- `frontend/src/components/training/practiceAnalysisShared.tsx` (2)
- `frontend/src/components/ui/PageHeader.tsx` (2)
- `frontend/src/components/ui/course-design-cards.tsx` (2)
- `frontend/src/components/ui/hero-section-nexus.tsx` (2)
- `frontend/src/components/ui/horizontal-bar-big.tsx` (2)
- `frontend/src/components/ui/mini-chart.tsx` (2)
- `frontend/src/components/ui/notifications-menu.tsx` (2)
- `frontend/src/components/ui/profile-card-testimonial-carousel.tsx` (2)
- `frontend/src/components/ui/salesnest-testimonial.tsx` (2)
- `frontend/src/components/workspace/CompanyDnaWalletCard.tsx` (2)
- `frontend/src/components/workspace/PulseIntelligence.tsx` (2)
- `frontend/src/components/workspace/WorkspaceDashboard.tsx` (2)
- `frontend/src/features/analytics/rep/RepPerformanceDateRangeControl.tsx` (2)
- `frontend/src/features/call-capture/components/AdminPostCallReview.tsx` (2)
- `frontend/src/features/call-capture/components/CallTranscriptPanel.tsx` (2)
- `frontend/src/features/crm/components/CRMConnectFlowModal.tsx` (2)
- `frontend/src/features/hatch-admin/components/ProgramSnapshotGrid.tsx` (2)
- `frontend/src/features/hatch-course-rooms/components/PipelineView.tsx` (2)
- `frontend/src/features/hatch-course-rooms/components/blocks/FlashcardCard.tsx` (2)
- `frontend/src/features/hatch-course-rooms/components/blocks/IntroBlockCard.tsx` (2)
- `frontend/src/features/hatch-course-rooms/components/blocks/ReadBlockCard.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/TrafficLightCheckpoint.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/CompleteScreen.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/IntroCard.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/MCQ.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ModuleAssessmentReport.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/NoteIcpVerify.tsx` (2)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/HowWouldYouSayCheckpoint.tsx` (2)
- `frontend/src/features/hatch-course/components/ConversationalWizard.tsx` (2)
- `frontend/src/features/home/repHomePageChrome.ts` (2)
- `frontend/src/features/invitations/components/TeamInviteModal.tsx` (2)
- `frontend/src/features/lesson-voice-sandbox/SandboxActionBar.tsx` (2)
- `frontend/src/features/lesson-voice-sandbox/checkpoints/TrafficLightCheckpoint.tsx` (2)
- `frontend/src/features/module-library/ModuleLibraryCreateModal.tsx` (2)
- `frontend/src/features/onboarding/CompanyDnaOnboardingWizard.tsx` (2)
- `frontend/src/features/onboarding/TeamOnboardingWelcomeStep.tsx` (2)
- `frontend/src/features/onboarding/company-dna-create/CompanySourcesPanel.tsx` (2)
- `frontend/src/features/owner-portfolio/OwnerPageHeader.tsx` (2)
- `frontend/src/features/owner-portfolio/benchmarking/StoreVsStoreTab.tsx` (2)
- `frontend/src/features/owner-portfolio/branch-picker/BranchCatalogTable.tsx` (2)
- `frontend/src/features/owner-portfolio/briefing/actions/ActionItemCard.tsx` (2)
- `frontend/src/features/owner-portfolio/training-dna/objections/ObjectionBankTab.tsx` (2)
- `frontend/src/features/platform-ops/command-center/AlertsDrawer.tsx` (2)
- `frontend/src/features/platform-ops/command-center/CommandCenterDashboard.tsx` (2)
- `frontend/src/features/platform-ops/command-center/WidgetCard.tsx` (2)
- `frontend/src/features/platform-ops/command-center/chrome.tsx` (2)
- `frontend/src/features/platform-ops/pages/InfraCostPage.tsx` (2)
- `frontend/src/features/platform-ops/pages/LeadsPage.tsx` (2)
- `frontend/src/features/playground/components/ScenarioCard.tsx` (2)
- `frontend/src/features/team/RepConnectReminderDialog.tsx` (2)
- `frontend/src/features/training/components/PracticeConversationTranscript.tsx` (2)
- `frontend/src/app/(shell)/(workspace)/analytics/skills/TeamSkillsAnalyticsView.tsx` (1)
- `frontend/src/app/(shell)/(workspace)/hatch/admin/course/edit/page.tsx` (1)
- `frontend/src/app/(shell)/(workspace)/hatch/learn/modules/[moduleId]/assessment/page.tsx` (1)
- `frontend/src/app/(shell)/notifications/page.tsx` (1)
- `frontend/src/app/(shell)/training/TrainingHomeClient.tsx` (1)
- `frontend/src/app/(shell)/training/[sessionId]/results/page.tsx` (1)
- `frontend/src/app/(shell)/training/[sessionId]/transcript/page.tsx` (1)
- `frontend/src/app/ai-practice/page.tsx` (1)
- `frontend/src/app/ai-practice/preparation/AIPracticePreparationClient.tsx` (1)
- `frontend/src/app/auth/required-password-change/page.tsx` (1)
- `frontend/src/app/daily-challenge/page.tsx` (1)
- `frontend/src/app/lp/product/[feature]/page.tsx` (1)
- `frontend/src/app/onboarding/components/OnboardingSkipControl.tsx` (1)
- `frontend/src/app/onboarding/components/PathSelector.tsx` (1)
- `frontend/src/components/Footer.module.css` (1)
- `frontend/src/components/analytics/AnalyticsDashboardPreview.tsx` (1)
- `frontend/src/components/analytics/AnalyticsScopePicker.tsx` (1)
- `frontend/src/components/analytics/LearningAnalyticsClient.tsx` (1)
- `frontend/src/components/analytics/ModulesCompletedDualLineChart.tsx` (1)
- `frontend/src/components/analytics/ProgramTrendExplorer.tsx` (1)
- `frontend/src/components/analytics/SkillRadar.tsx` (1)
- `frontend/src/components/analytics/adminPage/AdminAnalyticsPage.tsx` (1)
- `frontend/src/components/analytics/adminPage/CrmDnaEnrichmentPanel.tsx` (1)
- `frontend/src/components/analytics/adminPage/CrmFieldCoveragePanel.tsx` (1)
- `frontend/src/components/analytics/adminPage/DnaGapDetailDialog.tsx` (1)
- `frontend/src/components/analytics/adminPage/DnaReadinessBlockersPanel.tsx` (1)
- `frontend/src/components/analytics/adminPage/OnboardingDnaAnalyticsSection.tsx` (1)
- `frontend/src/components/analytics/adminPage/VoiceAssignmentCompliancePanel.tsx` (1)
- `frontend/src/components/analytics/adminPage/VoicePerformanceBoard.tsx` (1)
- `frontend/src/components/analytics/adminPage/VoicePracticeTrendChart.tsx` (1)
- `frontend/src/components/analytics/adminPage/VoiceRepCoachingQueuePanel.tsx` (1)
- `frontend/src/components/analytics/adminPage/VoiceSkillHeatmapPanel.tsx` (1)
- `frontend/src/components/analytics/manager/ManagerIndividualPanel.tsx` (1)
- `frontend/src/components/analytics/manager/ManagerStandupView.tsx` (1)
- `frontend/src/components/command/CommandPalette.tsx` (1)
- `frontend/src/components/company-dna/CompanyDnaHowItWorks.tsx` (1)
- `frontend/src/components/company-dna/CompanyDnaPageClient.tsx` (1)
- `frontend/src/components/company-dna/CompanyDnaWorkspaceIntegrations.tsx` (1)
- `frontend/src/components/company-dna/DnaMetricDetailDrawer.tsx` (1)
- `frontend/src/components/company-dna/dashboard/organisms/CompanyInfoDashboardCard.tsx` (1)
- `frontend/src/components/dashboard/DailyChallengePanel.tsx` (1)
- `frontend/src/components/gamification/ScoreDisplay.tsx` (1)
- `frontend/src/components/hatch/HatchPageHeader.tsx` (1)
- `frontend/src/components/hatch/hatchUiTokens.ts` (1)
- `frontend/src/components/integrations/ActivityLog.module.css` (1)
- `frontend/src/components/integrations/ComingSoonCard.module.css` (1)
- `frontend/src/components/integrations/MetricStrip.tsx` (1)
- `frontend/src/components/integrations/ValuePropBanner.module.css` (1)
- `frontend/src/components/integrations/WorkspaceSyncResultModal.tsx` (1)
- `frontend/src/components/lab/LabHeader.tsx` (1)
- `frontend/src/components/layout/RepPageHeader.tsx` (1)
- `frontend/src/components/legal/LegalDocumentModal.tsx` (1)
- `frontend/src/components/library/LibraryCourseDetailRepClient.tsx` (1)
- `frontend/src/components/library/LibraryCourseGridCard.tsx` (1)
- `frontend/src/components/library/LibraryCourseListToolbar.tsx` (1)
- `frontend/src/components/library/LibraryLessonDetailClient.tsx` (1)
- `frontend/src/components/library/ModuleCard.tsx` (1)
- `frontend/src/components/library/NewModuleMethodModal.tsx` (1)
- `frontend/src/components/library/TracksSection.tsx` (1)
- `frontend/src/components/library/module-create/LibraryHatchCourseJobReviewPanel.tsx` (1)
- `frontend/src/components/library/module-create/ProgramOutlineEditModal.tsx` (1)
- `frontend/src/components/library/module-create/dnaCreateModuleSpec.tsx` (1)
- `frontend/src/components/nav/LandingNav.tsx` (1)
- `frontend/src/components/post-call/post-call.css` (1)
- `frontend/src/components/sections/CtaBlock.tsx` (1)
- `frontend/src/components/sections/Features.module.css` (1)
- `frontend/src/components/sections/Features.tsx` (1)
- `frontend/src/components/sections/Journey.tsx` (1)
- `frontend/src/components/sections/PainPoints.tsx` (1)
- `frontend/src/components/sections/StatsTicker.tsx` (1)
- `frontend/src/components/sections/TestimonialsSection.tsx` (1)
- `frontend/src/components/session/FrustrationMeter.tsx` (1)
- `frontend/src/components/sessions/SessionRow.tsx` (1)
- `frontend/src/components/settings/AssistantSection.tsx` (1)
- `frontend/src/components/settings/SettingsMenuPanel.tsx` (1)
- `frontend/src/components/training/CoachingMetricDetailDrawer.tsx` (1)
- `frontend/src/components/training/PracticeTranscriptReplay.tsx` (1)
- `frontend/src/components/training/SessionTranscriptView.tsx` (1)
- `frontend/src/components/training/TranscriptMessagePanel.tsx` (1)
- `frontend/src/components/ui/animated-table.tsx` (1)
- `frontend/src/components/ui/auth-login-left-3d.tsx` (1)
- `frontend/src/components/ui/auth-page.tsx` (1)
- `frontend/src/components/ui/card-12.tsx` (1)
- `frontend/src/components/ui/command.tsx` (1)
- `frontend/src/components/ui/freelancer-profile-card.tsx` (1)
- `frontend/src/components/ui/full-screen-scroll-fx.tsx` (1)
- `frontend/src/components/ui/hero-4.tsx` (1)
- `frontend/src/components/ui/how-it-works.tsx` (1)
- `frontend/src/components/ui/onboarding-multi-select-options.tsx` (1)
- `frontend/src/components/ui/parallax-text-scroll.tsx` (1)
- `frontend/src/components/ui/pricing-cards.tsx` (1)
- `frontend/src/components/ui/route-morph-loading.tsx` (1)
- `frontend/src/components/ui/section-label.tsx` (1)
- `frontend/src/components/ui/social-links.tsx` (1)
- `frontend/src/components/workspace/CompanyDNACard.tsx` (1)
- `frontend/src/components/workspace/KPICards.tsx` (1)
- `frontend/src/components/workspace/RepCompletion.tsx` (1)
- `frontend/src/components/workspace/SkillRadar.tsx` (1)
- `frontend/src/components/workspace/WorkspaceActivityCoaching.tsx` (1)
- `frontend/src/components/workspace/WorkspaceAttentionPanel.tsx` (1)
- `frontend/src/components/workspace/WorkspaceKpiChartsRow.tsx` (1)
- `frontend/src/components/workspace/WorkspaceLeaderboard.tsx` (1)
- `frontend/src/components/workspace/WorkspaceModuleThroughputSection.tsx` (1)
- `frontend/src/components/workspace/WorkspacePageHeader.tsx` (1)
- `frontend/src/components/workspace/WorkspaceSkillMixDonutCard.tsx` (1)
- `frontend/src/features/analytics/rep/RepLiveCoachStrip.tsx` (1)
- `frontend/src/features/analytics/rep/RepSkillBreakdownCards.tsx` (1)
- `frontend/src/features/analytics/rep/repAnalyticsUi.ts` (1)
- `frontend/src/features/app-tour/AppTourOverlay.tsx` (1)
- `frontend/src/features/call-capture/components/UpcomingMeetingsPanel.tsx` (1)
- `frontend/src/features/hatch-admin/components/ChecklistItem.tsx` (1)
- `frontend/src/features/hatch-admin/components/OnboardingVelocityChart.tsx` (1)
- `frontend/src/features/hatch-admin/components/QuickCourseCreate.tsx` (1)
- `frontend/src/features/hatch-admin/components/RepDetailProgress.tsx` (1)
- `frontend/src/features/hatch-admin/components/overview/HatchCohortOverviewCard.tsx` (1)
- `frontend/src/features/hatch-admin/components/overview/HatchScoreDistributionCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/ApplyModulePracticeGate.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/blocks/InteractiveCallBlockCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/blocks/KeyTakeawayCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/blocks/PhrasePickerCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/blocks/QuickAnswerCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/components/blocks/QuizBlockCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/PendingLessonGenerateCard.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/CheckpointQuestionPlayer.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/CheckpointShell.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/KnowledgeCheckScreenView.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/PostReadCheckPopup.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/checkpoints/PredictThenRevealCheckpoint.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/components/SayThisNotThat.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/interactions/BattlecardDeck.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/interactions/BattlecardPrompt.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/interactions/FlipCardStack.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ActivityMissingContent.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ModuleOverviewBriefing.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SignalWireDecoder.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/StandardReadLesson.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/StaticReadLesson.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/TutorChat.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/TutorWelcome.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/sectionTypeLabel.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/RateYourGutCheckpoint.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/SpotTheShiftCheckpoint.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/WhatsNextCheckpoint.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/coach/CoachApplyCheck.tsx` (1)
- `frontend/src/features/hatch-course-rooms/screenFlow/tutorShell/coach/CoachSettingsPopover.tsx` (1)
- `frontend/src/features/hatch-course/components/AddLessonPopover.tsx` (1)
- `frontend/src/features/hatch-course/components/AdminPipelineView.tsx` (1)
- `frontend/src/features/hatch-course/components/CallBlockEditor.tsx` (1)
- `frontend/src/features/hatch-course/components/CoursePublishModal.tsx` (1)
- `frontend/src/features/hatch-course/components/CourseScaffoldingPreview.tsx` (1)
- `frontend/src/features/hatch-course/components/ModuleAiChat.tsx` (1)
- `frontend/src/features/hatch-course/components/StepTypePill.tsx` (1)
- `frontend/src/features/hatch-course/components/adminEditorStyles.ts` (1)
- `frontend/src/features/hatch-course/components/conversation/CreationProgress.tsx` (1)
- `frontend/src/features/hatch-learning/components/InlineCallBlock.tsx` (1)
- `frontend/src/features/hatch-learning/components/SalesModuleCardsGrid.tsx` (1)
- `frontend/src/features/hatch-placement/components/PlacementCallUI.tsx` (1)
- `frontend/src/features/hatch-placement/components/PlacementQuiz.tsx` (1)
- `frontend/src/features/hatch-setup/components/ChapterLabel.tsx` (1)
- `frontend/src/features/hatch-setup/components/DnaFormSections.tsx` (1)
- `frontend/src/features/hatch-setup/components/DnaSectionNav.tsx` (1)
- `frontend/src/features/hatch-setup/components/SetupAiCoachBanner.tsx` (1)
- `frontend/src/features/hatch-setup/components/TimelineProgress.tsx` (1)
- `frontend/src/features/home/RepHomeCourseMapRow.tsx` (1)
- `frontend/src/features/home/RepHomeProgramsPage.tsx` (1)
- `frontend/src/features/home/StreakAtRiskReminder.tsx` (1)
- `frontend/src/features/invitations/components/InviteAcceptBeforeLoginScreen.tsx` (1)
- `frontend/src/features/invitations/components/InviteEmailForm.tsx` (1)
- `frontend/src/features/invitations/components/TeamInvitesWorkspace.tsx` (1)
- `frontend/src/features/invitations/components/workspace/TeamInviteActivityPanel.tsx` (1)
- `frontend/src/features/lesson-blocks/components/SectionSeparator.tsx` (1)
- `frontend/src/features/lesson-voice-sandbox/SandboxSettingsPopover.tsx` (1)
- `frontend/src/features/lesson-voice-sandbox/SandboxTutorReadShell.tsx` (1)
- `frontend/src/features/lesson-voice-sandbox/checkpoints/SandboxCheckpointShell.tsx` (1)
- `frontend/src/features/lesson-voice-sandbox/sandboxLayout.module.css` (1)
- `frontend/src/features/onboarding/IndividualOnboardingFlow.tsx` (1)
- `frontend/src/features/onboarding/OnboardingCoachInsightsPanel.tsx` (1)
- `frontend/src/features/onboarding/OnboardingDnaProgressPanel.tsx` (1)
- `frontend/src/features/onboarding/OnboardingInteractiveGapList.tsx` (1)
- `frontend/src/features/onboarding/OnboardingSection.tsx` (1)
- `frontend/src/features/onboarding/OwnerOnboardingFlow.tsx` (1)
- `frontend/src/features/onboarding/TeamOnboardingIntegrationsStep.tsx` (1)
- `frontend/src/features/onboarding/TeamOnboardingLegalStep.tsx` (1)
- `frontend/src/features/onboarding/TeamOnboardingProcessingStep.tsx` (1)
- `frontend/src/features/onboarding/TeamOnboardingSuccessStep.tsx` (1)
- `frontend/src/features/onboarding/TeamSalesProcessStep.tsx` (1)
- `frontend/src/features/owner-portfolio/FingerprintIntelPanel.tsx` (1)
- `frontend/src/features/owner-portfolio/OwnerKpiBreakdownDrawer.tsx` (1)
- `frontend/src/features/owner-portfolio/OwnerManagersPage.tsx` (1)
- `frontend/src/features/owner-portfolio/benchmarking/PeerBenchmarkTab.tsx` (1)
- `frontend/src/features/owner-portfolio/branch-picker/BranchFilterRail.tsx` (1)
- `frontend/src/features/owner-portfolio/branch-picker/BranchInsightPanel.tsx` (1)
- `frontend/src/features/owner-portfolio/branch/OwnerBranchGate.tsx` (1)
- `frontend/src/features/owner-portfolio/briefing/digest/WeeklyDigestTab.tsx` (1)
- `frontend/src/features/owner-portfolio/coaching-actions/WhatIfSimulatorTab.tsx` (1)
- `frontend/src/features/owner-portfolio/leaderboards/BranchesLeaderboardTab.tsx` (1)
- `frontend/src/features/owner-portfolio/overview/KpiBreakdownDrawer.tsx` (1)
- `frontend/src/features/owner-portfolio/overview/PortfolioTrendTab.tsx` (1)
- `frontend/src/features/owner-portfolio/people-readiness/BenchStrengthTab.tsx` (1)
- `frontend/src/features/owner-portfolio/people-readiness/ConfidenceCompetenceGapTab.tsx` (1)
- `frontend/src/features/owner-portfolio/people-readiness/CoverageMapPanel.tsx` (1)
- `frontend/src/features/owner-portfolio/people-readiness/RepReadinessDistributionTab.tsx` (1)
- `frontend/src/features/owner-portfolio/settings-admin/notifications/NotificationsTab.tsx` (1)
- `frontend/src/features/owner-portfolio/settings-admin/shared.tsx` (1)
- `frontend/src/features/platform-ops/command-center/KpiStrip.tsx` (1)
- `frontend/src/features/platform-ops/command-center/charts.tsx` (1)
- `frontend/src/features/platform-ops/components/OpsQueryState.tsx` (1)
- `frontend/src/features/platform-ops/pages/EngagementPage.tsx` (1)
- `frontend/src/features/platform-ops/pages/GenerationPage.tsx` (1)
- `frontend/src/features/platform-ops/pages/MeteringPage.tsx` (1)
- `frontend/src/features/platform-ops/pages/ReliabilityPage.tsx` (1)
- `frontend/src/features/platform-ops/pages/SupportPage.tsx` (1)
- `frontend/src/features/team/TeamMemberCrudDialogs.tsx` (1)
- `frontend/src/features/team/TeamTablePanel.tsx` (1)
- `frontend/src/features/training/components/AdminAssignScenarioDialog.tsx` (1)
- `frontend/src/features/training/components/MicPermissionPrompt.tsx` (1)
- `frontend/src/features/voice/components/MeetStyleCallSurface.tsx` (1)
- `frontend/src/styles/components.css` (1)
- `frontend/src/styles/obsidian-cosmos.css` (1)

## Review: sizes left off the scale

These pixel sizes are below 10px or above the 40px hero cap, so they were not remapped.

- `frontend/src/app/(shell)/(workspace)/hatch/admin/training-structure/page.tsx:230` — 9px
- `frontend/src/app/(shell)/(workspace)/hatch/admin/company-dna/CompanyDnaPageClient.tsx:441` — 9px
- `frontend/src/app/(shell)/(workspace)/hatch/admin/company-dna/CompanyDnaPageClient.tsx:445` — 9px
- `frontend/src/app/(shell)/(workspace)/hatch/admin/company-dna/CompanyDnaPageClient.tsx:508` — 9px
- `frontend/src/app/(shell)/(workspace)/analytics/skills/PersonalSkillsAnalyticsView.tsx:177` — 9px
- `frontend/src/app/(shell)/(workspace)/analytics/skills/PersonalSkillsAnalyticsView.tsx:213` — 9px
- `frontend/src/app/(shell)/(workspace)/analytics/skills/PersonalSkillsAnalyticsView.tsx:485` — 9px
- `frontend/src/app/(shell)/settings/page.tsx:1041` — 9px
- `frontend/src/app/reports/weekly/page.tsx:364` — 9px
- `frontend/src/app/reports/weekly/page.tsx:381` — 9px
- `frontend/src/app/reports/weekly/page.tsx:397` — 9px
- `frontend/src/features/owner-portfolio/FingerprintIntelPanel.tsx:293` — 9px
- `frontend/src/features/owner-portfolio/people-readiness/peopleUi.tsx:117` — 9.5px
- `frontend/src/features/owner-portfolio/people-readiness/peopleUi.tsx:130` — 9.5px
- `frontend/src/features/hatch-learning/components/SalesModuleCardsGrid.tsx:233` — 9px
- `frontend/src/features/platform-ops/command-center/AlertsDrawer.tsx:31` — 9px
- `frontend/src/features/training/TrainingPracticeHistoryClient.tsx:737` — 9.5px
- `frontend/src/features/call-capture/components/RepPostCallReview.tsx:521` — 9px
- `frontend/src/features/call-capture/components/postCallReviewTabs.tsx:313` — 9px
- `frontend/src/features/call-capture/components/postCallReviewTabs.tsx:319` — 9px
- `frontend/src/features/call-capture/components/AdminPostCallReview.tsx:427` — 9px
- `frontend/src/features/call-capture/components/AdminPostCallReview.tsx:487` — 9px
- `frontend/src/features/call-capture/components/AdminPostCallReview.tsx:507` — 9px
- `frontend/src/features/team/TeamTabContent.tsx:921` — 9px
- `frontend/src/features/hatch-admin/components/ChecklistItem.tsx:75` — 9px
- `frontend/src/features/hatch-admin/components/HatchAdminTrainingPaths.tsx:166` — 9px
- `frontend/src/features/module-library/ModuleLibraryExperience.tsx:191` — 7px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCallLive.tsx:332` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCallLive.tsx:341` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCallLive.tsx:355` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCall.tsx:242` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCall.tsx:247` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaCall.tsx:258` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SituationBrief.tsx:164` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SituationBrief.tsx:211` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/SituationBrief.tsx:223` — 9px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ModuleOverviewBriefing.tsx:192` — 44, 52px
- `frontend/src/features/hatch-course-rooms/screenFlow/screens/ArenaMentor.tsx:246` — 9px
- `frontend/src/features/hatch-course-rooms/components/PipelineView.tsx:205` — 9px
- `frontend/src/features/hatch-course-rooms/components/PipelineView.tsx:232` — 9px
- `frontend/src/features/onboarding/company-dna-create/CompanyDnaCreateScreen.tsx:165` — 9px
- `frontend/src/features/onboarding/company-dna-create/CompanyDnaCreateScreen.tsx:222` — 9px
- `frontend/src/features/onboarding/company-dna-create/CompanyDnaCreateScreen.tsx:1378` — 9px
- `frontend/src/components/ui/server-management-table.tsx:617` — 9px
- `frontend/src/components/ui/server-management-table.tsx:646` — 9px
- `frontend/src/components/ui/server-management-table.tsx:705` — 9px
- `frontend/src/components/ui/program-cohort-cards.tsx:154` — 9px
- `frontend/src/components/settings/SettingsMenuPanel.tsx:145` — 9px
- `frontend/src/components/confidence/CCSDashboardWidget.tsx:241` — 9px
- `frontend/src/components/layout/SidebarRepProgress.tsx:47` — 9px
- `frontend/src/components/training/PerformanceWebDetail.tsx:267` — 9px
- `frontend/src/components/training/PerformanceWebDetail.tsx:271` — 9px
- `frontend/src/components/workspace/CompanyDnaWalletCard.tsx:172` — 42, 48px
- `frontend/src/components/workspace/WorkspaceLeaderboard.tsx:88` — 9px
- `frontend/src/components/workspace/RepCompletion.tsx:49` — 8px
- `frontend/src/components/lab/CreateModuleModal.tsx:283` — 9px
- `frontend/src/components/library/ModuleCard.tsx:157` — 9px
- `frontend/src/components/nav/ProductPlatformMockup.tsx:57` — 9px
- `frontend/src/components/nav/ProductPlatformMockup.tsx:82` — 8px
- `frontend/src/components/nav/ProductPlatformMockup.tsx:89` — 8px
- `frontend/src/components/nav/ProductPlatformMockup.tsx:95` — 9px
- `frontend/src/components/company-dna/CompanyDnaDashboardOverview.tsx:84` — 9px
- `frontend/src/components/analytics/WeeklyIntelligencePanel.tsx:771` — 9px
- `frontend/src/components/analytics/adminPage/CrmFieldCoveragePanel.tsx:120` — 9px
- `frontend/src/components/analytics/adminPage/VoiceAssignmentCompliancePanel.tsx:129` — 9px
- `frontend/src/components/analytics/adminPage/CrmSyncHealthPanel.tsx:130` — 9px
- `frontend/src/components/analytics/adminPage/CoursesLessonHealthPanel.tsx:135` — 9px
- `frontend/src/components/session/LiveEmotionPanel.tsx:112` — 9px
- `frontend/src/components/session/LiveEmotionPanel.tsx:133` — 9px
- `frontend/src/components/session/LiveEmotionPanel.tsx:232` — 9px
- `frontend/src/components/session/FrustrationMeter.tsx:38` — 9px
- `frontend/src/components/session/FrustrationMeter.tsx:43` — 9px
