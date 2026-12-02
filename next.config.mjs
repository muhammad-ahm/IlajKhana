const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
];
// devIndicators: false hides the round Next.js "N" badge that only appears in development.
export default { reactStrictMode: true, poweredByHeader: false, devIndicators: false,
  // Photos are shrunk in the browser first, so uploads are small. Vercel itself caps request bodies at about 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "5mb" } }, async headers() { return [{ source: "/:path*", headers }]; } };
