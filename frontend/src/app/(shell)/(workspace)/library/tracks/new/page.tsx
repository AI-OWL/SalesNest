import Link from 'next/link'

export default function NewTrackPage() {
  return (
    <div className="p-6" style={{ color: 'var(--t1)' }}>
      <h1 className="text-lg font-semibold">Create track</h1>
      <Link href="/library" className="mt-4 inline-block text-sm font-medium" style={{ color: 'var(--blue)' }}>
        ← Back to library
      </Link>
    </div>
  )
}
