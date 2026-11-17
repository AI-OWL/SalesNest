const PEOPLE_SECTIONS: Record<string, string> = {
  distribution: 'Rep Readiness',
  bench: 'Bench Strength',
  ramp: 'New Hire Ramp',
  turnover: 'Turnover Risk',
  confidence: 'Confidence Gap',
  performance: 'Performance Trends',
};

const COACHING_SECTIONS: Record<string, string> = {
  managers: 'Manager Engagement',
  interventions: 'Suggested Interventions',
  'what-if': 'What If Simulator',
};

const BENCHMARK_SECTIONS: Record<string, string> = {
  stores: 'Store vs Store',
  peers: 'Peer Benchmark',
  playbooks: 'Best Practice Playbooks',
};

const BRIEFING_SECTIONS: Record<string, string> = {
  digest: 'Weekly Digest',
  actions: 'Action Items',
  history: 'Alerts History',
};

const DNA_SECTIONS: Record<string, string> = {
  dna: 'Company Information Manager',
  modules: 'Hatch Module Library',
  objections: 'Objection Bank',
};

/** Human label for the owner surface currently on screen (page + optional ?section=). */
export function ownerSurfaceLabel(pathname: string, section: string | null): string {
  const path = pathname.split('?')[0] ?? pathname;

  if (path.startsWith('/owner/analytics')) {
    return 'Portfolio analytics';
  }
  if (path.startsWith('/owner/people')) {
    return PEOPLE_SECTIONS[section ?? 'distribution'] ?? 'People Readiness';
  }
  if (path.startsWith('/owner/coaching')) {
    return COACHING_SECTIONS[section ?? 'managers'] ?? 'Coaching & Actions';
  }
  if (path.startsWith('/owner/benchmarking')) {
    return BENCHMARK_SECTIONS[section ?? 'stores'] ?? 'Benchmarking';
  }
  if (path.startsWith('/owner/briefing')) {
    return BRIEFING_SECTIONS[section ?? 'digest'] ?? 'Agent Briefing';
  }
  if (path.startsWith('/owner/training')) {
    return 'Training & content';
  }
  if (path.startsWith('/owner/training-dna')) {
    return DNA_SECTIONS[section ?? 'dna'] ?? 'Training & DNA';
  }
  if (path.startsWith('/owner/cost-analysis')) return 'Cost Analysis';
  if (path.startsWith('/billing')) return 'Billing';
  if (path.startsWith('/owner/managers')) return 'Team & Managers';
  if (path.startsWith('/owner/locations')) return 'Branches';
  if (path === '/owner' || path === '/owner/') return 'Portfolio Health';
  if (path.startsWith('/settings')) return 'Settings';
  return 'this page';
}
