import { randomUUID } from "crypto";
import { db } from "@/lib/db";
import { auditLog } from "@/db/schema";
import { logger } from "@/lib/logger";

export type AuditEvent =
  | "auth.signup"
  | "auth.signin"
  | "auth.signout"
  | "auth.failure"
  | "todo.create"
  | "todo.update"
  | "todo.toggle"
  | "todo.delete"
  | "todo.decrypt_failure"
  | "ratelimit.blocked";

interface AuditParams {
  event: AuditEvent;
  userId?: string | null;
  resource?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Append an audit record. Never throws — audit failure must not block the
 * action. Logs a warning via pino so ops can alert on drops.
 */
export async function audit(params: AuditParams): Promise<void> {
  try {
    await db.insert(auditLog).values({
      id: randomUUID(),
      event: params.event,
      userId: params.userId ?? null,
      resource: params.resource ?? null,
      ip: params.ip ?? null,
      userAgent: params.userAgent ?? null,
      requestId: params.requestId ?? null,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      createdAt: new Date(),
    });
  } catch (err) {
    logger.warn({ err, event: params.event }, "audit write failed");
  }
}
