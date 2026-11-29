import { NextResponse, type NextRequest } from "next/server";
import { makeDesafio } from "@/lib/auth";
import { chaveDoIp, checarBloqueio } from "@/lib/login";
import { COOKIE_DESAFIO, opcoesDeEntrada, opcoesDoDesafio, rpDe } from "@/lib/passkeys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Entrar com Face ID/digital (público): prepara o pedido para o aparelho.
export async function POST(req: NextRequest) {
  const { erro } = await checarBloqueio(chaveDoIp(req.headers));
  if (erro) return NextResponse.json({ erro }, { status: 429 });
  const opcoes = await opcoesDeEntrada(rpDe(req.headers).rpID);
  const res = NextResponse.json({ opcoes }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(COOKIE_DESAFIO.entrada, await makeDesafio("entrada", opcoes.challenge), opcoesDoDesafio());
  return res;
}
