// "Para onde vai o seu dinheiro" (aba Resumo): cada mês com as 4 maiores categorias e o resto, a média dos meses
// fechados e a comparação com o mês anterior. Junta os meses do app com os meses passados que o extrato mostrou.
import { monthName } from "./dates";

export interface MesCats {
  key: string;
  cats: Record<string, number>;
  /** o mês de hoje, ainda pela metade */
  aberto?: boolean;
}
export type Variacao = { tipo: "baixou" | "subiu"; pct: number } | { tipo: "igual" | "novo" } | { tipo: "parcial"; pct: number };
export interface LinhaPO {
  nome: string;
  valor: number;
  resto?: boolean;
  /** "média R$ 640" ou, na média, "em dezembro R$ 590" */
  sub?: { rotulo: string; valor: number };
  variacao?: Variacao;
}
export interface VisaoPO {
  chave: string;
  /** "Dez" ou "Média" */
  rotulo: string;
  /** o que vai no meio da rosca: "dezembro" ou "sua média" */
  titulo: string;
  total: number;
  linhas: LinhaPO[];
  frase?: { tipo: "menos" | "mais" | "igual" | "ateHoje" | "media"; pct?: number; dif?: number; outro: string; totalOutro?: number };
}

const int = (v: number) => Math.round(v);
const soma = (c: Record<string, number>) => Object.values(c).reduce((s, v) => s + v, 0);
const curto = (k: string) => { const n = monthName(k).slice(0, 3); return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
const nome = (k: string) => monthName(k).toLowerCase();

/** As 4 maiores (sem "Outros", que não diz para onde foi) e o que sobra. */
function maiores(cats: Record<string, number>): { nomes: string[]; resto: number } {
  const ord = Object.entries(cats).filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]);
  const nomes = ord.filter(([n]) => n !== "Outros").slice(0, 4).map(([n]) => n);
  return { nomes, resto: ord.filter(([n]) => !nomes.includes(n)).reduce((s, [, v]) => s + v, 0) };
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

export function paraOnde(todos: MesCats[]): { visoes: VisaoPO[]; inicial: string } | null {
  const meses = todos.filter((m) => soma(m.cats) > 0.004 || m.aberto).sort((a, b) => a.key.localeCompare(b.key));
  if (!meses.some((m) => soma(m.cats) > 0.004)) return null;
  const fechados = meses.filter((m) => !m.aberto && soma(m.cats) > 0.004);
  const media: Record<string, number> = {};
  for (const m of fechados) for (const [c, v] of Object.entries(m.cats)) media[c] = (media[c] ?? 0) + v / fechados.length;
  const valorDe = (cats: Record<string, number>, nomes: string[], n: string | null) => (n == null ? soma(cats) - nomes.reduce((s, x) => s + (cats[x] ?? 0), 0) : cats[n] ?? 0);

  const visoes: VisaoPO[] = meses.slice(-3).map((m) => {
    const ant = meses[meses.indexOf(m) - 1] ?? null;
    const { nomes, resto } = maiores(m.cats);
    const linha = (n: string | null, valor: number): LinhaPO => ({
      nome: n ?? "O resto",
      valor: int(valor),
      ...(n == null ? { resto: true } : {}),
      // "O resto" junta categorias diferentes a cada mês: comparar um com o outro engana, então fica só o valor
      ...(n == null ? {} : fechados.length > 1 ? { sub: { rotulo: "média", valor: int(media[n] ?? 0) } } : ant ? { sub: { rotulo: `em ${nome(ant.key)}`, valor: int(ant.cats[n] ?? 0) } } : {}),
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
    return { chave: m.key, rotulo: curto(m.key), titulo: nome(m.key), total, linhas, ...(frase ? { frase } : {}) };
  });

  // com um mês fechado só, a média seria esse mês repetido: ela aparece a partir de dois
  if (fechados.length > 1) {
    const { nomes, resto } = maiores(media);
    const ult = meses[meses.length - 1];
    const linha = (n: string | null, valor: number): LinhaPO => ({ nome: n ?? "O resto", valor: int(valor), ...(n == null ? { resto: true } : { sub: { rotulo: `em ${nome(ult.key)}`, valor: int(ult.cats[n] ?? 0) } }) });
    const linhas = [...nomes.map((n) => linha(n, media[n])), ...(resto > 0.004 ? [linha(null, resto)] : [])];
    const ks = fechados.map((m) => curto(m.key).toLowerCase());
    visoes.push({
      chave: "media", rotulo: "Média", titulo: "sua média", total: linhas.reduce((s, l) => s + l.valor, 0), linhas,
      frase: { tipo: "media", outro: ks.length > 3 ? `${ks.length} meses, de ${ks[0]} a ${ks[ks.length - 1]}` : ks.length > 1 ? `${ks.slice(0, -1).join(", ")} e ${ks[ks.length - 1]}` : ks[0] },
    });
  }
  const aberto = meses.find((m) => m.aberto && soma(m.cats) > 0.004);
  const inicial = (aberto ?? [...meses].reverse().find((m) => soma(m.cats) > 0.004))!.key;
  return { visoes, inicial: visoes.some((v) => v.chave === inicial) ? inicial : visoes[0].chave };
}
