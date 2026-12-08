import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export function encryptionReady() {
  return (process.env.TOKEN_ENCRYPTION_KEY ?? "").trim().length >= 32;
}

function keyBytes() {
  return createHash("sha256").update(process.env.TOKEN_ENCRYPTION_KEY ?? "", "utf8").digest();
}

export function encryptJson(value: unknown): string {
  if (!encryptionReady()) throw new Error("TOKEN_ENCRYPTION_KEY missing");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, data]).toString("base64");
}

export function decryptJson<T>(payload: string): T {
  if (!encryptionReady()) throw new Error("TOKEN_ENCRYPTION_KEY missing");
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), iv);
  decipher.setAuthTag(tag);
  const text = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  return JSON.parse(text) as T;
}
