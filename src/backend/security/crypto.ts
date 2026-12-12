import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

function key(): Buffer {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 16) throw new Error("Thiếu APP_SECRET (ít nhất 16 ký tự).");
  return createHash("sha256").update(secret, "utf8").digest();
}

export interface Encrypted {
  cipher: string;
  iv: string;
  tag: string;
}

/** Mã hóa AES-256-GCM bằng khóa suy ra từ APP_SECRET. */
export function encrypt(plain: string): Encrypted {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const cipher = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { cipher: cipher.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64") };
}

export function decrypt(e: Encrypted): string {
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(e.iv, "base64"));
  d.setAuthTag(Buffer.from(e.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(e.cipher, "base64")), d.final()]).toString("utf8");
}

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** So sánh chuỗi bí mật mà không lộ thời gian. */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
