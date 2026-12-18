// Tela "Lançamentos": filtros, totais e grupos da lista (a lista vem pronta do servidor; aqui só se decide o que aparece).
import { fold } from "./text";

export interface Lanc {
  id: string;
  /** AAAA-MM-DD */
  data: string;
  /** AAAA-MM */
  mes: string;
  /** categoria do gasto ("" nos ganhos) */
  cat: string;
  tipo: "gasto" | "ganho";
  v: number;
  /** texto para a busca, sem acento e em minúsculas */
  q: string;
}

export interface FiltroLanc {
  q: string;
  /** AAAA-MM ou "" (todos os meses) */
  mes: string;
  cat: string;
  tipo: "" | "gasto" | "ganho";
}

const bateTexto = (l: Lanc, q: string) => {
  const termo = fold(q.trim());
  return !termo || l.q.includes(termo);
};

/** A busca por texto procura em todos os meses, mesmo com um mês marcado. */
export const mesDoFiltro = (f: Pick<FiltroLanc, "q" | "mes">) => (f.q.trim() ? "" : f.mes);

/** Os lançamentos que passam no mês e na busca (antes de categoria e tipo): é sobre eles que as categorias são contadas. */
export function doPeriodo<T extends Lanc>(itens: T[], f: Pick<FiltroLanc, "q" | "mes">): T[] {
  const mes = mesDoFiltro(f);
  return itens.filter((l) => (!mes || l.mes === mes) && bateTexto(l, f.q));
}

export function filtrar<T extends Lanc>(itens: T[], f: FiltroLanc): T[] {
  return doPeriodo(itens, f).filter((l) => (!f.cat || (l.tipo === "gasto" && l.cat === f.cat)) && (!f.tipo || l.tipo === f.tipo));
}

export interface TotalLanc {
  n: number;
  saiu: number;
  entrou: number;
  /** quantos gastos (para a média por compra) */
  gastos: number;
}
const c2 = (n: number) => Math.round(n * 100) / 100;

export function totalDe(itens: Lanc[]): TotalLanc {
  let saiu = 0, entrou = 0, gastos = 0;
  for (const l of itens) {
    if (l.tipo === "ganho") entrou += l.v;
    else {
      saiu += l.v;
      gastos++;
    }
  }
  return { n: itens.length, saiu: c2(saiu), entrou: c2(entrou), gastos };
}

/** Quantos lançamentos tem cada categoria (a que tem mais primeiro) e quantos ganhos. */
export function contarCategorias(itens: Lanc[]): { cats: { cat: string; n: number }[]; ganhos: number } {
  const m = new Map<string, number>();
  let ganhos = 0;
  for (const l of itens) {
    if (l.tipo === "ganho") ganhos++;
    else m.set(l.cat, (m.get(l.cat) ?? 0) + 1);
  }
  const cats = [...m.entries()].map(([cat, n]) => ({ cat, n })).sort((a, b) => b.n - a.n || a.cat.localeCompare(b.cat, "pt-BR"));
  return { cats, ganhos };
}

/** Por dia (o normal) ou por mês com subtotal (uma categoria em todos os meses, ou uma busca). */
export const modoDoGrupo = (f: FiltroLanc): "dia" | "mes" => (f.q.trim() || (f.cat && !f.mes) ? "mes" : "dia");

export interface GrupoLanc<T extends Lanc> {
  /** AAAA-MM-DD ou AAAA-MM */
  chave: string;
  itens: T[];
  /** quanto saiu no grupo */
  saiu: number;
  /** quantos gastos tem no grupo */
  gastos: number;
}

/** Junta na ordem em que vieram (a lista já chega do mais novo para o mais antigo). */
export function agrupar<T extends Lanc>(itens: T[], modo: "dia" | "mes"): GrupoLanc<T>[] {
  const out: GrupoLanc<T>[] = [];
  const idx = new Map<string, GrupoLanc<T>>();
  for (const l of itens) {
    const chave = modo === "dia" ? l.data : l.mes;
    let g = idx.get(chave);
    if (!g) {
      g = { chave, itens: [], saiu: 0, gastos: 0 };
      idx.set(chave, g);
      out.push(g);
    }
    g.itens.push(l);
    if (l.tipo === "gasto") {
      g.saiu = c2(g.saiu + l.v);
      g.gastos++;
    }
  }
  return out;
}

/**
 * Em que mês a tela abre: o pedido no endereço (se tem lançamento nele; "tudo" = todos), senão o mês de hoje,
 * senão o mês mais recente com lançamento. "" = todos os meses.
 */
export function mesInicial(mesesComLanc: string[], mesHoje: string, pedido?: string | null): string {
  if (pedido === "tudo") return "";
  if (pedido && mesesComLanc.includes(pedido)) return pedido;
  if (pedido) return "";
  if (mesesComLanc.includes(mesHoje)) return mesHoje;
  return [...mesesComLanc].sort().pop() ?? "";
}
