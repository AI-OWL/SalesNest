'use client';

/**
 * Skill Heatmap Page
 * 
 * Main page for viewing team and individual skill heatmaps
 */
import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { FilterBar, HeatmapFilters } from '@/features/heatmap/components/FilterBar';
import { TeamHeatmapGrid, RepHeatmapGrid } from '@/features/heatmap/components/HeatmapGrid';
import { CellDetailDrawer } from '@/features/heatmap/components/CellDetailDrawer';
import {
  getTeamHeatmap,
  getRepHeatmap,
  getCellDetail,
  TeamHeatmapResponse,
  RepHeatmapResponse,
  CellDetailResponse,
} from '@/features/heatmap/api';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';

export default function HeatmapPage() {
  const { user, role } = useAuthStore();
  const [filters, setFilters] = useState<HeatmapFilters>({ timeRange: '30d' });
  const [teamData, setTeamData] = useState<TeamHeatmapResponse | null>(null);
  const [repData, setRepData] = useState<RepHeatmapResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<{ repId: string; skillId: string } | null>(null);
  const [cellDetail, setCellDetail] = useState<CellDetailResponse | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'team' | 'rep'>('team');

  // Determine view mode based on user role
  useEffect(() => {
    // Managers/Admins can see team view; SalesReps see their own view.
    const canViewTeam = role === 'manager' || role === 'admin' || role === 'superadmin';
    setViewMode(canViewTeam ? 'team' : 'rep');
  }, [role, user]);

  // Load heatmap data
  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        if (viewMode === 'team') {
          const data = await getTeamHeatmap(filters);
          setTeamData(data);
        } else {
          const data = await getRepHeatmap(undefined, filters);
          setRepData(data);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load heatmap data');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [filters, viewMode]);

  // Load cell detail when selected
  useEffect(() => {
    if (!selectedCell) {
      setCellDetail(null);
      return;
    }

    const loadDetail = async () => {
      setIsDetailLoading(true);
      try {
        const detail = await getCellDetail(
          selectedCell.repId,
          selectedCell.skillId,
          filters
        );
        setCellDetail(detail);
      } catch (err) {
        console.error('Failed to load cell detail:', err);
      } finally {
        setIsDetailLoading(false);
      }
    };

    loadDetail();
  }, [selectedCell, filters]);

  const handleCellClick = (repId: string, skillId: string) => {
    setSelectedCell({ repId, skillId });
  };

  const handleRepCellClick = (skillId: string) => {
    if (user?.id) {
      setSelectedCell({ repId: user.id, skillId });
    }
  };

  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={['manager', 'admin', 'superadmin']} redirectTo="/">
        <AppShell>
          <div className="container mx-auto p-6 space-y-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">Skill Heatmap</h1>
              <p className="text-muted-foreground">
                Visualize strengths and weaknesses across skills and reps
              </p>
            </div>

            {/* Filters */}
            <FilterBar
              filters={filters}
              onChange={setFilters}
            />

            {/* Error State */}
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Empty State */}
            {!isLoading && !error && viewMode === 'rep' && repData && repData.cells.length === 0 && (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground">
                    No skill data available for this period. Complete training sessions to see your skill heatmap.
                  </p>
                </CardContent>
              </Card>
            )}

            {!isLoading && !error && viewMode === 'team' && teamData && teamData.cells.length === 0 && (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground">
                    No team skill data available for this period.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Loading State */}
            {isLoading ? (
              <Card>
                <CardContent className="p-6">
                  <div className="space-y-4">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Team Heatmap */}
                {viewMode === 'team' && teamData && (
                  <Card>
                    <CardContent className="p-0">
                      <TeamHeatmapGrid
                        cells={teamData.cells}
                        skills={teamData.skills}
                        reps={teamData.reps}
                        onCellClick={handleCellClick}
                      />
                    </CardContent>
                  </Card>
                )}

                {/* Rep Heatmap */}
                {viewMode === 'rep' && repData && (
                  <Card>
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <h2 className="text-xl font-semibold">{repData.rep_name}</h2>
                        <p className="text-sm text-muted-foreground">
                          {new Date(repData.period_start).toLocaleDateString()} -{' '}
                          {new Date(repData.period_end).toLocaleDateString()}
                        </p>
                      </div>
                      <RepHeatmapGrid
                        cells={repData.cells}
                        onCellClick={handleRepCellClick}
                      />
                    </CardContent>
                  </Card>
                )}
              </>
            )}

            {/* Cell Detail Drawer */}
            <CellDetailDrawer
              isOpen={!!selectedCell}
              onClose={() => setSelectedCell(null)}
              data={cellDetail}
              isLoading={isDetailLoading}
            />
          </div>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}

