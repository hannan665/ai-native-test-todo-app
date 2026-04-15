import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

let masterKey: Buffer | null = null;

function getMasterKey(): Buffer {
  if (masterKey) return masterKey;

  const hex = process.env.ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes)");
  }
  masterKey = Buffer.from(hex, "hex");
  return masterKey;
}

/**
 * Per-user data encryption key derived via HKDF-SHA256. The userId is the
 * salt, so leaking one user's DEK doesn't help decrypt another's rows.
 */
function deriveUserKey(userId: string): Buffer {
  const master = getMasterKey();
  const salt = Buffer.from(userId, "utf8");
  const info = Buffer.from("todos-dek", "utf8");
  return Buffer.from(hkdfSync("sha256", master, salt, info, KEY_LENGTH));
}

interface EncryptParams {
  plaintext: string;
  userId: string;
  rowId: string;
}

/**
 * Format: `b64(iv).b64(tag).b64(ct)`
 * AAD = `userId|rowId` — any tampering with those fields fails auth.
 */
export function encrypt({ plaintext, userId, rowId }: EncryptParams): string {
  const key = deriveUserKey(userId);
  const iv = randomBytes(IV_LENGTH);
  const aad = Buffer.from(`${userId}|${rowId}`, "utf8");

  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  cipher.setAAD(aad);

  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [iv.toString("base64"), tag.toString("base64"), ct.toString("base64")].join(".");
}

interface DecryptParams {
  packed: string;
  userId: string;
  rowId: string;
}

export function decrypt({ packed, userId, rowId }: DecryptParams): string {
  const parts = packed.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted data format");
  }
  const [ivB64, tagB64, ctB64] = parts;

  const key = deriveUserKey(userId);
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const ct = Buffer.from(ctB64, "base64");
  const aad = Buffer.from(`${userId}|${rowId}`, "utf8");

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(tag);
  decipher.setAAD(aad);

  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}
