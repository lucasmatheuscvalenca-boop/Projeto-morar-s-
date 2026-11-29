// Login de uma pessoa só: senha em APP_PASSWORD, cookie assinado com HMAC.
// Usa Web Crypto para rodar também no middleware.

export const COOKIE = "cf_sessao";
export const MAX_AGE = 60 * 60 * 24 * 400; // ~13 meses

const enc = new TextEncoder();

function secret(): string {
  return `${process.env.AUTH_SECRET || ""}|${process.env.APP_PASSWORD || ""}`;
}

function b64url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}

export async function makeSession(now = Date.now()): Promise<string> {
  const ts = String(Math.floor(now / 1000));
  return `${ts}.${await hmac(`sessao:${ts}`)}`;
}

export async function checkSession(value: string | undefined | null, now = Date.now()): Promise<boolean> {
  if (!value || !process.env.APP_PASSWORD) return false;
  const [ts, sig] = value.split(".");
  if (!ts || !sig) return false;
  const age = now / 1000 - Number(ts);
  if (!Number.isFinite(age) || age < -60 || age > MAX_AGE) return false;
  const expected = await hmac(`sessao:${ts}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function passwordOk(input: string): Promise<boolean> {
  const real = process.env.APP_PASSWORD || "";
  if (!real) return false;
  const [a, b] = await Promise.all([hmac(`senha:${input}`), hmac(`senha:${real}`)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
