/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // Keep proposal metadata in the head and resolve notFound before streaming.
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      {
        source: "/embed/graph",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com",
          },
        ],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/*": [
      "./submodules/EIPs/EIPS/*.md",
      "./submodules/ERCs/ERCS/*.md",
      "./submodules/RIPs/RIPS/*.md",
      "./submodules/CAIPs/CAIPs/*.md",
    ],
  },
};

export default nextConfig;
