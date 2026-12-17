import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Next.js встраивает инлайн-скрипты гидрации, поэтому без nonce-мидлвары нужен 'unsafe-inline'.
// В dev ещё 'unsafe-eval' (React Refresh) и ws: (HMR). Главное здесь — запрет фреймов,
// плагинов и чужих источников: хаб не грузит ничего со сторонних доменов.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // QR с киоска сканирует системная камера телефона — самому хабу камера и гео не нужны.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  ...(process.env.HUB_TURBOPACK_WORKER_THREADS === "1" && {
    experimental: { turbopackPluginRuntimeStrategy: "forceWorkerThreads" },
  }),
  // SQLite-драйвер с нативным модулем — не бандлим, грузим из node_modules.
  serverExternalPackages: ["@libsql/client", "libsql"],
  devIndicators: false,
  poweredByHeader: false,


  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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
