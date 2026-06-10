'use client';

/**
 * FilterBar - Filter controls for heatmap
 */
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface HeatmapFilters {
  team_id?: string;
  role_id?: string;
  start_date?: string;
  end_date?: string;
  timeRange?: '7d' | '30d' | '90d' | 'custom';
}

interface FilterBarProps {
  filters: HeatmapFilters;
  onChange: (filters: HeatmapFilters) => void;
  teams?: Array<{ id: string; name: string }>;
  roles?: Array<{ id: string; name: string }>;
  className?: string;
}

export function FilterBar({
  filters,
  onChange,
  teams = [],
  roles = [],
  className,
}: FilterBarProps) {
  const [localFilters, setLocalFilters] = useState<HeatmapFilters>(filters);

  // Debounced apply
  useEffect(() => {
    const timer = setTimeout(() => {
      onChange(localFilters);
    }, 250);

    return () => clearTimeout(timer);
  }, [localFilters, onChange]);

  const handleTimeRangeChange = (range: '7d' | '30d' | '90d' | 'custom') => {
    const endDate = new Date();
    const startDate = new Date();
    
    if (range === '7d') {
      startDate.setDate(endDate.getDate() - 7);
    } else if (range === '30d') {
      startDate.setDate(endDate.getDate() - 30);
    } else if (range === '90d') {
      startDate.setDate(endDate.getDate() - 90);
    }

    setLocalFilters({
      ...localFilters,
      timeRange: range,
      start_date: range !== 'custom' ? startDate.toISOString() : undefined,
      end_date: range !== 'custom' ? endDate.toISOString() : undefined,
    });
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-4 p-4 bg-surface rounded-lg border', className)}>
      {/* Time Range */}
      <div className="flex items-center gap-2">
        <Calendar className="w-4 h-4 text-muted-foreground" />
        <Select
          value={localFilters.timeRange || '30d'}
          onValueChange={handleTimeRangeChange}
        >
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="90d">Last 90 days</SelectItem>
            <SelectItem value="custom">Custom</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Team Filter */}
      {teams.length > 0 && (
        <Select
          value={localFilters.team_id || 'all'}
          onValueChange={(value) =>
            setLocalFilters({ ...localFilters, team_id: value === 'all' ? undefined : value })
          }
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All Teams" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Teams</SelectItem>
            {teams.map(team => (
              <SelectItem key={team.id} value={team.id}>
                {team.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Role Filter */}
      {roles.length > 0 && (
        <Select
          value={localFilters.role_id || 'all'}
          onValueChange={(value) =>
            setLocalFilters({ ...localFilters, role_id: value === 'all' ? undefined : value })
          }
        >
          <SelectTrigger className="w-32">
            <SelectValue placeholder="All Roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            {roles.map(role => (
              <SelectItem key={role.id} value={role.id}>
                {role.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Custom Date Range (if custom selected) */}
      {localFilters.timeRange === 'custom' && (
        <>
          <input
            type="date"
            value={localFilters.start_date ? new Date(localFilters.start_date).toISOString().split('T')[0] : ''}
            onChange={(e) =>
              setLocalFilters({
                ...localFilters,
                start_date: e.target.value ? new Date(e.target.value).toISOString() : undefined,
              })
            }
            className="px-3 py-2 rounded-md border border-border bg-background text-sm"
          />
          <span className="text-muted-foreground">to</span>
          <input
            type="date"
            value={localFilters.end_date ? new Date(localFilters.end_date).toISOString().split('T')[0] : ''}
            onChange={(e) =>
              setLocalFilters({
                ...localFilters,
                end_date: e.target.value ? new Date(e.target.value).toISOString() : undefined,
              })
            }
            className="px-3 py-2 rounded-md border border-border bg-background text-sm"
          />
        </>
      )}
    </div>
  );
}

