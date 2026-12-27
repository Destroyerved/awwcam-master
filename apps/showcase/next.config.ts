import type { NextConfig } from 'next';

const config: NextConfig = {
  // The repository has its own package-lock.json further up; this folder is a project of its own
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // Without these, "next dev" writes an AGENTS.md into this folder
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Only the photobooth uses the camera, and only this site itself
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
      { source: '/(looks|scenes|app)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
    ];
  },
};

export default config;
