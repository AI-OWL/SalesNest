'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Copy, Check } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { InviteMemberRow } from '../../components/InviteMemberRow';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import type { TeamInvite } from '@/types/onboarding';

export default function TeamStep4Page() {
  const router = useRouter();
  const { invitations, setInvitations, teamSize } = useOnboardingStore();
  const [copied, setCopied] = useState(false);

  // Initialize with one empty row if empty
  const rows: TeamInvite[] =
    invitations.length > 0
      ? invitations
      : [{ email: '', role: 'rep' }];

  function updateRow(index: number, field: 'email' | 'role', value: string) {
    const updated = [...rows];
    updated[index] = { ...updated[index], [field]: value };
    setInvitations(updated);
  }

  function addRow() {
    setInvitations([...rows, { email: '', role: 'rep' }]);
  }

  function removeRow(index: number) {
    const updated = rows.filter((_, i) => i !== index);
    setInvitations(updated.length > 0 ? updated : [{ email: '', role: 'rep' }]);
  }

  function handleCopyLink() {
    const link = `${window.location.origin}/onboarding/invite/PLACEHOLDER`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const filledInvites = rows.filter((r) => r.email.trim() !== '');
  const freeSlots = 3;
  const isPaid = (teamSize ?? 0) > freeSlots;

  return (
    <>
      <OnboardingProgress step={4} totalSteps={5} pathLabel="Team Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Invite your team
        </h2>
        <p className="text-sm text-muted-foreground">
          Add team members now or invite them later from settings.
        </p>

        {isPaid && (
          <Alert className="text-sm">
            Free plan includes {freeSlots} team members. Upgrade for unlimited
            seats.
          </Alert>
        )}

        <div className="space-y-2">
          {rows.map((invite, idx) => (
            <InviteMemberRow
              key={idx}
              email={invite.email}
              role={invite.role}
              onEmailChange={(email) => updateRow(idx, 'email', email)}
              onRoleChange={(role) => updateRow(idx, 'role', role)}
              onRemove={() => removeRow(idx)}
              canRemove={rows.length > 1}
            />
          ))}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={addRow}>
            <Plus className="h-3 w-3 mr-1" />
            Add Another
          </Button>
          <Button variant="outline" size="sm" onClick={handleCopyLink}>
            {copied ? (
              <>
                <Check className="h-3 w-3 mr-1" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3 w-3 mr-1" />
                Copy Invite Link
              </>
            )}
          </Button>
        </div>

        <Button
          onClick={() => router.push('/onboarding/team/step-5')}
          className="w-full"
        >
          {filledInvites.length > 0
            ? `Continue with ${filledInvites.length} invite${filledInvites.length > 1 ? 's' : ''}`
            : 'Skip for Now'}
        </Button>
      </div>
    </>
  );
}
