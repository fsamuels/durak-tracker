import type { NextConfig } from "next";

import { collectBuildInfo } from "./src/lib/collect-build-info";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  env: {
    // Commit SHA, build time, codebase trivia and coverage for the About
    // page, computed once when the config loads (see src/lib/collect-build-info.ts)
    // and inlined at build time — read back via readBuildInfo().
    BUILD_INFO: JSON.stringify(collectBuildInfo(process.cwd())),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          isDev: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};

export default nextConfig;
