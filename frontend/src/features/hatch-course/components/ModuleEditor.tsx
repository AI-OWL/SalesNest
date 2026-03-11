'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  HelpCircle,
  Phone,
  Save,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ContentBlockEditor } from './ContentBlockEditor';
import { CallBlockEditor } from './CallBlockEditor';

interface ModuleEditorProps {
  moduleId: string;
  courseId: string;
}

export function ModuleEditor({ moduleId, courseId }: ModuleEditorProps) {
  const {
    course,
    currentModule,
    saving,
    generatingContent,
    fetchCourse,
    fetchModule,
    updateModule,
    addContentBlock,
    generateContent,
  } = useHatchCourseStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isRequired, setIsRequired] = useState(true);
  const [hasMilestoneCall, setHasMilestoneCall] = useState(false);
  const [hasAssessmentQuiz, setHasAssessmentQuiz] = useState(false);
  const [status, setStatus] = useState('draft');

  // Load course then find module
  useEffect(() => {
    fetchCourse(courseId);
  }, [courseId, fetchCourse]);

  useEffect(() => {
    if (course) {
      fetchModule(moduleId);
    }
  }, [course, moduleId, fetchModule]);

  // Sync local state from currentModule
  useEffect(() => {
    if (currentModule) {
      setTitle(currentModule.title);
      setDescription(currentModule.description ?? '');
      setIsRequired(currentModule.is_required);
      setHasMilestoneCall(currentModule.has_milestone_call);
      setHasAssessmentQuiz(currentModule.has_assessment_quiz);
      setStatus(currentModule.status);
    }
  }, [currentModule]);

  const handleSave = async () => {
    await updateModule(courseId, moduleId, {
      title,
      description: description || null,
      is_required: isRequired,
      has_milestone_call: hasMilestoneCall,
      has_assessment_quiz: hasAssessmentQuiz,
      status,
    });
    // Refresh course data to keep content blocks in sync
    await fetchCourse(courseId);
  };

  const handleStatusToggle = () => {
    setStatus((prev) => (prev === 'ready' ? 'draft' : 'ready'));
  };

  const handleAddBlock = async (
    blockType: 'intro' | 'read' | 'quiz' | 'interactive_call',
  ) => {
    const nextIndex = currentModule?.content_blocks?.length ?? 0;
    await addContentBlock(moduleId, {
      block_type: blockType,
      order_index: nextIndex,
      content: {},
    });
    await fetchCourse(courseId);
  };

  const handleRegenerate = async () => {
    await generateContent(courseId, moduleId);
  };

  if (!currentModule) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Loading module...</p>
      </div>
    );
  }

  const sortedBlocks = [...(currentModule.content_blocks || [])].sort(
    (a, b) => a.order_index - b.order_index,
  );

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Link
          href="/hatch/admin/course"
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Course
        </Link>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </div>

      {/* Title & Description */}
      <div className="space-y-4 p-6 rounded-xl bg-card border border-border">
        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Module Title</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter module title"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what this module covers"
            rows={3}
            className="flex w-full rounded-lg border-2 border-border bg-background px-4 py-2 text-base transition-all duration-200 placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
      </div>

      {/* Status & Toggles */}
      <div className="flex flex-wrap gap-3 p-6 rounded-xl bg-card border border-border">
        <Button
          variant={status === 'ready' ? 'success' : 'outline'}
          size="sm"
          onClick={handleStatusToggle}
        >
          <CheckCircle2 className="w-4 h-4" />
          {status === 'ready' ? 'Ready' : 'Mark as Ready'}
        </Button>

        <Button
          variant={isRequired ? 'default' : 'outline'}
          size="sm"
          onClick={() => setIsRequired((prev) => !prev)}
        >
          {isRequired ? 'Required' : 'Optional'}
        </Button>
      </div>

      {/* Content Blocks */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Content Blocks</h2>

        {sortedBlocks.length === 0 && (
          <div className="p-8 rounded-xl border-2 border-dashed border-border text-center">
            <p className="text-muted-foreground">
              No content blocks yet. Add blocks below to build this module.
            </p>
          </div>
        )}

        {sortedBlocks.map((block) => (
          <ContentBlockEditor
            key={block.id}
            block={block}
            moduleId={moduleId}
            courseId={courseId}
          />
        ))}

        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddBlock('intro')}
            disabled={saving}
          >
            <BookOpen className="w-4 h-4" />
            Add Intro Block
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddBlock('read')}
            disabled={saving}
          >
            <HelpCircle className="w-4 h-4" />
            Add Read Block
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddBlock('quiz')}
            disabled={saving}
          >
            <HelpCircle className="w-4 h-4" />
            Add Quiz Block
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddBlock('interactive_call')}
            disabled={saving}
          >
            <Phone className="w-4 h-4" />
            Add Practice Call
          </Button>
        </div>
      </div>

      {/* Milestone Call */}
      <div className="p-6 rounded-xl bg-card border border-border space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Phone className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Milestone Call</h2>
          </div>
          <Button
            variant={hasMilestoneCall ? 'default' : 'outline'}
            size="sm"
            onClick={() => setHasMilestoneCall((prev) => !prev)}
          >
            {hasMilestoneCall ? 'Enabled' : 'Enable'}
          </Button>
        </div>
        {hasMilestoneCall && currentModule.milestone_call_config && (
          <CallBlockEditor
            content={{
              scenario: (currentModule.milestone_call_config as any)?.scenario ?? '',
              persona_config: (currentModule.milestone_call_config as any)?.persona_config ?? {},
              duration_seconds: (currentModule.milestone_call_config as any)?.duration_seconds ?? 300,
              objectives: (currentModule.milestone_call_config as any)?.objectives ?? [],
            }}
            onChange={(content) => {
              updateModule(courseId, moduleId, { milestone_call_config: content });
            }}
            isMilestone
          />
        )}
      </div>

      {/* Assessment Quiz */}
      <div className="p-6 rounded-xl bg-card border border-border space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Assessment Quiz</h2>
          </div>
          <Button
            variant={hasAssessmentQuiz ? 'default' : 'outline'}
            size="sm"
            onClick={() => setHasAssessmentQuiz((prev) => !prev)}
          >
            {hasAssessmentQuiz ? 'Enabled' : 'Enable'}
          </Button>
        </div>
        {hasAssessmentQuiz && (
          <p className="text-sm text-muted-foreground">
            An assessment quiz will be generated for this module when content is generated.
          </p>
        )}
      </div>

      {/* Regenerate Content */}
      <div className="flex justify-end">
        <Button
          variant="outline"
          onClick={handleRegenerate}
          disabled={generatingContent}
        >
          <RefreshCw className={`w-4 h-4 ${generatingContent ? 'animate-spin' : ''}`} />
          {generatingContent ? 'Regenerating...' : 'Regenerate Content'}
        </Button>
      </div>
    </div>
  );
}
