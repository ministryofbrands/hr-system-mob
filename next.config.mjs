import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pins the workspace root to this folder. Without this, Turbopack
  // auto-detects the root by walking up for the nearest lockfile — if a
  // stray package-lock.json/yarn.lock sits in a parent folder (e.g. your
  // Downloads or home directory on Windows), it silently picks that
  // instead and prints a "workspace root" warning.
  turbopack: {
    root: __dirname,
  },
  serverExternalPackages: ["pdfkit", "fontkit"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob: https://*.tile.openstreetmap.org https://unpkg.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://ipwho.is https://ipapi.co; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self';",
          },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
            : []),
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Permanent redirect: old /companies URL → new /developer-super-admin
      {
        source: "/companies",
        destination: "/developer-super-admin",
        permanent: true,
      },
      {
        source: "/companies/:path*",
        destination: "/developer-super-admin/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
