import { auth } from "@/server/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { checkRateLimit, LIMITS } from "@/lib/rate-limit";
import { errorResponse } from "@/lib/api-response";
import { getRequestContext } from "@/lib/request-context";
import { audit } from "@/server/services/audit.service";

const handler = toNextJsHandler(auth);

function limitFor(pathname: string) {
  if (pathname.includes("/sign-up")) return LIMITS.authSignup;
  if (pathname.includes("/sign-in") || pathname.includes("/sign-out")) return LIMITS.authSignin;
  return null;
}

export async function GET(request: Request) {
  return handler.GET(request);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const limit = limitFor(url.pathname);
  if (limit) {
    const ctx = await getRequestContext();
    const key = ctx.ip ?? "unknown";
    const rl = await checkRateLimit(limit, key);
    if (!rl.allowed) {
      await audit({ event: "ratelimit.blocked", resource: url.pathname, ...ctx });
      return errorResponse("Too many requests", 429, {
        "Retry-After": Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000)).toString(),
      });
    }
  }
  return handler.POST(request);
}
