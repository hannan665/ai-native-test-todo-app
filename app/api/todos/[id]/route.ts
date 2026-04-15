import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth-helpers";
import { updateTodoSchema } from "@/lib/validations";
import { successResponse, errorResponse, safeParseJson, notFoundResponse } from "@/lib/api-response";
import { updateTodo, deleteTodo } from "@/server/services/todo.service";
import { audit } from "@/server/services/audit.service";
import { checkRateLimit, LIMITS } from "@/lib/rate-limit";
import { getRequestContext } from "@/lib/request-context";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return errorResponse("Unauthorized", 401);

  const ctx = await getRequestContext();
  const rl = await checkRateLimit(LIMITS.todoWrite, session.user.id);
  if (!rl.allowed) {
    await audit({ event: "ratelimit.blocked", userId: session.user.id, resource: "todo:write", ...ctx });
    return errorResponse("Too many requests", 429, {
      "Retry-After": Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000)).toString(),
    });
  }

  const { id } = await params;
  const body = await safeParseJson(request);
  if (body === null) return errorResponse("Invalid JSON body", 400);

  const parsed = updateTodoSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Validation failed", 400);
  }

  const todo = await updateTodo(session.user.id, id, parsed.data);
  if (!todo) return notFoundResponse();

  const event = parsed.data.title !== undefined ? "todo.update" : "todo.toggle";
  await audit({ event, userId: session.user.id, resource: id, ...ctx });
  return successResponse(todo);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return errorResponse("Unauthorized", 401);

  const ctx = await getRequestContext();
  const rl = await checkRateLimit(LIMITS.todoWrite, session.user.id);
  if (!rl.allowed) {
    await audit({ event: "ratelimit.blocked", userId: session.user.id, resource: "todo:write", ...ctx });
    return errorResponse("Too many requests", 429, {
      "Retry-After": Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000)).toString(),
    });
  }

  const { id } = await params;
  const deleted = await deleteTodo(session.user.id, id);
  if (!deleted) return notFoundResponse();

  await audit({ event: "todo.delete", userId: session.user.id, resource: id, ...ctx });
  return successResponse(null);
}
