/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['sharp', 'googleapis'],
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
  },
  images: { unoptimized: true },
};

export default nextConfig;
