// Entrada no app (senha ou Face ID/digital): bloqueio de chutes e o cookie da sessão.
// Os dois jeitos de entrar usam as mesmas regras e o mesmo cookie.

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { checkSession, COOKIE, MAX_AGE } from "./auth";
import { ADMIN, mutateDe, readDocDe } from "./store";

export const JANELA_LOGIN = 15 * 60_000; // 5 erros em 15 minutos bloqueiam por 15 minutos
export const MAX_ERROS = 5;
/** Erros seguidos na senha de uma mesma conta, vindos de qualquer aparelho, antes de ela travar por 15 min. */
export const MAX_ERROS_CONTA = 10;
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

/** Limite geral da senha do administrador, somando todos os aparelhos: 20 erros numa hora bloqueiam a senha por 15 min (o Face ID continua). */
export const CHAVE_GERAL_ADMIN = "geral-admin";
export const MAX_GERAL = 20;
export const JANELA_GERAL = 60 * 60_000;

/** Conta mais um erro (e bloqueia no 5º, ou no limite dado). Espera um pouco antes de responder. Devolve quantos erros já são. */
export async function registrarFalha(chave: string, agora = Date.now(), max = MAX_ERROS, janela = JANELA_LOGIN): Promise<number> {
  const falhas = await contarTentativa(chave, agora, max, janela);
  await esperaDoErro();
  return falhas;
}

/** Quem errou espera um pouco pela resposta: chutar em série fica lento. */
export const esperaDoErro = () => new Promise<void>((r) => setTimeout(r, 700));

/**
 * Conta a tentativa ANTES de conferir a senha: várias tentativas ao mesmo tempo não passam do limite (antes, todas
 * liam "0 erros" e passavam). Se a senha estiver certa, limparFalhas zera. Devolve quantas tentativas já são.
 */
export async function contarTentativa(chave: string, agora = Date.now(), max = MAX_ERROS, janela = JANELA_LOGIN): Promise<number> {
  return mutateDe(ADMIN, (d) => {
    for (const [k, v] of Object.entries(d.loginFalhas)) if (agora - v.desde > (v.janela ?? JANELA_LOGIN) && !(v.bloqueadoAte && v.bloqueadoAte > agora)) delete d.loginFalhas[k];
    const r = d.loginFalhas[chave] && agora - d.loginFalhas[chave].desde <= janela ? d.loginFalhas[chave] : { n: 0, desde: agora, ...(janela !== JANELA_LOGIN ? { janela } : {}) };
    r.n += 1;
    if (r.n >= max) r.bloqueadoAte = agora + JANELA_LOGIN;
    d.loginFalhas[chave] = r;
    return r.n;
  });
}

export async function limparFalhas(chave: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    delete d.loginFalhas[chave];
  });
}

/**
 * Só caminhos do próprio app (nada de "//site" ou "/\site"). O navegador ignora tabulação e quebra de linha no
 * endereço ("/⇥/site" vira "//site"): por isso o caminho é montado do jeito que ele monta e só vale se ficar aqui dentro.
 */
export function voltaSegura(volta: unknown): string {
  const v = typeof volta === "string" ? volta : "";
  // eslint-disable-next-line no-control-regex
  if (!/^\/(?![/\\])/.test(v) || /[\u0000-\u001f\u007f\\]/.test(v)) return "/";
  try {
    const u = new URL(v, "https://app.interno");
    return u.origin === "https://app.interno" ? v : "/";
  } catch {
    return "/";
  }
}

/** Mesma regra do middleware: sessão válida (ou, sem senha configurada, só fora da produção). */
export async function sessaoValida(): Promise<boolean> {
  if (!process.env.APP_PASSWORD) return process.env.NODE_ENV !== "production";
  return checkSession((await cookies()).get(COOKIE)?.value);
}
