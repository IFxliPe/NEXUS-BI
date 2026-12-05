/**
 * HTTP security headers for every page, wired in next.config.ts `headers()`.
 *
 * CSP without nonces (Next.js guide "Without Nonces"): 'unsafe-inline' scripts
 * stay allowed because the theme boot script and Next's inline payloads run
 * before hydration. Nonces would force dynamic rendering of every page.
 */

// DEV ONLY: the landing slabs video and poster are hosted by a third party.
// Remove with the remotePatterns entry in next.config.ts when our own video
// replaces it (M10).
const LANDING_MEDIA_HOST = "https://d2ol7oe51mr4n9.cloudfront.net";

export type Header = { key: string; value: string };

function apiOrigin(apiBaseUrl: string): string | null {
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return null;
  }
}

export function buildSecurityHeaders(apiBaseUrl: string, isDev: boolean): Header[] {
  const api = apiOrigin(apiBaseUrl);
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${LANDING_MEDIA_HOST}`,
    `media-src 'self' ${LANDING_MEDIA_HOST}`,
    "font-src 'self'",
    `connect-src 'self'${api ? ` ${api}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ];
}
