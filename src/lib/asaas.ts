// Pagamento pelo Asaas: o app abre uma página de pagamento do Asaas para a pessoa (Pix ou cartão) e,
// quando o Asaas avisa que foi pago, libera o acesso sozinho. A chave fica só no servidor.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { anotarPagamento, precoAnualDe, vendaDe } from "./acesso";
import { todayISO } from "./dates";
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
    // (abertas valem 2 dias, bem mais que a página do Asaas; pagas ficam 120 dias)
    const vivas = (venda.cobrancas ?? []).filter((c) => agora - Date.parse(c.criadoEm) < (c.pagoEm ? 120 : 2) * 86_400_000);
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
 * O Asaas avisou que um checkout foi pago: libera a pessoa (30 dias, ou um ano) uma vez só.
 * Devolve quem pagou, ou null se a cobrança não é nossa ou já tinha sido contada.
 */
export async function confirmarPagamento(checkoutId: string, hoje = todayISO()): Promise<{ nome: string; plano: Plano; valor: number } | null> {
  const marcada = await mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    if (!c || c.pagoEm) return null;
    const u = d.usuarios?.find((x) => x.id === c.uid);
    if (!u) return null;
    c.pagoEm = hoje;
    return { uid: c.uid, nome: u.nome, plano: c.plano, valor: c.valor };
  });
  if (!marcada) return null;
  await anotarPagamento(marcada.uid, marcada.plano === "anual" ? 12 : 1, hoje);
  return { nome: marcada.nome, plano: marcada.plano, valor: marcada.valor };
}
