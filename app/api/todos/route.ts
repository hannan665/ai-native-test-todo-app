import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth-helpers";
import { createTodoSchema } from "@/lib/validations";
import { successResponse, errorResponse, safeParseJson } from "@/lib/api-response";
import { createTodo, listTodos } from "@/server/services/todo.service";
import { audit } from "@/server/services/audit.service";
import { checkRateLimit, LIMITS } from "@/lib/rate-limit";
import { getRequestContext } from "@/lib/request-context";
import { logger } from "@/lib/logger";

export async function GET() {
  const session = await getSession();
  if (!session) return errorResponse("Unauthorized", 401);

  const todos = await listTodos(session.user.id);
  return successResponse(todos);
}

export async function POST(request: NextRequest) {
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

  const body = await safeParseJson(request);
  if (body === null) return errorResponse("Invalid JSON body", 400);

  const parsed = createTodoSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Validation failed", 400);
  }

  const todo = await createTodo(session.user.id, parsed.data.title);
  logger.info({ userId: session.user.id, todoId: todo.id, requestId: ctx.requestId }, "todo created");
  await audit({ event: "todo.create", userId: session.user.id, resource: todo.id, ...ctx });
  return successResponse(todo, 201);
}
