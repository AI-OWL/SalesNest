'use client';

import dynamic from 'next/dynamic';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { fetchLabPageData } from '@/lib/api/labFetch';
import type { LabPageData } from '@/lib/types/lab';
import { LabHeader, type LabModalEntry } from '@/components/lab/LabHeader';
import { StatusStrip } from '@/components/lab/StatusStrip';
import { CreationHub } from '@/components/lab/CreationHub';
import { CreateModuleModal } from '@/components/lab/CreateModuleModal';
import { LabTracksPanel } from '@/components/lab/LabTracksPanel';
import { LabPageSkeleton } from '@/components/lab/LabPageSkeleton';
import { useLabUiStore, type LabTopTab } from '@/store/labUiStore';
import { Button } from '@/components/ui/button';
import { SkRect } from '@/components/ui/SalesNestSkeleton';

function LabSectionPlaceholder({ minHeight }: { minHeight: string }) {
  return (
    <div
      className={`flex w-full flex-col gap-3 rounded-[13px] border border-border bg-card/30 p-4 sm:p-5 ${minHeight}`}
      aria-hidden
    >
      <SkRect width="38%" height={14} borderRadius={6} />
      <SkRect width="100%" height={10} borderRadius={4} />
      <SkRect width="72%" height={10} borderRadius={4} />
    </div>
  );
}

const ModuleLibrary = dynamic(
  () => import('@/components/lab/ModuleLibrary').then((m) => ({ default: m.ModuleLibrary })),
  {
    ssr: false,
    loading: () => <LabSectionPlaceholder minHeight="min-h-[280px]" />,
  },
);

const LabActivityFeed = dynamic(
  () => import('@/components/lab/LabActivityFeed').then((m) => ({ default: m.LabActivityFeed })),
  {
    ssr: false,
    loading: () => <LabSectionPlaceholder minHeight="min-h-[220px]" />,
  },
);

const AIRecommendations = dynamic(
  () => import('@/components/lab/AIRecommendations').then((m) => ({ default: m.AIRecommendations })),
  {
    ssr: false,
    loading: () => <LabSectionPlaceholder minHeight="min-h-[220px]" />,
  },
);

function LabQuerySync() {
  const searchParams = useSearchParams();
  const setTopTab = useLabUiStore((s) => s.setTopTab);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'drafts' || tab === 'tracks' || tab === 'modules') {
      setTopTab(tab as LabTopTab);
    }
  }, [searchParams, setTopTab]);

  return null;
}

export function LabPageClient() {
  const [data, setData] = useState<LabPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalEntry, setModalEntry] = useState<LabModalEntry>('default');
  const topTab = useLabUiStore((s) => s.topTab);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const r = await fetchLabPageData();
    setLoading(false);
    if (r.error) {
      setLoadError(r.error);
      setData(null);
      return;
    }
    setData(r.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <LabPageSkeleton />;
  }

  if (loadError || !data) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-16">
        <p className="text-sm text-destructive">{loadError || 'Unable to load The Lab.'}</p>
        <Button type="button" onClick={() => void load()}>
          Retry
        </Button>
      </div>
    );
  }

  const dnaReady = Boolean(data.workspace.dnaLastRefreshed);

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-10 pt-4 md:px-6">
      <Suspense fallback={null}>
        <LabQuerySync />
      </Suspense>

      <LabHeader
        stats={data.stats}
        workspace={data.workspace}
        onNewModule={(entry) => {
          setModalEntry(entry);
          setModalOpen(true);
        }}
      />

      <StatusStrip stats={data.stats} />

      <CreationHub
        dnaAvailable={dnaReady}
        onChoosePath={(entry) => {
          setModalEntry(entry);
          setModalOpen(true);
        }}
      />

      {topTab === 'tracks' ? (
        <LabTracksPanel modules={data.modules} />
      ) : (
        <Suspense fallback={<LabSectionPlaceholder minHeight="min-h-[280px]" />}>
          <ModuleLibrary modules={data.modules} />
        </Suspense>
      )}

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr]">
        <Suspense fallback={<LabSectionPlaceholder minHeight="min-h-[220px]" />}>
          <LabActivityFeed activity={data.recentActivity} />
        </Suspense>
        <Suspense fallback={<LabSectionPlaceholder minHeight="min-h-[220px]" />}>
          <AIRecommendations recommendations={data.recommendations} />
        </Suspense>
      </div>

      <CreateModuleModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        entry={modalEntry}
        onCreated={() => void load()}
      />
    </div>
  );
}
