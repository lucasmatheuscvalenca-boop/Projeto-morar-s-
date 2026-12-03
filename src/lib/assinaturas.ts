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
