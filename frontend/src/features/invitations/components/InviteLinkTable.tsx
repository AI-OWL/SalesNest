'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Copy, Check, XCircle } from 'lucide-react';
import type { InviteLinkResponse } from '@/features/invitations/api';

interface InviteLinkTableProps {
  links: InviteLinkResponse[];
  onDeactivate: (id: string) => void;
}

function roleLabel(role: string): string {
  if (role === 'salesrep' || role === 'rep') return 'Sales Rep';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function CopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button variant="ghost" size="sm" onClick={handleCopy}>
      {copied ? (
        <Check className="w-4 h-4 text-success" />
      ) : (
        <Copy className="w-4 h-4" />
      )}
    </Button>
  );
}

export function InviteLinkTable({ links, onDeactivate }: InviteLinkTableProps) {
  if (links.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4 text-center">
        No invite links generated yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Link</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Role</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Uses</th>
            <th className="text-left py-2 px-3 font-medium text-muted-foreground">Status</th>
            <th className="text-right py-2 px-3 font-medium text-muted-foreground">Actions</th>
          </tr>
        </thead>
        <tbody>
          {links.map((link) => (
            <tr key={link.id} className="border-b border-border/50">
              <td className="py-2 px-3">
                <div className="flex items-center gap-2">
                  <code className="text-xs truncate max-w-[200px]">{link.url}</code>
                  <CopyButton url={link.url} />
                </div>
              </td>
              <td className="py-2 px-3">{roleLabel(link.role)}</td>
              <td className="py-2 px-3">
                {link.use_count}{link.max_uses ? ` / ${link.max_uses}` : ''}
              </td>
              <td className="py-2 px-3">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                    link.active
                      ? 'bg-success/10 text-success border-success/30'
                      : 'bg-muted text-muted-foreground border-border'
                  }`}
                >
                  {link.active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="py-2 px-3 text-right">
                {link.active && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeactivate(link.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    <XCircle className="w-4 h-4 mr-1" />
                    Deactivate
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
