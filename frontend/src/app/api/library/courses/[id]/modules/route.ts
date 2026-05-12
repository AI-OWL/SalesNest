import { NextResponse, type NextRequest } from 'next/server'
import { libraryGetModules } from '@/lib/library/libraryMockStore'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.id)
}

/**
 * Add a module to a Hatch course (proxied to `POST /api/hatch/courses/{id}/modules`).
 * Accepts a full Hatch ModuleCreate JSON body, or legacy `{ "module_id": "<id>" }` resolved
 * via the library mock module list into title/description.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  const courseId = await getId(ctx)
  const raw = await req.text()
  let parsed: unknown
  try {
    parsed = raw ? JSON.parse(raw) : {}
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  let bodyOut = raw
  if (
    parsed &&
    typeof parsed === 'object' &&
    'module_id' in parsed &&
    !('title' in (parsed as Record<string, unknown>))
  ) {
    const mid = String((parsed as { module_id?: string }).module_id || '').trim()
    if (!mid) return NextResponse.json({ error: 'module_id required' }, { status: 400 })
    const libMod = libraryGetModules().find((m) => m.id === mid)
    if (!libMod) return NextResponse.json({ error: 'Library module not found' }, { status: 404 })
    bodyOut = JSON.stringify({
      title: libMod.title.slice(0, 500),
      description: (libMod.description || '').slice(0, 8000) || null,
      is_required: true,
      has_milestone_call: false,
      has_assessment_quiz: false,
    })
  }

  return proxyBackendAuthRequest(req, `/api/hatch/courses/${courseId}/modules`, {
    method: 'POST',
    body: bodyOut,
  })
}
