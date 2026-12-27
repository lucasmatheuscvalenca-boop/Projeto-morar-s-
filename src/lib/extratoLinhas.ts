// O extrato lido, lançamento por lançamento, de todos os meses que o arquivo traz. Vem de dois lugares: do Claude (PDF,
// foto e texto colado) numa linha curta por lançamento, e do arquivo do banco (OFX, CSV, planilha), com os valores
// exatos. Daqui saem as três coisas que o app usa: o que se repete todo mês, os lançamentos do mês de hoje e a história
// dos meses passados.
import { ganhoDeUmaVez, TREZE } from "./beneficio";
import { CATEGORIAS, categorizar } from "./categorias";
import { addDays, addMonths, dataDoBanco, daysInMonth, monthKeyOf } from "./dates";
import { mesesDoExtrato, VOLTOU, type GrupoExtrato, type LancamentoExtrato } from "./extrato";
import { chaveDaLinha, nomeLocal, valorDaColuna, type ExtratoDeArquivo, type NomeLido } from "./extratoArquivo";
import type { LidoDoArquivo, TipoHist } from "./historico";
import { r2, valorCabe } from "./money";
import type { ParcelaRetrato } from "./retrato";
import { fold } from "./text";

/** O que cada lançamento é, com a palavra que o Claude usa na linha. */
export const TIPOS_DA_LINHA = ["compra", "conta", "assinatura", "parcela", "pix", "fatura", "propria", "investimento", "salario", "beneficio", "ganho", "estorno"] as const;
export type TipoDaLinha = (typeof TIPOS_DA_LINHA)[number];

export interface LancLido {
  data: string;
  nome: string;
  valor: number;
  entrada: boolean;
  tipo: TipoDaLinha;
  categoria?: string;
  parcelaAtual?: number;
  parcelasTotal?: number;
}

const SO_ENTRA = new Set<TipoDaLinha>(["salario", "beneficio", "ganho", "estorno"]);
const COM_CATEGORIA = new Set<TipoDaLinha>(["compra", "conta", "assinatura", "parcela"]);

/** A categoria de quem tem: a que veio, a do nome ou, numa conta que o nome não diz, "Contas e assinaturas". */
function categoriaDaLinha(tipo: TipoDaLinha, veio: string | undefined, nome: string): string | undefined {
  if (!COM_CATEGORIA.has(tipo)) return undefined;
  if (veio && veio !== "Outros") return veio;
  const c = categorizar(nome);
  if (c !== "Outros" && c !== "Fatura do cartão") return c;
  return tipo === "conta" || tipo === "assinatura" ? "Contas e assinaturas" : veio;
}

/** O sinal manda: "compra" que entrou é dinheiro que voltou; "ganho" que saiu é um gasto. */
function tipoCerto(tipo: TipoDaLinha, entrada: boolean): TipoDaLinha {
  if (tipo === "propria" || tipo === "investimento") return tipo;
  if (entrada) return SO_ENTRA.has(tipo) ? tipo : tipo === "pix" ? "ganho" : "estorno";
  return SO_ENTRA.has(tipo) ? "compra" : tipo;
}

/** "03|-87.40|compra|Mercado|Supermercado Boa Vista|2/10" no mês AAAA-MM. Null: a linha não serve. */
export function lerLinha(linha: string, mes: string): LancLido | null {
  const [d, v, t = "", cat = "", ...resto] = linha.split("|").map((x) => x.trim());
  const dia = Number((d ?? "").slice(0, 2));
  const valor = valorDaColuna(v ?? "");
  if (!Number.isInteger(dia) || dia < 1 || dia > daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5, 7))) || !valor) return null;
  const par = resto.length > 1 ? resto[resto.length - 1].match(/^(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})$/) : null;
  const nome = (par ? resto.slice(0, -1) : resto).filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 60);
  const entrada = valor > 0;
  const lido = fold(t) as TipoDaLinha;
  const tipo = tipoCerto((TIPOS_DA_LINHA as readonly string[]).includes(lido) ? lido : entrada ? "ganho" : "compra", entrada);
  const categoria = categoriaDaLinha(tipo, CATEGORIAS.find((c) => fold(c) === fold(cat)), nome);
  const [a, z] = par ? [Number(par[1]), Number(par[2])] : [0, 0];
  return { data: `${mes}-${String(dia).padStart(2, "0")}`, nome: nome || "Lançamento", valor: Math.abs(valor), entrada, tipo, ...(categoria ? { categoria } : {}), ...(z >= 2 && a >= 1 && a <= z ? { parcelaAtual: a, parcelasTotal: z } : {}) };
}

/** Um pedaço do arquivo já lido: os lançamentos e os saldos que ele mostra. */
export interface PedacoLido {
  banco: string;
  lancs: LancLido[];
  inicial: number | null;
  final: { valor: number; data: string; fraco?: true } | null;
  meio: { d: string; v: number }[];
  de: string | null;
  ate: string | null;
  /** os dias em que um pedaço acaba e o outro começa (o saldo dali pode ser do meio do dia) */
  emendas?: string[];
}

const cent = (n: number) => Math.round(n * 100);
const comSinal = (l: { valor: number; entrada: boolean }) => (l.entrada ? cent(l.valor) : -cent(l.valor));

/** Quanto falta para a conta do pedaço fechar (saldo do começo + entradas - saídas = saldo do fim). Null: sem os dois saldos. */
export function diferencaDoPedaco(p: PedacoLido): number | null {
  if (p.inicial == null || !p.final || !p.lancs.length) return null;
  const ate = p.final.data;
  return (cent(p.final.valor) - cent(p.inicial) - p.lancs.filter((l) => l.data <= ate).reduce((s, l) => s + comSinal(l), 0)) / 100;
}

/** Os pedaços de um arquivo grande, em ordem, num só. O que ficou repetido na emenda (a página lida duas vezes) sai. */
export function juntarPedacos(ps: PedacoLido[]): PedacoLido {
  const out: PedacoLido = { ...ps[0], lancs: [...ps[0].lancs], meio: [...ps[0].meio] };
  for (const p of ps.slice(1)) {
    const igual = (a: LancLido, b: LancLido) => a.data === b.data && comSinal(a) === comSinal(b);
    let rep = 0;
    // a maior sequência que fecha um pedaço e abre o outro
    for (let n = Math.min(out.lancs.length, p.lancs.length, 80); n >= 1 && !rep; n--) {
      const fim = out.lancs.slice(-n);
      if (fim.every((l, i) => igual(l, p.lancs[i]))) rep = n;
    }
    // três ou mais seguidos iguais são a mesma página; um ou dois podem ser coincidência: só saem se a conta fechar sem eles
    if (rep && rep < 3) {
      const sem = diferencaDoPedaco({ ...out, lancs: [...out.lancs, ...p.lancs.slice(rep)], final: p.final });
      if (sem !== 0) rep = 0;
    }
    out.lancs.push(...p.lancs.slice(rep));
    out.banco ||= p.banco;
    out.meio.push(...p.meio);
    // o saldo no pé de um pedaço pode ser do meio do dia (a página virou): a conferência sabe que ali é uma emenda
    if (out.final) out.emendas = [...(out.emendas ?? []), out.final.data];
    if (p.final && (!out.final || p.final.data >= out.final.data)) out.final = p.final;
    if (p.ate && (!out.ate || p.ate > out.ate)) out.ate = p.ate;
    if (p.de && (!out.de || p.de < out.de)) out.de = p.de;
  }
  return out;
}

/** O extrato pronto para o app. */
export interface ExtratoMontado {
  grupos: GrupoExtrato[];
  lancamentos: LancamentoExtrato[];
  resumo: ParcelaRetrato[];
  banco: string | null;
  saldo: { valor: number; data: string } | null;
  /** para a história dos meses passados (um por trecho seguido do arquivo) */
  lidos: LidoDoArquivo[];
  /** os meses que o arquivo cobre (uma linha solta do mês vizinho não conta) */
  meses: string[];
  /** os valores das linhas que não entraram: a data não existe ou ainda não chegou, ou o valor não pode ser */
  fora?: number[];
}

const NATUREZA: Partial<Record<TipoDaLinha, string>> = { conta: "conta", assinatura: "assinatura", parcela: "parcela", fatura: "fatura_cartao", propria: "transferencia_propria", investimento: "investimento", salario: "salario", beneficio: "beneficio", ganho: "outro_ganho", pix: "outro" };
const TIPO_ANTIGO: Record<TipoDaLinha, string> = { compra: "compra", conta: "conta", assinatura: "conta", parcela: "conta", pix: "pix_pessoa", fatura: "fatura_cartao", propria: "transferencia_propria", investimento: "investimento", salario: "entrada", beneficio: "entrada", ganho: "entrada", estorno: "entrada" };
const TIPO_HIST: Record<TipoDaLinha, TipoHist> = { compra: "compra", conta: "conta", assinatura: "conta", parcela: "conta", pix: "pix", fatura: "fatura", propria: "proprio", investimento: "guardado", salario: "ganho", beneficio: "ganho", ganho: "ganho", estorno: "voltou" };

/** O estorno sempre diz que é estorno (é assim que o app o separa de um ganho). */
const nomeDoLanc = (l: LancLido) => (l.tipo === "estorno" && !VOLTOU.test(fold(l.nome)) ? `Estorno ${l.nome}` : l.nome).slice(0, 60);

export function montarExtrato(lidos: PedacoLido[], hoje: string): ExtratoMontado {
  // o extrato de qualquer ano entra (vai para o histórico, e não abre mês); a linha com a data ou o valor impossível sai, e é contada
  const fora: number[] = [], certa = (x: string | null) => (x ? dataDoBanco(x, hoje) : null);
  const trechos = lidos.map((t) => ({ ...t, de: certa(t.de), ate: certa(t.ate), lancs: t.lancs.flatMap((l) => { const data = certa(l.data); if (data && data <= addDays(hoje, 1) && valorCabe(l.valor)) return [{ ...l, data }]; fora.push(l.valor); return []; }) }));
  const todos = trechos.flatMap((t) => t.lancs);
  const mesHoje = monthKeyOf(hoje);
  const grupos = new Map<string, GrupoExtrato>();
  const resumo = new Map<string, ParcelaRetrato>();
  for (const l of [...todos].sort((a, b) => a.data.localeCompare(b.data))) {
    const natureza = NATUREZA[l.tipo];
    if (natureza) {
      const k = `${l.entrada ? "e" : "s"}|${natureza}|${fold(l.nome).trim()}`;
      const g = grupos.get(k) ?? { nome: l.nome, tipo: l.entrada ? ("entrada" as const) : ("saida" as const), natureza, ocorrencias: [] };
      g.ocorrencias.push({ data: l.data, valor: l.valor });
      if (l.parcelasTotal) { g.parcelaAtual = l.parcelaAtual; g.parcelasTotal = l.parcelasTotal; }
      grupos.set(k, g);
    }
    // o retrato: dinheiro que não saiu do bolso (entre contas, guardado) nem estorno entram na média
    if (l.tipo === "propria" || l.tipo === "investimento" || l.tipo === "estorno") continue;
    const classe = l.entrada ? ("entrada" as const) : l.tipo === "fatura" ? ("fatura_cartao" as const) : l.tipo === "pix" ? ("pix_pessoa" as const) : ("gasto" as const);
    const mes = l.data.slice(0, 7);
    const k = `${mes}|${classe}|${classe === "gasto" ? l.categoria ?? "" : ""}`;
    const p = resumo.get(k) ?? { mes, classe, ...(classe === "gasto" && l.categoria ? { categoria: l.categoria } : {}), valores: [] };
    p.valores.push(l.valor);
    resumo.set(k, p);
  }
  const deAgora = mesesDoExtrato(hoje);
  const lancamentos = todos.filter((l) => deAgora.includes(l.data.slice(0, 7)) && l.data <= hoje)
    .map((l) => ({ data: l.data, descricao: nomeDoLanc(l), valor: l.valor, entrada: l.entrada, tipo: TIPO_ANTIGO[l.tipo], ...(l.categoria ? { categoria: l.categoria } : {}) }));
  const finais = trechos.flatMap((t) => (t.final && t.final.data <= addDays(hoje, 1) ? [t.final] : [])).sort((a, b) => a.data.localeCompare(b.data));
  const saldo = finais[finais.length - 1];
  const banco = trechos.find((t) => t.banco.trim())?.banco.trim() ?? "";
  const n = new Map<string, number>();
  for (const l of todos) if (l.data.slice(0, 7) <= mesHoje) n.set(l.data.slice(0, 7), (n.get(l.data.slice(0, 7)) ?? 0) + 1);
  const maior = Math.max(0, ...n.values());
  const de = trechos.map((t) => t.de).filter((x): x is string => Boolean(x)).sort()[0] ?? null;
  const ate = trechos.map((t) => t.ate).filter((x): x is string => Boolean(x)).sort().pop() ?? null;
  // o mês conta quando tem 3 lançamentos ou mais, ou quando o período do arquivo o cobre inteiro (conta com pouco
  // movimento); o de agora, quando o extrato vem até estes dias
  const inteiro = (m: string) => Boolean(de && ate && de <= `${m}-01` && ate >= (m === mesHoje ? addDays(hoje, -3) : `${m}-28`));
  if (de && ate) for (let m = de.slice(0, 7); m <= ate.slice(0, 7) && m <= mesHoje && n.size < 40; m = addMonths(m, 1)) if (inteiro(m) && !n.has(m)) n.set(m, 0);
  return {
    grupos: [...grupos.values()],
    lancamentos,
    resumo: [...resumo.values()],
    banco: banco || null,
    saldo: saldo ? { valor: r2(saldo.valor), data: saldo.data > hoje ? hoje : saldo.data } : null,
    lidos: trechos.filter((t) => t.lancs.length || t.final).map((t) => ({
      banco,
      lancs: t.lancs.map((l) => ({ data: l.data, nome: l.nome, valor: l.valor, entrada: l.entrada, tipo: TIPO_HIST[l.tipo], ...(l.categoria ? { categoria: l.categoria } : {}) })),
      inicial: t.inicial != null && t.lancs.length ? { valor: t.inicial, data: addDays([t.de, ...t.lancs.map((l) => l.data)].filter((x): x is string => Boolean(x)).sort()[0], -1) } : null,
      final: t.final,
      meio: t.meio,
      de: t.de,
      ate: t.ate,
    })),
    meses: [...n].filter(([m, q]) => q >= 3 || (q > 0 && q === maior) || inteiro(m)).map(([m]) => m).sort(),
    fora,
  };
}

// ───────── o arquivo do banco (OFX, CSV, planilha) ─────────

const DA_NATUREZA: Record<string, TipoDaLinha> = { conta: "conta", assinatura: "assinatura", parcela: "parcela", fatura_cartao: "fatura", transferencia_propria: "propria", investimento: "investimento", salario: "salario", beneficio: "beneficio", outro_ganho: "ganho", pix_pessoa: "pix", compra: "compra", outro: "compra" };

/** Junta os valores do arquivo com o que cada nome é (do Claude ou, sem ele, das palavras do próprio extrato). */
export function pedacoDoArquivo(e: ExtratoDeArquivo, nomes: Map<string, NomeLido>, categoriaDe?: (nome: string) => string | undefined): PedacoLido {
  const lancs = e.linhas.map((l): LancLido => {
    const umaVez = l.entrada ? ganhoDeUmaVez(l.descricao) : null, n = umaVez === TREZE ? { nome: TREZE, natureza: "outro_ganho" } as NomeLido : (!umaVez && nomes.get(chaveDaLinha(l))) || nomeLocal(l.descricao, l.entrada);
    const devolveu = l.entrada && VOLTOU.test(fold(l.descricao));
    const tipo = tipoCerto(devolveu && !["propria", "investimento"].includes(DA_NATUREZA[n.natureza] ?? "") ? "estorno" : DA_NATUREZA[n.natureza] ?? (l.entrada ? "ganho" : "compra"), l.entrada);
    const categoria = categoriaDaLinha(tipo, n.categoria ?? categoriaDe?.(n.nome), n.nome);
    const par = l.descricao.match(/\b(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i);
    const [a, z] = tipo === "parcela" && par ? [Number(par[1]), Number(par[2])] : [n.parcelaAtual ?? 0, n.parcelasTotal ?? 0];
    return { data: l.data, nome: n.nome, valor: l.valor, entrada: l.entrada, tipo, ...(categoria ? { categoria } : {}), ...(z >= 2 && a >= 1 && a <= z ? { parcelaAtual: a, parcelasTotal: z } : {}) };
  });
  return { banco: e.banco ?? "", lancs, inicial: e.inicial?.valor ?? null, final: e.final, meio: e.meio, de: e.de, ate: e.ate };
}

/** O texto colado, pelo leitor próprio: cada ocorrência dos grupos é um lançamento. */
export function pedacoDosGrupos(grupos: GrupoExtrato[], saldo: { valor: number; data: string } | null, categoriaDe: (nome: string) => string | undefined): PedacoLido {
  const lancs = grupos.flatMap((g) => g.ocorrencias.map((o): LancLido => {
    const entrada = g.tipo === "entrada";
    const tipo = tipoCerto(entrada && VOLTOU.test(fold(g.nome)) ? "estorno" : DA_NATUREZA[g.natureza] ?? (entrada ? "ganho" : "compra"), entrada);
    const categoria = categoriaDaLinha(tipo, categoriaDe(g.nome), g.nome);
    return { data: o.data, nome: g.nome, valor: o.valor, entrada, tipo, ...(categoria ? { categoria } : {}) };
  })).sort((a, b) => a.data.localeCompare(b.data));
  return { banco: "", lancs, inicial: null, final: saldo, meio: [], de: null, ate: null };
}
