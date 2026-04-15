import { db } from "@/lib/db";
import { todos } from "@/db/schema";
import { encrypt, decrypt } from "@/lib/crypto";
import { eq, and, desc } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "@/lib/logger";
import { audit } from "./audit.service";

/**
 * Todo service — all business logic for todo CRUD.
 *
 * Every method takes a userId and enforces ownership. Encryption uses a
 * per-user HKDF-derived key with the row id bound as AAD.
 */

export async function createTodo(userId: string, title: string) {
  const id = randomUUID();
  const encryptedTitle = encrypt({ plaintext: title, userId, rowId: id });
  const now = new Date();

  await db.insert(todos).values({
    id,
    userId,
    encryptedTitle,
    isCompleted: false,
    createdAt: now,
    updatedAt: now,
  });

  return { id, title, isCompleted: false, createdAt: now.toISOString(), updatedAt: now.toISOString() };
}

export async function listTodos(userId: string) {
  const rows = await db
    .select()
    .from(todos)
    .where(eq(todos.userId, userId))
    .orderBy(desc(todos.createdAt));

  const decrypted: Array<{
    id: string;
    title: string;
    isCompleted: boolean;
    createdAt: string;
    updatedAt: string;
  }> = [];

  for (const row of rows) {
    try {
      const title = decrypt({ packed: row.encryptedTitle, userId, rowId: row.id });
      decrypted.push({
        id: row.id,
        title,
        isCompleted: row.isCompleted,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      });
    } catch (err) {
      // A decrypt failure means tamper, key loss, or corruption. Audit but
      // don't leak ciphertext or block rendering the remaining rows.
      logger.error({ err, todoId: row.id, userId }, "todo decrypt failed");
      await audit({
        event: "todo.decrypt_failure",
        userId,
        resource: row.id,
      });
    }
  }

  return decrypted;
}

export async function updateTodo(
  userId: string,
  todoId: string,
  patch: { title?: string; isCompleted?: boolean }
) {
  const existing = await db
    .select()
    .from(todos)
    .where(and(eq(todos.id, todoId), eq(todos.userId, userId)))
    .limit(1);

  const row = existing[0];
  if (!row) return null;

  const update: Partial<typeof todos.$inferInsert> = { updatedAt: new Date() };

  if (patch.title !== undefined) {
    update.encryptedTitle = encrypt({ plaintext: patch.title, userId, rowId: todoId });
  }
  if (patch.isCompleted !== undefined) {
    update.isCompleted = patch.isCompleted;
  }

  await db
    .update(todos)
    .set(update)
    .where(and(eq(todos.id, todoId), eq(todos.userId, userId)));

  const title = patch.title ?? decrypt({ packed: row.encryptedTitle, userId, rowId: todoId });
  return {
    id: todoId,
    title,
    isCompleted: patch.isCompleted ?? row.isCompleted,
    createdAt: row.createdAt.toISOString(),
    updatedAt: (update.updatedAt as Date).toISOString(),
  };
}

export async function deleteTodo(userId: string, todoId: string) {
  const result = await db
    .delete(todos)
    .where(and(eq(todos.id, todoId), eq(todos.userId, userId)))
    .returning();

  return result.length > 0;
}
