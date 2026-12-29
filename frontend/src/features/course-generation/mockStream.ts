import type { CourseConfig, GenerationEvent, SyllabusModule, SyllabusOutline } from '@/features/course-generation/types'

export function buildMockSyllabus(config: CourseConfig): SyllabusOutline {
  const titles = [...config.must_include]
  while (titles.length < config.module_count) titles.push(`Module ${titles.length + 1}`)
  const modules: SyllabusModule[] = titles.slice(0, config.module_count).map((title, index) => ({
    id: `mod-${index + 1}`,
    title,
    summary: `${config.goal} Focus: ${title}.`,
    learning_objectives: [`Apply ${title} with a customer`, config.goal],
    planned_media: [
      config.media.diagrams ? 'diagram' : '',
      config.media.images ? 'image' : '',
      config.media.interactive_quizzes && config.assessment !== 'none' ? 'quiz' : '',
      config.media.code_blocks ? 'lab' : '',
    ].filter(Boolean),
  }))
  return { title: config.title, goal: config.goal, modules }
}

export async function* mockGenerationStream(
  config: CourseConfig,
  syllabus: SyllabusOutline,
  jobId: string,
  courseId: string,
): AsyncGenerator<GenerationEvent> {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  yield {
    type: 'status',
    stage: 'planning',
    status: 'running',
    message: 'Finalizing module graph and prompts',
    job_id: jobId,
    course_id: courseId,
  }
  await wait(350)
  const sources =
    config.source_mode === 'closed_book'
      ? []
      : [
          { url: 'https://automobiles.honda.com', domain: 'automobiles.honda.com', title: 'Honda' },
          { url: 'https://hondanews.com', domain: 'hondanews.com', title: 'Honda News' },
        ]
  if (config.source_mode !== 'closed_book') {
    yield { type: 'search', stage: 'research', status: 'running', message: 'Searched the web', job_id: jobId, course_id: courseId }
    await wait(280)
    yield {
      type: 'browse',
      stage: 'research',
      status: 'running',
      message: `Browsed ${sources.length} pages`,
      source_count: sources.length,
      sources,
      job_id: jobId,
      course_id: courseId,
    }
    await wait(280)
  } else {
    yield {
      type: 'extract',
      stage: 'research',
      status: 'running',
      message: `Parsed ${config.source_docs.length || config.source_urls.length} uploaded sources`,
      source_count: config.source_docs.length || config.source_urls.length,
      job_id: jobId,
      course_id: courseId,
    }
    await wait(280)
  }
  yield {
    type: 'status',
    stage: 'media',
    status: 'running',
    message: 'Generating diagrams and visual specs',
    source_count: sources.length,
    sources,
    job_id: jobId,
    course_id: courseId,
  }
  await wait(280)
  for (const courseModule of syllabus.modules) {
    yield {
      type: 'compile',
      stage: 'assembly',
      status: 'running',
      message: `Compiling ${courseModule.title}...`,
      module_id: courseModule.id,
      module_title: courseModule.title,
      source_count: sources.length,
      sources,
      job_id: jobId,
      course_id: courseId,
    }
    await wait(320)
    yield {
      type: 'compile',
      stage: 'assembly',
      status: 'complete',
      message: `Compiled ${courseModule.title}`,
      module_id: courseModule.id,
      module_title: courseModule.title,
      source_count: sources.length,
      sources,
      job_id: jobId,
      course_id: courseId,
    }
  }
  yield {
    type: 'course_complete',
    stage: 'assembly',
    status: 'complete',
    message: 'Course ready',
    source_count: sources.length,
    sources,
    job_id: jobId,
    course_id: courseId,
  }
}
