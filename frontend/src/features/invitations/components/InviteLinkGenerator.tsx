'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Link2, Copy, Check } from 'lucide-react';
import type { InviteLinkResponse } from '@/features/invitations/api';

interface InviteLinkGeneratorProps {
  onGenerate: (config: {
    role: string;
    max_uses?: number | null;
    expires_in_days?: number | null;
    hatch_required: boolean;
  }) => Promise<InviteLinkResponse | null>;
  sending: boolean;
  disabled?: boolean;
}

export function InviteLinkGenerator({ onGenerate, sending, disabled }: InviteLinkGeneratorProps) {
  const [role, setRole] = useState('salesrep');
  const [maxUses, setMaxUses] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('');
  const [hatchRequired, setHatchRequired] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    const result = await onGenerate({
      role,
      max_uses: maxUses ? parseInt(maxUses) : null,
      expires_in_days: expiresInDays ? parseInt(expiresInDays) : null,
      hatch_required: hatchRequired,
    });
    if (result) {
      setGeneratedUrl(result.url);
    }
  };

  const handleCopy = async () => {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4 md:items-end">
        <div className="space-y-2">
          <Label>Role</Label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={disabled || sending}
            className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="salesrep">Sales Rep</option>
            <option value="manager">Manager</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label>Max uses</Label>
          <Input
            type="number"
            placeholder="Unlimited"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            disabled={disabled || sending}
            min={1}
            className="h-10 w-full"
          />
        </div>

        <div className="space-y-2">
          <Label>Expires in (days)</Label>
          <Input
            type="number"
            placeholder="Never"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            disabled={disabled || sending}
            min={1}
            className="h-10 w-full"
          />
        </div>

        <div className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            id="hatch-required-link"
            checked={hatchRequired}
            onChange={(e) => setHatchRequired(e.target.checked)}
            disabled={disabled || sending}
            className="h-4 w-4 rounded border-border accent-emerald-600 dark:accent-emerald-500"
          />
          <Label htmlFor="hatch-required-link" className="text-sm">
            Require Hatch
          </Label>
        </div>
      </div>

      <div className="flex gap-2">
        <Button onClick={handleGenerate} disabled={disabled || sending} className="gap-2 font-semibold">
          {sending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating…
            </>
          ) : (
            <>
              <Link2 className="h-4 w-4" />
              Generate link
            </>
          )}
        </Button>
      </div>

      {generatedUrl && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/60 p-3">
          <code className="flex-1 text-sm truncate">{generatedUrl}</code>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
          >
            {copied ? (
              <Check className="w-4 h-4 text-success" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
