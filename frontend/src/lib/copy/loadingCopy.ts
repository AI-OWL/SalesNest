export type LoadingContext =
  | 'home'
  | 'programs'
  | 'training'
  | 'profile'
  | 'leaderboard'
  | 'analytics'
  | 'generic';

const LOADING_LINES: Record<LoadingContext, string[]> = {
  home: [
    'Warming up your home base…',
    'Pulling your latest wins and streaks…',
    'Almost there. Good things take a second.',
  ],
  programs: [
    'Rounding up your courses…',
    'Checking which modules are unlocked…',
    'Dusting off your learning path…',
  ],
  training: [
    'Loading your practice playground…',
    'Finding scenarios worth your time…',
    'Sharpening the training hub…',
  ],
  profile: [
    'Loading your profile…',
    'Fetching your badges and stats…',
  ],
  leaderboard: [
    'Loading the scoreboard…',
    'Seeing who is on top this week…',
  ],
  analytics: [
    'Crunching your numbers…',
    'Building your skill snapshot…',
  ],
  generic: [
    'Hang tight. We are almost there…',
    'Loading your page…',
    'Just a moment…',
  ],
};

export function loadingLinesFor(context: LoadingContext): string[] {
  return LOADING_LINES[context] ?? LOADING_LINES.generic;
}

export function loadingHintFor(context: LoadingContext): string {
  switch (context) {
    case 'programs':
      return 'Your enrolled courses will pop in right here.';
    case 'training':
      return 'Scenarios and personas are on the way.';
    case 'analytics':
      return 'Charts and KPIs load in a beat.';
    default:
      return 'This usually takes a second or two.';
  }
}
