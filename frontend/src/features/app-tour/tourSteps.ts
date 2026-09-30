import type { AppTourKind, AppTourStep } from './types';

const SALESREP_STEPS: AppTourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to SalesNest',
    body: 'A quick walkthrough of where to learn, practice, and track progress. Takes about a minute. Replay anytime from Settings → Help.',
    placement: 'center',
  },
  {
    id: 'home',
    target: 'nav-home',
    title: 'Your home base',
    body: 'Start here each day. See what to practice next, streaks, and picks up where you left off.',
    placement: 'right',
  },
  {
    id: 'courses',
    target: 'nav-courses',
    title: 'Courses & modules',
    body: 'Your assigned Hatch programs live here. Work through lessons, quizzes, and voice certifications module by module.',
    placement: 'right',
  },
  {
    id: 'analytics',
    target: 'nav-analytics',
    title: 'Your analytics',
    body: 'Review scores, call debriefs, and skill trends so you know what to sharpen before the next live conversation.',
    placement: 'right',
  },
  {
    id: 'leaderboard',
    target: 'nav-leaderboard',
    title: 'Leaderboard',
    body: 'See how you stack up with teammates. Friendly competition helps keep practice consistent.',
    placement: 'right',
  },
  {
    id: 'notifications',
    target: 'nav-notifications',
    title: 'Notifications',
    body: 'Assignments, reminders, and team updates land here so nothing slips through the cracks.',
    placement: 'right',
  },
  {
    id: 'settings',
    target: 'nav-settings',
    title: 'Settings & help',
    body: 'Update profile, appearance, and privacy. Under Help you can contact support or restart this tour.',
    placement: 'right',
  },
  {
    id: 'chrome',
    target: 'global-chrome',
    title: 'Quick access',
    body: 'Notifications, theme, settings, and sign out sit right under your streak — always one click away.',
    placement: 'right',
  },
  {
    id: 'finish',
    title: "You're set",
    body: 'Open Courses when you are ready to practice. Replay this tour anytime from Settings → Help → Product tour.',
    placement: 'center',
  },
];

const ADMIN_STEPS: AppTourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to SalesNest',
    body: 'A quick tour of the workspace for admins and managers. Build training, monitor the team, and keep Company Information current.',
    placement: 'center',
  },
  {
    id: 'workspace',
    target: 'nav-home',
    title: 'Workspace',
    body: 'Your command center for onboarding progress, team pulse, and shortcuts to what needs attention today.',
    placement: 'right',
  },
  {
    id: 'new-course',
    target: 'nav-new-course',
    title: 'Create lessons',
    body: 'Spin up a new Hatch program or library lesson. Content is grounded in your Company Information and rep ready out of the box.',
    placement: 'right',
  },
  {
    id: 'analytics',
    target: 'nav-analytics',
    title: 'Analytics',
    body: 'Team wide performance, module completion, and coaching signals. Drill into reps or teams from here.',
    placement: 'right',
  },
  {
    id: 'team',
    target: 'nav-team',
    title: 'Team',
    body: 'Roster, invites, session history, and manager tools to see who needs a nudge or a win to celebrate.',
    placement: 'right',
  },
  {
    id: 'company-dna',
    target: 'nav-company-dna',
    title: 'Company Information',
    body: 'Your products and services, ideal prospects, objections, and talk tracks. Hatch uses this for lessons and practice scenarios.',
    placement: 'right',
  },
  {
    id: 'library',
    target: 'nav-library',
    title: 'Module library',
    body: 'Browse, edit, and publish training modules. Preview what reps see before you assign programs.',
    placement: 'right',
  },
  {
    id: 'integrations',
    target: 'nav-integrations',
    title: 'Integrations',
    body: 'Connect your CRM, Drive, and other tools so deal notes and files stay up to date.',
    placement: 'right',
  },
  {
    id: 'notifications',
    target: 'nav-notifications',
    title: 'Notifications',
    body: 'Alerts for new reps, completed training, and updates worth acting on.',
    placement: 'right',
  },
  {
    id: 'settings',
    target: 'nav-settings',
    title: 'Settings & help',
    body: 'Billing, appearance, team admin, and Help, including restarting this product tour.',
    placement: 'right',
  },
  {
    id: 'chrome',
    target: 'global-chrome',
    title: 'Quick access',
    body: 'Notifications, theme, settings, and sign out live at the bottom of the sidebar — always one click away.',
    placement: 'right',
  },
  {
    id: 'finish',
    title: "You're set",
    body: 'Start with Company Information or Library when building programs. Replay this tour from Settings → Help anytime.',
    placement: 'center',
  },
];

export function stepsForTourKind(kind: AppTourKind): AppTourStep[] {
  return kind === 'salesrep' ? SALESREP_STEPS : ADMIN_STEPS;
}

/** Map sidebar hrefs to stable tour target ids. */
export function tourIdForNavItem(href: string, label: string): string | undefined {
  if (href === '/home' || href === '/workspace' || href === '/dashboard') return 'nav-home';
  if (href === '/home/programs') return 'nav-courses';
  if (href === '/hatch/learn/analytics' || href === '/analytics') return 'nav-analytics';
  if (href === '/hatch/learn/leaderboard') return 'nav-leaderboard';
  if (href === '/team') return 'nav-team';
  if (href === '/companydna' || href === '/company-dna') return 'nav-company-dna';
  if (href === '/library') return 'nav-library';
  if (href === '/library/create') return 'nav-new-course';
  if (href === '/settings/integrations') return 'nav-integrations';
  if (href === '/notifications') return 'nav-notifications';
  if (href === '/settings') return 'nav-settings';
  if (label === 'New lesson') return 'nav new course';
  return undefined;
}
