/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone', // required for optimized Docker image
  reactStrictMode: true,
  webpack: (config, { dev, isServer }) => {
    // Dev root layout client graph can be large; default chunk wait can surface as ChunkLoadError on slow disks / first compile.
    if (dev && !isServer && config.output) {
      config.output.chunkLoadTimeout = 300000
    }
    return config
  },
  // Spline is an ESM-only package — transpile it for webpack compatibility
  transpilePackages: ['@splinetool/react-spline', '@splinetool/runtime'],
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@phosphor-icons/react',
      '@tanstack/react-query',
      'framer-motion',
    ],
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
  /** Browser URL stays `/companydna`; page is served from `app/(workspace)/company-dna/` (shared shell in `(workspace)/layout`). */
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/companydna', destination: '/company-dna' },
        { source: '/companydna/:path*', destination: '/company-dna/:path*' },
      ],
    }
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.slack-edge.com', pathname: '/**' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/**' },
      { protocol: 'https', hostname: 'prod.spline.design', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
    ],
  },
}

module.exports = nextConfig
