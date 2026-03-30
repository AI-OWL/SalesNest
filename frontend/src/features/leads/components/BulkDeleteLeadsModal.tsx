'use client'

import { RefreshCw, X } from 'lucide-react'

interface BulkDeleteLeadsModalProps {
  count: number
  isOpen: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
  isDeleting: boolean
}

export function BulkDeleteLeadsModal({
  count,
  isOpen,
  onClose,
  onConfirm,
  isDeleting,
}: BulkDeleteLeadsModalProps) {
  if (!isOpen || count < 1) return null

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card rounded-2xl w-full max-w-md shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-bold text-foreground">DELETE LEADS</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <p className="text-muted-foreground mb-4 text-sm">
            Are you sure you want to delete{' '}
            <span className="font-bold text-foreground">{count}</span> selected lead
            {count === 1 ? '' : 's'}? This action{' '}
            <span className="font-bold text-foreground">cannot be undone</span>.
          </p>
          <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-4 mb-6">
            <p className="text-sm text-foreground">
              All scouting data and practice history linked to these leads may be removed or
              disconnected.
            </p>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-5 py-2.5 rounded-full font-bold text-sm text-muted-foreground bg-muted hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting}
              className="px-5 py-2.5 rounded-full font-bold text-sm text-destructive-foreground bg-destructive hover:bg-destructive/90 shadow-lg shadow-destructive/25 transition-all flex items-center gap-2"
            >
              {isDeleting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Deleting…
                </>
              ) : (
                `Delete ${count} lead${count === 1 ? '' : 's'}`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
