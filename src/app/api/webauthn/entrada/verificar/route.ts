import { NextResponse, type NextRequest } from "next/server";
import { checkDesafio, COOKIE, makeSession } from "@/lib/auth";
import { chaveDoIp, checarBloqueio, MAX_ERROS, MSG_BLOQUEADO, opcoesDaSessao, registrarFalha, voltaSegura } from "@/lib/login";
import { COOKIE_DESAFIO, opcoesDoDesafio, rpDe, verificarEntrada } from "@/lib/passkeys";
import { ADMIN, listarUsuarios, mutateDe, readDocDe, versaoDoAdmin } from "@/lib/store";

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
  // de quem é esta chave: do administrador ou de uma das pessoas ativas
  let dono: string = ADMIN;
  let chave = (await readDocDe(ADMIN)).passkeys.find((p) => p.id === resposta.id);
  let versao = 0;
  if (!chave) {
    for (const u of (await listarUsuarios(true)).filter((x) => x.ativo && x.temPasskey)) {
      const k = (await readDocDe(u.id)).passkeys.find((p) => p.id === resposta.id);
      if (k) {
        chave = k;
        dono = u.id;
        versao = u.versao;
        break;
      }
    }
  }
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
  const achada = chave;
  await mutateDe(dono, (d) => {
    const p = d.passkeys.find((x) => x.id === achada.id);
    if (p) {
      p.counter = novo;
      p.usadoEm = agora;
    }
  });
  if (temFalhas)
    await mutateDe(ADMIN, (d) => {
      delete d.loginFalhas[ip];
    });
  const res = responder(200, { ok: true, volta: voltaSegura(body?.volta) });
  res.cookies.set(COOKIE, await makeSession(dono, dono === ADMIN ? await versaoDoAdmin(true) : versao), opcoesDaSessao());
  return res;
}
