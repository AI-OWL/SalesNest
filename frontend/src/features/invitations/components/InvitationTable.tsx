'use client';

import { Button } from '@/components/ui/button';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { XCircle } from 'lucide-react';
import type { InvitationResponse } from '@/features/invitations/api';
import { formatRoleLabel } from '@/features/team/teamMemberUtils';

interface InvitationTableProps {
  invitations: InvitationResponse[];
  onRevoke: (id: string) => void;
}

const roleLabel = formatRoleLabel;

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-warning/10 text-warning border-warning/30',
    accepted: 'bg-success/10 text-success border-success/30',
    cancelled: 'bg-destructive/10 text-destructive border-destructive/30',
    expired: 'bg-muted text-muted-foreground border-border',
  };

  const label = status === 'cancelled' ? 'revoked' : status;

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
        styles[status] || styles.expired
      }`}
    >
      {label}
    </span>
  );
}

export function InvitationTable({ invitations, onRevoke }: InvitationTableProps) {
  if (invitations.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        No invitations sent yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-[10px] border border-[color:var(--line2)]">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Sent</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invitations.map((inv, index) => (
            <AnimatedTableRow key={inv.id} index={index}>
              <TableCell className="font-medium">{inv.email}</TableCell>
              <TableCell>{roleLabel(inv.role)}</TableCell>
              <TableCell>
                <StatusBadge status={inv.status} />
              </TableCell>
              <TableCell className="text-muted-foreground text-[color:var(--t2)]">
                {new Date(inv.created_at).toLocaleDateString()}
              </TableCell>
              <TableCell className="text-right">
                {inv.status === 'pending' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRevoke(inv.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    <XCircle className="mr-1 h-4 w-4" />
                    Revoke
                  </Button>
                ) : null}
              </TableCell>
            </AnimatedTableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
