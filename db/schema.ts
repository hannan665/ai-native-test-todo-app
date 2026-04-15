import { sqliteTable, text, integer, index, primaryKey } from "drizzle-orm/sqlite-core";

// ─── Users ───────────────────────────────────────────────────────────────────
// BetterAuth manages this table. We define it here so Drizzle knows about it
// for migrations and so our todo foreign key can reference it.

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", {
    mode: "timestamp",
  }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", {
    mode: "timestamp",
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }),
  updatedAt: integer("updated_at", { mode: "timestamp" }),
});

// ─── Todos ───────────────────────────────────────────────────────────────────

export const todos = sqliteTable(
  "todos",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    encryptedTitle: text("encrypted_title").notNull(),
    isCompleted: integer("is_completed", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("todos_user_id_idx").on(table.userId),
    index("todos_created_at_idx").on(table.createdAt),
  ]
);

// ─── Audit log ───────────────────────────────────────────────────────────────
// Append-only. Do not expose write helpers that UPDATE or DELETE from here.

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id"),
    event: text("event").notNull(),
    resource: text("resource"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    // Request id lets you correlate a log line with server logs (pino).
    requestId: text("request_id"),
    metadata: text("metadata"), // JSON-serialized extra context
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("audit_log_user_id_idx").on(table.userId),
    index("audit_log_event_idx").on(table.event),
    index("audit_log_created_at_idx").on(table.createdAt),
  ]
);

// ─── Rate limit buckets ──────────────────────────────────────────────────────
// Simple fixed-window counter keyed by (bucket, key). Not distributed, but
// sufficient for single-node deployments. For multi-node use Redis/Upstash.

export const rateLimit = sqliteTable(
  "rate_limit",
  {
    bucket: text("bucket").notNull(), // e.g. "auth:signin", "todo:write"
    key: text("key").notNull(), // e.g. ip address or user id
    windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.bucket, table.key] })]
);
