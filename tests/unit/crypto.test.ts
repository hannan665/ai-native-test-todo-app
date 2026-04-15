import { describe, expect, it, beforeAll } from "vitest";
import { randomBytes } from "crypto";

// Set key BEFORE importing the module under test (env cached on first call).
beforeAll(() => {
  process.env.ENCRYPTION_KEY = randomBytes(32).toString("hex");
});

describe("crypto", () => {
  it("round-trips ciphertext", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const packed = encrypt({ plaintext: "hello world", userId: "user-1", rowId: "row-1" });
    expect(packed.split(".")).toHaveLength(3);
    expect(decrypt({ packed, userId: "user-1", rowId: "row-1" })).toBe("hello world");
  });

  it("rejects tampered auth tag", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const packed = encrypt({ plaintext: "secret", userId: "u", rowId: "r" });
    const parts = packed.split(".");
    // flip last byte of tag
    const tagBuf = Buffer.from(parts[1], "base64");
    tagBuf[0] ^= 0xff;
    parts[1] = tagBuf.toString("base64");
    const bad = parts.join(".");
    expect(() => decrypt({ packed: bad, userId: "u", rowId: "r" })).toThrow();
  });

  it("rejects cross-user decryption (AAD binds userId)", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const packed = encrypt({ plaintext: "mine", userId: "alice", rowId: "r" });
    expect(() => decrypt({ packed, userId: "bob", rowId: "r" })).toThrow();
  });

  it("rejects ciphertext-swap between rows (AAD binds rowId)", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const a = encrypt({ plaintext: "row-a", userId: "u", rowId: "a" });
    expect(() => decrypt({ packed: a, userId: "u", rowId: "b" })).toThrow();
  });

  it("produces distinct ciphertext for identical plaintext (random IV)", async () => {
    const { encrypt } = await import("@/lib/crypto");
    const a = encrypt({ plaintext: "same", userId: "u", rowId: "r" });
    const b = encrypt({ plaintext: "same", userId: "u", rowId: "r" });
    expect(a).not.toBe(b);
  });
});
