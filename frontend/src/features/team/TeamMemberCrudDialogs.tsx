'use client'

import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TeamMember } from '@/features/settings/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type TeamMemberCrudDialogsProps = {
  roleTarget: TeamMember | null
  removeTarget: TeamMember | null
  pendingRole: 'rep' | 'admin'
  saving: boolean
  onPendingRoleChange: (role: 'rep' | 'admin') => void
  onRoleClose: () => void
  onRemoveClose: () => void
  onRoleSave: () => void
  onRemoveConfirm: () => void
}

export function TeamMemberCrudDialogs({
  roleTarget,
  removeTarget,
  pendingRole,
  saving,
  onPendingRoleChange,
  onRoleClose,
  onRemoveClose,
  onRoleSave,
  onRemoveConfirm,
}: TeamMemberCrudDialogsProps) {
  return (
    <>
      <Dialog open={Boolean(roleTarget)} onOpenChange={(open) => !open && onRoleClose()}>
        <DialogContent className="border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription className="text-[color:var(--t2)]">
              Update access level for {roleTarget?.full_name}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 py-2">
            {(['rep', 'admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onPendingRoleChange(r)}
                className={cn(
                  'rounded-xl border px-4 py-3 text-left transition-colors',
                  pendingRole === r
                    ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:border-[color:var(--line)]',
                )}
              >
                <p className="text-[13px] font-semibold capitalize">{r === 'rep' ? 'Sales rep' : 'Admin'}</p>
                <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
                  {r === 'rep' ? 'Practice, connect apps' : 'Full team management'}
                </p>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onRoleClose}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={onRoleSave}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : 'Save role'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => !open && onRemoveClose()}>
        <DialogContent className="border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove from team</DialogTitle>
            <DialogDescription className="text-[color:var(--t2)]">
              {removeTarget?.full_name} will lose access to this workspace. Their account is not deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onRemoveClose}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={saving} onClick={onRemoveConfirm}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : 'Remove member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
