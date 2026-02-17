/**
 * Training Session Card Component
 */
import { TrainingSession } from '@/types'
import { formatDate, formatDuration } from '@/lib/utils'

interface SessionCardProps {
  session: TrainingSession
  onSelect?: (session: TrainingSession) => void
}

export function SessionCard({ session, onSelect }: SessionCardProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'in_progress':
        return 'bg-yellow-100 text-yellow-800'
      case 'abandoned':
        return 'bg-muted text-foreground'
      default:
        return 'bg-muted text-foreground'
    }
  }

  return (
    <div
      className="border rounded-lg p-4 hover:shadow-lg transition-shadow cursor-pointer"
      onClick={() => onSelect?.(session)}
    >
      <div className="flex justify-between items-start mb-2">
        <div>
          <p className="text-sm text-muted-foreground">{formatDate(session.started_at)}</p>
          <p className="text-sm font-medium capitalize">{session.session_type} Session</p>
        </div>
        <span className={`px-2 py-1 text-xs rounded ${getStatusColor(session.status)}`}>
          {session.status.replace('_', ' ')}
        </span>
      </div>

      {session.duration_seconds && (
        <p className="text-sm text-muted-foreground">
          Duration: {formatDuration(session.duration_seconds)}
        </p>
      )}

      {session.scores && (
        <div className="mt-3 pt-3 border-t">
          <p className="text-sm font-medium mb-1">Overall Score</p>
          <div className="flex items-center">
            <div className="flex-1 bg-muted rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full"
                style={{ width: `${session.scores.overall}%` }}
              />
            </div>
            <span className="ml-2 text-sm font-bold">{session.scores.overall}%</span>
          </div>
        </div>
      )}
    </div>
  )
}
