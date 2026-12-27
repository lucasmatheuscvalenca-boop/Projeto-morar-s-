// "+ 0" tira o −0 (que aparecia como "-R$ 0,00")
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100 + 0;

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "R$ 1.234,56". Com `dash`, zero vira "—" como na planilha. */
export function money(n: number | null | undefined, opts: { dash?: boolean } = {}): string {
  if (n == null || Number.isNaN(n)) return "—";
  if (opts.dash && Math.abs(n) < 0.005) return "—";
  return brl.format(n).replace(/ /g, " ");
}

/** Número com 2 casas, sem "R$" (para tabelas com várias colunas de valor). */
export function numBR(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function pct(n: number | null | undefined, digits = 0, signed = false): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = (n * 100).toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${signed && n > 0 ? "+" : ""}${s}%`;
}

/**
 * Lê um valor escrito do jeito brasileiro: "50", "50,90", "1.234,56", "R$ 1.500", "1,5 mil", "2k", "45.90".
 */
export function parseValor(input: string | null | undefined): number | null {
  if (input == null) return null;
  let t = String(input).toLowerCase().trim();
  t = t.replace(/r\$\s*/g, "").replace(/\s*(reais|real|conto|contos|pila|pilas)\b/g, "").trim();
  let mult = 1;
  const m = t.match(/^(.*?)\s*(mil|k)$/);
  if (m) {
    mult = 1000;
    t = m[1].trim();
  }
  t = t.replace(/\s+/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) t = t.replace(/,/g, "");
  else if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t) * mult;
  return Number.isFinite(n) && n >= 0 ? r2(n) : null;
}

/** O maior valor que o app anota. Acima disso (ou o que não é número), foi engano de digitação ou de leitura. */
export const VALOR_MAX = 100_000_000;
export const valorCabe = (v: number): boolean => Number.isFinite(v) && Math.abs(v) <= VALOR_MAX;

/** Um destes campos passa do que o app anota: a tela não grava nada, e fica o que havia (sem isto, o campo era lido como vazio). */
export const passaDoLimite = (f: FormData, ...campos: string[]): boolean => campos.some((k) => !valorCabe(parseValor(String(f.get(k) ?? "")) ?? 0));

/** Para inputs de formulário: aceita vazio como null. O valor que não cabe também não entra. */
export function parseValorCampo(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = parseValor(s);
  return n != null && valorCabe(n) ? n : null;
}

/** Saldo de banco: aceita o sinal de menos ("-250", "−1.090,50", "R$ -80"). */
export function parseSaldoCampo(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const neg = /^(r\$\s*)?[-−–]|^[-−–]\s*r\$/i.test(s);
  const n = parseValorCampo(s.replace(/[-−–]/g, ""));
  return n == null ? null : neg ? -n : n;
}
