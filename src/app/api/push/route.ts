import { NextResponse, type NextRequest } from "next/server";
import { enderecoDeAviso, removeSubscription, saveSubscription } from "@/lib/push";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";
import { situacaoAtual } from "@/lib/acesso";
import { telaPeloAviso } from "@/lib/passos";
import { naTelaAction } from "@/app/acesso-actions";

const semSessao = async () => (await usuarioAtual()) === BLOQUEADO;

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (await semSessao()) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  // quem ainda não foi liberado não guarda aparelho (não recebe aviso)
  if ((await situacaoAtual()) !== "liberado") return NextResponse.json({ erro: "acesso não liberado" }, { status: 403 });
  const s = await req.json().catch(() => null);
  if (!enderecoDeAviso(s?.endpoint) || typeof s?.keys?.p256dh !== "string" || typeof s?.keys?.auth !== "string" || !s.keys.p256dh || !s.keys.auth || s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return NextResponse.json({ erro: "inscrição inválida" }, { status: 400 });
  const ua = req.headers.get("user-agent");
  await saveSubscription(s, ua);
  // no iPhone e no iPad o aviso só liga com o app na tela de início: já marca o "Na tela" da pessoa
  if (telaPeloAviso([{ endpoint: String(s.endpoint), userAgent: ua, createdAt: new Date().toISOString() }])) await naTelaAction().catch(() => undefined);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (await semSessao()) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  const s = await req.json().catch(() => null);
  if (s?.endpoint) await removeSubscription(s.endpoint);
  return NextResponse.json({ ok: true });
}
