'use client';

/**
 * CellDetailDrawer - Side panel for cell drill-down
 */
import { motion, AnimatePresence } from 'framer-motion';
import { X, TrendingUp, TrendingDown, BarChart3, Users, Award } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CellDetailResponse } from '../api';
import { cn } from '@/lib/utils';

interface CellDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  data: CellDetailResponse | null;
  isLoading?: boolean;
}

export function CellDetailDrawer({
  isOpen,
  onClose,
  data,
  isLoading = false,
}: CellDetailDrawerProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-40"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-full max-w-2xl bg-background border-l border-border z-50 overflow-y-auto"
          >
            {isLoading ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-muted-foreground">Loading...</div>
              </div>
            ) : data ? (
              <div className="p-6">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-bold">{data.skill_name}</h2>
                    <p className="text-muted-foreground">{data.rep_name}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={onClose}>
                    <X className="w-5 h-5" />
                  </Button>
                </div>

                {/* Summary Card */}
                <Card className="mb-6">
                  <CardContent className="pt-6">
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <div className="text-sm text-muted-foreground mb-1">Current Score</div>
                        <div className="text-3xl font-bold">{Math.round(data.current_score)}</div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground mb-1">Delta</div>
                        <div className="flex items-center gap-1">
                          {data.delta !== null && data.delta > 0 ? (
                            <>
                              <TrendingUp className="w-4 h-4 text-green-500" />
                              <span className="text-green-500">+{Math.round(data.delta)}</span>
                            </>
                          ) : data.delta !== null && data.delta < 0 ? (
                            <>
                              <TrendingDown className="w-4 h-4 text-red-500" />
                              <span className="text-red-500">{Math.round(data.delta)}</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground mb-1">Sample Size</div>
                        <div className="text-2xl font-semibold">{data.sample_size}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Tabs */}
                <Tabs defaultValue="overview" className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="timeseries">Trend</TabsTrigger>
                    <TabsTrigger value="sessions">Sessions</TabsTrigger>
                  </TabsList>

                  {/* Overview Tab */}
                  <TabsContent value="overview" className="mt-6">
                    <div className="space-y-6">
                      {/* Contributors */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg">Contributors</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-sm">Training</span>
                                <span className="text-sm font-semibold">
                                  {Math.round(data.contributors.training)}%
                                </span>
                              </div>
                              <div className="h-2 bg-muted rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${data.contributors.training}%` }}
                                  className="h-full bg-primary"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-sm">Hatch Analysis</span>
                                <span className="text-sm font-semibold">
                                  {Math.round(data.contributors.ai)}%
                                </span>
                              </div>
                              <div className="h-2 bg-muted rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${data.contributors.ai}%` }}
                                  className="h-full bg-secondary"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-sm">Manager Feedback</span>
                                <span className="text-sm font-semibold">
                                  {Math.round(data.contributors.feedback)}%
                                </span>
                              </div>
                              <div className="h-2 bg-muted rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${data.contributors.feedback}%` }}
                                  className="h-full bg-accent"
                                />
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Distribution */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg">Distribution</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-5 gap-4 text-center">
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">P10</div>
                              <div className="font-semibold">{Math.round(data.distribution.p10)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">P50</div>
                              <div className="font-semibold">{Math.round(data.distribution.p50)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">P90</div>
                              <div className="font-semibold">{Math.round(data.distribution.p90)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">Mean</div>
                              <div className="font-semibold">{Math.round(data.distribution.mean)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">Std Dev</div>
                              <div className="font-semibold">{Math.round(data.distribution.std)}</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </TabsContent>

                  {/* Timeseries Tab */}
                  <TabsContent value="timeseries" className="mt-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Score Trend</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {data.timeseries.length > 0 ? (
                          <div className="h-64 flex items-end gap-1">
                            {data.timeseries.map((point, index) => {
                              const maxScore = Math.max(...data.timeseries.map(p => p.score));
                              const height = (point.score / maxScore) * 100;
                              return (
                                <motion.div
                                  key={index}
                                  initial={{ height: 0 }}
                                  animate={{ height: `${height}%` }}
                                  transition={{ delay: index * 0.01 }}
                                  className="flex-1 bg-primary rounded-t"
                                  title={`${new Date(point.date).toLocaleDateString()}: ${Math.round(point.score)}`}
                                />
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-center text-muted-foreground py-12">
                            No trend data available
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Sessions Tab */}
                  <TabsContent value="sessions" className="mt-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Top Sessions</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {data.top_sessions.length > 0 ? (
                          <div className="space-y-3">
                            {data.top_sessions.map((session) => (
                              <div
                                key={session.session_id}
                                className="flex items-center justify-between p-3 border rounded-lg"
                              >
                                <div>
                                  <div className="font-medium">
                                    {new Date(session.date).toLocaleDateString()}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    Training: {Math.round(session.training_norm)}% | Hatch: {Math.round(session.ai_norm)}%
                                  </div>
                                </div>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    // Navigate to session detail
                                    window.location.href = `/history/${session.session_id}`;
                                  }}
                                >
                                  View
                                </Button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center text-muted-foreground py-12">
                            No sessions available
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full">
                <div className="text-muted-foreground">No data available</div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

