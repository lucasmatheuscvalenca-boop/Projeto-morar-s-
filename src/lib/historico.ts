// Os meses de antes do app, montados pelos extratos: cada mês com tudo que entrou e saiu, separado por banco e
// conferido com o saldo que o próprio extrato mostra. Eles não entram no livre, no saldo nem na meta do mês de hoje:
// são a história da pessoa. Ela escolhe se quer ver todos ou só a média (`mesesAntigos`).
//
// Regras para tudo bater:
// - o mesmo arquivo mandado duas vezes, ou dois que cobrem os mesmos dias, não soma em dobro (vale o maior número de
//   lançamentos iguais no mesmo dia, nunca a soma dos dois);
// - dinheiro entre as contas da própria pessoa, aplicação e resgate não é ganho nem gasto, mas mexe no saldo;
// - estorno desconta do que saiu, não vira ganho;
// - saldo do começo + tudo que entrou - tudo que saiu tem que dar o saldo do fim. Quando não dá, o app diz quanto falta.
import { CATEGORIAS } from "./categorias";
import { addDays, addMonths, monthDiff, monthName } from "./dates";
import { VOLTOU } from "./extrato";
import { r2 } from "./money";
import { cortar, fold } from "./text";

/** O que o lançamento é, para a conta do mês. */
export type TipoHist = "ganho" | "voltou" | "compra" | "conta" | "pix" | "fatura" | "proprio" | "guardado";
/** Um lançamento de um mês passado, já aberto. `valor` é positivo; `entrada` diz o sinal. */
export interface LancHist {
  banco: string;
  data: string;
  nome: string;
  valor: number;
  entrada: boolean;
  tipo: TipoHist;
  categoria?: string;
}
/** O saldo da conta no fim de um dia. `fraco`: o número do OFX, que alguns bancos trazem errado (não serve para acusar diferença). */
export interface SaldoDoDia { d: string; v: number; fraco?: true }
export interface HistoricoGuardado {
  /** "banco|AAAA-MM": os lançamentos do mês, um por linha ("dia|centavos|tipo|categoria|nome") */
  meses: Record<string, string[]>;
  /** por banco: os saldos que os extratos mostram */
  saldos: Record<string, SaldoDoDia[]>;
  /** por banco: os dias que os extratos cobrem ([de, até]) */
  periodos: Record<string, [string, string][]>;
  /** o nome de cada banco como a pessoa vê ("itau" → "Itaú") */
  nomes?: Record<string, string>;
  /** o que a pessoa corrigiu ("isto não é ganho"): vale para o mesmo nome em todos os meses */
  regras?: Record<string, TipoHist>;
  atualizadoEm: string;
}
/** O que um arquivo trouxe. */
export interface LidoDoArquivo {
  banco: string;
  lancs: Omit<LancHist, "banco">[];
  /** o saldo de antes do primeiro lançamento e o dia dele */
  inicial?: { valor: number; data: string } | null;
  final?: { valor: number; data: string; fraco?: true } | null;
  /** saldos do meio do arquivo (fim de cada mês) */
  meio?: SaldoDoDia[];
  de?: string | null;
  ate?: string | null;
}

const LETRA: Record<TipoHist, string> = { ganho: "g", voltou: "v", compra: "c", conta: "t", pix: "p", fatura: "f", proprio: "o", guardado: "i" };
const TIPO = Object.fromEntries(Object.entries(LETRA).map(([t, l]) => [l, t])) as Record<string, TipoHist>;
/** Entrada que é ganho de verdade, saída que é gasto de verdade: o resto só mexe no saldo. */
const SAIDA_DE_VERDADE = new Set<TipoHist>(["compra", "conta", "pix", "fatura"]);
const MAX_MESES = 24;
const MAX_POR_MES = 700;
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const cent = (v: number) => Math.round(v * 100);
const comSinal = (l: { valor: number; entrada: boolean }) => (l.entrada ? cent(l.valor) : -cent(l.valor));
const chaveBanco = (b: string) => fold(b).trim();
const fimDoMes = (mes: string) => addDays(`${addMonths(mes, 1)}-01`, -1);

/** O tipo do leitor (Claude ou leitor próprio) no nosso. */
export function tipoDoLido(l: { tipo?: string; entrada: boolean; descricao: string }): TipoHist {
  if (l.tipo === "transferencia_propria") return "proprio";
  if (l.tipo === "investimento") return "guardado";
  if (l.entrada) return VOLTOU.test(fold(l.descricao)) || l.tipo === "compra" || l.tipo === "fatura_cartao" ? "voltou" : "ganho";
  if (l.tipo === "fatura_cartao") return "fatura";
  if (l.tipo === "pix_pessoa") return "pix";
  return l.tipo === "conta" ? "conta" : "compra";
}

const gravar = (l: Omit<LancHist, "banco">) => `${Number(l.data.slice(8, 10))}|${comSinal(l)}|${LETRA[l.tipo]}|${(l.categoria ?? "").replace(/[|\n]/g, " ")}|${cortar(l.nome.replace(/[|\s]+/g, " ").trim(), 48)}`;
function abrir(linha: string, banco: string, mes: string): LancHist | null {
  const [dia, c, t, cat, ...resto] = linha.split("|");
  const v = Number(c);
  if (!Number.isFinite(v) || !v || !TIPO[t]) return null;
  return { banco, data: `${mes}-${dia.padStart(2, "0")}`, nome: resto.join(" ") || "Sem nome", valor: Math.abs(v) / 100, entrada: v > 0, tipo: TIPO[t], ...(cat ? { categoria: cat } : {}) };
}

// ───────── o nome de quem pagou ou recebeu ─────────

const ENFEITE = /\b(?:pix|ted|doc|tef|transferencias?|recebid[oa]s?|enviad[oa]s?|pelo|pela|de|do|da|dos|das|para|por|via|credito|debito|em conta|conta|pagamento|recebimento|deposito|ltda|me|mei|eireli|epp|s a|sa|cpf|cnpj)\b/g;
/** O nome sem enfeite, para "PIX RECEBIDO MARCELO SOUZA" e "Marcelo Souza" serem a mesma fonte. */
export function chaveDoNome(nome: string): string {
  const base = fold(nome).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const limpo = base.replace(ENFEITE, " ").replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
  return limpo || base;
}
const regraDe = (l: Pick<LancHist, "nome" | "entrada">) => `${l.entrada ? "e" : "s"}|${chaveDoNome(l.nome)}`;

// ───────── guardar ─────────

const vazio = (agora: string): HistoricoGuardado => ({ meses: {}, saldos: {}, periodos: {}, atualizadoEm: agora });

/** Quanto de um conjunto está no outro (0 a 1), pelo dia e pelo valor. */
function iguais(a: string[], b: string[]): number {
  const conta = new Map<string, number>();
  for (const l of a) { const k = l.split("|").slice(0, 2).join("|"); conta.set(k, (conta.get(k) ?? 0) + 1); }
  let n = 0;
  for (const l of b) { const k = l.split("|").slice(0, 2).join("|"); const q = conta.get(k) ?? 0; if (q > 0) { n++; conta.set(k, q - 1); } }
  return Math.min(a.length, b.length) ? n / Math.min(a.length, b.length) : 0;
}

/** Junta os lançamentos do mesmo banco e mês: os iguais (mesmo dia e valor) valem uma vez, os que faltavam entram. */
function juntar(atual: string[], novos: string[]): string[] {
  const chave = (l: string) => l.split("|").slice(0, 2).join("|");
  const nome = (l: string) => chaveDoNome(l.split("|").slice(4).join(" "));
  const out = [...atual];
  const usados = new Set<number>();
  const sobra: string[] = [];
  // primeiro os que têm o mesmo nome; depois, só o dia e o valor (a leitura pode dar outro nome ao mesmo lançamento)
  const casar = (l: string, comNome: boolean) => {
    const i = atual.findIndex((x, n) => !usados.has(n) && chave(x) === chave(l) && (!comNome || nome(x) === nome(l)));
    if (i >= 0) usados.add(i);
    return i >= 0;
  };
  for (const l of novos) if (!casar(l, true)) sobra.push(l);
  for (const l of sobra) if (!casar(l, false)) out.push(l);
  return out.sort((a, b) => Number(a.split("|")[0]) - Number(b.split("|")[0])).slice(0, MAX_POR_MES);
}

/** Junta períodos que se encostam: [1/1 a 31/1] e [1/2 a 28/2] viram um só. */
function juntarPeriodos(ps: [string, string][]): [string, string][] {
  const out: [string, string][] = [];
  for (const [a, b] of [...ps].filter(([a, b]) => a <= b).sort((x, y) => x[0].localeCompare(y[0]))) {
    const u = out[out.length - 1];
    if (u && a <= addDays(u[1], 1)) { if (b > u[1]) u[1] = b; }
    else out.push([a, b]);
  }
  return out;
}

/**
 * Guarda o que um arquivo trouxe dos meses antes de `limite` (AAAA-MM: o primeiro mês que já é do app). Devolve o
 * histórico novo e os meses que este arquivo mexeu.
 */
export function guardarNoHistorico(atual: HistoricoGuardado | undefined, lido: LidoDoArquivo, limite: string, agora: string): { h: HistoricoGuardado; meses: string[]; banco: string } {
  const h: HistoricoGuardado = atual ? { ...atual, meses: { ...atual.meses }, saldos: { ...atual.saldos }, periodos: { ...atual.periodos }, atualizadoEm: agora } : vazio(agora);
  const lancs = lido.lancs.filter((l) => DATA.test(l.data) && Number.isFinite(l.valor) && l.valor > 0.004);
  const datas = lancs.map((l) => l.data).sort();
  const de = lido.de && DATA.test(lido.de) ? (datas[0] && datas[0] < lido.de ? datas[0] : lido.de) : datas[0] ?? null;
  const ate = lido.ate && DATA.test(lido.ate) ? (datas.length && datas[datas.length - 1] > lido.ate ? datas[datas.length - 1] : lido.ate) : datas[datas.length - 1] ?? null;
  const porMes = new Map<string, string[]>();
  for (const l of lancs) {
    const mes = l.data.slice(0, 7);
    if (mes >= limite) continue;
    porMes.set(mes, [...(porMes.get(mes) ?? []), gravar(l)]);
  }
  // o arquivo que não diz o banco: se é quase igual a um mês que já está aqui, é o mesmo banco
  let banco = lido.banco.trim();
  if (porMes.size) {
    const parecido = Object.keys(h.meses).find((k) => {
      const [b, mes] = k.split("|");
      const novos = porMes.get(mes);
      return novos && novos.length >= 3 && (!banco || !b) && b !== chaveBanco(banco) && iguais(h.meses[k], novos) >= 0.6;
    });
    if (parecido) {
      const velho = parecido.split("|")[0];
      if (!banco) banco = nomeGuardado(h, velho);
      else {
        // o que estava sem nome ganha o nome do banco
        for (const k of Object.keys(h.meses)) if (k.startsWith(`${velho}|`)) { const n = `${chaveBanco(banco)}|${k.split("|")[1]}`; h.meses[n] = juntar(h.meses[n] ?? [], h.meses[k]); delete h.meses[k]; }
        for (const m of ["saldos", "periodos"] as const) if (h[m][velho]) { (h[m] as Record<string, unknown[]>)[chaveBanco(banco)] = [...((h[m] as Record<string, unknown[]>)[chaveBanco(banco)] ?? []), ...h[m][velho]]; delete h[m][velho]; }
      }
    }
  }
  const b = chaveBanco(banco);
  for (const [mes, novos] of porMes) h.meses[`${b}|${mes}`] = juntar(h.meses[`${b}|${mes}`] ?? [], novos);

  // os saldos: o do meio e o do fim que caem no mês que já é do app voltam para o último dia de antes dele
  const teto = addDays(`${limite}-01`, -1);
  const depois = (d: string) => lancs.filter((l) => l.data > teto && l.data <= d).reduce((s, l) => s + comSinal(l), 0);
  const novos: SaldoDoDia[] = [];
  const pondera = (x: { d: string; v: number; fraco?: true }) => {
    if (!DATA.test(x.d) || !Number.isFinite(x.v)) return;
    if (x.d <= teto) novos.push({ d: x.d, v: r2(x.v), ...(x.fraco ? { fraco: true as const } : {}) });
    else if (de && de <= addDays(teto, 1)) novos.push({ d: teto, v: r2((cent(x.v) - depois(x.d)) / 100), ...(x.fraco ? { fraco: true as const } : {}) });
  };
  if (lido.inicial) {
    // o saldo de antes: fim do dia anterior ao primeiro lançamento (ou ao começo do período)
    const antes = de ? addDays(de, -1) : lido.inicial.data;
    pondera({ d: DATA.test(lido.inicial.data) && lido.inicial.data < antes ? lido.inicial.data : antes, v: lido.inicial.valor });
  }
  for (const m of lido.meio ?? []) pondera(m);
  if (lido.final) pondera({ d: lido.final.data && ate && lido.final.data < (datas[datas.length - 1] ?? "") ? ate : lido.final.data, v: lido.final.valor, fraco: lido.final.fraco });
  if (novos.length) {
    const dias = new Set(novos.map((x) => x.d));
    const [a, z] = [novos.map((x) => x.d).sort()[0], [...dias].sort().pop()!];
    // os saldos velhos de dentro do que este arquivo cobre saem: ele traz os dele
    const ficam = (h.saldos[b] ?? []).filter((x) => !dias.has(x.d) && (x.d < a || x.d > z || !x.fraco));
    const unicos = [...new Map([...ficam, ...novos.filter((x) => x.fraco), ...novos.filter((x) => !x.fraco)].map((x) => [x.d, x])).values()];
    h.saldos[b] = unicos.sort((x, y) => x.d.localeCompare(y.d)).slice(-80);
  }
  if (de && de <= teto) h.periodos[b] = juntarPeriodos([...(h.periodos[b] ?? []), [de, ate && ate < teto ? ate : teto]]);
  if (banco) h.nomes = { ...(h.nomes ?? {}), [b]: banco };

  // só os 24 meses mais novos
  const meses = [...new Set(Object.keys(h.meses).map((k) => k.split("|")[1]))].sort().slice(-MAX_MESES);
  for (const k of Object.keys(h.meses)) if (!meses.includes(k.split("|")[1])) delete h.meses[k];
  return { h, meses: [...porMes.keys()].sort(), banco };
}

/** O nome do banco como a pessoa vê. */
const nomeGuardado = (h: HistoricoGuardado, chave: string) => h.nomes?.[chave] ?? (chave ? chave.replace(/\b\w/g, (c) => c.toUpperCase()) : "");

// ───────── ler ─────────

/** Todos os lançamentos guardados, com as correções da pessoa e o dinheiro entre as contas dela já separado. */
export function lancamentosDoHistorico(h: HistoricoGuardado | undefined): LancHist[] {
  if (!h) return [];
  const out: LancHist[] = [];
  for (const [k, linhas] of Object.entries(h.meses)) {
    const [b, mes] = k.split("|");
    for (const l of linhas) { const x = abrir(l, nomeGuardado(h, b), mes); if (x) out.push(x); }
  }
  out.sort((a, b) => a.data.localeCompare(b.data));
  // saiu de um banco e entrou em outro, o mesmo valor, até 1 dia depois, e um dos lados já diz que é da própria pessoa
  // (ou os dois trazem o mesmo nome): é o mesmo dinheiro andando
  if (new Set(out.map((x) => x.banco)).size > 1) {
    const entradas = out.filter((x) => x.entrada && (x.tipo === "ganho" || x.tipo === "proprio"));
    const usadas = new Set<LancHist>();
    for (const s of out) {
      if (s.entrada || !["pix", "proprio", "compra", "conta"].includes(s.tipo)) continue;
      const par = entradas.find((e) => !usadas.has(e) && e.banco !== s.banco && cent(e.valor) === cent(s.valor) && e.data >= s.data && e.data <= addDays(s.data, 1) &&
        (e.tipo === "proprio" || s.tipo === "proprio" || (chaveDoNome(e.nome).length >= 5 && chaveDoNome(e.nome) === chaveDoNome(s.nome))));
      if (!par) continue;
      usadas.add(par);
      par.tipo = s.tipo = "proprio";
    }
  }
  if (h.regras) for (const x of out) { const t = h.regras[regraDe(x)]; if (t) x.tipo = t; }
  return out;
}

/** Os meses que o histórico tem (AAAA-MM), em ordem. */
export const mesesDoHistorico = (h: HistoricoGuardado | undefined): string[] => [...new Set(Object.keys(h?.meses ?? {}).filter((k) => h!.meses[k].length).map((k) => k.split("|")[1]))].sort();

export interface Fonte {
  nome: string;
  /** a regra que uma correção grava */
  chave: string;
  total: number;
  itens: LancHist[];
}
/** A conferência de um banco num mês. */
export interface Conferencia {
  banco: string;
  /** saldo no começo e no fim do mês (null: o extrato não mostra) */
  ini: number | null;
  fim: number | null;
  /** bate: a conta fecha; falta: não fecha (`dif`); parte: faltam dias do mês; sem: o extrato não mostra saldo para conferir */
  estado: "bate" | "falta" | "parte" | "sem";
  /** o que o banco tem a mais (positivo) ou a menos do que os lançamentos explicam */
  dif: number;
}

/** Os dias do mês que os extratos deste banco cobrem de ponta a ponta? */
function cobre(h: HistoricoGuardado, b: string, de: string, ate: string): boolean {
  return (h.periodos[b] ?? []).some(([a, z]) => a <= de && z >= ate);
}

function conferir(h: HistoricoGuardado, b: string, mes: string): Conferencia {
  const banco = nomeGuardado(h, b);
  const soma = (de: string, ate: string) => {
    let t = 0;
    for (const [k, linhas] of Object.entries(h.meses)) {
      const [kb, m] = k.split("|");
      if (kb !== b || m < de.slice(0, 7) || m > ate.slice(0, 7)) continue;
      for (const l of linhas) { const [dia, c] = l.split("|"); const data = `${m}-${dia.padStart(2, "0")}`; if (data >= de && data <= ate) t += Number(c); }
    }
    return t;
  };
  const vespera = addDays(`${mes}-01`, -1);
  const ultimo = fimDoMes(mes);
  const xs = h.saldos[b] ?? [];
  const dias = (h.meses[`${b}|${mes}`] ?? []).map((l) => Number(l.split("|")[0]));
  const primeiroLanc = dias.length ? `${mes}-${String(Math.min(...dias)).padStart(2, "0")}` : ultimo;
  const ultimoLanc = dias.length ? `${mes}-${String(Math.max(...dias)).padStart(2, "0")}` : vespera;
  // o saldo de antes: o mais novo até a véspera (ou, no primeiro mês, o de antes do primeiro lançamento); e se entre ele e o
  // mês faltam dias (o extrato de fevereiro ainda não chegou), vale o que o próprio extrato do mês mostra
  const deFora = [...xs].reverse().find((x) => x.d <= vespera), noComeco = xs.find((x) => x.d > vespera && x.d < primeiroLanc);
  const antes = deFora && (!noComeco || deFora.d === vespera || cobre(h, b, addDays(deFora.d, 1), vespera)) ? deFora : noComeco;
  // o saldo de depois: o primeiro do fim do mês em diante (ou o de depois do último lançamento dele), com a mesma regra
  const adiante = xs.find((x) => x.d >= ultimo), noFim = [...xs].reverse().find((x) => x.d >= ultimoLanc && x.d < ultimo && x.d.slice(0, 7) === mes);
  const depois = adiante && (!noFim || adiante.d === ultimo || cobre(h, b, addDays(ultimo, 1), adiante.d)) ? adiante : noFim;
  const ini = antes ? r2(antes.v + (antes.d < vespera ? soma(addDays(antes.d, 1), vespera) : 0) / 100) : null;
  const fim = depois ? r2(depois.v - (depois.d > ultimo ? soma(addDays(ultimo, 1), depois.d) : 0) / 100) : null;
  if (!antes || !depois || depois.d <= antes.d) return { banco, ini: antes === depois ? null : ini, fim, estado: "sem", dif: 0 };
  const dif = cent(depois.v) - cent(antes.v) - soma(addDays(antes.d, 1), depois.d);
  if (dif === 0) return { banco, ini, fim, estado: "bate", dif: 0 };
  // entre um saldo e outro há dias sem extrato: a diferença é o que falta mandar, não um erro
  if (!cobre(h, b, addDays(antes.d, 1), depois.d)) return { banco, ini: antes.d < vespera ? null : ini, fim: depois.d > ultimo ? null : fim, estado: "parte", dif: 0 };
  if (antes.fraco || depois.fraco) return { banco, ini: null, fim: null, estado: "sem", dif: 0 };
  return { banco, ini, fim, estado: "falta", dif: dif / 100 };
}

export interface MesPassado {
  mes: string;
  entrou: number;
  saiu: number;
  sobrou: number;
  /** quantos lançamentos */
  n: number;
  /** de onde veio, da maior fonte para a menor */
  fontes: Fonte[];
  /** para onde foi, por categoria */
  cats: Fonte[];
  /** o que mexeu no saldo mas não é ganho nem gasto: entre contas da pessoa, guardado e resgatado */
  fora: Fonte[];
  /** a soma do que ficou de fora, com sinal */
  foraTotal: number;
  bancos: Conferencia[];
  /** o resumo da conferência do mês inteiro */
  estado: Conferencia["estado"];
}

/** Junta nomes que são a mesma fonte: igual, ou um é o começo do outro com 2 palavras ou mais ("Maria Lima" e "Maria Lima Souza"). */
function porNome(ls: LancHist[]): Fonte[] {
  const m = new Map<string, Fonte>();
  for (const l of [...ls].sort((a, b) => chaveDoNome(a.nome).length - chaveDoNome(b.nome).length)) {
    const k = chaveDoNome(l.nome);
    const id = m.has(k) ? k : [...m.keys()].find((x) => x.split(" ").length >= 2 && k.startsWith(`${x} `)) ?? k;
    const f = m.get(id) ?? { nome: l.nome, chave: regraDe(l), total: 0, itens: [] };
    f.total = r2(f.total + (l.entrada ? l.valor : -l.valor));
    f.itens.push(l);
    m.set(id, f);
  }
  for (const f of m.values()) f.itens.sort((a, b) => a.data.localeCompare(b.data));
  return [...m.values()].map((f) => ({ ...f, total: Math.abs(f.total) })).sort((a, b) => b.total - a.total);
}

export const CAT_DA_FATURA = "Fatura do cartão";
export const CAT_DO_PIX = "Pix para pessoas";
export const CAT_VOLTOU = "Estornos (voltou)";
/** A categoria com que o gasto aparece. */
const catDe = (l: LancHist) => (l.tipo === "fatura" ? CAT_DA_FATURA : l.tipo === "pix" ? CAT_DO_PIX : l.categoria && (CATEGORIAS as readonly string[]).includes(l.categoria) ? l.categoria : l.categoria?.trim() || "Outros");

const ORDEM: Conferencia["estado"][] = ["falta", "parte", "sem", "bate"];

/** Um mês passado inteiro, pronto para a tela. Null quando nenhum extrato mostra esse mês. */
export function mesPassado(h: HistoricoGuardado | undefined, mes: string, todos: LancHist[] = lancamentosDoHistorico(h)): MesPassado | null {
  if (!h) return null;
  const ls = todos.filter((l) => l.data.startsWith(mes));
  if (!ls.length) return null;
  const soma = (xs: LancHist[]) => r2(xs.reduce((s, l) => s + l.valor, 0));
  const ganhos = ls.filter((l) => l.entrada && l.tipo === "ganho");
  const gastos = ls.filter((l) => !l.entrada && SAIDA_DE_VERDADE.has(l.tipo));
  const voltou = ls.filter((l) => l.entrada && !["ganho", "proprio", "guardado"].includes(l.tipo));
  const fora = ls.filter((l) => !ganhos.includes(l) && !gastos.includes(l) && !voltou.includes(l));
  const porCat = new Map<string, Fonte>();
  for (const l of gastos) {
    const c = catDe(l);
    const f = porCat.get(c) ?? { nome: c, chave: c, total: 0, itens: [] };
    f.total = r2(f.total + l.valor);
    f.itens.push(l);
    porCat.set(c, f);
  }
  const cats = [...porCat.values()].sort((a, b) => b.total - a.total);
  if (voltou.length) cats.push({ nome: CAT_VOLTOU, chave: CAT_VOLTOU, total: -soma(voltou), itens: voltou });
  const entrou = soma(ganhos);
  const saiu = r2(soma(gastos) - soma(voltou));
  const bancos = [...new Set(Object.keys(h.meses).filter((k) => k.endsWith(`|${mes}`) && h.meses[k].length).map((k) => k.split("|")[0]))].map((b) => conferir(h, b, mes)).sort((a, b) => a.banco.localeCompare(b.banco));
  return {
    mes, entrou, saiu, sobrou: r2(entrou - saiu), n: ls.length, fontes: porNome(ganhos), cats, fora: porNome(fora),
    foraTotal: r2(fora.reduce((s, l) => s + (l.entrada ? l.valor : -l.valor), 0)),
    bancos, estado: ORDEM.find((e) => bancos.some((x) => x.estado === e)) ?? "sem",
  };
}

export interface AnoPassado {
  meses: MesPassado[];
  /** meses do meio sem nenhum extrato */
  buracos: string[];
  entrou: number;
  saiu: number;
  sobrou: number;
  /** por mês, em média (só os meses com extrato) */
  mediaEntra: number;
  mediaSai: number;
  /** o mês em que mais entrou e o em que menos entrou (de 3 meses em diante) */
  melhor: MesPassado | null;
  pior: MesPassado | null;
  /** cada fonte de renda no período: quanto, em quantos meses e a média por mês em que apareceu */
  fontes: (Fonte & { meses: number; media: number })[];
  batem: number;
  faltam: MesPassado[];
}

/** Todos os meses passados juntos. Null sem nenhum. */
export function anoPassado(h: HistoricoGuardado | undefined): AnoPassado | null {
  const chaves = mesesDoHistorico(h);
  if (!h || !chaves.length) return null;
  const todos = lancamentosDoHistorico(h);
  const meses = chaves.flatMap((k) => mesPassado(h, k, todos) ?? []);
  if (!meses.length) return null;
  const buracos: string[] = [];
  for (let k = chaves[0]; k < chaves[chaves.length - 1]; k = addMonths(k, 1)) if (!chaves.includes(k)) buracos.push(k);
  const entrou = r2(meses.reduce((s, m) => s + m.entrou, 0));
  const saiu = r2(meses.reduce((s, m) => s + m.saiu, 0));
  const porEntrada = [...meses].sort((a, b) => b.entrou - a.entrou);
  const fontes = porNome(meses.flatMap((m) => m.fontes.flatMap((f) => f.itens))).map((f) => {
    const n = new Set(f.itens.map((i) => i.data.slice(0, 7))).size;
    return { ...f, meses: n, media: r2(f.total / n) };
  });
  return {
    meses, buracos, entrou, saiu, sobrou: r2(entrou - saiu), mediaEntra: r2(entrou / meses.length), mediaSai: r2(saiu / meses.length),
    melhor: meses.length >= 3 ? porEntrada[0] : null, pior: meses.length >= 3 ? porEntrada[porEntrada.length - 1] : null,
    fontes, batem: meses.filter((m) => m.estado === "bate").length, faltam: meses.filter((m) => m.estado === "falta"),
  };
}

/** O gasto de cada mês por categoria (para o "para onde vai" usar os mesmos números da tela do mês). */
export function catsDoHistorico(h: HistoricoGuardado | undefined): Record<string, Record<string, number>> {
  const todos = lancamentosDoHistorico(h);
  return Object.fromEntries(mesesDoHistorico(h).map((k) => {
    const m = mesPassado(h, k, todos);
    return [k, Object.fromEntries((m?.cats ?? []).filter((c) => c.total > 0.004).map((c) => [c.nome, c.total]))];
  }));
}

/** A pessoa corrigiu: este nome (nos dois sentidos possíveis, só o que ela tocou) passa a ser outra coisa em todos os meses. */
export function corrigirNoHistorico(h: HistoricoGuardado, chaves: string[], tipo: TipoHist | null): HistoricoGuardado {
  const regras = { ...(h.regras ?? {}) };
  for (const c of chaves.slice(0, 50)) {
    if (!/^[es]\|.{1,80}$/.test(c)) continue;
    if (tipo) regras[c] = tipo;
    else delete regras[c];
  }
  const { regras: _fora, ...resto } = h;
  return Object.keys(regras).length ? { ...resto, regras: Object.fromEntries(Object.entries(regras).slice(-200)) } : resto;
}
/** As chaves de correção de uma fonte (nomes parecidos somados numa linha só têm mais de uma). */
export const chavesDaFonte = (f: Pick<Fonte, "itens">): string[] => [...new Set(f.itens.map(regraDe))];

// ───────── em palavras ─────────

/** "*janeiro* a *dezembro*" quando são 4 ou mais seguidos; senão, um por um. O ano aparece quando não é o de hoje. */
export function mesesEmPalavras(meses: string[], hoje: string, negrito = true): string {
  const ms = [...new Set(meses)].sort();
  const ano = hoje.slice(0, 4);
  const n = (m: string) => { const t = monthName(m).toLowerCase(); return `${negrito ? `*${t}*` : t}${m.slice(0, 4) !== ano ? ` de ${m.slice(0, 4)}` : ""}`; };
  if (ms.length >= 4 && monthDiff(ms[0], ms[ms.length - 1]) === ms.length - 1) return `${n(ms[0])} a ${n(ms[ms.length - 1])}`;
  return ms.length > 1 ? `${ms.slice(0, -1).map(n).join(", ")} e ${n(ms[ms.length - 1])}` : ms[0] ? n(ms[0]) : "";
}
