import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The site is two pages now; the old ones live on inside /demo-1. A fragment the visitor came with is kept unless the redirect has its own, so /initiatives must not.
  redirects: async () => [
    { source: '/membership', destination: '/#join', permanent: false },
    { source: '/initiatives', destination: '/about', permanent: false },
  ],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
