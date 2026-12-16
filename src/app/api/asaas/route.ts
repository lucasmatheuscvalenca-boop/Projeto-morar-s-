// Os avisos do Asaas: quando um pagamento cai, quem cuida do app recebe um aviso. O primeiro pagamento espera a conferência; a renovação soma sozinha.
import { NextResponse, type NextRequest } from "next/server";
import { avisoEhDoAsaas, cobrancaConhecida, confirmarPagamento, desfazerPagamento } from "@/lib/asaas";
import { anotarContestacao } from "@/lib/suporte";
import { registrarErro } from "@/lib/erros";
import { pushAll } from "@/lib/push";
import { ADMIN, comUsuario } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await avisoEhDoAsaas(req.headers.get("asaas-access-token")))) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const corpo = (await req.json().catch(() => null)) as { event?: string; checkout?: { id?: string }; payment?: { checkoutSession?: string | null } } | null;
  // devolução feita direto no Asaas e contestação no banco: chegam como eventos da cobrança, com a página de pagamento dentro
  const pagina = typeof corpo?.payment?.checkoutSession === "string" ? corpo.payment.checkoutSession.slice(0, 100) : null;
  if (pagina && corpo?.event) {
    try {
      if (corpo.event === "PAYMENT_REFUNDED") {
        if (await desfazerPagamento(pagina)) await comUsuario(ADMIN, () => pushAll({ title: "Pagamento devolvido", body: "Uma devolução feita no Asaas foi anotada e o acesso da pessoa foi ajustado.", url: "/gestao", tag: "devolucao" })).catch(() => {});
      } else if (corpo.event === "PAYMENT_CHARGEBACK_REQUESTED" || corpo.event === "PAYMENT_CHARGEBACK_DISPUTE") {
        const c = await anotarContestacao(pagina);
        if (c) await comUsuario(ADMIN, () => pushAll({ title: "Cobrança contestada", body: `${c.nome.split(" ")[0]} contestou uma cobrança no banco. Veja na gestão.`, url: `/gestao/suporte/${c.id}`, tag: "contestacao" })).catch(() => {});
      }
    } catch (e) {
      await registrarErro("asaas: devolução ou contestação", e);
      return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }
  // só o pagamento confirmado interessa; o resto é aceito e ignorado, para o Asaas não ficar reenviando
  if (corpo?.event !== "CHECKOUT_PAID" || typeof corpo.checkout?.id !== "string") return NextResponse.json({ ok: true });
  try {
    const pagina = corpo.checkout.id.slice(0, 100);
    const pago = await confirmarPagamento(pagina);
    // pagamento que não é de nenhuma página nossa fica anotado para conferir à mão; o aviso repetido de um já contado, não
    if (pago === null && !(await cobrancaConhecida(pagina))) await registrarErro("asaas: pagamento sem dono", new Error("chegou um aviso de pagamento de uma página que o app não conhece; confira no Asaas"));
    if (pago?.semConta) {
      const valor = pago.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await registrarErro("asaas: pagamento de conta apagada", new Error(`chegou um pagamento de ${valor} (plano ${pago.plano}) de uma conta que já foi apagada; devolva o dinheiro pelo Asaas`));
      await comUsuario(ADMIN, () => pushAll({ title: "Pagamento de conta apagada", body: `Chegou um pagamento de ${valor} de uma conta que não existe mais. Devolva o dinheiro pelo Asaas.`, url: "/gestao", tag: "pagamento" })).catch(() => {});
    } else if (pago) {
      const valor = pago.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await comUsuario(ADMIN, () => pushAll({ title: "Pagamento recebido", body: pago.conferir ? `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}). Confira se caiu e libere o acesso na Gestão.` : `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}). O acesso já está aberto.`, url: "/gestao", tag: "pagamento" })).catch((e) => registrarErro("asaas: avisar", e));
    }
  } catch (e) {
    await registrarErro("asaas: confirmar", e);
    // erro nosso: o Asaas tenta de novo
    return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
