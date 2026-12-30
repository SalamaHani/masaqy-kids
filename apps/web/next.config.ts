import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // the design system ships TypeScript source
  transpilePackages: ['@masaqy/ui'],
  experimental: {
    // image uploads in the admin (5 MB) go through server actions
    serverActions: { bodySizeLimit: '6mb' },
  },
};

export default nextConfig;
