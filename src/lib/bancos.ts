// Cada banco separado na conferência do saldo ("saldo Itaú 0, Nubank 0, Inter 120") e o banco de cada extrato.
import { parseValor } from "./money";
import { fold } from "./text";

const CONHECIDOS: [RegExp, string][] = [
  [/^itau\b/, "Itaú"], [/^nu(bank)?\b/, "Nubank"], [/^inter\b/, "Inter"], [/^bradesco\b/, "Bradesco"], [/^caixa\b/, "Caixa"],
  [/^santander\b/, "Santander"], [/^(bb|banco do brasil)\b/, "Banco do Brasil"], [/^c6\b/, "C6"], [/^picpay\b/, "PicPay"],
  [/^mercado ?pago\b/, "Mercado Pago"], [/^pag ?bank\b|^pagseguro\b/, "PagBank"], [/^neon\b/, "Neon"], [/^next\b/, "Next"],
  [/^sicoob\b/, "Sicoob"], [/^sicredi\b/, "Sicredi"], [/^btg\b/, "BTG"], [/^xp\b/, "XP"], [/^will ?bank\b/, "Will Bank"],
];

/** O texto é o nome de um banco conhecido ("nubank", "itaú", "banco do brasil"). */
export function bancoConhecido(s: string): boolean {
  const f = fold(s).trim().replace(/\s+/g, " ");
  return CONHECIDOS.some(([re]) => re.test(f));
}

/** Nome bonito de um banco ("itau" → "Itaú"); desconhecido fica com inicial maiúscula. */
export function nomeBanco(s: string): string {
  const f = fold(s).trim().replace(/\s+/g, " ");
  for (const [re, nome] of CONHECIDOS) if (re.test(f)) return nome;
  return f.replace(/\b\w/g, (c) => c.toUpperCase());
}

const VALOR = "-?(?:r\\$\\s*)?\\d[\\d.]*(?:,\\d{1,2})?";
const NOME = "[a-z][a-z0-9 .]{0,24}?";
const PAR_NOME_VALOR = new RegExp(`^(?:(?:no|na|do|da|em)\\s+)?(${NOME})\\s*(?::|=|com|tem|tenho)?\\s*(${VALOR})(?:\\s*reais)?$`);
const PAR_VALOR_NOME = new RegExp(`^(${VALOR})(?:\\s*reais)?\\s+(?:no|na|do|da|em)\\s+(${NOME})$`);

/**
 * "saldo Itaú 0, Nubank 0, Inter 120" ou "tenho 0 no itaú e 120 no inter": dois bancos ou mais, cada um com o valor.
 * Devolve null se não for isso (aí vale o saldo de um valor só).
 */
export function saldoPorBanco(texto: string): { nome: string; valor: number }[] | null {
  const f = fold(texto).trim().replace(/[ \t]+/g, " ").replace(/[.!]+$/, "");
  const m = f.match(/^(?:(?:o|os)\s+)?(?:meus?\s+)?(?:saldos?|tenho|conferencia)\s*(?:hoje|agora|atual|nos bancos|no banco|por banco)?\s*(?::|-)?\s*([\s\S]+)$/);
  if (!m) return null;
  // vírgula com espaço (ou antes de letra) separa bancos; "1.090,50" é decimal
  const partes = m[1].split(/\s*;\s*|,\s+|,(?=[a-z])|\s+e\s+|\s*\n\s*/).map((p) => p.trim()).filter(Boolean);
  // um banco só vale quando é um banco conhecido ("saldo Nubank 1200"); antes isso virava um gasto de 1.200
  if (partes.length < 1) return null;
  const out: { nome: string; valor: number }[] = [];
  for (const p of partes) {
    const a = p.match(PAR_NOME_VALOR);
    const b = a ? null : p.match(PAR_VALOR_NOME);
    const nome = a ? a[1] : b?.[2];
    const valorTxt = a ? a[2] : b?.[1];
    if (!nome || valorTxt == null) return null;
    if (partes.length === 1 && !bancoConhecido(nome)) return null;
    const abs = parseValor(valorTxt.replace(/^-|r\$\s*/g, ""));
    if (abs == null || !Number.isFinite(abs)) return null;
    const valor = valorTxt.trim().startsWith("-") ? -abs : abs;
    out.push({ nome: nomeBanco(nome), valor });
  }
  // o mesmo banco duas vezes: soma
  const junta = new Map<string, number>();
  for (const x of out) junta.set(x.nome, (junta.get(x.nome) ?? 0) + x.valor);
  return [...junta].map(([nome, valor]) => ({ nome, valor: Math.round(valor * 100) / 100 }));
}

/** O banco de um extrato, se o texto deixar claro (um só banco conhecido nas primeiras linhas). */
export function bancoDoTexto(texto: string): string | null {
  const f = fold(texto.slice(0, 1500));
  const achados = new Set<string>();
  const TESTES: [RegExp, string][] = [
    [/\bitau\b/, "Itaú"], [/\bnubank\b|\bnu pagamentos\b/, "Nubank"], [/\bbanco inter\b|\binter&co\b/, "Inter"], [/\bbradesco\b/, "Bradesco"],
    [/\bcaixa economica\b/, "Caixa"], [/\bsantander\b/, "Santander"], [/\bbanco do brasil\b/, "Banco do Brasil"], [/\bbanco c6\b|\bc6 bank\b/, "C6"],
    [/\bpicpay\b/, "PicPay"], [/\bmercado pago\b/, "Mercado Pago"], [/\bpagbank\b|\bpagseguro\b/, "PagBank"],
  ];
  for (const [re, nome] of TESTES) if (re.test(f)) achados.add(nome);
  return achados.size === 1 ? [...achados][0] : null;
}
