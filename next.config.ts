import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Không để lộ header "X-Powered-By".
  poweredByHeader: false,
};

export default nextConfig;
