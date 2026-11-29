import { NextResponse, type NextRequest } from "next/server";
import { makeDesafio } from "@/lib/auth";
import { sessaoValida } from "@/lib/login";
import { COOKIE_DESAFIO, opcoesDeRegistro, opcoesDoDesafio, rpDe } from "@/lib/passkeys";
import { ADMIN, listarUsuarios, readDoc, usuarioAtual } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Ativar Face ID/digital neste aparelho (só com a sessão aberta): prepara o pedido para o aparelho.
export async function POST(req: NextRequest) {
  if (!(await sessaoValida())) return NextResponse.json({ erro: "Entre de novo para ativar." }, { status: 401 });
  const { rpID } = rpDe(req.headers);
  const uid = await usuarioAtual();
  const nome = uid === ADMIN ? undefined : (await listarUsuarios()).find((u) => u.id === uid)?.nome;
  const opcoes = await opcoesDeRegistro(rpID, (await readDoc()).passkeys, uid, nome);
  const res = NextResponse.json({ opcoes }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(COOKIE_DESAFIO.registro, await makeDesafio("registro", opcoes.challenge), opcoesDoDesafio());
  return res;
}
