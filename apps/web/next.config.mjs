/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

// API origin we call from RSC and the client. Default for local dev.
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const apiOrigin = (() => {
  try {
    return new URL(apiUrl).origin;
  } catch {
    return "http://localhost:3001";
  }
})();

// CSP. Notes:
// - `'unsafe-inline'` on script-src is required by Next 15 RSC streaming
//   chunks until we wire a per-request nonce middleware. Tracked as TODO.
// - `'unsafe-inline'` on style-src covers Tailwind dynamic classes and
//   TipTap inline style attrs that DOMPurify whitelists.
// - frame-src allows the YouTube embedded player (rel=0 variant).
// - img-src is broad `https:` because Brave returns thumbnails from
//   arbitrary CDNs; tighten by moving thumbnails through a server proxy.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (isProd ? "" : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin}`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
  "media-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  isProd ? "upgrade-insecure-requests" : "",
]
  .filter(Boolean)
  .join("; ");

// Wider CSP for the /web-search route — needs to load Google's
// Programmable Search Engine bootstrap (cse.js + gstatic assets) and
// embed Google's results iframe. Scoped to this one route so the
// strict default CSP still applies everywhere else.
const cseCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cse.google.com https://www.google.com https://*.gstatic.com" +
    (isProd ? "" : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline' https://www.google.com https://*.gstatic.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://*.gstatic.com",
  `connect-src 'self' ${apiOrigin} https://cse.google.com https://www.google.com https://*.googleusercontent.com`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://cse.google.com https://www.google.com https://*.googleusercontent.com",
  "media-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://www.google.com",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  isProd ? "upgrade-insecure-requests" : "",
]
  .filter(Boolean)
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

if (isProd) {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  });
}

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@kubertube/config",
    "@kubertube/core",
    "@kubertube/api-types",
  ],
  experimental: {
    typedRoutes: true,
  },
  async headers() {
    const cseHeaders = securityHeaders.map((h) =>
      h.key === "Content-Security-Policy" ? { ...h, value: cseCsp } : h,
    );
    return [
      // Order matters: the later rule wins on header-key collision,
      // so put the route-specific override AFTER the catch-all.
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/web-search/:path*",
        headers: cseHeaders,
      },
      {
        source: "/web-search",
        headers: cseHeaders,
      },
    ];
  },
};

export default nextConfig;
