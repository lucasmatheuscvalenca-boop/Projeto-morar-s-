// Os avisos do Asaas: quando um pagamento cai, quem cuida do app recebe um aviso. O primeiro pagamento espera a conferência; a renovação soma sozinha.
import { NextResponse, type NextRequest } from "next/server";
import { anotarAssinatura, anotarRecusa, assinaturaEncerrada, devolucaoDaAssinatura, avisoEhDoAsaas, cobrancaConhecida, confirmarPagamento, desfazerPagamento, donoDaAssinatura, pagamentoDaAssinatura } from "@/lib/asaas";
import { anotarContestacao } from "@/lib/suporte";
import { registrarErro } from "@/lib/erros";
import { avisarDono } from "@/lib/avisarDono";
import { pushAll } from "@/lib/push";
import { comUsuario } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await avisoEhDoAsaas(req.headers.get("asaas-access-token")))) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const corpo = (await req.json().catch(() => null)) as { event?: string; checkout?: { id?: string }; payment?: { id?: string; checkoutSession?: string | null; subscription?: string | null; externalReference?: string | null; dueDate?: string | null }; subscription?: { id?: string; checkoutSession?: string | null; externalReference?: string | null } } | null;
  const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const avisar = (title: string, body: string, tag: string, url = "/gestao") => avisarDono({ title, body, url, tag }).catch(() => {});
  const avisarCortesia = (nome: string, valor: number) => avisar("Pagou, mas tem cortesia", `${nome.split(" ")[0]} pagou ${brl(valor)}, mas usa sem custo. A cortesia continua; devolva o dinheiro pelo Asaas.`, "pagamento");
  const curto = (x: unknown) => (typeof x === "string" && x ? x.slice(0, 100) : null);
  const ev = corpo?.event ?? "";
  const sub = curto(corpo?.payment?.subscription);
  // o mensal que renova sozinho: a assinatura nasceu, uma cobrança dela foi paga ou recusada, ou ela acabou
  try {
    if (ev === "SUBSCRIPTION_CREATED" && curto(corpo?.subscription?.id)) {
      await anotarAssinatura({ id: curto(corpo!.subscription!.id)!, checkoutSession: curto(corpo!.subscription!.checkoutSession), externalReference: curto(corpo!.subscription!.externalReference) });
      return NextResponse.json({ ok: true });
    }
    if ((ev === "SUBSCRIPTION_DELETED" || ev === "SUBSCRIPTION_INACTIVATED") && curto(corpo?.subscription?.id)) {
      const nome = await assinaturaEncerrada(curto(corpo!.subscription!.id)!, ev === "SUBSCRIPTION_DELETED" ? "cancelada" : "parada");
      if (nome) await avisar("Renovação automática encerrada", `A renovação automática de ${nome.split(" ")[0]} foi encerrada. O acesso segue até o fim do que já foi pago.`, "assinatura");
      return NextResponse.json({ ok: true });
    }
    if (sub && curto(corpo?.payment?.id) && (ev === "PAYMENT_CONFIRMED" || ev === "PAYMENT_RECEIVED")) {
      const p = corpo!.payment!;
      const r = await pagamentoDaAssinatura({ id: curto(p.id)!, subscription: sub, checkoutSession: curto(p.checkoutSession), externalReference: curto(p.externalReference), dueDate: curto(p.dueDate) });
      if (r.tipo === "desconhecida") await registrarErro("asaas: assinatura sem dono", new Error("chegou o pagamento de uma assinatura que o app não conhece; confira no Asaas"));
      else if (r.tipo === "repetido") { /* já contado */ } else if (r.semConta) {
        await registrarErro("asaas: pagamento de conta apagada", new Error(`chegou uma cobrança de assinatura de ${brl(r.valor)} de uma conta que já foi apagada; cancele a assinatura e devolva o dinheiro pelo Asaas`));
        await avisar("Pagamento de conta apagada", `Chegou uma cobrança de ${brl(r.valor)} de uma conta que não existe mais. Cancele a assinatura e devolva o dinheiro pelo Asaas.`, "pagamento");
      } else if (r.tipo === "primeiro" && r.cortesia) await avisarCortesia(r.nome, r.valor);
      else if (r.tipo === "primeiro") await avisar("Pagamento recebido", r.conferir ? `${r.nome.split(" ")[0]} assinou o mensal ${r.pix ? "por Pix" : "no cartão"} (${brl(r.valor)}), renovando sozinho. Confira se caiu e libere o acesso na Gestão.` : `${r.nome.split(" ")[0]} assinou o mensal ${r.pix ? "por Pix" : "no cartão"} (${brl(r.valor)}), renovando sozinho. O acesso já está aberto.`, "pagamento");
      else if (r.tipo === "renovacao") await avisar("Renovação recebida", `O mensal de ${r.nome.split(" ")[0]} renovou ${r.pix ? "por Pix" : "sozinho no cartão"} (${brl(r.valor)}).`, "pagamento");
      return NextResponse.json({ ok: true });
    }
    if (sub && ev === "PAYMENT_REFUNDED") {
      const r = await devolucaoDaAssinatura(sub, curto(corpo?.payment?.id));
      if (r.mexeu) await avisar("Pagamento devolvido", r.cancelou ? `Uma devolução feita no Asaas foi anotada: o acesso de ${r.nome.split(" ")[0] || "uma pessoa"} foi ajustado e a renovação automática foi cancelada.` : `Uma devolução feita no Asaas foi anotada, mas não consegui cancelar a renovação automática de ${r.nome.split(" ")[0] || "uma pessoa"}. Cancele a assinatura no Asaas.`, "devolucao");
      if (!r.cancelou) await registrarErro("asaas: devolução sem cancelar a assinatura", new Error("uma cobrança de assinatura foi devolvida, mas a renovação não foi cancelada; cancele a assinatura no Asaas"));
      return NextResponse.json({ ok: true });
    }
    if (sub && (ev === "PAYMENT_OVERDUE" || ev === "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED")) {
      const achado = await donoDaAssinatura(sub);
      // página de Pix aberta e abandonada (a pessoa pagou de outro jeito, ou desistiu) também "vence" no Asaas: não é atraso de ninguém
      const dono = achado?.vale ? achado : null;
      // repetido, atrasado ou de um mês que já está pago: ninguém é avisado de novo. O Pix só conta quando vence
      if (dono?.nome && !(dono.pix && ev !== "PAYMENT_OVERDUE") && !(await anotarRecusa(sub, curto(corpo?.payment?.id), curto(corpo?.payment?.dueDate)))) return NextResponse.json({ ok: true });
      if (dono?.nome && dono.pix) {
        // no Pix a cobrança do mês venceu sem pagamento: a pessoa não ativou o Pix Automático (ou o débito não passou)
        if (ev === "PAYMENT_OVERDUE") {
          await avisar("Pix do mês não foi pago", `O Pix do mensal de ${dono.nome.split(" ")[0]} venceu sem pagamento. Se não pagar, o acesso fecha depois da tolerância.`, "assinatura");
          await comUsuario(dono.uid, () => pushAll({ title: "O Pix deste mês está em aberto", body: "Pague o Pix do seu plano pelo app para não ficar sem anotar.", url: "/assinar", tag: "assinatura" })).catch(() => {});
        }
      } else if (dono?.nome) {
        await avisar("Cartão não passou na renovação", `A cobrança do mensal de ${dono.nome.split(" ")[0]} não passou no cartão. O Asaas tenta de novo; se não passar, o acesso fecha depois da tolerância.`, "assinatura");
        await comUsuario(dono.uid, () => pushAll({ title: "O cartão não passou na renovação", body: "Não conseguimos cobrar o seu plano no cartão. Confira o cartão ou renove pelo app para não ficar sem anotar.", url: "/assinar", tag: "assinatura" })).catch(() => {});
      }
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    await registrarErro("asaas: assinatura", e);
    return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
  }
  // devolução feita direto no Asaas e contestação no banco: chegam como eventos da cobrança, com a página de pagamento dentro
  const pagina = curto(corpo?.payment?.checkoutSession) ?? (sub && /^PAYMENT_(REFUNDED|CHARGEBACK_)/.test(ev) ? (await donoDaAssinatura(sub).catch(() => null))?.pagina ?? null : null);
  if (pagina && corpo?.event) {
    try {
      if (corpo.event === "PAYMENT_REFUNDED") {
        if (await desfazerPagamento(pagina)) await avisarDono({ title: "Pagamento devolvido", body: "Uma devolução feita no Asaas foi anotada e o acesso da pessoa foi ajustado.", url: "/gestao", tag: "devolucao" }).catch(() => {});
      } else if (corpo.event === "PAYMENT_CHARGEBACK_REQUESTED" || corpo.event === "PAYMENT_CHARGEBACK_DISPUTE") {
        const c = await anotarContestacao(pagina);
        if (c) await avisarDono({ title: "Cobrança contestada", body: `${c.nome.split(" ")[0]} contestou uma cobrança no banco. Veja na gestão.`, url: `/gestao/suporte/${c.id}`, tag: "contestacao" }).catch(() => {});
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
      await avisarDono({ title: "Pagamento de conta apagada", body: `Chegou um pagamento de ${valor} de uma conta que não existe mais. Devolva o dinheiro pelo Asaas.`, url: "/gestao", tag: "pagamento" }).catch(() => {});
    } else if (pago?.cortesia) await avisarCortesia(pago.nome, pago.valor);
    else if (pago?.devolvido) console.log("[asaas] pago que já tinha sido devolvido: o acesso não abre");
    else if (pago?.desativada) {
      const valor = pago.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await avisarDono({ title: "Pagamento de conta desativada", body: `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}), mas a conta está desativada. Ative na Gestão ou devolva o dinheiro.`, url: "/gestao", tag: "pagamento" }).catch((e) => registrarErro("asaas: avisar", e));
    } else if (pago) {
      const valor = pago.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await avisarDono({ title: "Pagamento recebido", body: pago.conferir ? `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}). Confira se caiu e libere o acesso na Gestão.` : `${pago.nome.split(" ")[0]} pagou o plano ${pago.plano} (${valor}). O acesso já está aberto.`, url: "/gestao", tag: "pagamento" }).catch((e) => registrarErro("asaas: avisar", e));
    }
  } catch (e) {
    await registrarErro("asaas: confirmar", e);
    // erro nosso: o Asaas tenta de novo
    return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
