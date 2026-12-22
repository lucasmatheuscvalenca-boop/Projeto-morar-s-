// Assinaturas no cartão: o que se repete todo mês nas faturas (Netflix, Spotify, academia, apps…), com valor
// parecido, para o app perguntar se a pessoa ainda usa. Contas fixas ficam de fora (essas ela já conhece).
// Uber, iFood e mercado aparecem todo mês, mas com valores diferentes: não são assinatura.
import { addMonths } from "./dates";
import type { BillView, Computed } from "./finance";
import { marcaDe } from "./marcas";
import { r2 } from "./money";
import { fold } from "./text";

export interface Assinatura {
  chave: string;
  nome: string;
  /** o valor mais recente */
  valor: number;
  /** em quantos dos últimos meses apareceu */
  meses: number;
  /** o mês mais recente em que apareceu (AAAA-MM) */
  ultimoMes: string;
  cat: string;
}

export interface RespostaAssinatura {
  status: "uso" | "cancelei";
  /** quando respondeu (ISO) */
  em: string;
}

/** Palavras de assinatura: uma compra assim no cartão, mesmo só numa fatura, já pode ser assinatura. */
const PALAVRAS = /\b(assinatura|mensalidade|premium|plano mensal|prime|icloud|google one|youtube|netflix|spotify|deezer|disney|hbo|max|globoplay|paramount|apple|chatgpt|openai|claude|anthropic|wellhub|gympass|smart ?fit|bluefit|academia|kindle|audible|crunchyroll|twitch|xbox|playstation|psn|nintendo|canva|adobe|dropbox|microsoft 365|office 365)\b/;

/** Nome para juntar as compras: a marca, se o app conhece; senão o nome sem números, asteriscos e sobras de maquininha. */
export function chaveAssinatura(nome: string): string {
  const m = marcaDe(nome);
  if (m) return `a:${fold(m.nome)}`;
  const base = fold(nome)
    .replace(/^(pag|pg|ifd|mp|pagseguro|ebanx|dl|ec|pp|paypal)\s*\*\s*/, "")
    .replace(/[*.\-_/]/g, " ")
    .replace(/\d+/g, " ")
    .replace(/\b(com|br|www|inc|ltda|sa)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base ? `a:${base}` : "";
}

const parecido = (a: number, b: number) => Math.abs(a - b) <= Math.max(3, Math.max(a, b) * 0.12);

/**
 * As assinaturas nas faturas dos últimos 4 meses: o mesmo nome em 2 meses ou mais, uma vez por mês e com valor
 * parecido, e que ainda apareceu no mês atual ou no anterior. Fica de fora o que já é conta fixa e o que a
 * pessoa já respondeu (usa: por 6 meses; cancelou: até aparecer de novo depois da resposta).
 */
export function assinaturasDoCartao(c: Computed, opts: { fixas: string[]; respostas: Record<string, RespostaAssinatura>; hoje: string }): Assinatura[] {
  const atual = c.overview.atual;
  if (!atual) return [];
  const janela = [0, -1, -2, -3].map((i) => addMonths(atual.key, i));
  const fixas = new Set(opts.fixas.map(chaveAssinatura).filter(Boolean));
  const grupos = new Map<string, { nome: string; cat: string; porMes: Map<string, BillView[]> }>();
  for (const key of janela) {
    const m = c.months.find((x) => x.key === key);
    if (!m) continue;
    const doMes = [...m.comprasCartao, ...m.avulsas.filter((b) => !b.fatura && PALAVRAS.test(fold(b.conta)))];
    for (const b of doMes) {
      const ch = chaveAssinatura(b.conta);
      if (!ch || fixas.has(ch)) continue;
      const g = grupos.get(ch) ?? { nome: marcaDe(b.conta)?.nome ?? b.conta, cat: b.cat, porMes: new Map<string, BillView[]>() };
      g.porMes.set(key, [...(g.porMes.get(key) ?? []), b]);
      grupos.set(ch, g);
    }
  }
  const out: Assinatura[] = [];
  const agora = Date.parse(`${opts.hoje}T12:00:00Z`);
  for (const [chave, g] of grupos) {
    const meses = janela.filter((k) => g.porMes.has(k));
    if (meses.length < 2) continue;
    // uma vez por mês (no máximo duas, quando a fatura fecha no meio) e sempre com valor parecido
    if (meses.some((k) => (g.porMes.get(k) ?? []).length > 2)) continue;
    const valores = meses.map((k) => (g.porMes.get(k) ?? [])[0].valor);
    if (!valores.every((v) => parecido(v, valores[0]))) continue;
    const ultimoMes = meses[0];
    if (ultimoMes < addMonths(atual.key, -1)) continue;
    const resp = opts.respostas[chave];
    if (resp?.status === "uso" && agora - Date.parse(resp.em) < 180 * 86400_000) continue;
    if (resp?.status === "cancelei" && ultimoMes <= resp.em.slice(0, 7)) continue;
    out.push({ chave, nome: g.nome, valor: r2(valores[0]), meses: meses.length, ultimoMes, cat: g.cat });
  }
  return out.sort((a, b) => b.valor - a.valor);
}

// ───────── o painel das assinaturas (Contas fixas) e os avisos ─────────

export interface AssinaturaDoPainel {
  chave: string;
  nome: string;
  /** quanto sai por mês (a do ano: o valor dividido por 12) */
  valor: number;
  cat: string;
  origem: "cartao" | "fixa";
  /** de uma vez por ano (conta fixa anual) */
  anual?: boolean;
  /** o valor de antes, quando subiu */
  antes?: number;
  /** cobrada duas vezes no mesmo mês, com o mesmo valor, em poucos dias */
  repetida?: boolean;
  /** a resposta da pessoa ("ainda uso"/"cancelei"), se deu */
  status: "uso" | "cancelei" | null;
  recurringId?: number;
}

export interface PainelAssinaturas {
  lista: AssinaturaDoPainel[];
  porMes: number;
  porAno: number;
}

/** Contas fixas que são assinatura (streaming, nuvem, academia, apps). */
export const ehAssinatura = (nome: string) => PALAVRAS.test(fold(nome));

/**
 * Tudo o que é assinatura: o que se repete nas faturas (mesmo o que a pessoa disse que usa) e as contas fixas de
 * assinatura. Com o aviso de quando o preço subiu e de quando veio cobrada duas vezes.
 */
export function painelDeAssinaturas(
  c: Computed,
  recurring: { id: number; conta: string; valor: number; anual?: boolean; inicio: string; fim?: string | null; parcelas?: number | null }[],
  respostas: Record<string, RespostaAssinatura>,
): PainelAssinaturas {
  const atual = c.overview.atual;
  if (!atual) return { lista: [], porMes: 0, porAno: 0 };
  const janela = [0, -1, -2, -3].map((i) => addMonths(atual.key, i));
  const lista: AssinaturaDoPainel[] = [];
  // as contas fixas de assinatura que ainda valem
  const fixas = recurring.filter((r) => r.parcelas == null && (!r.fim || r.fim >= atual.key) && (r.anual || r.inicio.slice(0, 7) <= atual.key) && ehAssinatura(r.conta));
  const chavesFixas = new Set(recurring.map((r) => chaveAssinatura(r.conta)).filter(Boolean));
  for (const r of fixas) {
    const chave = chaveAssinatura(r.conta);
    lista.push({ chave, nome: r.conta, valor: r.anual ? r2(r.valor / 12) : r.valor, cat: "Contas e assinaturas", origem: "fixa", ...(r.anual ? { anual: true } : {}), status: respostas[chave]?.status ?? null, recurringId: r.id });
  }
  // as do cartão
  const grupos = new Map<string, { nome: string; cat: string; porMes: Map<string, BillView[]> }>();
  for (const key of janela) {
    const m = c.months.find((x) => x.key === key);
    if (!m) continue;
    for (const b of [...m.comprasCartao, ...m.avulsas.filter((b) => !b.fatura && PALAVRAS.test(fold(b.conta)))]) {
      const ch = chaveAssinatura(b.conta);
      if (!ch || chavesFixas.has(ch)) continue;
      const g = grupos.get(ch) ?? { nome: marcaDe(b.conta)?.nome ?? b.conta, cat: b.cat, porMes: new Map<string, BillView[]>() };
      g.porMes.set(key, [...(g.porMes.get(key) ?? []), b]);
      grupos.set(ch, g);
    }
  }
  for (const [chave, g] of grupos) {
    const meses = janela.filter((k) => g.porMes.has(k));
    if (meses.length < 2 || meses[0] < addMonths(atual.key, -1)) continue;
    if (meses.some((k) => (g.porMes.get(k) ?? []).length > 2)) continue;
    const valores = meses.map((k) => (g.porMes.get(k) ?? [])[0].valor);
    const velhos = valores.slice(1);
    const iguais = valores.every((v) => parecido(v, valores[0]));
    // o preço subiu: os de antes iguais entre si e o último maior (até 60% a mais, para não juntar coisas diferentes)
    const subiu = velhos.every((v) => parecido(v, velhos[0])) && valores[0] > velhos[0] + 0.009 && valores[0] <= velhos[0] * 1.6;
    if (!iguais && !(subiu && PALAVRAS.test(fold(g.nome)))) continue;
    const resp = respostas[chave];
    if (resp?.status === "cancelei" && meses[0] <= resp.em.slice(0, 7)) continue;
    // duas cobranças iguais no mesmo mês, com até 7 dias entre uma e outra
    const doUltimo = g.porMes.get(meses[0]) ?? [];
    const repetida = doUltimo.length === 2 && parecido(doUltimo[0].valor, doUltimo[1].valor) && Math.abs((doUltimo[0].dia ?? 0) - (doUltimo[1].dia ?? 0)) <= 7;
    lista.push({ chave, nome: g.nome, valor: r2(valores[0]), cat: g.cat, origem: "cartao", ...(subiu ? { antes: r2(velhos[0]) } : {}), ...(repetida ? { repetida: true } : {}), status: resp?.status ?? null });
  }
  lista.sort((a, b) => b.valor - a.valor);
  const porMes = r2(lista.reduce((s, a) => s + a.valor, 0));
  return { lista, porMes, porAno: r2(porMes * 12) };
}

export interface AvisoDeAssinatura {
  tipo: "subiu" | "repetida";
  a: AssinaturaDoPainel;
  /** a chave para "já vi" */
  chave: string;
}

/** Os avisos que ainda não foram vistos: preço que subiu e cobrança repetida no mês. */
export function avisosDeAssinatura(p: PainelAssinaturas, respostas: Record<string, RespostaAssinatura>, mesAtual: string): AvisoDeAssinatura[] {
  const out: AvisoDeAssinatura[] = [];
  for (const a of p.lista) {
    if (a.status === "cancelei") continue;
    if (a.repetida) {
      const chave = `rep:${a.chave}:${mesAtual}`;
      if (!respostas[chave]) out.push({ tipo: "repetida", a, chave });
    }
    if (a.antes != null) {
      const chave = `subiu:${a.chave}:${a.valor.toFixed(2)}`;
      if (!respostas[chave]) out.push({ tipo: "subiu", a, chave });
    }
  }
  // a cobrança repetida vem antes (é dinheiro saindo duas vezes)
  return out.sort((x, y) => (x.tipo === y.tipo ? 0 : x.tipo === "repetida" ? -1 : 1));
}
