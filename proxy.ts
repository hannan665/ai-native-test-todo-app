import { NextRequest, NextResponse } from "next/server";

/**
 * Next 16 Proxy (formerly middleware.ts). Runs before render; handles:
 *   - auth redirects for /dashboard and /auth/*
 *   - attaches a per-request x-request-id (log correlation)
 *   - adds security headers to every response
 *
 * CSP uses a per-request nonce. If you add inline <script>/<style>, read the
 * nonce from the `x-nonce` request header (see app/layout.tsx) and pass it
 * through.
 */

function securityHeaders(nonce: string, isDev: boolean) {
  // strict-dynamic + nonce means we don't have to enumerate every script host.
  // unsafe-eval is only needed in dev for React's error overlay.
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}' 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    `upgrade-insecure-requests`,
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
}

function newRequestId() {
  return crypto.randomUUID();
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get("better-auth.session_token");

  if (pathname.startsWith("/dashboard") && !sessionCookie) {
    return NextResponse.redirect(new URL("/auth/sign-in", request.url));
  }
  if (pathname.startsWith("/auth/") && sessionCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const requestId = newRequestId();
  const isDev = process.env.NODE_ENV === "development";

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  for (const [k, v] of Object.entries(securityHeaders(nonce, isDev))) {
    response.headers.set(k, v);
  }
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  // Skip static assets and image optimizer to avoid CSP-rewriting their bytes.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
