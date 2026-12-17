import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      { source: "/admin/:path*", destination: "/gestion/admin/:path*", permanent: true },
      { source: "/cuenta/:path*", destination: "/gestion/cuenta/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
