// Mudar, dividir e apagar o que ela já gastou, dito de qualquer jeito: a parte P do plano (mudancas.ts). As regras são as mesmas: o cérebro
// só diz o quê; aqui o app lê, faz numa cópia, confere, grava tudo ou nada e escreve como era e como ficou. O que é só do gasto fica aqui:
// a compra no cartão (a fatura, as parcelas já pagas), o que veio do banco, o que saiu em dobro e o que ela dividiu com alguém.
import { categoriaDe, categoriaValida } from "./categorias";
import { cartoesDaPista, rotuloCartao } from "./cartoesVisual";
import { comAsFaturas, type FaturaMantida } from "./compraNaFatura";
import { contradiz } from "./contradiz";
import { addDays, addMonths, daysInMonth, isoDate, monthDiff, monthKeyOf, monthName, parseISO, weekday } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { livreDoMes } from "./diaADia";
import { refazSeparado } from "./donoConversa";
import { numerosFalados } from "./falado";
import { aindaVem, cartaoDaCompra, chaveFaturaPaga, computeAll, faturaDaCompra, faturasDoCartao, listaCartoes, NOME_FORMA, type Bill, type CartaoCfg, type Forma } from "./finance";
import { acharItem, nomeLimpo, numero, Recusa, type ItemDela } from "./itens";
import { money, parseValor, r2 } from "./money";
import { apelido, casa, comONome, comPonto, CONDICAO, DEIXA, ditosDe, eLista, emDuvida, executarPlano, FALTOU, fazerConta, foiDito, itensDoPlano, jaDisseIsso, maiuscula, mesDele, NAO_BATEU, oQueDisse, pedidoDoPlano, problemaDoPlano, TUDO, type Leitura, type Marcar, type Mudanca, type PedidoDePlano, type Plano, type PlanoEsperando, type Receber, type RespostaDoPlano } from "./mudancas";
import { asTrocadas, comoADividaAndou, dividasDela, doNome, ehDaDivida, nasDividas, problemaDasDividas, vistosDasDividas, type ItemDivida } from "./dividasPlano";
import { parseMessage, type Intent } from "./parser";
import { datasetOf, mesDoComeco, ops } from "./repo";
import { mesmoAssunto } from "./sobreMim";
import type { Doc, UndoOp } from "./store";
import { cortar, fold, tokens } from "./text";
import { TOTAL_DO_CADASTRO } from "./totalDaFatura";

/** Um gasto dela. A compra parcelada que mudou no meio do caminho é uma só: `antes` são as parcelas já pagas, que ficaram como eram. */
export interface Gasto extends ItemDela {
  tipo: "P"; id: number; mes: string; dia: number; data: string; b: Bill; antes: Bill[]; cat: string;
  /** parcelas ao todo, quantas já caíram em fatura paga, e quanto elas somam (só enquanto ainda falta alguma) */
  vezes: number; pagas: number; jaPago: number; /** parcelada, com todas as parcelas em fatura já paga */ quitada?: boolean;
  /** veio do extrato ou da fatura em arquivo: valor, dia e forma são do banco */
  doBanco?: "extrato" | "fatura";
}
export const ehDoGasto = (i: string): boolean => /^\s*P\s?\d/.test(i);

// ───────── a lista ─────────

const CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"], DEZ_DIAS = 10, MAX_GASTOS = 25, MAX_CITADOS = 15;
const vezesDe = (b: Bill) => (b.noCartao ? Math.max(1, Math.min(48, Math.round(b.parcelas ?? 1))) : 1);
const emDia = (data: string) => `${Number(data.slice(8))}/${Number(data.slice(5, 7))}`;
/** "cartão Nubank", "débito Inter", "dinheiro". Vazio: não foi dito. */
function comoPagou(b: Bill, cartoes: CartaoCfg[]): string {
  if (!b.noCartao) return b.forma && b.forma !== "credito" ? `${b.forma === "pix" ? "Pix" : NOME_FORMA[b.forma]}${b.banco ? ` ${b.banco}` : ""}` : b.banco ?? "";
  const c = cartoes.find((x) => x.id === cartaoDaCompra(b, cartoes));
  return c && c.nome !== "Cartão" ? `cartão ${rotuloCartao(c, cartoes)}` : "cartão";
}
/** Quantas das parcelas desta compra já caíram em fatura paga: até a última paga (a de antes de ela usar o app não tem marca, e também já foi). */
function quantasPagas(d: Doc, b: Bill, cartoes: CartaoCfg[]): number {
  const f = vezesDe(b) > 1 || b.parcelaDe ? faturaDaCompra(b, cartoes) : null, cart = f && cartaoDaCompra(b, cartoes);
  let n = 0;
  if (f && cart) for (let k = f.primeira, i = 1; k <= f.ultima; k = addMonths(k, 1), i++) if (d.faturasPagas[chaveFaturaPaga(k, cart)] || k < (mesDoComeco(d) ?? "")) n = i;
  return n;
}
/** Tudo que ela já gastou, do mais novo para o mais velho. As contas (contasPlano.ts), a fatura e o que é só de passagem não entram. */
export function gastosDela(d: Doc): Gasto[] {
  const cartoes = listaCartoes(d.settings), comecou = mesDoComeco(d), contas = new Set(d.recurring.map((r) => fold(r.conta).trim()));
  const todos = d.bills.filter((b) => !b.repasse && !b.ajusteFatura && !b.parteDe && !b.daSemana && !b.abateu && b.conta !== TOTAL_DO_CADASTRO && b.categoria !== "Fatura do cartão" && !b.conta.startsWith("Dívida: ")
    && (b.noCartao ? !aindaVem(b) : b.pago && b.tipo !== "Fixa" && !(b.previsto && contas.has(fold(b.conta).trim())) && !(comecou && b.month < comecou)));
  // as parcelas já pagas (um lançamento) e as que faltam (outro) são a mesma compra
  const antesDe = (b: Bill): Bill[] => {
    const a = !b.noCartao || (b.parcelaDe ?? 1) < 2 ? undefined : todos.find((x) => x !== b && x.noCartao && x.createdAt === b.createdAt && x.month === b.month && x.dia === b.dia && cartaoDaCompra(x, cartoes) === cartaoDaCompra(b, cartoes) && (x.parcelaDe ?? 1) + vezesDe(x) === b.parcelaDe && quantasPagas(d, x, cartoes) === vezesDe(x));
    return a ? [...antesDe(a), a] : [];
  };
  const com = todos.map((b) => ({ b, antes: antesDe(b) })), dentro = new Set(com.flatMap((x) => x.antes));
  return com.filter((x) => !dentro.has(x.b)).map(({ b, antes }): Gasto => {
    const n = vezesDe(b), ja = quantasPagas(d, b, cartoes), vezes = n + antes.reduce((s, x) => s + vezesDe(x), 0), base = Math.floor((b.valor / n) * 100) / 100, falta = ja < n, foi = r2(antes.reduce((s, x) => s + x.valor, 0));
    const pagas = falta ? vezes - n + ja : 0, jaPago = falta ? r2(foi + base * ja) : 0, total = r2(foi + b.valor), data = diaDoGasto(b), cat = categoriaDe(b, d.regrasCategoria), como = comoPagou(b, cartoes);
    const doBanco = b.origem === "extrato" || b.origem === "fatura" ? b.origem : undefined;
    return {
      codigo: `P${b.id}`, tipo: "P", id: b.id, nome: nomeLimpo(b.conta), mes: b.month, dia: Number(data.slice(8)), data, total, falta: 0, fixo: false, b, antes, cat, vezes, pagas, jaPago, ...(vezes > 1 && !falta ? { quitada: true } : {}), ...(doBanco ? { doBanco } : {}),
      marca: JSON.stringify([b.conta, b.month, b.dia, b.valor, cat, b.forma ?? null, b.banco ?? null, b.noCartao, b.cartaoId ?? null, b.parcelas ?? null, pagas, antes.map((x) => [x.id, x.valor])]),
      linha: [`${numero(total)}${vezes > 1 ? ` em ${vezes}x de ${numero(base)}${pagas ? `, ${pagas} já ${pagas > 1 ? "pagas" : "paga"}` : ""}` : ""}`, `${CURTOS[weekday(data)]} ${emDia(data)}`, cat, ...(como ? [como] : []), ...(doBanco ? [doBanco === "fatura" ? "veio da fatura do banco" : "veio do extrato"] : [])].join(" | "),
    };
  }).sort((x, y) => y.data.localeCompare(x.data) || y.id - x.id);
}

const DIAS_DA_SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"], MESES = Array.from({ length: 12 }, (_, m) => fold(monthName(`2026-${String(m + 1).padStart(2, "0")}`)));
/** O mês dito, sempre o último que já chegou. */
const mesPassado = (m: number, hoje: string) => { const k = `${hoje.slice(0, 4)}-${String(m).padStart(2, "0")}`; return k <= monthKeyOf(hoje) ? k : addMonths(k, -12); };
/** "Ontem", "sexta", "o fim de semana passado", "dia 5", "há 3 dias": os dias de que ela fala. O que já foi gasto está sempre para trás. */
export function diasDitos(texto: string, hoje: string): Set<string> {
  const f = fold(numerosFalados(texto)).replace(/\s+/g, " "), r = new Set<string>(), poe = (x: string) => { if (x <= hoje) r.add(x); }, hojeE = weekday(hoje);
  const noMes = (dia: number, k: string) => { const { y, m } = parseISO(`${k}-01`); if (dia >= 1 && dia <= daysInMonth(y, m)) poe(isoDate(y, m, dia)); };
  if (/\b(?:hoje|hj)\b/.test(f)) poe(hoje);
  for (const m of f.matchAll(/\b(ant(?:es)?[ei]? ?(?:de )?)?ont[ei][mn]\b/g)) poe(addDays(hoje, m[1] ? -2 : -1));
  for (const m of f.matchAll(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:[- ]feira)?( passad[oa]| retrasad[oa]| da (?:outra )?semana(?: passada)?)?(?! parcela)/g)) {
    const w = DIAS_DA_SEMANA.indexOf(m[1]), ultimo = addDays(hoje, -((hojeE - w + 7) % 7 || 7));
    poe(ultimo);
    if (w === hojeE && !m[2]) poe(hoje);
    if (m[2]) poe(addDays(ultimo, -7));
  }
  const semana = !DIAS_DA_SEMANA.some((x) => new RegExp(`\\b${x}s?\\b`).test(f)), segunda = addDays(hoje, -((hojeE + 6) % 7));
  if (/\b(?:fds|fi(?:m|nal|ns) de semana)\b/.test(f)) for (let k = /\bpassado\b/.test(f) ? 1 : 0; k <= 8; k++) { const x = addDays(hoje, -k); if ([0, 6].includes(weekday(x))) poe(x); }
  else if (semana && /\bsemana passada\b/.test(f)) for (let k = 1; k <= 8; k++) poe(addDays(segunda, -k));
  else if (semana && /\b(?:n?ess[ae]|n?est[ae]|da|na) semana\b/.test(f)) for (let x = addDays(segunda, -1); x <= hoje; x = addDays(x, 1)) poe(x);
  for (const m of f.matchAll(/\b(?:ha|faz|tem) (\d{1,2}) dias\b|\b(\d{1,2}) dias atras\b/g)) poe(addDays(hoje, -Number(m[1] ?? m[2])));
  for (const m of f.matchAll(/\bdias? (\d{1,2}(?:(?:,| e| ou)? (?:o )?(?:dia )?\d{1,2}\b(?![\d,.]*\d| ?(?:reais|x\b)))*)(?: de ([a-z]+))?/g)) for (const n of m[1].matchAll(/\d+/g)) {
    const dia = Number(n[0]), mes = MESES.indexOf(m[2] ?? "");
    noMes(dia, mes >= 0 ? mesPassado(mes + 1, hoje) : dia <= Number(hoje.slice(8)) ? monthKeyOf(hoje) : addMonths(monthKeyOf(hoje), -1));
  }
  for (const m of f.matchAll(/\b(\d{1,2})\/(\d{1,2})\b|\b(\d{1,2}) de ([a-z]+)\b/g)) { const mes = m[2] ? Number(m[2]) : MESES.indexOf(m[4]) + 1; if (mes >= 1 && mes <= 12) noMes(Number(m[1] ?? m[3]), mesPassado(mes, hoje)); }
  return r;
}
/** "Em novembro", "mês passado": o mês inteiro de que ela fala. */
function mesesDitos(texto: string, hoje: string): Set<string> {
  const f = fold(texto), r = new Set(MESES.flatMap((m, k) => (new RegExp(`\\b${m}\\b`).test(f) ? [mesPassado(k + 1, hoje)] : [])));
  if (/\bmes passado\b/.test(f)) r.add(addMonths(monthKeyOf(hoje), -1));
  return r;
}
const falou = (nome: string, ditas: string[]) => tokens(nome).some((t) => ditas.some((q) => casa(q, t) || apelido(q, t)));
/** Os que vão no pedido: os que ela citou (pelo nome, grupo, dia, mês ou valor) e os dos últimos dias. Só destes o cérebro sabe o código. */
export function gastosDaLista(d: Doc, hoje: string, texto: string, falas: string[] = []): { vao: Gasto[]; fora: number } {
  const todos = gastosDela(d), desde = addDays(hoje, -DEZ_DIAS), le = (t: string) => ({ ditas: tokens(t), numeros: oQueDisse(t, [], hoje).numeros.filter((n) => n > 31 || !Number.isInteger(n)), dias: diasDitos(t, hoje), meses: mesesDitos(t, hoje) }), agora = le(texto), antes = le(falas.slice(-2).join(" \n "));
  const cita = (g: Gasto, p: ReturnType<typeof le>) => falou(g.nome, p.ditas) || falou(g.cat, p.ditas) || p.numeros.some((n) => Math.abs(n - g.total) < 0.005) || p.dias.has(g.data) || p.meses.has(g.data.slice(0, 7));
  const citados = todos.filter((g) => cita(g, agora)).slice(0, MAX_CITADOS), novos = todos.filter((g) => g.data >= desde), velhos = todos.filter((g) => cita(g, antes));
  const vao = [...new Set([...citados, ...novos, ...velhos])].slice(0, MAX_GASTOS);
  return { vao: todos.filter((g) => vao.includes(g)), fora: todos.filter((g) => g.data >= `${monthKeyOf(hoje)}-01` && !vao.includes(g)).length };
}
export const linhasDosGastos = ({ vao, fora }: { vao: Gasto[]; fora: number }): string => [...vao.map((g) => `${g.codigo} ${g.nome} | ${g.linha}`), ...(fora ? [`e mais ${fora} gastos do mês fora da lista`] : [])].join("\n");

// ───────── ler ─────────

interface ParteDoGasto { valor: number; nome?: string; com?: string; /** a que é este gasto, com o nome que ela deu */ fica?: string }
interface Como { forma: Forma; cartao?: CartaoCfg; banco?: string; vezes?: number }
interface Mexe { g: Gasto; total?: number; nome?: string; data?: string; cat?: string; grupoNovo?: true; como?: Como; partes?: ParteDoGasto[]; sai?: "tudo" | "resto"; /** estava anotado em dobro: o que fica */ dobro?: Gasto; /** é inteiro de outra pessoa */ todo?: true }
interface Opcao { titulo: string; texto: string; linhas: Mudanca[]; qual?: { valor: number; dia: number } }
/** Sem esta resposta não dá nem para mostrar como ficaria. */
class Pergunta extends Error { constructor(readonly texto: string, readonly opcoes: Opcao[], readonly todas?: Mudanca[], readonly nao?: string) { super(texto); } }
interface Leu { l: Leitura; hoje: string; d: Doc; cartoes: CartaoCfg[]; gastos: Gasto[]; linhas: Mudanca[]; naoFiz: string[]; jaAssim: Gasto[]; p: PedidoDePlano }

const achar = (dito: string, gastos: Gasto[]): Gasto | null => { const n = Number(dito.match(/^\s*P\s?(\d+)/)?.[1]), g = gastos.find((x) => x.id === n || x.antes.some((b) => b.id === n)); return g ? acharItem(dito.replace(/^\s*P\s?\d+/, g.codigo), [g]) : null; };
const citar = (g: Gasto) => `${g.codigo} ${g.nome}`;
/** "de ontem", "de 5 de novembro" */
const quandoFoi = (data: string, hoje: string) => (data === hoje ? "de hoje" : data === addDays(hoje, -1) ? "de ontem" : `de ${diaDe(data, hoje)}`);
const diaDe = (data: string, hoje: string) => `${Number(data.slice(8))} de ${mesDele(data.slice(0, 7))}${data.slice(0, 4) !== hoje.slice(0, 4) && monthDiff(data.slice(0, 7), monthKeyOf(hoje)) > 11 ? ` de ${data.slice(0, 4)}` : ""}`;
const qualE = (g: Gasto, hoje: string) => `*${g.nome}* ${quandoFoi(g.data, hoje)}`;
/** A frase dela, com o "n" e o "num" escritos por inteiro. */
const comNaoInteiro = (f: string) => f.replace(/\b(?:n|num|nn|naum|nao)\b(?=[ ,])/g, "nao");
const EM_DOBRO = /\b(?:duas|dois|2|tres|3) vezes\b|\bem dobro\b|\bdobrad[oa]s?\b|\b(?:repeti|duplica)(?:d[oa]s?|u|ram|ou)\b|\bem duplicidade\b/;
const ANOTOU_ERRADO = /\b(?:anot|lanc|coloqu|bot|digit|registr|escrev)\w* (?:\w+ ){0,3}?(?:errad[oa]s?|engano|sem querer)\b|\bfoi (?:um )?engano\b|\b(?:nao|nunca|nem) (?:\w+ )?(?:comprei|foi (?:meu|minha|eu)|existe|gastei)\b/, DESISTIU = /\b(?:devolvi|cancel(?:ei|ou|aram)|desisti)\b/;

/** O total novo. Na parcelada, "130 a parcela" é das que faltam; as já pagas não mudam. */
function lerTotal(para: string, g: Gasto, x: Leu): number {
  const t = fold(para).replace(/\s+/g, " ").trim(), aoTodo = / (?:ao todo|no total)$/.test(t), limpo = t.replace(/ (?:ao todo|no total)$/, ""), faltam = g.vezes - g.pagas, atual = g.total / g.vezes, porParcela = (v: number) => r2(g.jaPago + v * faltam);
  const vezes = limpo.match(/^(\d{1,2}) ?[x*] ?([\d.,]+)$/);
  if (g.vezes > 1 && vezes && [g.vezes, faltam].includes(Number(vezes[1]))) return porParcela(fazerConta(vezes[2], atual, g, x.l));
  const v = fazerConta(limpo, g.total, g, x.l);
  if (g.vezes < 2 || aoTodo || /^[+-]|metade|dobro|\/|[x*]|\+/.test(limpo) || /\b(?:ao todo|no total|tudo|inteir[ao])\b/.test(x.l.dito.f)) return v;
  if (/\bparcelas?\b|\bpor mes\b|\b(?:cada|ao mes)\b/.test(x.l.dito.f)) return porParcela(v);
  // ("a mesa é 130", de 1.200 em 10x: é a parcela, ou a mesa inteira?)
  if (Math.abs(Math.log(v / atual)) < Math.abs(Math.log(v / g.total))) {
    const com = (novo: string) => x.linhas.map((m) => (m.para === para && m.campo === "valor" && m.itens.some((i) => achar(i, [g])) ? { ...m, para: novo } : m));
    throw new Pergunta(`${qualE(g, x.hoje)} é de ${money(g.total)}, em ${g.vezes}x de ${money(r2(atual))}. Os *${money(v)}* são o valor de cada parcela, ou da compra inteira?`, [{ titulo: "De cada parcela", texto: "de cada parcela", linhas: com(`${g.vezes}x${numero(v)}`) }, { titulo: "Da compra inteira", texto: "da compra inteira", linhas: com(`${numero(v)} ao todo`) }]);
  }
  return v;
}
/** O dia em que foi: ele já passou, e saiu do que ela disse. */
function lerDia(para: string, g: Gasto, x: Leu): string {
  const t = fold(para).trim(), passo = t.match(/^([+-]\d{1,3})$/), inteira = t.match(/^(20\d\d-\d\d)(?:-(\d\d))?$/), so = t.match(/^\d{1,2}$/), atual = monthKeyOf(x.hoje), ditos = diasDitos(x.p.texto, x.hoje);
  let data: string;
  if (passo) data = addDays(g.data, Number(passo[1]));
  else if (inteira) { const { y, m } = parseISO(`${inteira[1]}-01`), dia = Number(inteira[2] ?? Math.min(g.dia, daysInMonth(y, m))); if (m < 1 || m > 12 || dia < 1 || dia > daysInMonth(y, m)) throw new Recusa("esse dia não existe"); data = isoDate(y, m, dia); }
  else if (so) {
    const la = [...ditos].filter((k) => Number(k.slice(8)) === Number(t)).sort().pop(), no = (k: string) => `${k}-${t.padStart(2, "0")}`;
    data = la ?? (no(g.mes) <= x.hoje ? no(g.mes) : no(addMonths(atual, -1)));
    if (Number(t) < 1 || Number(t) > daysInMonth(Number(data.slice(0, 4)), Number(data.slice(5, 7)))) throw new Recusa("esse dia não existe");
  } else throw new Recusa(`"${nomeLimpo(para)}" não é uma data que eu entenda`, true);
  if (data > x.hoje) throw new Recusa(`${diaDe(data, x.hoje)} ainda não chegou, e *${g.nome}* já foi gasto`);
  const comecou = mesDoComeco(x.d);
  if (comecou && data.slice(0, 7) < comecou && (!g.b.noCartao || g.mes >= comecou)) throw new Recusa(`${diaDe(data, x.hoje)} é antes de você começar no app, e o que aconteceu antes não entra nas contas`);
  const passou = Math.round(Math.abs(Date.parse(data) - Date.parse(g.data)) / 86400_000), dito = ditos.has(data) || (foiDito(Number(data.slice(8)), x.l.dito, g) && (data.slice(0, 7) === g.mes || mesesDitos(x.p.texto, x.hoje).has(data.slice(0, 7)))) || (/\b(?:antes|depois)\b/.test(x.l.dito.f) && (passou === 1 || foiDito(passou, x.l.dito, g))) || (Number(data.slice(8)) === g.dia && mesesDitos(x.p.texto, x.hoje).has(data.slice(0, 7)));
  if (data !== g.data && !dito) x.l.duvidas.push({ texto: "O dia está certo?" });
  return data;
}
const PALAVRAS: [Forma, RegExp][] = [["debito", /\bdebito\b|\bdeb\b/], ["pix", /\bpix\b/], ["dinheiro", /\bdinheiro\b|\bespecie\b/], ["vr", /\bvr\b|\bvale\b|\bva\b/], ["boleto", /\bboleto\b/], ["credito", /\bcredito\b|\bcartao\b|\bcard\b|\bfatura\b/]];
/** "credito", "credito Inter", "credito 3x", "debito", "pix": como ela pagou de verdade. */
function lerForma(para: string, g: Gasto, m: Mudanca, x: Leu): Como {
  const t = fold(para).replace(/\s+/g, " ").trim(); let n = Number(t.match(/\b(\d{1,2}) ?(?:x\b|vezes)/)?.[1] ?? 0); const dita = PALAVRAS.find(([, re]) => re.test(t))?.[0], pista = PALAVRAS.reduce((s, [, re]) => s.replace(re, " "), t.replace(/\b(?:em )?\d{1,2} ?(?:x\b|vezes)/, " ")).replace(/\b(?:n[oa]|d[oae]|em|com|o|a)\b/g, " ").replace(/\s+/g, " ").trim();
  const forma = dita ?? (n || g.b.noCartao || !pista ? "credito" : g.b.forma && g.b.forma !== "credito" ? g.b.forma : "debito"), original = pista ? nomeLimpo(para.split(/\s+/).filter((w) => pista.split(" ").includes(fold(w))).join(" ")).replace(/^\p{Ll}/u, (q) => q.toUpperCase()) : "";
  if (!dita && !n && !pista) throw new Recusa(`"${nomeLimpo(para)}" não é um jeito de pagar que eu entenda`, true);
  if (n > 48) throw new Recusa("o máximo é 48 parcelas");
  if (n > 1 && n !== g.vezes && !foiDito(n, x.l.dito, g)) x.l.duvidas.push({ texto: "O número de parcelas está certo?" });
  // ela disse mesmo, e não o contrário? ("não foi no cartão, foi no débito")
  const f = comNaoInteiro(x.l.dito.f), re = PALAVRAS.find(([k]) => k === forma)![1].source, semOsNaos = f.replace(/\bnao (?:foi|paguei|passei|usei|comprei|gastei) (?:[oa]s? )?(?!pix|dinheiro|debito|credito|cartao)\w+ (?:n[oa]|em|com|de) (?:o |a )?(?:(?:meu )?cartao (?:d[eoa] )?)?[a-z]+/g, " ").replace(/\bnao (?:foi |era |e |passei |paguei |comprei |usei )?(?:n[oa]s? |em |com |de |d[oa] |o |a )?(?:cartao(?: d[eoa])? )?(?:de |d[oa] )?[a-z]+/g, " "), doApelido = () => { const la = pista ? cartoesDaPista(pista, x.cartoes) : []; return la.length === 1 && [...semOsNaos.replace(/\bcartao (?:d[eoa] )?(?=[a-z])/g, "").matchAll(/\b(?:n[oa]|pel[oa]|com o) ([a-z]{4,})/g)].some(([, q]) => { const c = cartoesDaPista(q, x.cartoes); return c.length === 1 && c[0] === la[0]; }); }, banco = pista && (pista.split(" ").some((q) => new RegExp(`\\b${q}\\b`).test(semOsNaos)) || doApelido());
  // (o botão que ela tocou também é dela)
  const tocou = x.p.sei ? fold(x.p.conversa.at(-1) ?? "").match(/^foi n[oa] .*/)?.[0] ?? "" : "", disse = (r: RegExp | string) => new RegExp(r).test(semOsNaos) || new RegExp(r).test(tocou);
  // "foi à vista, não parcelei": à vista no cartão, ou nem foi no cartão?
  if (g.vezes > 1 && n < 2 && /\ba vista\b/.test(f) && !pista && !PALAVRAS.some(([, r]) => disse(r))) {
    const com = (para: string) => x.linhas.map((y) => (y === m ? { ...y, para } : y));
    throw new Pergunta(`${qualE(g, x.hoje)} foi à vista no cartão ou no débito?`, [{ titulo: "No cartão", texto: "foi no cartão, à vista", linhas: com("credito 1x") }, { titulo: "No débito", texto: "foi no débito, à vista", linhas: com("debito") }]);
  }
  // ("não, foi 1x", "foi de uma vez só no cartão": o que estava em 3x passa a ser uma vez)
  const umaVez = forma === "credito" && n < 2 && g.vezes > 1 && x.linhas.length === 1 && UMA_VEZ.test(f);
  if (umaVez) n = 1;
  const semSinal = !disse(re) && !banco && !(forma === "credito" && n > 1 && foiDito(n, x.l.dito, g)) && !(umaVez && g.b.noCartao && !PALAVRAS.some(([k, r]) => k !== "credito" && disse(r))), foiMesmo = () => { if (semSinal) x.l.duvidas.push({ texto: `Foi ${NO[forma]} mesmo?` }); };
  if (forma !== "credito") { foiMesmo(); return { forma, ...(original ? { banco: original } : {}) }; }
  const { cartoes } = x, vezes = n || (g.b.noCartao ? g.vezes : 1), meu = cartoes.find((c) => g.b.noCartao && c.id === cartaoDaCompra(g.b, cartoes)), quais = pista ? cartoesDaPista(pista, cartoes) : [];
  if (!cartoes.length) { foiMesmo(); return { forma, vezes, ...(original ? { banco: original } : {}) }; }
  if (pista && !quais.length) throw new Recusa(`não achei o cartão ${original}. ${cartoes.length > 1 ? "Os seus são" : "O seu é"} ${eLista(cartoes.map((c) => `*${rotuloCartao(c, cartoes)}*`))}. Para cadastrar: *meu cartão ${original} fecha dia 20 e vence dia 27*`);
  const cartao = quais.length === 1 ? quais[0] : !quais.length ? meu ?? (cartoes.length === 1 ? cartoes[0] : undefined) : undefined;
  // o cartão que ela não disse (ou o outro, que ela disse) é pergunta. "Não foi no Nubank", com dois, é o que sobra
  const temNome = (c: CartaoCfg, t: string) => fold(c.nome ?? "").split(/\s+/).some((q) => q.length > 2 && new RegExp(`\\b${q}\\b`).test(t)), sobra = (o: CartaoCfg) => cartoes.length === 2 && o !== cartao && ((o === meu && /\boutro\b/.test(f)) || (temNome(o, f) && !temNome(o, semOsNaos)));
  if (cartao && pista && cartoes.length > 1 && !banco && !(umaVez && cartao === meu) && !cartoes.some(sobra) && !x.p.conversa.some((c) => temNome(cartao, fold(c)))) x.l.duvidas.push({ texto: `Foi no cartão *${rotuloCartao(cartao, cartoes)}* mesmo?` });
  else foiMesmo();
  if (cartao) return { forma, vezes, cartao };
  const deQuais = quais.length ? quais : cartoes, o = `${n > 1 ? ` ${n}x` : ""}`;
  throw new Pergunta(`*${eLista([...new Set(m.itens.map((i) => i.replace(/^\s*P\s?\d+\s*/, "")))])}* foi em qual cartão?`, deQuais.slice(0, 3).map((c) => ({ titulo: cortar(rotuloCartao(c, cartoes), 20), texto: `foi no ${rotuloCartao(c, cartoes)}`, linhas: x.linhas.map((y) => (y === m ? { ...y, para: `credito ${rotuloCartao(c, cartoes)}${o}` } : y)) })));
}
const UMA_VEZ = /\b(?:1 ?x|uma vez(?: so)?|(?:uma|1) parcela(?: so)?|parcela unica|a vista|sem parcelar|nao (?:foi )?parcel\w+|de uma vez)\b/;
const NO: Record<Forma, string> = { credito: "no cartão", debito: "no débito", pix: "no Pix", dinheiro: "em dinheiro", vr: "no VR", boleto: "no boleto" };
const JEITO_SO = /^(?:n[oa] |em |com |de )*(?:o |a )?(?:cartao|credito|debito|pix|dinheiro|especie|vr|vale|boleto)(?: d[eoa] \w+)?$/;
/** "Metade no cartão, metade no Pix": ainda não dá, e o jeito de fazer. */
function doisJeitos(g: Gasto, texto: string): string {
  const ditos = [...new Set([...fold(texto).matchAll(new RegExp(`\\b${JEITO}\\b`, "g"))].map(([q]) => ({ credito: "cartão", cartao: "cartão", debito: "débito", pix: "Pix", dinheiro: "dinheiro" })[q]!))], [um, outro] = ditos.length === 2 ? ditos : ["cartão", "Pix"], metade = r2(g.total / 2), como = (v: number, q: string) => `*${g.nome.toLowerCase()} ${numero(v)} ${q === "dinheiro" ? "em" : "no"} ${q.toLowerCase()}*`;
  return `dividir o mesmo gasto entre ${um} e ${outro} eu ainda não faço. Dá para tirar este e mandar os dois, cada um com o valor, assim: ${como(metade, um)} e ${como(r2(g.total - metade), outro)}`;
}
const JEITO = "(?:cartao|credito|debito|pix|dinheiro)", DOIS_JEITOS = new RegExp(`\\b(?:metade|parte|\\d[\\d.,]*|resto|pouco)\\b[^.;!?]*\\b${JEITO}\\b[^.;!?]*\\b(?:metade|parte|\\d[\\d.,]*|resto|pouco|outr[ao])\\b[^.;!?]*\\b${JEITO}\\b`);
const PARENTE = /^(?:maes?|irma(?:os|s|o)?|pais?|filh[oa]s?|menin[oa]s?|mulher|espos[oa]|marido|namorad[oa]|noiv[oa]|avos?|ti[oa]s?|prim[oa]s?|sogr[oa]s?|cunhad[oa]s?|sobrinh[oa]s?|net[oa]s?|amig[oa]s?|vizinh[oa]s?)$/;
/** Quem lê escreve "a irmã", "irmã" ou "Irmã" para a "minha irmã" dela: fica como ela disse, e o app fala "da sua irmã". Sem "minha" na frase, é "a irmã" ("da irmã"). Nome de gente vai sem o artigo. */
function comoElaChama(com: string, f: string): string {
  return eLista(com.split(/,\s*|\s+e\s+(?=\p{L})/u).map((q) => {
    const [, art, nome] = q.trim().match(/^(?:([ao]s?) )?(.+)$/i) ?? [], n = fold(nome ?? "").replace(/[^a-z ]/g, "").trim();
    if (!nome || !n || /^(?:minhas?|meus?|noss[ao]s?) /.test(n)) return nome ?? q;
    const dono = f.match(new RegExp(`\\b(minhas?|meus?|noss[ao]s?) ${n}\\b`))?.[1];
    if (dono) return `${dono} ${nome.toLowerCase()}`;
    if (!PARENTE.test(n) && !/^\p{Ll}/u.test(nome)) return nome;
    const artigo = art?.toLowerCase() ?? f.match(new RegExp(`\\b(?:(?:com|para|pra|e|foi|era) |d|pr)([ao]s?) ${n}\\b`))?.[1];
    return artigo ? `${artigo} ${PARENTE.test(n) ? nome.toLowerCase() : nome}` : nome;
  }));
}
/** "metade com Rui; resto", "1/4; resto com amigos", "80 Pão; resto": cada parte, quanto é, e de quem ou de quê. A que não diz é a dela. */
function lerPartes(para: string, g: Gasto, x: Leu): ParteDoGasto[] {
  const lidas = para.split(";").map((t) => t.trim()).filter(Boolean).map((t) => {
    const m = t.match(/^(?:o )?(metade|resto|\d{1,2}\/\d{1,2}|(?:r\$ ?)?\d[\d.,]*)(?: reais)?\s*(?:(com)\s+)?(.*)$/i);
    if (!m) throw new Recusa(`"${nomeLimpo(t)}" não é uma parte que eu entenda`, true);
    const rotulo = nomeLimpo(m[3]).replace(/^(?:de|do|da|para|pra)\s+/i, ""), q = fold(m[1]);
    return { q, ...(m[2] && rotulo ? { com: rotulo } : rotulo && fold(rotulo) !== fold(g.nome) ? { nome: rotulo.replace(/^\p{Ll}/u, (l) => l.toUpperCase()) } : {}) };
  });
  for (const y of lidas as { q: string; com?: string }[]) if (y.com) y.com = comoElaChama(y.com, x.l.dito.f);
  if (lidas.filter((y) => y.q === "resto").length > 1 || !lidas.length) throw new Recusa("faltou dizer quanto é cada parte", true);
  const f = x.l.dito.f, quanto = (q: string): number => {
    if (q === "metade") return r2(g.total / 2);
    const fr = q.match(/^(\d+)\/(\d+)$/);
    if (!fr) return fazerConta(q, g.total, g, x.l);
    const [a, b] = [Number(fr[1]), Number(fr[2])];
    if (!(a > 0 && b > a && b <= 12)) throw new Recusa("essa parte não dá", true);
    // "eu e mais 3", "com as duas": o número que ela disse é o dos outros
    if (!(b === 2 && /\b(?:metade|mei[oa]|rach\w*|divid\w*)\b/.test(f)) && !foiDito(b, x.l.dito, g) && !foiDito(b - 1, x.l.dito, g)) x.l.duvidas.push({ texto: "A divisão está certa?" });
    return r2((g.total * a) / b);
  };
  const outras = lidas.filter((y) => y.q !== "resto").reduce((s, y) => s + quanto(y.q), 0), partes: ParteDoGasto[] = lidas.map(({ q, ...y }) => ({ valor: q === "resto" ? r2(g.total - outras) : quanto(q), ...y }));
  if (partes.some((y) => JEITO_SO.test(fold(y.nome ?? "")))) throw new Recusa(doisJeitos(g, x.p.texto));
  // "30 de remédio e o resto maquiagem": as duas têm nome, e a primeira é este gasto. "Foi todo da minha mãe": nada é dela
  const soma = r2(partes.reduce((s, y) => s + y.valor, 0));
  if (partes.every((y) => y.com || y.nome) && Math.abs(soma - g.total) < 0.011) {
    const k = partes.findIndex((y) => y.nome);
    if (k >= 0) { const [{ valor, nome }] = partes.splice(k, 1); partes.unshift({ valor, fica: nome }); }
    else return partes;
  }
  const dela = partes.filter((y) => !y.com && !y.nome);
  // (os centavos da divisão ficam com a parte dela)
  if (!dela.length) partes.push({ valor: r2(g.total - partes.reduce((s, y) => s + y.valor, 0)) });
  else if (dela.length === 1) dela[0].valor = r2(g.total - partes.filter((y) => y !== dela[0]).reduce((s, y) => s + y.valor, 0));
  if (dela.length > 1) throw new Recusa("faltou dizer de quem ou de que é cada parte", true);
  if (partes.some((y) => !(y.valor > 0.004))) throw new Recusa(`as partes passam dos ${money(g.total)} de *${g.nome}*`);
  const ditas = tokens(`${x.p.texto} ${x.p.conversa.join(" ")}`);
  if (partes.some((y) => (y.nome ?? y.com ?? y.fica) && !tokens(y.nome ?? y.com ?? y.fica!).every((t) => ditas.some((q) => casa(q, t))) && !/^(?:amig[oa]s?|outr[oa]s?|galera|pessoal|colegas?)$/.test(fold(y.com ?? "")))) x.l.duvidas.push({ texto: "Dividi do jeito certo?" });
  return partes;
}

const PORQUE = { extrato: "veio do extrato", fatura: "veio da fatura do banco" };
/** Cada linha do plano, lida em valores certos. O que é do banco não muda, e ela fica sabendo por quê. */
function ler(x: Leu): Mexe[] {
  const mexe = new Map<string, Mexe>(), dela = (g: Gasto) => { const m = mexe.get(g.codigo) ?? { g }; mexe.set(g.codigo, m); return m; }, doBanco = new Map<Gasto, string[]>(), divide: (() => void)[] = [];
  for (const m of x.linhas) {
    if (!m.itens.length) throw new Recusa("faltou dizer em qual mexer", true);
    for (const dito of m.itens) {
      const g = achar(dito, x.gastos), para = m.para.trim();
      if (!g) throw new Recusa(`não achei "${nomeLimpo(dito.replace(/^\s*[A-Z]\s?\d+\s*/, "")) || "isso"}" no que você já gastou`, true);
      const o = dela(g), campo = m.faz === "mudar" ? m.campo : m.faz, preso = (oque: string) => { if (!g.doBanco) return false; doBanco.set(g, [...(doBanco.get(g) ?? []), oque]); return true; }, comPagas = (oque: string) => { const ja = g.quitada ? g.vezes : g.pagas; if (ja) throw new Recusa(`${qualE(g, x.hoje)} já tem ${ja === 1 ? "1 parcela paga" : `${ja} parcelas pagas`}, e ${oque} eu não mudo mais. O valor, o nome e o grupo eu mudo`); };
      const duas = (y: unknown, z: unknown) => { if (y !== undefined && y !== z) throw new Recusa("são dois pedidos diferentes para a mesma coisa", true); };
      if (campo === "apagar" || (campo === "feito" && /^nao\b/.test(fold(para)))) { o.sai = x.linhas.some((y) => y !== m && y.faz === "apagar" && y.para === "resto") || para === "resto" ? "resto" : "tudo"; if (g.pagas && !["resto", "tudo"].includes(para)) tirarParcelada(g, m, x, o); }
      else if (campo === "feito") { if (/^20\d\d-/.test(para) && para !== g.data) { if (!preso("o dia")) o.data = lerDia(para, g, x); } else x.jaAssim.push(g); }
      else if (campo === "valor") { if (preso("o valor")) continue; const v = lerTotal(para, o.total != null ? { ...g, total: o.total } : g, x); if (v <= g.jaPago + 0.004) throw new Recusa(`${qualE(g, x.hoje)} já tem ${money(g.jaPago)} pagos, e o valor novo não pode ser menor que isso`); o.total = v; }
      else if (campo === "nome") {
        const nome = nomeLimpo(para).replace(/^\p{Ll}/u, (l) => l.toUpperCase()), ditas = tokens(`${x.l.dito.f} ${x.l.dito.perto} ${g.nome}`);
        if (nome.length < 2) throw new Recusa("faltou o nome novo", true);
        duas(o.nome, nome); o.nome = nome;
        if (tokens(nome).some((t) => !ditas.some((q) => q === t))) x.l.duvidas.push({ texto: "O nome novo é esse?" });
      } else if (campo === "dia" || campo === "mes") { if (preso("o dia")) continue; comPagas("o dia"); const data = lerDia(campo === "mes" && /^[+-]\d+$/.test(para) ? addMonths(g.mes, Number(para)) : para, g, x); duas(o.data, data); o.data = data; }
      else if (campo === "grupo") {
        const nome = nomeLimpo(para).replace(/^(?:o )?grupo /i, ""), ja = categoriaValida(nome, x.d.categoriasProprias), cat = ja ?? cortar(nome, 24).replace(/^\p{Ll}/u, (l) => l.toUpperCase()), ditas = tokens(`${x.p.texto} ${x.p.conversa.slice(-1).join(" ")}`);
        if (cat.length < 2) throw new Recusa("faltou o nome do grupo", true);
        duas(o.cat, cat); o.cat = cat; if (!ja) o.grupoNovo = true;
        if (!tokens(cat).some((t) => ditas.some((q) => casa(q, t)))) x.l.duvidas.push({ texto: ja ? `É para o grupo *${cat}* mesmo?` : `Você ainda não tem o grupo *${cat}*. Crio?` });
      } else if (campo === "forma") { if (preso("o jeito de pagar")) continue; comPagas(/\b\d{1,2} ?(?:x\b|vezes)/.test(fold(para)) ? "o número de parcelas" : /\b(?:credito|cartao)\b/.test(fold(para)) ? "o cartão" : "o jeito de pagar"); o.como = lerForma(para, g, m, x); }
      else if (campo === "dividir") {
        if (g.pagas) throw new Recusa(`${qualE(g, x.hoje)} já tem parcela paga, e dividir assim eu ainda não faço`);
        // ("o mercado foi 200 e 60 era da Bia": as partes são do valor novo, que pode vir numa linha depois desta)
        divide.push(() => {
          const partes = lerPartes(para, o.total != null ? { ...g, total: o.total } : g, x);
          // o que é do banco não muda de valor: a parte de alguém só é oferecida no que ela tem a receber
          if (g.doBanco && partes.some((y) => y.nome)) { preso("o valor"); return; }
          // o gasto inteiro é de outra pessoa: à vista, sai dos dela, e o que ela pagou por ele é oferecido no que te devem
          o.partes = partes; if (partes.every((y) => y.com)) { o.todo = true; if (!g.doBanco && !(o.como ? o.como.forma === "credito" : g.b.noCartao)) o.sai = "tudo"; } const nome = partes.find((y) => y.fica)?.fica;
          if (nome) { duas(o.nome, nome); o.nome = nome; }
        });
      } else throw new Recusa("faltou dizer o que muda", true);
    }
  }
  for (const faz of divide) faz();
  for (const [g, oque] of doBanco) x.naoFiz.push(`${maiuscula(eLista([...new Set(oque)]))} de ${qualE(g, x.hoje)} eu não mudo: ele ${PORQUE[g.doBanco!]}, e aí quem manda é o banco. O nome e o grupo eu mudo.`);
  const muda = [...mexe.values()].filter((m) => Object.keys(m).length > 1);
  return muda.filter((m) => { const { g } = m;
    // o que já está assim não é mudança
    if (m.total != null && Math.abs(m.total - g.total) < 0.005) delete m.total;
    if (m.nome != null && m.nome === g.nome) delete m.nome;
    if (m.data === g.data) delete m.data;
    // (com nome novo, o grupo que ela disse fica valendo: senão, seria o do nome novo)
    if (m.cat != null && fold(m.cat) === fold(g.cat) && m.nome == null) { delete m.cat; delete m.grupoNovo; }
    if (m.como && jaPagouAssim(m.como, g, x.cartoes)) delete m.como;
    if (Object.keys(m).length > 1) return true;
    x.jaAssim.push(g); return false;
  });
}
const jaPagouAssim = (c: Como, g: Gasto, cartoes: CartaoCfg[]) => (c.forma === "credito" ? g.b.noCartao && c.vezes === g.vezes && (!c.cartao || c.cartao.id === cartaoDaCompra(g.b, cartoes)) : !g.b.noCartao && g.b.forma === c.forma && (!c.banco || fold(c.banco) === fold(g.b.banco ?? "")));
/** "Tira a geladeira", com parcela já paga: ela sai do cartão daqui para a frente, ou nem era para estar aqui? */
function tirarParcelada(g: Gasto, m: Mudanca, x: Leu, o: Mexe) {
  const f = comNaoInteiro(x.l.dito.f);
  if (ANOTOU_ERRADO.test(f)) { o.sai = "tudo"; return; }
  if (DESISTIU.test(f)) { o.sai = "resto"; return; }
  const com = (para: string) => x.linhas.flatMap((y) => (y !== m ? [y] : [...(y.itens.length > 1 ? [{ ...y, itens: y.itens.filter((i) => !achar(i, [g])) }] : []), { ...y, itens: [citar(g)], para }]));
  throw new Pergunta(`${qualE(g, x.hoje)} já tem ${g.pagas === 1 ? "1 parcela paga" : `${g.pagas} parcelas pagas`} (${money(g.jaPago)}). Essa compra sai do cartão daqui para a frente, ou foi anotada errada?`, [{ titulo: "Sai do cartão", texto: "sai do cartão", linhas: com("resto") }, { titulo: "Anotei errado", texto: "anotei errado", linhas: com("tudo") }]);
}

// ───────── antes de ler: o que saiu em dobro, e de qual ela fala ─────────

const mesmoNome = (a: string, b: string) => fold(a).trim() === fold(b).trim(), ehTirar = (m: Mudanca) => m.faz === "apagar" || (m.campo === "feito" && /^nao\b/.test(fold(m.para)));
/** "Anotei a farmácia duas vezes": sai uma só, a que foi anotada por último, mesmo que o cérebro tenha citado as duas. */
function semODobro(linhas: Mudanca[], gastos: Gasto[], f: string, hoje: string): { linhas: Mudanca[]; fica: Map<string, Gasto> } {
  const fica = new Map<string, Gasto>();
  if (!EM_DOBRO.test(f) || !linhas.some(ehTirar)) return { linhas, fica };
  const feitas = new Set<Gasto>(), saem = new Map<Mudanca, string[]>();
  for (const m of linhas.filter(ehTirar)) for (const i of m.itens) {
    const g = achar(i, gastos);
    if (!g || feitas.has(g)) continue;
    const iguais = gastos.filter((o) => mesmoNome(o.nome, g.nome) && Math.abs(o.total - g.total) < 0.005 && Math.abs(Date.parse(o.data) - Date.parse(g.data)) <= 3 * 86400_000).sort((a, b) => /* fica o que veio do banco */ Number(!a.doBanco) - Number(!b.doBanco) || a.id - b.id);
    iguais.forEach((o) => feitas.add(o));
    if (iguais.length < 2) {
      if (gastos.some((o) => o !== g && mesmoNome(o.nome, g.nome) && Math.abs(Date.parse(o.data) - Date.parse(g.data)) <= 3 * 86400_000)) { saem.set(m, [...(saem.get(m) ?? []), i]); continue; }
      throw new Recusa(`só achei ${qualE(g, hoje)} uma vez, de ${money(g.total)}. Se é para tirar essa, me manda: *tira ${g.nome.toLowerCase()} de ${numero(g.total)}*`);
    }
    const quantas = /\b(?:tres|3) vezes\b/.test(f) ? 2 : 1, vao = iguais.slice(Math.max(1, iguais.length - quantas));
    for (const o of vao) { fica.set(o.codigo, iguais[0]); saem.set(m, [...(saem.get(m) ?? []), citar(o)]); }
  }
  return { fica, linhas: linhas.flatMap((m) => (!ehTirar(m) ? [m] : saem.get(m) ? [{ ...m, itens: saem.get(m)! }] : [])) };
}
const JUNTAR = /\b(?:junt\w*|som(?:a|e|ar|ando)|um so|uma so|uma? (?:nota|compra|gasto|coisa|lancamento) so|(?:mesma|numa) (?:nota|compra))\b/;
const EXTREMO = /\b(?:mais (?:car|barat|nov|velh|antig|recent)[oa]?e?s?|maior(?:es)?|menor(?:es)?|ultim[oa]s?|primeir[oa]s?)\b/, VARIOS = /\b(?:dois|duas|tres|quatro|cinco|amb[oa]s|tod[oa]s?|tudo|cada|os gastos)\b/;
/** Ela acabou de anotar este gasto? "Na verdade foi 20" é dele. */
const acabouDeAnotar = (d: Doc, g: Gasto) => { const a = d.actions.findLast((y) => !y.undone && y.undo?.length); return Boolean(a && Date.now() - Date.parse(a.createdAt) < 3600_000 && a.undo!.some((u) => u.op === "deleteBill" && u.id === g.id)); };
/** Os dias que ela falou, e os que ela tirou ("menos o de quarta"). O dia de outra coisa da mesma mensagem ("a escola passa pro dia 20") não conta. */
function diasDela(x: Leu): { dias: Set<string>; fora: Set<string> } {
  const t = fold(semPromessa(x.p.texto)), tudo = diasDitos(t, x.hoje), dias = diasDitos(t.replace(/\b(?:menos|exceto|tirando|fora|so nao|sem ser) (?:[oa]s?|d[aeo]s?|n[ao]s?|ess[ea]s?) [^.;!?\n]*/g, " "), x.hoje);
  return { dias: new Set([...dias].filter((k) => !x.p.diasDeOutra?.includes(String(Number(k.slice(8)))))), fora: new Set([...tudo].filter((k) => !dias.has(k))) };
}
/** Os outros que servem para o que ela disse: mesmo nome, e o dia e o valor que ela falou não dizem qual é. */
function outrosIguais(g: Gasto, x: Leu, alvos: Gasto[]): Gasto[] {
  const { f } = x.l.dito, ditas = tokens(f), meus = tokens(g.nome).filter((t) => ditas.some((q) => casa(q, t))), { dias, fora } = diasDela(x), desde = [addDays(x.hoje, -DEZ_DIAS), addDays(g.data, -3)].sort()[0];
  if (EXTREMO.test(f) || VARIOS.test(f) || (acabouDeAnotar(x.d, g) && !dias.size)) return [];
  const novos = new Set(x.linhas.filter((m) => m.campo === "dia" || m.campo === "mes").map((m) => m.para)), noDia = (o: Gasto) => dias.has(o.data) && !novos.has(o.data), valor = (o: Gasto) => new RegExp(`(?<![\\d.,])${numero(o.total).replace(",", "[.,]")}(?![\\d]|[.,]\\d)`).test(f) && !x.linhas.some((m) => m.campo === "valor" && ditosDe(m).includes(numero(o.total)));
  let deles = x.gastos.filter((o) => (o === g || (!alvos.includes(o) && !fora.has(o.data))) && (o === g || o.data >= desde) && (mesmoNome(o.nome, g.nome) || (meus.length > 0 && meus.every((t) => tokens(o.nome).some((q) => casa(t, q))))));
  if (deles.some(noDia)) deles = deles.filter(noDia);
  if (deles.some(valor)) deles = deles.filter(valor);
  // (iguais em tudo: tanto faz qual)
  return deles.includes(g) ? deles.filter((o) => o !== g && !(o.data === g.data && o.total === g.total && o.cat === g.cat && o.b.noCartao === g.b.noCartao)) : deles;
}

// ───────── fazer ─────────

/** Grava uma mudança, sem cuidar das faturas informadas (quem cuida é comAsFaturas). */
function gravar(d: Doc, m: Mexe, hoje: string): { undo: UndoOp[]; novas: number[] } {
  const { g } = m, b = d.bills.find((x) => x.id === g.id)!, undo: UndoOp[] = [], novas: number[] = [];
  const nasce = (y: Partial<Bill> & { valor: number }) => {
    const { id: _id, createdAt, ...como } = d.bills.find((x) => x.id === g.id)!, limpo = { ...como, previsto: undefined, previstoValor: undefined, doDono: undefined, ...y };
    // (nasce no mês de hoje, que existe, e vai para o da compra: um mês de antes do app não pode nascer por causa dela)
    undo.push(...ops.addBill(d, { ...limpo, month: monthKeyOf(hoje), cartaoId: limpo.cartaoId ?? undefined, banco: limpo.banco ?? undefined, forma: limpo.forma ?? undefined, categoria: limpo.categoria ?? undefined } as Parameters<typeof ops.addBill>[1]));
    const nova = d.bills[d.bills.length - 1];
    nova.month = limpo.month; nova.createdAt = createdAt; novas.push(nova.id);
    return nova;
  };
  /** só as parcelas já pagas ficam neste lançamento */
  const soAsPagas = () => { const n = g.pagas - g.antes.reduce((s, x) => s + vezesDe(x), 0), valor = r2(g.jaPago - g.antes.reduce((s, x) => s + x.valor, 0)); if (n > 0) undo.push(...ops.updateBill(d, g.id, { parcelas: n, valor, faturaDoBanco: b.faturaDoBanco, parcelaDe: b.parcelaDe ?? 1 })); return n; };
  if (m.sai) {
    if (m.sai === "tudo") for (const x of [...g.antes, b]) undo.push(...ops.deleteBill(d, x.id));
    else if (!soAsPagas()) undo.push(...ops.deleteBill(d, g.id));
    return { undo, novas };
  }
  // (no cartão, ou no banco, a cobrança é dela: o gasto fica, e o que muda é só o que ela tem a receber)
  if (m.todo) return { undo, novas };
  const nomes: Partial<Bill> = { ...(m.nome != null ? { conta: m.nome } : {}), ...(m.cat != null ? { categoria: m.cat } : {}) };
  if (g.pagas) {
    // as já pagas ficam como estavam; o que muda são as que faltam
    const novo: Partial<Bill> = { ...nomes, ...(m.total != null ? { valor: r2(m.total - g.jaPago) } : {}) }, cartoes = listaCartoes(d.settings), primeira = faturaDaCompra(b, cartoes)!.primeira, eram = vezesDe(b), n = soAsPagas();
    if (n > 0) nasce({ ...novo, valor: novo.valor ?? r2(g.total - g.jaPago), parcelas: eram - n, parcelaDe: (b.parcelaDe ?? 1) + n, faturaDoBanco: addMonths(primeira, n) });
    else undo.push(...ops.updateBill(d, g.id, novo));
    return { undo, novas };
  }
  const c = m.como, partes = m.partes, fica = partes?.find((y) => !y.nome && !y.com)?.valor, doCartao = c ? c.forma === "credito" : b.noCartao;
  const patch: Partial<Bill> = {
    ...nomes, ...(m.total != null ? { valor: m.total } : {}), ...(m.data ? { month: m.data.slice(0, 7), dia: Number(m.data.slice(8)) } : {}),
    ...(c ? { noCartao: doCartao, forma: c.forma, pago: true, parcelas: doCartao && (c.vezes ?? 1) > 1 ? c.vezes! : null, cartaoId: c.cartao && c.cartao.id !== "principal" ? c.cartao.id : null, banco: c.banco ?? null } : {}),
  };
  if (partes && !g.doBanco) {
    patch.valor = fica;
    undo.push(...ops.updateBill(d, g.id, patch));
    // na fatura, o cartão cobra tudo dela: a parte do outro fica separada, na mesma fatura. À vista, ela já não é gasto dela
    for (const y of partes) if (y.nome) nasce({ conta: y.nome, valor: y.valor, categoria: undefined }); else if (y.com && doCartao) nasce({ conta: `${m.nome ?? b.conta} (parte ${deQuem(y.com, true)})`, valor: y.valor, categoria: m.cat ?? categoriaDe(b, d.regrasCategoria) });
  } else if (Object.keys(patch).length) undo.push(...ops.updateBill(d, g.id, patch));
  if (d.bills.find((x) => x.id === g.id)?.doDono && (patch.valor != null || patch.conta || patch.categoria || patch.noCartao != null)) refazSeparado(d, hoje, g.id, undo);
  return { undo, novas };
}
/** De quem é a parte: "da sua irmã" (quem fala é o app), "dos amigos", "de Lia". `semDono`: "da irmã", no nome do gasto. */
function deQuem(quem: string, semDono = false): string {
  const cada = quem.split(/,\s*|\s+e\s+(?=\p{L})/u).map((q) => {
    const [, meu, resto] = q.trim().match(/^(?:[ao]s? )?(minhas?|meus?|noss[ao]s?) (.+)$/i) ?? [], soS = /s$/i.test(meu ?? ""), mulher = /a/i.test(meu ?? "");
    if (meu) return `d${mulher ? "a" : "o"}${soS ? "s" : ""} ${semDono ? "" : `${mulher ? "sua" : "seu"}${soS ? "s" : ""} `}${resto}`;
    const [, artigo, dele] = q.trim().match(/^([ao]s?) (.+)$/i) ?? [];
    if (artigo || /^el[ae]s?$/i.test(q.trim())) return artigo ? `d${artigo.toLowerCase()} ${dele}` : `d${q.trim().toLowerCase()}`;
    const [, de] = fold(q.trim()).match(/^(?:amig|colega|outr|vizinh|prim|irma)[a-z]*?([oa]?s)$/) ?? [];
    return de ? `d${de === "as" && !/^colegas$/.test(fold(q.trim())) ? "as" : "os"} ${q.trim()}` : `de ${q.trim()}`;
  });
  return eLista(cada);
}
/** O cartão e o dia em que a compra fica, quando ele só entrou no app depois dela: a compra não cairia em fatura nenhuma. */
function antesDoCartao(d: Doc, m: Mexe): { cart: CartaoCfg; data: string; /** ela disse o total da fatura no cadastro, e ele já cobre esta compra */ noTotal: boolean } | null {
  const cartoes = listaCartoes(d.settings), { b } = m.g, id = m.como ? m.como.forma === "credito" && m.como.cartao?.id : (m.data ?? null) && b.noCartao && cartaoDaCompra(b, cartoes), cart = id && cartoes.find((c) => c.id === id), data = m.data ?? m.g.data;
  if (!cart || !(data < cart.desde) || data.slice(0, 7) < (mesDoComeco(d) ?? "") || (b.faturaDoBanco && !m.data && cartaoDaCompra(b, cartoes) === id)) return null;
  return { cart, data, noTotal: d.bills.some((x) => x.noCartao && x.conta === TOTAL_DO_CADASTRO && cartaoDaCompra(x, cartoes) === id) };
}
/** "O mercado de ontem foi no Inter", com o Inter cadastrado hoje: o gasto saía do que ela já gastou e não entrava em fatura nenhuma. O cartão passa a valer do dia da compra (a de antes de ela começar no app não conta, e fica fora). */
function abreOCartao(d: Doc, m: Mexe): UndoOp[] {
  const x = antesDoCartao(d, m);
  if (!x || x.noTotal) return [];
  if (x.cart.id === "principal") { const value = { ...d.settings.cartao! }; d.settings.cartao = { ...value, desde: x.data }; return [{ op: "setCartao", value }]; }
  const value = d.settings.cartoes ?? [];
  d.settings.cartoes = value.map((c) => (c.id === x.cart.id ? { ...c, desde: x.data } : c));
  return [{ op: "setCartoes", value }];
}
interface Feito { undo: UndoOp[]; novas: number[][]; mantidas: FaturaMantida[]; criou: string[] }
/** Faz tudo, em ordem. Um grupo que ela ainda não tinha nasce junto, e volta junto. */
function aplicar(d: Doc, mexe: Mexe[], hoje: string): Feito {
  const undo: UndoOp[] = [], criou = [...new Set(mexe.flatMap((m) => (m.grupoNovo ? [m.cat!] : [])))], novas: number[][] = [], mantidas = new Map<string, FaturaMantida>();
  if (criou.length) {
    undo.push({ op: "setSepara", antes: { separa: d.separa ? structuredClone(d.separa) : null, regras: [...(d.regrasCategoria ?? [])], proprias: [...(d.categoriasProprias ?? [])], bills: [], recs: [] } });
    if ((d.categoriasProprias?.length ?? 0) + criou.length > 30) throw new Recusa("você já tem 30 grupos seus, que é o máximo");
    d.categoriasProprias = [...(d.categoriasProprias ?? []), ...criou];
  }
  for (const m of mexe) {
    undo.push(...abreOCartao(d, m));
    const r = comAsFaturas(d, [m.g.id, ...m.g.antes.map((b) => b.id)], (x) => gravar(x, m, hoje));
    undo.push(...r.undo); novas.push(r.novas);
    for (const f of r.mantidas) mantidas.set(f.mes, f);
  }
  return { undo, novas, criou, mantidas: [...mantidas.values()] };
}
/** Só mudou o que ela pediu: nenhuma outra compra, conta ou ganho, e a soma do que ela dividiu é a mesma. */
function conferir(antes: Doc, depois: Doc, mexe: Mexe[], feito: Feito) {
  const falhou = (qual: string): never => { console.warn(`[gastos] conferência: ${qual}`); throw new Recusa(NAO_BATEU); };
  const alvos = new Set(mexe.flatMap((m) => [m.g.id, ...m.g.antes.map((b) => b.id)])), novas = new Set(feito.novas.flat()), eram = new Map(antes.bills.map((b) => [b.id, b]));
  for (const b of depois.bills) if (!alvos.has(b.id) && !novas.has(b.id) && !b.ajusteFatura && JSON.stringify(eram.get(b.id)) !== JSON.stringify(b)) falhou(`mudou ${b.id}, que ela não pediu`);
  const ha = new Set(depois.bills.map((b) => b.id));
  for (const b of antes.bills) if (!ha.has(b.id) && !b.ajusteFatura && !alvos.has(b.id)) falhou(`sumiu ${b.id}, que ela não pediu`);
  // (o mês para onde um gasto foi pode ter nascido agora, com os ganhos dele)
  if (JSON.stringify(antes.incomes) !== JSON.stringify(depois.incomes.filter((i) => antes.incomes.some((o) => o.id === i.id)))) falhou("mudou o que ela recebe");
  for (const k of ["recurring", "recurringPaid", "emprestimos", "fontes", "saldos", "faturasPagas", "aindaDevo"] as const) if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) falhou(`mudou ${k}`);
  mexe.forEach((m, k) => {
    const dela = (d: Doc) => r2(d.bills.filter((b) => b.id === m.g.id || m.g.antes.some((a) => a.id === b.id) || feito.novas[k].includes(b.id)).reduce((s, b) => s + b.valor, 0)), saiu = m.partes && !m.g.doBanco && !(m.como ? m.como.forma === "credito" : m.g.b.noCartao) ? m.partes.filter((y) => y.com).reduce((s, y) => s + y.valor, 0) : 0;
    const certo = m.sai === "tudo" ? 0 : m.sai ? m.g.jaPago : r2((m.total ?? m.g.total) - saiu);
    if (Math.abs(dela(depois) - certo) > 0.011) falhou(`${m.g.codigo} ficou com ${dela(depois)}, e era para ficar com ${certo}`);
  });
}

// ───────── dizer ─────────

/** Uma mudança, como era e como ficou. */
function contar(m: Mexe, antes: Doc, depois: Doc, novas: number[], hoje: string, repete: boolean): string {
  const { g } = m, cartoes = listaCartoes(antes.settings), b = depois.bills.find((x) => x.id === (g.pagas && novas.length ? novas[0] : g.id)), titulo = qualE(g, hoje), valor = ` (${money(g.total)})`, faltam = g.vezes - g.pagas, jaPagas = !g.pagas ? "" : `. ${g.pagas === 1 ? "A parcela já paga fica como estava" : `As ${g.pagas} parcelas já pagas ficam como estavam`}`;
  if (m.todo) return `${titulo}${valor}: é tudo ${eLista(m.partes!.map((y) => deQuem(y.com!)))}${m.sai ? ", e sai dos seus gastos" : `. O gasto fica aqui, porque ${g.doBanco ? PORQUE[g.doBanco] : "o cartão cobra de você"}`}.`;
  if (m.sai === "resto") return `${titulo}${valor}: ${faltam === 1 ? "a parcela que falta sai" : `as ${faltam} parcelas que faltam saem`} do cartão. ${g.pagas === 1 ? "A já paga fica" : `As ${g.pagas} já pagas ficam`} (${money(g.jaPago)}).`;
  if (m.sai) return `${titulo}${valor}: ${m.dobro ? `estava em dobro. Ficou uma só${m.dobro.data === g.data ? "" : `, ${quandoFoi(m.dobro.data, hoje)}`}` : `${g.b.noCartao ? "sai do cartão" : "sai dos seus gastos"}${g.pagas ? ", com as parcelas já pagas" : ""}`}.`;
  const diz: string[] = [], dito = (t: string) => { diz.push(t); };
  if (m.nome) dito(`agora é *${m.nome}*`);
  if (m.total != null) dito(`de ${money(g.total)} para *${money(m.total)}*${g.vezes > 1 ? `, com ${g.pagas ? (faltam === 1 ? "a que falta" : `as ${faltam} que faltam`) : "cada parcela"} em *${money(Math.floor((b!.valor / vezesDe(b!)) * 100) / 100)}*` : ""}`);
  if (m.data) dito(`do dia ${g.dia}${m.data.slice(0, 7) !== g.mes ? ` de ${mesDele(g.mes)}` : ""} para *${diaDe(m.data, hoje)}*`);
  if (m.como) { const era = comoPagou(g.b, cartoes), agora = comoPagou(b!, cartoes), c = m.como; dito(c.forma === "credito" && g.b.noCartao && c.vezes !== g.vezes && (!c.cartao || c.cartao.id === cartaoDaCompra(g.b, cartoes)) ? `de ${g.vezes}x para *${c.vezes}x* no cartão` : `${era && fold(era) !== fold(agora) ? `do ${era} para o` : "vai para o"} *${agora}*${(c.vezes ?? 1) > 1 ? `, em ${c.vezes}x` : ""}`); }
  const era = g.cat, ficou = b ? categoriaDe(b, depois.regrasCategoria) : era;
  if (fold(era) !== fold(ficou)) dito(`passa de ${era} para *${ficou}*`);
  if (m.partes) {
    const dela = m.partes.find((y) => !y.com && !y.nome)!, com = m.partes.filter((y) => y.com), outros = m.partes.filter((y) => y.nome), noCartao = b!.noCartao, deles = r2(com.reduce((s, y) => s + y.valor, 0));
    if (com.length && g.doBanco) dito(`a sua parte é *${money(dela.valor)}*. O gasto fica inteiro aqui, porque ${PORQUE[g.doBanco]}`);
    else if (com.length) dito(`${noCartao || m.total != null ? "a sua parte fica em " : `de ${money(g.total)} para `}*${money(dela.valor)}*${noCartao ? `. A ${eLista(com.map((y) => deQuem(y.com!)))}, *${money(deles)}*, fica separada na mesma fatura, porque o cartão cobra tudo de você` : m.total != null ? "" : ", que é a sua parte"}`);
    if (outros.length) dito(`${com.length ? "" : `fica em *${money(b!.valor)}*, e `}${eLista(outros.map((y) => `*${y.nome}* entra com *${money(y.valor)}*`))}`);
  }
  return `${titulo}${m.total == null && (repete || !m.partes) ? valor : ""}: ${eLista(diz)}${m.total != null || m.nome || m.cat ? jaPagas : ""}.`;
}
/** O que mudou nos meses: o livre do que já fechou, e as faturas. O deste mês vem no fim da resposta, como sempre. */
function nosMeses(antes: Doc, depois: Doc, mantidas: FaturaMantida[], hoje: string): string[] {
  const atual = monthKeyOf(hoje), cartoes = listaCartoes(depois.settings), livres = (d: Doc) => new Map(computeAll(datasetOf(d), hoje).months.filter((m) => m.key < atual).map((m) => [m.key, livreDoMes(m).livre])), a = livres(antes), b = livres(depois), out: string[] = [];
  const faturas = (d: Doc) => new Map(cartoes.flatMap((c) => [...faturasDoCartao(d.bills.filter((y) => y.noCartao && cartaoDaCompra(y, cartoes) === c.id), c)].map(([k, l]) => [`${c.id} ${k}`, r2(l.reduce((s, i) => s + i.valor, 0))] as const))), fa = faturas(antes), fb = faturas(depois);
  for (const c of cartoes) {
    const mudou = [...new Set([...fa.keys(), ...fb.keys()])].filter((k) => k.startsWith(`${c.id} `) && Math.abs((fa.get(k) ?? 0) - (fb.get(k) ?? 0)) > 0.004).map((k) => k.slice(c.id.length + 1)).sort(), do_ = cartoes.length > 1 ? ` do ${rotuloCartao(c, cartoes)}` : "";
    if (mudou.length > 2) out.push(`As faturas${do_} de ${mesDele(mudou[0])} a ${mesDele(mudou[mudou.length - 1])} mudam junto.`);
    // (a que ela informou é dita embaixo)
    else for (const k of mudou) if (!mantidas.some((m) => m.mes === k && Math.abs(m.total - (fb.get(`${c.id} ${k}`) ?? 0)) < 0.005)) out.push(`A fatura${do_} de ${mesDele(k)} vai de ${money(fa.get(`${c.id} ${k}`) ?? 0)} para *${money(fb.get(`${c.id} ${k}`) ?? 0)}*.`);
  }
  for (const m of mantidas) out.push(`A fatura de ${mesDele(m.mes)} ${cartoes.some((c) => Math.abs((fa.get(`${c.id} ${m.mes}`) ?? 0) - m.total) < 0.005) ? "continua" : "fica em"} *${money(m.total)}*, o valor que você informou.`);
  for (const [k, v] of b) if (Math.abs((a.get(k) ?? v) - v) > 0.004) out.push(`O livre de ${mesDele(k)} vai de ${money(a.get(k)!)} para *${money(v)}*.`);
  return out;
}

// ───────── a porta ─────────

const JA_DEU = /\bja (?:me |mim )?(?:pag\w+|deu|deram|acert\w+|devolv\w+|mand\w+|fez|fizeram|pass(?:ou|aram)|transfer\w+)\b|\b(?:me|mim) (?:pagou|pagaram|deu|deram|mandou|mandaram|devolveu|devolveram|passou|passaram)\b|\bja (?:me )?fez o pix\b/, NAO_DEU_AINDA = /\b(?:nao|nem|ainda nao) (?:me )?(?:pag|deu|deram|devolv|mand)/;
const VAI_DEVOLVER = /\b(?:vai|vao|vem|(?:ficou|ficaram|combinou|combinaram|prometeu|prometeram)(?: de| que)?(?: vai| vao)?) (?:ja |ainda |so )*(?:(?:me |mim |te )?(?:devolver|reembolsar|ressarcir|repassar|pagar|acertar)|(?:me|mim) (?:dar|passar|mandar|transferir|depositar|fazer (?:o |um )?pix))\b|\b(?:me|mim) (?:devolvem?|reembolsam?|pagam?|acertam?|passam?|mandam?|dao|da|devem?)\b|\b(?:ta|tao|esta|estao|fic(?:a|ou|am|aram)) me devendo\b/, TALVEZ_NAO = /\bnao (?:vai|vao|vem|me|mim|precisa\w*|quero|sei)\b|\b(?:acho|talvez|sera|duvido|espero|tomara|quem sabe)\b|\bse (?:ele|ela|der|puder|quiser|me)\w*\b|\?/;
/** "Me devolve sexta", "me paga dia 20": o dia é de quando ela vai receber, e não o do gasto. */
const QUANDO_DEVOLVE = /\b(?:devolv\w*|pag(?:a|am|ar)|acert\w*|reembols\w*|pass(?:a|am|ar)|mand(?:a|am|ar)|pix)\b(?: \w+){0,3}? ?\b((?:no )?dia \d{1,2}|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/;
const semPromessa = (texto: string) => { const f = fold(texto), m = VAI_DEVOLVER.test(f) ? f.match(QUANDO_DEVOLVE) : null; return m && f.length === texto.length ? texto.slice(0, m.index! + m[0].length - m[1].length) + texto.slice(m.index! + m[0].length) : texto; };
/** "Ela vai me devolver": já disse que é para receber. O que te devem entra junto, e o dinheiro não sobe no meio do caminho. */
function vaoDevolver(mexe: Mexe[], texto: string, hoje: string): string[] {
  const f = fold(texto), dela = mexe.flatMap((m) => { const o = parteDosOutros([m], texto); return o ? [{ o, quem: eLista((m.partes ?? []).flatMap((y) => y.com ?? [])) }] : []; });
  if (!dela.length || !VAI_DEVOLVER.test(f) || TALVEZ_NAO.test(f) || (JA_DEU.test(f) && !NAO_DEU_AINDA.test(f)) || (new Set(dela.map((y) => y.quem)).size > 1 && !/\b(?:vao|devem|devolvem|pagam|combinaram|prometeram|ficaram)\b/.test(f))) return [];
  const dito = f.match(QUANDO_DEVOLVE)?.[1], [g] = dito ? parseMessage(`vou receber 1 de Ana ${dito}`, hoje) : [], dia = g?.kind === "ganhoFixo" ? g.dia : null;
  // (duas coisas da mesma pessoa: ela deve a soma)
  const somas = new Map<string, number>();
  for (const { o } of dela) { const [, verbo, v, resto] = o.frase.match(/^(emprestei|vou receber) (\S+) (.*)$/)!, k = `${verbo} {v} ${resto}`; somas.set(k, r2((somas.get(k) ?? 0) + parseValor(v)!)); }
  return [...somas].map(([k, v]) => `${k.replace("{v}", numero(v))}${dia ? (k.startsWith("emprestei") ? `, devolve dia ${dia}` : ` dia ${dia}`) : ""}`);
}
/** A parte de outra pessoa: o app só oferece anotar, e a frase do botão é a que ela escreveria. */
function parteDosOutros(mexe: Mexe[], texto: string): { texto: string; frase: string } | null {
  const [m] = mexe, com = (m?.partes ?? []).filter((y) => y.com);
  if (mexe.length !== 1 || !com.length) return null;
  const f = fold(texto), jaDeu = JA_DEU.test(f) && !NAO_DEU_AINDA.test(f), noBanco = Boolean(m.g.doBanco) || (m.como ? m.como.forma === "credito" : m.g.b.noCartao), v = r2(com.reduce((s, y) => s + y.valor, 0)), quem = eLista(com.map((y) => y.com!)), semArtigo = quem.split(/(,\s*|\s+e\s+(?=\p{L}))/u).map((q) => q.replace(/^[ao]s? (?=\S)/i, "")).join("");
  // (à vista, o que ela já recebeu de volta é só a parte dela que ficou menor)
  if (jaDeu && !noBanco) return null;
  const de = deQuem(quem);
  // o que saiu da conta e volta é empréstimo; o que o cartão (ou o banco) cobra inteiro, e alguém devolve, é dinheiro que entra
  if (!noBanco) return { texto: `Quer que eu anote os *${money(v)}* ${de} no que te devem?`, frase: `emprestei ${numero(v)} para ${semArtigo}` };
  return jaDeu ? { texto: `Quer que eu anote os *${money(v)}* ${de} que você já recebeu?`, frase: `recebi ${numero(v)} de ${semArtigo}` } : { texto: `Quer que eu anote os *${money(v)}* ${de} no que você tem a receber?`, frase: `vou receber ${numero(v)} de ${semArtigo}` };
}
/** O que ela disse do nome de um gasto: tirar, sem a frase dizer nada disso, é o cérebro supondo. */
// ("o Beto não me pagou o churrasco" não é que ele pagou por ela)
const NAO_FOI_ELA = /(?<!\b(?:nao|me|mim) )\b(?:pagou|bancou|pagaram|bancaram|deu|deram)\b|\bde presente\b|\bganhei\b|\bnao (?:\w+ ){0,2}(?:foi|era|e|gastei|comprei|fui|peguei|usei)\b|\brachei\b/;
const TIRA_DO_CARTAO = /\b(?:tir\w*|sai\w*)\b[^.;,!?]* d[oa] (?:(?:meu|minha) )?(?:cartao|credito|fatura)\b/;
/** "Aquele petshop na verdade era o veterinário": o nome certo, e não o que estava. ("Era veterinário, agora é petshop" é o contrário) */
function nomeEra(t: string, m: Mexe): string {
  const f = fold(t), novo = fold(m.nome ?? "").split(/\s+/).filter((q) => q.length > 2)[0], meus = tokens(m.g.nome).map((q) => q.slice(0, 5)).join("|");
  if (!novo || !meus || f.length !== t.length || /\b(?:agora|virou|passou|mudou)\b/.test(f)) return t;
  const k = f.match(new RegExp(`\\b(?:${meus})\\w*[^.;!?]*?\\bera (?=(?:[oa]s? |uma? |d[oa]s? )?${novo})`)), onde = k ? k.index! + k[0].length - 4 : -1;
  return onde < 0 ? t : `${t.slice(0, onde)}foi${t.slice(onde + 3)}`;
}
/** "Errei a padaria, era 41": o 41 é o certo, e não o que estava (que é 32). */
const certoEra = (t0: string, m: Mexe, t = nomeEra(t0, m)) => (m.total == null || Math.abs(m.total - m.g.total) < 0.005 ? t : t.replace(new RegExp(`\\bera (?:(?:pra|para) ser )?(?=(?:de )?(?:r\\$ ?)?${numero(m.total).replace(",", "[.,]")}(?![\\d]|[.,]\\d))`, "gi"), "foi "));
/** "Não é pra apagar o churrasco": o "não é" não diz que ele não foi dela. */
const CANCELARAM = /\bcancelaram\b|\bfo(?:i|ram) cancelad[oa]s?\b/, TIRA_ISSO = /\b(?:tir[ae]r?|apag(?:a|ar|ue)|remov(?:a|e|er)|exclu(?:a|i|ir)|delet(?:a|ar|e))\b/;
const NAO_TIRA = /\bnao (?:(?:e|era|foi) (?:pra|para) |quero (?:que )?(?:voce )?|precisa |mandei |pedi (?:pra|para) |vai )?(?:tir(?:a|ar|e)|apag(?:a|ar|ue)|remov(?:a|e|er)|exclu(?:a|i|ir)|cancel(?:a|ar|e)|delet(?:a|ar|e)|esquec(?:e|er|a)|some|sumir)\b/;
const NAO_MUDA = /\bnao (?:(?:e|era) (?:pra|para) |quero (?:que )?|precisa )?(?:mud(?:a|ar|e)|mex(?:e|er|a)|troc(?:a|ar)|troque|pass(?:a|ar|e)|bot(?:a|ar|e)|coloc(?:a|ar)|coloque|poe|por|jog(?:a|ar|ue))\b/;
/** O que ela ainda vai fazer, ou quer fazer, não muda o que já foi gasto. */
const AINDA_VAI = /\b(?:vai ser|vao ser|amanha|devo (?:gastar|pagar|comprar)|preciso (?:gastar|pagar|comprar|voltar|ir)|tenho que|vou (?:gastar|pagar|comprar|fazer|ir|devolver|cancelar)|quero gastar|queria gastar|pretendo|penso em|(?:mes|semana|ano) que vem|proxim[oa] (?:mes|semana|ano|vez)|da proxima|me lembr\w+|lembr\w+ de|depois eu)\b/, NAO_LEMBRA = /\bnao (?:me |to )?(?:lembr\w+|sei|record\w+)\b/;
/** "Paguei outra lavanderia", "fui de novo na padaria, 18", "na padaria mais 18": é um gasto novo. */
const outroGasto = (g: Gasto, f: string, soma: boolean): boolean => (!soma && /\b(?:de novo|outra vez|mais (?:uns |r\$ ?)?\d)/.test(f) && !/\b(?:anot\w*|errad\w*|errei)\b/.test(f)) || tokens(g.nome).some((t) => new RegExp(`\\b(?:outr[oa]|mais um[a]?|nov[oa]) (?:\\w+ )?${t.slice(0, 5)}`).test(f)) && /\b(?:paguei|gastei|comprei|fiz|teve|tive)\b/.test(f);
const DIZ_ALGO = /\d|\b(?:foi|foram|era|eram|e|ta|tao|esta|estao|deu|deram|custou|saiu|ficou|paguei|comprei|gastei|anotei|passei|sim|nao)\b/;
/** "Deixa a padaria quieta", e o número dito no pedaço que fala só de outro: o que ela pediu não é deste. */
function deOutro(m: Mexe, x: Leu, f: string): boolean {
  const { g } = m, tem = (o: Gasto, t: string) => falou(o.nome, tokens(t)), /* ("os ovos e o esmalte foi tudo 138": os dois juntos, e o valor é deles) */ partes = f.split(/[.;!?\n]+|,(?!\d)| mas /).flatMap((t) => t.split(/ e (?=[oa]s? )/).reduce<string[]>((l, q) => (l.length && !DIZ_ALGO.test(l.at(-1)!) ? [...l.slice(0, -1), `${l.at(-1)} e ${q}`] : [...l, q]), [])), nomes = tokens(g.nome).map((t) => t.slice(0, 5)).join("|");
  if (nomes && new RegExp(`\\bdeix\\w* (?:[oa]s? )?(?:${nomes})\\w* (?:quiet|como|assim|em paz|la\\b|de lado|fora)`).test(f)) return true;
  if (m.total == null) return false;
  // "a padaria foi de manhã e o almoço foi 41": o valor tem outro dono, que nem está na lista
  const dono = (t: string) => { const q = t.trim().match(/^(?:e |mas |so que )?(?:[oa]s? |n[oa]s? )(\w{3,}) (?:\w+ ){0,2}?(?:foi|foram|deu|deram|custou|saiu|ficou|era)\b/)?.[1]; return Boolean(q && !/^(?:valor|preco|cont[ao]|total|cert[oa]|nota|extrato|parcelas?|resto|minha|meu|real|verdade|que|mais|menos|dia|outr[oa]|compra|gasto)$/.test(q) && !tokens(g.nome).some((y) => casa(q, y)) && !casa(q, fold(g.cat))); }, pagouOutro = f.match(/\b(?:paguei|dei|gastei com) (?:pr[ao] |para )?(?:[oa]s? )?([a-z]{4,}) (?:r\$ ?)?\d/)?.[1];
  if (pagouOutro && !tokens(g.nome).some((t) => casa(pagouOutro, t)) && !/^(?:s[oó]|mais|menos|quase|uns|umas|agora|hoje|ontem|cada|parcela\w*)$/.test(pagouOutro)) return true;
  const ditos = x.linhas.filter((y) => y.campo === "valor" && y.itens.some((i) => achar(i, [g]))).flatMap(ditosDe), com = partes.filter((t) => ditos.some((v) => new RegExp(`(?<![\\d.,])${v.replace(/[.,]/g, "[.,]")}(?![\\d]|[.,]\\d)`).test(t)));
  return com.length > 0 && partes.some((t) => tem(g, t)) && com.every((t) => !tem(g, t) && (dono(t) || x.gastos.some((o) => o !== g && !mesmoNome(o.nome, g.nome) && tem(o, t))));
}
function porque(mexe: Mexe[], x: Leu, leve: boolean): string[] {
  const { f } = x.l.dito, out: string[] = [], inteiro = comNaoInteiro(f), ditas = tokens(f), { dias, fora } = diasDela(x), outras = x.gastos.filter((o) => !mexe.some((m) => m.g === o)).map((o) => ({ nome: o.nome, conta: false })), tira = mexe.filter((m) => m.sai && !m.todo);
  for (const m of mexe) {
    const { g } = m, /* (o dia que é de outro da lista, com outro nome, ou do gasto novo, não é deste) */ dia = new Set([...dias].filter((k) => k !== m.data && (k === g.data || !x.p.aParte?.some((y) => y.data === k)) && !mexe.some((o) => o.g.data === k && fold(o.g.nome) !== fold(g.nome) && falou(o.g.nome, ditas)))), linhas = x.linhas.filter((y) => y.itens.some((i) => achar(i, [g]))), citou = falou(g.nome, ditas) || falou(g.cat, ditas) || dia.has(g.data) || foiDito(g.total, x.l.dito) || EXTREMO.test(f) || acabouDeAnotar(x.d, g) || (VARIOS.test(f) && dia.size > 0) || [...x.p.conversa].some((t) => falou(g.nome, tokens(t)));
    if (!citou || fora.has(g.data) || (dia.size && !dia.has(g.data) && !linhas.every((y) => y.campo === "dia" || y.campo === "mes"))) { out.push(`É ${qualE(g, x.hoje)}, de ${money(g.total)}, mesmo?`); break; }
  }
  // o contrário do que ela disse nunca é gravado sem ela confirmar
  const contra = mexe.find((m) => (m.todo ? false : m.sai ? !m.dobro && !(CANCELARAM.test(inteiro) && !/\bnao\b/.test(inteiro)) && (!NAO_FOI_ELA.test(inteiro) || NAO_TIRA.test(inteiro)) && (!JUNTAR.test(f) || NAO_TIRA.test(inteiro)) && contradiz(x.p.texto, { nome: m.g.nome, conta: false }, outras, "tirar", [], x.p.conversa) : /* (o "não foi no débito" do jeito de pagar já é conferido em lerForma) */ (NAO_MUDA.test(inteiro) || x.linhas.some((y) => y.campo !== "forma" && y.itens.some((i) => achar(i, [m.g])))) && contradiz(certoEra(x.p.texto, m), { nome: m.g.nome, conta: false }, outras, "mudar", x.linhas.filter((y) => y.campo === "valor" || y.campo === "nome").filter((y) => y.itens.some((i) => achar(i, [m.g]))).flatMap(ditosDe), x.p.conversa, true)));
  if (contra) out.push(contra.sai ? `Você quer mesmo tirar *${contra.g.nome}*?` : "Quer que eu mude mesmo?");
  const temDono = (m: Mexe) => (x.p.aParte ?? []).some((y) => foiDito(y.valor, x.l.dito) && (m.total == null || Math.abs(m.total - y.valor) > 0.004));
  const novo = mexe.find((m) => !m.sai && !m.partes && !temDono(m) && outroGasto(m.g, f, x.linhas.some((y) => y.campo === "valor" && /^\s*\+|\+\s*\d/.test(y.para)))), solto = mexe.find((m) => deOutro(m, x, f)), doCartao = mexe.find((m) => m.sai && TIRA_DO_CARTAO.test(f) && !/\b(?:devolv|cancel|estorn|desist|nao comprei|repetid|duplicad)/.test(inteiro));
  if (novo) out.push(`É para mudar ${qualE(novo.g, x.hoje)}, ou é um gasto novo?`);
  else if (solto && !out.length) out.push(`É ${qualE(solto.g, x.hoje)}, de ${money(solto.g.total)}, mesmo?`);
  if (doCartao) out.push(`É para apagar *${doCartao.g.nome}* de vez, ou só não foi no cartão?`);
  if (!contra && !CONDICAO.test(f) && mexe.some((m) => !m.partes) && (AINDA_VAI.test(f) || NAO_LEMBRA.test(inteiro))) out.push(`Quer que eu ${tira.length === mexe.length ? "tire" : "mude"} agora?`);
  // "41 ou 42", "metade no pix e metade no dinheiro": o valor não está dito
  const semValor = mexe.find((m) => m.total != null && (/\d ou (?:uns |umas |r\$ ?)?\d/.test(f) || /\bmetade (?:foi )?(?:n[oa]|em|de|com o) (?:pix|dinheiro|debito|credito|cartao)\b/.test(f)));
  if (semValor) out.push(`O valor é *${money(semValor.total!)}* mesmo?`);
  else for (const m of mexe) if (m.total != null && !g1(m, f)) { out.push(`O valor é *${money(m.total)}* mesmo?`); break; }
  const banco = tira.filter((m) => m.g.doBanco);
  if (banco.length) out.push(`${eLista([...new Set(banco.map((m) => `*${m.g.nome}*`))])} ${banco.length > 1 ? "vieram" : "veio"} ${banco.some((m) => m.g.doBanco === "fatura") ? "da fatura" : "do extrato"} do banco. Se eu tirar, o app fica diferente do banco.`);
  if (CONDICAO.test(f)) out.push("Isso já vale, ou só se acontecer? Eu ainda não guardo pedido com “se”.");
  else if (!contra && emDuvida(f, [])) out.push("Quer que eu mude mesmo?");
  // ("tira a lavanderia e o churrasco": os dois nomes, com todas as letras)
  const ditos = tira.length === 2 && !banco.length && !out.length && !TUDO.test(f) && TIRA_ISSO.test(inteiro) && !/[?]|\bou\b/.test(f) && tira.every((m) => falou(m.g.nome, ditas) && !x.gastos.some((o) => o !== m.g && !tira.some((k) => k.g === o) && falou(o.nome, ditas))) && fold(tira[0].g.nome) !== fold(tira[1].g.nome);
  if (tira.length > 1 && !ditos) out.push(`Tiro ${tira.length === 2 ? "os dois" : `os ${tira.length}`}?`);
  else if (mexe.length >= 5) out.push(`São ${mexe.length} de uma vez.`);
  if (leve && !out.length) out.push("Entendi certo?");
  return [...new Set(out)];
}
/** O valor novo faz sentido? O número que ela só disse como dia, e o que ficou dez vezes maior ou menor, não. */
function g1(m: Mexe, f: string): boolean {
  const v = m.total!, noDia = new RegExp(`\\b(?:n?os? )?dias? ${v}\\b`, "g");
  if (Number.isInteger(v) && v <= 31 && noDia.test(f) && !new RegExp(`(?<![\\d.,])${v}(?![\\d]|[.,]\\d)`).test(f.replace(noDia, " "))) return false;
  return v / m.g.total < 10 && m.g.total / v < 10;
}
/** "Tudo de ontem", e um ficou de fora: ela fica sabendo qual. */
function ficaram(mexe: Mexe[], x: Leu): string {
  if (!TUDO.test(x.l.dito.f) || mexe.length < 1) return "";
  const dias = diasDitos(x.p.texto, x.hoje), ditas = tokens(x.p.texto), nomes = mexe.filter((m) => falou(m.g.nome, ditas)).map((m) => m.g.nome), alvos = mexe.map((m) => m.g), mes = `${monthKeyOf(x.hoje)}-01`;
  const fora = x.gastos.filter((g) => !alvos.includes(g) && !x.jaAssim.includes(g) && !mexe.some((m) => m.dobro === g) && (nomes.length ? nomes.some((n) => mesmoNome(n, g.nome)) && (dias.size ? true : g.data >= mes) && g.data >= mes : dias.has(g.data)));
  return fora.length ? `${fora.length > 1 ? "Ficam como estão" : "Fica como está"}: ${fora.slice(0, 6).map((g) => `${g.nome} (${money(g.total)}, ${g.data === x.hoje ? "hoje" : `dia ${g.dia}`})`).join(", ")}${fora.length > 6 ? ` e mais ${fora.length - 6}` : ""}.` : "";
}
/** Faz o que ela pediu nos gastos, tudo ou nada. Na dúvida deixa a pergunta em `d.esperando` e não muda mais nada. */
function fazerGastos(d: Doc, p: PedidoDePlano, hoje: string): RespostaDoPlano {
  const gastos = gastosDela(d), faltou = p.plano.naoDeu ? FALTOU[p.plano.naoDeu] : "", ainda = p.comOutras ? "Isto eu ainda não mudei." : "Ainda não mudei nada.";
  // ("o iFood foi o Leo que pagou, eu só devolvi 20": o gasto novo é da mesma conversa, e espera a resposta junto)
  const juntas = (p.juntas ?? []).flatMap((i) => (i.kind === "gasto" && i.valor ? [`*${i.descricao}*, de *${money(i.valor)}*`] : [])), depois = juntas.length ? [`Depois da sua resposta, eu anoto ${eLista(juntas)}.`] : [];
  const espera = (plano: PlanoEsperando) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano: { ...plano, ...(juntas.length ? { nao: `Certo, ficou tudo como estava, e eu não anotei ${eLista(juntas)}.` } : {}) } }; };
  const preparar = (cruas: Mudanca[], sei: boolean, vistos: Record<string, string>) => {
    const l: Leitura = { hoje, itens: gastos, dito: oQueDisse(p.texto, p.conversa, hoje), duvidas: [], jaAssim: [], naoDeve: [] }, { linhas, fica } = semODobro(cruas, gastos, l.dito.f, hoje), alvos = [...new Set(linhas.flatMap((m) => m.itens.map((i) => achar(i, gastos))))].filter((g) => g != null), x: Leu = { l, hoje, d, cartoes: listaCartoes(d.settings), gastos, linhas, naoFiz: [], jaAssim: [], p };
    // juntar dois num só: o valor somado é o app que faz
    if (JUNTAR.test(l.dito.f)) l.dito.numeros.push(...alvos.map((g) => g.total));
    if (alvos.some((g) => vistos[g.codigo] != null && vistos[g.codigo] !== g.marca)) throw new Recusa("isso mudou enquanto a gente conversava. Me manda de novo?");
    if (!sei && !fica.size) for (const g of alvos) {
      const outros = outrosIguais(g, x, alvos);
      if (!outros.length) continue;
      const quais = [g, ...outros].filter((o, k, l) => l.indexOf(o) === k).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id), com = (o: Gasto) => linhas.map((m) => ({ ...m, itens: m.itens.map((i) => (achar(i, [g]) ? citar(o) : i)) })), como = (o: Gasto) => `${money(o.total)}, ${o.data === hoje ? "hoje" : o.data === addDays(hoje, -1) ? "ontem" : `dia ${o.dia}`}${o.mes < monthKeyOf(hoje) ? ` de ${mesDele(o.mes)}` : ""}`, mesmos = quais.some((o) => quais.some((y) => y !== o && y.total === o.total));
      throw new Pergunta(`Aqui tem ${eLista([...new Set(quais.map((o) => `*${o.nome}*`))])} ${quais.length === 2 ? "duas" : quais.length} vezes: ${eLista(quais.slice(0, 5).map((o) => `*${money(o.total)}*, ${como(o).split(", ").slice(1).join(", ")}`))}. De qual você fala?`, quais.map((o) => ({ titulo: cortar(mesmos ? maiuscula(como(o).split(", ").slice(1).join(" ")) : money(o.total), 20), texto: como(o).replace(/\u00a0/g, " "), linhas: com(o), qual: { valor: o.total, dia: o.dia } })));
    }
    const mexe = ler(x);
    for (const m of mexe) { const outro = fica.get(m.g.codigo); if (m.sai && outro) m.dobro = outro; }
    const copia = structuredClone(d), antes = structuredClone(d), feito = aplicar(copia, mexe, hoje);
    if (mexe.length) conferir(antes, copia, mexe, feito);
    const ditas = mexe.map((m, k) => contar(m, antes, copia, feito.novas[k], hoje, mexe.length > 1)), notas = [...feito.criou.map((c) => `O grupo *${c}* é novo.`), ...(mexe.length ? nosMeses(antes, copia, feito.mantidas, hoje) : []), ...(!x.cartoes.length && mexe.some((m) => m.como?.forma === "credito") ? ["No cartão, entra nas contas quando você pagar a fatura."] : []), ...(mexe.some((m) => antesDoCartao(antes, m)?.noTotal) ? ["Essa compra já está no total da fatura que você me disse, e não soma de novo."] : [])];
    return { x, mexe, antes, copia, viu: ditas.join("\n"), notas };
  };
  const vistosDe = (l: Mudanca[]) => Object.fromEntries(l.flatMap((m) => m.itens.map((i) => achar(i, gastos))).flatMap((g) => (g ? [[g.codigo, g.marca] as const] : [])));
  try {
    const { x, mexe, antes, viu, notas } = preparar(p.plano.mudancas, Boolean(p.sei) || p.viu != null, p.vistos), emLista = mexe.length > 1 ? viu.replace(/^/gm, "• ") : viu;
    if (!mexe.length) return { texto: [...x.naoFiz, ...(x.jaAssim.length ? [[...new Set(x.jaAssim)].map((g) => `${qualE(g, hoje)} já está assim: ${money(g.total)}, ${g.cat}${comoPagou(g.b, x.cartoes) ? `, ${comoPagou(g.b, x.cartoes)}` : ""}.`).join("\n")] : []), ...(faltou ? [comPonto(`O resto eu não fiz: ${faltou}`)] : [])].join("\n\n") || comPonto(maiuscula(NAO_BATEU)), undo: [] };
    const repetiu = p.viu == null ? jaDisseIsso(d, p) : null, razoes = p.viu === viu ? [] : repetiu ? [repetiu.texto] : [...(p.viu != null ? ["Mudou desde que eu perguntei."] : []), ...x.l.duvidas.map((y) => y.texto), ...porque(mexe, x, Boolean(p.leve))].filter((y, k, l) => l.indexOf(y) === k), resto = ficaram(mexe, x);
    if (razoes.length) {
      const tudoSai = mexe.every((m) => m.sai), pergunta = `${razoes.join(" ")}${/\?$/.test(razoes[razoes.length - 1]) ? "" : ` Posso ${tudoSai ? "tirar" : "mudar"}?`}`, texto = [`${ainda} ${mexe.length > 1 ? "Entendi assim" : "Entendi"}:\n${emLista}`, ...(((l) => (l.length ? [l.join("\n")] : []))(notas.filter((y) => !/^O grupo /.test(y) || !/ Crio\?/.test(razoes.join(" "))))), ...(resto ? [resto] : []), ...x.naoFiz, ...(faltou ? [comPonto(`O resto eu não faço: ${faltou}`)] : []), ...depois, pergunta].join("\n\n"), sim = tudoSai ? { titulo: "Pode tirar", texto: "pode tirar" } : { titulo: "Pode mudar", texto: "pode mudar" };
      espera({ pergunta: `${viu} ${pergunta}`.replace(/\*/g, ""), opcoes: [{ texto: sim.texto, pedido: { ...p, viu, vistos: vistosDe(p.plano.mudancas) } }] });
      return { texto, pergunta: texto, undo: [], botoes: [sim, { titulo: "Deixa como está", texto: DEIXA }] };
    }
    if (d.esperando?.plano || d.esperando?.semAnotar || d.esperando?.sim) delete d.esperando;
    const undo = aplicar(d, mexe, hoje).undo, livre = (y: Doc) => { const m = computeAll(datasetOf(y), hoje).months.find((k) => k.key === monthKeyOf(hoje)); return m ? livreDoMes(m).livre : 0; }, anota = vaoDevolver(mexe, p.texto, hoje), oferta = p.semOferta || anota.length ? null : parteDosOutros(mexe, p.texto), so = mexe.length === 1 ? mexe[0] : null;
    // (a parte de alguém no que veio do banco: aqui não mudou nada, e a oferta é o que muda)
    const parado = !undo.length, sempre = oferta || anota.length || p.semOferta || faltou || x.naoFiz.length || p.comOutras || parado ? undefined : sempreAssim(mexe, x);
    const saida = [`${parado ? "" : `${mexe.every((m) => m.sai) ? "Tirei" : "Mudei"}:${mexe.length > 1 ? "\n" : " "}`}${emLista}`, ...(notas.length ? [notas.join("\n")] : []), ...(resto ? [resto.replace(/^Ficam como estão/, "Ficaram como estavam").replace(/^Fica como está/, "Ficou como estava")] : []), ...x.naoFiz, ...(faltou ? [comPonto(`O resto eu não fiz: ${faltou}`)] : []), ...(oferta ? [oferta.texto] : sempre ? [SEMPRE_ASSIM] : [])];
    if (oferta) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: oferta.frase };
    return { texto: saida.join("\n\n"), undo, ...(anota.length ? { anota } : {}), ...(so && !parado ? { item: { id: so.g.codigo, nome: so.nome ?? so.g.nome } } : {}), feito: parado ? undefined : viu.replace(/\*/g, "").replace(/\n/g, " ").replace(/\.$/, ""), noMes: Math.abs(livre(antes) - livre(d)) > 0.004 || undo.some((u) => u.op === "restoreBill" && u.row.valor !== d.bills.find((b) => b.id === u.row.id)?.valor), ...(oferta ? { pergunta: oferta.texto, botoes: [{ titulo: "Pode anotar", texto: oferta.frase }, { titulo: "Não precisa", texto: DEIXA }] } : sempre ? { pergunta: SEMPRE_ASSIM, botoes: sempre } : {}) };
  } catch (e) {
    if (e instanceof Pergunta) {
      const pedidos = e.opcoes.map((o) => ({ ...o, pedido: { ...p, plano: { ...p.plano, mudancas: o.linhas }, /* (o cartão que ela escolheu no botão foi dito) */ ...(/^foi no /.test(o.texto) ? { conversa: [...p.conversa, o.texto] } : {}), vistos: vistosDe(o.linhas), sei: true as const, viu: undefined } })), botoes = pedidos.slice(0, 3), texto = [`${ainda}${depois.length ? ` ${depois[0]}` : ""}`, e.texto].join(depois.length ? "\n\n" : " ");
      espera({ pergunta: e.texto.replace(/\*/g, ""), opcoes: botoes.map((o) => ({ texto: o.texto, pedido: o.pedido })), ...(pedidos.every((o) => o.qual) ? { qual: pedidos.map((o) => ({ ...o.qual!, pedido: o.pedido })) } : {}) });
      return { texto, pergunta: texto, undo: [], botoes: [...botoes.map(({ titulo, texto: t }) => ({ titulo, texto: t })), ...(botoes.length < 3 ? [{ titulo: "Deixa como está", texto: DEIXA }] : [])] };
    }
    if (!(e instanceof Recusa)) throw e;
    if (e.message === NAO_BATEU) return { texto: `${p.comOutras ? "Uma parte eu não consegui fazer" : "Não consegui mudar isso"}. ${maiuscula(NAO_BATEU)}?`, undo: [] };
    return { texto: `${p.comOutras ? "Uma parte eu não fiz" : "Não mudei nada"}: ${comPonto(e.message)}${faltou ? ` ${comPonto(maiuscula(faltou))}` : ""}`, undo: [] };
  }
}

const SEMPRE_ASSIM = "Se for sempre, toque em *Sempre assim*.";
/** Só o grupo mudou, de tudo o que tem este nome, e ela não falou de um dia só: "É sempre assim?", como no gasto que ela acabou de anotar (separar.ts). */
function sempreAssim(mexe: Mexe[], x: Leu): RespostaDoPlano["botoes"] {
  const { g, cat } = mexe[0], nome = g.nome.trim().toLowerCase(), f = x.l.dito.f;
  if (!cat || !mexe.every((m) => m.cat === cat && fold(m.g.nome) === fold(g.nome) && m.nome == null && m.total == null && m.data == null && !m.como && !m.partes && !m.sai)) return undefined;
  if (!/^[^\d]{2,34}$/.test(nome) || nome === "gasto" || diasDitos(x.p.texto, x.hoje).size || /\b(?:so|somente|apenas) (?:d?ess[ea]|est[ea]|dest[ea])\b|\b(?:dessa|desta) vez\b/.test(f)) return undefined;
  const deles = (x.d.categoriasProprias ?? []).includes(cat) || x.d.separa?.grupos.includes(cat);
  return [{ titulo: "Sempre assim", texto: (deles || mexe[0].grupoNovo) && g.cat !== "Outros" ? `${nome} é ${cat.toLowerCase()}, não é ${g.cat.toLowerCase()}` : `${nome} é sempre ${cat}` }];
}

/**
 * "O iFood quem pagou foi o Leo, eu só devolvi 20 para ele": o gasto novo e o que muda são do mesmo assunto. O que já estava anotado é mexido
 * primeiro (o de agora não vira "o outro iFood"), e, se o app ainda vai perguntar, o gasto novo espera a resposta: nada fica pela metade.
 */
export function segurar(d: Doc, lista: Intent[], hoje: string): Intent[] {
  const k = lista.findIndex((i) => i.kind === "mudancas"), plano = lista[k];
  if (plano?.kind !== "mudancas") return lista;
  const { juntas: _j, ...pedido } = plano.pedido, { gastos } = separar(pedido.plano), nomes = gastos.flatMap((m) => m.itens.map((i) => i.replace(/^\s*P\s?\d+\s*/, ""))), dela = (i: Intent) => i.kind === "gasto" && nomes.some((n) => mesmoAssunto(i.descricao, n)), juntas = [...(plano.pedido.juntas ?? []), ...lista.filter(dela)];
  if (!gastos.length || !juntas.length) return lista;
  // ("o mercado de ontem foi 200, e hoje gastei mais 40 no mercado": o "mais 40" já tem dono, e não há o que perguntar)
  pedido.aParte = juntas.flatMap((i) => (i.kind === "gasto" && i.valor ? [{ valor: i.valor, data: i.data }] : []));
  const copia = structuredClone(d); copia.esperando = undefined;
  fazerGastos(copia, { ...pedido, plano: { mudancas: gastos, naoDeu: "" }, comOutras: true }, hoje);
  const outros = lista.filter((i) => i !== plano && !dela(i)), aqui = outros.filter((i) => lista.indexOf(i) < k).length;
  if (oQuePerguntou(copia) !== "duvida") return [...outros.slice(0, aqui), { ...plano, pedido }, ...juntas, ...outros.slice(aqui)];
  const { comOutras: _c, ...so } = pedido;
  return outros.toSpliced(aqui, 0, { ...plano, pedido: { ...(outros.some((i) => i.kind !== "conversa" && i.kind !== "retorno") ? pedido : so), juntas } });
}
/** "Estornaram o iFood", sem o valor: o que quem leu pôs é o do gasto. Foi ele inteiro? */
export function estornoSemValor(acoes: Intent[], gastos: Gasto[], texto: string): { texto: string; frase: string; sim: string; botoes: { titulo: string; texto: string }[] } | null {
  const [i, ...mais] = acoes, ditas = tokens(texto);
  if (i?.kind !== "recebimento" || !i.valor || mais.length || !VOLTOU.test(fold(texto)) || NAO_VOLTOU.test(fold(texto)) || oQueDisse(texto, [], "2026-01-01").numeros.length) return null;
  const deles = gastos.filter((g) => falou(g.nome, ditas)), [g] = deles;
  if (deles.length !== 1 || Math.abs(g.total - i.valor) > 0.004) return null;
  const frase = `recebi {v} de estorno do ${g.nome.toLowerCase()}`, sim = frase.replace("{v}", numero(g.total));
  return { frase, sim, texto: `Foram os *${money(g.total)}* inteiros? Se foi outro valor, mande só o número.`, botoes: [{ titulo: "Sim, inteiros", texto: sim }, { titulo: "Deixa como está", texto: DEIXA }] };
}
/** A linha que fala de um gasto e de uma conta juntos vira duas: cada uma segue o seu caminho. */
function separar(plano: Plano): { gastos: Mudanca[]; outras: Mudanca[] } {
  const lado = (deGasto: boolean) => plano.mudancas.flatMap((m) => { const itens = m.itens.filter((i) => ehDoGasto(i) === deGasto); return itens.length || (!m.itens.length && !deGasto) ? [{ ...m, itens }] : []; });
  return { gastos: lado(true), outras: lado(false) };
}
const oQuePerguntou = (d: Doc): "duvida" | "oferta" | null => (d.esperando?.plano && !d.esperando.plano.oferta && !d.esperando.plano.jaFez ? "duvida" : d.esperando?.plano || d.esperando?.sim ? "oferta" : null);
/** As mudanças que não mexem na mesma coisa, cada grupo de um lado: "mandei 700 pra tia" e "quitei o cheque especial". */
function soltas(linhas: Mudanca[]): Mudanca[][] {
  const grupos: { itens: Set<string>; linhas: Mudanca[] }[] = [], cod = (i: string) => i.match(/^\s*[A-Z]\s?\d+/)?.[0].replace(/\s/g, "") ?? i;
  for (const m of linhas) {
    const meus = grupos.filter((g) => m.itens.some((i) => g.itens.has(cod(i)))), novo = { itens: new Set([...meus.flatMap((g) => [...g.itens]), ...m.itens.map(cod)]), linhas: [...meus.flatMap((g) => g.linhas), m] };
    grupos.splice(0, grupos.length, ...grupos.filter((g) => !meus.includes(g)), novo);
  }
  return grupos.map((g) => linhas.filter((m) => g.linhas.includes(m)));
}
/** "A aula e a comissão não caíram" é uma linha só, com dois nomes: cada nome é uma parte. (o que se soma ou se divide entre os nomes continua junto) */
const porNome = (linhas: Mudanca[]): Mudanca[] => linhas.flatMap((m) => (m.itens.length > 1 && (m.faz === "apagar" || (m.faz === "mudar" && m.campo === "feito")) ? m.itens.map((i) => ({ ...m, itens: [i] })) : [m]));
/** O plano inteiro: os gastos aqui, o resto em mudancas.ts. Se só um dos dois tem dúvida, o outro é feito, e a pergunta fica no ar, por último. */
export function executarTudo(d: Doc, pedido: PedidoDePlano, hoje: string, receber: Receber, marcar?: Marcar): RespostaDoPlano {
  // ("os juros do rotativo agora são 12%": diz o que não faz)
  if (!pedido.plano.mudancas.length && pedido.plano.naoDeu === "outro" && /\bjuros\b|\btaxa\b/.test(fold(pedido.texto))) {
    const ditas = tokens(pedido.texto), todas = dividasDela(d, hoje), deles = todas.filter((x) => falou(x.nome, ditas)), x = deles.length === 1 ? deles[0] : todas.length === 1 ? todas[0] : null;
    if (x) return { texto: `${pedido.comOutras ? "Uma parte eu não fiz: os" : "Os"} juros ${doNome(x.nome)} *${x.nome}* eu ainda não mudo por aqui.`, undo: [] };
  }
  if (!pedido.plano.mudancas.length && pedido.plano.naoDeu === "outro" && DOIS_JEITOS.test(fold(pedido.texto))) {
    const ditas = tokens(pedido.texto), g = gastosDela(d).find((x) => falou(x.nome, ditas));
    if (g) return { texto: comPonto(maiuscula(doisJeitos(g, pedido.texto))), undo: [] };
  }
  const { gastos, outras: semGastos } = separar(pedido.plano), dividas = semGastos.filter((m) => m.itens.some(ehDaDivida)), outras = semGastos.filter((m) => !dividas.includes(m));
  const diasDeOutra = outras.filter((m) => m.campo === "dia" || m.campo === "mes" || m.faz === "dividir").flatMap((m) => [...m.para.matchAll(/20\d\d-\d\d-(\d\d)|(?<![\d.,-])(\d{1,2})(?![\d.,-])/g)].map((x) => String(Number(x[1] ?? x[2]))));
  // cada lado, com quem faz. (o que não deu vai com o último deles)
  const lados = [
    { linhas: gastos, mais: { diasDeOutra } as Partial<PedidoDePlano>, faz: (x: Doc, p: PedidoDePlano) => comONome(x, fazerGastos(x, p, hoje)) },
    { linhas: dividas, mais: {}, faz: (x: Doc, p: PedidoDePlano) => nasDividas(x, p, hoje) },
    { linhas: outras, mais: {}, faz: (x: Doc, p: PedidoDePlano) => {
      const eram = structuredClone(x.dividas ?? []), r = executarPlano(x, p, hoje, receber, marcar), nota = r.undo.length ? comoADividaAndou(eram, x) : "", [primeiro, ...resto] = r.texto.split("\n\n");
      return nota ? { ...r, texto: [`${primeiro}\n${nota}`, ...resto].join("\n\n") } : r;
    } },
  ].filter((l) => l.linhas.length);
  if (!lados.length) return executarPlano(d, pedido, hoje, receber, marcar);
  // ("paguei o consignado e mais 100": a parcela primeiro, com os juros do que ela devia, e o que foi a mais depois. Igual a dizer em duas mensagens)
  const eDe = (m: Mudanca, codigo: string) => m.itens.some((t) => t.replace(/\s+/g, "").startsWith(codigo) && !/^\d/.test(t.replace(/\s+/g, "").slice(codigo.length)));
  if (dividasDela(d, hoje).some((i) => i.conta && dividas.some((m) => eDe(m, i.codigo) && m.faz === "dividir" && /\bpag/.test(fold(m.para))) && outras.some((m) => eDe(m, `C${i.conta!.id}`) && m.campo === "feito" && /^sim/.test(fold(m.para))))) lados.sort((a, b) => Number(a.linhas === dividas) - Number(b.linhas === dividas));
  // "Mandei 700 pra tia, quitei o cheque especial": os 700 estão claros, e só o cheque tem pergunta. O que está certo é feito, e a pergunta é só do resto
  const responde = pedido.viu != null || pedido.parte || pedido.juntou || pedido.diz || pedido.troca || pedido.ou || pedido.juntas;
  if (!responde) for (const l of [...lados]) {
    const como = (linhas: Mudanca[], x = structuredClone(d)) => { x.esperando = undefined; const r = l.faz(x, { ...pedido, plano: { mudancas: linhas, naoDeu: "" }, comOutras: true, semOferta: true, ...l.mais }); return { perguntou: oQuePerguntou(x) === "duvida", fez: r.undo.length > 0 }; }, linhas = porNome(l.linhas), trocadas = l.linhas === dividas ? asTrocadas(pedido.texto, dividasDela(d, hoje), hoje) : [], daTroca = (g: Mudanca[]) => g.some((m) => (m.campo === "feito" || m.faz === "apagar") && trocadas.some((c) => eDe(m, c))), separadas = soltas(linhas), juntas = separadas.filter(daTroca), grupos = juntas.length > 1 ? [...separadas.filter((g) => !daTroca(g)), linhas.filter((m) => juntas.some((g) => g.includes(m)))] : separadas;
    if (grupos.length < 2 || !como(l.linhas).perguntou) continue;
    const certos = grupos.filter((g) => { const r = como(g); return r.fez && !r.perguntou; }).flat(), certas = linhas.filter((m) => certos.includes(m)), resto = linhas.filter((m) => !certos.includes(m));
    if (!certas.length || !resto.length) continue;
    const x = structuredClone(d), junto = como(certas, x);
    if (junto.fez && !junto.perguntou) lados.splice(lados.indexOf(l), 1, { ...l, linhas: certas }, { ...l, linhas: resto, mais: { ...l.mais, feitas: [...(pedido.feitas ?? []), ...certas] } });
  }
  if (lados.length === 1) return lados[0].faz(d, { ...pedido, plano: { ...pedido.plano, mudancas: lados[0].linhas } });
  // (o que um lado muda no outro, como a conta da parcela que ficou menor com o dinheiro a mais, não é ela mexendo no meio da conversa)
  let vistos = pedido.vistos;
  const marcas = (): Record<string, string> => Object.fromEntries([...gastosDela(d), ...dividasDela(d, hoje), ...itensDoPlano(d, computeAll(datasetOf(d), hoje), hoje)].map((i) => [i.codigo, i.marca]));
  const faz = (l: (typeof lados)[number], mais: Partial<PedidoDePlano> = {}) => { const antes = marcas(), r = l.faz(d, { ...doLado(l), ...mais }), depois = r.undo.length ? marcas() : antes; vistos = Object.fromEntries(Object.entries(vistos).map(([k, v]) => [k, v === antes[k] ? depois[k] ?? v : v])); return r; };
  const doLado = (l: (typeof lados)[number]): PedidoDePlano => ({ ...pedido, vistos, plano: { mudancas: l.linhas, naoDeu: l === lados.at(-1) ? pedido.plano.naoDeu : "" }, comOutras: true, ...l.mais });
  const no = lados.map((l) => { const x = structuredClone(d); x.esperando = undefined; l.faz(x, doLado(l)); return oQuePerguntou(x); });
  // (a pergunta, ou a oferta, vem por último, e é uma só)
  const k = no.lastIndexOf("duvida") >= 0 ? no.lastIndexOf("duvida") : no.indexOf("oferta") >= 0 ? no.indexOf("oferta") : lados.length - 1;
  const junta = (a: RespostaDoPlano, b: RespostaDoPlano): RespostaDoPlano => ({ ...b, texto: `${a.texto}\n\n${b.texto}`, undo: [...a.undo, ...b.undo], feito: [a.feito, b.feito].filter(Boolean).join("; ") || undefined, noMes: a.noMes || b.noMes, caiu: [...(a.caiu ?? []), ...(b.caiu ?? [])], anota: [...(a.anota ?? []), ...(b.anota ?? [])], item: undefined });
  const partes = lados.map((l, n) => ({ l, n })).filter(({ n }) => n !== k).map(({ l, n }): RespostaDoPlano => {
    if (no[n] !== "duvida") return faz(l, { semOferta: true });
    const nomes = [...new Set(l.linhas.flatMap((m) => m.itens.map((i) => i.replace(/^\s*[A-Z]\s?\d+\s*/, ""))))];
    return { texto: `De ${eLista(nomes.map((n) => `*${n}*`))} eu ainda não mudei nada. Depois desta resposta, me manda de novo só essa parte?`, undo: [] };
  });
  const ultimo = faz(lados[k]), plano = d.esperando?.plano;
  // (a resposta faz só o resto: o que já está anotado não é a mesma frase de novo)
  if (plano && partes.some((x) => x.undo.length)) for (const x of [...plano.opcoes.map((o) => o.pedido), plano.quanto, plano.dia, plano.nova]) if (x) x.resto = true;
  const r = [...partes, ultimo].reduce(junta);
  // (pagou a parcela e mais um tanto: quanto falta é dito uma vez só, no fim)
  return { ...r, texto: [...r.texto.matchAll(/^Dívida \*([^*\n]+)\*: faltam /gm)].filter((y) => !r.texto.slice(y.index).includes(", agora faltam ")).reduce((t, [, nome]) => t.replace(new RegExp(`(\\*${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*: [^\\n]*?) Faltavam [^\\n]*?, agora faltam \\*[^*]+\\*\\.`), "$1"), r.texto) };
}
/** O que o cérebro escreveu errado, nos dois lados: é só isso que uma segunda volta conserta. */
export function problemaDoPlanoTodo(plano: Plano, itens: ItemDela[], gastos: Gasto[], hoje: string, dividas: ItemDivida[] = []): string | null {
  const { gastos: g, outras: semGastos } = separar(plano), delas = semGastos.filter((m) => m.itens.some(ehDaDivida)), outras = semGastos.filter((m) => !delas.includes(m)), daDivida = delas.length ? problemaDasDividas(delas, dividas, hoje) : null, l: Leitura = { hoje, itens: gastos, dito: oQueDisse("", [], hoje), duvidas: [], jaAssim: [], naoDeve: [] };
  const p: PedidoDePlano = { plano, vistos: {}, texto: "", conversa: [] }, d = { bills: [], settings: {}, categoriasProprias: [], faturasPagas: {} } as unknown as Doc;
  try { if (g.length) ler({ l, hoje, d, cartoes: [], gastos, linhas: g, naoFiz: [], jaAssim: [], p }); } catch (e) { if (e instanceof Recusa && e.formato) return e.message; if (!(e instanceof Recusa) && !(e instanceof Pergunta)) throw e; }
  return daDivida ?? (outras.length ? problemaDoPlano({ ...plano, mudancas: outras }, itens, hoje) : null);
}

const VOLTOU = /\b(?:reembols\w*|estorn\w*|cashback)\b|\b(?:me|mim|nos) devolv(?:eu|eram|ido)\b|\bdevolv(?:eu|eram) (?:o |os |meu |todo )?(?:dinheiro|valor|pix|\d)/, NAO_VOLTOU = /\bnao (?:me |foi |fui |teve |houve |quis\w* )*(?:devolv|reembols|estorn)/;
/**
 * O que é dos gastos sai do plano antes das conferências das contas, e o que veio junto não faz duas vezes a mesma coisa. "Me reembolsaram o
 * táxi" não apaga o táxi: o gasto aconteceu, e o que voltou entra como estorno, do jeito que o app já faz.
 */
export function separarGastos(plano: Plano | undefined, acoes: Intent[], gastos: Gasto[], texto: string): { linhas: Mudanca[]; plano: Plano | undefined; acoes: Intent[] } {
  const { gastos: cruas, outras } = plano ? separar(plano) : { gastos: [], outras: [] };
  if (!plano || !cruas.length) return { linhas: [], plano, acoes };
  const f = comNaoInteiro(fold(texto).replace(/\s+/g, " ")), voltou = VOLTOU.test(f) && !NAO_VOLTOU.test(f), dela = (m: Mudanca) => m.itens.flatMap((i) => achar(i, gastos) ?? []);
  // "o mercado foi 200 e a Bia me devolveu 50": o 200 é do mercado, e o que voltou é outra coisa. "Tira o Uber, e me devolveram 80 do tênis": o Uber sai
  const pedacos = f.split(/[,;.!?]+ | e (?=[a-z])/), doRetorno = tokens(pedacos.filter((t) => VOLTOU.test(t)).join(" ")), noRetorno = (g: Gasto) => tokens(g.nome).some((t) => doRetorno.some((q) => casa(q, t)));
  const aParte = (m: Mudanca) => !dela(m).some(noRetorno) && (m.campo === "valor" ? ditosDe(m).some((n) => pedacos.some((t) => !VOLTOU.test(t) && new RegExp(`\\b(?:foi|deu|custou|saiu|ficou)(?: por| em| de)? (?:r\\$ ?)?${n.replace(",", "[.,]")}(?![\\d]|[.,]\\d)`).test(t))) : ehTirar(m) && gastos.some((g) => !dela(m).includes(g) && noRetorno(g)));
  const vira = voltou ? cruas.filter((m) => (ehTirar(m) || m.campo === "valor" || m.faz === "dividir") && !aParte(m)) : [], linhas = cruas.filter((m) => !vira.includes(m)), jaTem = acoes.some((i) => i.kind === "recebimento");
  const { numeros } = oQueDisse(texto, [], "2026-01-01"), entradas: Intent[] = jaTem ? [] : [...new Set((voltou ? cruas.filter((m) => vira.includes(m) || (m.campo === "valor" && linhas.length === 1)) : []).flatMap(dela))].map((g) => ({ kind: "recebimento", de: `${/\breembols/.test(f) ? "Reembolso" : "Estorno"} (${g.nome})`, valor: numeros.find((n) => n > 0 && n < g.total && !linhas.some((m) => m.campo === "valor" && ditosDe(m).includes(numero(n))) && new RegExp(`(?<!dia )(?<![\\d.,])${numero(n).replace(",", "[.,]")}(?![\\d]|[.,]\\d)(?! ?(?:x\\b|vezes|parcelas))`).test(f)) ?? g.total }));
  // a mesma mudança, dita também como ação: vale a do plano
  const partes = linhas.filter((m) => m.faz === "dividir").flatMap((m) => m.para.split(";").map((t) => fold(t).replace(/^[\d.,/ ]+|^(?:metade|resto)/, "").trim())), alvos = linhas.flatMap(dela), novos = linhas.filter((m) => m.campo === "nome").map((m) => fold(m.para).trim());
  const repete = (i: Intent) => (i.kind === "corrigir" || i.kind === "apagar" ? (i.alvo == null || i.alvo === "gasto") && alvos.some((g) => !i.descricao || mesmoAssunto(i.descricao, g.nome)) : i.kind === "gasto" ? /* ("foi 40 a mais, deu 188": o 40 é o que este subiu, e não outro gasto) */ alvos.some((g) => mesmoAssunto(i.descricao, g.nome) && new RegExp(`(?<![\\d.,])${numero(i.valor).replace(",", "[.,]")} (?:reais |conto )?a mais\\b`).test(f) && linhas.some((m) => m.campo === "valor" && Math.abs((parseValor(m.para) ?? 0) - g.total - i.valor) < 0.005 && m.itens.some((y) => achar(y, [g])))) || partes.some((t) => t && mesmoAssunto(i.descricao, t)) || novos.some((n) => n === fold(i.descricao).trim()) || alvos.some((g) => mesmoAssunto(i.descricao, g.nome) && linhas.some((m) => ((m.campo === "valor" && ditosDe(m).includes(numero(i.valor))) || (m.campo === "forma" && Math.abs(i.valor - g.total) < 0.005) || (m.faz === "apagar" && Math.abs(i.valor - g.total) < 0.005)) && m.itens.some((y) => achar(y, [g])))) : i.kind === "emprestimo" ? linhas.some((m) => m.faz === "dividir" && /\bcom\b/i.test(m.para)) : false);
  return { linhas, plano: outras.length || plano.naoDeu ? { ...plano, mudancas: outras } : undefined, acoes: [...acoes.filter((i) => !repete(i)), ...entradas] };
}
/** O pedido com os dois lados, e como cada um estava na lista que o cérebro leu. */
export function pedidoComGastos(plano: Plano, linhas: Mudanca[], itens: ItemDela[], gastos: Gasto[], texto: string, conversa: string[], dividas: ItemDivida[] = []): PedidoDePlano {
  const p = pedidoDoPlano(plano, itens, texto, conversa);
  return { ...p, plano: { ...plano, mudancas: [...plano.mudancas, ...linhas] }, vistos: { ...p.vistos, ...vistosDasDividas(linhas, dividas), ...Object.fromEntries(linhas.flatMap((m) => m.itens.flatMap((i) => { const g = achar(i, gastos); return g ? [[g.codigo, g.marca] as const] : []; }))) } };
}
/** Os gastos como `voltarAntes` os lê: com o grupo e o jeito de pagar, para "deixa como tava" dizer o que voltou. */
export const gastosParaVoltar = (d: Doc) => { const cartoes = listaCartoes(d.settings); return gastosDela(d).map((g) => ({ ...g, /* (a parcelada que mudou no meio do caminho continua a mesma) */ codigo: `P${(g.antes[0] ?? g.b).id}`, id: (g.antes[0] ?? g.b).id, jeito: [g.cat, comoPagou(g.b, cartoes), g.vezes > 1 ? `${g.vezes}x` : ""].filter(Boolean).join(", ") })); };
