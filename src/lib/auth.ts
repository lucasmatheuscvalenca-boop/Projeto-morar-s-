// Login: o administrador entra com a senha que escolheu em Ajustes (ou, sem ela, com APP_PASSWORD); as outras pessoas com usuário e senha próprios. Cookie assinado com HMAC.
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

/** Compara em tempo constante (não vaza quantos caracteres batem). */
function igual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const ADMIN = "admin";

/** Sessão: "<segundos>.<pessoa>.<versão>.<assinatura>". A versão muda quando a senha da pessoa muda (derruba as sessões antigas). */
export async function makeSession(uid: string = ADMIN, versao = 0, now = Date.now()): Promise<string> {
  const ts = String(Math.floor(now / 1000));
  const u = /^[a-z0-9]{1,40}$/.test(uid) ? uid : ADMIN;
  const v = String(Math.max(0, Math.floor(versao)));
  return `${ts}.${u}.${v}.${await hmac(`sessao:${ts}:${u}:${v}`)}`;
}

/** Lê e confere a sessão. Aceita o formato antigo ("<segundos>.<assinatura>"), que é do administrador. */
export async function lerSessao(value: string | undefined | null, now = Date.now()): Promise<{ uid: string; versao: number } | null> {
  if (!value || !process.env.APP_PASSWORD) return null;
  const partes = value.split(".");
  const ts = partes[0];
  const age = now / 1000 - Number(ts);
  if (!ts || !Number.isFinite(age) || age < -60 || age > MAX_AGE) return null;
  if (partes.length === 2) {
    return partes[1] && igual(partes[1], await hmac(`sessao:${ts}`)) ? { uid: ADMIN, versao: 0 } : null;
  }
  if (partes.length !== 4) return null;
  const [, uid, v, sig] = partes;
  if (!/^[a-z0-9]{1,40}$/.test(uid) || !/^\d{1,9}$/.test(v) || !sig) return null;
  return igual(sig, await hmac(`sessao:${ts}:${uid}:${v}`)) ? { uid, versao: Number(v) } : null;
}

export async function checkSession(value: string | undefined | null, now = Date.now()): Promise<boolean> {
  return (await lerSessao(value, now)) != null;
}

export async function passwordOk(input: string): Promise<boolean> {
  const real = process.env.APP_PASSWORD || "";
  if (!real) return false;
  const [a, b] = await Promise.all([hmac(`senha:${input}`), hmac(`senha:${real}`)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Marca da senha da Vercel (não dá para voltar dela à senha): se ela mudar lá, a marca muda junto. */
export async function marcaDaSenhaDaVercel(): Promise<string> {
  return hmac("marca-da-senha-da-vercel");
}

// Desafio do Face ID/digital (WebAuthn): fica num cookie curto e assinado, nunca no documento.
// Formato: "<segundos>.<desafio em base64url>.<assinatura>", ligado ao tipo (registro ou entrada).

export const DESAFIO_MAX_AGE = 5 * 60; // 5 minutos

export async function makeDesafio(tipo: "registro" | "entrada", challenge: string, now = Date.now()): Promise<string> {
  const ts = String(Math.floor(now / 1000));
  return `${ts}.${challenge}.${await hmac(`desafio:${tipo}:${ts}:${challenge}`)}`;
}

/** Devolve o desafio se o cookie for válido, do tipo certo e tiver menos de 5 minutos. */
export async function checkDesafio(tipo: "registro" | "entrada", value: string | undefined | null, now = Date.now()): Promise<string | null> {
  if (!value) return null;
  const partes = value.split(".");
  if (partes.length !== 3) return null;
  const [ts, challenge, sig] = partes;
  if (!ts || !challenge || !sig) return null;
  const age = now / 1000 - Number(ts);
  if (!Number.isFinite(age) || age < -60 || age > DESAFIO_MAX_AGE) return null;
  return igual(sig, await hmac(`desafio:${tipo}:${ts}:${challenge}`)) ? challenge : null;
}
