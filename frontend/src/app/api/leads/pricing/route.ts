import { NextResponse } from 'next/server'
import { isPersonalEmailDomain } from '@/lib/marketing/workEmail'

type Body = {
  firstName?: string
  lastName?: string
  email?: string
  jobTitle?: string
  companySize?: string
  challenges?: string
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : ''
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : ''
  const companySize = typeof body.companySize === 'string' ? body.companySize.trim() : ''
  const challenges = typeof body.challenges === 'string' ? body.challenges.trim() : ''

  if (!firstName || !lastName || !email || !jobTitle || !companySize) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  if (isPersonalEmailDomain(email)) {
    return NextResponse.json(
      { error: 'Please use your work email address.' },
      { status: 400 },
    )
  }

  return NextResponse.json({ ok: true })
}
