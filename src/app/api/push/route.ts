import { NextResponse, type NextRequest } from "next/server";
import { removeSubscription, saveSubscription } from "@/lib/push";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";

const semSessao = async () => (await usuarioAtual()) === BLOQUEADO;

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (await semSessao()) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  const s = await req.json().catch(() => null);
  if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth) return NextResponse.json({ erro: "inscrição inválida" }, { status: 400 });
  await saveSubscription(s, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (await semSessao()) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  const s = await req.json().catch(() => null);
  if (s?.endpoint) await removeSubscription(s.endpoint);
  return NextResponse.json({ ok: true });
}
