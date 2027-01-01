// next.config.ts
import path from 'path'
import type { NextConfig } from 'next'

// Everywhere the browser may load from or talk to. Anything else is refused, so a script or form
// that someone managed to slip in has nowhere to send what it collects.
const CONTENT_SECURITY_POLICY = {
  'default-src': ["'self'"],
  // Next.js puts its start-up scripts in the page itself; its development server also uses eval.
  'script-src': [
    "'self'", "'unsafe-inline'",
    'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/', // only if Firebase is set to check sign-ins
    ...(process.env.NODE_ENV === 'development' ? ["'unsafe-eval'"] : []),
  ],
  'style-src': ["'self'", "'unsafe-inline'"],
  // The resources page shows pictures from many sites.
  'img-src': ["'self'", 'data:', 'blob:', 'https:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': [
    "'self'",
    'https://*.googleapis.com', // Firebase sign-in, database and storage
    'https://*.firebasestorage.app',
    'https://docs.google.com', 'https://*.googleusercontent.com', // the prayer times sheet
    'https://api.alquran.cloud', // verse text in the message editor
    ...(process.env.NODE_ENV === 'development' ? ['ws:', 'http://127.0.0.1:*', 'http://localhost:*'] : []),
  ],
  'frame-src': ['https://www.google.com', 'https://maps.google.com'], // the Eid prayer map
  'worker-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
}
const policy = (extra: Record<string, string[]> = {}) =>
  Object.entries({ ...CONTENT_SECURITY_POLICY, ...extra }).map(([name, values]) => `${name} ${values.join(' ')}`).join('; ')

const nextConfig: NextConfig = {
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'Content-Security-Policy', value: policy() },
        ],
      },
      {
        // No other site may show these pages inside its own, where clicks can be hijacked. The
        // display is left out: signage software often shows a page this way, and there is nothing on it to click.
        source: '/((?!display(?:/|$)).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: policy({ 'frame-ancestors': ["'none'"] }) },
        ],
      },
    ]
  },

  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
    resolveAlias: {
      '@public': path.resolve(__dirname, 'public'),
    },
    rules: {
      '*.svg': {
        loaders: ['@svgr/webpack'],
        as: '*.js',
      },
    },
  },

  // expose the basePath/assetPrefix here if you need it later
  // basePath: '/my-app',
  // assetPrefix: '/my-app/',

  webpack(config) {
    // 1) register the @public alias
    config.resolve.alias = {
      // preserve any existing aliases
      ...(config.resolve.alias ?? {}),
      '@public': path.resolve(__dirname, 'public'),
    }

    // 2) add SVGR so `.svg` imports work
    config.module.rules.push({
      test: /\.svg$/i,
      issuer: /\.[jt]sx?$/,
      use: ['@svgr/webpack'],
    })

    return config
  },
}

export default nextConfig
