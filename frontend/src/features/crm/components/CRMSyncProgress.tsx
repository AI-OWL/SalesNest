'use client'

/**
 * CRM Sync Progress Component
 *
 * Displays real-time sync progress for CRM data imports
 */
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react'

interface CRMSyncProgressProps {
  provider: string
  progress: any // Use any to avoid type issues since the exact structure varies
}

export function CRMSyncProgress({ provider, progress }: CRMSyncProgressProps) {
  const isComplete = progress?.type === 'complete'
  const isError = progress?.type === 'error'
  
  // Try to get percentage from various possible property names
  const percentage = progress?.percentage || progress?.percent || 0

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {isComplete ? (
            <CheckCircle className="w-5 h-5 text-green-600" />
          ) : isError ? (
            <AlertCircle className="w-5 h-5 text-red-600" />
          ) : (
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          )}
          <span className="font-medium text-sm">
            {isComplete 
              ? `${provider} sync complete` 
              : isError
              ? `${provider} sync failed`
              : `Syncing ${provider}...`}
          </span>
        </div>
        {!isError && percentage > 0 && (
          <span className="text-sm text-muted-foreground">
            {percentage}%
          </span>
        )}
      </div>

      {!isComplete && !isError && (
        <div className="w-full bg-blue-100 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${percentage}%` }}
          />
        </div>
      )}

      {progress?.message && (
        <p className="text-xs text-muted-foreground mt-2">{progress.message}</p>
      )}
    </div>
  )
}