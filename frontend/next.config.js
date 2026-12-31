/** @type {import('next').NextConfig} */
// Docker image builds already pass lint/typecheck in separate CI jobs; skip the
// duplicate pass here so Next does not OOM on memory-constrained builders.
const dockerBuild = process.env.DOCKER_BUILD === '1'

const nextConfig = {
  output: 'standalone', // required for optimized Docker image
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: dockerBuild,
  },
  typescript: {
    ignoreBuildErrors: dockerBuild,
  },
  webpack: (config, { dev, isServer }) => {
    // Dev root layout client graph can be large; default chunk wait can surface as ChunkLoadError on slow disks / first compile.
    if (dev && !isServer && config.output) {
      config.output.chunkLoadTimeout = 300000
    }
    // Avoid writing large webpack pack caches to disk during dev (prevents ENOSPC 500s on low space).
    if (dev) {
      config.cache = { type: 'memory' }
    }
    // Docker/CI builds run on space-constrained runners; disable persistent webpack cache.
    if (process.env.DISABLE_WEBPACK_CACHE === '1') {
      config.cache = false
    }
    return config
  },
  // Spline is an ESM-only package — transpile it for webpack compatibility
  transpilePackages: [
    '@splinetool/react-spline',
    '@splinetool/runtime',
  ],
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@phosphor-icons/react',
      '@tanstack/react-query',
      'framer-motion',
    ],
  },
  // Links already stored in notifications, emails, and shares point at routes the app no longer serves.
  async redirects() {
    return [
      { source: '/practice-desk', destination: '/open-house', permanent: false },
      { source: '/practice-desk/:path*', destination: '/open-house', permanent: false },
      {
        source: '/dashboard/:section(clients|engagement|generation|metering|reliability|support)',
        destination: '/ops/:section',
        permanent: false,
      },
      { source: '/ops/finance', destination: '/ops/metering', permanent: false },
      { source: '/ops/marketing', destination: '/ops/leads', permanent: false },
      { source: '/ops/people', destination: '/ops/clients', permanent: false },
      { source: '/overview', destination: '/workspace', permanent: false },
      { source: '/call-capture', destination: '/home/call-insights', permanent: false },
      { source: '/leads', destination: '/notifications', permanent: false },
      { source: '/leads/:path*', destination: '/notifications', permanent: false },
    ]
  },
  // The load balancer only sends /api/* to the backend, so MCP OAuth discovery is forwarded here.
  async rewrites() {
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/+$/, '')
    return ['oauth-protected-resource', 'oauth-authorization-server'].flatMap((doc) => [
      { source: `/.well-known/${doc}`, destination: `${api}/api/mcp/.well-known/${doc}` },
      { source: `/.well-known/${doc}/api/mcp`, destination: `${api}/api/mcp/.well-known/${doc}` },
    ])
  },
  // Allow Spline to load scenes from their CDN
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'unsafe-none',
          },
        ],
      },
    ]
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // Must match the URL users open (e.g. http://EC2_IP:3000) — see docs/AUTH_AWS_SUPABASE.md
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.slack-edge.com', pathname: '/**' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/**' },
      { protocol: 'https', hostname: 'prod.spline.design', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'plus.unsplash.com', pathname: '/**' },
    ],
  },
}

module.exports = nextConfig
