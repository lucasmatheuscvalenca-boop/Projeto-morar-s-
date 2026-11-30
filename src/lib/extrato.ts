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
  const { y: anoHoje, m: mesHoje } = parseISO(hoje);
  const grupos = new Map<string, GrupoExtrato>();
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
  }
  return [...grupos.values()];
}
