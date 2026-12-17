import type { NextConfig } from "next";
import { version } from "./package.json";

// The web app's version, sent as X-Client-Version so the backend's logs say
// which build made a request: package.json's version, plus the commit when
// the host provides it (Vercel or Render), e.g. 0.1.0+a1b2c3d.
const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.RENDER_GIT_COMMIT ?? "").slice(0, 7);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: commit ? `${version}+${commit}` : version,
  },
};

export default nextConfig;
