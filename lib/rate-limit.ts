import { db } from "@/lib/db";
import { rateLimit } from "@/db/schema";
import { and, eq } from "drizzle-orm";

interface Limit {
  bucket: string;
  max: number;
  windowSeconds: number;
}

export const LIMITS = {
  authSignin: { bucket: "auth:signin", max: 10, windowSeconds: 60 },
  authSignup: { bucket: "auth:signup", max: 5, windowSeconds: 600 },
  todoWrite: { bucket: "todo:write", max: 60, windowSeconds: 60 },
} as const satisfies Record<string, Limit>;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // epoch ms
}

/**
 * Fixed-window counter in SQLite. Single-node only; swap for Redis in prod.
 * Race conditions at window boundaries are acceptable for this use case —
 * the next request will correct the count.
 */
export async function checkRateLimit(limit: Limit, key: string): Promise<RateLimitResult> {
  const now = new Date();
  const windowMs = limit.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);

  const existing = await db
    .select()
    .from(rateLimit)
    .where(and(eq(rateLimit.bucket, limit.bucket), eq(rateLimit.key, key)))
    .limit(1);

  const row = existing[0];
  if (!row || row.windowStart.getTime() !== windowStart.getTime()) {
    await db
      .insert(rateLimit)
      .values({ bucket: limit.bucket, key, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimit.bucket, rateLimit.key],
        set: { windowStart, count: 1 },
      });
    return { allowed: true, remaining: limit.max - 1, resetAt: windowStart.getTime() + windowMs };
  }

  if (row.count >= limit.max) {
    return { allowed: false, remaining: 0, resetAt: windowStart.getTime() + windowMs };
  }

  await db
    .update(rateLimit)
    .set({ count: row.count + 1 })
    .where(and(eq(rateLimit.bucket, limit.bucket), eq(rateLimit.key, key)));

  return {
    allowed: true,
    remaining: limit.max - row.count - 1,
    resetAt: windowStart.getTime() + windowMs,
  };
}
