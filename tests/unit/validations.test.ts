import { describe, expect, it } from "vitest";
import { createTodoSchema, updateTodoSchema } from "@/lib/validations";

describe("validations", () => {
  it("rejects empty and too-long titles", () => {
    expect(createTodoSchema.safeParse({ title: "" }).success).toBe(false);
    expect(createTodoSchema.safeParse({ title: "x".repeat(501) }).success).toBe(false);
  });

  it("rejects null bytes and control chars", () => {
    expect(createTodoSchema.safeParse({ title: "hello\u0000world" }).success).toBe(false);
    expect(createTodoSchema.safeParse({ title: "hi\u0007" }).success).toBe(false);
  });

  it("accepts normal titles including tabs/newlines", () => {
    expect(createTodoSchema.safeParse({ title: "buy milk" }).success).toBe(true);
    expect(createTodoSchema.safeParse({ title: "line1\nline2" }).success).toBe(true);
  });

  it("update requires at least one field", () => {
    expect(updateTodoSchema.safeParse({}).success).toBe(false);
    expect(updateTodoSchema.safeParse({ isCompleted: true }).success).toBe(true);
    expect(updateTodoSchema.safeParse({ title: "renamed" }).success).toBe(true);
  });
});
