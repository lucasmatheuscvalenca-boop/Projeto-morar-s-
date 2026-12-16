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
    d.venda = { ...v, asaas: { token, ...(nova ? { chave: nova } : {}) } };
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
export async function abrirPagamento(uid: string, plano: Plano, base: string): Promise<{ link?: string; erro?: string }> {
  const doc = await readDocDe(ADMIN);
  const v = vendaDe(doc);
  const chave = v.asaas?.chave;
  if (!chave) return { erro: "O pagamento pelo site ainda não está ligado." };
  if (!doc.usuarios?.some((u) => u.id === uid && u.ativo)) return { erro: "Entre de novo." };
  const valor = valorDoPlano(v, plano);
  if (!(valor >= 5)) return { erro: "Valor do plano inválido." };
  const corpo = (parcelado: boolean) => ({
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
    const cobranca: Cobranca = { id, uid, plano, valor, criadoEm: new Date(agora).toISOString() };
    // a limpeza é por idade, nunca por quantidade: uma página aberta há pouco não pode sumir antes de ser paga
    // (abertas valem 2 dias, bem mais que a página do Asaas; pagas ficam 400 dias, para a devolução de um anual ainda achar a cobrança)
    const vivas = (venda.cobrancas ?? []).filter((c) => agora - Date.parse(c.criadoEm) < (c.pagoEm ? 400 : 2) * 86_400_000);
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
export async function desfazerPagamento(checkoutId: string, hoje = todayISO()): Promise<boolean> {
  return mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    if (!c || !c.pagoEm || c.devolvidoEm) return false;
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
export async function estornar(checkoutId: string, motivo: string, hoje = todayISO()): Promise<{ ok: true; valor: number } | { erro: string }> {
  const doc = await readDocDe(ADMIN);
  const chave = vendaDe(doc).asaas?.chave;
  const c = doc.venda?.cobrancas?.find((x) => x.id === checkoutId);
  if (!chave) return { erro: "O pagamento pelo Asaas não está ligado." };
  if (!c?.pagoEm) return { erro: "Não achei esse pagamento." };
  if (c.devolvidoEm) return { erro: "Esse pagamento já foi devolvido." };
  const cab = { "Content-Type": "application/json", "User-Agent": "meu-banqueiro", access_token: chave };
  const falha = (j: { errors?: { description?: string }[] }, status: number) => (j.errors ?? []).map((e) => e.description).filter(Boolean).join(" ").slice(0, 300) || `o Asaas respondeu ${status}`;
  try {
    const r = await fetch(`${API}/payments?checkoutSession=${encodeURIComponent(checkoutId)}&limit=100`, { headers: cab, signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({}))) as { data?: { id?: string; status?: string; installment?: string | null }[]; errors?: { description?: string }[] };
    if (!r.ok) return { erro: `Não consegui consultar o pagamento: ${falha(j, r.status)}` };
    const pagas = (j.data ?? []).filter((p) => p.id && (p.status === "RECEIVED" || p.status === "CONFIRMED"));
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
  await desfazerPagamento(checkoutId, hoje);
  return { ok: true, valor: c.valor };
}
