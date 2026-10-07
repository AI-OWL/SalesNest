'use client';

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import { fetchCommandCenterOverview } from '@/features/platform-ops/api/services';
import { commandCenterOverviewQueryKey } from '@/features/platform-ops/api/queryDefaults';
import type { CommandCenterOverview, ZoneId } from '@/features/platform-ops/command-center/types';
import { ZONE_META } from '@/features/platform-ops/command-center/layout';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';
import { FilterBar, StatusStrip } from '@/features/platform-ops/command-center/chrome';
import { AlertsDrawer } from '@/features/platform-ops/command-center/AlertsDrawer';
import { KpiStrip, KpiStripSkeleton } from '@/features/platform-ops/command-center/KpiStrip';
import { WidgetCard, WidgetSkeleton } from '@/features/platform-ops/command-center/WidgetCard';
import {
  ComboBlock,
  DonutBlock,
  FunnelBlock,
  GroupedBarBlock,
  HeatmapGrid,
  HorizontalBars,
  ScatterBlock,
  StackedAreaBlock,
  StackedBarBlock,
} from '@/features/platform-ops/command-center/charts';
import { IncidentTimeline, LiveGauges } from '@/features/platform-ops/command-center/gauges';
import { DetailDrawer } from '@/features/platform-ops/command-center/DetailDrawer';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';

export function CommandCenterDashboard() {
  const range = useCommandCenterStore((s) => s.range);
  const roleView = useCommandCenterStore((s) => s.roleView);
  const widgetOrder = useCommandCenterStore((s) => s.widgetOrder);
  const density = useCommandCenterStore((s) => s.density);
  const setAlertsOpen = useCommandCenterStore((s) => s.setAlertsOpen);

  const query = useOpsQuery({
    queryKey: commandCenterOverviewQueryKey(range),
    queryFn: () => fetchCommandCenterOverview(range),
    refetchInterval: 120_000,
  });

  const data = query.data;
  const viewingAs = roleView === 'all' ? 'All roles' : roleView.toUpperCase();

  if (query.isLoading || !data) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-[color:var(--line)] px-5 py-5 sm:px-8">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            Platform ops
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Command Center
          </h1>
          <p className="mt-1 text-sm text-[color:var(--t2)]">Loading live platform metrics…</p>
        </div>
        <div className={cn('flex flex-1 flex-col space-y-4 px-5 py-6 sm:px-8', density === 'compact' && 'space-y-3')}>
          <div className="h-10 animate-pulse rounded-xl bg-[color:var(--s3)]" />
          <KpiStripSkeleton />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <WidgetSkeleton key={i} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <StatusStrip
        status={data.system_status}
        message={`${data.status_message} · ${data.unread_alert_count} unread alerts`}
        onOpenAlerts={() => setAlertsOpen(true)}
      />
      <div className="border-b border-[color:var(--line)] px-5 py-4 sm:px-8">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          Platform ops
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          Command Center
        </h1>
        <p className="mt-1 text-sm text-[color:var(--t2)]">
          {data.status_message} · Auto-refreshes every 30 seconds
        </p>
      </div>
      <FilterBar viewingAs={viewingAs} unread={data.unread_alert_count} />
      <div
        className={cn(
          'flex flex-1 flex-col space-y-4 px-5 py-6 sm:px-8',
          density === 'compact' && 'space-y-3',
        )}
      >
        <KpiStrip items={data.kpis} />
        <RecentNotificationsCard
          source="platform"
          className="h-full min-h-[280px] w-full max-w-2xl"
        />
        <ZoneBoard order={widgetOrder} data={data} />
      </div>
      <AlertsDrawer />
      <DetailDrawer />
    </div>
  );
}

function ZoneBoard({ order, data }: { order: ZoneId[]; data: CommandCenterOverview }) {
  const setWidgetOrder = useCommandCenterStore((s) => s.setWidgetOrder);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = order.indexOf(active.id as ZoneId);
    const newIndex = order.indexOf(over.id as ZoneId);
    if (oldIndex < 0 || newIndex < 0) return;
    setWidgetOrder(arrayMove(order, oldIndex, newIndex));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        <div className="space-y-6">
          {order.map((id) => (
            <SortableZone key={id} id={id} data={data} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableZone({ id, data }: { id: ZoneId; data: CommandCenterOverview }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  const roleView = useCommandCenterStore((s) => s.roleView);
  const meta = ZONE_META[id];
  const emphasized = roleView !== 'all' && meta.roles.includes(roleView);

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && 'opacity-80')}
    >
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab text-[color:var(--t2)] hover:text-[color:var(--t1)]"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${meta.title}`}
        >
          <GripVertical className="size-4" />
        </button>
        <h2 className="text-sm font-semibold text-[color:var(--t1)]">{meta.title}</h2>
        {emphasized ? (
          <span className="rounded-md bg-[color:var(--blue)]/10 px-2 py-0.5 text-xs font-medium text-[color:var(--blue)]">
            {roleView.toUpperCase()} focus
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{renderZone(id, data)}</div>
    </div>
  );
}

function renderZone(id: ZoneId, data: CommandCenterOverview) {
  switch (id) {
    case 'business':
      return (
        <>
          <WidgetCard
            title="Monthly revenue vs gross margin"
            insight={data.revenue_vs_margin.insight_text}
            detailKey="revenue_vs_margin"
            dataStatus={data.revenue_vs_margin.data_status}
          >
            <ComboBlock data={data.revenue_vs_margin} yRight="margin_pct" />
          </WidgetCard>
          <WidgetCard
            title="OpEx composition"
            insight={data.opex_stack.insight_text}
            detailKey="opex_stack"
            dataStatus={data.opex_stack.data_status}
          >
            <StackedBarBlock data={data.opex_stack} />
          </WidgetCard>
          <WidgetCard
            title="Revenue concentration"
            insight={data.revenue_concentration.insight_text}
            detailKey="revenue_concentration"
            dataStatus={data.revenue_concentration.data_status}
            className="lg:col-span-2"
          >
            <DonutBlock data={data.revenue_concentration} />
          </WidgetCard>
        </>
      );
    case 'clients':
      return (
        <>
          <WidgetCard
            title="Client lifecycle"
            insight={data.client_funnel.insight_text}
            detailKey="client_funnel"
            dataStatus={data.client_funnel.data_status}
          >
            <FunnelBlock data={data.client_funnel} />
          </WidgetCard>
          <WidgetCard
            title="Top 10 clients by MRR"
            insight={data.top_clients.insight_text}
            detailKey="top_clients"
            dataStatus={data.top_clients.data_status}
          >
            <HorizontalBars data={data.top_clients} />
          </WidgetCard>
          <WidgetCard
            title="Client profitability map"
            insight={data.profitability_map.insight_text}
            detailKey="profitability_map"
            dataStatus={data.profitability_map.data_status}
            className="lg:col-span-2"
          >
            <ScatterBlock data={data.profitability_map} />
          </WidgetCard>
        </>
      );
    case 'llm':
      return (
        <>
          <WidgetCard
            title="Daily token cost by provider"
            insight={data.llm_by_provider.insight_text}
            detailKey="llm_by_provider"
            dataStatus={data.llm_by_provider.data_status}
          >
            <StackedAreaBlock data={data.llm_by_provider} />
          </WidgetCard>
          <WidgetCard
            title="Cost per model"
            insight={data.llm_by_model.insight_text}
            detailKey="llm_by_model"
            dataStatus={data.llm_by_model.data_status}
          >
            <GroupedBarBlock data={data.llm_by_model} />
          </WidgetCard>
          <WidgetCard
            title="Provider latency vs SLA"
            insight={data.llm_latency.insight_text}
            detailKey="llm_latency"
            dataStatus={data.llm_latency.data_status}
          >
            <LiveGauges items={data.llm_latency.items} />
          </WidgetCard>
          <WidgetCard
            title="Error heatmap"
            insight={data.llm_errors.insight_text}
            detailKey="llm_errors"
            dataStatus={data.llm_errors.data_status}
          >
            <HeatmapGrid data={data.llm_errors} />
          </WidgetCard>
        </>
      );
    case 'infra':
      return (
        <>
          <WidgetCard
            title="Uptime by service"
            insight={data.uptime.insight_text}
            detailKey="uptime_series"
            dataStatus={data.uptime.data_status}
          >
            <StackedAreaBlock data={data.uptime} />
          </WidgetCard>
          <WidgetCard
            title="Cloud spend vs budget"
            insight={data.cloud_spend.insight_text}
            detailKey="cloud_spend"
            dataStatus={data.cloud_spend.data_status}
          >
            <StackedAreaBlock data={data.cloud_spend} />
          </WidgetCard>
          <WidgetCard
            title="Live gauges"
            insight={data.live_gauges.insight_text}
            detailKey="live_gauges"
            dataStatus={data.live_gauges.data_status}
          >
            <LiveGauges items={data.live_gauges.items} />
          </WidgetCard>
          <WidgetCard
            title="Incident timeline"
            insight={data.incident_timeline.insight_text}
            detailKey="incident_timeline"
            dataStatus={data.incident_timeline.data_status}
          >
            <IncidentTimeline
              items={data.incident_timeline.items}
              windowDays={data.incident_timeline.window_days}
            />
          </WidgetCard>
        </>
      );
    case 'people':
      return (
        <>
          <WidgetCard
            title="Headcount by department"
            insight={data.headcount.insight_text}
            detailKey="headcount"
            dataStatus={data.headcount.data_status}
          >
            <StackedBarBlock data={data.headcount} />
          </WidgetCard>
          <WidgetCard
            title="Attrition vs benchmark"
            insight={data.attrition.insight_text}
            detailKey="attrition"
            dataStatus={data.attrition.data_status}
          >
            <ComboBlock data={data.attrition} />
          </WidgetCard>
          <WidgetCard
            title="Employee cost allocation"
            insight={data.employee_cost.insight_text}
            detailKey="employee_cost"
            dataStatus={data.employee_cost.data_status}
            className="lg:col-span-2"
          >
            <DonutBlock data={data.employee_cost} />
          </WidgetCard>
        </>
      );
    case 'marketing':
      return (
        <>
          <WidgetCard
            title="Pipeline funnel"
            insight={data.marketing_funnel.insight_text}
            detailKey="marketing_funnel"
            dataStatus={data.marketing_funnel.data_status}
          >
            <FunnelBlock data={data.marketing_funnel} />
          </WidgetCard>
          <WidgetCard
            title="CAC by channel"
            insight={data.cac_by_channel.insight_text}
            detailKey="cac_by_channel"
            dataStatus={data.cac_by_channel.data_status}
          >
            <HorizontalBars data={data.cac_by_channel} />
          </WidgetCard>
          <WidgetCard
            title="LTV:CAC"
            insight={data.ltv_cac.insight_text}
            detailKey="ltv_cac"
            dataStatus={data.ltv_cac.data_status}
            className="lg:col-span-2"
          >
            <ComboBlock data={data.ltv_cac} yRight="ratio" />
          </WidgetCard>
        </>
      );
    default:
      return null;
  }
}
