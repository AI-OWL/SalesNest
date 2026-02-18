'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Loader2,
  RotateCcw,
  Users,
  BookOpen,
  GraduationCap,
  TrendingUp,
  Settings,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { CoursePreview } from '@/features/hatch-admin/components/preview';
import { SetupChecklist } from '@/features/hatch-admin/components/SetupChecklist';
import { devResetProgress } from '@/features/hatch-learning/api';
import { devResetFull, devResetCurriculum } from '@/features/hatch-admin/api';

export default function HatchAdminDashboard() {
  const router = useRouter();
  const {
    enhancedDashboard,
    coursePreview,
    loading,
    loadingCoursePreview,
    initialized,
    error,
    fetchEnhancedDashboard,
    fetchCoursePreview,
  } = useHatchAdminStore();

  const [resetting, setResetting] = useState(false);
  const [resettingFull, setResettingFull] = useState(false);
  const [resettingCurriculum, setResettingCurriculum] = useState(false);

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
      fetchCoursePreview();
    }
  }, [initialized, fetchEnhancedDashboard, fetchCoursePreview]);

  const handleModuleClick = (moduleId: string) => {
    router.push(`/hatch/admin/preview/${moduleId}`);
  };

  const handleDevReset = async () => {
    if (!confirm('Reset all Hatch learning progress for your account?')) return;
    setResetting(true);
    try {
      const result = await devResetProgress();
      if (result.data?.success) {
        alert('Hatch progress reset successfully. (Learning progress only — checklist is unchanged.)');
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null, coursePreview: null });
        fetchEnhancedDashboard();
        fetchCoursePreview();
      } else {
        alert('Failed to reset: ' + (result.error || 'Unknown error'));
      }
    } catch {
      alert('Failed to reset progress');
    } finally {
      setResetting(false);
    }
  };

  const handleDevResetFull = async () => {
    if (!confirm('Reset all Hatch admin setup? This will clear all checklist progress, course, and team data.')) return;
    const includeCompanyDna = confirm('Also reset Company DNA?\n\nOK = Reset everything including Company DNA\nCancel = Keep Company DNA, reset everything else');

    setResettingFull(true);
    try {
      const result = await devResetFull(includeCompanyDna);
      if (result.data?.success) {
        alert(result.data.message);
        // Force full re-initialization
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null, coursePreview: null });
        fetchEnhancedDashboard();
        fetchCoursePreview();
      } else {
        alert('Failed to reset: ' + (result.error || 'Unknown error'));
      }
    } catch {
      alert('Failed to reset admin setup');
    } finally {
      setResettingFull(false);
    }
  };

  const handleDevResetCurriculum = async () => {
    if (!confirm('Archive current course and reset curriculum step?')) return;

    setResettingCurriculum(true);
    try {
      const result = await devResetCurriculum();
      if (result.data?.success) {
        alert(result.data.message);
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null, coursePreview: null });
        fetchEnhancedDashboard();
        fetchCoursePreview();
      } else {
        alert('Failed to reset: ' + (result.error || 'Unknown error'));
      }
    } catch {
      alert('Failed to reset curriculum');
    } finally {
      setResettingCurriculum(false);
    }
  };

  if (loading && !enhancedDashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" className="mt-4" onClick={fetchEnhancedDashboard}>
          Retry
        </Button>
      </div>
    );
  }

  if (!enhancedDashboard) return null;

  const { checklist, team_stats, course_summary, organization_name, setup_completed } =
    enhancedDashboard;

  // --- Setup incomplete: show full-page checklist ---
  if (!setup_completed) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Hatch Dashboard</h1>
          <p className="text-muted-foreground mt-0.5">{organization_name}</p>
        </div>

        <SetupChecklist
          checklist={checklist}
          onNavigate={(route) => router.push(route)}
        />

        <TestingTools
          setupComplete={false}
          resetting={resetting}
          resettingFull={resettingFull}
          resettingCurriculum={resettingCurriculum}
          onResetProgress={handleDevReset}
          onResetFull={handleDevResetFull}
          onResetCurriculum={handleDevResetCurriculum}
        />
      </div>
    );
  }

  // --- Setup complete: show full dashboard ---
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Hatch Dashboard</h1>
          <p className="text-muted-foreground mt-0.5">{organization_name}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push('/hatch/admin/settings')}
        >
          <Settings className="w-4 h-4 mr-1.5" />
          Settings
        </Button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          icon={BookOpen}
          label="Modules"
          value={course_summary.module_count}
          color="primary"
        />
        <StatCard
          icon={Users}
          label="Enrolled"
          value={team_stats.total_enrolled}
          color="accent"
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Progress"
          value={`${team_stats.avg_progress_percent}%`}
          color="success"
        />
        <StatCard
          icon={GraduationCap}
          label="Graduated"
          value={team_stats.graduated}
          color="secondary"
        />
      </div>

      {/* Course Preview Section */}
      <section className="rounded-xl border border-border bg-card/50 p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4">Course Preview</h2>

        {loadingCoursePreview && !coursePreview ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : coursePreview ? (
          <CoursePreview course={coursePreview} onModuleClick={handleModuleClick} />
        ) : (
          <div className="text-center py-12">
            <BookOpen className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">No course found</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
              Setup is complete but no course exists. Create a course to get started.
            </p>
            <Button onClick={() => router.push('/hatch/admin/course')}>Create Course</Button>
          </div>
        )}
      </section>

      {/* Team Progress Section */}
      <section className="rounded-xl border border-border bg-card/50 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-foreground">Team Progress</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/hatch/admin/team')}
          >
            View Team
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </div>

        {team_stats.total_enrolled > 0 ? (
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-muted/50">
              <p className="text-2xl font-bold text-foreground">{team_stats.in_progress}</p>
              <p className="text-sm text-muted-foreground">In Progress</p>
            </div>
            <div className="p-4 rounded-lg bg-muted/50">
              <p className="text-2xl font-bold text-foreground">{team_stats.completed}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
            <div className="p-4 rounded-lg bg-muted/50">
              <p className="text-2xl font-bold text-success">{team_stats.graduated}</p>
              <p className="text-sm text-muted-foreground">Graduated</p>
            </div>
          </div>
        ) : (
          <div className="text-center py-8">
            <Users className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              {course_summary.id
                ? 'No team members enrolled yet. Invite new hires to get started.'
                : 'Create and publish your course to start enrolling team members.'}
            </p>
            {course_summary.id && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => router.push('/hatch/admin/invite')}
              >
                Invite Team
              </Button>
            )}
          </div>
        )}
      </section>

      <TestingTools
        setupComplete={true}
        resetting={resetting}
        resettingFull={resettingFull}
        resettingCurriculum={resettingCurriculum}
        onResetProgress={handleDevReset}
        onResetFull={handleDevResetFull}
        onResetCurriculum={handleDevResetCurriculum}
      />
    </div>
  );
}

function TestingTools({
  setupComplete,
  resetting,
  resettingFull,
  resettingCurriculum,
  onResetProgress,
  onResetFull,
  onResetCurriculum,
}: {
  setupComplete: boolean;
  resetting: boolean;
  resettingFull: boolean;
  resettingCurriculum: boolean;
  onResetProgress: () => void;
  onResetFull: () => void;
  onResetCurriculum: () => void;
}) {
  return (
    <div className="p-4 rounded-xl border border-dashed border-destructive/30 bg-destructive/5">
      <h3 className="text-sm font-medium text-destructive mb-3">Testing Tools</h3>
      <div className="flex flex-wrap gap-3">
        {setupComplete && (
          <DevButton onClick={onResetProgress} loading={resetting} label="Reset My Progress" />
        )}
        <DevButton onClick={onResetFull} loading={resettingFull} label="Reset Everything" />
        {setupComplete && (
          <DevButton onClick={onResetCurriculum} loading={resettingCurriculum} label="New Course" />
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  color: 'primary' | 'accent' | 'success' | 'secondary';
}) {
  const colorClasses = {
    primary: 'bg-primary/10 text-primary',
    accent: 'bg-accent/10 text-accent',
    success: 'bg-success/10 text-success',
    secondary: 'bg-secondary/10 text-secondary',
  };

  return (
    <div className="p-4 rounded-xl bg-card border border-border">
      <div className={`w-8 h-8 rounded-lg ${colorClasses[color]} flex items-center justify-center mb-2`}>
        <Icon className="w-4 h-4" />
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function DevButton({
  onClick,
  loading,
  label,
}: {
  onClick: () => void;
  loading: boolean;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="flex items-center gap-2 rounded-md border border-destructive/30 bg-background px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <RotateCcw className="h-4 w-4" />
      )}
      {label}
    </button>
  );
}
