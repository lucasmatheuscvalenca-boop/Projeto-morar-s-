// Os avisos do Asaas: quando um pagamento cai, o acesso da pessoa é liberado e quem cuida do app recebe um aviso.
import { NextResponse, type NextRequest } from "next/server";
import { avisoEhDoAsaas, confirmarPagamento } from "@/lib/asaas";
import { registrarErro } from "@/lib/erros";
import { pushAll } from "@/lib/push";
import { ADMIN, comUsuario } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await avisoEhDoAsaas(req.headers.get("asaas-access-token")))) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const corpo = (await req.json().catch(() => null)) as { event?: string; checkout?: { id?: string } } | null;
  // só o pagamento confirmado interessa; o resto é aceito e ignorado, para o Asaas não ficar reenviando
  if (corpo?.event !== "CHECKOUT_PAID" || typeof corpo.checkout?.id !== "string") return NextResponse.json({ ok: true });
  try {
    const pago = await confirmarPagamento(corpo.checkout.id.slice(0, 100));
    if (pago) {
      const valor = pago.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await comUsuario(ADMIN, () => pushAll({ title: "Pagamento recebido", body: `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}). O acesso já foi liberado.`, url: "/ajustes#pessoas", tag: "pagamento" })).catch((e) => registrarErro("asaas: avisar", e));
    }
  } catch (e) {
    await registrarErro("asaas: confirmar", e);
    // erro nosso: o Asaas tenta de novo
    return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
