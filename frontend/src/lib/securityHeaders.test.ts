import { describe, expect, test } from "vitest";
import { buildSecurityHeaders } from "./securityHeaders";

function header(list: { key: string; value: string }[], key: string): string | undefined {
  return list.find((item) => item.key === key)?.value;
}

function directive(csp: string, name: string): string | undefined {
  return csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `) || part === name);
}

describe("buildSecurityHeaders", () => {
  const prod = buildSecurityHeaders("http://localhost:8000", false);
  const csp = header(prod, "Content-Security-Policy") ?? "";

  test("sends the fixed hardening headers", () => {
    expect(header(prod, "X-Content-Type-Options")).toBe("nosniff");
    expect(header(prod, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(header(prod, "X-Frame-Options")).toBe("DENY");
    expect(header(prod, "Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
  });

  test("CSP locks framing, plugins, base and forms", () => {
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "base-uri")).toBe("base-uri 'self'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
  });

  test("CSP lets the page call the API origin only", () => {
    expect(directive(csp, "connect-src")).toBe("connect-src 'self' http://localhost:8000");
    const withPath = buildSecurityHeaders("https://api.example.com/base/", false);
    expect(directive(header(withPath, "Content-Security-Policy") ?? "", "connect-src")).toBe(
      "connect-src 'self' https://api.example.com",
    );
  });

  test("unsafe-eval only in development", () => {
    expect(directive(csp, "script-src")).not.toContain("'unsafe-eval'");
    const dev = header(buildSecurityHeaders("http://localhost:8000", true), "Content-Security-Policy") ?? "";
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
  });

  test("a malformed API URL falls back to same origin", () => {
    const broken = header(buildSecurityHeaders("not a url", false), "Content-Security-Policy") ?? "";
    expect(directive(broken, "connect-src")).toBe("connect-src 'self'");
  });
});
