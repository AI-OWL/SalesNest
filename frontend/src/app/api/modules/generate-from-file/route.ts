import { NextResponse } from 'next/server'
import { createJobId, registerJob } from '@/lib/library/moduleJobsMemory'

export async function POST(req: Request) {
  try {
    const form = await req.formData()
    const file = form.get('file')
    const pastedText = form.get('pastedText')
    const extract_goals = form.get('extract_goals')
    const audience = form.get('audience')
    const outcome = form.get('outcome')
    const format = form.get('format')
    const file_name = file instanceof File ? file.name : null
    const body = {
      file_name,
      pastedText: typeof pastedText === 'string' ? pastedText : '',
      extract_goals: typeof extract_goals === 'string' ? JSON.parse(extract_goals || '[]') : [],
      audience: typeof audience === 'string' ? JSON.parse(audience || '[]') : [],
      outcome: typeof outcome === 'string' ? outcome : '',
      format: typeof format === 'string' ? format : 'mixed',
    }
    const id = createJobId()
    registerJob(id, 'file', body)
    return NextResponse.json({ job_id: id })
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }
}
