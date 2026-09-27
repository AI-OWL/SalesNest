'use client';

import { useState } from 'react';
import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchVoiceLeads } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { VoiceLead } from '@/features/platform-ops/api/types';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting verification',
  verified: 'Verified',
  in_call: 'On a call',
  completed: 'Call finished',
};

function formatWhen(iso: string | null | undefined) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatRelative(iso: string | null | undefined) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} days ago`;
}

function formatPhone(e164: string) {
  const match = e164.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (!match) return e164;
  return `+1 (${match[1]}) ${match[2]}-${match[3]}`;
}

function formatDuration(seconds: number | null, started: string | null, ended: string | null) {
  if (started && !ended) return 'Live';
  if (seconds == null) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 1) return `${rest}s`;
  return `${minutes}m ${rest.toString().padStart(2, '0')}s`;
}

function statusLabel(lead: VoiceLead) {
  if (lead.status === 'pending' && lead.code_expired) return 'Code expired';
  return STATUS_LABEL[lead.status] ?? lead.status;
}

export function PlatformOpsLeadsPage() {
  const [page, setPage] = useState(1);
  const [domain, setDomain] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useOpsQuery({
    queryKey: ['platform-ops', 'voice-leads', { page, domain, status, appliedSearch }],
    queryFn: () =>
      fetchVoiceLeads({
        page,
        limit: 25,
        domain: domain === 'all' ? undefined : domain,
        status: status === 'all' ? undefined : status,
        q: appliedSearch || undefined,
      }),
  });

  const data = query.data;
  const items = data?.items ?? [];
  const summary = data?.summary;
  const domains = data?.domains ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.limit || 25)));

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Leads"
      description="Email and mobile numbers captured before a public practice call. Both must be verified before the line opens."
    >
      <OpsQueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={Boolean(data)}
        onRetry={() => void query.refetch()}
        isFetching={query.isFetching}
      >
        {summary ? (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Captured" value={String(summary.captured)} />
            <Stat label="Verified" value={String(summary.verified)} />
            <Stat label="Calls started" value={String(summary.calls_started)} />
            <Stat label="Calls finished" value={String(summary.calls_completed)} />
          </div>
        ) : null}

        <form
          className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setAppliedSearch(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search email, mobile, buyer, or scenario"
            className="lg:max-w-sm"
          />
          <Select
            value={domain}
            onValueChange={(value) => {
              setDomain(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="lg:w-48">
              <SelectValue placeholder="Domain" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All domains</SelectItem>
              {domains.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="lg:w-52">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Awaiting verification</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="in_call">On a call</SelectItem>
              <SelectItem value="completed">Call finished</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>

        <Table containerClassName="rounded-xl border border-[color:var(--line)]">
          <TableHeader>
            <TableRow>
              <TableHead>Contact</TableHead>
              <TableHead>Domain</TableHead>
              <TableHead>Scenario</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Captured</TableHead>
              <TableHead>Verified</TableHead>
              <TableHead>Call</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-[color:var(--t2)]">
                  No practice-call leads match this view.
                </TableCell>
              </TableRow>
            ) : (
              items.map((lead) => {
                const open = openId === lead.id;
                return (
                  <LeadRows
                    key={lead.id}
                    lead={lead}
                    open={open}
                    onToggle={() => setOpenId(open ? null : lead.id)}
                  />
                );
              })
            )}
          </TableBody>
        </Table>

        <div className="mt-4 flex items-center justify-between text-sm text-[color:var(--t2)]">
          <p>
            {total} lead{total === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <span>
              {page} / {pageCount}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </OpsQueryState>
    </OpsPageFrame>
  );
}

function LeadRows({
  lead,
  open,
  onToggle,
}: {
  lead: VoiceLead;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell>
          <div className="font-medium">{lead.email}</div>
          <div className="text-[color:var(--t2)]">{formatPhone(lead.phone_e164)}</div>
        </TableCell>
        <TableCell>{lead.domain_label}</TableCell>
        <TableCell>
          <div>{lead.scenario_label}</div>
          <div className="text-[color:var(--t2)]">{lead.buyer_name}</div>
        </TableCell>
        <TableCell>{statusLabel(lead)}</TableCell>
        <TableCell>
          <div>{formatWhen(lead.captured_at)}</div>
          <div className="text-[color:var(--t2)]">{formatRelative(lead.captured_at)}</div>
        </TableCell>
        <TableCell className="text-[color:var(--t2)]">{formatWhen(lead.verified_at)}</TableCell>
        <TableCell>
          <div>{formatWhen(lead.call_started_at)}</div>
          <div className="text-[color:var(--t2)]">
            {formatDuration(lead.call_duration_seconds, lead.call_started_at, lead.call_ended_at)}
          </div>
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow>
          <TableCell colSpan={7} className="bg-[color:var(--s2)]/40">
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Timing label="Captured" value={formatWhen(lead.captured_at)} />
              <Timing label="Codes sent" value={formatWhen(lead.last_code_sent_at)} />
              <Timing label="Email verified" value={formatWhen(lead.email_verified_at)} />
              <Timing label="Mobile verified" value={formatWhen(lead.phone_verified_at)} />
              <Timing label="Call started" value={formatWhen(lead.call_started_at)} />
              <Timing label="Call ended" value={formatWhen(lead.call_ended_at)} />
              <Timing
                label="Duration"
                value={formatDuration(
                  lead.call_duration_seconds,
                  lead.call_started_at,
                  lead.call_ended_at,
                )}
              />
              <Timing label="Email code delivered" value={lead.email_delivered ? 'Yes' : 'No'} />
              <Timing label="Text code delivered" value={lead.sms_delivered ? 'Yes' : 'No'} />
            </dl>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function Timing({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">{label}</dt>
      <dd className="mt-1 text-sm text-[color:var(--t1)]">{value}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[color:var(--t1)]">{value}</p>
    </div>
  );
}
