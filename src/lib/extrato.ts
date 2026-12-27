// Extratos do banco na conversa (PDF, print ou texto colado): o app guarda o que leu e, com 2 ou mais meses,
// cadastra o que se repete todo mês: contas fixas (saídas) e ganhos fixos (entradas, como salário e VR).
// Os gastos do dia a dia de meses passados não viram lançamento.
import { ganhoDeUmaVez, nomeBeneficio, TREZE } from "./beneficio";
import { monthDiff, monthKeyOf, monthName, monthShort, parseISO } from "./dates";
import { parseValor, r2, valorCabe } from "./money";
import type { Intent } from "./parser";
import type { ExtratoLido } from "./store";
import { capitalize, fold } from "./text";

export type GrupoExtrato = ExtratoLido["grupos"][number];
/** Um lançamento do extrato (para lançar os gastos do mês que ainda não estão anotados). */
export interface LancamentoExtrato {
  data: string;
  descricao: string;
  valor: number;
  entrada: boolean;
  /** Do Claude: compra, conta, pix_pessoa, transferencia_propria, investimento, fatura_cartao ou entrada. */
  tipo?: string;
  /** Do Claude: a categoria da compra (Alimentação = comida fora, Mercado…). */
  categoria?: string;
}

/** O que sai do extrato mas não é gasto do mês (fica no resumo da leitura). */
export const NAO_E_GASTO = new Set(["pix_pessoa", "transferencia_propria", "investimento", "fatura_cartao", "entrada"]);

/** Fatura do cartão, dinheiro entre contas da própria pessoa, aplicações e compras do dia a dia não viram cadastro. */
const DIA_A_DIA = /\b(uber|99|99app|99pop|99taxis?|cabify|indrive|ifood|rappi|mercado|supermercado|padaria|posto|farmacia|drogaria|restaurante|lanchonete|pizzaria|bar)\b/;
const IGNORAR = new Set(["fatura_cartao", "transferencia_propria", "investimento", "compra"]);

const DATA = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b|\b(\d{4})-(\d{2})-(\d{2})\b/;
const VALOR = /([-+])?\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2})\s*([dc])?\b/gi;

/** Texto colado que parece extrato: várias linhas com data e valor. */
export function pareceExtrato(texto: string): boolean {
  const linhas = texto.split(/\n/).filter((l) => DATA.test(l) && /\d[.,]\d{2}\b/.test(l));
  return linhas.length >= 6;
}

const ocorrenciaIgual = (a: { data: string; valor: number }, b: { data: string; valor: number }) => a.data === b.data && Math.abs(a.valor - b.valor) < 0.005;

/** Junta o que veio agora com o que já foi lido (mesmo nome e tipo; sem repetir lançamento). */
export function mesclarExtrato(atual: ExtratoLido | undefined, novos: GrupoExtrato[], agora: string): ExtratoLido {
  const grupos = (atual?.grupos ?? []).map((g) => ({ ...g, ocorrencias: [...g.ocorrencias] }));
  for (const n of novos) {
    // (o extrato colado antes guardou o "13 SALARIO" junto do salário: sai de lá)
    if (n.tipo === "entrada" && ganhoDeUmaVez(n.nome)) for (const x of grupos) if (x.natureza === "salario" && !ganhoDeUmaVez(x.nome)) x.ocorrencias = x.ocorrencias.filter((o) => !n.ocorrencias.some((y) => ocorrenciaIgual(o, y)));
    const chave = fold(n.nome).trim();
    const g = grupos.find((x) => fold(x.nome).trim() === chave && x.tipo === n.tipo);
    if (!g) {
      grupos.push({ ...n, ocorrencias: n.ocorrencias.filter((o, i, l) => l.findIndex((x) => ocorrenciaIgual(x, o)) === i) });
      continue;
    }
    // o número da parcela é o do lançamento mais novo, em qualquer ordem que os arquivos cheguem
    const ultima = (x: GrupoExtrato) => x.ocorrencias.reduce((m, o) => (o.data > m ? o.data : m), "");
    const maisNovo = ultima(n) >= ultima(g);
    for (const o of n.ocorrencias) if (!g.ocorrencias.some((x) => ocorrenciaIgual(x, o))) g.ocorrencias.push(o);
    if (n.parcelaAtual && (maisNovo || !g.parcelaAtual)) g.parcelaAtual = n.parcelaAtual;
    if (n.parcelasTotal && (maisNovo || !g.parcelasTotal)) g.parcelasTotal = n.parcelasTotal;
  }
  // com o ano inteiro de extratos, os nomes passam do teto: saem primeiro os que apareceram uma vez só, há mais tempo
  const MAX = 400;
  if (grupos.length > MAX) {
    const peso = (g: GrupoExtrato) => { const ms = new Set(g.ocorrencias.map((o) => o.data.slice(0, 7))); return `${ms.size > 1 ? "1" : "0"}${[...ms].sort().pop() ?? ""}`; };
    const saem = new Set([...grupos].sort((a, b) => peso(a).localeCompare(peso(b))).slice(0, grupos.length - MAX));
    return { grupos: grupos.filter((g) => !saem.has(g)), atualizadoEm: agora };
  }
  return { grupos, atualizadoEm: agora };
}

/** Os meses que aparecem no que já foi lido (AAAA-MM). */
export function mesesLidos(e: ExtratoLido | undefined): string[] {
  const s = new Set<string>();
  for (const g of e?.grupos ?? []) for (const o of g.ocorrencias) if (/^\d{4}-\d{2}-\d{2}$/.test(o.data)) s.add(o.data.slice(0, 7));
  return [...s].sort();
}

/** Os meses que um arquivo cobre: uma linha solta do mês vizinho não conta como o mês inteiro. */
export function mesesDoArquivo(grupos: GrupoExtrato[], hoje: string): string[] {
  const n = new Map<string, number>();
  for (const g of grupos) for (const o of g.ocorrencias) if (/^\d{4}-\d{2}-\d{2}$/.test(o.data) && o.data.slice(0, 7) <= hoje.slice(0, 7)) n.set(o.data.slice(0, 7), (n.get(o.data.slice(0, 7)) ?? 0) + 1);
  const maior = Math.max(0, ...n.values());
  return [...n].filter(([, q]) => q >= 3 || q === maior).map(([k]) => k).sort();
}

/** "*outubro*, *novembro* e *dezembro*" */
export function mesesEscritos(meses: string[]): string {
  const n = meses.map((m) => `*${monthName(m).toLowerCase()}*`);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "";
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};

/** O nome com que o ganho do extrato é cadastrado ("Salário", quando só há um; "VR"). */
const nomeDoGanho = (g: GrupoExtrato, salarios: number) => nomeBeneficio(g.nome) ?? (g.natureza === "salario" && salarios === 1 && !ganhoDeUmaVez(g.nome) ? "Salário" : capitalize(g.nome));
const quantosSalarios = (e: ExtratoLido) => e.grupos.filter((g) => g.tipo === "entrada" && g.natureza === "salario" && !ganhoDeUmaVez(g.nome)).length;
/** Com um mês só ("só tenho esse extrato"), vale o que o nome já diz que é de todo mês. A pessoa confere a lista. */
const DE_TODO_MES = new Set(["salario", "beneficio", "conta", "assinatura", "parcela"]);

/** As entradas de um mês que são de um ganho de todo mês (já estão no cadastro dele). */
export function entradasDosGanhos(e: ExtratoLido | undefined, hoje: string, mes: string, umMes = false): { data: string; valor: number }[] {
  if (!e) return [];
  const fixos = new Set(recorrentes(e, hoje, umMes).flatMap((i) => (i.kind === "ganhoFixo" ? [i.descricao] : [])));
  const n = quantosSalarios(e);
  return e.grupos.filter((g) => g.tipo === "entrada" && fixos.has(nomeDoGanho(g, n))).flatMap((g) => g.ocorrencias.filter((o) => o.data.startsWith(mes)).map((o) => ({ data: o.data, valor: o.valor })));
}

/** O que se repete todo mês vira cadastro: contas fixas (saídas) e ganhos fixos (entradas). */
export function recorrentes(e: ExtratoLido, hoje: string, umMes = false): Intent[] {
  const out: Intent[] = [];
  const mesAtual = monthKeyOf(hoje);
  const salarios = quantosSalarios(e);
  // com muitos meses, vale o jeito de agora: os últimos seis (o aluguel de março não decide o de dezembro)
  const lidos = mesesLidos(e).filter((m) => m <= mesAtual);
  const deAgora = lidos.slice(-6);
  for (const g of e.grupos) {
    if (IGNORAR.has(g.natureza)) continue;
    const oc = g.ocorrencias.filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.data) && o.valor > 0 && (lidos.length <= 6 || o.data.slice(0, 7) >= deAgora[0])).sort((a, b) => a.data.localeCompare(b.data));
    const meses = [...new Set(oc.map((o) => o.data.slice(0, 7)))];
    // o 13º em novembro e em dezembro não é um ganho de todo mês
    if (g.tipo === "entrada" && meses.length < 3 && ganhoDeUmaVez(g.nome)) continue;
    if (meses.length < 2 && !(umMes && meses.length === 1 && (DE_TODO_MES.has(g.natureza) || g.parcelasTotal))) continue;
    // várias vezes no mês (Uber, mercado): é gasto do dia a dia, não conta fixa
    if (oc.length > meses.length * 2) continue;
    // uma corrida em dezembro e outra em janeiro, do mesmo tamanho: continua sendo dia a dia ("Uber One" é assinatura)
    if (g.tipo !== "entrada" && meses.length < 3 && !g.parcelasTotal && DIA_A_DIA.test(fold(g.nome)) && !/\b(one|clube?|plus|pass|assinatura|mensalidade)\b/.test(fold(g.nome))) continue;
    const ultimoMes = meses[meses.length - 1];
    if (monthDiff(ultimoMes, mesAtual) > 2) continue; // parou de aparecer
    // visto desde que começou em 4 meses ou mais: precisa estar na maioria deles (o Pix de alguém em dois de seis não é de todo mês)
    const desde = lidos.filter((m) => m >= meses[0] && m <= mesAtual);
    if (desde.length >= 4 && meses.length / desde.length < 0.6) continue;
    const todosPorMes = meses.map((m) => r2(oc.filter((o) => o.data.startsWith(m)).reduce((s, o) => s + o.valor, 0)));
    // o valor é o dos últimos três meses (o aluguel que subiu em junho já é o novo)
    const porMes = desde.length >= 4 ? todosPorMes.slice(-3) : todosPorMes;
    const med = mediana(porMes);
    const estavel = Math.max(...porMes) - Math.min(...porMes) <= Math.max(5, med * 0.15);
    // luz e água mudam um pouco todo mês; salário e VR também. Uma compra parecida em dois meses, não.
    const podeVariar = g.tipo === "entrada" || g.natureza === "conta" || g.natureza === "salario" || g.natureza === "beneficio";
    if (!estavel && !podeVariar) continue;
    // quem paga cada mês um valor bem diferente (venda, serviço) não é ganho fixo: entra no mês pelo que caiu de verdade
    if (!estavel && g.natureza === "outro_ganho" && (lidos.length >= 4 || Math.max(...porMes) > 2 * Math.min(...porMes))) continue;
    const dia = mediana(oc.map((o) => Number(o.data.slice(8, 10))));
    const valor = estavel ? porMes[porMes.length - 1] : r2(porMes.reduce((s, x) => s + x, 0) / porMes.length);
    if (g.tipo === "entrada") {
      out.push({ kind: "ganhoFixo", descricao: nomeDoGanho(g, salarios), valor, dia: dia || null });
      continue;
    }
    if (g.parcelasTotal && g.parcelaAtual) {
      const atual = g.parcelaAtual + monthDiff(ultimoMes, mesAtual);
      if (atual > g.parcelasTotal) continue; // já acabou
      out.push({ kind: "contaFixa", conta: capitalize(g.nome), valor, dia: dia || null, parcelas: g.parcelasTotal, ...(atual > 1 ? { parcelaAtual: atual } : {}) });
    } else out.push({ kind: "contaFixa", conta: capitalize(g.nome), valor, dia: dia || null, parcelas: null });
  }
  return out;
}

/** Os pagamentos do mês, no extrato, das contas que se repetem (pelo nome com que `recorrentes` as cadastra). */
export function pagamentosDasFixas(e: ExtratoLido | undefined, contas: string[], mes: string): { data: string; valor: number; nome: string }[] {
  const nomes = new Set(contas.map((c) => fold(c).trim()));
  return (e?.grupos ?? []).filter((g) => g.tipo === "saida" && nomes.has(fold(g.nome).trim())).flatMap((g) => g.ocorrencias.filter((o) => o.data.startsWith(mes)).map((o) => ({ ...o, nome: g.nome })));
}

/** "ago, set e out" */
export function listaMeses(meses: string[]): string {
  const n = meses.map((m) => monthShort(m).split("/")[0].toLowerCase());
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "";
}

const PREFIXOS = /^(pix (enviado|recebido|transf\w*)|transferencia (enviada|recebida)|ted (enviada|recebida)?|doc|compra (no )?(debito|credito)|pagamento (de )?(boleto|conta|titulo)?|pagto|pag|debito automatico|deb aut|boleto|envio|recebimento)\s*[-:]?\s*/;

/** Sem o Claude: lê um extrato colado em texto (data, descrição e valor em cada linha). */
export function lerExtratoTexto(texto: string, hoje: string): GrupoExtrato[] {
  return lerExtratoCompleto(texto, hoje).grupos;
}

export function lerExtratoCompleto(texto: string, hoje: string): { grupos: GrupoExtrato[]; lancamentos: LancamentoExtrato[]; saldo: { valor: number; data: string } | null } {
  let saldo: { valor: number; data: string } | null = null;
  const { y: anoHoje, m: mesHoje } = parseISO(hoje);
  const grupos = new Map<string, GrupoExtrato>();
  const lancamentos: LancamentoExtrato[] = [];
  for (const bruta of texto.split(/\n/)) {
    const linha = bruta.trim();
    const d = linha.match(DATA);
    if (!d) continue;
    let data: string;
    if (d[4]) data = `${d[4].replace(/^00/, "20")}-${d[5]}-${d[6]}`;
    else {
      const dia = Number(d[1]);
      const mes = Number(d[2]);
      if (dia < 1 || dia > 31 || mes < 1 || mes > 12) continue;
      let ano = d[3] ? Number(d[3]) : anoHoje;
      if (ano < 100) ano += 2000;
      if (!d[3] && mes > mesHoje) ano -= 1;
      data = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    }
    const valores = [...linha.matchAll(VALOR)];
    if (!valores.length) continue;
    const v = valores[valores.length - 1];
    const valor = parseValor(v[2]);
    // "saldo do dia", "saldo anterior": não é dinheiro que entrou nem saiu; o do dia mais novo é o saldo da conta
    const semData = fold(linha.replace(DATA, " ")).replace(/[^a-z ]/g, " ").trim();
    if (/^saldo\b/.test(semData)) {
      if (valor != null && !/^saldo (?:anterior|inicial)\b/.test(semData) && (!saldo || data >= saldo.data)) saldo = { valor: v[1] === "-" ? -valor : valor, data };
      continue;
    }
    if (!valor || valor <= 0) continue;
    const f = fold(linha);
    const entrada = v[1] === "+" || (v[3] ?? "").toLowerCase() === "c" || (/\b(recebid[oa]|credito|salario|deposito|estorno)\b/.test(f) && v[1] !== "-");
    let desc = linha.replace(DATA, " ").replace(VALOR, " ").replace(/\s+/g, " ").trim();
    desc = desc.replace(/^[-–:|]+|[-–:|]+$/g, "").trim();
    // ("13 SALARIO", sem o número, virava o salário)
    const umaVez = entrada && !VOLTOU.test(f) && ganhoDeUmaVez(desc) === TREZE ? TREZE : null;
    const chave = umaVez ? fold(umaVez) : fold(desc).replace(PREFIXOS, "").replace(/\d+/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
    if (!chave) continue;
    const natureza = umaVez ? "outro_ganho" : nomeBeneficio(chave)
      ? "beneficio"
      : /\b(salario|folha|pagamento de salario|proventos)\b/.test(chave) && entrada
        ? "salario"
        : /\b(fatura|cartao)\b/.test(chave)
          ? "fatura_cartao"
          : /\b(aplicacao|resgate|investimento|poupanca|cdb|tesouro)\b/.test(chave)
            ? "investimento"
            // dinheiro entre as contas da própria pessoa: não é ganho nem gasto
            : /\b(mesma titularidade|mesmo titular|entre contas|transferencia propria|conta propria|contas proprias|para mim mesm[oa]|de mim mesm[oa])\b/.test(chave)
              ? "transferencia_propria"
              : entrada
              ? "outro_ganho"
              : "outro";
    const k = `${entrada ? "e" : "s"}:${chave}`;
    const g = grupos.get(k) ?? { nome: umaVez ?? capitalize(chave), tipo: entrada ? ("entrada" as const) : ("saida" as const), natureza, ocorrencias: [] };
    g.ocorrencias.push({ data, valor });
    grupos.set(k, g);
    const legivel = /[a-zà-ú]/.test(desc) ? desc : desc.toLowerCase();
    if (valorCabe(valor) && !["fatura_cartao", "investimento", "transferencia_propria"].includes(natureza)) lancamentos.push({ data, descricao: capitalize(legivel.slice(0, 60)), valor, entrada });
  }
  return { grupos: [...grupos.values()], lancamentos, saldo };
}

/** O saldo da conta que o OFX traz (LEDGERBAL). */
export function saldoDoOfx(ofx: string): { valor: number; data: string } | null {
  const bloco = ofx.match(/<LEDGERBAL>([\s\S]{0,400})/i)?.[1];
  const v = bloco?.match(/<BALAMT>\s*(-?[\d.,]+)/i)?.[1];
  const dt = bloco?.match(/<DTASOF>\s*(\d{8})/i)?.[1];
  const valor = v ? Number(v.includes(",") && !v.includes(".") ? v.replace(",", ".") : v) : NaN;
  return dt && Number.isFinite(valor) ? { valor, data: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` } : null;
}

/** Arquivo OFX do banco: vira linhas "data descrição valor" que o leitor de extrato entende. */
export function ofxParaTexto(ofx: string): string {
  const linhas: string[] = [];
  for (const bloco of ofx.split(/<STMTTRN>/i).slice(1)) {
    const campo = (n: string) => bloco.match(new RegExp(`<${n}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() ?? "";
    const dt = campo("DTPOSTED").slice(0, 8);
    const v = Number(campo("TRNAMT").replace(",", "."));
    if (!/^\d{8}$/.test(dt) || !Number.isFinite(v) || v === 0) continue;
    const desc = campo("MEMO") || campo("NAME") || "Lançamento";
    const valor = Math.abs(v).toFixed(2).replace(".", ",");
    linhas.push(`${dt.slice(6, 8)}/${dt.slice(4, 6)}/${dt.slice(0, 4)} ${desc} ${v < 0 ? "-" : "+"}${valor}`);
  }
  const s = saldoDoOfx(ofx);
  // a linha do saldo fica no fim, com outro formato: o leitor sabe que não é lançamento
  if (s && linhas.length) linhas.push(`Saldo final da conta (${s.data.slice(8, 10)}/${s.data.slice(5, 7)}/${s.data.slice(0, 4)}): R$ ${s.valor.toFixed(2).replace(".", ",")}`);
  return linhas.join("\n");
}

/** Arquivo CSV do banco: cada linha vira "data descrição valor" (o leitor acha a data e o valor). */
export function csvParaTexto(csv: string): string {
  const sep = (csv.split("\n")[0].match(/;/g)?.length ?? 0) > (csv.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  return csv
    .split(/\r?\n/)
    .map((l) => l.split(sep).map((c) => c.replace(/^"|"$/g, "").trim()))
    .map((cs) => {
      // ponto como decimal ("-12.50") vira vírgula, para o leitor
      const iso = cs.findIndex((c) => /^\d{4}-\d{2}-\d{2}$/.test(c));
      const out = cs.map((c, i) => (i === iso ? `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)}` : /^-?\d+\.\d{1,2}$/.test(c) ? c.replace(".", ",") : c));
      return out.join(" ");
    })
    .join("\n");
}

const IGNORAR_GASTO = /\b(fatura|cartao de credito|pagamento de fatura|aplicacao|resgate|investimento|poupanca|cdb|transferencia entre contas|mesma titularidade)\b/;

/** Os meses cujos gastos o extrato lança: o de hoje e, nos 10 primeiros dias, também o que acabou. */
export function mesesDoExtrato(hoje: string): string[] {
  const mes = hoje.slice(0, 7);
  if (Number(hoje.slice(8, 10)) > 10) return [mes];
  const [y, m] = mes.split("-").map(Number);
  const ant = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return [ant, mes];
}

export interface AnotadoParecido {
  /** o que está no extrato */
  l: LancamentoExtrato;
  /** o que já estava anotado no app: o mesmo valor (ou quase, com o mesmo nome) */
  anotado: { conta: string; dia: number | null; valor: number };
}
export interface ComparacaoExtrato {
  /** não estavam anotados: entram no mês */
  novos: LancamentoExtrato[];
  /** mesmo valor e o mesmo nome (ou nome parecido): já estavam anotados */
  jaAnotados: AnotadoParecido[];
  /** mesmo valor e dia perto, mas com outro nome: o app pergunta antes */
  duvidas: AnotadoParecido[];
  /** compras que voltaram inteiras (reembolso ou estorno do mesmo valor logo depois): não são gasto */
  voltaram: LancamentoExtrato[];
  /** estorno, reembolso ou cashback sem a compra do mesmo valor: dinheiro que voltou (não é ganho) */
  estornos: LancamentoExtrato[];
}

/** Dinheiro de compra que voltou: estorno, reembolso, devolução ou cashback. */
export const VOLTOU = /\b(estorn\w*|reembols\w*|devolu\w*|cashback)\b/;
const PALAVRAS_DA_VOLTA = /\b(estorn\w*|reembols\w*|devolu\w*|cashback|da|de|do|dos|das|pelo|pela|via|no|na|em|compra|pix|recebid[oa]|enviad[oa]|para|debito|credito|nupay|valor|transferencia|instituicao|pagamento|pagamentos|s a|ltda)\b/g;

/** Nome parecido: igual, um dentro do outro, ou a primeira palavra (de 3 letras ou mais) em comum. */
function nomeParecido(a: string, b: string): boolean {
  const x = fold(a).replace(PREFIXOS, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const y = fold(b).replace(PREFIXOS, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!x || !y) return false;
  if (x === y || (x.length >= 3 && y.includes(x)) || (y.length >= 3 && x.includes(y))) return true;
  const px = x.split(" ").filter((w) => w.length >= 3);
  const py = new Set(y.split(" ").filter((w) => w.length >= 3));
  return px.some((w) => py.has(w));
}

/**
 * Compara os gastos do extrato com o que já está anotado (o de hoje e, no começo do mês, o mês que acabou).
 * Cada anotação cobre um só lançamento do extrato. Mesmo valor e nome parecido: já anotado (com o nome parecido, o
 * valor arredondado também vale: até R$ 1 ou 5% de diferença). Mesmo valor e dia
 * perto (até 3 dias), mas outro nome: dúvida (o app pergunta). O resto é novo. Fica de fora o que não é gasto
 * (Pix para pessoas, fatura, aplicações, entre contas) e as contas fixas.
 */
export function compararComAnotados(
  lancs: LancamentoExtrato[],
  hoje: string,
  jaLancados: { mes: string; dia: number | null; valor: number; conta: string }[],
  nomesFixos: string[],
): ComparacaoExtrato {
  const meses = mesesDoExtrato(hoje);
  const fixos = nomesFixos.map((n) => fold(n).trim());
  const livres = jaLancados.map((b) => ({ ...b, usado: false }));
  const out: ComparacaoExtrato = { novos: [], jaAnotados: [], duvidas: [], voltaram: [], estornos: [] };
  // o dinheiro que voltou: o estorno (ou reembolso) do mesmo valor, até 10 dias depois e com o nome parecido, anula a
  // compra (o Pix que voltou no mesmo dia não é gasto). Sem a compra (estorno de parte, ou de compra mais antiga
  // que o extrato), o que voltou fica como dinheiro de volta.
  const anuladas = new Set<LancamentoExtrato>();
  const saidas = lancs.filter((l) => !l.entrada && l.valor > 0);
  const dias = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);
  for (const e of lancs) {
    if (!e.entrada || e.valor <= 0 || !VOLTOU.test(fold(e.descricao))) continue;
    const base = fold(e.descricao).replace(/[^a-z0-9 ]/g, " ").replace(PALAVRAS_DA_VOLTA, " ").replace(/\s+/g, " ").trim();
    const par = saidas
      .filter((s) => !anuladas.has(s) && Math.abs(s.valor - e.valor) < 0.01 && dias(e.data, s.data) >= -1 && dias(e.data, s.data) <= 10)
      .filter((s) => (base ? nomeParecido(base, s.descricao) : dias(e.data, s.data) <= 2))
      .sort((x, y) => Math.abs(dias(e.data, x.data)) - Math.abs(dias(e.data, y.data)))[0];
    if (par) {
      anuladas.add(par);
      if (meses.includes(par.data.slice(0, 7))) out.voltaram.push(par);
    } else if (meses.includes(e.data.slice(0, 7))) out.estornos.push(e);
  }
  // primeiro os que batem pelo nome (para uma anotação não ser "gasta" numa dúvida antes da hora)
  const pendentes: LancamentoExtrato[] = [];
  for (const l of lancs) {
    if (l.entrada || l.valor <= 0 || !meses.includes(l.data.slice(0, 7))) continue;
    if (anuladas.has(l)) continue;
    if (l.tipo && NAO_E_GASTO.has(l.tipo)) continue;
    const nome = fold(l.descricao);
    if (IGNORAR_GASTO.test(nome)) continue;
    if (fixos.some((f) => f && (nome.includes(f) || f.includes(nome)))) continue;
    pendentes.push(l);
  }
  const perto = (b: (typeof livres)[number], l: LancamentoExtrato) => b.dia == null || Math.abs(b.dia - Number(l.data.slice(8, 10))) <= 3;
  const candidatos = (l: LancamentoExtrato) => livres.filter((b) => !b.usado && b.mes === l.data.slice(0, 7) && Math.abs(b.valor - l.valor) < 0.01 && perto(b, l));
  const anotado = (b: (typeof livres)[number]) => ({ conta: b.conta, dia: b.dia, valor: b.valor });
  const achados = new Map<LancamentoExtrato, AnotadoParecido>();
  // 1) o mesmo valor e o nome parecido
  for (const l of pendentes) {
    const b = candidatos(l).find((x) => nomeParecido(x.conta, l.descricao));
    if (b) {
      b.usado = true;
      achados.set(l, { l, anotado: anotado(b) });
    }
  }
  // 2) o nome parecido e o valor arredondado ("uber 22" para 21,94; "loa 190" para 193,93): até R$ 1 ou 5%.
  // Os pares mais parecidos primeiro, para um valor redondo não ficar com o gasto errado.
  const pares: { l: LancamentoExtrato; b: (typeof livres)[number]; dif: number; dias: number }[] = [];
  for (const l of pendentes) {
    if (achados.has(l)) continue;
    const dia = Number(l.data.slice(8, 10));
    for (const b of livres) {
      if (b.usado || b.mes !== l.data.slice(0, 7) || !perto(b, l)) continue;
      const dif = Math.abs(b.valor - l.valor);
      if (dif > Math.max(1, l.valor * 0.05) + 0.001 || !nomeParecido(b.conta, l.descricao)) continue;
      pares.push({ l, b, dif, dias: Math.abs((b.dia ?? dia) - dia) });
    }
  }
  for (const p of pares.sort((x, y) => x.dif - y.dif || x.dias - y.dias)) {
    if (p.b.usado || achados.has(p.l)) continue;
    p.b.usado = true;
    achados.set(p.l, { l: p.l, anotado: anotado(p.b) });
  }
  const resto: LancamentoExtrato[] = [];
  for (const l of pendentes) {
    const a = achados.get(l);
    if (a) out.jaAnotados.push(a);
    else resto.push(l);
  }
  // 3) o mesmo valor e o dia perto, mas outro nome: o app pergunta
  for (const l of resto) {
    const dia = Number(l.data.slice(8, 10));
    const b = candidatos(l).sort((x, y) => Math.abs((x.dia ?? dia) - dia) - Math.abs((y.dia ?? dia) - dia))[0];
    if (b) {
      b.usado = true;
      out.duvidas.push({ l, anotado: anotado(b) });
    } else out.novos.push(l);
  }
  return out;
}

