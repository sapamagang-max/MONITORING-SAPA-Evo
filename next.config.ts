import type { NextConfig } from "next";

const isProdExport =
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_STATIC_EXPORT !== "0";

const rustHoBackendUrl = (
  process.env.RUST_HO_URL || "http://127.0.0.1:8080"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  ...(isProdExport
    ? {
        output: "export",
        trailingSlash: true,
        images: {
          unoptimized: true,
        },
      }
    : {
        async rewrites() {
          return [
            {
              source: "/api/:path*",
              destination: `${rustHoBackendUrl}/api/:path*`,
            },
          ];
        },
      }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
