// Boleto: lê a linha digitável (ou o código de barras) e tira o valor, o vencimento e o banco.
// Dois tipos:
//  - bancário (47 dígitos na linha, 44 no código): traz valor e vencimento (o "fator de vencimento");
//  - de arrecadação/convênio (48 dígitos, começa com 8: luz, água, IPTU, guias): traz o valor, mas o vencimento
//    não tem lugar fixo, então vem da foto (o Claude lê) ou a pessoa diz.
// Fator de vencimento: dias desde 07/10/1997. Chegou a 9999 em 21/02/2025 e recomeçou em 1000 em 22/02/2025;
// o mesmo número vale para duas datas, então fica a mais perto de hoje.
import { r2 } from "./money";

export interface BoletoLido {
  tipo: "bancario" | "arrecadacao";
  /** a linha digitável formatada como no papel (é o que se copia para pagar) */
  linha: string;
  /** os 44 dígitos do código de barras */
  barras: string;
  /** null = valor em aberto (a pessoa digita no banco) */
  valor: number | null;
  /** AAAA-MM-DD; null quando o boleto não traz (arrecadação, ou fator zero) */
  vencimento: string | null;
  /** nome do banco emissor (só no bancário, quando o app conhece o código) */
  banco: string | null;
  /** os dígitos verificadores conferem */
  confere: boolean;
}

const BANCOS: Record<string, string> = {
  "001": "Banco do Brasil", "033": "Santander", "041": "Banrisul", "070": "BRB", "077": "Inter", "104": "Caixa",
  "208": "BTG", "212": "Original", "237": "Bradesco", "260": "Nubank", "290": "PagBank", "323": "Mercado Pago",
  "336": "C6", "341": "Itaú", "380": "PicPay", "422": "Safra", "748": "Sicredi", "756": "Sicoob",
};

const so = (s: string) => s.replace(/\D/g, "");

/** Módulo 10 (pesos 2 e 1 da direita para a esquerda). */
export function mod10(num: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    let p = Number(num[i]) * peso;
    if (p > 9) p = Math.floor(p / 10) + (p % 10);
    soma += p;
    peso = peso === 2 ? 1 : 2;
  }
  const r = soma % 10;
  return r === 0 ? 0 : 10 - r;
}

/** Módulo 11 (pesos 2 a 9). No bancário, resto 0, 1 ou 10 vira 1; na arrecadação, 0 e 1 viram 0 e 10 vira 1. */
function mod11(num: string, bancario: boolean): number {
  let soma = 0;
  let peso = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    soma += Number(num[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  if (bancario) {
    const dv = 11 - resto;
    return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
  }
  if (resto === 0 || resto === 1) return 0;
  if (resto === 10) return 1;
  return 11 - resto;
}

const DIA = 86_400_000;
const utc = (iso: string) => Date.parse(iso + "T00:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** O vencimento pelo fator: das duas datas possíveis, a mais perto de hoje. Fator 0 = sem vencimento. */
export function vencimentoDoFator(fator: number, hoje: string): string | null {
  if (!Number.isFinite(fator) || fator <= 0) return null;
  const antiga = utc("1997-10-07") + fator * DIA;
  const candidatas = [antiga];
  if (fator >= 1000) candidatas.push(utc("2025-02-22") + (fator - 1000) * DIA);
  const h = utc(hoje);
  candidatas.sort((a, b) => Math.abs(a - h) - Math.abs(b - h));
  return iso(candidatas[0]);
}

function formatarBancaria(l: string): string {
  return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
}
const formatarArrecadacao = (l: string) => [0, 12, 24, 36].map((i) => `${l.slice(i, i + 11)}-${l[i + 11]}`).join(" ");

/** O código para mostrar: em blocos, como no papel (o que veio só com números também). */
export function linhaBonita(codigo: string): string {
  const d = codigo.replace(/\D/g, "");
  if (d.length === 47) return formatarBancaria(d);
  if (d.length === 48) return formatarArrecadacao(d);
  return codigo;
}

function lerBancario(barras: string, hoje: string, confereLinha: boolean): BoletoLido {
  const dvOk = mod11(barras.slice(0, 4) + barras.slice(5), true) === Number(barras[4]);
  const fator = Number(barras.slice(5, 9));
  const valorCent = Number(barras.slice(9, 19));
  const linhaSemDv = [barras.slice(0, 4) + barras.slice(19, 24), barras.slice(24, 34), barras.slice(34, 44)];
  const linha = linhaSemDv.map((c) => c + mod10(c)).join("") + barras[4] + barras.slice(5, 19);
  return {
    tipo: "bancario",
    linha: formatarBancaria(linha),
    barras,
    valor: valorCent > 0 ? r2(valorCent / 100) : null,
    vencimento: vencimentoDoFator(fator, hoje),
    banco: BANCOS[barras.slice(0, 3)] ?? null,
    confere: dvOk && confereLinha,
  };
}

function lerArrecadacao(barras: string, confereLinha: boolean): BoletoLido {
  const idValor = barras[2];
  const pelo10 = idValor === "6" || idValor === "7";
  const dvGeral = pelo10 ? mod10(barras.slice(0, 3) + barras.slice(4)) : mod11(barras.slice(0, 3) + barras.slice(4), false);
  const valorCent = Number(barras.slice(4, 15));
  // 6 e 8: valor de verdade; 7 e 9: valor de referência (não serve como valor a pagar)
  const valorReal = idValor === "6" || idValor === "8";
  const blocos = [0, 11, 22, 33].map((i) => barras.slice(i, i + 11));
  const linha = blocos.map((b) => b + (pelo10 ? mod10(b) : mod11(b, false))).join("");
  return {
    tipo: "arrecadacao",
    linha: formatarArrecadacao(linha),
    barras,
    valor: valorReal && valorCent > 0 ? r2(valorCent / 100) : null,
    vencimento: null,
    banco: null,
    confere: dvGeral === Number(barras[3]) && confereLinha,
  };
}

/** Acha e lê um boleto num texto qualquer (a linha copiada, o texto de um PDF, o que o Claude leu da foto). */
export function lerBoleto(texto: string, hoje: string): BoletoLido | null {
  // junta os números de linhas com pontos e espaços ("34191.79001 01043.510047 …")
  const candidatos = new Set<string>();
  const blocos = texto.match(/[\d][\d .\-\n]{42,70}[\d]/g) ?? [];
  for (const b of blocos) candidatos.add(so(b));
  candidatos.add(so(texto));
  for (const d of candidatos) {
    if (d.length === 48 && d[0] === "8") {
      const blocosA = [0, 12, 24, 36].map((i) => d.slice(i, i + 12));
      const pelo10 = d[2] === "6" || d[2] === "7";
      const ok = blocosA.every((b) => (pelo10 ? mod10(b.slice(0, 11)) : mod11(b.slice(0, 11), false)) === Number(b[11]));
      return lerArrecadacao(blocosA.map((b) => b.slice(0, 11)).join(""), ok);
    }
    if (d.length === 47) {
      const c1 = d.slice(0, 10), c2 = d.slice(10, 21), c3 = d.slice(21, 32);
      const ok = mod10(c1.slice(0, 9)) === Number(c1[9]) && mod10(c2.slice(0, 10)) === Number(c2[10]) && mod10(c3.slice(0, 10)) === Number(c3[10]);
      const barras = d.slice(0, 4) + d[32] + d.slice(33, 47) + c1.slice(4, 9) + c2.slice(0, 10) + c3.slice(0, 10);
      return lerBancario(barras, hoje, ok);
    }
    if (d.length === 44) return d[0] === "8" ? lerArrecadacao(d, true) : lerBancario(d, hoje, true);
  }
  return null;
}
