'use client';

import { useQuery } from '@tanstack/react-query';
import { PulsePanel } from '@/components/pulse/PulsePanel';
import { floorBrief } from '@/features/deal-feed/api';
import { PeopleSearch } from '@/features/deal-feed/components/PeopleSearch';
import { industryPulse, storePulse } from '@/features/pulse/api';
import { flockCopy } from '@/lib/wording/flock';

export function FloorRail() {
  const brief = useQuery({
    queryKey: ['flock', 'brief'],
    queryFn: floorBrief,
  });
  const market = useQuery({
    queryKey: ['pulse', 'industry'],
    queryFn: industryPulse,
  });
  const store = useQuery({
    queryKey: ['pulse', 'store'],
    queryFn: storePulse,
  });

  return (
    <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-4">
      <PeopleSearch />
      <PulsePanel
        title={flockCopy.industryTitle}
        subtitle={brief.data?.industry || undefined}
        items={market.data?.items ?? []}
        emptyStateCopy={market.isError ? flockCopy.loadError : flockCopy.briefIndustryEmpty}
        kind="market"
        loading={market.isLoading}
      />
      <PulsePanel
        title={flockCopy.companyTitle}
        subtitle={brief.data?.company_name || undefined}
        items={store.data?.items ?? []}
        emptyStateCopy={store.isError ? flockCopy.loadError : flockCopy.briefCompanyEmpty}
        kind="store"
        loading={store.isLoading}
      />
    </aside>
  );
}
