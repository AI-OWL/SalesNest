import { NextResponse } from 'next/server'
import { libraryCreateFromDna } from '@/lib/library/libraryMockStore'

export async function POST() {
  const m = libraryCreateFromDna()
  return NextResponse.json(m, { status: 201 })
}
