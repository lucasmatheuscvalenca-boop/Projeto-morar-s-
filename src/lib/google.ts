// Entrar e criar conta com o Google. Só liga quando as duas chaves estão guardadas no servidor (GOOGLE_CLIENT_ID e
// GOOGLE_CLIENT_SECRET). Do Google usamos só o nome e o identificador da conta: o e-mail não é guardado.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { urlDoApp } from "./config";

export const COOKIE_ESTADO = "cf_g_estado";
export const COOKIE_NOVO = "cf_g_novo";
export type ModoGoogle = "criar" | "entrar" | "ligar";

export const googleLigado = () => Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

const segredo = () => `google|${process.env.AUTH_SECRET || ""}|${process.env.APP_PASSWORD || ""}`;
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const assina = (corpo: string) => createHmac("sha256", segredo()).update(corpo).digest("base64url");

/** Um bilhete assinado, com validade (para o cookie de ida e volta e para o cadastro que falta terminar). */
export function selar(dados: Record<string, string>, minutos: number, agora = Date.now()): string {
  const corpo = b64(JSON.stringify({ ...dados, ate: String(agora + minutos * 60_000) }));
  return `${corpo}.${assina(corpo)}`;
}

export function abrir(bilhete: string | undefined | null, agora = Date.now()): Record<string, string> | null {
  if (!bilhete || bilhete.length > 2000 || !process.env.APP_PASSWORD) return null;
  const [corpo, sig] = bilhete.split(".");
  if (!corpo || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(assina(corpo));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")) as Record<string, string>;
    return Number(d.ate) > agora ? d : null;
  } catch {
    return null;
  }
}

/**
 * Navegador de dentro de outro app (Instagram, Facebook, TikTok…): o Google recusa a entrada por ali, então o botão
 * nem aparece e a pessoa segue pelo cadastro normal.
 */
export const navegadorEmbutido = (ua: string | null | undefined) => /Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|Bytedance|Line\/|Snapchat|Pinterest|LinkedInApp|; wv\)/i.test(ua ?? "");

export const novoEstado = () => randomBytes(16).toString("hex");

/** O endereço de onde a pessoa veio, se for o do app (com ou sem www); senão, o endereço oficial. O Google exige o mesmo na ida e na volta. */
export function baseDoPedido(host: string | null): string {
  const oficial = urlDoApp();
  const h = new URL(oficial).host;
  const irmao = h.startsWith("www.") ? h.slice(4) : `www.${h}`;
  // o mesmo protocolo do endereço oficial (https na produção; http só na cópia de teste desta máquina)
  if (host && (host === h || host === irmao)) return `${new URL(oficial).protocol}//${host}`;
  return oficial;
}

export const voltaDe = (base: string) => `${base}/api/google/volta`;

export function urlDeIda(base: string, estado: string): string {
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!.trim(), redirect_uri: voltaDe(base), response_type: "code", scope: "openid profile", state: estado, prompt: "select_account" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/**
 * Troca o código pela identidade. A resposta vem direto do Google, por conexão segura, então o que ela diz vale;
 * mesmo assim conferimos se é para o nosso app, de quem veio e se não venceu.
 */
export async function identidade(codigo: string, base: string, agora = Date.now()): Promise<{ sub: string; nome: string } | null> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: codigo, client_id: process.env.GOOGLE_CLIENT_ID!.trim(), client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(), redirect_uri: voltaDe(base), grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => null)) as { id_token?: string } | null;
  const meio = j?.id_token?.split(".")[1];
  if (!meio) return null;
  let p: { sub?: string; aud?: string; iss?: string; exp?: number; name?: string; given_name?: string };
  try {
    p = JSON.parse(Buffer.from(meio, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (p.aud !== process.env.GOOGLE_CLIENT_ID!.trim()) return null;
  if (p.iss !== "https://accounts.google.com" && p.iss !== "accounts.google.com") return null;
  if (!p.exp || p.exp * 1000 < agora - 60_000) return null;
  if (!p.sub || !/^\d{5,40}$/.test(p.sub)) return null;
  const nome = String(p.name || p.given_name || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return { sub: p.sub, nome };
}
