import { NextResponse, type NextRequest } from 'next/server'
import {
  libraryCreateManual,
  libraryGetModules,
} from '@/lib/library/libraryMockStore'
import type { ModuleCategory, ModuleStatus, TrainingModule } from '@/types/module'

function sortModules(list: TrainingModule[], sort: string | null): TrainingModule[] {
  const out = [...list]
  if (sort === 'name') {
    out.sort((a, b) => a.title.localeCompare(b.title))
    return out
  }
  if (sort === 'status') {
    const order: Record<ModuleStatus, number> = {
      live: 0,
      in_review: 1,
      draft: 2,
      archived: 3,
    }
    out.sort((a, b) => order[a.status] - order[b.status] || b.updated_at.localeCompare(a.updated_at))
    return out
  }
  out.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  return out
}

function filterModules(
  list: TrainingModule[],
  status: string | null,
  category: string | null,
  search: string | null,
): TrainingModule[] {
  let out = list
  if (status && status !== 'all') {
    if (status === 'drafts') {
      out = out.filter((m) => m.status === 'draft' || m.status === 'in_review')
    } else {
      out = out.filter((m) => m.status === (status as ModuleStatus))
    }
  }
  if (category && category !== 'all') {
    out = out.filter((m) => m.category === (category as ModuleCategory))
  }
  if (search?.trim()) {
    const q = search.trim().toLowerCase()
    out = out.filter((m) => m.title.toLowerCase().includes(q))
  }
  return out
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const category = searchParams.get('category')
  const search = searchParams.get('search')
  const sort = searchParams.get('sort')
  const data = sortModules(filterModules(libraryGetModules(), status, category, search), sort)
  return NextResponse.json(data)
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { title?: string; description?: string; category?: string }
    const m = libraryCreateManual(body)
    return NextResponse.json(m, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}
