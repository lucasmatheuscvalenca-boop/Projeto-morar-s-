import { NextResponse, type NextRequest } from "next/server";
import { checkDesafio } from "@/lib/auth";
import { sessaoValida } from "@/lib/login";
import { COOKIE_DESAFIO, mensagemAtivado, nomeDoAparelho, opcoesDoDesafio, rpDe, verificarRegistro } from "@/lib/passkeys";
import { mutate, usuarioAtual, type Passkey } from "@/lib/store";
import { marcarPasskey } from "@/lib/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ERRO = "Não deu certo. Tente de novo.";

// Confere a resposta do aparelho e guarda a chave. O desafio vale uma vez só.
export async function POST(req: NextRequest) {
  const responder = (status: number, data: object) => {
    const res = NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
    res.cookies.set(COOKIE_DESAFIO.registro, "", opcoesDoDesafio(0));
    return res;
  };
  if (!(await sessaoValida())) return responder(401, { erro: "Entre de novo para ativar." });
  const desafio = await checkDesafio("registro", req.cookies.get(COOKIE_DESAFIO.registro)?.value);
  if (!desafio) return responder(400, { erro: "Demorou demais. Tente de novo." });
  const body = await req.json().catch(() => null);
  if (typeof body?.resposta?.id !== "string") return responder(400, { erro: ERRO });

  const nome = nomeDoAparelho(req.headers.get("user-agent") ?? "", body.toque === true);
  let chave: Passkey | null = null;
  try {
    chave = await verificarRegistro(body.resposta, desafio, rpDe(req.headers), nome);
  } catch (e) {
    console.warn("[webauthn] registro recusado:", e instanceof Error ? e.message : e);
  }
  if (!chave) return responder(400, { erro: ERRO });

  const nova = chave;
  await mutate((d) => {
    d.passkeys = [...d.passkeys.filter((p) => p.id !== nova.id), nova];
  });
  await marcarPasskey(await usuarioAtual(), true);
  return responder(200, { ok: true, msg: mensagemAtivado(nome) });
}
