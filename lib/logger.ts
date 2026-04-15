import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  redact: {
    paths: [
      "password",
      "*.password",
      "token",
      "*.token",
      "accessToken",
      "refreshToken",
      "encryptedTitle",
      "*.encryptedTitle",
      "authorization",
      "headers.authorization",
      "headers.cookie",
    ],
    censor: "[REDACTED]",
  },
});

export function newRequestId(): string {
  // Short correlation id — not a security boundary, just for log joins.
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
