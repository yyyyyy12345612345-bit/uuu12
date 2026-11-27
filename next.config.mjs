import { fileURLToPath } from "url";
import { dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.CAPACITOR_BUILD === 'true' ? 'export' : undefined,
  trailingSlash: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: ['192.168.1.8'],
  outputFileTracingIncludes: {},
  experimental: {
    serverActions: {
      bodySizeLimit: "20mb",
    },
    optimizePackageImports: ['lucide-react', 'framer-motion', '@capacitor/core'],
  },
  turbopack: {
    root: __dirname,
  },
  compress: true,
  poweredByHeader: false,
  // These heavy Node.js-only packages cannot run on Cloudflare Workers edge.
  // Marking them external prevents them from being bundled into the CF worker.
  serverExternalPackages: process.env.CAPACITOR_BUILD === 'true' ? [] : [
    "remotion",
    "@remotion/bundler",
    "@remotion/renderer",
    "sharp",
    "@napi-rs/canvas",
    "nodemailer",
    "firebase-admin",
    "@google-cloud/storage",
  ],
  async headers() {
    if (process.env.CAPACITOR_BUILD === 'true') return [];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
        ],
      },
      {
        source: "/api/(auth|admin|send-otp|verify-otp|reset-password|forgot-password|publish|tiktok|youtube)/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
        ],
      },
      {
        source: "/renders/:path*",
        headers: [
          { key: "Content-Disposition", value: "attachment" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
      {
        source: "/apk/:path*",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      {
        source: "/:path*.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
