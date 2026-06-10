'use client';

/**
 * HeatmapGrid - Grid layout for team or rep heatmap
 */
import { motion } from 'framer-motion';
import { HeatmapCell } from './HeatmapCell';
import { TeamHeatmapCell, RepHeatmapCell } from '../api';

interface TeamHeatmapGridProps {
  cells: TeamHeatmapCell[];
  skills: Array<{ id: string; name: string }>;
  reps: Array<{ id: string; name: string }>;
  onCellClick?: (repId: string, skillId: string) => void;
}

interface RepHeatmapGridProps {
  cells: RepHeatmapCell[];
  onCellClick?: (skillId: string) => void;
}

export function TeamHeatmapGrid({
  cells,
  skills,
  reps,
  onCellClick,
}: TeamHeatmapGridProps) {
  // Create a map for quick lookup
  const cellMap = new Map<string, TeamHeatmapCell>();
  cells.forEach(cell => {
    cellMap.set(`${cell.rep_id}-${cell.skill_id}`, cell);
  });

  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        {/* Header row */}
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b border-border">
          <div className="grid gap-2 p-4" style={{ gridTemplateColumns: `200px repeat(${skills.length}, minmax(120px, 1fr))` }}>
            <div className="font-semibold text-sm text-muted-foreground">Rep</div>
            {skills.map(skill => (
              <div key={skill.id} className="font-semibold text-sm text-center">
                {skill.name}
              </div>
            ))}
          </div>
        </div>

        {/* Data rows */}
        <div className="divide-y divide-border">
          {reps.map((rep, repIndex) => (
            <motion.div
              key={rep.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: repIndex * 0.05 }}
              className="grid gap-2 p-4 hover:bg-surface/50 transition-colors"
              style={{ gridTemplateColumns: `200px repeat(${skills.length}, minmax(120px, 1fr))` }}
            >
              {/* Rep name (sticky) */}
              <div className="sticky left-0 z-10 bg-background font-medium text-sm">
                {rep.name}
              </div>

              {/* Cells */}
              {skills.map(skill => {
                const cell = cellMap.get(`${rep.id}-${skill.id}`);
                return (
                  <HeatmapCell
                    key={skill.id}
                    score={cell?.score ?? 0}
                    delta={cell?.delta ?? null}
                    sampleSize={cell?.sample_size ?? 0}
                    onClick={() => cell && onCellClick?.(rep.id, skill.id)}
                  />
                );
              })}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RepHeatmapGrid({
  cells,
  onCellClick,
}: RepHeatmapGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {cells.map((cell, index) => (
        <motion.div
          key={cell.skill_id}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: index * 0.05 }}
        >
          <HeatmapCell
            score={cell.score}
            delta={cell.delta}
            sampleSize={0} // Not shown in rep view
            onClick={() => onCellClick?.(cell.skill_id)}
            className="h-32"
          />
          <div className="mt-2">
            <div className="font-semibold text-sm">{cell.skill_name}</div>
            {cell.trend_slope !== null && (
              <div className="text-xs text-muted-foreground">
                Trend: {cell.trend_slope > 0 ? '↑' : cell.trend_slope < 0 ? '↓' : '→'}
              </div>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

