// Extratos do banco na conversa (PDF, print ou texto colado): o app guarda o que leu e, com 2 ou mais meses,
// cadastra o que se repete todo mês: contas fixas (saídas) e ganhos fixos (entradas, como salário e VR).
// Os gastos do dia a dia de meses passados não viram lançamento.
import { nomeBeneficio } from "./beneficio";
import { monthDiff, monthKeyOf, monthShort, parseISO } from "./dates";
import { parseValor, r2 } from "./money";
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
    const chave = fold(n.nome).trim();
    const g = grupos.find((x) => fold(x.nome).trim() === chave && x.tipo === n.tipo);
    if (!g) {
      grupos.push({ ...n, ocorrencias: n.ocorrencias.filter((o, i, l) => l.findIndex((x) => ocorrenciaIgual(x, o)) === i) });
      continue;
    }
    for (const o of n.ocorrencias) if (!g.ocorrencias.some((x) => ocorrenciaIgual(x, o))) g.ocorrencias.push(o);
    if (n.parcelaAtual) g.parcelaAtual = n.parcelaAtual;
    if (n.parcelasTotal) g.parcelasTotal = n.parcelasTotal;
  }
  return { grupos: grupos.slice(-400), atualizadoEm: agora };
}

/** Os meses que aparecem no que já foi lido (AAAA-MM). */
export function mesesLidos(e: ExtratoLido | undefined): string[] {
  const s = new Set<string>();
  for (const g of e?.grupos ?? []) for (const o of g.ocorrencias) if (/^\d{4}-\d{2}-\d{2}$/.test(o.data)) s.add(o.data.slice(0, 7));
  return [...s].sort();
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};

/** O que se repete todo mês vira cadastro: contas fixas (saídas) e ganhos fixos (entradas). */
export function recorrentes(e: ExtratoLido, hoje: string): Intent[] {
  const out: Intent[] = [];
  const mesAtual = monthKeyOf(hoje);
  const salarios = e.grupos.filter((g) => g.tipo === "entrada" && g.natureza === "salario").length;
  for (const g of e.grupos) {
    if (IGNORAR.has(g.natureza)) continue;
    const oc = g.ocorrencias.filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.data) && o.valor > 0).sort((a, b) => a.data.localeCompare(b.data));
    const meses = [...new Set(oc.map((o) => o.data.slice(0, 7)))];
    if (meses.length < 2) continue;
    // várias vezes no mês (Uber, mercado): é gasto do dia a dia, não conta fixa
    if (oc.length > meses.length * 2) continue;
    const ultimoMes = meses[meses.length - 1];
    if (monthDiff(ultimoMes, mesAtual) > 2) continue; // parou de aparecer
    const porMes = meses.map((m) => r2(oc.filter((o) => o.data.startsWith(m)).reduce((s, o) => s + o.valor, 0)));
    const med = mediana(porMes);
    const estavel = Math.max(...porMes) - Math.min(...porMes) <= Math.max(5, med * 0.15);
    // luz e água mudam um pouco todo mês; salário e VR também. Uma compra parecida em dois meses, não.
    const podeVariar = g.tipo === "entrada" || g.natureza === "conta" || g.natureza === "salario" || g.natureza === "beneficio";
    if (!estavel && !podeVariar) continue;
    const dia = mediana(oc.map((o) => Number(o.data.slice(8, 10))));
    const valor = estavel ? porMes[porMes.length - 1] : r2(porMes.reduce((s, x) => s + x, 0) / porMes.length);
    if (g.tipo === "entrada") {
      const nome = nomeBeneficio(g.nome) ?? (g.natureza === "salario" && salarios === 1 ? "Salário" : capitalize(g.nome));
      out.push({ kind: "ganhoFixo", descricao: nome, valor, dia: dia || null });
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

export function lerExtratoCompleto(texto: string, hoje: string): { grupos: GrupoExtrato[]; lancamentos: LancamentoExtrato[] } {
  const { y: anoHoje, m: mesHoje } = parseISO(hoje);
  const grupos = new Map<string, GrupoExtrato>();
  const lancamentos: LancamentoExtrato[] = [];
  for (const bruta of texto.split(/\n/)) {
    const linha = bruta.trim();
    const d = linha.match(DATA);
    if (!d) continue;
    let data: string;
    if (d[4]) data = `${d[4]}-${d[5]}-${d[6]}`;
    else {
      const dia = Number(d[1]);
      const mes = Number(d[2]);
      if (dia < 1 || dia > 31 || mes < 1 || mes > 12) continue;
      let ano = d[3] ? Number(d[3].length === 2 ? `20${d[3]}` : d[3]) : anoHoje;
      if (!d[3] && mes > mesHoje) ano -= 1;
      data = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    }
    const valores = [...linha.matchAll(VALOR)];
    if (!valores.length) continue;
    const v = valores[valores.length - 1];
    const valor = parseValor(v[2]);
    if (!valor || valor <= 0) continue;
    const f = fold(linha);
    const entrada = v[1] === "+" || (v[3] ?? "").toLowerCase() === "c" || (/\b(recebid[oa]|credito|salario|deposito|estorno)\b/.test(f) && v[1] !== "-");
    let desc = linha.replace(DATA, " ").replace(VALOR, " ").replace(/\s+/g, " ").trim();
    desc = desc.replace(/^[-–:|]+|[-–:|]+$/g, "").trim();
    const chave = fold(desc).replace(PREFIXOS, "").replace(/\d+/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
    if (!chave) continue;
    const natureza = nomeBeneficio(chave)
      ? "beneficio"
      : /\b(salario|folha|pagamento de salario|proventos)\b/.test(chave) && entrada
        ? "salario"
        : /\b(fatura|cartao)\b/.test(chave)
          ? "fatura_cartao"
          : /\b(aplicacao|resgate|investimento|poupanca|cdb|tesouro)\b/.test(chave)
            ? "investimento"
            : entrada
              ? "outro_ganho"
              : "outro";
    const k = `${entrada ? "e" : "s"}:${chave}`;
    const g = grupos.get(k) ?? { nome: capitalize(chave), tipo: entrada ? ("entrada" as const) : ("saida" as const), natureza, ocorrencias: [] };
    g.ocorrencias.push({ data, valor });
    grupos.set(k, g);
    if (!["fatura_cartao", "investimento"].includes(natureza)) lancamentos.push({ data, descricao: capitalize(desc.slice(0, 60)), valor, entrada });
  }
  return { grupos: [...grupos.values()], lancamentos };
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

/**
 * Os gastos deste mês que estão no extrato e ainda não foram anotados: vão para o mês, sem repetir.
 * Fica de fora o que entrou como conta fixa, a fatura do cartão, aplicações e o que já está lançado
 * (mesmo valor com data parecida, ou o mesmo nome e valor).
 * Cada anotação cobre um só lançamento do extrato: dois cafés iguais no mesmo dia, com um só anotado,
 * fazem entrar o outro. Duas linhas iguais no próprio extrato são duas compras.
 */
export function gastosNovosDoMes(
  lancs: LancamentoExtrato[],
  hoje: string,
  jaLancados: { dia: number | null; valor: number; conta: string }[],
  nomesFixos: string[],
): LancamentoExtrato[] {
  const mes = hoje.slice(0, 7);
  const fixos = nomesFixos.map((n) => fold(n).trim());
  const livres = jaLancados.map((b) => ({ ...b, nome: fold(b.conta), usado: false }));
  const out: LancamentoExtrato[] = [];
  for (const l of lancs) {
    if (l.entrada || !l.data.startsWith(mes) || l.valor <= 0) continue;
    if (l.tipo && NAO_E_GASTO.has(l.tipo)) continue;
    const nome = fold(l.descricao);
    if (IGNORAR_GASTO.test(nome)) continue;
    if (fixos.some((f) => f && (nome.includes(f) || f.includes(nome)))) continue;
    const dia = Number(l.data.slice(8, 10));
    const mesmoValor = (b: (typeof livres)[number]) => !b.usado && Math.abs(b.valor - l.valor) < 0.01;
    // primeiro o mesmo nome; depois a data parecida; por último o anotado sem dia
    const par =
      livres.find((b) => mesmoValor(b) && b.nome === nome) ??
      livres.find((b) => mesmoValor(b) && b.dia != null && Math.abs(b.dia - dia) <= 2) ??
      livres.find((b) => mesmoValor(b) && b.dia == null);
    if (par) {
      par.usado = true;
      continue;
    }
    out.push(l);
  }
  return out;
}
