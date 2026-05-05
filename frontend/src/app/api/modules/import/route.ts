import { NextResponse, type NextRequest } from 'next/server'
import { libraryGetModules, libraryImportModules } from '@/lib/library/libraryMockStore'
import type { TrainingModule } from '@/types/module'

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const file = form.get('file')
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: 'file required' }, { status: 400 })
  }
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = file.type.includes('json') || text.trim().startsWith('[') ? JSON.parse(text) : null
  } catch {
    parsed = null
  }
  if (!Array.isArray(parsed)) {
    return NextResponse.json({ error: 'Invalid JSON (expected TrainingModule[])' }, { status: 400 })
  }
  const before = libraryGetModules().length
  libraryImportModules(parsed as TrainingModule[])
  const after = libraryGetModules().length
  return NextResponse.json({ imported: after - before, modules: libraryGetModules() })
}
