// Pagamento pelo Asaas: o app abre uma página de pagamento do Asaas para a pessoa (Pix ou cartão) e,
// quando o Asaas avisa que foi pago, libera o acesso sozinho. A chave fica só no servidor.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { precoAnualDe, somarPeriodo, vendaDe } from "./acesso";
import { addDays, todayISO } from "./dates";
import { ADMIN, mutateDe, readDocDe, type Cobranca, type Doc } from "./store";
import { urlDoApp } from "./config";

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
    d.venda = { ...v, asaas: { token, ...(nova ? { chave: nova, ...(v.asaas?.recorrente ? { recorrente: true } : {}), ...(v.asaas?.pixAuto ? { pixAuto: true } : {}) } : {}) } };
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
    const vivas = (venda.cobrancas ?? []).filter((c) => (c.assinatura && (d.usuarios ?? []).some((u) => u.acesso?.assinatura?.id === c.assinatura)) || agora - Date.parse(c.criadoEm) < (c.pagoEm ? 400 : c.pix ? 10 : 2) * 86_400_000);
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
export async function confirmarPagamento(checkoutId: string, hoje = todayISO()): Promise<Pago | null> {
  return mutateDe(ADMIN, (d) => contarPagamento(d, d.venda?.cobrancas?.find((x) => x.id === checkoutId), hoje));
}

export type Pago = { nome: string; plano: Plano; valor: number; conferir: boolean; semConta?: true; cortesia?: true; /** a conta existe, mas está desativada na Gestão */ desativada?: true; /** o dinheiro foi devolvido antes de o aviso de pago chegar */ devolvido?: true };

/** Quantos dias o acesso ganhou entre o "até" de antes e o de agora (de antes vencido ou vazio: conta de hoje). */
const diasSomados = (antes: string | undefined, depois: string | undefined, hoje: string): number => {
  const base = antes && antes > hoje ? antes : hoje;
  return depois ? Math.max(0, Math.round((Date.parse(`${depois}T12:00:00Z`) - Date.parse(`${base}T12:00:00Z`)) / 86_400_000)) : 0;
};

/**
 * Marca a cobrança como paga e soma o período na MESMA gravação. Em duas gravações, uma falha do banco no meio
 * deixava a cobrança paga e a pessoa sem os dias, e o reenvio do Asaas não consertava (a cobrança já constava paga).
 */
function contarPagamento(d: Doc, c: Cobranca | undefined, hoje: string): Pago | null {
  if (!c || c.pagoEm) return null;
  const u = d.usuarios?.find((x) => x.id === c.uid);
  c.pagoEm = hoje;
  const base = { plano: c.plano, valor: c.valor, conferir: false };
  // a devolução chegou antes do aviso de "pago" (o Asaas não garante a ordem): o acesso não abre
  if (c.devolvidoEm || (c.recorrente && c.devolvidos?.length)) return { ...base, nome: u?.nome ?? "", devolvido: true };
  // a conta foi apagada antes de o pagamento cair: fica anotado, para quem cuida do app devolver o dinheiro
  if (!u) return { ...base, nome: "", semConta: true };
  // ganhou a cortesia com a página de pagamento ainda aberta: a cortesia (sem prazo) fica, e quem cuida do app devolve o dinheiro
  if (u.acesso?.status === "cortesia") return { ...base, nome: u.nome, cortesia: true };
  const meses = c.plano === "anual" ? 12 : 1;
  if (u.acesso?.status === "pagar") {
    // pagou duas vezes antes da conferência: os períodos somam
    u.acesso = { ...u.acesso, pagou: { em: hoje, meses: (u.acesso.pagou?.meses ?? 0) + meses } };
    return { ...base, nome: u.nome, conferir: true };
  }
  const ateAntes = u.acesso?.ate;
  somarPeriodo(u, meses, hoje);
  c.somou = diasSomados(ateAntes, u.acesso?.ate, hoje);
  return { ...base, nome: u.nome, ...(u.ativo ? {} : { desativada: true as const }) };
}

/** A página de pagamento é nossa? (serve para um aviso repetido do Asaas não virar alarme falso) */
export async function cobrancaConhecida(checkoutId: string): Promise<boolean> {
  return Boolean((await readDocDe(ADMIN)).venda?.cobrancas?.some((x) => x.id === checkoutId));
}

/** Tira do acesso o período de uma cobrança devolvida (uma vez só por cobrança). Devolve se mexeu. */
export async function desfazerPagamento(checkoutId: string, hoje = todayISO(), cobrancaDaAssinatura?: string | null): Promise<boolean> {
  return mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    if (!c) return false;
    if (!c.pagoEm) {
      // a devolução antes do aviso de "pago": guarda, para o "pago" atrasado não abrir o acesso
      if (c.recorrente && cobrancaDaAssinatura) c.devolvidos = [...new Set([...(c.devolvidos ?? []), cobrancaDaAssinatura])].slice(-40);
      else c.devolvidoEm ??= hoje;
      return false;
    }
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
      const ate = addDays(u.acesso.ate, -(c.somou ?? (c.plano === "anual" ? 365 : 30)));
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
export async function ligarRenovacao(liga: boolean, base: string, qual: "recorrente" | "pixAuto" = "recorrente"): Promise<{ ok: true } | { erro: string }> {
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
    const { [qual]: _, ...resto } = v.asaas;
    d.venda = { ...v, asaas: liga ? { ...resto, [qual]: true } : resto };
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
  | { tipo: "primeiro"; nome: string; valor: number; conferir: boolean; pix?: boolean; semConta?: true; cortesia?: true }
  | { tipo: "renovacao"; nome: string; valor: number; uid: string; pix?: boolean; semConta?: true };

/**
 * Uma cobrança da assinatura foi paga (cada uma conta uma vez só). A primeira segue o caminho de sempre
 * (quem é novo espera a conferência); as seguintes renovam o acesso sozinhas, até um mês depois do vencimento cobrado.
 */
export async function pagamentoDaAssinatura(p: { id: string; subscription: string; checkoutSession?: string | null; externalReference?: string | null; dueDate?: string | null }, hoje = todayISO()): Promise<PagoDaAssinatura> {
  const pagina = await paginaDaAssinatura(p.subscription, { pagina: p.checkoutSession, ref: p.externalReference }, hoje);
  if (!pagina) return { tipo: "desconhecida" };
  const vencDito = typeof p.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) && p.dueDate <= addDays(hoje, 45) ? p.dueDate : null;
  const venc = vencDito ?? hoje;
  const passo = await mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === pagina);
    if (!c || c.pagamentos?.includes(p.id)) return null;
    c.pagamentos = [...(c.pagamentos ?? []), p.id].slice(-40);
    const dela = d.usuarios?.find((x) => x.id === c.uid)?.acesso?.assinatura;
    if (dela?.id === p.subscription) delete dela.recusou;
    // esta cobrança já foi devolvida (o aviso da devolução chegou antes): não soma
    if (c.devolvidos?.includes(p.id)) return null;
    if (!c.pagoEm) {
      // no Pix a assinatura nasce antes do pagamento: só agora, com o primeiro Pix pago, ela passa a valer para a pessoa
      const dono = c.pix ? d.usuarios?.find((x) => x.id === c.uid) : undefined;
      if (dono?.acesso && !dono.acesso.assinatura) {
        const sobra = dono.acesso.ate && dono.acesso.status !== "pagar" ? Math.round((Date.parse(`${dono.acesso.ate}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000) : 0;
        dono.acesso = { ...dono.acesso, assinatura: { id: p.subscription, desde: hoje, pix: true, ...(sobra > 0 ? { folga: Math.min(sobra, 400) } : {}) } };
      }
      // na mesma gravação: anotar a cobrança e dar os dias não podem se separar
      return { tipo: "primeiro" as const, pix: Boolean(c.pix), pago: contarPagamento(d, c, hoje) };
    }
    // a primeira cobrança já foi contada pelo aviso da página paga: é a mesma, não soma de novo
    const perto = (dia: string) => dia >= addDays(c.pagoEm!, -3) && dia <= addDays(c.pagoEm!, 3);
    if (c.pagamentos.length === 1 && (perto(hoje) || (vencDito && perto(vencDito)))) return null;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    if (!u?.acesso) return { tipo: "renovacao" as const, nome: "", valor: c.valor, uid: c.uid, pix: Boolean(c.pix), semConta: true as const };
    const a = u.acesso;
    // quem cuida do app ainda não conferiu o primeiro: o mês novo soma no que espera a conferência
    if (a.status === "pagar") u.acesso = { ...a, pagou: { em: hoje, meses: (a.pagou?.meses ?? 0) + 1 } };
    else if (a.status !== "cortesia") {
      const ate = addDays(venc, 31 + (a.assinatura?.folga ?? 0));
      u.acesso = { ...a, status: "ativa", ate: a.ate && a.ate > ate ? a.ate : ate, pagoEm: hoje };
      c.somou = diasSomados(a.ate, u.acesso.ate, hoje);
    }
    return { tipo: "renovacao" as const, nome: u.nome, valor: c.valor, uid: c.uid, pix: Boolean(c.pix) };
  });
  if (!passo) return { tipo: "repetido" };
  if (passo.tipo === "renovacao") return passo;
  const pago = passo.pago;
  if (!pago) return { tipo: "repetido" };
  return { tipo: "primeiro", nome: pago.nome, valor: pago.valor, conferir: pago.conferir, pix: passo.pix, ...(pago.semConta ? { semConta: true as const } : {}), ...(pago.cortesia ? { cortesia: true as const } : {}) };
}

/** De quem é a assinatura (para os avisos de cartão recusado e de assinatura encerrada). */
export async function donoDaAssinatura(sub: string): Promise<{ uid: string; nome: string; pagina: string; pix?: boolean; vale: boolean } | null> {
  const d = await readDocDe(ADMIN);
  const c = d.venda?.cobrancas?.find((x) => x.assinatura === sub);
  if (!c) return null;
  const u = d.usuarios?.find((x) => x.id === c.uid);
  // `vale`: é a renovação que a pessoa tem hoje (não uma página de Pix aberta e abandonada, nem uma já cancelada)
  return { uid: c.uid, nome: u?.nome ?? "", pagina: c.id, pix: Boolean(c.pix), vale: Boolean(u?.ativo && u.acesso?.assinatura?.id === sub) };
}

/**
 * A cobrança do mês não passou: a tela do plano para de dizer que está tudo certo. Devolve se é novidade: o aviso repetido, o
 * que chega depois de ela passar e o de um mês que já está pago (de outro jeito, ou uma cobrança antiga) não mudam nada, e
 * ninguém é avisado.
 */
export async function anotarRecusa(sub: string, cobranca: string | null, vencDito: string | null, hoje = todayISO()): Promise<boolean> {
  const venc = vencDito && /^\d{4}-\d{2}-\d{2}$/.test(vencDito) ? vencDito : hoje;
  return mutateDe(ADMIN, (d) => {
    const acesso = d.usuarios?.find((x) => x.acesso?.assinatura?.id === sub)?.acesso, a = acesso?.assinatura;
    if (!a || (cobranca ? a.recusada === cobranca || d.venda?.cobrancas?.some((c) => c.assinatura === sub && c.pagamentos?.includes(cobranca)) : a.recusou === hoje)) return false;
    // o acesso já vai até perto do vencimento seguinte (sem contar os dias que ela tinha antes de assinar)
    if (acesso.status === "ativa" && acesso.ate && addDays(acesso.ate, -(a.folga ?? 0)) >= addDays(venc, 25)) return false;
    a.recusou = hoje;
    if (cobranca) a.recusada = cobranca;
    return true;
  });
}

/**
 * A assinatura acabou no Asaas (cancelada lá ou aqui): o acesso segue até o fim do período pago e não renova mais.
 * `porFora`: quem contou foi o aviso do Asaas (cancelada por lá, ou parada porque a cobrança não passou).
 */
export async function assinaturaEncerrada(sub: string, porFora?: "cancelada" | "parada"): Promise<string | null> {
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.acesso?.assinatura?.id === sub);
    if (!u?.acesso) return null;
    const { assinatura: _, ...resto } = u.acesso;
    u.acesso = { ...resto, ...(porFora === "parada" ? {} : { cancelou: true as const }) };
    // o "não consegui confirmar o cancelamento" que esperava uma pessoa: resolvido (quem não ouviu na hora vê no Suporte)
    for (const p of d.suporte ?? []) if (p.assinatura === sub && p.estado !== "fechado") {
      p.msgs.push({ de: "sistema", texto: "A sua assinatura foi cancelada, e nada mais é cobrado.", at: new Date().toISOString() });
      p.estado = "fechado";
      if (porFora) p.novoParaPessoa = true;
    }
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

// ───────── o mensal por Pix que renova sozinho (Pix Automático) ─────────
// O app cria uma assinatura por Pix no Asaas. A primeira cobrança sai com um QR Code que, além de pagar o mês,
// oferece no banco da pessoa a autorização do Pix Automático. Quem autoriza é debitado sozinho todo mês;
// quem não autoriza recebe a cobrança do mês para pagar por Pix (o link fica em /assinar).

/** O CPF tem 11 números e os dois dígitos finais conferem? */
export function cpfValido(bruto: string): string | null {
  const c = bruto.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return null;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]) ? c : null;
}

const faturaBoa = (u: unknown): string | null => (typeof u === "string" && /^https:\/\/([a-z0-9-]+\.)*asaas\.com\//.test(u) ? u : null);

/** Cancela no Asaas uma assinatura que não vale mais (404 conta como cancelada). */
async function apagarAssinaturaNoAsaas(chave: string, sub: string): Promise<boolean> {
  const r = await fetch(`${API}/subscriptions/${encodeURIComponent(sub)}`, { method: "DELETE", headers: cabecalho(chave), signal: AbortSignal.timeout(15_000) });
  return r.ok || r.status === 404;
}

/**
 * Abre o mensal por Pix com renovação automática: cadastra a pessoa no Asaas (o CPF vai só para lá, o app não guarda),
 * cria a assinatura e devolve o link da primeira cobrança. Uma página aberta há pouco e ainda não paga é reaproveitada.
 */
export async function abrirPixAutomatico(uid: string, cpfBruto: string): Promise<{ link?: string; erro?: string }> {
  const doc = await readDocDe(ADMIN);
  const v = vendaDe(doc);
  const chave = v.asaas?.chave;
  if (!chave || !v.asaas?.pixAuto) return { erro: "O Pix que renova sozinho ainda não está ligado." };
  const u = doc.usuarios?.find((x) => x.id === uid && x.ativo);
  if (!u) return { erro: "Entre de novo." };
  if (!(v.preco >= 5)) return { erro: "Valor do plano inválido." };
  const aberta = (v.cobrancas ?? []).filter((c) => c.uid === uid && c.pix && !c.pagoEm);
  const boa = aberta.find((c) => c.valor === v.preco && c.fatura && Date.now() - Date.parse(c.criadoEm) < 20 * 3600_000);
  if (boa) return { link: boa.fatura };
  const cpf = cpfValido(cpfBruto);
  if (!cpf) return { erro: "Confira o CPF: são 11 números." };
  // páginas antigas desta pessoa que não foram pagas: cancela no Asaas antes de abrir outra
  for (const c of aberta) if (c.assinatura && (await apagarAssinaturaNoAsaas(chave, c.assinatura).catch(() => false))) await mutateDe(ADMIN, (d) => { if (d.venda?.cobrancas) d.venda.cobrancas = d.venda.cobrancas.filter((x) => x.id !== c.id); });
  const pedir = async (caminho: string, corpo: unknown) => {
    const r = await fetch(`${API}${caminho}`, { method: "POST", headers: cabecalho(chave), body: JSON.stringify(corpo), signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({}))) as { id?: string; errors?: { code?: string; description?: string }[] };
    return { ok: r.ok && typeof j.id === "string", status: r.status, j };
  };
  const cli = await pedir("/customers", { name: u.nome.slice(0, 100), cpfCnpj: cpf, notificationDisabled: true, externalReference: uid });
  if (!cli.ok) {
    if (cli.status === 400) return { erro: "O Asaas não aceitou esse CPF. Confira os números e tente de novo." };
    throw new Error(`asaas cliente ${cli.status}: ${textoDoErro(cli.j, cli.status)}`);
  }
  const ass = await pedir("/subscriptions", { customer: cli.j.id, billingType: "PIX", value: v.preco, nextDueDate: todayISO(), cycle: "MONTHLY", description: "Meu Banqueiro · mensal", externalReference: uid });
  if (!ass.ok) throw new Error(`asaas assinatura pix ${ass.status}: ${textoDoErro(ass.j, ass.status)}`);
  const sub = ass.j.id!;
  // a assinatura já existe no Asaas: guarda antes de qualquer outra coisa, para nunca ficar uma cobrança sem dono
  const id = `pix_${sub}`;
  await mutateDe(ADMIN, (d) => {
    const venda = vendaDe(d);
    // se o aviso de "assinatura criada" chegou antes e se ligou a outra página aberta desta pessoa, desfaz: só o Pix pago vale
    const outras = (venda.cobrancas ?? []).map((c) => { if (c.assinatura !== sub) return c; const { assinatura: _, ...resto } = c; return resto; });
    const dono = d.usuarios?.find((x) => x.id === uid);
    if (dono?.acesso?.assinatura?.id === sub) { const { assinatura: _, ...resto } = dono.acesso; dono.acesso = resto; }
    d.venda = { ...venda, cobrancas: [...outras, { id, uid, plano: "mensal", valor: v.preco, criadoEm: new Date().toISOString(), recorrente: true, pix: true, assinatura: sub } satisfies Cobranca] };
  });
  const link = await faturaAbertaDe(chave, sub);
  if (!link) throw new Error("asaas assinatura pix: a primeira cobrança não apareceu");
  await mutateDe(ADMIN, (d) => { const c = d.venda?.cobrancas?.find((x) => x.id === id); if (c) c.fatura = link; });
  return { link };
}

async function faturaAbertaDe(chave: string, sub: string, vencendoAte?: string): Promise<string | null> {
  // a cobrança nasce junto com a assinatura, mas pode levar um instante para aparecer (a do mês, já aberta, aparece de primeira)
  const vezes = vencendoAte ? 1 : 3;
  for (let i = 0; i < vezes; i++) {
    const r = await fetch(`${API}/payments?subscription=${encodeURIComponent(sub)}&limit=20`, { headers: cabecalho(chave), signal: AbortSignal.timeout(10_000) });
    const j = (await r.json().catch(() => ({}))) as { data?: { status?: string; dueDate?: string; invoiceUrl?: string; subscription?: string }[] };
    const abertas = (j.data ?? []).filter((p) => p.subscription === sub && (p.status === "PENDING" || p.status === "OVERDUE") && faturaBoa(p.invoiceUrl)).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
    if (abertas[0]) return vencendoAte && String(abertas[0].dueDate) > vencendoAte ? null : faturaBoa(abertas[0].invoiceUrl);
    if (i < vezes - 1) await new Promise((ok) => setTimeout(ok, 700));
  }
  return null;
}

/**
 * Quem assina por Pix e tem a cobrança do mês em aberto (não ativou o Pix Automático no banco): o link para pagar,
 * a partir de 6 dias antes de ela vencer. Quem decide é o vencimento da cobrança, não o fim do acesso: quem ainda
 * tinha dias grátis sobrando era avisado do Pix em aberto e não achava o botão de pagar.
 */
export async function faturaDoMes(uid: string, hoje = todayISO()): Promise<string | null> {
  const d = await readDocDe(ADMIN);
  const a = d.usuarios?.find((x) => x.id === uid)?.acesso?.assinatura;
  const chave = vendaDe(d).asaas?.chave;
  if (!a?.pix || !chave) return null;
  return faturaAbertaDe(chave, a.id, addDays(hoje, 6)).catch(() => null);
}

/** Uma vez por dia: páginas de Pix abertas há mais de 2 dias e nunca pagas têm a assinatura cancelada no Asaas. */
export async function limparPixAbandonado(agora = Date.now()): Promise<number> {
  const d = await readDocDe(ADMIN);
  const chave = vendaDe(d).asaas?.chave;
  if (!chave) return 0;
  let n = 0;
  for (const c of (d.venda?.cobrancas ?? []).filter((x) => x.pix && !x.pagoEm && x.assinatura && agora - Date.parse(x.criadoEm) > 2 * 86_400_000)) {
    if (!(await apagarAssinaturaNoAsaas(chave, c.assinatura!).catch(() => false))) continue;
    await mutateDe(ADMIN, (doc) => { if (doc.venda?.cobrancas) doc.venda.cobrancas = doc.venda.cobrancas.filter((x) => x.id !== c.id || x.pagoEm); });
    n++;
  }
  return n;
}

/** Rede de segurança do primeiro Pix: a pessoa pagou e o aviso se perdeu? Confere direto no Asaas. Devolve se mudou algo. */
export async function conferirPixAberto(uid: string, hoje = todayISO()): Promise<boolean> {
  const d = await readDocDe(ADMIN);
  const chave = vendaDe(d).asaas?.chave;
  const c = (d.venda?.cobrancas ?? []).find((x) => x.uid === uid && x.pix && !x.pagoEm && x.assinatura);
  if (!c || !chave) return false;
  const r = await fetch(`${API}/payments?subscription=${encodeURIComponent(c.assinatura!)}&limit=20`, { headers: cabecalho(chave), signal: AbortSignal.timeout(10_000) });
  const j = (await r.json().catch(() => ({}))) as { data?: { id?: string; status?: string; dueDate?: string; subscription?: string }[] };
  if (!r.ok) return false;
  let mudou = false;
  for (const p of (j.data ?? []).filter((x) => x.id && x.subscription === c.assinatura && (x.status === "CONFIRMED" || x.status === "RECEIVED"))) {
    const x = await pagamentoDaAssinatura({ id: p.id!, subscription: c.assinatura!, dueDate: p.dueDate }, hoje);
    if (x.tipo === "primeiro" || x.tipo === "renovacao") mudou = true;
  }
  return mudou;
}

/**
 * O Pix que renova sozinho ligado a pedido de quem cuida do app, sem precisar apertar o botão da Gestão.
 * Faz a mesma conferência do botão (os avisos no Asaas) e liga uma vez só: depois disso, quem manda é o botão.
 */
export async function ligarPixPedido(): Promise<"ligado" | "feito" | "sem chave" | { erro: string }> {
  const d = await readDocDe(ADMIN);
  if (d.saude?.pixPedidoEm) return "feito";
  const v = vendaDe(d);
  if (!v.asaas?.chave) return "sem chave";
  const marcar = () => mutateDe(ADMIN, (x) => { x.saude = { ...(x.saude ?? {}), pixPedidoEm: new Date().toISOString() }; });
  if (v.asaas.pixAuto) { await marcar(); return "feito"; }
  const base = urlDoApp();
  let erro = "";
  for (const b of [base, base.includes("://www.") ? base.replace("://www.", "://") : base.replace("://", "://www.")]) {
    const r = await ligarRenovacao(true, b, "pixAuto");
    if ("ok" in r) { await marcar(); return "ligado"; }
    erro = r.erro;
  }
  return { erro };
}
