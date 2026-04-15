import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/lib/db";
import * as schema from "@/db/schema";

const isProd = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
  },
  advanced: {
    // Cookies over HTTPS only in prod; HttpOnly is the library default.
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      sameSite: "lax",
      httpOnly: true,
      secure: isProd,
    },
  },
});
