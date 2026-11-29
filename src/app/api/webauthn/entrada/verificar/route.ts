import { NextResponse, type NextRequest } from "next/server";
import { checkDesafio, COOKIE, makeSession } from "@/lib/auth";
import { chaveDoIp, checarBloqueio, MAX_ERROS, MSG_BLOQUEADO, opcoesDaSessao, registrarFalha, voltaSegura } from "@/lib/login";
import { COOKIE_DESAFIO, opcoesDoDesafio, rpDe, verificarEntrada } from "@/lib/passkeys";
import { mutate, readDoc } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ERRO = "Não deu certo. Tente de novo ou use a senha.";

// Confere a assinatura do aparelho e abre a sessão (o mesmo cookie da senha).
// Erros contam no mesmo bloqueio da senha: 5 em 15 minutos bloqueiam por 15 minutos.
export async function POST(req: NextRequest) {
  const responder = (status: number, data: object) => {
    const res = NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
    res.cookies.set(COOKIE_DESAFIO.entrada, "", opcoesDoDesafio(0));
    return res;
  };
  const ip = chaveDoIp(req.headers);
  const { erro, temFalhas } = await checarBloqueio(ip);
  if (erro) return responder(429, { erro });
  // sem desafio válido (passou de 5 minutos): não conta como erro, só pede para tentar de novo
  const desafio = await checkDesafio("entrada", req.cookies.get(COOKIE_DESAFIO.entrada)?.value);
  if (!desafio) return responder(400, { erro: "Demorou demais. Toque de novo." });

  const falhou = async (extra: object = {}) => {
    const falhas = await registrarFalha(ip);
    return responder(401, { erro: falhas >= MAX_ERROS ? MSG_BLOQUEADO : ERRO, ...extra });
  };

  const body = await req.json().catch(() => null);
  const resposta = body?.resposta;
  if (typeof resposta?.id !== "string") return falhou();
  const chave = (await readDoc()).passkeys.find((p) => p.id === resposta.id);
  // chave apagada em Ajustes: avisa o aparelho para esquecê-la
  if (!chave) return falhou({ desconhecida: true });

  let contador: number | null = null;
  try {
    contador = await verificarEntrada(resposta, desafio, rpDe(req.headers), chave);
  } catch (e) {
    console.warn("[webauthn] entrada recusada:", e instanceof Error ? e.message : e);
  }
  if (contador == null) return falhou();

  const novo = contador;
  const agora = new Date().toISOString();
  await mutate((d) => {
    const p = d.passkeys.find((x) => x.id === chave.id);
    if (p) {
      p.counter = novo;
      p.usadoEm = agora;
    }
    if (temFalhas) delete d.loginFalhas[ip];
  });
  const res = responder(200, { ok: true, volta: voltaSegura(body?.volta) });
  res.cookies.set(COOKIE, await makeSession(), opcoesDaSessao());
  return res;
}
