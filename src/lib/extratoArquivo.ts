// O extrato em arquivo (OFX, CSV ou planilha): data, valor, sinal e saldo saem exatos do próprio arquivo, sem limite de
// tamanho (um ano inteiro cabe). O Claude só ajuda depois, a dizer quem é cada nome (ai.ts: aiNomes).
//
// Antes, o arquivo virava texto e o último número da linha era o valor: num CSV com a coluna do saldo, o saldo entrava
// como se fosse o gasto. E o texto era cortado em 60 mil letras: num arquivo do ano, os meses mais novos sumiam.
import { nomeBanco } from "./bancos";
import { addDays, monthKeyOf } from "./dates";
import { saldoDoOfx, type GrupoExtrato } from "./extrato";
import type { SaldoDoDia } from "./historico";
import { r2 } from "./money";
import { capitalize, fold } from "./text";
import { nomeBeneficio } from "./beneficio";

export interface LinhaDoArquivo {
  data: string;
  /** o texto do banco, inteiro */
  descricao: string;
  valor: number;
  entrada: boolean;
}
export interface ExtratoDeArquivo {
  linhas: LinhaDoArquivo[];
  /** os valores das linhas que não entraram: a data não existe ou ainda não chegou */
  fora?: number[];
  banco: string | null;
  inicial: { valor: number; data: string } | null;
  final: { valor: number; data: string; fraco?: true } | null;
  /** o saldo no fim de cada mês, quando o arquivo tem a coluna do saldo e ela fecha com os lançamentos */
  meio: SaldoDoDia[];
  de: string | null;
  ate: string | null;
}

// ───────── números e datas ─────────

/** "-1.234,56", "1.234,56-", "(1.234,56)", "R$ -45,90", "45.90", "1.234,56 D": com o sinal. Null: não é valor. */
export function valorDaColuna(s: string): number | null {
  let t = s.replace(/r\$/i, "").replace(/[\s\u00a0]+/g, "").replace(/\u2212/g, "-");
  if (!t) return null;
  let sinal = 1;
  const dc = t.match(/([dc])$/i);
  if (dc) { if (dc[1].toLowerCase() === "d") sinal = -1; t = t.slice(0, -1); }
  if (/^\(.*\)$/.test(t)) { sinal = -1; t = t.slice(1, -1); }
  if (/^[-+]/.test(t)) { if (t[0] === "-") sinal = -1; t = t.slice(1); }
  else if (/[-+]$/.test(t)) { if (t.endsWith("-")) sinal = -1; t = t.slice(0, -1); }
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const v = t.lastIndexOf(","), p = t.lastIndexOf(".");
  // o último separador é o decimal; "1.234" (três casas, sem vírgula) é milhar
  let n: number;
  if (v >= 0 && v > p) n = Number(t.replace(/\./g, "").replace(",", "."));
  else if (p >= 0 && v >= 0) n = Number(t.replace(/,/g, ""));
  else if (p >= 0) n = /^\d{1,3}(?:\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t);
  else n = Number(t);
  return Number.isFinite(n) ? r2(sinal * n) : null;
}

/** "03/12/2026", "2026-12-03", "03-12-2026 10:20", "03/12/26", "03/12" (sem ano: o mais recente que não passa de hoje). */
export function dataDaColuna(s: string, hoje: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?!\d)/);
  let a: number, me: number, d: number;
  if (m) [a, me, d] = [Number(m[1].replace(/^00/, "20")), Number(m[2]), Number(m[3])];
  else {
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?(?!\d)/);
    if (!m) return null;
    d = Number(m[1]); me = Number(m[2]);
    a = m[3] ? Number(m[3]) : Number(hoje.slice(0, 4));
    if (a < 100) a += 2000;
    if (!m[3] && `${a}-${String(me).padStart(2, "0")}-${String(d).padStart(2, "0")}` > hoje) a -= 1;
  }
  const dt = new Date(Date.UTC(a, me - 1, d));
  if (a < 2000 || a > 2100 || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** As linhas de um CSV, com aspas protegendo o separador e a quebra de linha. */
export function linhasDoCsv(csv: string, sep: string): string[][] {
  const out: string[][] = [];
  let linha: string[] = [], atual = "", aspas = false;
  const t = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '"') {
      if (aspas && t[i + 1] === '"') { atual += '"'; i++; }
      else aspas = !aspas;
    } else if (ch === sep && !aspas) { linha.push(atual.trim()); atual = ""; }
    else if ((ch === "\n" || ch === "\r") && !aspas) {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(atual.trim()); atual = "";
      if (linha.some(Boolean)) out.push(linha);
      linha = [];
    } else atual += ch;
  }
  linha.push(atual.trim());
  if (linha.some(Boolean)) out.push(linha);
  return out;
}

// ───────── CSV e planilha ─────────

interface Colunas { data: number; desc: number[]; valor: number; credito: number; debito: number; saldo: number; sinal: number }
const nomeCol = (c: string) => fold(c).replace(/[^a-z$ _/]/g, " ").replace(/\s+/g, " ").trim();

function cabecalho(cs: string[]): Colunas | null {
  const n = cs.map(nomeCol);
  const datas = n.flatMap((c, i) => (/^(data|date|dt|release_date|dia)\b/.test(c) && !/valor/.test(c) ? [i] : []));
  if (!datas.length) return null;
  // "data do lançamento" vale mais que a contábil ou a do balancete
  const data = datas.find((i) => !/contabil|balancete|liquida|efetiv/.test(n[i])) ?? datas[0];
  const acha = (re: RegExp) => n.findIndex((c, i) => !datas.includes(i) && re.test(c));
  const saldo = acha(/^saldos?\b|balance|^saldo/);
  const credito = acha(/^(credito|creditos|entradas?|valor (?:de )?(?:credito|entrada))\b/);
  const debito = acha(/^(debito|debitos|saidas?|valor (?:de )?(?:debito|saida))\b/);
  const valor = n.findIndex((c, i) => i !== credito && i !== debito && i !== saldo && !datas.includes(i) && /^(valor|valores|amount|quantia|montante|transaction_net_amount)\b/.test(c));
  if (valor < 0 && (credito < 0 || debito < 0)) return null;
  const sinal = acha(/^(d ?\/ ?c|c ?\/ ?d|natureza|dc|cd|debito\/credito|credito\/debito|tipo (?:de )?(?:movimento|operacao))$/);
  const desc = n.flatMap((c, i) => (!datas.includes(i) && ![valor, credito, debito, saldo, sinal].includes(i) && /(historico|descricao|lancamento|titulo|title|detalhe|memo|estabelecimento|favorecido|origem|destino|transaction_type|tipo|movimentacao|complemento|nome)/.test(c) && !/ag|identificador|dependencia|banco/.test(c.replace(/origem\/destino|pagamento/g, "")) ? [i] : []));
  if (!desc.length) return null;
  return { data, desc, valor, credito, debito, saldo, sinal };
}

const SO_SALDO = /^(?:s ?a ?l ?d ?o\b|saldos?\b|sdo\b)/;
const SALDO_DE_ANTES = /\b(?:anterior|inicial|de abertura)\b/;

function bancoDoCsv(preambulo: string, cab: string[], nome: string): string | null {
  const c = cab.map(nomeCol).join("|");
  if (/identificador/.test(c) && /^data\|valor\|identificador/.test(c)) return "Nubank";
  if (/release_date/.test(c)) return "Mercado Pago";
  const f = `${fold(preambulo)} ${fold(nome)}`;
  const achados = ([[/\bitau\b/, "Itaú"], [/\bnubank\b|^ ?nu_\d/, "Nubank"], [/\binter\b/, "Inter"], [/\bbradesco\b/, "Bradesco"], [/\bcaixa\b/, "Caixa"], [/\bsantander\b/, "Santander"],
    [/\bbanco do brasil\b|\bbb\b/, "Banco do Brasil"], [/\bc6\b/, "C6"], [/\bpicpay\b/, "PicPay"], [/\bmercado ?pago\b/, "Mercado Pago"], [/\bpagbank\b|\bpagseguro\b/, "PagBank"],
    [/\bsicoob\b/, "Sicoob"], [/\bsicredi\b/, "Sicredi"], [/\bneon\b/, "Neon"], [/\bbtg\b/, "BTG"]] as [RegExp, string][]).filter(([re]) => re.test(f.replace(/[_.-]+/g, " ")) || re.test(f)).map(([, n]) => n);
  return achados.length === 1 ? achados[0] : null;
}

/** O CSV (ou a planilha) de um extrato com cabeçalho. Null: não tem as colunas de um extrato (vai pelo caminho do texto). */
export function extratoDoCsv(csv: string, hoje: string, nome = ""): ExtratoDeArquivo | null {
  const amostra = csv.slice(0, 6000);
  const conta = (s: string) => amostra.split(s).length - 1;
  const seps = [";", ",", "\t"].sort((a, b) => conta(b) - conta(a));
  for (const sep of seps) {
    const ls = linhasDoCsv(csv, sep);
    const i = ls.slice(0, 40).findIndex((l) => l.length >= 3 && cabecalho(l));
    if (i < 0) continue;
    const r = lerLinhas(ls.slice(i + 1), cabecalho(ls[i])!, hoje);
    if (r.linhas.length < 1 && !r.final) continue;
    const pre = ls.slice(0, i).map((l) => l.join(" ")).join("\n");
    const per = pre.match(/(\d{2}\/\d{2}\/\d{4})\s*(?:a|ate|até|-|–)\s*(\d{2}\/\d{2}\/\d{4})/i);
    const [de, ate] = per ? [dataDaColuna(per[1], hoje), dataDaColuna(per[2], hoje)] : [null, null];
    return { ...r, banco: bancoDoCsv(pre, ls[i], nome), de, ate: ate && ate > hoje ? hoje : ate };
  }
  return null;
}

function lerLinhas(ls: string[][], c: Colunas, hoje: string): Omit<ExtratoDeArquivo, "banco" | "de" | "ate"> {
  const linhas: (LinhaDoArquivo & { saldo: number | null })[] = [];
  let inicial: ExtratoDeArquivo["inicial"] = null;
  /** linhas que só dizem o saldo do dia */
  const doDia = new Map<string, number>(), fora: number[] = [];
  for (const l of ls) {
    const data = dataDaColuna(l[c.data] ?? "", hoje);
    const desc = [...new Set(c.desc.map((i) => (l[i] ?? "").replace(/\s+/g, " ").trim()).filter(Boolean))].join(" - ");
    const saldo = c.saldo >= 0 ? valorDaColuna(l[c.saldo] ?? "") : null;
    let v: number | null = null;
    if (c.valor >= 0) {
      v = valorDaColuna(l[c.valor] ?? "");
      const s = c.sinal >= 0 ? fold(l[c.sinal] ?? "").trim() : "";
      if (v != null && /^(d|deb|debito|saida)\b/.test(s)) v = -Math.abs(v);
      if (v != null && /^(c|cred|credito|entrada)\b/.test(s)) v = Math.abs(v);
    }
    if (v == null || !v) {
      const cr = c.credito >= 0 ? valorDaColuna(l[c.credito] ?? "") : null;
      const db = c.debito >= 0 ? valorDaColuna(l[c.debito] ?? "") : null;
      if (cr || db) v = r2(Math.abs(cr ?? 0) - Math.abs(db ?? 0));
    }
    const f = fold(desc).trim();
    if (SO_SALDO.test(f)) {
      const x = saldo ?? v;
      if (x == null) continue;
      if (SALDO_DE_ANTES.test(f)) { if (data && (!inicial || data < inicial.data)) inicial = { valor: x, data: addDays(data, -1) }; }
      else if (data) doDia.set(data, x);
      continue;
    }
    if (!v || !desc) continue;
    if (!data || data > addDays(hoje, 1)) { if (/\d[-/.]\d/.test(l[c.data] ?? "")) fora.push(Math.abs(v)); continue; }
    linhas.push({ data, descricao: desc.slice(0, 200), valor: Math.abs(v), entrada: v > 0, saldo });
  }
  if (!linhas.length) return { linhas: [], fora, inicial, final: null, meio: [] };
  // o saldo depois de cada lançamento: o arquivo pode vir do mais novo para o mais velho. Vale a ordem em que a conta fecha.
  const cent = (x: number) => Math.round(x * 100);
  const doArquivo = (() => {
    if (doDia.size >= 1 && !linhas.some((l) => l.saldo != null)) return { eod: doDia, fecha: 1 };
    if (!linhas.some((l) => l.saldo != null)) return null;
    const testar = (xs: typeof linhas) => {
      const eod = new Map<string, number>(), soma = new Map<string, number>();
      for (const l of [...xs].sort((a, b) => a.data.localeCompare(b.data))) {
        if (l.saldo != null) eod.set(l.data, l.saldo);
        soma.set(l.data, (soma.get(l.data) ?? 0) + (l.entrada ? cent(l.valor) : -cent(l.valor)));
      }
      const dias = [...soma.keys()].sort();
      let bom = 0, n = 0;
      for (let i = 1; i < dias.length; i++) {
        const a = eod.get(dias[i - 1]), b = eod.get(dias[i]);
        if (a == null || b == null) continue;
        n++;
        if (Math.abs(cent(b) - cent(a) - soma.get(dias[i])!) <= 1) bom++;
      }
      return { eod, fecha: n ? bom / n : linhas.length === 1 || dias.length === 1 ? 1 : 0 };
    };
    const a = testar(linhas), b = testar([...linhas].reverse());
    return a.fecha >= b.fecha ? a : b;
  })();
  linhas.sort((a, b) => a.data.localeCompare(b.data));
  const limpas = linhas.map(({ saldo: _s, ...l }) => l);
  if (!doArquivo || doArquivo.fecha < 0.8) return { linhas: limpas, fora, inicial, final: null, meio: [] };
  const { eod } = doArquivo;
  const dias = [...eod.keys()].sort();
  const primeiro = limpas[0].data;
  if (!inicial && eod.has(primeiro)) inicial = { valor: r2(eod.get(primeiro)! - limpas.filter((l) => l.data === primeiro).reduce((s, l) => s + (l.entrada ? l.valor : -l.valor), 0)), data: addDays(primeiro, -1) };
  const ultimo = dias[dias.length - 1];
  const ultimaLinha = limpas[limpas.length - 1].data;
  // o saldo do último dia do mês que aparece vale para o fim do mês (nada mais aconteceu nele)
  const meio: SaldoDoDia[] = [];
  for (const m of new Set(dias.map(monthKeyOf))) {
    const d = dias.filter((x) => x.startsWith(m)).pop()!;
    const ult = limpas.filter((l) => l.data.startsWith(m)).pop();
    if (d !== ultimo && (!ult || d >= ult.data)) meio.push({ d, v: eod.get(d)! });
  }
  return { linhas: limpas, fora, inicial, final: ultimo >= ultimaLinha ? { valor: eod.get(ultimo)!, data: ultimo } : null, meio };
}

// ───────── OFX ─────────

const CODIGO: Record<string, string> = { "1": "Banco do Brasil", "33": "Santander", "77": "Inter", "104": "Caixa", "237": "Bradesco", "260": "Nubank", "290": "PagBank", "323": "Mercado Pago", "336": "C6", "341": "Itaú", "380": "PicPay", "735": "Neon", "237-": "Bradesco", "748": "Sicredi", "756": "Sicoob", "208": "BTG", "348": "XP", "655": "Will Bank" };

/** O OFX da conta. Null: é o da fatura do cartão, ou não tem lançamento nem saldo. */
export function extratoDoOfx(ofx: string): ExtratoDeArquivo | null {
  if (/<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(ofx)) return null;
  const linhas: LinhaDoArquivo[] = [];
  const vistos = new Set<string>();
  const texto = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  for (const bloco of ofx.split(/<STMTTRN>/i).slice(1)) {
    const campo = (n: string) => texto(bloco.match(new RegExp(`<${n}>([^<\\r\\n]*)`, "i"))?.[1] ?? "");
    const dt = campo("DTPOSTED").slice(0, 8);
    const v = valorDaColuna(campo("TRNAMT"));
    if (!/^\d{8}$/.test(dt) || !v) continue;
    // o mesmo lançamento (mesmo número do banco, dia e valor) repetido no arquivo
    const id = campo("FITID");
    const chave = `${id}|${dt}|${v}`;
    if (id && vistos.has(chave)) continue;
    vistos.add(chave);
    const nome = campo("NAME"), memo = campo("MEMO");
    linhas.push({ data: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`, descricao: ([...new Set([nome, memo].filter(Boolean))].join(" - ") || "Lançamento").slice(0, 200), valor: Math.abs(v), entrada: v > 0 });
  }
  const final = saldoDoOfx(ofx);
  if (!linhas.length && !final) return null;
  linhas.sort((a, b) => a.data.localeCompare(b.data));
  const dia = (n: string) => { const d = ofx.match(new RegExp(`<${n}>\\s*(\\d{8})`, "i"))?.[1]; return d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null; };
  const org = texto(ofx.match(/<ORG>([^<\r\n]*)/i)?.[1] ?? "");
  const cod = (ofx.match(/<BANKID>\s*0*(\d+)/i)?.[1] ?? ofx.match(/<FID>\s*0*(\d+)/i)?.[1]) ?? "";
  const banco = CODIGO[cod] ?? (org ? nomeBanco(org.replace(/\b(banco|s\.?a\.?|pagamentos|unibanco|intermedium)\b/gi, "").trim()) : null);
  return { linhas, banco: banco || null, inicial: null, final: final ? { ...final, fraco: true } : null, meio: [], de: dia("DTSTART"), ate: dia("DTEND") };
}

// ───────── quem é cada nome ─────────

export type Natureza = GrupoExtrato["natureza"];
/** O que um nome do extrato é. */
export interface NomeLido { nome: string; natureza: string; categoria?: string; parcelaAtual?: number | null; parcelasTotal?: number | null }

const ANTES = /^(?:transferencia (?:enviada|recebida)(?: pelo pix)?|(?:pix|ted|doc|tef)(?: (?:enviad[oa]|recebid[oa]|transf\w*|qr ?code|dinamico|estatico|des|rem))*|compra (?:no |com |em )?(?:cartao )?(?:de )?(?:debito|credito|elo|visa|master\w*)(?: (?:no|em|via|nacional|nupay))*|pagamento (?:de |do |da )?(?:boleto|conta|titulo|efetuado|efetivado)?|pagto(?: (?:eletron|cobranca|de|conta))*|debito automatico|deb(?:ito)? aut\w*|boleto(?: pago)?|envio|recebimento|sispag|int|mov tit|cobranca|deposito(?: recebido)?|credito em conta|estorno(?= -))(?![a-z])\s*[-:–|]*\s*/; // só a palavra inteira: "int" não corta "internet"

/** Sem o Claude: o nome limpo e o que é, pelas palavras do próprio extrato. */
export function nomeLocal(descricao: string, entrada: boolean): NomeLido {
  const f = fold(descricao).replace(/\s+/g, " ").trim();
  let resto = f;
  let deslocou = 0;
  for (let i = 0; i < 3; i++) { const m = resto.match(ANTES); if (!m || !m[0]) break; deslocou += m[0].length; resto = resto.slice(m[0].length); }
  // o que vem depois do nome (CPF mascarado, banco, agência, conta, data e hora) não é nome
  const crua = (descricao.replace(/\s+/g, " ").trim().slice(deslocou) || descricao).split(/\s+[-–|]\s+(?=[•*\d]|banco|bco|nu pagamentos|itau|caixa|ag[eê]ncia)|\s+\d{2}\/\d{2}\b|\s{2,}|\s+(?:cpf|cnpj)\b/i)[0].replace(/^[-–:|\s]+|[-–:|\s]+$/g, "").trim();
  const nome = capitalize((/[a-zà-ú]/.test(crua) ? crua : crua.toLowerCase()).slice(0, 48)) || "Lançamento";
  const natureza = nomeBeneficio(f) && entrada ? "beneficio"
    : entrada && /\b(salario|folha|proventos|remuneracao)\b/.test(f) ? "salario"
      : /\b(aplicacao|aplicado|resgate|resgatado|investimentos?|poupanca|cdb|rdb|tesouro|caixinha|cofrinho|dinheiro (?:guardado|retirado)|rende facil|aplic aut\w*|res aplic\w*)\b/.test(f) ? "investimento"
        : !entrada && /\b(fatura|pagamento (?:de |do )?cartao|pgto cartao|cartao de credito)\b/.test(f) ? "fatura_cartao"
          : /\b(mesma titularidade|mesmo titular|entre contas|transferencia propria|contas? proprias?)\b/.test(f) ? "transferencia_propria"
            : entrada ? "outro_ganho"
              : /\b(energia|luz|agua|saneamento|internet|telefon\w*|condominio|aluguel|boleto|debito automatico|deb aut|seguro|mensalidade|iptu|ipva|tarifa)\b/.test(f) ? "conta"
                : /^(?:transferencia enviada|pix (?:enviado|transf)|ted enviada)/.test(f) ? "pix_pessoa" : "compra";
  return { nome, natureza };
}

/** O nome de uma linha para juntar as iguais antes de perguntar ao Claude: sem data, hora e número de documento. */
export const chaveDaLinha = (l: Pick<LinhaDoArquivo, "descricao" | "entrada">): string => `${l.entrada ? "e" : "s"}|${fold(l.descricao).replace(/\b\d{2}[/:]\d{2}(?:[/:]\d{2,4})?\b/g, " ").replace(/\b\d{5,}\b/g, " ").replace(/\s+/g, " ").trim()}`;

const TIPO: Record<string, string> = { conta: "conta", assinatura: "conta", parcela: "conta", pix_pessoa: "pix_pessoa", fatura_cartao: "fatura_cartao", transferencia_propria: "transferencia_propria", investimento: "investimento" };
/** O tipo de lançamento que a natureza do nome dá (os mesmos nomes que o Claude usa ao ler um PDF). */
export const tipoDaNatureza = (natureza: string, entrada: boolean): string => (["transferencia_propria", "investimento"].includes(natureza) ? natureza : entrada ? "entrada" : TIPO[natureza] ?? "compra");
