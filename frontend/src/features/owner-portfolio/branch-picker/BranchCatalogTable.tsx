'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2, Mail, MapPin, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { SETTINGS_INPUT_CLASS, SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { sendInvitations } from '@/features/invitations/api';
import { assignStoreDna } from '@/features/owner-portfolio/api';
import { OWNER_TABLE_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import {
  bandAccentClass,
  bandDotClass,
  bandLabel,
  onboardingLabel,
  type BranchCatalogCard,
  type PriorityBand,
} from './priority';

const SECTION_PAGE_SIZE = 6;

function StatusPill({ band }: { band: PriorityBand }) {
  const styles =
    band === 'critical'
      ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
      : band === 'watch'
        ? 'bg-[color:var(--at)] text-[color:var(--a)]'
        : band === 'new'
          ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
          : 'bg-[color:var(--gt)] text-[color:var(--g)]';

  return (
    <span
      className={cn(
        'inline-flex whitespace-nowrap rounded-[6px] px-2.5 py-1 text-sn-sm font-semibold',
        styles,
      )}
    >
      {bandLabel(band)}
    </span>
  );
}

function dnaLabel(card: BranchCatalogCard): string {
  const pct = card.metrics?.dna_completion_pct;
  if (pct == null) return OWNER_TABLE_EMPTY;
  return `${Math.round(pct)}%`;
}

function modulesLabel(card: BranchCatalogCard): string {
  if (card.metrics == null) return '0';
  return `${Math.round(card.metrics.module_completion_pct)}%`;
}

/** @deprecated */
export function BranchCatalogHeader() {
  return null;
}

/** @deprecated */
export function BranchCatalogRow(_props: {
  card: BranchCatalogCard;
  selected: boolean;
  onSelect: () => void;
}) {
  return null;
}

function InviteAdminInline({
  unitId,
  branchName,
  covered,
  pendingEmail,
  managerLabel,
}: {
  unitId: string;
  branchName: string;
  covered: boolean;
  pendingEmail: string | null;
  managerLabel: string | null;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const invite = useMutation({
    mutationFn: async () => {
      const first = firstName.trim();
      const last = lastName.trim();
      if (!first || !last) throw new Error('Enter a first name and last name.');
      if (/\d/.test(first) || /\d/.test(last)) throw new Error('Names cannot contain numbers.');
      const inviteEmail = email.trim().toLowerCase();
      const res = await sendInvitations([inviteEmail], 'admin', unitId, [
        { email: inviteEmail, first_name: first, last_name: last },
      ]);
      if (res.error) throw new Error(res.error);
      if (res.data?.failed?.length) {
        throw new Error(res.data.failed.map((f) => f.error).join(' · '));
      }
      if (!res.data?.sent?.length) {
        throw new Error(res.data?.requires_payment ? 'Seat limit reached' : 'Invite was not sent');
      }
      return res.data;
    },
    onSuccess: async (data) => {
      const sentEmail = email.trim().toLowerCase();
      setSent(true);
      setFirstName('');
      setLastName('');
      setEmail('');
      try {
        await assignStoreDna({
          organization_id: unitId,
          dna_setup_mode: 'invite',
          manager_email: sentEmail,
        });
      } catch {
        /* invite already sent */
      }
      await qc.invalidateQueries({ queryKey: ['owner-managers'] });
      await qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      await qc.invalidateQueries({ queryKey: ['owner-invitations'] });
      return data;
    },
  });

  if (covered) {
    return (
      <p className="text-sn-sm font-medium text-[color:var(--t2)]">
        {managerLabel?.startsWith('Invited') || pendingEmail ? 'Invite sent' : 'Admin assigned'}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
          setSent(false);
        }}
        className={cn(
          SETTINGS_PRIMARY_BUTTON,
          'sn-table-primary-btn inline-flex h-9 items-center gap-1.5 px-3 py-0 text-sn-sm',
        )}
      >
        <Mail className="size-3.5 shrink-0" aria-hidden />
        Invite admin
      </button>
    );
  }

  return (
    <div
      className="flex min-w-[220px] flex-col gap-1.5"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {sent ? (
        <p className="text-sn-sm font-medium text-[color:var(--g)]">Invite sent</p>
      ) : (
        <form
          className="flex flex-col gap-1.5 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) invite.mutate();
          }}
        >
          <input
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First name"
            className={cn(SETTINGS_INPUT_CLASS, '!h-9 !text-sn-sm')}
            autoFocus
          />
          <input
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last name"
            className={cn(SETTINGS_INPUT_CLASS, '!h-9 !text-sn-sm')}
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={`admin@${branchName.toLowerCase().replace(/\s+/g, '')}.com`}
            className={cn(SETTINGS_INPUT_CLASS, '!h-9 !text-sn-sm')}
          />
          <button
            type="submit"
            disabled={invite.isPending || !email.trim() || !firstName.trim() || !lastName.trim()}
            className={cn(
              SETTINGS_PRIMARY_BUTTON,
              'sn-table-primary-btn inline-flex h-9 shrink-0 items-center gap-1 px-3 text-sn-sm',
            )}
          >
            {invite.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            Send
          </button>
        </form>
      )}
      {invite.isError ? (
        <p className="text-sn-xs text-red-400">
          {invite.error instanceof Error ? invite.error.message : 'Could not send'}
        </p>
      ) : null}
      {!sent ? (
        <button
          type="button"
          className="text-left text-sn-xs text-[color:var(--t1)]/65 hover:underline"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      ) : null}
    </div>
  );
}

export function BranchCatalogSection({
  band,
  title,
  hint,
  items,
  selectedId,
  onSelect,
}: {
  band: PriorityBand;
  title: string;
  hint: string;
  items: BranchCatalogCard[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / SECTION_PAGE_SIZE) || 1);

  useEffect(() => {
    setPage(1);
  }, [items]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const start = (page - 1) * SECTION_PAGE_SIZE;
    return items.slice(start, start + SECTION_PAGE_SIZE);
  }, [items, page]);

  return (
    <section aria-labelledby={`band-${band}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className={cn('mt-2 size-2.5 shrink-0 rounded-full', bandDotClass(band))} aria-hidden />
        <div className="min-w-0">
          <h2
            id={`band-${band}`}
            className={cn('text-sn-lg font-semibold tracking-[-0.01em]', bandAccentClass(band))}
          >
            {title}
            <span className="ml-2 text-sn-base font-medium text-[color:var(--t1)]/70">
              {items.length}
            </span>
          </h2>
          <p className="mt-1.5 text-sn-base leading-snug text-[color:var(--t1)]/85">{hint}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]">
        {/* Mobile */}
        <div className="divide-y divide-[color:var(--line2)] lg:hidden">
          {pageItems.map((card, index) => {
            const d = card.dealership;
            const place = [d.location_city, d.location_region].filter(Boolean).join(', ') || '';
            const selected = selectedId === d.id;

            return (
              <div
                key={d.id}
                className={cn(
                  'flex flex-col gap-3.5 px-4 py-4 transition-colors',
                  selected && 'bg-muted',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(d.id)}
                  className="w-full text-left"
                  style={{ animationDelay: `${Math.min(index * 50, 350)}ms` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sn-md font-semibold text-[color:var(--t1)]">
                        {d.name}
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-sn-base text-[color:var(--t1)]/85">
                        <MapPin className="size-4 shrink-0 opacity-70" aria-hidden />
                        <span className="truncate">
                          {[d.brand, place].filter(Boolean).join(' · ')}
                        </span>
                      </p>
                    </div>
                    <StatusPill band={card.band} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sn-base">
                    <div>
                      <p className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t1)]/65">
                        DNA
                      </p>
                      <p className="mt-1 font-semibold tabular-nums text-[color:var(--t1)]">
                        {dnaLabel(card)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t1)]/65">
                        Modules
                      </p>
                      <p className="mt-1 font-semibold tabular-nums text-[color:var(--t1)]">
                        {modulesLabel(card)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 truncate text-sn-base text-[color:var(--t1)]/85">
                    {card.managerName || 'No manager'} · {onboardingLabel(card.onboarding)}
                  </p>
                </button>
                <InviteAdminInline
                  unitId={d.id}
                  branchName={d.name}
                  covered={Boolean(card.managerEmail || card.invitePendingEmail)}
                  pendingEmail={card.invitePendingEmail}
                  managerLabel={card.managerName}
                />
              </div>
            );
          })}
        </div>

        {/* Desktop */}
        <div className="hidden lg:block">
          <Table containerClassName="overflow-visible">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-12 min-w-[150px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                  Branch
                </TableHead>
                <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                  Location
                </TableHead>
                <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                  Manager
                </TableHead>
                <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                  Status
                </TableHead>
                <TableHead className="h-12 px-4 text-right text-sn-sm font-semibold text-[color:var(--t1)]">
                  DNA
                </TableHead>
                <TableHead className="h-12 px-4 text-right text-sn-sm font-semibold text-[color:var(--t1)]">
                  Modules
                </TableHead>
                <TableHead className="h-12 min-w-[140px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                  Invite
                </TableHead>
                <TableHead className="h-12 w-10 px-2">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageItems.map((card, index) => {
                const d = card.dealership;
                const place =
                  [d.location_city, d.location_region].filter(Boolean).join(', ') || '';
                const selected = selectedId === d.id;

                return (
                  <AnimatedTableRow
                    key={d.id}
                    index={index}
                    data-state={selected ? 'selected' : undefined}
                    className={cn('cursor-pointer', selected && 'bg-muted')}
                    onClick={() => onSelect(d.id)}
                  >
                    <TableCell className="px-4 py-3.5">
                      <p className="truncate text-sn-base font-semibold text-[color:var(--t1)]">
                        {d.name}
                      </p>
                      {d.brand ? (
                        <p className="mt-0.5 truncate text-sn-sm text-[color:var(--t1)]/75">
                          {d.brand}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      <span className="inline-flex max-w-full items-center gap-2 text-sn-base text-[color:var(--t1)]">
                        <MapPin className="size-4 shrink-0 opacity-65" aria-hidden />
                        <span className="truncate">{place}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      <span className="inline-flex max-w-full items-center gap-2 text-sn-base text-[color:var(--t1)]">
                        <UserRound className="size-4 shrink-0 opacity-65" aria-hidden />
                        <span className="truncate">{card.managerName || 'Not assigned'}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      <StatusPill band={card.band} />
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
                      {dnaLabel(card)}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
                      {modulesLabel(card)}
                    </TableCell>
                    <TableCell className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <InviteAdminInline
                        unitId={d.id}
                        branchName={d.name}
                        covered={Boolean(card.managerEmail || card.invitePendingEmail)}
                        pendingEmail={card.invitePendingEmail}
                        managerLabel={card.managerName}
                      />
                    </TableCell>
                    <TableCell className="px-2 py-3.5 text-right">
                      <ChevronRight className="ml-auto size-5 opacity-55" aria-hidden />
                    </TableCell>
                  </AnimatedTableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {items.length > SECTION_PAGE_SIZE ? (
          <DataTablePagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={items.length}
            itemsPerPage={SECTION_PAGE_SIZE}
            onPageChange={setPage}
            className="px-1"
          />
        ) : null}
      </div>
    </section>
  );
}
