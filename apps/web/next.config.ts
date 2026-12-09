import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const workspaceEnvPath = resolve(process.cwd(), "../../.env");
if (existsSync(workspaceEnvPath)) {
  process.loadEnvFile(workspaceEnvPath);
}

const publicStorageUrl =
  process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT ?? "http://localhost:9000";
const firebaseAuthEmulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?.trim();
const firebaseAuthEmulatorOrigin = firebaseAuthEmulatorHost
  ? new URL(
      /^https?:\/\//i.test(firebaseAuthEmulatorHost)
        ? firebaseAuthEmulatorHost
        : `http://${firebaseAuthEmulatorHost}`,
    ).origin
  : "";
const firebaseAuthDomainOrigin = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}`
  : "";
const apiOrigin = process.env.NEXT_PUBLIC_API_URL
  ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
  : "";

let storageHost = "localhost";
let storageProtocol: "http" | "https" = "http";
let storagePort = "9000";

try {
  const parsed = new URL(publicStorageUrl);
  storageHost = parsed.hostname;
  storageProtocol = parsed.protocol === "https:" ? "https" : "http";
  storagePort = parsed.port;
} catch {
  storageHost = "localhost";
  storageProtocol = "http";
  storagePort = "9000";
}

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://*.firebaseapp.com ${firebaseAuthDomainOrigin} ${firebaseAuthEmulatorOrigin}`,
  `frame-src 'self' https://accounts.google.com https://*.firebaseapp.com ${firebaseAuthDomainOrigin} ${firebaseAuthEmulatorOrigin}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://lh3.googleusercontent.com https://api.maptiler.com https://*.maptiler.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org ${storageProtocol}://${storageHost}${storagePort ? `:${storagePort}` : ""}`,
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} https://api.maptiler.com https://*.maptiler.com https://*.sentry.io https://*.ingest.sentry.io https://apis.google.com https://accounts.google.com https://www.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseapp.com ${firebaseAuthDomainOrigin} ${firebaseAuthEmulatorOrigin} ws:`,
  "worker-src 'self' blob:",
].join("; ");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_MAP_STYLE_URL:
      process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
      (process.env.MAPTILER_API_KEY
        ? `https://api.maptiler.com/maps/streets-v4/style.json?key=${process.env.MAPTILER_API_KEY}`
        : ""),
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "",
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST ?? "",
  },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: storageProtocol,
        hostname: storageHost,
        ...(storagePort ? { port: storagePort } : {}),
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
    ];
  },
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
