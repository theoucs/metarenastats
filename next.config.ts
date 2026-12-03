import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Site figé (MAR_FROZEN=1, voir src/lib/frozen.ts) : les pages lisent
  // data/frozen/ avec fs, que le traçage de Next.js ne voit pas tout seul.
  outputFileTracingIncludes: {
    "/*": ["./data/frozen/snapshots/**/*", "./data/frozen/patches.json", "./data/frozen/meta.json"],
    "/**": ["./data/frozen/snapshots/**/*", "./data/frozen/patches.json", "./data/frozen/meta.json"],
    "/players/**": ["./data/frozen/players.json"],
  },
};

export default nextConfig;
