import { describe, expect, it } from "vitest";

import { securityHeaders } from "./security-headers";

function headers(isDev: boolean, supabaseUrl?: string) {
  return new Map(
    securityHeaders({ supabaseUrl, isDev }).map((h) => [h.key, h.value]),
  );
}

describe("securityHeaders", () => {
  it("blocks framing", () => {
    const h = headers(false, "https://ref.supabase.co");
    expect(h.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
    expect(h.get("X-Frame-Options")).toBe("DENY");
  });

  it("allows connections to the Supabase origin only", () => {
    const csp = headers(false, "https://ref.supabase.co/path").get(
      "Content-Security-Policy",
    );
    expect(csp).toContain("connect-src 'self' https://ref.supabase.co;");
  });

  it("allows eval and websockets in development only", () => {
    const dev = headers(true).get("Content-Security-Policy");
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws:");

    const prod = headers(false).get("Content-Security-Policy");
    expect(prod).not.toContain("'unsafe-eval'");
    expect(prod).not.toContain("ws:");
  });

  it("does not throw when the Supabase URL is unset", () => {
    expect(headers(false).get("Content-Security-Policy")).toContain(
      "connect-src 'self';",
    );
  });
});
