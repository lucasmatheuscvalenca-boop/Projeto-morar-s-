// Guarda chaves (WhatsApp, Claude) criptografadas dentro do documento.
import crypto from "node:crypto";

function key(): Buffer {
  const s = process.env.AUTH_SECRET || process.env.APP_PASSWORD;
  if (!s) throw new Error("Defina AUTH_SECRET para guardar chaves");
  return crypto.createHash("sha256").update(`segredos:${s}`).digest();
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(blob: string | undefined): string | null {
  if (!blob) return null;
  try {
    const [iv, tag, data] = blob.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** "sk-ant-…a1b2" para mostrar sem revelar. */
export function mask(v: string | null): string {
  if (!v) return "";
  return v.length <= 10 ? "••••" : `${v.slice(0, 6)}…${v.slice(-4)}`;
}
