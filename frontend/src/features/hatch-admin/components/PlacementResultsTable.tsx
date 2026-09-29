'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import {
  type AdminPlacementResults,
  getAdminPlacementResults,
} from '@/features/hatch-placement/api';

interface PlacementResultsTableProps {
  className?: string;
}

export function PlacementResultsTable({
  className,
}: PlacementResultsTableProps) {
  const [data, setData] = useState<AdminPlacementResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    setLoading(true);
    setError(null);
    const result = await getAdminPlacementResults();
    if (result.error) {
      setError(result.error);
      setLoading(false);
      return;
    }
    setData(result.data);
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-destructive text-sm">{error}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={loadResults}>
          Retry
        </Button>
      </div>
    );
  }

  if (!data || data.results.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground text-sm">
          No placement attempts yet.
        </p>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-foreground">
          Placement Results
        </h3>
        <span className="text-sm text-muted-foreground">
          {data.total_count} total
        </span>
      </div>

      <div className="rounded-lg border border-border overflow-hidden">
        <table className="sn-table-05 w-full">
          <thead>
            <tr className="bg-muted/30 border-b border-border">
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Rep
              </th>
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Status
              </th>
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Quiz
              </th>
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Calls
              </th>
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Skipped
              </th>
              <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {data.results.map((row) => (
              <tr
                key={row.attempt_id}
                className="border-b border-border last:border-0 hover:bg-muted/10"
              >
                <td className="px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {row.user_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.user_email}
                    </p>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge
                    variant={
                      row.status === 'completed' ? 'success' : 'warning'
                    }
                    size="sm"
                  >
                    {row.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {row.quiz_score !== null
                    ? `${Math.round(row.quiz_score * 100)}%`
                    : '-'}
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {row.calls_completed}/3
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {row.skipped_count}/{row.total_modules}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {row.completed_at
                    ? new Date(row.completed_at).toLocaleDateString()
                    : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
