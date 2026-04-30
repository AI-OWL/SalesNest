import { NextResponse } from 'next/server'
import { libraryGetTracks } from '@/lib/library/libraryMockStore'

export async function GET() {
  return NextResponse.json(libraryGetTracks())
}
