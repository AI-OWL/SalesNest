'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, Dna, Plus, Target } from 'lucide-react';
import { libraryGetModules, libraryGetTracks } from '@/lib/library/libraryMockStore';
import { LibraryPageGate } from '@/components/library/LibraryPageGate';
import { TrainingDna } from '@/features/owner-portfolio/training-dna';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import {
  normalizeOwnerTrainingArea,
  OWNER_TRAINING_AREAS,
  type OwnerTrainingArea,
} from '@/lib/owner/ownerTrainingUrlState';
import { cn } from '@/lib/utils';

const CompanyDnaPageClient = dynamic(
  () =>
    import('@/components/company-dna/CompanyDnaPageClient').then((m) => m.CompanyDnaPageClient),
  { loading: () => <OwnerTrainingPanelLoading label="Company information" /> },
);

const AREA_SUBTITLES: Record<OwnerTrainingArea, string> = {
  dna: 'Edit sources and profile fields once. Admins and reps train on the same live DNA.',
  courses: 'Every course and module your group has built, published, or drafted.',
  portfolio: 'See module adoption and how each store aligns to master DNA.',
};

const AREA_ICONS = {
  dna: Dna,
  courses: BookOpen,
  portfolio: Target,
} as const;

function OwnerTrainingPanelLoading({ label }: { label: string }) {
  return (
    <p className="py-12 text-center text-sn-sm text-[color:var(--t2)]" role="status">
      Loading {label}…
    </p>
  );
}

function OwnerTrainingAreaPanel({
  areaId,
  active,
  children,
}: {
  areaId: OwnerTrainingArea;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div id={`owner-training-area-${areaId}`} hidden={!active} className={cn(!active && 'hidden')}>
      {children}
    </div>
  );
}

export function OwnerTrainingContentPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const area = useMemo(
    () => normalizeOwnerTrainingArea(searchParams.get('area')),
    [searchParams],
  );
  const [mounted, setMounted] = useState<Record<OwnerTrainingArea, boolean>>({
    dna: area === 'dna',
    courses: area === 'courses',
    portfolio: area === 'portfolio',
  });

  const replaceArea = useCallback(
    (next: OwnerTrainingArea) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('area', next);
      if (next !== 'portfolio') params.delete('view');
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    if (searchParams.get('area')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('area', area);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- normalize bare URL once
  }, [searchParams]);

  useEffect(() => {
    setMounted((prev) => (prev[area] ? prev : { ...prev, [area]: true }));
  }, [area]);

  const topTabs = useMemo(
    () =>
      OWNER_TRAINING_AREAS.map((t) => ({
        ...t,
        icon: AREA_ICONS[t.id],
      })),
    [],
  );

  const openDnaEditor = useCallback(() => replaceArea('dna'), [replaceArea]);
  const openCourseLibrary = useCallback(() => replaceArea('courses'), [replaceArea]);

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Training"
        title="Training & content"
        subtitle={AREA_SUBTITLES[area]}
        action={
          area === 'courses' ? (
            <button
              type="button"
              className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-2')}
              onClick={() => router.push('/library/create')}
            >
              <Plus className="size-4" aria-hidden />
              New course
            </button>
          ) : undefined
        }
      />

      <PageSectionTabBar
        tabs={topTabs}
        active={area}
        onChange={replaceArea}
        ariaLabel="Training and content sections"
        className="mt-6 overflow-x-auto border-b border-[color:var(--line)]"
      />

      <div className="mt-6">
        {mounted.dna ? (
          <OwnerTrainingAreaPanel areaId="dna" active={area === 'dna'}>
            <CompanyDnaPageClient embedded />
          </OwnerTrainingAreaPanel>
        ) : null}

        {mounted.courses ? (
          <OwnerTrainingAreaPanel areaId="courses" active={area === 'courses'}>
            <LibraryPageGate
              embedded
              initialModules={libraryGetModules()}
              initialTracks={libraryGetTracks()}
              initialCourses={[]}
            />
          </OwnerTrainingAreaPanel>
        ) : null}

        {mounted.portfolio ? (
          <OwnerTrainingAreaPanel areaId="portfolio" active={area === 'portfolio'}>
            <TrainingDna
              embedded
              onOpenDnaEditor={openDnaEditor}
              onOpenCourseLibrary={openCourseLibrary}
            />
          </OwnerTrainingAreaPanel>
        ) : null}
      </div>
    </div>
  );
}