import { headers } from "next/headers";
import { auth } from "@/server/auth";

/**
 * Get the current authenticated session from request headers.
 * Returns null if not authenticated.
 */
export async function getSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session;
}

/**
 * Get the current authenticated session, throwing if not authenticated.
 * Use in API routes and server components that require auth.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) {
    throw new Error("Unauthorized");
  }
  return session;
}
