'use client'

/**
 * CRM Sync Progress
 *
 * Displays real-time sync progress.
 */
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Loader2, CheckCircle, XCircle, Users } from 'lucide-react'
import type { CRMSyncProgress as SyncProgress } from '@/types'

interface CRMSyncProgressProps {
  progress: SyncProgress | null
  providerName: string
}

export function CRMSyncProgress({
  progress,
  providerName,
}: CRMSyncProgressProps) {
  if (!progress) return null

  const isComplete = progress.type === 'complete'
  const isError = progress.type === 'error'
  const progressPercent = progress.contacts_total
    ? Math.round((progress.contacts_fetched / progress.contacts_total) * 100)
    : 0

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {isComplete ? (
            <CheckCircle className="w-4 h-4 text-green-500" />
          ) : isError ? (
            <XCircle className="w-4 h-4 text-destructive" />
          ) : (
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
          )}
          {isComplete
            ? `${providerName} Sync Complete`
            : isError
            ? `${providerName} Sync Error`
            : `Syncing ${providerName}...`}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Progress message */}
        {progress.message && (
          <p className="text-sm text-muted-foreground">{progress.message}</p>
        )}

        {/* Progress bar (if we know total) */}
        {progress.contacts_total && !isError && (
          <div className="space-y-1">
            <Progress value={progressPercent} className="h-2" />
            <p className="text-xs text-muted-foreground text-right">
              {progress.contacts_fetched} / {progress.contacts_total}
            </p>
          </div>
        )}

        {/* Stats */}
        <div className="flex gap-4 text-sm">
          <div className="flex items-center gap-1">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span>{progress.contacts_fetched} fetched</span>
          </div>
          {progress.contacts_created > 0 && (
            <div className="text-green-600">
              +{progress.contacts_created} created
            </div>
          )}
          {progress.contacts_updated > 0 && (
            <div className="text-blue-600">
              {progress.contacts_updated} updated
            </div>
          )}
          {progress.contacts_skipped > 0 && (
            <div className="text-muted-foreground">
              {progress.contacts_skipped} skipped
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
