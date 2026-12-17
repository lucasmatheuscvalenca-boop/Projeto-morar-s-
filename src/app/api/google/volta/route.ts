// Volta do Google: confere o bilhete, descobre quem é e entra, liga a conta ou segue para terminar o cadastro.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE, makeSession } from "@/lib/auth";
import { registrarErro } from "@/lib/erros";
import { abrir, baseDoPedido, COOKIE_ESTADO, COOKIE_NOVO, googleLigado, identidade, selar } from "@/lib/google";
import { opcoesDaSessao } from "@/lib/login";
import { ADMIN, BLOQUEADO, usuarioAtual } from "@/lib/store";
import { acharPorGoogle, googleEmUso, ligarGoogle } from "@/lib/usuarios";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const base = baseDoPedido(req.headers.get("host"));
  const ir = (caminho: string) => {
    const r = NextResponse.redirect(`${base}${caminho}`);
    r.cookies.delete(COOKIE_ESTADO);
    return r;
  };
  if (!googleLigado()) return ir("/login");
  const q = new URL(req.url).searchParams;
  const jar = await cookies();
  const bilhete = abrir(jar.get(COOKIE_ESTADO)?.value);
  const codigo = q.get("code") ?? "";
  // a pessoa desistiu na tela do Google, o bilhete venceu ou não é deste aparelho
  if (!bilhete || !codigo || q.get("state") !== bilhete.estado) return ir(bilhete?.modo === "ligar" ? "/ajustes?google=falhou#google" : "/login?google=falhou");
  const quem = await identidade(codigo, base).catch((e) => {
    void registrarErro("google: identidade", e);
    return null;
  });
  if (!quem) return ir(bilhete.modo === "ligar" ? "/ajustes?google=falhou#google" : "/login?google=falhou");

  if (bilhete.modo === "ligar") {
    const uid = await usuarioAtual();
    if (uid === ADMIN || uid === BLOQUEADO) return ir("/login");
    const erro = await ligarGoogle(uid, quem.sub);
    return ir(erro ? "/ajustes?google=outra#google" : "/ajustes?google=ligado#google");
  }

  const u = await acharPorGoogle(quem.sub);
  if (u) {
    const r = ir("/");
    r.cookies.set(COOKIE, await makeSession(u.id, u.versao), opcoesDaSessao());
    return r;
  }
  // conta desativada: não entra nem abre outra por cima
  if (await googleEmUso(quem.sub)) return ir("/login?google=falhou");
  // conta nova: falta só o WhatsApp (e o aceite dos termos)
  const sp = new URLSearchParams({ google: "1" });
  if (bilhete.cupom) sp.set("cupom", bilhete.cupom);
  if (bilhete.convite) sp.set("convite", bilhete.convite);
  const r = ir(`/comecar?${sp}`);
  r.cookies.set(COOKIE_NOVO, selar({ sub: quem.sub, nome: quem.nome }, 20), { httpOnly: true, sameSite: "lax", secure: base.startsWith("https"), path: "/", maxAge: 1200 });
  return r;
}
