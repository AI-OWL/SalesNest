import { Award, CheckCircle, ExternalLink } from 'lucide-react'

interface PageProps { params: Promise<{ hash: string }> }

async function getCert(hash: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
  try {
    const res = await fetch(`${API_URL}/api/cert/${hash}`, { cache: 'no-store' })
    if (!res.ok) return null
    return res.json()
  } catch { return null }
}

export default async function CertPage({ params }: PageProps) {
  const { hash } = await params
  const cert = await getCert(hash)

  if (!cert) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0F1A' }}>
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto" style={{ background: 'rgba(229,57,53,0.12)' }}>
            <Award className="w-8 h-8 text-red-400" />
          </div>
          <h1 className="text-xl font-bold text-white">Certificate Not Found</h1>
          <p className="text-sm" style={{ color: '#8B90A7' }}>This certificate hash is invalid or does not exist.</p>
          <a href={`${process.env.NEXT_PUBLIC_APP_URL || 'https://salesnest.ai'}/verify/${hash}`}
             className="text-xs underline" style={{ color: '#8B90A7' }}>
            Try verification endpoint
          </a>
        </div>
      </div>
    )
  }

  const issued = new Date(cert.issued_at).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric'
  })

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: '#0D0F1A' }}>
      <div
        className="w-full max-w-lg rounded-3xl border overflow-hidden"
        style={{ background: '#141624', borderColor: 'rgba(255,255,255,0.1)' }}
      >
        {/* Header */}
        <div className="p-8 text-center border-b" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(229,57,53,0.12)' }}>
            <Award className="w-8 h-8" style={{ color: '#E53935' }} />
          </div>
          <p className="text-xs uppercase tracking-widest font-semibold mb-2" style={{ color: '#8B90A7' }}>
            SalesNest — Certificate of Achievement
          </p>
          <p className="text-sm mb-3" style={{ color: '#8B90A7' }}>This certifies that</p>
          <h1 className="text-3xl font-black mb-2" style={{ color: '#F1F3F9' }}>{cert.user_name}</h1>
          <p className="text-sm mb-3" style={{ color: '#8B90A7' }}>has successfully completed</p>
          <h2 className="text-2xl font-bold mb-1" style={{ color: '#E53935' }}>{cert.track_name}</h2>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 p-6" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="text-center">
            <p className="text-2xl font-black" style={{ color: '#F1F3F9' }}>{cert.avg_score}</p>
            <p className="text-xs" style={{ color: '#8B90A7' }}>Avg OCEAN Score</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black" style={{ color: '#F1F3F9' }}>{cert.calls_completed}</p>
            <p className="text-xs" style={{ color: '#8B90A7' }}>Calls Completed</p>
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold" style={{ color: '#F1F3F9' }}>{issued}</p>
            <p className="text-xs" style={{ color: '#8B90A7' }}>Issued Date</p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 flex items-center justify-between">
          <div>
            <p className="text-xs mb-1" style={{ color: '#555B75' }}>Verification ID</p>
            <p className="text-xs font-mono" style={{ color: '#8B90A7' }}>{hash}</p>
          </div>
          <a
            href={`/verify/${hash}`}
            className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-80"
            style={{ color: '#22C55E' }}
          >
            <CheckCircle className="w-3.5 h-3.5" />
            Verified
          </a>
        </div>
      </div>
    </div>
  )
}
