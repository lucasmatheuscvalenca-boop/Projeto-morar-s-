import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { addDays, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { act, ops } from "@/lib/repo";
import { BLOQUEADO, mutate, readDoc, trimTail, usuarioAtual } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Botões das notificações: "Paguei" marca a conta como paga; "Amanhã" lembra de novo amanhã. (Precisa estar logado.) */
export async function POST(req: NextRequest) {
  const { acao, ref, dono } = (await req.json().catch(() => ({}))) as { acao?: string; ref?: string; dono?: string };
  if (!acao || !ref) return NextResponse.json({ erro: "faltou a conta" }, { status: 400 });
  const quem = await usuarioAtual();
  if (quem === BLOQUEADO) return NextResponse.json({ erro: "entre de novo" }, { status: 401 });
  // o aviso era de outra pessoa que usou este aparelho: não mexe na conta de quem está agora
  if (dono && dono !== quem) return NextResponse.json({ titulo: "Não marquei", texto: "Este aviso era de outra conta que entrou neste aparelho. Abra o app para conferir." }, { status: 409 });
  const [tipo, a, b] = ref.split(":");
  const hoje = todayISO();

  if (acao === "amanha") {
    await mutate((d) => {
      d.sent = trimTail([...d.sent, `adiado:${ref}:${addDays(hoje, 1)}`], 500);
    });
    return NextResponse.json({ titulo: "Certo", texto: "Eu lembro de novo amanhã." });
  }
  if (acao !== "paguei") return NextResponse.json({ erro: "ação desconhecida" }, { status: 400 });

  const doc = await readDoc();
  let nome = "Conta";
  let valor: number | null = null;
  if (tipo === "rec") {
    const r = doc.recurring.find((x) => x.id === Number(a));
    if (!r) return NextResponse.json({ erro: "conta não encontrada" }, { status: 404 });
    nome = r.conta;
    valor = r.valor;
    await act("app", `Paga pela notificação: ${r.conta}`, (d) => ops.setRecurringPaid(d, r.id, b, true));
  } else if (tipo === "bill") {
    const x = doc.bills.find((y) => y.id === Number(a));
    if (!x) return NextResponse.json({ erro: "conta não encontrada" }, { status: 404 });
    nome = x.conta;
    valor = x.valor;
    await act("app", `Paga pela notificação: ${x.conta}`, (d) => ops.updateBill(d, x.id, { pago: true }));
  } else if (tipo === "fatura") {
    nome = "Fatura do cartão";
    await mutate((d) => {
      d.faturasPagas[b ? `${a}:${b}` : a] = true;
    });
  } else return NextResponse.json({ erro: "conta desconhecida" }, { status: 400 });
  await mutate((d) => ops.atividade(d));
  revalidatePath("/", "layout");
  return NextResponse.json({ titulo: "Paga", texto: `${nome}${valor != null ? ` · ${money(valor)}` : ""} marcada como paga.` });
}
