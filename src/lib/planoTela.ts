// Aba "Plano": só a apresentação (o que aparece e com que texto). As contas do dinheiro ficam em plano.ts.
// Funções puras, testadas em tests/planoTela.test.ts.
import { monthShort } from "./dates";
import { money } from "./money";
import type { ParcelaFim } from "./plano";

const curto = (k: string) => monthShort(k).toLowerCase();
const mesNome = (k: string) => monthShort(k).split("/")[0].toLowerCase();

/** Junta nomes numa frase: "a", "a e b", "a, b e c". */
export function lista(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** A barra de cada mês: a largura (0 a 100) proporcional ao maior valor, e se é sobra ou falta. */
export function barrasDosMeses(valores: number[]): { largura: number; negativa: boolean }[] {
  const max = Math.max(0, ...valores.map((v) => Math.abs(v)));
  return valores.map((v) => {
    const negativa = v < -0.004;
    if (max < 0.005 || Math.abs(v) < 0.005) return { largura: 0, negativa };
    // um valor pequeno ainda aparece (3%), para o mês não parecer vazio
    return { largura: Math.max(3, Math.round((Math.abs(v) / max) * 1000) / 10), negativa };
  });
}

/** Os meses em que as contas passam do que entra, numa frase clara (null: nenhum). */
export function fraseMesesNoVermelho(meses: { key: string; sobra: number }[]): string | null {
  const neg = meses.filter((m) => m.sobra < -0.004);
  if (!neg.length) return null;
  if (neg.length === meses.length) return "Em todos estes meses as contas passam do que entra.";
  return `Em ${lista(neg.map((m) => mesNome(m.key)))} as contas passam do que entra.`;
}

export interface FraseParcela {
  conta: string;
  /** "ago/27" */
  acaba: string;
  /** "set/27" */
  libera: string;
  valor: string;
}

/** As parcelas que acabam, uma frase para cada (as primeiras) e quantas ficaram de fora. */
export function frasesDasParcelas(parcelas: ParcelaFim[], max = 2): { frases: FraseParcela[]; resto: number } {
  const frases = parcelas.slice(0, max).map((p) => ({ conta: p.conta, acaba: curto(p.ultima), libera: curto(p.libera), valor: money(p.valor) }));
  return { frases, resto: Math.max(0, parcelas.length - frases.length) };
}

/** Muitas metas: as primeiras aparecem, o resto fica atrás de "ver todas". Com uma só a mais, mostra todas. */
export function dividirMetas<T>(metas: T[], max = 4): { visiveis: T[]; resto: T[] } {
  if (metas.length <= max + 1) return { visiveis: metas, resto: [] };
  return { visiveis: metas.slice(0, max), resto: metas.slice(max) };
}
