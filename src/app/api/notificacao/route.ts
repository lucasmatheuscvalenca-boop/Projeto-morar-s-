import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adiarPorRef, pagarPorRef, tirarPorRef } from "@/lib/contaPorRef";
import { money } from "@/lib/money";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Botões das notificações: "Paguei" marca a conta como paga; "Amanhã" lembra de novo amanhã. (Precisa estar logado.) */
export async function POST(req: NextRequest) {
  const { acao, ref, dono } = (await req.json().catch(() => ({}))) as { acao?: string; ref?: string; dono?: string };
  if (!acao || !ref) return NextResponse.json({ erro: "faltou a conta" }, { status: 400 });
  const quem = await usuarioAtual();
  if (quem === BLOQUEADO) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  // o aviso era de outra pessoa que usou este aparelho: não mexe na conta de quem está agora
  if (dono && dono !== quem) return NextResponse.json({ titulo: "Não marquei", texto: "Este aviso era de outra conta que entrou neste aparelho. Abra o app para conferir." }, { status: 409 });
  if (acao === "amanha") {
    await adiarPorRef(ref);
    return NextResponse.json({ titulo: "Certo", texto: "Eu lembro de novo amanhã." });
  }
  if (acao === "nao") {
    const t = await tirarPorRef(ref, "app");
    if (!t.ok) return NextResponse.json({ erro: t.erro }, { status: t.status });
    revalidatePath("/", "layout");
    return NextResponse.json({ titulo: "Certo", texto: `Tirei ${t.nome}${t.valor != null ? ` · ${money(t.valor)}` : ""} da fatura.` });
  }
  if (acao !== "paguei") return NextResponse.json({ erro: "ação desconhecida" }, { status: 400 });
  const r = await pagarPorRef(ref, "app");
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: r.status });
  revalidatePath("/", "layout");
  return NextResponse.json({ titulo: "Paga", texto: `${r.nome}${r.valor != null ? ` · ${money(r.valor)}` : ""} marcada como paga.` });
}
