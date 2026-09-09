'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Building2, Plus, Search } from 'lucide-react';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { AnimatedTableRow } from '@/components/ui/animated-table';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  createStore,
  mergeRegions,
  renameRegion,
  updateStore,
  type SettingsAdminPayload,
  type SettingsStore,
  type StoresTab as StoresTabData,
} from '../api';
import {
  DANGER_ZONE,
  FILTER_CHIP,
  PANEL,
  STORE_STATUS_META,
  StatusPill,
  TABLE_WRAP,
  TD,
  TH,
  formatExactDate,
} from '../shared';

export function StoresTab({
  data,
  onApplied,
}: {
  data: StoresTabData;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [regionsOpen, setRegionsOpen] = useState(false);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.stores.filter((s) => {
      if (!showArchived && s.status === 'archived' && statusFilter !== 'archived') return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (regionFilter !== 'all' && s.region_id !== regionFilter) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.stores, query, regionFilter, statusFilter, showArchived]);

  return (
    <div className="space-y-4">
      <div className={cn(PANEL, 'flex flex-wrap items-center gap-2')}>
        <Building2 className="size-4 text-[color:var(--blue)]" aria-hidden />
        <p className="text-[13px] text-[color:var(--t1)]">
          <span className="font-semibold tabular-nums">
            {data.stores.filter((s) => s.status !== 'archived').length}
          </span>{' '}
          active stores
          {data.regions.length > 0 ? (
            <span className="text-[color:var(--t3)]">
              {' '}
              · {data.regions.length} region{data.regions.length === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="text-[color:var(--t3)]"> · regions optional</span>
          )}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-xl border border-[color:var(--line2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)]"
            onClick={() => setRegionsOpen(true)}
          >
            Manage regions
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-1.5')}
          >
            <Plus className="size-3.5" aria-hidden />
            Add store
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by store name"
            className={cn(SETTINGS_INPUT_CLASS, 'pl-8')}
          />
        </div>
        <OwnerSelect
          value={regionFilter}
          onValueChange={setRegionFilter}
          options={[
            { value: 'all', label: 'All regions' },
            ...data.regions.map((r) => ({ value: r.id, label: r.name })),
          ]}
          size="sm"
          className="w-auto min-w-[9rem]"
        />
        {(
          [
            ['all', 'All statuses'],
            ['active', 'Active'],
            ['onboarding', 'Onboarding'],
            ['archived', 'Archived'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-active={statusFilter === id}
            className={FILTER_CHIP}
            onClick={() => setStatusFilter(id)}
          >
            {label}
          </button>
        ))}
        <label className="inline-flex items-center gap-2 text-[12px] text-[color:var(--t2)]">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show archived
        </label>
      </div>

      <div className={TABLE_WRAP}>
        <table className="w-full min-w-[720px] border-collapse">
          <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]">
            <tr>
              <th className={TH}>Store Name</th>
              <th className={TH}>Region</th>
              <th className={TH}>Address</th>
              <th className={TH}>Status</th>
              <th className={TH}>Admin(s)</th>
              <th className={TH}>Date Added</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, index) => {
              const meta = STORE_STATUS_META[s.status] || STORE_STATUS_META.active;
              const open = expandedId === s.id;
              return (
                <StoreRow
                  key={s.id}
                  index={index}
                  store={s}
                  meta={meta}
                  open={open}
                  regions={data.regions}
                  admins={data.available_admins}
                  onToggle={() => setExpandedId(open ? null : s.id)}
                  onApplied={onApplied}
                />
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-[13px] text-[color:var(--t3)]">
                  No stores match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <AddStoreDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        regions={data.regions}
        admins={data.available_admins}
        onApplied={onApplied}
      />
      <RegionsDialog
        open={regionsOpen}
        onOpenChange={setRegionsOpen}
        regions={data.regions}
        onApplied={onApplied}
      />
    </div>
  );
}

function StoreRow({
  index,
  store,
  meta,
  open,
  regions,
  admins,
  onToggle,
  onApplied,
}: {
  index: number;
  store: SettingsStore;
  meta: { label: string; className: string };
  open: boolean;
  regions: StoresTabData['regions'];
  admins: StoresTabData['available_admins'];
  onToggle: () => void;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [name, setName] = useState(store.name);
  const [address, setAddress] = useState(store.address || '');
  const [regionId, setRegionId] = useState(store.region_id || '');
  const [tags, setTags] = useState(store.franchise_tags.join(', '));
  const [status, setStatus] = useState(store.status);
  const [adminId, setAdminId] = useState(store.assigned_admin_ids[0] || '');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [regionNote, setRegionNote] = useState(false);

  const save = useMutation({
    mutationFn: async (opts?: { archive?: boolean }) => {
      const nextStatus = opts?.archive ? 'archived' : status;
      const res = await updateStore(store.id, {
        name,
        address,
        region_id: regionId || null,
        franchise_tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        admin_ids: adminId ? [adminId] : [],
        status: nextStatus,
        confirmed: opts?.archive || nextStatus === 'archived',
      });
      if (res.error || !res.data) throw new Error(res.error || 'Save failed');
      return res.data;
    },
    onSuccess: (payload, vars) => {
      onApplied(
        payload,
        vars?.archive ? 'Store archived' : regionNote ? 'Region updated' : 'Saved',
      );
      setConfirmArchive(false);
      setRegionNote(false);
    },
  });

  return (
    <>
      <AnimatedTableRow index={index}>
        <td className={TD}>
          <button
            type="button"
            onClick={onToggle}
            className="font-semibold text-[color:var(--t1)] hover:underline"
          >
            {store.name}
          </button>
        </td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>{store.region_name || '—'}</td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>{store.address || '—'}</td>
        <td className={TD}>
          <StatusPill label={meta.label} className={meta.className} />
        </td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>
          {store.assigned_admin_names.join(', ') || '—'}
        </td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>
          {formatExactDate(store.created_at)}
        </td>
      </AnimatedTableRow>
      {open ? (
        <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40">
          <td colSpan={6} className="px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Store name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={SETTINGS_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Address / location
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={SETTINGS_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Region
                </label>
                <OwnerSelect
                  value={regionId}
                  onValueChange={(v) => {
                    setRegionId(v);
                    setRegionNote(true);
                  }}
                  options={[
                    { value: '', label: 'No region (optional)' },
                    ...regions.map((r) => ({ value: r.id, label: r.name })),
                  ]}
                  className="w-full"
                />
                {regionNote ? (
                  <p className="mt-1 text-[11px] text-[color:var(--a)]">
                    This will regroup {store.name} under the selected region in all benchmarking
                    views.
                  </p>
                ) : null}
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Franchise / brand tags
                </label>
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className={SETTINGS_INPUT_CLASS}
                  placeholder="Ford, Toyota"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Status
                </label>
                <OwnerSelect
                  value={status}
                  onValueChange={setStatus}
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'onboarding', label: 'Onboarding (gathering data)' },
                    { value: 'archived', label: 'Archived' },
                  ]}
                  className="w-full"
                  searchPlaceholder={false}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                  Assigned admin
                </label>
                <OwnerSelect
                  value={adminId}
                  onValueChange={setAdminId}
                  options={[
                    { value: '', label: 'None yet' },
                    ...admins.map((a) => ({ value: a.id, label: a.name })),
                  ]}
                  className="w-full"
                />
                <p className="mt-1 text-[11px] text-[color:var(--t3)]">
                  Full user management lives in Users & Roles.
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={SETTINGS_PRIMARY_BUTTON}
                disabled={save.isPending}
                onClick={() => save.mutate({})}
              >
                Save changes
              </button>
            </div>
            {store.status !== 'archived' ? (
              <div className={DANGER_ZONE}>
                <p className="text-[13px] font-semibold text-[color:var(--r)]">Archive store</p>
                <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                  Removes this location from active portfolio and benchmarking views. Historical
                  data remains in Reports & Exports.
                </p>
                <button
                  type="button"
                  className="mt-3 rounded-xl bg-[color:var(--r)] px-3 py-2 text-[12px] font-semibold text-white"
                  onClick={() => setConfirmArchive(true)}
                >
                  Archive store
                </button>
              </div>
            ) : null}
          </td>
        </tr>
      ) : null}

      <ConfirmModal
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archive store?"
        description={`${store.name} will be removed from active portfolio views and benchmarking. Historical data will be retained and remains accessible in Reports & Exports.`}
        confirmLabel="Archive store"
        confirmVariant="destructive"
        onConfirm={() => save.mutate({ archive: true })}
      />
    </>
  );
}

function AddStoreDialog({
  open,
  onOpenChange,
  regions,
  admins,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  regions: StoresTabData['regions'];
  admins: StoresTabData['available_admins'];
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [regionId, setRegionId] = useState('');
  const [newRegion, setNewRegion] = useState('');
  const [adminId, setAdminId] = useState('');

  const create = useMutation({
    mutationFn: async () => {
      const res = await createStore({
        name: name.trim(),
        address: address.trim() || undefined,
        region_id: regionId || undefined,
        region_name: !regionId && newRegion.trim() ? newRegion.trim() : undefined,
        admin_ids: adminId ? [adminId] : [],
      });
      if (res.error || !res.data) throw new Error(res.error || 'Create failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Store created — now onboarding');
      setName('');
      setAddress('');
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-[color:var(--line2)] bg-[color:var(--s2)]">
        <DialogHeader>
          <DialogTitle>Add new store</DialogTitle>
          <DialogDescription className="text-[color:var(--t3)]">
            New stores start in Onboarding status and appear in Portfolio Overview with the
            gathering-data treatment until baseline data accumulates.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Store name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Address
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Region (optional)
            </label>
            <OwnerSelect
              value={regionId}
              onValueChange={setRegionId}
              options={[
                { value: '', label: 'Select existing…' },
                ...regions.map((r) => ({ value: r.id, label: r.name })),
              ]}
              className="w-full"
            />
            {!regionId ? (
              <input
                value={newRegion}
                onChange={(e) => setNewRegion(e.target.value)}
                className={cn(SETTINGS_INPUT_CLASS, 'mt-2')}
                placeholder="Or create a new region name"
              />
            ) : null}
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Initial admin (optional)
            </label>
            <OwnerSelect
              value={adminId}
              onValueChange={setAdminId}
              options={[
                { value: '', label: 'Assign later' },
                ...admins.map((a) => ({ value: a.id, label: a.name })),
              ]}
              className="w-full"
            />
          </div>
          <DialogFooter>
            <button
              type="button"
              className="rounded-xl border border-[color:var(--line2)] px-4 py-2 text-[13px]"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={create.isPending || !name.trim()}
              className={SETTINGS_PRIMARY_BUTTON}
            >
              Create store
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegionsDialog({
  open,
  onOpenChange,
  regions,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  regions: StoresTabData['regions'];
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [confirmMerge, setConfirmMerge] = useState(false);

  const rename = useMutation({
    mutationFn: async () => {
      if (!renameId) throw new Error('No region');
      const res = await renameRegion(renameId, renameValue.trim());
      if (res.error || !res.data) throw new Error(res.error || 'Rename failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Region renamed');
      setRenameId(null);
    },
  });

  const merge = useMutation({
    mutationFn: async () => {
      const res = await mergeRegions({
        source_region_id: mergeSource,
        target_region_id: mergeTarget,
        confirmed: true,
      });
      if (res.error || !res.data) throw new Error(res.error || 'Merge failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Regions merged');
      setConfirmMerge(false);
      setMergeSource('');
      setMergeTarget('');
    },
  });

  const source = regions.find((r) => r.id === mergeSource);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg border-[color:var(--line2)] bg-[color:var(--s2)]">
          <DialogHeader>
            <DialogTitle>Region management</DialogTitle>
            <DialogDescription className="text-[color:var(--t3)]">
              Regions power benchmarking elsewhere. Leave empty if your business is flat — grouping
              is optional.
            </DialogDescription>
          </DialogHeader>
          {regions.length === 0 ? (
            <p className="text-[13px] text-[color:var(--t2)]">
              No regions defined yet. Add a region when creating or editing a store.
            </p>
          ) : (
            <ul className="space-y-2">
              {regions.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[color:var(--line2)] px-3 py-2"
                >
                  {renameId === r.id ? (
                    <div className="flex flex-1 flex-wrap gap-2">
                      <input
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className={cn(SETTINGS_INPUT_CLASS, 'flex-1')}
                      />
                      <button
                        type="button"
                        className={SETTINGS_PRIMARY_BUTTON}
                        onClick={() => rename.mutate()}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-[13px] font-semibold text-[color:var(--t1)]">{r.name}</p>
                        <p className="text-[12px] text-[color:var(--t3)]">
                          {r.store_count} store{r.store_count === 1 ? '' : 's'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="text-[12px] font-semibold text-[color:var(--blue)]"
                        onClick={() => {
                          setRenameId(r.id);
                          setRenameValue(r.name);
                        }}
                      >
                        Rename
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {regions.length >= 2 ? (
            <div className="mt-4 space-y-2 border-t border-[color:var(--line2)] pt-4">
              <p className="text-[12px] font-semibold text-[color:var(--t1)]">Merge regions</p>
              <div className="flex flex-wrap gap-2">
                <OwnerSelect
                  value={mergeSource}
                  onValueChange={setMergeSource}
                  options={[
                    { value: '', label: 'Source…' },
                    ...regions.map((r) => ({ value: r.id, label: r.name })),
                  ]}
                  className="w-auto min-w-[8rem]"
                />
                <OwnerSelect
                  value={mergeTarget}
                  onValueChange={setMergeTarget}
                  options={[
                    { value: '', label: 'Into…' },
                    ...regions
                      .filter((r) => r.id !== mergeSource)
                      .map((r) => ({ value: r.id, label: r.name })),
                  ]}
                  className="w-auto min-w-[8rem]"
                />
                <button
                  type="button"
                  disabled={!mergeSource || !mergeTarget}
                  className="rounded-xl border border-[color:var(--a)]/40 px-3 py-2 text-[12px] font-semibold text-[color:var(--a)]"
                  onClick={() => setConfirmMerge(true)}
                >
                  Merge
                </button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={confirmMerge}
        onOpenChange={setConfirmMerge}
        title="Merge regions?"
        description={`Merging “${source?.name || 'source'}” into the target region will regroup ${source?.store_count ?? 0} stores and may break historical benchmarking continuity for the old region label.`}
        confirmLabel="Merge regions"
        confirmVariant="destructive"
        onConfirm={() => merge.mutate()}
      />
    </>
  );
}
