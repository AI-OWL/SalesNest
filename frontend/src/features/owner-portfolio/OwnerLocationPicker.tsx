'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createDealership, listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { writeActiveUnitId } from '@/lib/auth/roles';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

/* ─── helpers ──────────────────────────────────────────────── */

function placeLine(d: {
  location_city?: string | null;
  location_region?: string | null;
  location_name?: string | null;
  brand?: string | null;
}) {
  return (
    [d.brand, d.location_city, d.location_region].filter(Boolean).join(' · ') ||
    d.location_name ||
    ''
  );
}

/* ─── Animation variants ────────────────────────────────────── */

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { when: 'beforeChildren', staggerChildren: 0.055 },
  },
};

const rowVariants = {
  hidden: { opacity: 0, y: -8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: [0.25, 0.1, 0.25, 1] as const },
  },
};

/* ─── Add location dialog ───────────────────────────────────── */

interface AddLocationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (id: string) => void;
}

function AddLocationDialog({ open, onOpenChange, onSuccess }: AddLocationDialogProps) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [city, setCity] = useState('');

  const add = useMutation({
    mutationFn: async () => {
      const res = await createDealership({
        name: name.trim(),
        brand: brand.trim() || undefined,
        location_city: city.trim() || undefined,
      });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not add location');
      return res.data;
    },
    onSuccess: async (row) => {
      const selected = await selectDealership(row.id);
      if (!selected.error) writeActiveUnitId(row.id);
      await qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      setName('');
      setBrand('');
      setCity('');
      onOpenChange(false);
      onSuccess(row.id);
    },
  });

  function handleClose() {
    if (!add.isPending) {
      setName('');
      setBrand('');
      setCity('');
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]">
        <DialogHeader>
          <DialogTitle className="text-[16px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">
            Add a location
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[color:var(--t3)]">
            Create a new dealership under your portfolio. You can set it as your active store after saving.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) add.mutate();
          }}
          className="flex flex-col gap-3 pt-1"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Store name *
            </label>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kia of Austin"
              className={SETTINGS_INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                Brand
              </label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Kia"
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                City
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Austin"
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
          </div>

          {add.isError && (
            <p className="rounded-[8px] bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
              {add.error instanceof Error ? add.error.message : 'Something went wrong'}
            </p>
          )}

          <DialogFooter className="border-t-0 mt-1 bg-transparent p-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={add.isPending}
              className="rounded-xl border border-[color:var(--line2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={add.isPending || !name.trim()}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex items-center gap-2')}
            >
              {add.isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                'Save location'
              )}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Main picker ───────────────────────────────────────────── */

export function OwnerLocationPicker() {
  const router = useRouter();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load locations');
      return res.data;
    },
  });

  const pick = useMutation({
    mutationFn: async (id: string) => {
      const res = await selectDealership(id);
      if (res.error) throw new Error(res.error);
      writeActiveUnitId(id);
      return id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['owner-dashboard'] });
      qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      router.push('/dashboard');
      router.refresh();
    },
  });

  function handleAddSuccess(id: string) {
    writeActiveUnitId(id);
    qc.invalidateQueries({ queryKey: ['owner-dashboard'] });
    router.push(`/owner/locations/setup?unit=${encodeURIComponent(id)}`);
  }

  const filtered = useMemo(() => {
    const rows = query.data ?? [];
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((d) =>
      [d.name, d.brand, d.location_city, d.location_region, d.location_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [query.data, q]);

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, 'max-w-2xl')}>
        {/* Page header */}
        <header className="flex flex-col gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner
          </p>
          <h1 className="text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
            Which location?
          </h1>
          <p className="text-[13px] leading-snug text-[color:var(--t2)]">
            Select a store to manage it as its admin. Your selection is reflected across every page.
          </p>
        </header>

        {/* Search bar */}
        <label
          className={cn(
            'flex items-center gap-2.5 rounded-[12px] border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] px-3.5 py-3 transition-colors',
            'focus-within:border-[color:var(--blue)]/60 focus-within:ring-1 focus-within:ring-[color:var(--blue)]/20',
          )}
        >
          <Search className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by store, brand, or city…"
            className="w-full bg-transparent text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
            autoFocus
          />
          <AnimatePresence>
            {q && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.15 }}
                onClick={() => setQ('')}
                className="flex items-center justify-center text-[color:var(--t3)] hover:text-[color:var(--t1)]"
              >
                <X className="size-4" aria-hidden />
              </motion.button>
            )}
          </AnimatePresence>
        </label>

        {/* Location list */}
        <div className="relative flex flex-col gap-0 overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_14px_rgba(0,0,0,0.25)]">
          {query.isLoading ? (
            <div className="flex items-center gap-3 px-5 py-5">
              <Loader2 className="size-4 animate-spin text-[color:var(--t3)]" aria-hidden />
              <span className="text-[13px] text-[color:var(--t3)]">Loading locations…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-10">
              <MapPin className="size-7 text-[color:var(--t3)]" aria-hidden />
              <p className="text-[13px] text-[color:var(--t3)]">
                {q ? 'No locations match that search.' : 'No locations added yet.'}
              </p>
            </div>
          ) : (
            <motion.ul
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="relative divide-y divide-[color:var(--line2)]"
            >
              {/* Sliding active highlight */}
              {filtered.map((d, idx) => {
                const isActive = d.is_active;
                const isHovered = hoveredId === d.id;
                return (
                  <motion.li key={d.id} variants={rowVariants}>
                    <button
                      type="button"
                      onClick={() => pick.mutate(d.id)}
                      onMouseEnter={() => setHoveredId(d.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      disabled={pick.isPending}
                      className={cn(
                        'group relative flex w-full items-center gap-4 px-5 py-4 text-left',
                        'transition-colors duration-150',
                        isHovered || isActive
                          ? 'bg-[color:var(--s3)]'
                          : 'bg-transparent',
                        pick.isPending && 'pointer-events-none opacity-60',
                      )}
                    >
                      {/* Icon */}
                      <motion.span
                        animate={isHovered ? { scale: 1.12 } : { scale: 1 }}
                        transition={{ duration: 0.15 }}
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-[10px]',
                          isActive
                            ? 'bg-[color:var(--blue)]/20 text-[color:var(--blue)]'
                            : 'bg-[color:var(--s4)] text-[color:var(--t2)] group-hover:bg-[color:var(--blue)]/15 group-hover:text-[color:var(--blue)]',
                          'transition-colors duration-150',
                        )}
                      >
                        <Building2 className="size-5" aria-hidden />
                      </motion.span>

                      {/* Text */}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-[15px] font-semibold tracking-[-0.02em]',
                            isActive
                              ? 'text-[color:var(--t1)]'
                              : 'text-[color:var(--t1)]',
                          )}
                        >
                          {d.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-[color:var(--t3)]">
                          {placeLine(d) || 'No details set'}
                        </span>
                      </span>

                      {/* Active / setup */}
                      <span className="flex shrink-0 items-center gap-2">
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/owner/locations/setup?unit=${encodeURIComponent(d.id)}`);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              router.push(`/owner/locations/setup?unit=${encodeURIComponent(d.id)}`);
                            }
                          }}
                          className="rounded-md border border-[color:var(--line2)] px-2 py-1 text-[11px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                        >
                          Set up
                        </span>
                        <AnimatePresence>
                          {isActive && (
                            <motion.span
                              initial={{ opacity: 0, scale: 0.6 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.6 }}
                              transition={{ duration: 0.2 }}
                              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/20"
                            >
                              <Check className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                            </motion.span>
                          )}
                        </AnimatePresence>
                        {pick.isPending && pick.variables === d.id && (
                          <Loader2 className="size-4 shrink-0 animate-spin text-[color:var(--t3)]" aria-hidden />
                        )}
                      </span>
                    </button>
                  </motion.li>
                );
              })}
            </motion.ul>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--line2)] pt-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className={cn(SETTINGS_PRIMARY_BUTTON, 'flex items-center gap-2')}
          >
            <Plus className="size-4" aria-hidden />
            Add a location
          </button>
          <p className="text-[12px] text-[color:var(--t3)]">
            Select a store above to open it as its admin.
          </p>
        </div>

        {/* Add location dialog */}
        <AddLocationDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          onSuccess={handleAddSuccess}
        />
      </div>
    </MotionConfig>
  );
}
