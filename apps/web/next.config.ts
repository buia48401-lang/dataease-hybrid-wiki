import type { NextConfig } from "next";

const API_INTERNAL = (
  process.env.HYBRID_API_INTERNAL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://127.0.0.1:4100"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  transpilePackages: ["@hybrid/contracts"],
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  async rewrites() {
    return [
      { source: "/api/overview", destination: `${API_INTERNAL}/api/overview` },
      { source: "/api/documents/:path*", destination: `${API_INTERNAL}/api/documents/:path*` },
      { source: "/api/documents", destination: `${API_INTERNAL}/api/documents` },
      { source: "/api/wiki/:path*", destination: `${API_INTERNAL}/api/wiki/:path*` },
      { source: "/api/wiki", destination: `${API_INTERNAL}/api/wiki` },
      { source: "/api/graph/:path*", destination: `${API_INTERNAL}/api/graph/:path*` },
      { source: "/api/graph", destination: `${API_INTERNAL}/api/graph` },
      { source: "/api/qa/:path*", destination: `${API_INTERNAL}/api/qa/:path*` },
      { source: "/api/qa", destination: `${API_INTERNAL}/api/qa` },
      { source: "/api/evaluation/:path*", destination: `${API_INTERNAL}/api/evaluation/:path*` },
      { source: "/api/settings/:path*", destination: `${API_INTERNAL}/api/settings/:path*` },
      { source: "/api/mappings/:path*", destination: `${API_INTERNAL}/api/mappings/:path*` },
      { source: "/api/changes/:path*", destination: `${API_INTERNAL}/api/changes/:path*` },
      { source: "/health", destination: `${API_INTERNAL}/health` },
    ];
  },
};

export default nextConfig;
