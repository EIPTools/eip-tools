/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  optimizeFonts: true,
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
  experimental: {
    outputFileTracingIncludes: {
      "/*": [
        "./submodules/EIPs/EIPS/*.md",
        "./submodules/ERCs/ERCS/*.md",
        "./submodules/RIPs/RIPS/*.md",
        "./submodules/CAIPs/CAIPs/*.md",
      ],
    },
  },
};

export default nextConfig;
