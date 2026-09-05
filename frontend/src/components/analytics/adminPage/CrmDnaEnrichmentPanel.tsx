'use client';

import { Briefcase, HardDrive, Link2, MessageSquareWarning } from 'lucide-react';
import { AnalyticsCard, CardHeading, EmptyPanel } from '@/components/analytics/analyticsUi';
import type { CrmSyncSummary } from '@/lib/analytics/crmAnalyticsDerived';

function DnaStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-4 py-3">
      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        {label}
      </p>
      <p className="mt-1 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{hint}</p>
    </div>
  );
}

export function CrmDnaEnrichmentPanel({ summary }: { summary: CrmSyncSummary }) {
  const hasCrm = summary.connectedCrms > 0;
  const hasDna = summary.dealsInDna > 0 || summary.objectionsInDna > 0;

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="CRM → Company DNA"
        subtitle="Deals and objections pulled from HubSpot, Salesforce, or FUB into coaching context."
      />
      {!hasCrm ? (
        <EmptyPanel
          title="No CRM connected"
          hint="Connect a CRM to sync pipeline deals and objection patterns into Company DNA."
          minHeight={0}
        />
      ) : (
        <div className="mt-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <DnaStat
              label="Deals"
              value={summary.dealsInDna.toLocaleString()}
              hint="From last CRM sync"
            />
            <DnaStat
              label="Objections"
              value={summary.objectionsInDna.toLocaleString()}
              hint="Mapped to drills"
            />
          </div>
          <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 py-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {hasDna ? (
              <>
                <Briefcase className="mb-1 inline size-3.5 text-[color:var(--blue)]" aria-hidden />{' '}
                Pipeline stages and lost deal reasons feed onboarding and Hatch coaching. Run{' '}
                <strong className="font-semibold text-[color:var(--t1)]">Sync now</strong> on a CRM
                card to refresh.
              </>
            ) : (
              <>
                CRM is connected but Company DNA is empty. Run a deal sync from Settings →
                Integrations.
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-[color:var(--t2)]">
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="size-3.5" aria-hidden />
              {summary.connectedCrms} CRM{summary.connectedCrms === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="size-3.5" aria-hidden />
              {summary.connectedWorkspaces} workspace tool{summary.connectedWorkspaces === 1 ? '' : 's'}
            </span>
            {summary.syncErrors > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[color:var(--a)]">
                <MessageSquareWarning className="size-3.5" aria-hidden />
                {summary.syncErrors} sync error{summary.syncErrors === 1 ? '' : 's'}
              </span>
            ) : null}
          </div>
        </div>
      )}
    </AnalyticsCard>
  );
}
