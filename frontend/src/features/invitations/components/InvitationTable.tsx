'use client';

import { Button } from '@/components/ui/button';
import { XCircle } from 'lucide-react';
import type { InvitationResponse } from '@/features/invitations/api';

interface InvitationTableProps {
  invitations: InvitationResponse[];
  onRevoke: (id: string) => void;
}

function roleLabel(role: string): string {
  if (role === 'salesrep' || role === 'rep') return 'Sales Rep';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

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
      <p className="text-sm text-muted-foreground py-4 text-center">
        No invitations sent yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Email</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Role</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Status</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Sent</th>
            <th className="text-right py-2 px-3 font-medium text-muted-foreground">Actions</th>
          </tr>
        </thead>
        <tbody>
          {invitations.map((inv) => (
            <tr key={inv.id} className="border-b border-border/50">
              <td className="py-2 px-3">{inv.email}</td>
              <td className="py-2 px-3">{roleLabel(inv.role)}</td>
              <td className="py-2 px-3">
                <StatusBadge status={inv.status} />
              </td>
              <td className="py-2 px-3 text-muted-foreground">
                {new Date(inv.created_at).toLocaleDateString()}
              </td>
              <td className="py-2 px-3 text-right">
                {inv.status === 'pending' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRevoke(inv.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    <XCircle className="w-4 h-4 mr-1" />
                    Revoke
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
