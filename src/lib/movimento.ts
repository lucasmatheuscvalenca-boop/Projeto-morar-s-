// Contas pequenas das animações (sem tela): ler o número escrito, escrever de volta, para que lado a tela anda.

/** "R$ 1.234,56", "-R$ 12,00" ou "1.234" → número (null se não tem número). */
export function lerValor(texto: string | null | undefined): number | null {
  const m = /(-?)\s*(?:R\$)?[\s\u00a0]*(\d[\d.]*)(?:,(\d{1,2}))?/.exec((texto ?? "").replace(/\u2212/g, "-"));
  if (!m) return null;
  const inteiro = Number(m[2].replace(/\./g, ""));
  if (!Number.isFinite(inteiro)) return null;
  const centavos = m[3] ? Number(m[3].padEnd(2, "0")) / 100 : 0;
  const v = inteiro + centavos;
  return m[1] && v !== 0 ? -v : v;
}

/** O número sem sinal, do jeito do app: 1.234,56. */
export function formatar(v: number, casas = 2): string {
  return Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/** Troca só o número dentro do texto ("R$ 1.234,56 por dia" → "R$ 999,00 por dia"), mantendo o resto. */
export function trocarValor(texto: string, v: number): string {
  return texto.replace(/\d[\d.]*,\d{2}/, formatar(v, 2));
}

/** O número pode contar de um valor ao outro sem passar por um sinal errado no meio? */
export function podeContar(de: number | null, para: number | null): boolean {
  if (de == null || para == null || de === para) return false;
  // mudou de sinal: o "-" é outro pedaço da tela; conta só a cor
  return de === 0 || para === 0 || Math.sign(de) === Math.sign(para);
}

/** Subiu (ganho, verde) ou desceu (gasto, vermelho). */
export function rumo(de: number, para: number): "sobe" | "desce" | null {
  if (para > de) return "sobe";
  if (para < de) return "desce";
  return null;
}

/** A chave do dia (a abertura animada aparece uma vez por dia). */
export function chaveDia(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** O mês de uma rota do painel: "/" é o mês de hoje; "/mes/2026-11" é novembro. Outras rotas: null. */
export function mesDaRota(caminho: string, hoje: Date): number | null {
  if (caminho === "/") return hoje.getFullYear() * 12 + hoje.getMonth() + 1;
  const m = /^\/mes\/(\d{4})-(\d{2})(?:\/|$)/.exec(caminho);
  return m ? Number(m[1]) * 12 + Number(m[2]) : null;
}

export type Troca = { tipo: "mes" | "aba" | "entra" | "volta"; dir: 1 | -1 };

/**
 * Para que lado a tela nova entra.
 * `ordem` diz a posição da rota no menu (-1 se não está no menu).
 */
export function direcaoTroca(de: string, para: string, ordem: (caminho: string) => number, hoje: Date): Troca {
  const sinal = (n: number): 1 | -1 => (n < 0 ? -1 : 1);
  const md = mesDaRota(de, hoje);
  const mp = mesDaRota(para, hoje);
  if (md != null && mp != null && (de.startsWith("/mes") || para.startsWith("/mes"))) return { tipo: "mes", dir: sinal(mp - md) };
  const a = ordem(de);
  const b = ordem(para);
  if (a >= 0 && b >= 0) return { tipo: "aba", dir: sinal(b - a) };
  if (a >= 0 && b < 0) return { tipo: "entra", dir: 1 };
  if (a < 0 && b >= 0) return { tipo: "volta", dir: -1 };
  return { tipo: "entra", dir: 1 };
}

/** Quanto a tela anda e em quanto tempo: celular (C) ou computador e troca de mês (B). */
export function passoDaTroca(t: Troca, computador: boolean): { dx: number; ms: number; cascata: boolean } {
  const expressivo = !computador && t.tipo !== "mes";
  const base = expressivo ? 34 : 26;
  const dx = (t.tipo === "aba" || t.tipo === "mes" ? base : Math.round(base * 1.8)) * t.dir;
  return { dx, ms: expressivo ? 340 : 280, cascata: expressivo };
}

/** Uma curva que começa rápida e assenta (para o número que conta). */
export function saida(k: number): number {
  const x = Math.min(1, Math.max(0, k));
  return 1 - Math.pow(1 - x, 3);
}
