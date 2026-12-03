/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/:path*`,
      },
    ];
  },
  webpack: (config, { isServer, dev }) => {
    // Fix module resolution for packages using exports field subpaths (e.g., react-grid-layout/react)
    // In dev mode, webpack may not fully resolve package.json exports subpaths
    if (dev && !isServer) {
      const path = require('path');
      config.resolve.alias = {
        ...config.resolve.alias,
        'react-grid-layout/react': path.join(__dirname, 'node_modules', 'react-grid-layout', 'dist', 'react.mjs'),
      };
    }
    return config;
  },
};

module.exports = nextConfig;