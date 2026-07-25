import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project. Without this, Next.js walks up
  // the directory tree looking for lockfiles and can infer a much larger
  // root (e.g. the user's home directory) if a stray lockfile ever shows up
  // above this folder — the dev-server file watcher then tries to traverse
  // that entire tree, which is a known cause of severe memory/CPU spikes.
  outputFileTracingRoot: path.join(__dirname),
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
