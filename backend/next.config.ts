import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Aturan proyek ada di AGENTS.md root workspace. Jangan biarkan Next.js
  // menulis ulang AGENTS.md di dalam /backend.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
