import { headers } from "next/headers";

export async function getRequestContext() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const userAgent = h.get("user-agent") ?? null;
  const requestId = h.get("x-request-id") ?? null;
  return { ip, userAgent, requestId };
}
