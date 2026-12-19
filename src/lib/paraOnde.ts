// "Para onde vai o seu dinheiro" (aba Resumo): cada mês com as 4 maiores categorias e o resto, a média por mês e a
// comparação com o mês anterior. Junta os meses do app com os meses passados que o extrato mostrou.
// A média (escolha do Lucas em 19/12) aparece a partir do 2º mês e acompanha os dias: o mês de hoje entra pelo
// pedaço que já passou. As contas que valem o mês inteiro (fixas, avulsas, previstas) contam inteiras; os gastos do
// dia a dia contam pelos dias que as anotações cobrem. Assim a média não pula no começo do mês (o aluguel do dia 5
// não vira "aluguel de 6 vezes") e também não fica baixa no primeiro mês de quem chegou no meio dele.
import { daysInMonth, monthName } from "./dates";
import type { CategoriaMes } from "./finance";

export interface MesCats {
  key: string;
  cats: Record<string, number>;
  /** de cada categoria, a parte do dia a dia (gastos e compras já feitos); o resto vale o mês inteiro */
  doDia?: Record<string, number>;
  /** quanto do mês as anotações cobrem (o mês de hoje, até hoje; o primeiro mês, desde o primeiro gasto); 1 = inteiro */
  cobre?: number;
  /** o mês de hoje, ainda pela metade */
  aberto?: boolean;
}
export type Variacao = { tipo: "baixou" | "subiu"; pct: number } | { tipo: "igual" | "novo" } | { tipo: "parcial"; pct: number };
export interface LinhaPO {
  nome: string;
  valor: number;
  resto?: boolean;
  /** "média R$ 640" ou, na média, "dezembro até hoje R$ 590" */
  sub?: { rotulo: string; valor: number };
  variacao?: Variacao;
}
export interface VisaoPO {
  chave: string;
  /** "Dez" ou "Média" */
  rotulo: string;
  /** o que vai no meio da rosca: "dezembro" ou "sua média" */
  titulo: string;
  /** o nome do mês com o ano, para a lista dos meses anteriores ("agosto de 2026") */
  nomeCompleto?: string;
  total: number;
  linhas: LinhaPO[];
  frase?: { tipo: "menos" | "mais" | "igual" | "ateHoje" | "media"; pct?: number; dif?: number; outro: string; totalOutro?: number };
}

/** Quantos meses ficam à mostra em bolinhas (os outros ficam em "Anteriores"). */
export const MESES_A_MOSTRA = 3;
/** A média olha no máximo o último ano. */
const MESES_NA_MEDIA = 12;

const int = (v: number) => Math.round(v);
const soma = (c: Record<string, number>) => Object.values(c).reduce((s, v) => s + v, 0);
const curto = (k: string) => { const n = monthName(k).slice(0, 3); return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
const nome = (k: string) => monthName(k).toLowerCase();

/**
 * Um mês do app para o "Para onde vai": o total de cada categoria, a parte do dia a dia e quanto do mês as
 * anotações cobrem. No mês de hoje, o que tem dia marcado depois de hoje já vale o mês (está agendado).
 */
export function mesParaOnde(m: { key: string; porCategoria: CategoriaMes[] }, hoje: string, primeiro = false): MesCats {
  const y = Number(m.key.slice(0, 4)), mm = Number(m.key.slice(5, 7));
  const dias = daysInMonth(y, mm);
  const aberto = m.key === hoje.slice(0, 7);
  const diaHoje = aberto ? Math.min(dias, Number(hoje.slice(8, 10))) : dias;
  const cats: Record<string, number> = {};
  const doDia: Record<string, number> = {};
  let primeiroDia = dias + 1;
  for (const g of m.porCategoria) {
    cats[g.categoria] = g.total;
    for (const i of g.itens) {
      const agendado = aberto && i.dia != null && i.dia > diaHoje;
      if (i.fixa || agendado) continue;
      doDia[g.categoria] = (doDia[g.categoria] ?? 0) + i.valor;
      primeiroDia = Math.min(primeiroDia, i.dia ?? 1);
    }
  }
  // o primeiro mês conta desde o primeiro gasto anotado (quem chegou no dia 20 não "gastou pouco" nos dias 1 a 19)
  const ini = primeiro && primeiroDia <= diaHoje ? primeiroDia : 1;
  const cobre = Math.max(1, diaHoje - ini + 1) / dias;
  return { key: m.key, cats, ...(Object.keys(doDia).length ? { doDia } : {}), ...(cobre < 1 ? { cobre } : {}), ...(aberto ? { aberto: true } : {}) };
}

/** As 4 maiores (sem "Outros", que não diz para onde foi) e o que sobra. */
function maiores(cats: Record<string, number>): { nomes: string[]; resto: number } {
  const ord = Object.entries(cats).filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]);
  const nomes = ord.filter(([n]) => n !== "Outros").slice(0, 4).map(([n]) => n);
  return { nomes, resto: ord.filter(([n]) => !nomes.includes(n)).reduce((s, [, v]) => s + v, 0) };
}

/**
 * A média por mês de cada categoria. Cada mês pesa o quanto as anotações cobrem dele: o que vale o mês inteiro
 * entra com esse peso, e o dia a dia entra todo (ele já é do pedaço coberto).
 */
export function mediaPorMes(meses: MesCats[]): Record<string, number> {
  const pesos = meses.reduce((s, m) => s + (m.cobre ?? 1), 0);
  const out: Record<string, number> = {};
  if (pesos <= 0) return out;
  for (const m of meses) {
    const p = m.cobre ?? 1;
    for (const [c, v] of Object.entries(m.cats)) {
      const dia = Math.min(v, m.doDia?.[c] ?? 0);
      out[c] = (out[c] ?? 0) + (p * (v - dia) + dia) / pesos;
    }
  }
  return out;
}

function variacao(a: number, b: number | null, aberto: boolean): Variacao | undefined {
  if (b == null) return undefined;
  const x = int(a), y = int(b);
  if (aberto) {
    // mês pela metade: só fica vermelho quando já passou do mês anterior inteiro
    if (y <= 0) return x > 0 ? { tipo: "novo" } : undefined;
    if (x === y) return { tipo: "igual" };
    return x > y ? { tipo: "subiu", pct: Math.round(((x - y) / y) * 100) } : { tipo: "parcial", pct: Math.round((x / y) * 100) };
  }
  if (y <= 0) return x > 0 ? { tipo: "novo" } : undefined;
  const pct = Math.round(((x - y) / y) * 100);
  return pct === 0 ? { tipo: "igual" } : { tipo: pct < 0 ? "baixou" : "subiu", pct: Math.abs(pct) };
}

/**
 * As visões do cartão: a "Média" primeiro (a partir do 2º mês) e todos os meses, do mais antigo ao mais novo.
 * O cartão mostra a média e os 3 últimos meses em bolinhas; os anteriores ficam numa lista à parte.
 */
export function paraOnde(todos: MesCats[]): { visoes: VisaoPO[]; inicial: string } | null {
  const meses = todos.filter((m) => soma(m.cats) > 0.004 || m.aberto).sort((a, b) => a.key.localeCompare(b.key));
  if (!meses.some((m) => soma(m.cats) > 0.004)) return null;
  // a média aparece a partir do 2º mês (com 1 mês só ela seria o próprio mês)
  const naMedia = meses.slice(-MESES_NA_MEDIA);
  const temMedia = naMedia.length > 1;
  const media = temMedia ? mediaPorMes(naMedia) : {};
  // embaixo de cada categoria de um mês: a média quando ela já junta 3 meses ou mais; antes disso, o mês anterior
  const subMedia = naMedia.length > 2;

  const visoes: VisaoPO[] = meses.map((m) => {
    const ant = meses[meses.indexOf(m) - 1] ?? null;
    const { nomes, resto } = maiores(m.cats);
    const linha = (n: string | null, valor: number): LinhaPO => ({
      nome: n ?? "O resto",
      valor: int(valor),
      ...(n == null ? { resto: true } : {}),
      // "O resto" junta categorias diferentes a cada mês: comparar um com o outro engana, então fica só o valor
      ...(n == null ? {} : subMedia ? { sub: { rotulo: "média", valor: int(media[n] ?? 0) } } : ant ? { sub: { rotulo: `em ${nome(ant.key)}`, valor: int(ant.cats[n] ?? 0) } } : {}),
      ...(() => { const v = n == null ? undefined : variacao(valor, ant ? ant.cats[n] ?? 0 : null, Boolean(m.aberto)); return v ? { variacao: v } : {}; })(),
    });
    const linhas = [...nomes.map((n) => linha(n, m.cats[n])), ...(resto > 0.004 ? [linha(null, resto)] : [])];
    const total = linhas.reduce((s, l) => s + l.valor, 0);
    let frase: VisaoPO["frase"];
    if (ant && soma(ant.cats) > 0.004) {
      // o mesmo total que a rosca daquele mês mostra (a soma das linhas arredondadas)
      const mAnt = maiores(ant.cats);
      const tAnt = mAnt.nomes.reduce((t, n) => t + int(ant.cats[n]), 0) + (mAnt.resto > 0.004 ? int(mAnt.resto) : 0);
      if (m.aberto) frase = { tipo: "ateHoje", outro: nome(ant.key), totalOutro: tAnt };
      else {
        const pct = Math.round(((total - tAnt) / tAnt) * 100);
        frase = pct === 0 ? { tipo: "igual", outro: nome(ant.key) } : { tipo: pct < 0 ? "menos" : "mais", pct: Math.abs(pct), dif: Math.abs(total - tAnt), outro: nome(ant.key) };
      }
    }
    return { chave: m.key, rotulo: curto(m.key), titulo: nome(m.key), nomeCompleto: `${nome(m.key)} de ${m.key.slice(0, 4)}`, total, linhas, ...(frase ? { frase } : {}) };
  });

  if (temMedia) {
    const { nomes, resto } = maiores(media);
    const ult = meses[meses.length - 1];
    const rotuloUlt = ult.aberto ? `${nome(ult.key)} até hoje` : `em ${nome(ult.key)}`;
    const linha = (n: string | null, valor: number): LinhaPO => ({ nome: n ?? "O resto", valor: int(valor), ...(n == null ? { resto: true } : { sub: { rotulo: rotuloUlt, valor: int(ult.cats[n] ?? 0) } }) });
    const linhas = [...nomes.map((n) => linha(n, media[n])), ...(resto > 0.004 ? [linha(null, resto)] : [])];
    const ini = naMedia[0].key, fim = naMedia[naMedia.length - 1];
    const anoDif = ini.slice(0, 4) !== fim.key.slice(0, 4);
    const de = `de ${nome(ini)}${anoDif ? ` de ${ini.slice(0, 4)}` : ""}`;
    visoes.unshift({
      chave: "media", rotulo: "Média", titulo: "sua média", total: linhas.reduce((s, l) => s + l.valor, 0), linhas,
      frase: { tipo: "media", outro: fim.aberto ? `${de} até hoje` : `${de} a ${nome(fim.key)}` },
    });
    return { visoes, inicial: "media" };
  }
  const aberto = meses.find((m) => m.aberto && soma(m.cats) > 0.004);
  const inicial = (aberto ?? [...meses].reverse().find((m) => soma(m.cats) > 0.004))!.key;
  return { visoes, inicial };
}
