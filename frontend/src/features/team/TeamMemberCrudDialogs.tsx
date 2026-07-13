'use client'

import { AlertTriangle, Loader2, Shield, UserMinus } from 'lucide-react'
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

const dialogSurface =
  'gap-0 overflow-hidden border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_48px_-24px_rgba(0,0,0,0.55)] sm:max-w-md'

const dialogHeader = 'space-y-3 px-6 pb-4 pt-6'

const dialogFooter =
  'mt-0 -mb-0 flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s1)]/40 px-6 pt-4 pb-6 sm:flex-row sm:justify-end'

function memberLabel(member: TeamMember | null | undefined): string {
  if (!member) return 'This member'
  const name = member.full_name?.trim()
  if (name && !name.includes('@')) return name
  const local = member.email?.split('@')[0]?.trim()
  return local || 'This member'
}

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
        <DialogContent className={dialogSurface}>
          <DialogHeader className={dialogHeader}>
            <div className="flex size-10 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)]">
              <Shield className="size-5" aria-hidden />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em]">Change role</DialogTitle>
              <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                Update access level for{' '}
                <span className="font-medium text-[color:var(--t1)]">{memberLabel(roleTarget)}</span>.
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 px-6 pb-6">
            {(['rep', 'admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onPendingRoleChange(r)}
                className={cn(
                  'rounded-xl border px-4 py-3 text-left transition-colors',
                  pendingRole === r
                    ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:border-[color:var(--line)] hover:bg-[color:var(--s3)]',
                )}
              >
                <p className="text-[13px] font-semibold capitalize">{r === 'rep' ? 'Sales rep' : 'Admin'}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[color:var(--t2)]">
                  {r === 'rep' ? 'Practice, connect apps' : 'Full team management'}
                </p>
              </button>
            ))}
          </div>
          <DialogFooter className={dialogFooter}>
            <Button type="button" variant="outline" className="h-9 border-[color:var(--line2)]" onClick={onRoleClose}>
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 bg-[color:var(--blue)] text-white hover:brightness-110"
              disabled={saving}
              onClick={onRoleSave}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : 'Save role'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => !open && onRemoveClose()}>
        <DialogContent className={dialogSurface}>
          <DialogHeader className={dialogHeader}>
            <div className="flex size-10 items-center justify-center rounded-xl border border-[color:color-mix(in_oklab,var(--r)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_10%,var(--s1))] text-[color:var(--r)]">
              <UserMinus className="size-5" aria-hidden />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em]">Remove from team</DialogTitle>
              <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                This person will lose access to your workspace. Their SalesNest account is not deleted.
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="space-y-3 px-6 pb-6">
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Member
              </p>
              <p className="mt-1 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                {memberLabel(removeTarget)}
              </p>
              {removeTarget?.email ? (
                <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{removeTarget.email}</p>
              ) : null}
            </div>

            <div className="flex gap-2.5 rounded-xl border border-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s1))] px-3.5 py-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[color:var(--r)]" aria-hidden />
              <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                They can be re-invited later. Any assigned training and workspace data stays with your org.
              </p>
            </div>
          </div>

          <DialogFooter className={dialogFooter}>
            <Button
              type="button"
              variant="outline"
              className="h-9 border-[color:var(--line2)]"
              onClick={onRemoveClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={onRemoveConfirm}
              className={cn(
                'h-9 border border-[color:color-mix(in_oklab,var(--r)_45%,transparent)]',
                'bg-[color:color-mix(in_oklab,var(--r)_18%,var(--s2))] text-[color:var(--r)]',
                'hover:bg-[color:color-mix(in_oklab,var(--r)_28%,var(--s2))] hover:text-[color:var(--r)]',
              )}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : 'Remove member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
