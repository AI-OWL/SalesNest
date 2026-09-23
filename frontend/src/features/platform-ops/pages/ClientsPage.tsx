'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import {
  deactivateClientPerson,
  fetchClientPeople,
  fetchClients,
  inviteClientPeopleBulk,
  inviteClientPerson,
  resendClientInvitation,
  revokeClientInvitation,
  updateClientPersonRole,
} from '@/features/platform-ops/api/services';
import { clientsQueryKey } from '@/features/platform-ops/api/queryDefaults';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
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
import type { ClientListItem } from '@/features/platform-ops/api/types';

const clientsKey = clientsQueryKey(1, 50);

function peopleKey(clientId: string) {
  return ['platform-ops', 'people', clientId] as const;
}

export function PlatformOpsClientsPage() {
  const queryClient = useQueryClient();
  const authReady = useAuthReadyForApi();
  const [selected, setSelected] = useState<ClientListItem | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('salesrep');
  const [bulkCsv, setBulkCsv] = useState('');
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  const query = useOpsQuery({
    queryKey: clientsKey,
    queryFn: () => fetchClients({ page: 1, limit: 50 }),
  });

  const peopleQuery = useOpsQuery({
    queryKey: peopleKey(selected?.id ?? ''),
    queryFn: () => fetchClientPeople(selected!.id),
    enabled: Boolean(selected?.id) && authReady,
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      inviteClientPerson(selected!.id, {
        email,
        full_name: fullName || undefined,
        role,
        send_email: true,
      }),
    onSuccess: (data) => {
      setInviteMessage(
        data.email_sent
          ? `Invite sent. Accept link: ${data.invite_url}`
          : `Invite created (email preview). Temp password: ${data.temporary_password ?? 'n/a'} · ${data.invite_url}`,
      );
      setEmail('');
      setFullName('');
      void queryClient.invalidateQueries({ queryKey: peopleKey(selected!.id) });
    },
    onError: (err: Error) => setInviteMessage(err.message),
  });

  const bulkMutation = useMutation({
    mutationFn: () => {
      const rows = bulkCsv
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [rowEmail, rowRole, rowName] = line.split(',').map((p) => p.trim());
          return {
            email: rowEmail,
            role: rowRole || 'salesrep',
            full_name: rowName || undefined,
          };
        });
      return inviteClientPeopleBulk(selected!.id, { rows, send_email: true });
    },
    onSuccess: (data) => {
      setInviteMessage(`Bulk invite: ${data.succeeded} ok, ${data.failed} failed`);
      void queryClient.invalidateQueries({ queryKey: peopleKey(selected!.id) });
    },
    onError: (err: Error) => setInviteMessage(err.message),
  });

  const items = query.data?.items ?? [];
  const members = peopleQuery.data?.team_members ?? [];
  const pending = peopleQuery.data?.pending_invitations ?? [];

  const selectedLabel = useMemo(
    () => (selected ? `${selected.name} · people ops` : null),
    [selected],
  );

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Clients"
      description="Organizations onboarded on SalesNest — open a row to invite people."
    >
      <OpsQueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={(query.data?.items.length ?? 0) > 0}
        isEmpty={!query.isLoading && items.length === 0}
        emptyMessage="No clients match your filters."
        onRetry={() => void query.refetch()}
        isFetching={query.isFetching}
      >
        <Table containerClassName="rounded-xl border border-[color:var(--line)]">
          <TableHeader>
            <TableRow>
              <TableHead>Organization</TableHead>
              <TableHead>Industry</TableHead>
              <TableHead>Lifecycle</TableHead>
              <TableHead>Health</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Onboarding</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((client) => (
              <TableRow key={client.id}>
                <TableCell className="font-medium">{client.name}</TableCell>
                <TableCell>{client.industry ?? '—'}</TableCell>
                <TableCell className="capitalize">{client.lifecycle.replace(/_/g, ' ')}</TableCell>
                <TableCell className="capitalize">{client.health.replace(/_/g, ' ')}</TableCell>
                <TableCell>{client.plan_type}</TableCell>
                <TableCell className="text-[color:var(--t2)]">
                  {client.onboarding_progress_pct}% · {client.onboarding_stage}
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    size="sm"
                    variant={selected?.id === client.id ? 'default' : 'outline'}
                    onClick={() => {
                      setSelected(client);
                      setInviteMessage(null);
                    }}
                  >
                    People
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {query.data ? (
          <p className="mt-4 text-xs text-[color:var(--t2)]">
            Showing {items.length} of {query.data.total} clients
          </p>
        ) : null}
      </OpsQueryState>

      {selected ? (
        <section className="mt-10 space-y-6 border-t border-[color:var(--line)] pt-8">
          <div>
            <h2 className="text-lg font-semibold text-[color:var(--t1)]">{selectedLabel}</h2>
            <p className="text-sm text-[color:var(--t2)]">
              Invite Owner/Admin/Manager/SalesRep — accept still uses SalesNest{' '}
              <code>/invite/[token]</code>.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_1fr_160px_auto]">
            <Input
              placeholder="email@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              placeholder="Full name (optional)"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="owner">Owner</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="salesrep">SalesRep</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              disabled={!email || inviteMutation.isPending}
              onClick={() => inviteMutation.mutate()}
            >
              Invite
            </Button>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-[color:var(--t2)]">
              Bulk CSV (email, role, name) — one per line
            </label>
            <textarea
              className="min-h-[88px] w-full rounded-lg border border-[color:var(--line)] bg-transparent p-3 text-sm"
              value={bulkCsv}
              onChange={(e) => setBulkCsv(e.target.value)}
              placeholder={'rep1@acme.com, salesrep, Alex\nmanager@acme.com, manager'}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!bulkCsv.trim() || bulkMutation.isPending}
              onClick={() => bulkMutation.mutate()}
            >
              Bulk invite
            </Button>
          </div>

          {inviteMessage ? (
            <p className="text-sm text-[color:var(--t2)] break-all">{inviteMessage}</p>
          ) : null}

          <OpsQueryState
            isLoading={peopleQuery.isLoading}
            isError={peopleQuery.isError}
            error={peopleQuery.error}
            isEmpty={
              !peopleQuery.isLoading && members.length === 0 && pending.length === 0
            }
            emptyMessage="No members or pending invites yet."
            onRetry={() => void peopleQuery.refetch()}
            isFetching={peopleQuery.isFetching}
          >
            <div className="grid gap-8 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-medium">Roster ({members.length})</h3>
                <Table containerClassName="rounded-xl border border-[color:var(--line)]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell>
                          <div className="font-medium">{m.full_name || '—'}</div>
                          <div className="text-xs text-[color:var(--t2)]">{m.email}</div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={m.role === 'manager' ? 'admin' : m.role}
                            onValueChange={(next) =>
                              void updateClientPersonRole(selected.id, m.id, next).then(() =>
                                queryClient.invalidateQueries({
                                  queryKey: peopleKey(selected.id),
                                }),
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-[120px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="owner">Owner</SelectItem>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="salesrep">SalesRep</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="capitalize">{m.invite_status ?? '—'}</TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void deactivateClientPerson(selected.id, m.id).then(() =>
                                queryClient.invalidateQueries({
                                  queryKey: peopleKey(selected.id),
                                }),
                              )
                            }
                          >
                            Deactivate
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium">Pending invites ({pending.length})</h3>
                <Table containerClassName="rounded-xl border border-[color:var(--line)]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pending.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell>{inv.email}</TableCell>
                        <TableCell className="capitalize">{inv.role}</TableCell>
                        <TableCell className="space-x-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void resendClientInvitation(selected.id, inv.id).then(() =>
                                queryClient.invalidateQueries({
                                  queryKey: peopleKey(selected.id),
                                }),
                              )
                            }
                          >
                            Resend
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void revokeClientInvitation(selected.id, inv.id).then(() =>
                                queryClient.invalidateQueries({
                                  queryKey: peopleKey(selected.id),
                                }),
                              )
                            }
                          >
                            Revoke
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </OpsQueryState>
        </section>
      ) : null}
    </OpsPageFrame>
  );
}
