import { NextResponse } from "next/server";

/**
 * Standardized API response envelope.
 *   { success: true, data: T }
 *   { success: false, error: string }
 */

export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function errorResponse(
  error: string,
  status: 400 | 401 | 404 | 409 | 429 | 500 = 500,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: extraHeaders }
  );
}

/**
 * Return 404 for both "not found" and "not owned by current user" to avoid
 * leaking the existence of ids across users. Never return 403 here.
 */
export function notFoundResponse() {
  return errorResponse("Not found", 404);
}

export async function safeParseJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
