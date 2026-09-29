'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Link2, Plug } from 'lucide-react';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { AnimatedTableRow } from '@/components/ui/animated-table';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  connectIntegration,
  disconnectIntegration,
  updateMappings,
  type FieldMapping,
  type Integration,
  type IntegrationsTab as IntegrationsTabData,
  type SettingsAdminPayload,
} from '../api';
import {
  CONNECTION_META,
  PANEL,
  StatusPill,
  TABLE_WRAP,
  TD,
  TH,
  formatExactDate,
} from '../shared';

export function IntegrationsTab({
  data,
  onApplied,
}: {
  data: IntegrationsTabData;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [logFor, setLogFor] = useState<Integration | null>(null);
  const [mapFor, setMapFor] = useState<Integration | null>(null);
  const [disconnectId, setDisconnectId] = useState<string | null>(null);

  const connect = useMutation({
    mutationFn: async (name: string) => {
      const res = await connectIntegration(name);
      if (res.error || !res.data) throw new Error(res.error || 'Connect failed');
      return res.data;
    },
    onSuccess: (payload) => onApplied(payload, 'Live CRM connection linked'),
  });

  const disconnect = useMutation({
    mutationFn: async (id: string) => {
      const res = await disconnectIntegration(id, true);
      if (res.error || !res.data) throw new Error(res.error || 'Disconnect failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Integration disconnected');
      setDisconnectId(null);
    },
  });

  const allDisconnected = data.integrations.every(
    (i) => i.connection_status === 'disconnected',
  );

  if (!data.has_any_connected && allDisconnected) {
    return (
      <div className={cn(PANEL, 'py-10 text-center')}>
        <Plug className="mx-auto size-8 text-[color:var(--blue)]" aria-hidden />
        <p className="mt-3 text-sn-md font-semibold text-[color:var(--t1)]">Connect a CRM</p>
        <p className="mx-auto mt-2 max-w-md text-sn-sm text-[color:var(--t2)]">{data.empty_cta}</p>
        {connect.error ? (
          <p className="mx-auto mt-2 max-w-md text-sn-sm text-[color:var(--red)]">
            {connect.error instanceof Error ? connect.error.message : 'Could not link CRM'}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {data.integrations.map((i) => (
            <Link
              key={i.id}
              href={`/settings/integrations?provider=${encodeURIComponent(i.name)}`}
              className={SETTINGS_PRIMARY_BUTTON}
            >
              Connect {i.display_name}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-2">
        {data.integrations.map((i) => {
          const meta = CONNECTION_META[i.connection_status] || CONNECTION_META.disconnected;
          const disconnected = i.connection_status === 'disconnected';
          return (
            <div key={i.id} className={PANEL}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sn-base font-semibold text-[color:var(--t1)]">{i.display_name}</p>
                  <div className="mt-1.5">
                    <StatusPill label={meta.label} className={meta.className} />
                  </div>
                </div>
                <Link2 className="size-4 text-[color:var(--t3)]" aria-hidden />
              </div>

              <p className="mt-3 text-sn-sm text-[color:var(--t2)]">{i.last_sync_label}</p>

              {i.sync_health_line ? (
                <p className="mt-2 flex items-start gap-2 text-sn-xs text-[color:var(--a)]">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {i.sync_health_line}
                </p>
              ) : null}

              <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
                {i.mapping_summary}{' '}
                <button
                  type="button"
                  className="font-semibold text-[color:var(--blue)] underline"
                  onClick={() => setMapFor(i)}
                >
                  View/edit full mapping
                </button>
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {disconnected ? (
                  <Link
                    href={`/settings/integrations?provider=${encodeURIComponent(i.name)}`}
                    className={SETTINGS_PRIMARY_BUTTON}
                  >
                    Connect
                  </Link>
                ) : (
                  <>
                    {i.connection_status !== 'connected_healthy' ? (
                      <button
                        type="button"
                        className={SETTINGS_PRIMARY_BUTTON}
                        disabled={connect.isPending}
                        onClick={() => connect.mutate(i.name)}
                      >
                        Reconnect
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="rounded-xl border border-[color:var(--line2)] px-3 py-2 text-sn-xs font-semibold"
                      onClick={() => setLogFor(i)}
                    >
                      View Sync Log
                    </button>
                    <button
                      type="button"
                      className="rounded-xl border border-[color:var(--line2)] px-3 py-2 text-sn-xs font-semibold"
                      onClick={() => setMapFor(i)}
                    >
                      Edit Field Mapping
                    </button>
                    <button
                      type="button"
                      className="rounded-xl border border-[color:var(--r)]/40 px-3 py-2 text-sn-xs font-semibold text-[color:var(--r)]"
                      onClick={() => setDisconnectId(i.id)}
                    >
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <SyncLogDialog integration={logFor} onClose={() => setLogFor(null)} />
      <MappingDialog
        integration={mapFor}
        onClose={() => setMapFor(null)}
        onApplied={onApplied}
      />

      <ConfirmModal
        open={Boolean(disconnectId)}
        onOpenChange={(open) => !open && setDisconnectId(null)}
        title="Disconnect integration?"
        description="CRM data will stop syncing into Company Information and readiness scoring. Historical synced data remains, but new records will not update until you reconnect."
        confirmLabel="Disconnect"
        confirmVariant="destructive"
        onConfirm={() => disconnectId && disconnect.mutate(disconnectId)}
      />
    </div>
  );
}

function SyncLogDialog({
  integration,
  onClose,
}: {
  integration: Integration | null;
  onClose: () => void;
}) {
  const [status, setStatus] = useState('all');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const events = useMemo(() => {
    if (!integration) return [];
    return integration.sync_log.filter((e) => {
      if (status !== 'all' && e.status !== status) return false;
      const ts = new Date(e.timestamp).getTime();
      if (start && ts < new Date(start).getTime()) return false;
      if (end && ts > new Date(`${end}T23:59:59`).getTime()) return false;
      return true;
    });
  }, [integration, status, start, end]);

  return (
    <Dialog open={Boolean(integration)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl border-[color:var(--line2)] bg-[color:var(--s2)]">
        <DialogHeader>
          <DialogTitle>Sync log — {integration?.display_name}</DialogTitle>
          <DialogDescription className="text-[color:var(--t3)]">
            Chronological sync events with record counts and failure reasons.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <OwnerSelect
            value={status}
            onValueChange={setStatus}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'success', label: 'Success' },
              { value: 'partial', label: 'Partial' },
              { value: 'failed', label: 'Failed' },
            ]}
            size="sm"
            className="w-auto"
            searchPlaceholder={false}
          />
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={cn(SETTINGS_INPUT_CLASS, 'w-auto')}
          />
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className={cn(SETTINGS_INPUT_CLASS, 'w-auto')}
          />
        </div>
        <div className={TABLE_WRAP}>
          <table className="sn-table-05 w-full border-collapse text-sn-sm">
            <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s3)]">
              <tr>
                <th className={TH}>Time</th>
                <th className={TH}>Processed</th>
                <th className={TH}>Failed</th>
                <th className={TH}>Status</th>
                <th className={TH}>Duration</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e, index) => (
                <AnimatedTableRow key={e.id} index={index}>
                  <td className={TD}>{formatExactDate(e.timestamp)}</td>
                  <td className={TD}>{e.records_processed}</td>
                  <td className={TD}>
                    {e.records_failed}
                    {e.failure_reasons.length > 0 ? (
                      <span className="block text-sn-xs text-[color:var(--a)]">
                        {e.failure_reasons.join('; ')}
                      </span>
                    ) : null}
                  </td>
                  <td className={TD}>{e.status}</td>
                  <td className={TD}>{Math.round(e.duration_ms / 100) / 10}s</td>
                </AnimatedTableRow>
              ))}
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[color:var(--t3)]">
                    No sync events in this range.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MappingDialog({
  integration,
  onClose,
  onApplied,
}: {
  integration: Integration | null;
  onClose: () => void;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [rows, setRows] = useState<FieldMapping[]>([]);

  useEffect(() => {
    if (integration) {
      setRows(integration.field_mappings.map((m) => ({ ...m })));
    } else {
      setRows([]);
    }
  }, [integration]);

  const save = useMutation({
    mutationFn: async () => {
      if (!integration) throw new Error('No integration');
      const res = await updateMappings(integration.id, rows);
      if (res.error || !res.data) throw new Error(res.error || 'Save failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Field mapping saved');
      onClose();
    },
  });

  return (
    <Dialog open={Boolean(integration)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl border-[color:var(--line2)] bg-[color:var(--s2)]">
        <DialogHeader>
          <DialogTitle>Field mapping — {integration?.display_name}</DialogTitle>
          <DialogDescription className="text-[color:var(--t3)]">
            SalesNest field ↔ CRM field. Invalid mappings are highlighted when a CRM field was
            renamed or removed.
          </DialogDescription>
        </DialogHeader>
        <div className={TABLE_WRAP}>
          <table className="sn-table-05 w-full border-collapse">
            <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s3)]">
              <tr>
                <th className={TH}>SalesNest field</th>
                <th className={TH}>CRM field</th>
                <th className={TH}>Valid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m, idx) => (
                <AnimatedTableRow key={`${m.sales_nest_field}-${idx}`} index={idx}>
                  <td className={TD}>{m.sales_nest_field}</td>
                  <td className={TD}>
                    <input
                      value={m.crm_field}
                      onChange={(e) => {
                        setRows((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, crm_field: e.target.value } : row,
                          ),
                        );
                      }}
                      className={cn(
                        SETTINGS_INPUT_CLASS,
                        !m.is_valid && 'border-[color:var(--r)]',
                      )}
                    />
                  </td>
                  <td className={TD}>
                    {m.is_valid ? (
                      <span className="text-[color:var(--g)]">Valid</span>
                    ) : (
                      <span className="text-[color:var(--r)]">Invalid</span>
                    )}
                  </td>
                </AnimatedTableRow>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="rounded-xl border border-[color:var(--line2)] px-4 py-2 text-sn-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={SETTINGS_PRIMARY_BUTTON}
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            Save mapping
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
