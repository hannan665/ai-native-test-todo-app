import { z } from "zod";

// Reject control characters (incl. NUL) — prevents log injection and
// weird-looking titles. Allow tabs/newlines inside the string but trim edges.
const safeTitle = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(500, "Title must be 500 characters or fewer")
  .refine((s) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s), {
    message: "Title contains invalid characters",
  });

export const createTodoSchema = z.object({ title: safeTitle });

export const updateTodoSchema = z
  .object({
    title: safeTitle.optional(),
    isCompleted: z.boolean().optional(),
  })
  .refine((v) => v.title !== undefined || v.isCompleted !== undefined, {
    message: "At least one field must be provided",
  });

export type CreateTodoInput = z.infer<typeof createTodoSchema>;
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;
