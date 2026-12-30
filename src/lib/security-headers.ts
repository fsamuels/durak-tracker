/**
 * Response headers applied to every route from next.config.ts.
 *
 * `script-src` needs 'unsafe-inline' because Next.js streams inline bootstrap
 * scripts and layout.tsx has one of its own; a nonce would have to be threaded
 * through the proxy. The policy still blocks scripts from other origins,
 * framing, plugins, `<base>` hijacking and off-site form posts.
 */
export function securityHeaders({
  supabaseUrl,
  isDev,
}: {
  supabaseUrl: string | undefined;
  isDev: boolean;
}): { key: string; value: string }[] {
  const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : "";

  const csp = [
    "default-src 'self'",
    // React's dev build uses eval for debugging; production does not.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Avatars come from whichever host each OAuth provider uses.
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src 'self' ${supabaseOrigin}${isDev ? " ws:" : ""}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    // For browsers that predate frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Claim links carry their token in the path; keep it out of referrers.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}
