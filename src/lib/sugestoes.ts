// Avisos inteligentes: gastos que se repetem (virar conta fixa) e categorias que dispararam.
import { addMonths } from "./dates";
import type { Computed } from "./finance";
import { r2 } from "./money";
import { fold } from "./text";

export type Sugestao =
  | { chave: string; tipo: "fixa"; nome: string; valor: number; dia: number | null; categoria: string; meses: number }
  | { chave: string; tipo: "limite"; categoria: string; total: number; media: number };

const nomeBase = (s: string) => fold(s).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function sugestoes(c: Computed, opts: { ignoradas: string[]; limites: Record<string, number>; fixas: string[] }): Sugestao[] {
  const atual = c.overview.atual;
  if (!atual) return [];
  const out: Sugestao[] = [];
  const get = (k: string) => c.months.find((m) => m.key === k);
  const m1 = get(addMonths(atual.key, -1));
  const m2 = get(addMonths(atual.key, -2));
  const fixas = new Set(opts.fixas.map(nomeBase));

  // 1) O mesmo gasto nos últimos 3 meses, com valor parecido
  if (m1 && m2) {
    const doMes = (m: typeof atual) => [...m.avulsas.filter((b) => !b.fatura && b.origem !== "planilha"), ...m.comprasCartao];
    for (const b of doMes(atual)) {
      const n = nomeBase(b.conta);
      if (!n || fixas.has(n)) continue;
      const parecido = (m: typeof atual) => doMes(m).some((x) => nomeBase(x.conta) === n && Math.abs(x.valor - b.valor) <= Math.max(5, b.valor * 0.15));
      if (parecido(m1) && parecido(m2)) {
        const chave = `fixa:${n}`;
        if (!opts.ignoradas.includes(chave) && !out.some((s) => s.chave === chave))
          out.push({ chave, tipo: "fixa", nome: b.conta, valor: b.valor, dia: b.dia, categoria: b.cat, meses: 3 });
      }
    }
  }

  // 2) Categoria com gasto bem acima da média dos 3 meses anteriores (e sem limite)
  const anteriores = [1, 2, 3].map((i) => get(addMonths(atual.key, -i))).filter((m): m is typeof atual => !!m);
  if (anteriores.length >= 2) {
    for (const g of atual.porCategoria) {
      if (g.categoria === "Fatura do cartão" || opts.limites[g.categoria]) continue;
      const media = anteriores.reduce((a, m) => a + (m.porCategoria.find((x) => x.categoria === g.categoria)?.total ?? 0), 0) / anteriores.length;
      if (media >= 50 && g.total >= media * 1.6) {
        const chave = `limite:${atual.key}:${g.categoria}`;
        if (!opts.ignoradas.includes(chave)) out.push({ chave, tipo: "limite", categoria: g.categoria, total: g.total, media: r2(media) });
      }
    }
  }
  return out.slice(0, 2);
}
