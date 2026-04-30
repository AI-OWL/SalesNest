import { NextResponse } from 'next/server'

/** Stub file analysis for upload flow step 2. */
export async function POST(req: Request) {
  try {
    const form = await req.formData()
    const file = form.get('file')
    const name = file instanceof File ? file.name : 'document'
    const size = file instanceof File ? file.size : 0
    const page_count = Math.max(1, Math.min(48, Math.ceil(size / 50_000) + 3))
    return NextResponse.json({
      page_count,
      detected_topics: ['Objections', 'Discovery', 'Positioning', 'Follow-up'].slice(0, Math.min(4, page_count % 4 + 2)),
      file_name: name,
    })
  } catch {
    return NextResponse.json({ page_count: 1, detected_topics: [], file_name: '' })
  }
}
