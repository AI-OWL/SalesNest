import { NextResponse } from 'next/server'
import { libraryGetReps } from '@/lib/library/libraryMockStore'

export async function GET() {
  return NextResponse.json(libraryGetReps())
}
