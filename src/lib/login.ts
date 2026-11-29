// Entrada no app (senha ou Face ID/digital): bloqueio de chutes e o cookie da sessão.
// Os dois jeitos de entrar usam as mesmas regras e o mesmo cookie.

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { checkSession, COOKIE, MAX_AGE } from "./auth";
import { ADMIN, mutateDe, readDocDe } from "./store";

export const JANELA_LOGIN = 15 * 60_000; // 5 erros em 15 minutos bloqueiam por 15 minutos
export const MAX_ERROS = 5;
export const MSG_BLOQUEADO = "Muitas tentativas erradas. Tente de novo em 15 min.";

/** Opções do cookie da sessão (o mesmo para senha e Face ID/digital). */
export function opcoesDaSessao() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, maxAge: MAX_AGE, path: "/" };
}

/** Aparelho/rede de quem tenta entrar (hash do IP, para não guardar o IP). */
export function chaveDoIp(h: Headers): string {
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "desconhecido";
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

/** Se a chave está bloqueada, devolve a mensagem; `temFalhas` diz se há erros a limpar depois de entrar. */
export async function checarBloqueio(chave: string, agora = Date.now()): Promise<{ erro: string | null; temFalhas: boolean }> {
  const reg = (await readDocDe(ADMIN)).loginFalhas[chave];
  if (reg?.bloqueadoAte && reg.bloqueadoAte > agora) {
    return { erro: `Muitas tentativas erradas. Tente de novo em ${Math.ceil((reg.bloqueadoAte - agora) / 60_000)} min.`, temFalhas: true };
  }
  return { erro: null, temFalhas: Boolean(reg) };
}

/** Conta mais um erro (e bloqueia no 5º). Espera um pouco antes de responder. Devolve quantos erros já são. */
export async function registrarFalha(chave: string, agora = Date.now()): Promise<number> {
  const falhas = await mutateDe(ADMIN, (d) => {
    for (const [k, v] of Object.entries(d.loginFalhas)) if (agora - v.desde > JANELA_LOGIN && !(v.bloqueadoAte && v.bloqueadoAte > agora)) delete d.loginFalhas[k];
    const r = d.loginFalhas[chave] && agora - d.loginFalhas[chave].desde <= JANELA_LOGIN ? d.loginFalhas[chave] : { n: 0, desde: agora };
    r.n += 1;
    if (r.n >= MAX_ERROS) r.bloqueadoAte = agora + JANELA_LOGIN;
    d.loginFalhas[chave] = r;
    return r.n;
  });
  await new Promise((r) => setTimeout(r, 700));
  return falhas;
}

export async function limparFalhas(chave: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    delete d.loginFalhas[chave];
  });
}

/** Só caminhos do próprio app (nada de "//site" ou "/\site"). */
export function voltaSegura(volta: unknown): string {
  const v = typeof volta === "string" ? volta : "";
  return /^\/(?![/\\])/.test(v) ? v : "/";
}

/** Mesma regra do middleware: sessão válida (ou, sem senha configurada, só fora da produção). */
export async function sessaoValida(): Promise<boolean> {
  if (!process.env.APP_PASSWORD) return process.env.NODE_ENV !== "production";
  return checkSession((await cookies()).get(COOKIE)?.value);
}
