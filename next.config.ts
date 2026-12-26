import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Treat every client as one that needs metadata in the initial <head>. By
  // default Next streams it into the body, where a crawler could miss
  // `nosnippet` and show spoilers in search results.
  htmlLimitedBots: /.*/,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
};

export default nextConfig;
