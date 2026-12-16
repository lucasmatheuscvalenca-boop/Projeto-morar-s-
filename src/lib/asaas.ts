// Pagamento pelo Asaas: o app abre uma página de pagamento do Asaas para a pessoa (Pix ou cartão) e,
// quando o Asaas avisa que foi pago, libera o acesso sozinho. A chave fica só no servidor.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { anotarPagamento, precoAnualDe, vendaDe } from "./acesso";
import { addDays, todayISO } from "./dates";
import { ADMIN, mutateDe, readDocDe, type Cobranca } from "./store";

const API = "https://api.asaas.com/v3";
export type Plano = "mensal" | "anual";

/** O pagamento pelo site está ligado? (tem chave guardada) */
export async function asaasLigado(): Promise<boolean> {
  return Boolean(vendaDe(await readDocDe(ADMIN)).asaas?.chave);
}

/** Guarda a chave (ou apaga, com vazio) e garante o segredo dos avisos. Devolve o segredo. */
export async function guardarChaveAsaas(chave: string | null): Promise<string> {
  return mutateDe(ADMIN, (d) => {
    const v = vendaDe(d);
    const token = v.asaas?.token || randomBytes(24).toString("base64url");
    const nova = chave === null ? v.asaas?.chave : chave.trim() || undefined;
    d.venda = { ...v, asaas: { token, ...(nova ? { chave: nova, ...(v.asaas?.recorrente ? { recorrente: true } : {}) } : {}) } };
    return token;
  });
}

export function valorDoPlano(v: { preco: number; precoAnual?: number }, plano: Plano): number {
  return plano === "anual" ? precoAnualDe(v) : v.preco;
}

/**
 * Abre a página de pagamento da pessoa no Asaas e devolve o link. O anual aceita até 12 parcelas no cartão;
 * se a conta não aceitar parcelamento, tenta de novo só à vista.
 */
export async function abrirPagamento(uid: string, plano: Plano, base: string, sozinho = false): Promise<{ link?: string; erro?: string }> {
  const doc = await readDocDe(ADMIN);
  const v = vendaDe(doc);
  const chave = v.asaas?.chave;
  if (!chave) return { erro: "O pagamento pelo site ainda não está ligado." };
  if (!doc.usuarios?.some((u) => u.id === uid && u.ativo)) return { erro: "Entre de novo." };
  const valor = valorDoPlano(v, plano);
  if (!(valor >= 5)) return { erro: "Valor do plano inválido." };
  // o mensal que renova sozinho: só cartão (regra do Asaas), cobrado todo mês a partir de hoje
  const recorrente = sozinho && plano === "mensal" && Boolean(v.asaas?.recorrente);
  const corpo = (parcelado: boolean) => recorrente ? {
    billingTypes: ["CREDIT_CARD"],
    chargeTypes: ["RECURRENT"],
    subscription: { cycle: "MONTHLY", nextDueDate: `${todayISO()} 00:00:00` },
    externalReference: uid,
    minutesToExpire: 120,
    callback: { successUrl: `${base}/assinar?volta=pago`, cancelUrl: `${base}/assinar`, expiredUrl: `${base}/assinar` },
    items: [{ name: "Meu Banqueiro · mensal", description: "Renova sozinho todo mês. Cancele quando quiser.", quantity: 1, value: valor }],
  } : ({
    billingTypes: ["PIX", "CREDIT_CARD"],
    chargeTypes: parcelado ? ["DETACHED", "INSTALLMENT"] : ["DETACHED"],
    ...(parcelado ? { installment: { maxInstallmentCount: 12 } } : {}),
    minutesToExpire: 120,
    callback: { successUrl: `${base}/assinar?volta=pago`, cancelUrl: `${base}/assinar`, expiredUrl: `${base}/assinar` },
    items: [{ name: plano === "anual" ? "Meu Banqueiro · 12 meses" : "Meu Banqueiro · 1 mês", description: plano === "anual" ? "Acesso por 12 meses" : "Acesso por 30 dias", quantity: 1, value: valor }],
  });
  const pedir = async (parcelado: boolean) => {
    const r = await fetch(`${API}/checkouts`, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "meu-banqueiro", access_token: chave }, body: JSON.stringify(corpo(parcelado)), signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({}))) as { id?: string; link?: string; errors?: { description?: string }[] };
    return { ok: r.ok && Boolean(j.id), status: r.status, j };
  };
  let r = await pedir(plano === "anual");
  if (!r.ok && plano === "anual" && r.status === 400) r = await pedir(false);
  if (!r.ok || !r.j.id) throw new Error(`asaas checkout ${r.status}: ${(r.j.errors ?? []).map((e) => e.description).join(" | ").slice(0, 300)}`);
  const id = r.j.id;
  await mutateDe(ADMIN, (d) => {
    const venda = vendaDe(d);
    const agora = Date.now();
    const cobranca: Cobranca = { id, uid, plano, valor, criadoEm: new Date(agora).toISOString(), ...(recorrente ? { recorrente: true as const } : {}) };
    // a limpeza é por idade, nunca por quantidade: uma página aberta há pouco não pode sumir antes de ser paga
    // (abertas valem 2 dias, bem mais que a página do Asaas; pagas ficam 400 dias, para a devolução de um anual ainda achar a cobrança)
    const vivas = (venda.cobrancas ?? []).filter((c) => (c.assinatura && (d.usuarios ?? []).some((u) => u.acesso?.assinatura?.id === c.assinatura)) || agora - Date.parse(c.criadoEm) < (c.pagoEm ? 400 : 2) * 86_400_000);
    d.venda = { ...venda, cobrancas: [...vivas, cobranca] };
  });
  return { link: typeof r.j.link === "string" && r.j.link.startsWith("https://") ? r.j.link : `https://asaas.com/checkoutSession/show?id=${encodeURIComponent(id)}` };
}

/** O segredo que veio no aviso é o nosso? */
export async function avisoEhDoAsaas(recebido: string | null): Promise<boolean> {
  const token = vendaDe(await readDocDe(ADMIN)).asaas?.token;
  if (!token || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * O Asaas avisou que um checkout foi pago (conta uma vez só). Renovação: soma o período na hora.
 * Primeiro pagamento de quem criou a conta sem cupom: fica anotado e espera a conferência de quem cuida do app (`conferir`).
 * Devolve quem pagou, ou null se a cobrança não é nossa ou já tinha sido contada.
 */
export async function confirmarPagamento(checkoutId: string, hoje = todayISO()): Promise<{ nome: string; plano: Plano; valor: number; conferir: boolean; semConta?: true } | null> {
  const marcada = await mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    if (!c || c.pagoEm) return null;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    c.pagoEm = hoje;
    // a conta foi apagada antes de o pagamento cair: fica anotado, para quem cuida do app devolver o dinheiro
    if (!u) return { uid: c.uid, nome: "", plano: c.plano, valor: c.valor, conferir: false, semConta: true as const };
    const conferir = u.acesso?.status === "pagar";
    // pagou duas vezes antes da conferência: os períodos somam
    if (conferir) u.acesso = { ...u.acesso!, pagou: { em: hoje, meses: (u.acesso!.pagou?.meses ?? 0) + (c.plano === "anual" ? 12 : 1) } };
    return { uid: c.uid, nome: u.nome, plano: c.plano, valor: c.valor, conferir };
  });
  if (!marcada) return null;
  if ("semConta" in marcada) return { nome: "", plano: marcada.plano, valor: marcada.valor, conferir: false, semConta: true };
  if (!marcada.conferir) await anotarPagamento(marcada.uid, marcada.plano === "anual" ? 12 : 1, hoje);
  return { nome: marcada.nome, plano: marcada.plano, valor: marcada.valor, conferir: marcada.conferir };
}

/** A página de pagamento é nossa? (serve para um aviso repetido do Asaas não virar alarme falso) */
export async function cobrancaConhecida(checkoutId: string): Promise<boolean> {
  return Boolean((await readDocDe(ADMIN)).venda?.cobrancas?.some((x) => x.id === checkoutId));
}

/** Tira do acesso o período de uma cobrança devolvida (uma vez só por cobrança). Devolve se mexeu. */
export async function desfazerPagamento(checkoutId: string, hoje = todayISO(), cobrancaDaAssinatura?: string | null): Promise<boolean> {
  return mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    if (!c || !c.pagoEm) return false;
    // a página que renova sozinha tem uma cobrança por mês: cada devolução conta pela cobrança, não pela página
    if (c.recorrente && cobrancaDaAssinatura) {
      if (c.devolvidos?.includes(cobrancaDaAssinatura)) return false;
      c.devolvidos = [...(c.devolvidos ?? []), cobrancaDaAssinatura].slice(-40);
    } else if (c.devolvidoEm) return false;
    c.devolvidoEm = hoje;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    // devolvido antes da conferência: o pagamento deixa de esperar a liberação
    if (u?.acesso?.status === "pagar" && u.acesso.pagou) {
      const meses = u.acesso.pagou.meses - (c.plano === "anual" ? 12 : 1);
      const { pagou: _, ...resto } = u.acesso;
      u.acesso = meses > 0 ? { ...resto, pagou: { ...u.acesso.pagou, meses } } : resto;
    }
    if (u?.acesso?.ate && (u.acesso.status === "ativa" || u.acesso.status === "cancelada")) {
      const ate = addDays(u.acesso.ate, c.plano === "anual" ? -365 : -30);
      // sobrou período pago (pagou duas vezes, por exemplo): só encurta; senão, o acesso acaba hoje
      u.acesso = ate > hoje ? { ...u.acesso, ate } : { ...u.acesso, status: "cancelada", ate: addDays(hoje, -1) };
    }
    return true;
  });
}

/**
 * Devolve o dinheiro de uma página de pagamento: acha as cobranças dela no Asaas e pede o estorno
 * (o parcelado é estornado inteiro, de uma vez). O acesso é ajustado em seguida.
 */
export async function estornar(checkoutId: string, motivo: string, hoje = todayISO()): Promise<{ ok: true; valor: number; aviso?: string } | { erro: string }> {
  const doc = await readDocDe(ADMIN);
  const chave = vendaDe(doc).asaas?.chave;
  const c = doc.venda?.cobrancas?.find((x) => x.id === checkoutId);
  if (!chave) return { erro: "O pagamento pelo Asaas não está ligado." };
  if (!c?.pagoEm) return { erro: "Não achei esse pagamento." };
  if (c.devolvidoEm) return { erro: "Esse pagamento já foi devolvido." };
  const cab = { "Content-Type": "application/json", "User-Agent": "meu-banqueiro", access_token: chave };
  let devolvida: string | null = null;
  const falha = (j: { errors?: { description?: string }[] }, status: number) => (j.errors ?? []).map((e) => e.description).filter(Boolean).join(" ").slice(0, 300) || `o Asaas respondeu ${status}`;
  try {
    // a página que renova sozinha: as cobranças ficam na assinatura; devolve a mais recente e para de cobrar
    const daAssinatura = c.recorrente && c.assinatura ? c.assinatura : null;
    const r = await fetch(`${API}/payments?${daAssinatura ? `subscription=${encodeURIComponent(daAssinatura)}` : `checkoutSession=${encodeURIComponent(checkoutId)}`}&limit=100`, { headers: cab, signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({}))) as { data?: { id?: string; status?: string; installment?: string | null; dueDate?: string }[]; errors?: { description?: string }[] };
    if (!r.ok) return { erro: `Não consegui consultar o pagamento: ${falha(j, r.status)}` };
    let pagas = (j.data ?? []).filter((p) => p.id && (p.status === "RECEIVED" || p.status === "CONFIRMED"));
    if (daAssinatura) pagas = pagas.sort((a, b) => String(b.dueDate).localeCompare(String(a.dueDate))).slice(0, 1);
    if (daAssinatura) devolvida = pagas[0]?.id ?? null;
    if (!pagas.length) return { erro: "O Asaas não tem cobrança paga para devolver nessa página (pode já ter sido devolvida por lá)." };
    const parcelamento = pagas.find((p) => p.installment)?.installment;
    const alvos = parcelamento ? [`${API}/installments/${encodeURIComponent(parcelamento)}/refund`] : pagas.map((p) => `${API}/payments/${encodeURIComponent(p.id!)}/refund`);
    for (const url of alvos) {
      const e = await fetch(url, { method: "POST", headers: cab, body: JSON.stringify({ description: motivo.slice(0, 200) }), signal: AbortSignal.timeout(20_000) });
      const ej = (await e.json().catch(() => ({}))) as { errors?: { description?: string }[] };
      if (!e.ok) return { erro: `O Asaas não aceitou a devolução: ${falha(ej, e.status)}` };
    }
  } catch {
    return { erro: "Não consegui falar com o Asaas agora. Tente de novo em instantes." };
  }
  if (c.recorrente && c.assinatura) {
    const fim = await devolucaoDaAssinatura(c.assinatura, devolvida, hoje);
    return { ok: true, valor: c.valor, ...(fim.cancelou ? {} : { aviso: "O dinheiro foi devolvido, mas não consegui cancelar a renovação no cartão. Cancele a assinatura dessa pessoa no Asaas, senão ela é cobrada de novo no mês que vem." }) };
  }
  await desfazerPagamento(checkoutId, hoje);
  return { ok: true, valor: c.valor };
}

// ───────── o mensal que renova sozinho no cartão ─────────

const cabecalho = (chave: string) => ({ "Content-Type": "application/json", "User-Agent": "meu-banqueiro", access_token: chave });
const textoDoErro = (j: { errors?: { description?: string }[] }, status: number) => (j.errors ?? []).map((e) => e.description).filter(Boolean).join(" ").slice(0, 300) || `o Asaas respondeu ${status}`;

/** Os avisos que o Asaas precisa mandar para a renovação funcionar. */
export const AVISOS_DA_RENOVACAO = ["CHECKOUT_PAID", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "SUBSCRIPTION_CREATED", "SUBSCRIPTION_INACTIVATED", "SUBSCRIPTION_DELETED"];

/**
 * Liga ou desliga o mensal que renova sozinho. Para ligar, o app confere o aviso cadastrado no Asaas e
 * marca nele os eventos de cobrança e de assinatura que faltam: sem eles, a renovação seria cobrada e o app não saberia.
 */
export async function ligarRenovacao(liga: boolean, base: string): Promise<{ ok: true } | { erro: string }> {
  const chave = vendaDe(await readDocDe(ADMIN)).asaas?.chave;
  if (!chave) return { erro: "Guarde a chave do Asaas primeiro." };
  if (liga) {
    try {
      const r = await fetch(`${API}/webhooks?limit=100`, { headers: cabecalho(chave), signal: AbortSignal.timeout(15_000) });
      const j = (await r.json().catch(() => ({}))) as { data?: { id?: string; url?: string; enabled?: boolean; events?: string[] }[]; errors?: { description?: string }[] };
      if (!r.ok) return { erro: `Não consegui conferir os avisos no Asaas: ${textoDoErro(j, r.status)}` };
      const nosso = (j.data ?? []).find((w) => w.id && w.url === `${base}/api/asaas`);
      if (!nosso) return { erro: "Não achei no Asaas o aviso com o endereço do app. Cadastre o aviso (passo acima) e tente de novo." };
      const faltam = AVISOS_DA_RENOVACAO.filter((e) => !(nosso.events ?? []).includes(e));
      if (faltam.length || nosso.enabled === false) {
        const p = await fetch(`${API}/webhooks/${encodeURIComponent(nosso.id!)}`, { method: "PUT", headers: cabecalho(chave), body: JSON.stringify({ enabled: true, events: [...(nosso.events ?? []), ...faltam] }), signal: AbortSignal.timeout(15_000) });
        const pj = (await p.json().catch(() => ({}))) as { events?: string[]; errors?: { description?: string }[] };
        if (!p.ok || AVISOS_DA_RENOVACAO.some((e) => !(pj.events ?? []).includes(e))) return { erro: `O Asaas não aceitou marcar os avisos de renovação: ${textoDoErro(pj, p.status)}` };
      }
    } catch {
      return { erro: "Não consegui falar com o Asaas agora. Tente de novo em instantes." };
    }
  }
  await mutateDe(ADMIN, (d) => {
    const v = vendaDe(d);
    if (!v.asaas?.chave) return;
    const { recorrente: _, ...resto } = v.asaas;
    d.venda = { ...v, asaas: liga ? { ...resto, recorrente: true } : resto };
  });
  return { ok: true };
}

/** Liga a assinatura do Asaas à página de pagamento que a criou (e à pessoa). Devolve o id da página, ou null se não é nossa. */
async function paginaDaAssinatura(sub: string, pistas: { pagina?: string | null; ref?: string | null }, hoje: string): Promise<string | null> {
  const ligar = (p: { pagina?: string | null; ref?: string | null }) => mutateDe(ADMIN, (d) => {
    const todas = d.venda?.cobrancas ?? [];
    const ja = todas.find((c) => c.assinatura === sub);
    if (ja) return ja.id;
    const c = (p.pagina ? todas.find((x) => x.id === p.pagina && x.recorrente) : undefined) ?? (p.ref ? [...todas].reverse().find((x) => x.uid === p.ref && x.recorrente && !x.assinatura) : undefined);
    if (!c) return null;
    c.assinatura = sub;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    if (u?.acesso) {
      // os dias que a pessoa já tinha (grátis ou pagos) antes desta assinatura: guardados para somar em toda renovação
      const sobra = u.acesso.ate && u.acesso.status !== "pagar" ? Math.round((Date.parse(`${u.acesso.ate}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000) - (c.pagoEm ? 30 : 0) : 0;
      u.acesso = { ...u.acesso, assinatura: { id: sub, desde: hoje, ...(sobra > 0 ? { folga: Math.min(sobra, 400) } : {}) } };
    }
    return c.id;
  });
  const achou = await ligar(pistas);
  if (achou) return achou;
  // o aviso não trouxe a página: pergunta ao Asaas de onde veio a assinatura
  const chave = vendaDe(await readDocDe(ADMIN)).asaas?.chave;
  if (!chave) return null;
  const r = await fetch(`${API}/subscriptions/${encodeURIComponent(sub)}`, { headers: cabecalho(chave), signal: AbortSignal.timeout(15_000) });
  // não existe, ou a chave não vale mais: não é nossa (repetir o aviso não resolveria e travaria a fila do Asaas)
  if (r.status === 404 || r.status === 401 || r.status === 403) return null;
  const j = (await r.json().catch(() => ({}))) as { checkoutSession?: string | null; externalReference?: string | null };
  if (!r.ok) throw new Error(`asaas assinatura ${r.status}`);
  return ligar({ pagina: j.checkoutSession, ref: j.externalReference });
}

/** O Asaas avisou que a assinatura nasceu: guarda de quem é. */
export async function anotarAssinatura(s: { id: string; checkoutSession?: string | null; externalReference?: string | null }, hoje = todayISO()): Promise<boolean> {
  return Boolean(await paginaDaAssinatura(s.id, { pagina: s.checkoutSession, ref: s.externalReference }, hoje));
}

export type PagoDaAssinatura =
  | { tipo: "desconhecida" }
  | { tipo: "repetido" }
  | { tipo: "primeiro"; nome: string; valor: number; conferir: boolean; semConta?: true }
  | { tipo: "renovacao"; nome: string; valor: number; uid: string; semConta?: true };

/**
 * Uma cobrança da assinatura foi paga (cada uma conta uma vez só). A primeira segue o caminho de sempre
 * (quem é novo espera a conferência); as seguintes renovam o acesso sozinhas, até um mês depois do vencimento cobrado.
 */
export async function pagamentoDaAssinatura(p: { id: string; subscription: string; checkoutSession?: string | null; externalReference?: string | null; dueDate?: string | null }, hoje = todayISO()): Promise<PagoDaAssinatura> {
  const pagina = await paginaDaAssinatura(p.subscription, { pagina: p.checkoutSession, ref: p.externalReference }, hoje);
  if (!pagina) return { tipo: "desconhecida" };
  const vencDito = typeof p.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) && p.dueDate <= addDays(hoje, 5) ? p.dueDate : null;
  const venc = vencDito ?? hoje;
  const passo = await mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === pagina);
    if (!c || c.pagamentos?.includes(p.id)) return null;
    c.pagamentos = [...(c.pagamentos ?? []), p.id].slice(-40);
    if (!c.pagoEm) return { tipo: "primeiro" as const };
    // a primeira cobrança já foi contada pelo aviso da página paga: é a mesma, não soma de novo
    const perto = (dia: string) => dia >= addDays(c.pagoEm!, -3) && dia <= addDays(c.pagoEm!, 3);
    if (c.pagamentos.length === 1 && (perto(hoje) || (vencDito && perto(vencDito)))) return null;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    if (!u?.acesso) return { tipo: "renovacao" as const, nome: "", valor: c.valor, uid: c.uid, semConta: true as const };
    const a = u.acesso;
    // quem cuida do app ainda não conferiu o primeiro: o mês novo soma no que espera a conferência
    if (a.status === "pagar") u.acesso = { ...a, pagou: { em: hoje, meses: (a.pagou?.meses ?? 0) + 1 } };
    else {
      const ate = addDays(venc, 31 + (a.assinatura?.folga ?? 0));
      u.acesso = { ...a, status: "ativa", ate: a.ate && a.ate > ate ? a.ate : ate, pagoEm: hoje };
    }
    return { tipo: "renovacao" as const, nome: u.nome, valor: c.valor, uid: c.uid };
  });
  if (!passo) return { tipo: "repetido" };
  if (passo.tipo === "renovacao") return passo;
  const pago = await confirmarPagamento(pagina, hoje);
  if (!pago) return { tipo: "repetido" };
  return { tipo: "primeiro", nome: pago.nome, valor: pago.valor, conferir: pago.conferir, ...(pago.semConta ? { semConta: true as const } : {}) };
}

/** De quem é a assinatura (para os avisos de cartão recusado e de assinatura encerrada). */
export async function donoDaAssinatura(sub: string): Promise<{ uid: string; nome: string; pagina: string } | null> {
  const d = await readDocDe(ADMIN);
  const c = d.venda?.cobrancas?.find((x) => x.assinatura === sub);
  if (!c) return null;
  return { uid: c.uid, nome: d.usuarios?.find((x) => x.id === c.uid)?.nome ?? "", pagina: c.id };
}

/** A assinatura acabou no Asaas (cancelada lá ou aqui): o acesso segue até o fim do período pago e não renova mais. */
export async function assinaturaEncerrada(sub: string): Promise<string | null> {
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.acesso?.assinatura?.id === sub);
    if (!u?.acesso) return null;
    const { assinatura: _, ...resto } = u.acesso;
    u.acesso = resto;
    return u.nome;
  });
}

/** Cancela a renovação da pessoa no Asaas. O que já foi pago continua valendo até o fim. */
export async function cancelarRenovacao(uid: string): Promise<{ ok: true; nome: string } | { erro: string }> {
  const d = await readDocDe(ADMIN);
  const u = d.usuarios?.find((x) => x.id === uid);
  const sub = u?.acesso?.assinatura?.id;
  if (!u || !sub) return { erro: "Não achei uma renovação automática na sua conta." };
  const chave = vendaDe(d).asaas?.chave;
  if (!chave) return { erro: "Não deu para cancelar por aqui agora. Fale com a gente pelo WhatsApp." };
  try {
    const r = await fetch(`${API}/subscriptions/${encodeURIComponent(sub)}`, { method: "DELETE", headers: cabecalho(chave), signal: AbortSignal.timeout(15_000) });
    // 404: já não existe no Asaas, então não cobra mais
    if (!r.ok && r.status !== 404) return { erro: "Não deu para cancelar agora. Tente de novo em instantes." };
  } catch {
    return { erro: "Não deu para cancelar agora. Tente de novo em instantes." };
  }
  await assinaturaEncerrada(sub);
  return { ok: true, nome: u.nome };
}

/**
 * Rede de segurança: se um aviso do Asaas se perdeu, confere direto as cobranças pagas da assinatura
 * (quem foi cobrado nunca fica de fora por causa de um aviso que não chegou). Devolve se mudou algo.
 */
export async function conferirAssinatura(uid: string, hoje = todayISO()): Promise<boolean> {
  const d = await readDocDe(ADMIN);
  const sub = d.usuarios?.find((x) => x.id === uid)?.acesso?.assinatura?.id;
  const chave = vendaDe(d).asaas?.chave;
  if (!sub || !chave) return false;
  const r = await fetch(`${API}/payments?subscription=${encodeURIComponent(sub)}&limit=20`, { headers: cabecalho(chave), signal: AbortSignal.timeout(10_000) });
  const j = (await r.json().catch(() => ({}))) as { data?: { id?: string; status?: string; dueDate?: string; subscription?: string }[] };
  if (!r.ok) return false;
  let mudou = false;
  // só as cobranças que dizem ser desta assinatura, das mais antigas para as mais novas
  const pagas = (j.data ?? []).filter((p) => p.id && p.subscription === sub && (p.status === "CONFIRMED" || p.status === "RECEIVED")).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  for (const p of pagas) {
    const x = await pagamentoDaAssinatura({ id: p.id!, subscription: sub, dueDate: p.dueDate }, hoje);
    if (x.tipo === "primeiro" || x.tipo === "renovacao") mudou = true;
  }
  return mudou;
}

/**
 * Uma cobrança da assinatura foi devolvida (pelo suporte ou direto no Asaas): tira o período dela uma vez só e
 * cancela a renovação, para a pessoa não ser cobrada de novo. Devolve se mexeu no acesso e se conseguiu cancelar.
 */
export async function devolucaoDaAssinatura(sub: string, cobranca: string | null, hoje = todayISO()): Promise<{ mexeu: boolean; cancelou: boolean; nome: string }> {
  const dono = await donoDaAssinatura(sub);
  if (!dono) return { mexeu: false, cancelou: true, nome: "" };
  const mexeu = await desfazerPagamento(dono.pagina, hoje, cobranca ?? `sem-id-${hoje}`);
  const temVinculo = Boolean((await readDocDe(ADMIN)).usuarios?.find((x) => x.id === dono.uid)?.acesso?.assinatura);
  const r = temVinculo ? await cancelarRenovacao(dono.uid).catch(() => ({ erro: "sem resposta" })) : { ok: true as const };
  return { mexeu, cancelou: "ok" in r, nome: dono.nome };
}

/** Quantas pessoas renovam sozinhas hoje (enquanto houver, a chave do Asaas não pode ser apagada: elas não conseguiriam cancelar). */
export async function assinantesVivos(): Promise<number> {
  return ((await readDocDe(ADMIN)).usuarios ?? []).filter((u) => u.acesso?.assinatura).length;
}
