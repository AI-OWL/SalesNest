import { NextResponse } from 'next/server'
import { createJobId, registerJob } from '@/lib/library/moduleJobsMemory'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const id = createJobId()
    registerJob(id, 'wizard', body)
    return NextResponse.json({ job_id: id })
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}
