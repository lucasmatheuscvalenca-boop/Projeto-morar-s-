// Mudar, dividir e apagar o que já existe, dito de qualquer jeito. O cérebro só diz O QUÊ (item, campo, valor); aqui o app faz numa
// cópia, confere, grava tudo ou nada e escreve a resposta com o que ficou gravado. Não há lista de frases: uma tabela (PODE) diz o
// que cada tipo de coisa aceita, e as conferências são as mesmas para todos. Por enquanto só no modo teste.
// Falhou uma conferência, nada muda e a resposta diz por quê; na dúvida, pergunta com botões (d.esperando.plano).
import { z } from "zod";
import { datasSemNumero, lerAdiamento } from "./adiado";
import { addDays, addMonths, daysInMonth, monthKeyOf, monthName, parseISO, todayISO } from "./dates";
import { faltaComDono, type ComDono } from "./dinheiroComDono";
import { devolver, emAberto, perdoar, type Emprestimo } from "./emprestimos";
import { numerosFalados } from "./falado";
import { computeAll, fixoDeTodoMes, type Computed, type Income, type IncomeView } from "./finance";
import { refDoGanho } from "./ganhosDeAntes";
import { acharItem, itensDela, nomeLimpo, type ItemDela, type Tipo } from "./itens";
import { money, parseValor, r2, valorCabe } from "./money";
import { parseMessage, type Intent } from "./parser";
import { guardarPrevisto } from "./previsto";
import { numerosDitos } from "./quadro";
import { datasetOf, ops, postoNaMeta } from "./repo";
import { ficouNoLugar, numaLinhaSo, numGanhoSo, type DeFora, type PartesDeFora } from "./parteNoutroMes";
import { aParteCaiu, aParteFica, comResposta, faltaDe, lerResposta, parteDe, pelaMetade, perguntaDaParte, perguntaDaTroca, temParte, type EmDuvida, type SeCaiu } from "./parteQueCaiu";
import { mesmoAssunto } from "./sobreMim";
import type { Doc, UndoOp } from "./store";
import { cortar, fold, tokens } from "./text";

// ───────── o que o cérebro devolve ─────────

export const NAO_DEU = ["", "condicao", "mover_mes", "mudar_dia", "pagar_parte", "juntar", "fora_da_lista", "pagar_por_ela", "outro"] as const;
/** Os dois campos a mais da resposta. Nenhum pode ser null: as ações já usam os 16 que a API aceita. */
export const CamposDoPlano = {
  mudancas: z.array(z.object({
    faz: z.enum(["mudar", "dividir", "apagar"]),
    itens: z.array(z.string()),
    campo: z.enum(["valor", "nome", "dia", "mes", "grupo", "feito", ""]),
    para: z.string(),
    vale: z.enum(["so_este", "daqui_em_diante", ""]),
    desde: z.string(),
  })),
  naoDeu: z.enum(NAO_DEU),
};
/** Onde fica o que caiu, quando é a resposta à pergunta da parte: no próprio ganho, ou no que entrou noutro mês (`em`), com o número que já tinha. */
export interface OndeEstava { id?: number; em?: string }
/** `lugar`: quem põe é o app (parteQueCaiu.ts), nunca o cérebro. */
export type Mudanca = z.infer<(typeof CamposDoPlano)["mudancas"]>[number] & { lugar?: OndeEstava };
export interface Plano { mudancas: Mudanca[]; naoDeu: (typeof NAO_DEU)[number] }

export const COMO_MUDAR = `MUDAR O QUE ELA JÁ TEM
Em ITENS (no fim) está o que ela tem a receber (G), a renda que varia (R) e quem deve a ela (E). Para mudar, dividir ou apagar um deles, use "mudancas": nunca "corrigir", "apagar" ou "ganho_fixo" em "acoes", nem uma frase em "comando", para o mesmo item. Um deles caiu ou foi pago inteiro: vai aqui também, em "feito". Caiu com outro valor, coisa nova, contas que ela paga, gastos e perguntas continuam como sempre.
Cada linha de "mudancas" vale para os itens dela, copiados com código e nome ("G12 Comissão"). Dois campos do mesmo item são duas linhas.
- mudar "valor": o número que ela disse ("2800") ou a conta, para o app fazer: "-30", "+50", "-10%", "metade", "dobro", "2x60", "180+200". Nunca escreva o resultado de uma conta sua.
- mudar "dia": "20", ou "+7" (uma semana depois). mudar "mes": "2027-01-10" com o dia; "2027-01" se ela não disse o dia; "+1" para cada um andar um mês e guardar o dia (parcelas de alguém que só começa a pagar depois andam todas).
- mudar "nome": o nome novo inteiro. mudar "feito": "nao" (não caiu, foi engano), "sim", ou o dia em que caiu ("2026-12-11").
- dividir: campo "", e em "para" as partes, separadas por ";": "300 caiu; resto 2026-12-18", "metade caiu; resto", "1/3 2026-12-20; 1/3 2027-01-20; 1/3 2027-02-20". Resto sem dia certo ("semana que vem"): só "resto", sem data.
- apagar: campo e "para" vazios. Só quando ela disse que não vem mais, desistiu ou pediu para tirar.
"vale", só no item de todo mês: "so_este" ou "daqui_em_diante"; "" se não deu para saber (o app pergunta). "desde": o mês em que começa a valer ("2027-01"), se ela disse; senão "".
"Tudo", "todo mundo", "tudo menos X": uma linha com todos os outros que falta receber, G e E, de todo mês ou não. Os de outro mês, só se ela falou dele. Em R só dá para mudar "mes" (não vem agora) e apagar.
"Quem me deve", "o que me devem": só E e a parte que alguém divide com ela ("Parte do Tiago"), nunca salário, comissão, bolsa nem trabalho dela.
"naoDeu": a parte do pedido que não cabe em "mudancas", "acoes" nem "comando" (o resto vai neles, junto), em uma palavra: "condicao" (só vale se outra coisa acontecer: "se não cair até quinta, só vem dia 10"; essa parte não vai em "mudancas"), "mover_mes" (conta que ela paga ir para outro mês), "mudar_dia" (o dia de uma conta só neste mês), "pagar_parte", "juntar" (duas coisas virarem uma), "fora_da_lista", "pagar_por_ela" (pagar, transferir ou cobrar de verdade), "outro". Coube tudo, ou é conversa, desabafo, plano ou conselho: "".
Quem diz o que mudou é o app. Com "mudancas" ou "naoDeu", "resposta" é só uma frase de gente ou "", sem dizer que fez, mudou ou vai fazer.`;

// ───────── ler o plano ─────────

/** Não dá para fazer. `formato`: o cérebro errou o código ou a forma, e ganha uma segunda chance. */
class Recusa extends Error { constructor(m: string, readonly formato = false) { super(m); } }
interface Parte { valor: number; caiu: boolean; mes?: string; dia?: number | null }
/** Tudo que muda num item, já lido e em valores certos. */
interface Novo { item: ItemDela; valor?: number; nome?: string; mes?: string; dia?: number | null; semDia?: true; feito?: "caiu" | "voltou"; /** e em que dia */ disseQuando?: true; partes?: Parte[]; /** uma parte já caiu, e daqui em diante é assim todo mês: as partes dos outros meses */ sempre?: Parte[]; apaga?: true; /** é de todo mês, e ela não disse se é só neste: estas linhas esperam a resposta */ semVale?: Mudanca[]; /** o mês de antes de começar a valer, que fica como estava */ fica?: string; /** o mesmo de todo mês, em qualquer mês, tem a mesma */ serie?: string; /** foi anotado errado: o dinheiro nunca saiu */ engano?: true; /** a parte volta (ou fica) onde estava, e não entra agora */ lugar?: OndeEstava; /** as partes dele que tinham entrado noutro mês */ fora?: PartesDeFora; /** a linha que muda: a do item, ou a do mês em que começa a valer */ alvo?: number | string; /** as linhas que a gravação mexeu */ linhas?: (number | string)[]; /** as contas do valor, como vieram */ contas?: string[]; /** o dia novo, como veio ("30", "+2"): os que mudaram para o mesmo dia, de uma vez */ quando?: string; vale: Mudanca["vale"]; desde: string }
/** O que ela escreveu: é com isto que se confere se o número, a data e o nome saíram dela. */
interface Dito { f: string; perto: string; numeros: number[]; /** os das mensagens de antes, com o que cada uma dizia */ antes: { f: string; numeros: number[] }[]; datas: string[] }
interface Opcao { titulo: string; texto: string; plano: Plano; /** responde tudo: ela já leu o que vai ficar */ certa?: boolean }
interface Duvida { texto: string; opcoes?: Opcao[] }
interface Leitura { hoje: string; itens: ItemDela[]; dito: Dito; duvidas: Duvida[]; /** os de outro mês já foram confirmados */ todos?: boolean; /** "tudo pro dia 30": os que são de outro mês esperam a resposta dela */ outroMes?: Novo[]; /** o mesmo de todo mês, citado em dois meses para a mesma mudança: vale o primeiro */ juntos?: { m: Mudanca; codigo: string }[]; /** o que já está como ela disse: não é mudança nem erro */ jaAssim: { item: ItemDela; como: "" | "já caiu" | "ainda falta receber" }[]; /** ela falou de quem deve a ela, e veio junto o que é dela (o salário, o trabalho): fica como está */ naoDeve: ItemDela[]; /** o que ela escreveu, e o que já respondeu da parte que tinha caído */ pedido?: Pick<PedidoDePlano, "texto" | "parte">; /** os que esperam essa resposta */ naDuvida?: ItemDela[] }

const CONTAGEM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30 };
/** "Cinquentão", "vintinho", "quinhentinhos": o número por trás do jeito de falar. */
const DO_JEITO = /\b(vint|trint|quarent|cinquent|sessent|setent|oitent|novent|duzent|trezent|quatrocent|quinhent|seiscent|setecent|oitocent|novecent)(?:inh[oa]s?|ao|oes|ona)\b/g;
const semOJeito = (t: string) => fold(t).replace(/\b(?:cenzinho|centao|cemzao)\b/g, "cem").replace(DO_JEITO, (_, n: string) => `${n}${n === "vint" ? "e" : n.endsWith("cent") || /^(?:duzent|trezent|quinhent)$/.test(n) ? "os" : "a"}`);
function oQueDisse(texto: string, conversa: string[], hoje: string): Dito {
  const falado = numerosFalados(semOJeito(texto)), f = fold(falado).replace(/\s+/g, " ").trim(), perto = conversa.map((x) => fold(numerosFalados(semOJeito(x)))).join(" \n ");
  const datas = datasSemNumero(texto, hoje);
  if (/\bontem\b/.test(f)) datas.push(addDays(hoje, /\bantes? de ontem\b|\banteontem\b/.test(f) ? -2 : -1));
  const numeros = (t: string, fala: string) => [...numerosDitos([t, fala]), ...fala.split(/[^a-z]+/).flatMap((p) => CONTAGEM[p] ?? []), ...[...fala.matchAll(/\d+/g)].map((m) => Number(m[0]))];
  return { f, perto, datas, numeros: [...numerosDitos([falado]), ...numeros(texto, f)], antes: conversa.map((x) => { const fala = fold(numerosFalados(semOJeito(x))); return { f: fala, numeros: numeros(x, fala) }; }) };
}
const igual = (n: number) => (x: number) => Math.abs(x - n) < 0.005;
/** O número está no que ela disse agora, ou numa mensagem de antes que falava disto ("gastei 123 no mercado" não é o valor da comissão). */
const foiDito = (n: number, d: Dito, x?: ItemDela) => d.numeros.some(igual(n)) || d.antes.some((a) => {
  const ditas = tokens(a.f).filter((p) => !/^\d/.test(p));
  return x && a.numeros.some(igual(n)) && (!ditas.length || tokens(x.nome).some((p) => ditas.some((q) => casa(q, p))));
});
const mesDele = (k: string) => monthName(k).toLowerCase();
const iso = (mes: string, dia: number) => `${mes}-${String(dia).padStart(2, "0")}`;
/** "Segunda", "ontem", "mês que vem", "janeiro", "dia 20": a data que o cérebro escreveu saiu do que ela disse? */
function dataDita(mes: string, dia: number | null, x: ItemDela, l: Leitura): boolean {
  const { f, perto, datas } = l.dito, tudo = `${f} ${perto}`, atual = monthKeyOf(l.hoje);
  if (dia != null && datas.includes(iso(mes, dia))) return true;
  // "uma semana a mais", "atrasou três dias", "empurra um mês": o passo, a partir da data que já estava
  if (dia != null && x.mes && x.dia != null) {
    const dias = Math.round(Math.abs(Date.parse(iso(mes, dia)) - Date.parse(iso(x.mes, x.dia))) / 86400_000), meses = Math.abs(distancia(x.mes, mes)), quantos = (n: number, um: RegExp, mais: RegExp) => (n === 1 ? um.test(f) : mais.test(f) && foiDito(n, l.dito, x));
    if (dias && ((/\bdias?\b/.test(f) && foiDito(dias, l.dito, x)) || (dias % 7 === 0 && quantos(dias / 7, /\bsemana\b/, /\bsemanas\b/)) || (/\bquinzena\b/.test(f) && dias === 15) || (dia === x.dia && quantos(meses, /\bmes\b/, /\bmeses\b/)))) return true;
  }
  // "junto com a da internet": o dia é o de outra coisa dela, que ela citou
  const deOutro = l.itens.some((o) => o !== x && o.dia === dia && o.mes === mes && tokens(o.nome).some((t) => tokens(tudo).includes(t)));
  if (dia != null && dia !== x.dia && !foiDito(dia, l.dito, x) && !deOutro) return false;
  const proximo = dia != null && mes === (dia >= parseISO(l.hoje).d ? atual : addMonths(atual, 1));
  return mes === x.mes || deOutro || proximo || falouDoMes(mes, tudo, atual);
}
/** "Janeiro", "9/1", "mês que vem", "virada do ano", "mês passado". */
function falouDoMes(mes: string, f: string, atual: string): boolean {
  const nome = fold(monthName(mes));
  return new RegExp(`\\b(?:${nome}|${nome.slice(0, 3)}|\\d{1,2}/0?${Number(mes.slice(5))})\\b`).test(f)
    || (mes === addMonths(atual, 1) && /\b(?:mes|ano) que vem\b|\b(?:proximo|outro) (?:mes|ano)\b|\bmes seguinte\b|\bvira\w* (?:o|do) (?:mes|ano)\b|\bano novo\b/.test(f)) || (mes === addMonths(atual, -1) && /\bmes passado\b/.test(f));
}

/** "2800", "-30", "-10%", "metade", "2x60", "180+200", "1/3": quem faz a conta é o app, com os números que ela disse. */
function fazerConta(para: string, base: number, x: ItemDela, l: Leitura): number {
  const t = fold(para).replace(/r\$|reais|\s/g, "").replace(/−/g, "-"), citados: number[] = [];
  const cita = (y: string) => { const v = parseValor(y); if (v == null) throw new Recusa(`"${nomeLimpo(para)}" não é um valor que eu entenda`, true); citados.push(v); return v; };
  let v: number, m: RegExpMatchArray | null;
  if (t === "metade") v = base / 2;
  else if (t === "dobro") v = base * 2;
  else if (t === "triplo") v = base * 3;
  else if ((m = t.match(/^([+-])([\d.,]+)%$/))) v = base * (1 + ((m[1] === "-" ? -1 : 1) * cita(m[2])) / 100);
  else if ((m = t.match(/^([+-])([\d.,]+)$/))) v = base + (m[1] === "-" ? -1 : 1) * cita(m[2]);
  else if ((m = t.match(/^1\/(\d{1,2})$/)) && Number(m[1]) > 1) v = base / cita(m[1]);
  else if ((m = t.match(/^([\d.,]+)[x*]([\d.,]+)$/))) v = cita(m[1]) * cita(m[2]);
  else if (/^[\d.,]+(?:\+[\d.,]+)+$/.test(t)) v = t.split("+").reduce((s, y) => s + cita(y), 0);
  else v = cita(t);
  // (o valor que já é o dele não muda nada, e não precisa ter sido dito)
  if (Math.abs(v - base) > 0.004 && citados.some((y) => !foiDito(y, l.dito, x))) l.duvidas.push({ texto: "O valor está certo?" });
  if (!(r2(v) > 0) || !valorCabe(v)) throw new Recusa("esse valor não dá");
  return r2(v);
}
const DATA = /^(20\d\d-(?:0[1-9]|1[0-2]))(?:-(\d{2}))?$/;
function porData(n: Novo, mes: string | undefined, dia: number | null | undefined) {
  if ((mes != null && n.mes != null && n.mes !== mes) || (dia != null && n.dia != null && n.dia !== dia)) throw new Recusa("são duas datas para a mesma coisa", true);
  if (mes != null) n.mes = mes;
  if (dia !== undefined && !(dia === null && n.dia != null)) n.dia = dia;
}
type Ler = (para: string, n: Novo, l: Leitura) => void;
/**
 * Quem deve sai da lista, ou passa a dever menos: o dinheiro saiu dela de verdade, e não volta para o saldo ("não vai pagar", "só vai
 * pagar 60", "deixa pra lá", ou só "tira"). Volta em um caso: ela diz que não emprestou, ou que anotou errado, e não diz que ele não paga.
 */
const NAO_EMPRESTOU = /\b(?:nao|nunca|so) (?:\w+ )?emprestei\b|\b(?:anot|lanc|coloqu|digit|registr|escrev)\w* (?:\w+ ){0,3}?(?:errad[oa]s?|engano|a mais|sem querer|duas vezes)\b|\bfoi (?:um )?engano\b|\b(?:repetid|duplicad)[oa]s?\b/, NAO_PAGA = /\bnao (?:\w+ ){0,3}?(?:pag|devolv)\w*\b/;
/** "Foram 60 que ele pegou", "emprestei 60": ela diz quanto emprestou, e é o valor novo. "Pegou 100 e só paga 60" não é isso. */
const EMPRESTOU = /\b(?:emprestei|pegou|levou|pediu) (?:\w+ ){0,3}?(?:r\$ ?)?(\d[\d.,]*)|(\d[\d.,]*)(?: reais| conto)? que (?:\w+ ){0,4}?(?:emprestei|pegou|levou|pediu)\b/g;
const nuncaSaiu = (l: Leitura, valor?: number) => !NAO_PAGA.test(l.dito.f) && (NAO_EMPRESTOU.test(l.dito.f) || (valor != null && [...l.dito.f.matchAll(EMPRESTOU)].some((m) => Math.abs((parseValor((m[1] ?? m[2]).replace(/[.,]+$/, "")) ?? 0) - valor) < 0.005)));
/** "+50", "-10%", "metade": parte do valor que já estava. */
const A_PARTIR_DE = /^\s*(?:[+−-]|(?:metade|dobro|triplo)\s*$|1\s*\/)/i;
/** A conta de quanto falta, na resposta à pergunta da parte, é do app: não precisa ter sido dita. */
const daConta = (n: Novo, l: Leitura): Leitura => (n.lugar ? { ...l, duvidas: [] } : l);
/** Duas linhas de valor são feitas na ordem ("agora é 900, mas descontam 50"). A mesma conta duas vezes, ou dois valores, pode ser só um dito duas vezes: pergunta. */
const lerValor: Ler = (para, n, l) => {
  const era = n.valor, conta = para.trim(), v = fazerConta(para, era ?? n.item.total, n.item, daConta(n, l)), relativo = A_PARTIR_DE.test(conta);
  if (era != null && Math.abs(v - era) > 0.004 && (!relativo || n.contas?.includes(conta))) l.duvidas.push({ texto: "O valor está certo?" });
  n.contas = [...(n.contas ?? []), conta];
  n.valor = v;
  if (nuncaSaiu(l, v)) n.engano = true;
};
const lerNome: Ler = (para, n, l) => {
  const nome = nomeLimpo(para).replace(/^\p{Ll}/u, (x) => x.toUpperCase());
  if (nome.length < 2) throw new Recusa("faltou o nome novo", true);
  const ditos = tokens(`${l.dito.f} ${l.dito.perto} ${n.item.nome}`);
  if (tokens(nome).some((t) => !ditos.includes(t))) l.duvidas.push({ texto: "O nome novo é esse?" });
  if (l.itens.some((o) => o.codigo !== n.item.codigo && o.mes === n.item.mes && fold(o.nome) === fold(nome))) l.duvidas.push({ texto: "Você já tem outro com esse nome no mesmo mês." });
  n.nome = nome;
};
const lerData: Ler = (para, n) => {
  const t = para.trim(), x = n.item, passo = t.match(/^[+-]\d{1,3}$/), data = t.match(DATA);
  if (passo) {
    if (!x.mes || x.dia == null) throw new Recusa(`*${x.nome}* não tem dia para eu contar a partir dele`);
    const d = addDays(iso(x.mes, x.dia), Number(t));
    porData(n, d.slice(0, 7), Number(d.slice(8)));
  } else if (data) porData(n, data[1], data[2] ? Number(data[2]) : undefined);
  else if (/^\d{1,2}$/.test(t)) porData(n, undefined, Number(t));
  else throw new Recusa(`"${nomeLimpo(para)}" não é uma data que eu entenda`, true);
};
const lerMes: Ler = (para, n, l) => {
  const t = para.trim(), x = n.item;
  if (!/^[+-]\d{1,2}$/.test(t)) return lerData(para, n, l);
  if (!x.mes) throw new Recusa(`*${x.nome}* não tem data para eu contar a partir dela`);
  const mes = addMonths(x.mes, Number(t)), { y, m } = parseISO(`${mes}-01`);
  porData(n, mes, x.dia == null ? null : Math.min(x.dia, daysInMonth(y, m)));
};
const lerFeito: Ler = (para, n, l) => {
  const t = fold(para).trim(), data = t.match(DATA);
  if (t === "nao") {
    // (de quem já tinha recebido uma parte: "o resto ainda não caiu" não desfaz o que caiu)
    const parte = temParte(n.item) ? aParteCaiu(l.pedido ?? { texto: l.dito.f }, n.item, l.itens) : null;
    if (n.item.total - n.item.falta <= 0.004 || parte === "caiu") { l.jaAssim.push({ item: n.item, como: "ainda falta receber" }); return; }
    n.feito = "voltou";
    if (parte === "pergunta") (l.naDuvida ??= []).push(n.item);
  } else if (t === "sim" || data?.[2]) {
    if (!n.item.falta) { l.jaAssim.push({ item: n.item, como: "já caiu" }); return; }
    n.feito = "caiu";
    if (data) { if (t > l.hoje) throw new Recusa("esse dia ainda não chegou"); porData(n, data[1], Number(data[2])); n.disseQuando = true; }
  } else throw new Recusa(`"${nomeLimpo(para)}" não diz se caiu`, true);
};
/** "300 caiu; resto 2026-12-18": as partes, que somam `falta`. */
function partesDe(para: string, falta: number, x: ItemDela, l: Leitura): Parte[] {
  const lidas = para.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^(.+?)(?:\s+(caiu|hoje|20\d\d-\d{2}(?:-\d{2})?))?$/)!, d = m[2]?.match(DATA), caiu = m[2] === "caiu" || m[2] === "hoje";
    return { valor: /^(?:o )?resto$/.test(fold(m[1])) ? null : fazerConta(m[1], falta, x, l), caiu, ...(d ? { mes: d[1], dia: d[2] ? Number(d[2]) : null } : {}) };
  });
  if (!lidas.length || lidas.filter((p) => p.valor == null).length > 1) throw new Recusa("não entendi as partes", true);
  const soma = r2(lidas.reduce((s, p) => s + (p.valor ?? 0), 0));
  if (!lidas.some((p) => p.valor == null)) {
    // "me deu 300": o resto continua como estava. A sobra do arredondamento (100 em 3) fica na última
    if (lidas.every((p) => p.caiu) && soma < falta - 0.004) lidas.push({ valor: null, caiu: false });
    else if (Math.abs(soma - falta) <= 0.01 * lidas.length) { const u = lidas[lidas.length - 1]; u.valor = r2(u.valor! + falta - soma); }
  }
  const partes = lidas.map((p): Parte => ({ ...p, valor: p.valor ?? r2(falta - soma) }));
  if (Math.abs(r2(partes.reduce((s, p) => s + p.valor, 0)) - falta) > 0.004 || partes.some((p) => p.valor <= 0.004)) throw new Recusa(`de *${x.nome}* faltam ${money(falta)}, e as partes não dão esse valor`);
  if (partes.length < 2) throw new Recusa("faltou dizer as partes", true);
  return partes;
}
/** Uma parte já caiu, ou "1/3 dia 20, 1/3 dia 20 de janeiro…": é uma vez só, espalhada pelos meses. */
const JA_CAIU_PARTE = /\b(?:caiu|hoje)\s*(?:;|$)/, partesDeUmaVez = (para: string) => { const dias = [...para.matchAll(/20\d\d-\d{2}-(\d{2})/g)].map((m) => m[1]); return JA_CAIU_PARTE.test(para) || new Set(dias).size < dias.length; };
const lerPartes: Ler = (para, n, l) => {
  const x = n.item, inteiro = n.valor ?? x.total, falta = n.feito === "voltou" ? inteiro : r2(inteiro - (x.total - x.falta)), caiu = JA_CAIU_PARTE.test(para), semDia = /\bresto\s*(?:;|$)/.test(fold(para));
  if (n.feito === "caiu") throw new Recusa(`*${x.nome}* caiu inteiro, ou só uma parte?`, true);
  if (x.fixo && caiu && semDia) n.vale = "so_este";
  if (adiante(n) && !caiu) { n.partes = partesDe(para, inteiro, x, l); return; }
  if (falta <= 0.004) throw new Recusa(`*${x.nome}* já caiu inteiro`);
  n.partes = partesDe(para, falta, x, daConta(n, l));
  // "100 hoje e o resto dia 28, todo mês": este mês fica com o que caiu, e os outros com as mesmas partes, nos mesmos dias
  if (adiante(n)) { n.sempre = partesDe(para, inteiro, x, l).map((p) => ({ ...p, caiu: false, ...(p.caiu ? { dia: parseISO(l.hoje).d } : {}) })); n.vale = "so_este"; }
};
/** Ela disse que é para sair, ou que não vem mais? Sem isso o app pergunta antes de tirar. */
const TIROU = /\b(?:apag|tir[aeoi]|cancel|desist|esquec|exclu|remov|delet|sumi|perd|acab|encerr|zer|risc|descart|quebr|falh|morr)|\bsome\b|\bja era\b|\bdeixa (?:pra|para) la\b|\bdeu (?:errado|ruim|pra tras|para tras)\b|\bnao (?:vai|vou|vem|quer|recebo|ganho|tenho|existe|tem|rolou|deu|vao|consegu\w+|fechou|precisa|conta)\b/;
const lerApagar: Ler = (_para, n, l) => {
  if (!TIROU.test(l.dito.f)) l.duvidas.push({ texto: "É para tirar mesmo?" });
  n.apaga = true;
  if (nuncaSaiu(l)) n.engano = true;
};

// ───────── a tabela: o que cada tipo aceita, e quem grava ─────────

type Oque = Mudanca["campo"] | "dividir" | "apagar";
/** Marca que caiu (tudo, ou uma parte). `em`: era de um mês que passou, e entra neste dia (`era`: o número que esta parte já tinha). `id`: a linha em que entrou, quando não é a mesma. */
type Receber = (d: Doc, i: IncomeView, valor: number | null, em?: string, era?: number) => { undo: UndoOp[]; id?: number };
/** O dinheiro que caiu: quem chama confere se o saldo que ela mandou já estava com ele, e para onde ela disse que vai. */
export interface CaiuAgora { id: number; valor: number; jaTinha: number; /** o dia que ela disse */ em?: string; era: Pick<IncomeView, "dia" | "tipo" | "month"> }
interface Grava { hoje: string; receber: Receber; caiu: CaiuAgora[] }
interface NaTabela {
  aceita: Partial<Record<Oque, Ler>>;
  grava: (d: Doc, n: Novo, g: Grava) => UndoOp[];
  /** as linhas guardadas deste tipo */
  linhas: (d: Doc) => { id: number | string }[];
  /** o que pode ficar diferente na linha, conforme o que ela pediu */
  mexe: (n: Novo) => string[];
}
const mesmoNome = (a: string, b: string) => fold(a).trim() === fold(b).trim();
const adiante = (n: Novo) => n.item.fixo && n.vale === "daqui_em_diante";
/** Já caiu uma parte, e falta a outra. */
function comVista(d: Doc, i: Income): IncomeView {
  const ganho = i.ganhoManual ?? (i.tipo === "Comissão" && i.valorSistema != null ? r2(i.valorSistema * d.settings.taxaComissao) : 0), recebido = i.status === "Recebido" ? ganho : i.status === "Parcial" ? i.valorRecebido ?? 0 : 0;
  return { ...i, ganho, recebido, falta: r2(ganho - recebido) };
}

/** Entre os de um mês, o que é o mesmo: com dois do mesmo nome (o salário do dia 5 e o do dia 20), é o do mesmo dia. `so`: aqui só há um com esse nome. */
function oMesmo<T>(la: T[], x: { dia: number | null; valor: number }, de: (o: T) => { dia: number | null; valor: number }, so: boolean): T | undefined {
  const dia = (o: T) => de(o).dia === x.dia, valor = (o: T) => Math.abs(de(o).valor - x.valor) < 0.005;
  return la.find((o) => dia(o) && valor(o)) ?? la.find(dia) ?? la.find(valor) ?? (la.length === 1 && so ? la[0] : undefined);
}
/** O mesmo ganho de todo mês, em cada mês que já está montado (o que ela tirou dali em diante ainda é o mesmo nos meses que ficam). */
function daSerie(d: Doc, i: Income): Income[] {
  const la = d.incomes.filter((x) => x.id === i.id || (fixoDeTodoMes(i.acabou ? { ...x, acabou: undefined } : x) && mesmoNome(x.descricao, i.descricao))), de = (x: Income) => ({ dia: x.dia ?? null, valor: x.ganhoManual ?? 0 }), so = la.filter((x) => x.month === i.month).length === 1;
  return [...new Set(la.map((x) => x.month))].sort().flatMap((k) => (k === i.month ? i : oMesmo(la.filter((x) => x.month === k), de(i), de, so) ?? []));
}
/** Nos meses seguintes, o que ainda não caiu. */
const nosOutrosMeses = (d: Doc, i: Income, caidos = false): Income[] => daSerie(d, i).filter((x) => x.month > i.month && (caidos || x.status === "Pendente"));
/** A linha que muda: a dele, ou a do mês em que começa a valer. */
function alvoDe(d: Doc, n: Novo): number | string {
  const i = n.item.tipo === "G" ? d.incomes.find((x) => x.id === n.item.id) : undefined, mes = adiante(n) ? n.desde : n.item.mes ?? "";
  if (!i || !n.item.fixo || mes <= i.month) return n.item.id;
  const la = nosOutrosMeses(d, i, true).find((x) => x.month === mes);
  if (!la) throw new Recusa(`não achei *${n.item.nome}* em ${mesDele(mes)}`);
  return la.id;
}
/** As mesmas partes, no mês em que o valor inteiro é outro. O que sobra do arredondamento fica na última. */
function naProporcao(partes: number[], inteiro: number): number[] {
  const soma = r2(partes.reduce((s, v) => s + v, 0)), v = partes.map((p) => r2((p / soma) * inteiro));
  return [...v.slice(0, -1), r2(inteiro - v.slice(0, -1).reduce((s, x) => s + x, 0))];
}
/** Dividir não muda para onde o dinheiro vai: o que era da viagem (e ainda não caiu) continua da viagem, em cada parte. */
function donoDasPartes(i: IncomeView, valores: number[]): (ComDono | undefined)[] {
  let resta = faltaComDono(i);
  return valores.map((v) => {
    const so = r2(Math.min(v, resta));
    resta = r2(resta - so);
    return so > 0.004 ? { para: i.dono!.para, separa: true as const, ...(so < v - 0.004 ? { so } : {}), ...(i.dono!.meta != null ? { meta: i.dono!.meta } : {}), ...(i.dono!.guardado != null ? { guardado: 0 } : {}) } : undefined;
  });
}

/** O dia dele já chegou? Antes disso, não ter caído é o esperado. */
const eraParaTerCaido = (i: Pick<Income, "month" | "dia">, hoje: string) => i.dia != null && iso(i.month, i.dia) <= hoje;
function gravarGanho(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const undo: UndoOp[] = [], linha = (id: number) => d.incomes.find((x) => x.id === id)!, vista = (id: number) => comVista(d, linha(id));
  const caiu = (valor: number | null, lugar = n.lugar) => {
    // o que caiu de um mês que passou entra neste. O que ela corrige de uma parte já recebida fica onde a parte estava
    const x = n.item, i = vista(id), em = valor == null ? undefined : lugar ? lugar.em : x.entraAgora && n.mes == null && n.feito !== "voltou" ? g.hoje : undefined, r = g.receber(d, i, valor, em, lugar?.id), outra = r.id != null && r.id !== id;
    undo.push(...r.undo);
    // de um mês que já acabou: marcar agora não diz que ela costuma marcar, em qualquer mês em que ele entre (receberDeAntes.ts)
    if (x.mes! < monthKeyOf(g.hoje) && i.marcou == null && linha(r.id ?? id).marcou) undo.push(...ops.updateIncome(d, r.id ?? id, { marcou: false }));
    g.caiu.push({ id: r.id ?? id, valor: valor ?? i.falta, jaTinha: outra ? 0 : i.recebido, era: { dia: x.dia, tipo: x.fixo ? "Fixo" : "Outro", month: x.mes! }, ...(n.disseQuando ? { em: iso(n.mes!, n.dia!) } : {}) });
  };
  let id = n.alvo as number;
  const noMes = linha(id)?.month, noDia = linha(id)?.dia ?? null, marca = d.aindaDevo?.[refDoGanho(id)];
  if (n.apaga) {
    if (adiante(n)) {
      // o que já caiu fica, o que faltava sai, e os meses que ainda vão nascer não copiam nenhum destes
      for (const x of daSerie(d, linha(id)).map((x) => comVista(d, x))) {
        const sai = x.month >= n.desde && x.falta > 0.004;
        undo.push(...(sai && x.recebido <= 0.004 ? ops.deleteIncome(d, x.id) : ops.updateIncome(d, x.id, { acabou: true, marcou: x.marcou, ...(sai ? { status: "Recebido", valorRecebido: null, ganhoManual: x.recebido } : {}) })));
      }
      return undo;
    }
    // o que já caiu fica: só o que faltava sai
    return pelaMetade(n.item) ? ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null, ganhoManual: vista(id).recebido }) : ops.deleteIncome(d, id);
  }
  const muda = (patch: Partial<Income>, segue: boolean) => {
    const iguais = segue ? nosOutrosMeses(d, linha(id)) : [];
    for (const x of [linha(id), ...iguais]) undo.push(...ops.updateIncome(d, x.id, patch));
  };
  const mudarData = (mes: string, dia: number | null) => {
    if (mes !== linha(id).month) {
      const era = linha(id), origem = era.movidoDe ?? era.month, moveu = ops.moverGanho(d, id, mes);
      undo.push(...moveu);
      id = moveu.find((u): u is { op: "deleteIncome"; id: number } => u.op === "deleteIncome")?.id ?? id;
      // com outro de mesmo nome lá, este leva o mês dele no nome
      if (d.incomes.some((x) => x.id !== id && x.month === mes && !x.auto && mesmoNome(x.descricao, linha(id).descricao))) muda({ descricao: `${linha(id).descricao} de ${mesDele(origem)}` }, false);
    }
    if ((linha(id).dia ?? null) !== dia) muda({ dia }, adiante(n));
  };
  // a parte que tinha entrado noutro mês volta para o ganho dela, e o resto é como se ela tivesse caído nele
  for (const f of n.fora?.partes ?? []) undo.push(...ops.deleteIncome(d, f.id), ...ops.updateIncome(d, id, { ganhoManual: r2(vista(id).ganho + f.era) }));
  if (n.feito === "voltou" && n.fora?.mudouPropria !== false) {
    // não caiu: o que ele tinha posto na meta (ou na reserva) sai de lá, e volta a esperar pelo dia em que cair
    const { dono } = linha(id), posto = postoNaMeta(d, dono), espera = dono?.separa ? { para: dono.para, separa: true as const, ...(dono.so != null ? { so: dono.so } : {}), ...(dono.meta != null ? { meta: dono.meta } : {}), ...(dono.guardado != null ? { guardado: 0 } : {}) } : undefined;
    muda({ status: "Pendente", valorRecebido: null, ...(dono ? { dono: espera } : {}) }, false);
    if (posto) undo.push(...ops.somarNaMeta(d, dono!.meta!, -posto));
  }
  if (n.feito === "voltou" && linha(id).status === "Pendente") {
    // era para ter caído e não caiu: não conta até cair, como quando ela diz "ainda não caiu" (receberDeAntes.ts). A data nova encerra isso
    if (eraParaTerCaido(linha(id), g.hoje)) { undo.push({ op: "setAindaDevo", value: d.aindaDevo }); d.aindaDevo = { ...d.aindaDevo, [refDoGanho(id)]: "" }; }
  }
  if (n.valor != null) muda({ ganhoManual: n.valor }, adiante(n));
  if (n.nome) muda({ descricao: n.nome }, n.item.fixo);
  if (n.mes != null || n.dia !== undefined) mudarData(n.mes ?? linha(id).month, n.dia === undefined ? linha(id).dia ?? null : n.dia);
  if (n.feito === "caiu") caiu(null);
  if (n.partes && adiante(n)) {
    // todo mês em partes: cada parte é um ganho de todo mês, em cada mês que já está montado (os que nascerem copiam)
    for (const i of [linha(id), ...nosOutrosMeses(d, linha(id))].map((x) => comVista(d, x))) {
      const valores = naProporcao(n.partes.map((p) => p.valor), i.ganho), donos = donoDasPartes(i, valores), { id: _id, ordem: _o, ganho: _g, recebido: _r, falta: _f, ...igual } = i;
      n.partes.forEach((p, k) => {
        const parte = { ganhoManual: valores[k], descricao: `${i.descricao} (${k + 1} de ${valores.length})`, dia: p.dia ?? null, ...(i.dono?.separa ? { dono: donos[k] } : {}) };
        undo.push(...(k ? ops.addIncome(d, { ...igual, ...parte }) : ops.updateIncome(d, i.id, parte)));
      });
    }
  } else if (n.partes) {
    const ja = r2(n.partes.filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), vem = n.partes.filter((p) => !p.caiu);
    if (n.fora) {
      if (n.fora.mudouPropria && n.fora.propria > 0.004) caiu(n.fora.propria);
      for (const f of n.fora.partes) if (f.valor > 0.004) caiu(f.valor, { id: f.id, em: f.em });
    } else if (ja) caiu(ja);
    const era = { ...linha(id) }, quando = (p: Parte) => ({ mes: p.mes ?? era.month, dia: p.mes ? p.dia ?? null : era.dia ?? null });
    if (vem.length === 1) mudarData(quando(vem[0]).mes, quando(vem[0]).dia);
    else if (vem.length > 1) {
      const eraVista = comVista(d, era), { recebido } = eraVista, donos = donoDasPartes(eraVista, vem.map((p) => p.valor)), nome = (k: number) => `${era.descricao} (${k + 1} de ${vem.length})`;
      // o que já caiu fica na linha dele; sem nada recebido, a linha é a da primeira parte
      if (recebido > 0.004) muda({ status: "Recebido", valorRecebido: null, ganhoManual: recebido }, false);
      vem.forEach((p, k) => {
        const q = quando(p);
        if (k === 0 && recebido <= 0.004) { muda({ ganhoManual: p.valor, descricao: nome(0), ...(era.dono?.separa ? { dono: donos[0] } : {}) }, false); mudarData(q.mes, q.dia); }
        else undo.push(...ops.addIncome(d, { month: q.mes, descricao: nome(k), tipo: era.tipo, valorSistema: null, ganhoManual: p.valor, status: "Pendente", valorRecebido: null, obs: null, dia: q.dia, movidoDe: era.month, ...(era.repasse ? { repasse: true } : {}), ...(donos[k] ? { dono: donos[k] } : {}) }));
      });
    }
    // o resto já estava anotado como "ainda não caiu": trocar o valor da parte não muda isso (a data nova, sim)
    const y = linha(id);
    if (marca != null && n.feito === "voltou" && id === n.alvo && y.status === "Parcial" && y.month === noMes && (y.dia ?? null) === noDia) { undo.push({ op: "setAindaDevo", value: d.aindaDevo }); d.aindaDevo = { ...d.aindaDevo, [refDoGanho(id)]: marca }; }
  }
  return undo;
}
function gravarDeve(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const antes = (d.emprestimos ?? []).map((x) => ({ ...x })), e = d.emprestimos!.find((x) => x.id === n.item.id)!;
  // não vai voltar: sai do que devem a ela, e o saldo continua sem esse dinheiro. Anotado por engano: nunca saiu
  if (n.apaga && !n.engano) perdoar(e, g.hoje);
  else if (n.apaga && pelaMetade(n.item)) { e.valor = e.devolvido; e.quitadoEm = g.hoje; }
  else if (n.apaga) d.emprestimos = d.emprestimos!.filter((x) => x !== e);
  if (n.feito === "voltou") { e.devolvido = 0; delete e.quitadoEm; }
  if (n.valor != null && !n.engano && n.valor < n.item.total) perdoar(e, g.hoje, n.valor);
  else if (n.valor != null) e.valor = n.valor;
  if (n.nome) e.pessoa = n.nome.slice(0, 40);
  const data = (x: Emprestimo, mes: string, dia: number | null | undefined) => { if (!dia) throw new Recusa(`que dia de ${mesDele(mes)} é o de *${n.item.nome}*?`); x.vence = iso(mes, dia); };
  if (n.mes != null || n.dia != null) data(e, n.mes ?? n.item.mes!, n.dia ?? n.item.dia);
  if (n.feito === "caiu") devolver(e, null, g.hoje);
  if (n.partes) {
    for (const p of n.partes.filter((x) => x.caiu)) devolver(e, p.valor, g.hoje);
    n.partes.filter((x) => !x.caiu).forEach((p, k, vem) => {
      let x = e;
      if (vem.length > 1 && k === 0) e.valor = r2(e.devolvido + p.valor);
      if (k > 0) { x = { id: Math.max(...d.emprestimos!.map((y) => y.id)) + 1, pessoa: e.pessoa, valor: p.valor, data: e.data, devolvido: 0 }; d.emprestimos!.push(x); }
      if (p.mes) data(x, p.mes, p.dia);
      else if (k > 0) throw new Recusa(`que dia *${n.item.nome}* paga cada parte?`);
    });
  }
  return [{ op: "setEmprestimos", value: antes }];
}
/** A renda que varia não tem valor anotado: ou deixa de ser esperada por uns meses, ou acaba. O app nunca inventa quanto vem. */
function gravarFonte(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const undo: UndoOp[] = [{ op: "setFontes", value: [...d.fontes!] }], atual = monthKeyOf(g.hoje), f = d.fontes!.find((x) => x.id === n.item.id)!;
  if (n.apaga && n.vale !== "so_este") { d.fontes = d.fontes!.filter((x) => x.id !== f.id); return undo; }
  const pula: string[] = [];
  for (let k = atual; k < (n.mes ?? addMonths(atual, 1)); k = addMonths(k, 1)) pula.push(k);
  if (n.mes && f.previsto?.mes === atual) d.fontes = guardarPrevisto(d, { nome: f.nome, troca: f.id, valor: f.previsto.valor, mes: n.mes, dia: n.dia ?? null }, new Date().toISOString(), g.hoje).fontes;
  d.fontes = d.fontes!.map((x) => (x.id === f.id && !x.so ? { ...x, pula: [...new Set([...(x.pula ?? []), ...pula])] } : x));
  return undo;
}
const DATAS_DO_GANHO = ["month", "dia", "ordem", "movidoDe", "descricao"], PARTIDO = [...DATAS_DO_GANHO, "status", "valorRecebido", "ganhoManual", "obs", "dono"];
/** O que o app anota sozinho num ganho que mudou: se ela marca o que cai, e se o dia foi adiado (repo.ts). */
const DO_APP = ["marcou", "adiou"];
/** Conta (C), gasto (A) e compra (P) entram aqui como linhas novas: as conferências, a pergunta e a resposta são as mesmas. */
const PODE: Record<Tipo, NaTabela> = {
  G: {
    aceita: { valor: lerValor, nome: lerNome, dia: lerData, mes: lerMes, feito: lerFeito, dividir: lerPartes, apagar: lerApagar },
    grava: gravarGanho, linhas: (d) => d.incomes,
    mexe: (n) => [...(n.valor != null ? ["ganhoManual"] : []), ...(n.nome ? ["descricao"] : []), ...(n.mes != null || n.dia !== undefined ? (pelaMetade(n.item) ? PARTIDO : DATAS_DO_GANHO) : []), ...(n.feito ? ["status", "valorRecebido"] : []), ...(n.feito === "voltou" ? ["dono"] : []), ...(n.partes ? PARTIDO : []), ...(n.apaga ? ["acabou", ...(pelaMetade(n.item) ? ["status", "valorRecebido", "ganhoManual"] : [])] : []), ...DO_APP],
  },
  E: {
    aceita: { valor: lerValor, nome: lerNome, dia: lerData, mes: lerMes, feito: lerFeito, dividir: lerPartes, apagar: lerApagar },
    grava: gravarDeve, linhas: (d) => d.emprestimos ?? [],
    mexe: (n) => [...(n.valor != null || n.partes || n.apaga ? ["valor", "perdido", "quitadoEm"] : []), ...(n.nome ? ["pessoa"] : []), ...(n.mes != null || n.dia != null || n.partes ? ["vence"] : []), ...(n.feito || n.partes ? ["devolvido", "quitadoEm"] : [])],
  },
  R: { aceita: { mes: lerMes, apagar: lerApagar }, grava: gravarFonte, linhas: (d) => d.fontes ?? [], mexe: () => ["pula", "previsto", "em"] },
};

// ───────── onde cada linha do plano vale ─────────

/**
 * Uma linha do plano num item. O de todo mês tem um lugar para cada linha: só numa vez (a do mês `mes`), ou de `mes` em diante (`sempre`).
 * "Caiu hoje, e a partir de janeiro é 500" são duas mudanças, cada uma no mês dela.
 */
interface Pedido { m: Mudanca; oque: Oque; item: ItemDela; serie: string; mes: string; sempre: boolean; semVale?: true }
interface Lugar { item: ItemDela; serie: string; mes: string; sempre: boolean; linhas: Pedido[] }
/** O mesmo de todo mês, na lista, em outro mês. */
const irmaEm = (x: ItemDela, mes: string, l: Leitura): ItemDela | undefined => {
  const la = l.itens.filter((o) => o.tipo === x.tipo && o.fixo && mesmoNome(o.nome, x.nome)), de = (o: ItemDela) => ({ dia: o.dia, valor: o.total });
  return oMesmo(la.filter((o) => o.mes === mes), de(x), de, la.filter((o) => o.mes === x.mes).length <= 1);
};
const primeiraDaSerie = (x: ItemDela, l: Leitura): string => (!x.fixo ? x : l.itens.filter((o) => o.fixo && o.tipo === x.tipo && o.mes! < x.mes!).sort((a, b) => a.mes!.localeCompare(b.mes!)).find((o) => irmaEm(o, x.mes!, l) === x) ?? x).codigo;
function pedidoEm(m: Mudanca, oque: Oque, item: ItemDela, l: Leitura): Pedido {
  const atual = monthKeyOf(l.hoje), serie = primeiraDaSerie(item, l), base = { m, oque, item, serie, mes: item.mes ?? "", sempre: false };
  if (!item.fixo) {
    // "a partir de janeiro", e isto só está anotado em dezembro: mudar o de dezembro seria outra coisa
    const la = item.tipo === "G" && DATA.test(m.desde) && m.desde.slice(0, 7) > (item.mes ?? "9") ? m.desde.slice(0, 7) : "";
    if (la && oque === "dia" && /^\d{1,2}$/.test(m.para.trim())) return { ...base, oque: "mes", m: { ...m, campo: "mes", para: iso(la, Number(m.para)) } };
    if (la && oque !== "mes" && oque !== "feito") throw new Recusa(`*${item.nome}* está anotado só em ${mesDele(item.mes!)}, e não todo mês: não tem o de ${mesDele(la)} para mudar`);
    return base;
  }
  // o que já caiu e o que muda de mês são de uma vez só: o de todo mês continua no dia dele
  const deUmaVez = oque === "feito" || oque === "mes" || (oque === "dividir" && partesDeUmaVez(m.para)), sempre = !deUmaVez && m.vale === "daqui_em_diante", para = m.para.trim().match(DATA)?.[1], dito = DATA.test(m.desde) ? m.desde.slice(0, 7) : "";
  // ("a de janeiro só vem em fevereiro": a de janeiro. Quando `desde` é o mês para onde ela vai, quem muda é a que ela citou)
  const desde = oque !== "mes" || (para && dito < para) ? dito : "";
  const mes = [base.mes, desde, sempre ? atual : ""].sort().pop()!;
  return { ...base, mes, sempre, ...(!deUmaVez && !m.vale && oque !== "nome" ? { semVale: true as const } : {}) };
}
/** As linhas do plano, cada uma no lugar dela, sem dois lugares no mesmo mês. */
function lugares(pedidos: Pedido[], plano: Plano, l: Leitura): Lugar[] {
  const out: Lugar[] = [], soDias = (t: string) => fold(t).replace(/20\d\d-\d\d-/g, "").trim();
  for (const serie of new Set(pedidos.map((p) => p.serie))) {
    const todas = pedidos.filter((p) => p.serie === serie), novo = (item: ItemDela, mes: string, sempre: boolean, linhas: Pedido[]): Lugar => { const x = { item, serie, mes, sempre, linhas }; out.push(x); return x; };
    if (!todas[0].item.fixo) { novo(todas[0].item, todas[0].mes, false, todas); continue; }
    // a mesma mudança, citada na linha de dezembro e na de janeiro, é uma só
    const seguem = (p: Pedido) => p.sempre || p.semVale || p.oque === "nome", antesDe = (p: Pedido) => todas.filter((q) => q !== p && seguem(q) && q.oque === p.oque && q.sempre === p.sempre && q.mes < p.mes).sort((a, b) => a.mes.localeCompare(b.mes)).pop(), repete = (p: Pedido) => { const q = seguem(p) && p.mes === p.item.mes ? antesDe(p) : undefined; return q !== undefined && soDias(q.m.para) === soDias(p.m.para); };
    (l.juntos ??= []).push(...todas.filter(repete).map((p) => ({ m: p.m, codigo: p.item.codigo })));
    const deles = todas.filter((p) => !repete(p)), relativo = (p: Pedido) => p.oque === "valor" && A_PARTIR_DE.test(p.m.para), vaziaDe = (p: Pedido) => { const x = doMes(p.item, p.mes, l), nada = x.total - x.falta <= 0.004; return p.oque === "feito" && (/^nao$/i.test(fold(p.m.para).trim()) ? nada : !x.falta); };
    for (const p of deles.filter((x) => x.semVale)) {
      // "veio 350, e a partir de janeiro é 500": se um é dali em diante, o outro é só deste mês
      const outro = deles.find((q) => q !== p && q.oque === p.oque && !q.semVale);
      if (outro) { if (relativo(p)) Object.assign(p, { sempre: outro.sempre, mes: outro.mes }); delete p.semVale; }
      // dividir o que já caiu inteiro é do que vem em diante
      else if (p.oque === "dividir" && !doMes(p.item, p.mes, l).falta) { l.duvidas.push({ texto: "É assim todo mês?" }); p.sempre = true; delete p.semVale; }
    }
    const vezes = new Map<string, Lugar>(), sempres = new Map<string, Lugar>(), poe = (onde: Map<string, Lugar>, p: Pedido, mes: string, sempre: boolean) => { const x = onde.get(mes) ?? novo(p.item, mes, sempre, []); onde.set(mes, x); return x; };
    for (const p of deles) if (p.oque !== "nome") { if (vaziaDe(p)) novo(p.item, p.mes, false, [p]); else poe(p.sempre ? sempres : vezes, p, p.mes, p.sempre).linhas.push(p); }
    // de dezembro em diante, com uma mudança só do de dezembro (ou com ele já recebido): o de dezembro leva o que é dele, e o resto começa em janeiro
    for (let mes = [...sempres.keys()].sort()[0]; mes; mes = [...sempres.keys()].filter((k) => k > mes).sort()[0]) {
      const s = sempres.get(mes)!, v = vezes.get(mes), tem = (...q: Oque[]) => Boolean(v?.linhas.some((p) => q.includes(p.oque))), aqui = doMes(s.item, mes, l), caiu = (aqui.total > 0.004 && !aqui.falta) || Boolean(v?.linhas.some((p) => p.oque === "feito" && !/^nao$/i.test(fold(p.m.para).trim())));
      if (!v && !caiu) continue;
      const depois = addMonths(mes, 1), la = sempres.get(depois), outroLa = Boolean(la?.linhas.some((p) => p.oque === "apagar" || (p.oque === "valor" && !relativo(p))));
      const valor = tem("apagar") || v?.linhas.some((p) => p.oque === "valor" && !relativo(p)) ? [] : s.linhas.filter((p) => p.oque === "valor");
      // ("agora é 350, e a partir de janeiro 500": os 350 são os deste mês, e não há o que perguntar)
      if (caiu && valor.length && !outroLa) comQuantoCaiu(aqui, mes, valor.map((p) => p.m), plano, l);
      const leva = [...(!caiu || outroLa || valor.some((p) => DATA.test(p.m.desde) && p.m.desde.slice(0, 7) <= mes) ? valor : []), ...(caiu || tem("apagar", "mes", "dia", "dividir") ? [] : s.linhas.filter((p) => p.oque === "dia" || p.oque === "dividir"))];
      if (leva.length) { const x = v ?? poe(vezes, leva[0], mes, false); x.linhas = [...leva.map((p) => ({ ...p, sempre: false, m: { ...p.m, vale: "so_este" as const } })), ...x.linhas]; }
      if (!caiu && !tem("mes", "apagar") && s.linhas.some((p) => p.oque === "apagar")) l.duvidas.push({ texto: `O que falta de ${mesDele(mes)} ainda vem?` });
      sempres.delete(mes);
      if (la) {
        // o que já foi para o deste mês, e a partir do outro é diferente, não segue
        const data = (p: Pedido) => p.oque === "dia" || p.oque === "dividir", troca = (p: Pedido) => la.linhas.some((q) => q.oque === "apagar" || (q.oque === p.oque && !relativo(q)) || (data(q) && data(p)));
        la.linhas = [...s.linhas.filter((p) => !leva.includes(p) || !troca(p)), ...la.linhas]; out.splice(out.indexOf(s), 1);
      } else { s.mes = depois; sempres.set(depois, s); }
    }
    // o nome é o mesmo em todos os meses, a partir do primeiro que ela citou
    for (const p of deles.filter((x) => x.oque === "nome")) {
      const x = [...vezes.values(), ...sempres.values()].filter((y) => y.mes === p.mes)[0] ?? poe(vezes, p, p.mes, false);
      for (const y of new Set([x, ...[...sempres.values()].filter((z) => z.mes > p.mes && z.linhas.some((q) => q.oque === "dividir"))])) y.linhas = [p, ...y.linhas];
    }
  }
  return out;
}

/** As conferências 1 a 3: o item é o da lista, o tipo aceita, e o número, a data e o nome saíram do que ela disse. */
function lerPlano(plano: Plano, l: Leitura): Novo[] {
  const pedidos: Pedido[] = [], pediu = new Map<string, string[]>(), atual = monthKeyOf(l.hoje);
  // o valor antes das partes: "agora são 600, metade hoje"
  for (const m of [...plano.mudancas].sort((a, b) => Number(a.faz === "dividir") - Number(b.faz === "dividir"))) {
    if (!m.itens.length) throw new Recusa("faltou dizer em qual mexer", true);
    const naLinha = new Set<string>();
    for (const dito of m.itens) {
      const item = acharItem(dito, l.itens);
      if (!item) throw new Recusa(`não achei "${nomeLimpo(dito.replace(/^\s*[A-Z]\s?\d+\s*/, "")) || "isso"}" no que você tem a receber`, true);
      const oque: Oque = m.faz === "mudar" ? m.campo : m.faz;
      if (oque === "") throw new Recusa("faltou dizer o que muda", true);
      if (naLinha.has(item.codigo)) continue;
      naLinha.add(item.codigo);
      if (!PODE[item.tipo].aceita[oque]) throw new Recusa(item.tipo === "R" ? `*${item.nome}* varia e não tem valor nem dia certo anotado, então isso eu não mudo` : `isso eu ainda não mudo em *${item.nome}*`);
      // ("dia 20" e "mes 2026-12-20" são o mesmo pedido, escrito de dois jeitos)
      pediu.set(item.codigo, [...(pediu.get(item.codigo) ?? []), oque === "dia" || oque === "mes" ? `data ${(m.para.trim().match(DATA)?.[2] ?? m.para.trim()).replace(/^0/, "")}` : `${oque} ${m.para.trim()}`]);
      pedidos.push(pedidoEm(m, oque, item, l));
    }
  }
  let novos: Novo[] = [];
  // primeiro o que vale dali em diante: é sobre ele que se conta o que muda só numa vez
  for (const x of lugares(pedidos, plano, l).sort((a, b) => Number(b.sempre) - Number(a.sempre) || (a.sempre ? a.mes.localeCompare(b.mes) : 0))) {
    const la = x.sempre || x.item.fixo ? doMes(x.item, x.mes, l) : x.item, base = novos.filter((n) => n.serie === x.serie && adiante(n) && n.desde <= x.mes && n.valor != null).pop(), caiu = r2(la.total - la.falta);
    const vales = [...new Set(x.linhas.map((p) => p.m.vale).filter(Boolean))], n: Novo = { item: base ? { ...la, total: base.valor!, falta: r2(Math.max(0, base.valor! - caiu)) } : la, vale: x.sempre ? "daqui_em_diante" : x.item.fixo ? (vales.includes("so_este") || x.linhas.some((p) => !p.semVale && !["feito", "mes", "nome", "dividir"].includes(p.oque)) ? "so_este" : "") : vales[0] ?? "", desde: x.mes, serie: x.serie };
    if (!x.item.fixo && vales.length > 1) throw new Recusa("é só neste mês ou em todos?", true);
    const semVale = x.linhas.filter((p) => p.semVale).map((p) => p.m);
    if (semVale.length) { n.semVale = semVale; n.vale = ""; }
    for (const { m, oque } of x.linhas) {
      // "100 hoje e o resto dia 28, todo mês": quem lê as partes sabe que os outros meses são assim também
      if (oque === "dividir" && x.item.fixo && !x.sempre && JA_CAIU_PARTE.test(m.para)) n.vale = m.vale;
      if (m.lugar) n.lugar = m.lugar;
      PODE[x.item.tipo].aceita[oque]!(m.para, n, l);
      const dia = oque === "dia" ? m.para.trim() : oque === "mes" ? m.para.trim().match(DATA)?.[2] : undefined;
      if (dia) n.quando = dia.replace(/^0/, "");
    }
    novos.push(n);
  }
  novos = soQuemDeve(novos, pediu, l);
  if (!l.todos) { const fora = deOutroMes(novos, l); l.outroMes = fora; novos = novos.filter((n) => !fora.includes(n)); }
  for (const n of novos) {
    // "não, é todo mês", depois de "só em janeiro": o de janeiro já está assim, e os que vêm ainda não
    if (adiante(n) && semMudanca(n)) comecaNoDiferente(n, l);
    const x = n.item, mesDaLinha = x.mes ?? atual, jaCaiu = r2(x.total - x.falta);
    // já está como ela disse (e o dia ainda não passou): não é mudança, e não derruba as outras nem faz perguntar
    if (semMudanca(n) && (!x.falta || !x.mes || x.dia == null || iso(x.mes, x.dia) >= l.hoje)) continue;
    // o que já caiu veio junto de um dia que ainda não chegou ("tudo pro dia 30"): os outros mudam, e este fica
    if (novos.length > 1 && !x.falta && !n.feito && !n.apaga && n.mes == null && n.dia != null && n.valor == null && !n.nome && x.mes === atual && iso(atual, n.dia) > l.hoje) { l.jaAssim.push({ item: x, como: "já caiu" }); n.dia = undefined; continue; }
    // de um mês que ainda não chegou, nunca fica como recebido sem ela confirmar
    if (x.mes && x.mes > atual && (n.feito === "caiu" || n.partes?.some((p) => p.caiu))) l.duvidas.push({ texto: `*${x.nome}* é de ${mesDele(x.mes)}, que ainda não chegou. Já caiu mesmo?` });
    // o que era de um mês que ainda vem, ou que varia e ficou de um que passou (ganhosDeAntes.ts), caiu agora: conta neste
    if (n.feito === "caiu" && n.mes == null && n.dia == null && x.mes && (x.mes > atual || x.entraAgora)) {
      const em = n.lugar && x.mes <= atual ? n.lugar.em : l.hoje;
      if (em) { n.mes = em.slice(0, 7); n.dia = parseISO(em).d; }
    }
    if (n.apaga && [n.valor, n.nome, n.mes, n.dia, n.feito, n.partes].some((v) => v !== undefined)) throw new Recusa(`é para tirar *${x.nome}* ou para mudar?`, true);
    if (!x.fixo) n.vale = n.vale === "so_este" && x.tipo === "R" ? n.vale : "";
    // trocar de mês é sempre uma vez só
    else if (n.mes != null && n.mes !== mesDaLinha) n.vale = "so_este";
    // o dia novo de todo mês já passou neste, e o deste mês ainda não caiu: vale a partir do que vem
    if (adiante(n) && n.dia != null && n.desde === mesDaLinha && x.falta && iso(mesDaLinha, n.dia) < l.hoje) comecaEm(n, addMonths(n.desde, 1), l);
    if (pelaMetade(x) && n.valor != null && n.valor <= jaCaiu + 0.004) throw new Recusa(`de *${x.nome}* já ${x.tipo === "E" ? "voltaram" : "caíram"} ${money(jaCaiu)}, então o valor não pode ser ${money(n.valor)}`);
    if (n.valor != null && !n.nome && !n.partes && x.tipo === "G" && (!x.fixo || adiante(n))) n.nome = contaNoNome(x, n.valor, l.dito);
    conferirData(n, l);
    if (n.partes && adiante(n)) partesDeTodoMes(n, l);
    // a data de cada parte segue a mesma regra das outras: o dia 5 que já passou é o do mês que vem
    else for (const p of n.partes ?? []) if (p.mes) { const parte: Novo = { item: x, mes: p.mes, dia: p.dia, vale: "", desde: "" }; conferirData(parte, l); p.mes = parte.mes; p.dia = parte.dia; }
  }
  // "100 hoje e o resto dia 28, todo mês": os outros meses são outra mudança, do mesmo item
  for (const n of [...novos]) if (n.sempre) {
    const mes = addMonths(n.item.mes ?? atual, 1), la = novos.find((k) => k.serie === n.serie && adiante(k) && k.desde === mes), outros: Novo = la ?? { item: doMes(n.item, mes, l), vale: "daqui_em_diante", desde: mes, serie: n.serie };
    outros.partes = n.sempre;
    partesDeTodoMes(outros, l);
    if (!la) novos.push(outros);
  }
  const mudam = novos.filter((n) => !semMudanca(n)), iguais = novos.filter((n) => !mudam.includes(n));
  l.jaAssim = iguais.map((n) => l.jaAssim.find((x) => x.item === n.item) ?? { item: n.item, como: "" });
  // "de janeiro em diante. O de dezembro fica como estava": só se ninguém mexeu nele
  for (const n of mudam) if (adiante(n)) { const citado = l.itens.find((i) => i.codigo === n.item.codigo)?.mes ?? ""; if (citado && citado < n.desde && citado >= addMonths(atual, -1) && !mudam.some((k) => k !== n && k.serie === n.serie && k.item.mes === citado)) n.fica = citado; }
  // na ordem dos meses, cada um perto do outro
  return mudam.map((n, k) => ({ n, k: mudam.findIndex((y) => y.serie === n.serie), mes: adiante(n) ? n.desde : n.item.mes ?? "", o: k })).sort((a, b) => a.k - b.k || a.mes.localeCompare(b.mes) || a.o - b.o).map((x) => x.n);
}
/** Passa a valer de outro mês: a conta que se compara é a de lá. */
function comecaEm(n: Novo, mes: string, l: Leitura) { n.desde = mes; n.item = doMes(n.item, mes, l); }
/**
 * O mês em que ela pediu para começar já está assim: vale do primeiro que não está. Se só um mês no meio é diferente, e depois dele já é
 * como ela disse, ele pode ser assim de propósito ("em março vem 900, só em março"): o app pergunta. Nenhum diferente: já é todo mês.
 */
function comecaNoDiferente(n: Novo, l: Leitura) {
  const meses = [...new Set(l.itens.map((o) => o.mes ?? ""))].filter((k) => k > n.desde).sort(), muda = (mes: string) => !semMudanca({ ...n, item: doMes(n.item, mes, l) }), mes = meses.find(muda);
  if (!mes) return;
  if (!muda(meses[meses.length - 1])) l.duvidas.push({ texto: "Posso mudar?" });
  comecaEm(n, mes, l);
}
/** "Caiu hoje, daqui pra frente é 500": o que caiu já veio com o valor novo? Só ela sabe, e é dinheiro do mês. */
function comQuantoCaiu(era: ItemDela, mes: string, linhas: Mudanca[], plano: Plano, l: Leitura) {
  const n: Novo = { item: era, vale: "", desde: "" };
  for (const m of linhas) lerValor(m.para, n, { ...l, duvidas: [] });
  if (Math.abs(n.valor! - era.total) < 0.005) return;
  const com = (desde: string) => trocar(plano, (m) => (linhas.includes(m) ? { ...m, desde } : m)), foram = (v: number) => `foram ${money(v)}`.replace(/\s/g, " ");
  l.duvidas.push({ texto: `O de ${mesDele(mes)} caiu com ${money(era.total)}, ou já com ${money(n.valor!)}?`, opcoes: [{ titulo: cortar(money(n.valor!), 20), texto: foram(n.valor!), plano: com(mes) }, { titulo: cortar(money(era.total), 20), texto: foram(era.total), plano: com(addMonths(mes, 1)) }] });
}
/** "O salário de janeiro vai ser 3.500", e na lista só tem o de dezembro: o que muda é o de janeiro, que nasce igual. */
function doMes(x: ItemDela, mes: string, l: Leitura): ItemDela {
  if (!x.fixo || !x.mes || mes <= x.mes) return x;
  // (o mês que ainda não nasceu copia o último)
  const ate = [...new Set(l.itens.map((o) => o.mes ?? ""))].filter((k) => k > x.mes! && k <= mes).sort().flatMap((k) => irmaEm(x, k, l) ?? []).pop() ?? x;
  return { ...x, mes, dia: ate.dia, total: ate.total, falta: ate.mes === mes ? ate.falta : ate.total };
}
/** "Metade dia 5 e metade dia 20", todo mês: o que vale são os dias, a partir do primeiro mês em que dá para ser assim. */
function partesDeTodoMes(n: Novo, l: Leitura) {
  const x = n.item, atual = monthKeyOf(l.hoje), primeiro = n.partes!.map((p) => p.mes).filter(Boolean).sort()[0] ?? "";
  for (const p of n.partes!) {
    if (p.dia == null) p.dia = x.dia;
    if (p.dia != null && p.dia !== x.dia && p.dia !== parseISO(l.hoje).d && !foiDito(p.dia, l.dito, x)) l.duvidas.push({ texto: "O dia é esse?" });
    delete p.mes;
  }
  const passou = n.partes!.some((p) => p.dia != null && iso(atual, p.dia) < l.hoje);
  comecaEm(n, [n.desde, primeiro, atual].sort().pop()!, l);
  // já caiu (tudo ou uma parte), ou um dos dias já passou: este mês fica como está
  if (n.item.falta < n.item.total - 0.004 || (n.desde === atual && passou)) comecaEm(n, addMonths(n.desde, 1), l);
}
/** "Todo mundo que me deve", "o que me devem": quem deve a ela, e não o que ela tem a receber do trabalho. ("Deve cair dia 28" é outra coisa.) */
const QUEM_DEVE = /\b(?:quem|que|todo mundo|tod[oa]s|povo|pessoal|galera|gente|turma)\b(?: \w+){0,3}? dev(?:e|em|endo|ia|iam)\b(?!(?: (?:me|ja|so|tudo|ate|mesmo|nem|nao))* (?!quer\b)\w*[aei]r\b)|\bdevedor(?:es|as?)?\b/;
/** O que alguém deve a ela: o empréstimo, e a parte de uma conta que alguém divide com ela ("Parte do Tiago na luz"). */
const ehDivida = (x: ItemDela) => x.tipo === "E" || (x.tipo === "G" && /^(?:a )?(?:parte|metade|rateio|racha\w*|reembolso|devolucao|emprestimo)\b/.test(fold(x.nome)));
/**
 * Ela falou de quem deve a ela, e o cérebro levou junto, para a mesma coisa, o salário ou o freela que ela nem citou: saem da mudança, e
 * o app pergunta só do resto, dizendo o que ficou. Se não veio ninguém que deve, pode ser do cliente que ela fala: pergunta de todos.
 */
function soQuemDeve(novos: Novo[], pediu: Map<string, string[]>, l: Leitura): Novo[] {
  if (l.todos || !QUEM_DEVE.test(l.dito.f)) return novos;
  const fala = tokens(l.dito.f), doMes = (t: string) => /\d/.test(t) || l.itens.some((o) => o.mes && fold(monthName(o.mes)) === t), citou = (x: ItemDela) => tokens(x.nome).some((t) => !doMes(t) && fala.some((p) => casa(p, t)));
  const todos = novos.map((n) => n.item), devem = todos.filter(ehDivida), dela = todos.filter((x) => !ehDivida(x) && !citou(x));
  if (dela.length && !devem.length) l.duvidas.push({ texto: "Posso mudar?" });
  // (só o que veio na mesma mudança dos que devem: "quem me deve paga dia 20, e o resto fica pro dia 30" são duas)
  const junto = dela.filter((x) => devem.some((y) => pediu.get(y.codigo)!.some((p) => pediu.get(x.codigo)!.includes(p))));
  if (!junto.length) return novos;
  l.naoDeve = junto;
  l.duvidas.push({ texto: "Peguei só quem te deve." });
  return novos.filter((n) => !junto.includes(n.item));
}
/**
 * "Tudo pro dia 30", e um deles é de janeiro: ela falou do mês de agora. O de outro mês espera a resposta dela, a não ser que ela tenha
 * dito o mês dele, o nome inteiro dele, ou o mês para onde todos vão (e ele não anda para trás).
 */
function deOutroMes(novos: Novo[], l: Leitura): Novo[] {
  const f = l.dito.f, atual = monthKeyOf(l.hoje), fala = tokens(f);
  return novos.filter((n) => {
    if (adiante(n)) return false;
    const x = n.item, grupo = n.quando && x.mes ? novos.filter((k) => k.quando === n.quando && k.item.mes) : [];
    if (grupo.length < 2) return false;
    const meses = grupo.map((k) => k.item.mes!).sort(), base = meses.includes(atual) ? atual : meses.find((m) => m > atual) ?? meses[meses.length - 1];
    if (x.mes === base || falouDoMes(x.mes!, f, atual) || (x.mes! < atual && /\batrasad[oa]s?\b/.test(f))) return false;
    if (n.mes && n.mes > x.mes! && falouDoMes(n.mes, f, atual)) return false;
    const nome = tokens(x.nome);
    return !nome.length || !nome.every((t) => fala.some((p) => casa(p, t))) || grupo.some((k) => k !== n && mesmoNome(k.item.nome, x.nome));
  });
}
/** "Aula da Lara (3 aulas de 60,00)" que passou a 120: são 2 aulas. O nome acompanha a conta que está escrita nele; se não der para saber qual número mudou, fica como ela escreveu. */
function contaNoNome(x: ItemDela, valor: number, dito: Dito): string | undefined {
  const m = x.nome.match(/(?<![\d.,])(\d{1,3}) (\p{L}+) de (r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)/iu), preco = m && parseValor(m[4]), n = m ? Number(m[1]) : 0;
  if (!m || !preco || !n || Math.abs(n * preco - x.total) > 0.01) return undefined;
  const novoPreco = r2(valor / n), quantas = valor / preco;
  if (Math.abs(novoPreco - preco) > 0.004 && foiDito(novoPreco, dito, x)) return x.nome.replace(m[0], `${m[1]} ${m[2]} de ${m[3] ?? ""}${/,/.test(m[4]) || !Number.isInteger(novoPreco) ? novoPreco.toFixed(2).replace(".", ",") : novoPreco}`);
  if (Math.abs(quantas - Math.round(quantas)) > 0.001 || Math.round(quantas) === n) return undefined;
  const q = Math.round(quantas), um = m[2].replace(/ões$/, "ão").replace(/ais$/, "al").replace(/s$/, ""), coisa = q === 1 ? um : n === 1 && !/s$/.test(m[2]) ? m[2].replace(/ão$/, "õe").replace(/al$/, "ai") + "s" : m[2];
  return x.nome.replace(m[0], `${q} ${coisa} de ${m[3] ?? ""}${m[4]}`);
}
const semMudanca = (n: Novo) => !n.apaga && !n.partes && !n.feito && (n.valor == null || Math.abs(n.valor - n.item.total) < 0.005) && (!n.nome || n.nome === n.item.nome) && (n.mes == null || n.mes === n.item.mes) && (n.dia === undefined || n.dia === n.item.dia);
function conferirData(n: Novo, l: Leitura) {
  const x = n.item, atual = monthKeyOf(l.hoje);
  if ((n.mes == null && n.dia === undefined) || (n.lugar && n.feito === "caiu")) return;
  // sem data, ou de um mês que passou e ainda não caiu: o dia que ela disse é deste mês, ou do que vem
  let mes = n.mes ?? (x.mes && x.mes < atual && x.falta && !adiante(n) ? null : x.mes);
  const passou = (dia: number, qual: string) => l.duvidas.push({ texto: `O dia ${dia} de ${mesDele(atual)} já passou, então entendi o de ${mesDele(qual)}.` });
  if (!mes) {
    n.mes = mes = n.dia! >= parseISO(l.hoje).d ? atual : addMonths(atual, 1);
    if (x.fixo) n.vale = "so_este";
    if (x.mes && mes !== atual) passou(n.dia!, mes);
  }
  const mudouMes = mes !== x.mes, caiu = n.feito === "caiu" || (!x.falta && n.feito !== "voltou" && x.tipo !== "R");
  // ela não disse o dia: quem deve guarda o dia combinado; o ganho fica sem dia, e o app pergunta
  if (mudouMes && n.dia == null && x.tipo !== "R") { if (x.tipo === "E" || caiu) n.dia = x.dia; else { n.dia = null; n.semDia = true; } }
  const dia = n.dia === undefined ? x.dia : n.dia, { y, m } = parseISO(`${mes}-01`);
  if (dia != null && (dia < 1 || dia > daysInMonth(y, m))) throw new Recusa(`${mesDele(mes)} não tem dia ${dia}`);
  const longe = addMonths(atual, 11);
  if (mes > longe || mes < addMonths(atual, -12)) throw new Recusa(`essa data está longe demais: eu mudo até ${mesDele(longe)} de ${longe.slice(0, 4)}`);
  if (caiu) { if (mes > atual || (dia != null && iso(mes, dia) > l.hoje)) throw new Recusa(`*${x.nome}* está como recebido, e esse dia ainda não chegou`); }
  else if (!adiante(n) && (mes < atual || (dia != null && iso(mes, dia) < l.hoje))) {
    // "a faxina passa para o dia 5", dito no dia 12: é o do mês que vem, e o app confirma
    if (mes !== atual || mudouMes) throw new Recusa("essa data já passou");
    n.mes = addMonths(atual, 1);
    if (x.fixo) n.vale = "so_este";
    passou(dia!, n.mes);
    return;
  }
  if (caiu && !n.disseQuando && mes === atual && dia === parseISO(l.hoje).d) return;
  if (!dataDita(mes, n.semDia ? null : dia ?? null, x, l)) l.duvidas.push({ texto: "A data é essa?" });
}

// ───────── quando perguntar antes ─────────

/** ("todo mês" e "todos os dias" são o costume, e não todos os itens) */
const TUDO = /\btud(?:o|inho)\b|\btod[oa]s?\b(?!(?: santo)?(?: [oa]s?)? (?:mes|meses|dias?|semanas?|anos?)\b)|\bo resto\b|\b[oa]s outr[oa]s\b/, FICA_FORA = /\b(?:menos|so|exceto|tirando|fora|nao|igual|fica|ficam|continua\w*)\b/;
/** "Se a comissão não cair até quinta…": ainda não aconteceu. "Se puder", "vê se" e "se atrapalhou" não são condição. */
const CONDICAO = /(?<!\b(?:ve|veja|ver|sei|saber|sabe|pergunta|olha) )\b(?:se|caso)\b(?! (?:puder|der|possivel|quiser|for possivel|tiver como|preferir|nao for|cham\w+|lembr\w+|\w+(?:ou|iu|eu|ava|aram|eram|iram)\b))(?= \w+ \w+)/;
const EM_DUVIDA = /\?[\s)*_.]*$|\b(?:acho|talvez|sera|parece|nao tenho certeza|pode ser que)\b/;
/** "Pode trocar o nome…?", "tem como passar pro dia 20?": é pedido, e não dúvida. */
const PEDIU_COM_JEITO = /^(?:[^?]*[,.!] )?(?:(?:oi|ola|bom dia|boa tarde|boa noite|por favor|voce|vc|ce|tu)\W+)*(?:pode|poderia|podia|consegue|conseguiria|tem como|da (?:pra|para|pro)|(?:me )?faz(?:ia)? (?:o|um) favor de)\b(?: \w+){0,2} \w+[aeio]r\b/;
/** "A comissão é 900. Quanto sobra?": o "?" é de outra pergunta, e não do que ela pediu para mudar. */
const OUTRA_PERGUNTA = /[.,;!]\s*(?:(?:e|ai|agora|entao) )*(?:quant[oa]s?|qual|quais|quando|onde|como (?:fica|ficou|vai|esta|ta)|da (?:pra|para)|sobra)\b[^.,;!?]*\?[\s)*_.]*$/;
const emDuvida = (f: string) => EM_DUVIDA.test(PEDIU_COM_JEITO.test(f) ? f.replace(/\?[\s)*_.]*$/, "") : f.replace(OUTRA_PERGUNTA, ""));
const E_RECEBER = /\b(?:receb\w*|ganh\w*|entra\w*|cai|cair|caem|me dev\w*|me pag\w*|vao? pagar|devem|vem|vir)\b/;
/** A mesma palavra, no plural, ou com uma letra trocada de lugar, a mais ou a menos ("priaa"). */
function casa(a: string, b: string): boolean {
  if (a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) > 2 && a.replace(/s$/, "") === b.replace(/s$/, ""))) return true;
  if (Math.min(a.length, b.length) < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  if (a.length === b.length && [...a].sort().join("") === [...b].sort().join("")) return true;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/** Tem outro que serve tão bem quanto o escolhido no que ela disse? ("a comissão atrasou", de quem tem três; "a luz", que é a conta e a parte do irmão) */
function parecidos(n: Novo, novos: Novo[], l: Leitura, contas: string[]): { nome: string; item?: ItemDela }[] {
  const x = n.item, fala = tokens(l.dito.f), achadas = (nome: string, ditas: string[]) => tokens(nome).filter((t) => ditas.some((p) => casa(p, t)));
  const ditas = achadas(x.nome, fala).length ? fala : tokens(`${l.dito.f} ${l.dito.perto}`), minhas = new Set(achadas(x.nome, ditas));
  const pelo = (o: { total: number; falta: number }) => [l.dito, ...l.dito.antes].flatMap((d) => d.numeros).some((v) => v > 31 && (Math.abs(v - o.total) < 0.005 || Math.abs(v - o.falta) < 0.005));
  const serve = (nome: string, o?: ItemDela) => {
    const delas = new Set(achadas(nome, ditas));
    if (![...minhas].every((t) => delas.has(t)) || (pelo(x) && !(o && pelo(o)))) return false;
    return delas.size === minhas.size || !FICA_FORA.test(l.dito.f);
  };
  const outros = l.itens.filter((o) => {
    if (novos.some((k) => k.item.codigo === o.codigo) || l.naoDeve.includes(o) || [...novos, ...l.jaAssim].some((k) => k.item !== x && k.item.tipo === o.tipo && mesmoNome(k.item.nome, o.nome)) || (x.falta && !o.falta && o.tipo !== "R") || (o.tipo === "E" && x.tipo === "E" && mesmoNome(o.nome, x.nome))) return false;
    // o mesmo ganho em outro mês: vale o mais próximo, a não ser que ela diga o mês
    if (mesmoNome(o.nome, x.nome) && o.tipo === x.tipo) return (o.mes ?? "9") < (x.mes ?? "9") && !new RegExp(`\\b${fold(monthName(x.mes!))}\\b`).test(l.dito.f);
    return serve(o.nome, o);
  });
  return [...outros.map((o) => ({ nome: o.nome, item: o })), ...contas.filter((c) => serve(c)).map((nome) => ({ nome }))];
}
const distancia = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const citar = (x: ItemDela) => `${x.codigo} ${x.nome}`;
const trocar = (p: Plano, f: (m: Mudanca) => Mudanca): Plano => ({ ...p, mudancas: p.mudancas.map(f) });

function porquePerguntar(novos: Novo[], plano: Plano, l: Leitura, c: Computed, leve: boolean): Duvida[] {
  const out: Duvida[] = [], quantos = new Set(novos.map((n) => n.item.codigo)).size, f = l.dito.f, tudo = TUDO.test(f), atual = monthKeyOf(l.hoje), cur = c.months.find((m) => m.key === atual);
  const contas = cur ? [...cur.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta), ...cur.avulsas.filter((b) => !b.pago && !b.fatura).map((b) => b.conta)] : [];
  // qual deles
  for (const n of tudo ? [] : novos) {
    if (l.pedido?.parte?.[n.item.codigo] === "nao" || n.lugar) continue;
    const p = parecidos(n, novos, l, contas), itens = p.flatMap((x) => (x.item ? [x.item] : []));
    if (!p.length) continue;
    const opcoes = quantos === 1 && !l.outroMes?.length && itens.length === p.length && p.length === 1 ? [n.item, ...itens].map((x): Opcao => ({ titulo: cortar(x.nome, 20), texto: `é ${x.nome}`, plano: trocar(plano, (m) => ({ ...m, itens: [citar(x)] })) })) : undefined;
    const nomes = p.slice(0, 5).map((x) => (x.item ? `*${x.nome}*${x.item.falta ? ` (${money(x.item.falta)}${x.item.dia ? `, dia ${x.item.dia}` : ""})` : ""}` : `a conta *${x.nome}*`));
    out.push({ texto: `Você também tem ${nomes.join(", ")}. ${opcoes ? "Qual delas é?" : `É ${n.item.nome} mesmo?`}`, ...(opcoes && mesmoNome(opcoes[0].titulo, opcoes[1].titulo) === false ? { opcoes } : {}) });
    break;
  }
  // só este mês, ou todos: a resposta vale para as linhas que não diziam
  const semVale = novos.filter((n) => n.semVale);
  if (semVale.length) {
    const mes = mesDele(semVale[0].item.mes ?? atual), linhas = new Set(semVale.flatMap((n) => n.semVale!)), caiuAssim = semVale.filter((n) => n.feito === "caiu" && n.valor != null);
    // ("já caiu, e é 420", todo mês: o que caiu também é 420, como ela leu)
    const com = (vale: Mudanca["vale"]): Plano => ({ ...plano, mudancas: plano.mudancas.map((m) => (linhas.has(m) || l.juntos?.some((x) => x.m === m && !m.vale) ? { ...m, vale, ...(vale === "daqui_em_diante" && !m.desde && caiuAssim.some((n) => n.semVale!.includes(m)) ? { desde: caiuAssim[0].item.mes! } : {}), itens: m.itens.filter((i) => vale !== "so_este" || !l.juntos?.some((x) => x.m === m && acharItem(i, l.itens)?.codigo === x.codigo)) } : m)).filter((m) => m.itens.length) });
    out.push({ texto: `É só em ${mes} ou todo mês?`, opcoes: [{ titulo: `Só em ${mes}`, texto: `só em ${mes}`, plano: com("so_este") }, { titulo: "Todo mês", texto: "todo mês", plano: com("daqui_em_diante"), certa: caiuAssim.length === semVale.length }] });
  }
  // as parcelas da mesma pessoa: uma só muda, ou andam todas?
  for (const n of novos.filter((k) => k.item.tipo === "E" && k.mes != null && k.item.mes && !k.partes)) {
    const dela = l.itens.filter((o) => o.tipo === "E" && o.mes && mesmoNome(o.nome, n.item.nome)).sort((a, b) => a.mes!.localeCompare(b.mes!)), vai = (o: ItemDela) => novos.find((k) => k.item === o)?.mes ?? o.mes;
    if (!dela.some((o) => o !== n.item && o.mes !== n.item.mes && vai(o) === n.mes)) continue;
    const primeira = dela.find((o) => novos.some((k) => k.item === o))!, passo = distancia(primeira.mes!, n.mes!), andam = dela.slice(dela.indexOf(primeira)), tira = (m: Mudanca) => ({ ...m, itens: m.itens.filter((i) => !dela.some((o) => acharItem(i, [o]))) });
    out.push({ texto: `${n.item.nome} tem mais de uma parcela, e assim mais de uma fica em ${mesDele(n.mes!)}.`, opcoes: [
      ...(passo > 0 ? [{ titulo: "Andam todas", texto: "as parcelas andam todas", plano: { ...plano, mudancas: [...plano.mudancas.map(tira).filter((m) => m.itens.length), { faz: "mudar" as const, itens: andam.map(citar), campo: "mes" as const, para: `+${passo}`, vale: "" as const, desde: "" }] } }] : []),
      { titulo: cortar(`Juntas em ${mesDele(n.mes!)}`, 20), texto: `ficam juntas em ${mesDele(n.mes!)}`, plano },
    ] });
    break;
  }
  if (CONDICAO.test(f)) out.push({ texto: "Isso já vale, ou só se acontecer? Eu ainda não guardo pedido com “se”." });
  else if (emDuvida(f)) out.push({ texto: "Quer que eu mude mesmo?" });
  if (tudo && contas.length && !E_RECEBER.test(f) && !l.itens.some((i) => tokens(i.nome).some((t) => tokens(f).some((p) => casa(p, t))))) out.push({ texto: "Entendi só o que você tem a receber: as contas a pagar ficam como estão." });
  const mexido = new Map<string, number>(), noApp = (k: string) => (c.months.some((m) => m.key === k) ? k : atual);
  // (de um mês que ainda não nasceu, a conta é com o de agora)
  for (const { item: x, ...n } of novos) if (x.tipo === "G" && x.mes && n.feito !== "caiu") mexido.set(noApp(x.mes), (mexido.get(noApp(x.mes)) ?? 0) + (n.apaga ? x.falta || x.total : n.mes != null && n.mes !== x.mes ? (x.mes < atual ? 0 : x.falta) : n.valor != null ? Math.abs(n.valor - x.total) : 0));
  const entra = (k: string) => c.months.find((m) => m.key === k)?.incomes.filter((i) => !i.auto).reduce((s, i) => s + i.ganho, 0) ?? 0;
  if (new Set(novos.filter((n) => n.apaga).map((n) => n.item.codigo)).size > 1) out.push({ texto: "Tiro todos?" });
  else if (quantos >= 5) out.push({ texto: `São ${quantos} de uma vez.` });
  else if ([...mexido].some(([k, v]) => v > entra(k) * PARTE_GRANDE + 0.004)) out.push({ texto: "É uma parte grande do que entra no mês." });
  if (leve && !out.length) out.push({ texto: "Entendi certo?" });
  return out;
}
const PARTE_GRANDE = 0.3;

// ───────── fazer numa cópia e conferir ─────────

const TABELAS = ["incomes", "emprestimos", "fontes"] as const, SEM_CONTAR = new Set<string>(["seq", "rev", "esperando", ...TABELAS]);
const txt = (x: unknown) => JSON.stringify(x);
/** O que ela disse que ainda não caiu ou não pagou: a ordem em que está guardado não quer dizer nada, e vazio é o mesmo que nenhum. */
const semOrdem = (x: Record<string, string> = {}) => { const l = Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)); return l.length ? l : undefined; };
const resto = (d: Doc, menos: string[] = []) => txt(Object.entries({ ...d, aindaDevo: semOrdem(d.aindaDevo) }).filter(([k, v]) => v !== undefined && !SEM_CONTAR.has(k) && !menos.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
const inteiro = (d: Doc) => resto(d) + TABELAS.map((k) => txt([...((d[k] ?? []) as { id: number | string }[])].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1)))).join("");
/** O que vale cada linha: inteiro, e já recebido. */
function valores(d: Doc, hoje: string): Map<string, [number, number]> {
  const v = new Map<string, [number, number]>();
  for (const m of computeAll(datasetOf(d), hoje).months) for (const i of m.incomes) if (!i.auto) v.set(`G${i.id}`, [i.ganho, i.recebido]);
  for (const e of d.emprestimos ?? []) v.set(`E${e.id}`, [e.valor, e.devolvido]);
  return v;
}
/** Os meses de que a mudança precisa: o de chegada, o de começo, e o seguinte ao que muda só uma vez (ele nasce copiando este). */
function prepararMeses(d: Doc, novos: Novo[]) {
  const ultimo = () => d.months.map((m) => m.key).sort().pop() ?? "";
  for (const n of novos) if (n.item.tipo === "G") {
    for (const k of [n.mes, ...(n.partes ?? []).map((p) => p.mes), ...(adiante(n) ? [n.desde] : [n.item.mes])]) if (k && !d.months.some((m) => m.key === k)) {
      if (k < ultimo()) throw new Recusa(`${mesDele(k)} é de antes de você começar aqui`);
      ops.ensureMonth(d, k);
    }
    if (n.item.fixo && !adiante(n) && n.item.mes === ultimo()) ops.ensureMonth(d, addMonths(n.item.mes!, 1));
  }
}
/** Primeiro o que vale dali em diante; o que é só de uma vez vem por cima. */
const naOrdem = (novos: Novo[]) => [...novos].sort((a, b) => Number(adiante(b)) - Number(adiante(a)) || (adiante(a) ? a.desde.localeCompare(b.desde) : 0));
/** Quais mudanças valem em cada linha dela, na ordem em que são feitas, vistas de fora de quem grava. `soNome`: a de uma vez só muda o nome em todos os meses. */
function valemEm(base: Doc, novos: Novo[]): Map<number | string, { n: Novo; soNome?: true }[]> {
  const out = new Map<number | string, { n: Novo; soNome?: true }[]>(), poe = (id: number | string, x: { n: Novo; soNome?: true }) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const n of naOrdem(novos)) {
    poe(n.alvo!, { n });
    const i = n.item.tipo === "G" && n.item.fixo && (adiante(n) || n.nome) ? base.incomes.find((x) => x.id === n.alvo) : undefined;
    if (i) for (const x of nosOutrosMeses(base, i)) poe(x.id, adiante(n) ? { n } : { n, soNome: true });
  }
  return out;
}
/** As datas por que ele passa enquanto a mudança é feita (`inicio`: onde ele estava quando voltou a faltar), vistas de fora de quem grava. */
function datasDele(x: Income, dela: Novo[]): { datas: { mes: string; dia: number | null }[]; inicio: number } {
  const datas = [{ mes: x.month, dia: x.dia ?? null }];
  let inicio = 0;
  for (const n of dela) {
    if (n.feito === "voltou") inicio = datas.length - 1;
    const { mes, dia } = datas[datas.length - 1], p = n.partes?.some((k) => k.caiu) ? undefined : n.partes?.[0];
    if (n.mes != null || n.dia !== undefined) datas.push({ mes: n.mes ?? mes, dia: n.dia === undefined ? dia : n.dia });
    if (p && (p.mes || adiante(n))) datas.push({ mes: p.mes ?? mes, dia: p.dia ?? null });
  }
  return { datas, inicio };
}
/** O que o app anota sozinho num ganho que mudou (`marcou` e `adiou`): a regra é a de repo.ts, e aqui ela confere o que foi gravado. */
function marcasCertas(x: Income, y: Income, dela: Novo[], hoje: string): { marcou?: boolean; adiou: boolean } {
  const tem = (f: Novo["feito"]) => dela.some((n) => n.feito === f), atual = monthKeyOf([hoje, todayISO()].sort()[1]), era = tem("voltou") ? { status: "Pendente" as const, marcou: undefined } : x, { datas, inicio } = datasDele(x, dela);
  // parar o de todo mês não é marcar
  const fica = (y.acabou && dela.every((n) => n.apaga && adiante(n))) || era.status === "Recebido" || (era.status === "Parcial" && era.marcou != null);
  return {
    marcou: y.status === "Pendente" ? undefined : fica ? era.marcou : !(x.month < atual || (tem("caiu") && y.month < atual)),
    adiou: Boolean(x.adiou) || (era.status === "Pendente" && datas.slice(inicio).some(({ dia }, k, l) => k > 0 && l[k - 1].dia != null && (dia ?? 0) > l[k - 1].dia!)),
  };
}
/** O "ainda não caiu" depois da mudança: acaba com a data nova, com a marca de que caiu ou sem o ganho, e nasce no que volta a faltar. O resto fica igual. */
function aindaDevoCerto(base: Doc, feita: Doc, valem: ReturnType<typeof valemEm>, hoje: string): Doc["aindaDevo"] {
  const out = { ...base.aindaDevo };
  for (const x of base.incomes) {
    const y = feita.incomes.find((k) => k.id === x.id), ref = refDoGanho(x.id), dela = (valem.get(x.id) ?? []).filter((k) => k.n.item.tipo === "G" && !k.soNome).map((k) => k.n), { datas, inicio } = datasDele(x, dela);
    if (y) datas.push({ mes: y.month, dia: y.dia ?? null });
    const mudou = (l: typeof datas) => l.some((k) => k.mes !== l[0].mes || k.dia !== l[0].dia), { mes, dia } = datas[inicio];
    if (!y || mudou(datas) || (y.status !== "Pendente" && y.status !== x.status)) delete out[ref];
    if (y?.status === "Pendente" && dela.some((n) => n.feito === "voltou") && eraParaTerCaido({ month: mes, dia }, hoje) && !mudou(datas.slice(inicio))) out[ref] = "";
  }
  return out;
}
/** Grava, e deixa em cada mudança as linhas em que ela mexeu: é delas que sai o texto. */
function aplicar(d: Doc, novos: Novo[], g: Grava): UndoOp[] {
  prepararMeses(d, novos);
  for (const n of novos) n.alvo = alvoDe(d, n);
  return naOrdem(novos).flatMap((n) => {
    const { grava, linhas } = PODE[n.item.tipo], antes = new Map(linhas(d).map((x) => [x.id, txt(x)])), undo = grava(d, n, g);
    n.linhas = linhas(d).filter((x) => antes.get(x.id) !== txt(x)).map((x) => x.id);
    return undo;
  });
}
const falhou = (qual: string): never => { console.warn(`[mudancas] conferência: ${qual}`); throw new Recusa("alguma coisa não bateu na conferência"); };
/** As conferências 4 a 6, na cópia: a soma, só o que ela pediu mudou, e o desfazer devolve tudo. */
function simular(d: Doc, novos: Novo[], g: Grava): { base: Doc; feita: Doc } {
  const eraAssim = structuredClone(d);
  prepararMeses(eraAssim, novos);
  const ficouAssim = structuredClone(eraAssim), undo = aplicar(ficouAssim, novos, { ...g, caiu: [] });
  // a parte que entrou noutro mês é conferida no lugar dela, e o resto como se tivesse caído no próprio ganho
  const deFora = novos.flatMap((n): DeFora[] => (n.fora || n.lugar?.id != null ? [{ de: n.alvo as number, fora: n.fora, ...(n.lugar && n.partes ? { volta: { lugar: n.lugar, valor: n.partes.reduce((s, p) => s + (p.caiu ? p.valor : 0), 0) } } : {}) }] : []));
  if (!deFora.every((x) => ficouNoLugar(eraAssim, ficouAssim, x))) falhou("a parte saiu do mês em que estava");
  const [base, feita] = deFora.length ? [numaLinhaSo(eraAssim, deFora), numaLinhaSo(ficouAssim, deFora)] : [eraAssim, ficouAssim];
  if (novos.some((n) => adiante(n) && n.feito)) falhou("de todo mês, nenhum fica como recebido");
  const antes = valores(base, g.hoje), esperado = [0, 0], ficou = [0, 0], valem = valemEm(base, novos);
  for (const [t, regra] of Object.entries(PODE) as [Tipo, NaTabela][]) {
    const deste = novos.filter((n) => n.item.tipo === t), eram = regra.linhas(base), sao = regra.linhas(feita);
    for (const x of eram) {
      const y = sao.find((k) => k.id === x.id), aqui = (valem.get(x.id) ?? []).filter((k) => k.n.item.tipo === t), dela = aqui.filter((k) => !k.soNome).map((k) => k.n), [vale, caiu] = antes.get(`${t}${x.id}`) ?? [0, 0], valor = dela.filter((n) => n.valor != null).pop()?.valor;
      if (!y) { if (!dela.some((n) => n.apaga)) falhou("sumiu uma linha que ela não pediu"); continue; }
      const [a, b] = [x, y] as unknown as Record<string, unknown>[], campos = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => txt(a[k]) !== txt(b[k]));
      const nome = aqui.map((k) => k.n.nome).filter(Boolean).pop();
      if (nome && t === "G" && !fold((y as Income).descricao).startsWith(fold(nome))) falhou("o nome novo não ficou em todos os meses");
      if (campos.some((k) => !dela.some((n) => regra.mexe(n).includes(k)) && !(k === "descricao" && aqui.length) && !(k === "acabou" && deste.some((n) => n.apaga && adiante(n) && mesmoNome((x as Income).descricao, base.incomes.find((i) => i.id === n.alvo)!.descricao))))) falhou(`mudou o que ela não pediu: ${campos.join(", ")}`);
      // no próprio item também: o que o app anota sozinho é o que ele anotaria, e não qualquer valor
      if (t === "G" && campos.length) { const certo = marcasCertas(x as Income, y as Income, dela, g.hoje), { marcou, adiou } = y as Income; if (marcou !== certo.marcou || Boolean(adiou) !== certo.adiou) falhou("a marca do app não é a que ele poria"); }
      const ele = dela.find((n) => n.alvo === x.id && !adiante(n)) ?? dela.find((n) => n.alvo === x.id), meio = dela.some((n) => n.apaga), partes = (ele?.partes ?? []).reduce((s, p) => s + (p.caiu ? p.valor : 0), 0);
      // quanto esta linha tem de valer agora: o que ela disse, ou o mesmo de antes
      const novo = meio ? caiu : valor ?? vale, inteira = vale > 0.004 && caiu >= vale - 0.004;
      esperado[0] += novo;
      esperado[1] += ele?.feito === "caiu" ? novo : ele?.feito === "voltou" ? partes : (inteira ? novo : caiu) + partes;
      // de um mês que ainda não chegou, só fica recebido o que ela disse que foi
      if (t === "G" && (y as Income).month > monthKeyOf(g.hoje) && comVista(feita, y as Income).recebido > caiu + 0.004 && !partes && !inteira) falhou("ficou recebido um que ainda não chegou");
    }
    const novas = sao.filter((y) => !eram.some((x) => x.id === y.id)).length;
    if (novas > deste.reduce((s, n) => s + (n.partes?.length ?? (n.mes != null && pelaMetade(n.item) ? 1 : 0)) * [...valem.values()].filter((l) => l.some((k) => k.n === n && !k.soNome)).length, 0)) falhou("nasceu uma linha a mais");
  }
  for (const [v, r] of valores(feita, g.hoje).values()) { ficou[0] += v; ficou[1] += r; }
  if (esperado.some((v, k) => Math.abs(v - ficou[k]) > 0.009)) falhou("a soma não bate");
  // o que tinha ido deste ganho para uma meta sai dela junto (repo.ts)
  const metas = novos.some((n) => (n.apaga || n.feito === "voltou") && base.incomes.some((i) => i.id === n.alvo && i.dono)) ? ["metas"] : [];
  if (resto({ ...eraAssim, aindaDevo: aindaDevoCerto(eraAssim, ficouAssim, valem, g.hoje) }, metas) !== resto(ficouAssim, metas)) falhou("mudou outra coisa dela");
  if (inteiro(eraAssim) === inteiro(ficouAssim)) falhou("nada mudou");
  const volta = structuredClone(ficouAssim);
  for (const op of structuredClone(undo).reverse()) ops.applyUndo(volta, op);
  if (inteiro(volta) !== inteiro(eraAssim)) falhou("o desfazer não devolve tudo");
  return { base, feita };
}

// ───────── a resposta, com o que ficou gravado ─────────

const emData = (mes: string | null, dia: number | null) => (!mes ? "sem data" : dia ? `${dia} de ${mesDele(mes)}` : `${mesDele(mes)}, sem dia`);
/** Uma linha do dinheiro dela, como está gravada. */
interface NaConta { id: number | string; mes: string | null; dia: number | null; total: number; caiu: number; falta: number }
function naConta(d: Doc, tipo: Tipo): NaConta[] {
  if (tipo === "E") return (d.emprestimos ?? []).map((e) => ({ id: e.id, mes: e.vence?.slice(0, 7) ?? null, dia: e.vence ? Number(e.vence.slice(8, 10)) : null, total: e.valor, caiu: e.devolvido, falta: emAberto(e) }));
  return d.incomes.filter((i) => !i.auto).map((i) => { const v = comVista(d, i); return { id: i.id, mes: i.month, dia: i.dia ?? null, total: v.ganho, caiu: v.recebido, falta: v.falta }; });
}
/** O que mudou num item. `era` e `ficou`: a linha de antes e as de depois, de onde saem os números e as datas da frase. */
interface Contado { nome: string; mudou: string; era?: NaConta; ficou: NaConta[] }
/** De quanto para quanto, de quando para quando, e até onde vale. Nada aqui sai do plano: é a conta de antes e a de depois. */
function contar(n: Novo, base: Doc, feita: Doc, hoje: string): Contado {
  const x = n.item, atual = monthKeyOf(hoje);
  if (x.tipo === "R") return { nome: `*${x.nome}*`, mudou: n.apaga && n.vale !== "so_este" ? "saiu do que você recebe" : `eu não espero mais em ${mesDele(atual)}. Quando cair, me diz quanto veio`, ficou: [] };
  const antes = naConta(base, x.tipo), era = antes.find((y) => y.id === n.alvo)!, quanto = ` (${money(era.falta > 0.004 ? era.falta : era.total)})`;
  // as linhas dele: a que muda e as que nasceram dela. (O de todo mês muda igual nos meses seguintes: quem confere é contaTudo)
  const ficou = naConta(feita, x.tipo).filter((y) => (y.id === n.alvo || (n.linhas!.includes(y.id) && !antes.some((k) => k.id === y.id))) && (!adiante(n) || y.mes === n.desde)).sort((a, b) => iso(a.mes ?? "9999-99", a.dia ?? 0).localeCompare(iso(b.mes ?? "9999-99", b.dia ?? 0)));
  // o que deixou de ser devido: ela fica sabendo o que houve com o saldo
  const deixou = x.tipo !== "E" || !base.saldos.length ? 0 : n.apaga ? era.falta : Math.max(0, r2(era.total - (n.valor ?? era.total))), saldo = deixou <= 0.004 ? "" : n.engano ? `. Os ${money(deixou)} voltam para o seu saldo, porque não saíram` : `. O seu saldo não muda, porque ${n.apaga && !pelaMetade(x) ? "esse dinheiro saiu" : `os ${money(deixou)} saíram`} de verdade`;
  if (n.apaga) {
    const fica = pelaMetade(x) ? `. Os ${money(era.caiu)} que já ${x.tipo === "E" ? "voltaram" : "caíram"} ficam` : "";
    return { nome: `*${x.nome}*${quanto}`, mudou: `${x.tipo === "E" ? "saiu do que te devem" : !x.fixo || !n.vale ? `saiu do que ${era.falta > 0.004 ? "falta receber" : "você recebeu"}` : n.vale === "so_este" ? `não vem em ${mesDele(era.mes!)}. Nos outros meses continua` : `não vem mais, de ${mesDele(n.desde)} em diante`}${fica}${saldo}`, era, ficou };
  }
  const soma = (k: "total" | "caiu") => r2(ficou.reduce((s, y) => s + y[k], 0)), total = soma("total"), abertas = ficou.filter((y) => y.falta > 0.004), uma = abertas.length === 1 ? abertas[0] : ficou.length === 1 ? ficou[0] : undefined;
  // (o que já tinha caído inteiro, e só mudou de valor, não caiu nem voltou)
  const entrou = era.falta > 0.004 || abertas.length ? r2(soma("caiu") - era.caiu) : 0;
  const mudouTotal = Math.abs(total - era.total) > 0.004, mudouData = Boolean(uma && (uma.mes !== era.mes || uma.dia !== era.dia)), dito: string[] = [];
  const quando = (y: NaConta) => (!y.mes ? "sem data" : y.mes < atual ? `de ${mesDele(y.mes)}` : `para ${emData(y.mes, y.dia)}`), faltam = () => dito.push(`faltam *${money(uma!.falta)}*, ${quando(uma!)}`);
  if (n.nome && n.nome !== x.nome) dito.push(`agora é *${n.nome}*`);
  if (mudouTotal) dito.push(`de ${money(era.total)} para *${money(total)}*`);
  if (entrou < -0.004) dito.push(`voltou para o que ${x.tipo === "E" ? "te devem" : "falta receber"}`);
  else if (entrou > 0.004 && abertas.length) dito.push(`já ${x.tipo === "E" ? "voltaram" : "caíram"} *${money(mudouTotal ? soma("caiu") : entrou)}*`);
  const de = uma && era.mes === uma.mes && era.dia && uma.dia ? `do dia ${era.dia} para` : era.mes ? `de ${emData(era.mes, era.dia)} para` : "para";
  if (abertas.length > 1) dito.push(abertas.map((y) => `*${money(y.falta)}* ${quando(y)}`).join(", "));
  else if (entrou > 0.004 && !abertas.length) dito.push(mudouData || n.disseQuando ? `caiu em *${emData(ficou[ficou.length - 1].mes, ficou[ficou.length - 1].dia)}*` : "já caiu");
  // o que falta não é o que o título diz: vai com o valor
  else if (uma && uma.falta > 0.004 && (entrou > 0.004 || (era.caiu > 0.004 && Math.abs(uma.falta - era.falta) > 0.004 && (mudouData || (era.falta > 0.004 && entrou < -0.004))))) faltam();
  else if (mudouData) dito.push(`${de} *${emData(uma!.mes, uma!.dia)}*`);
  const repete = x.fixo && n.vale && (mudouTotal || (!entrou && mudouData) || (!entrou && abertas.length > 1)) && (adiante(n) || ficou.every((y) => y.mes === era.mes));
  // o mês seguinte tinha outro valor inteiro, e as partes dele são outras
  const seguinte = !adiante(n) || !n.partes ? [] : naConta(feita, x.tipo).filter((y) => y.mes === addMonths(n.desde, 1) && n.linhas!.includes(y.id)), outras = seguinte.some((y) => !ficou.some((z) => z.dia === y.dia && Math.abs(z.total - y.total) < 0.005)) ? `. Nos outros meses, ${eLista(seguinte.map((y) => `*${money(y.total)}* dia ${y.dia ?? "?"}`))}` : "";
  const ate = !repete ? "" : adiante(n) ? `, de ${mesDele(n.desde)} em diante${outras}${n.fica ? `. O de ${mesDele(n.fica)} fica como estava` : ""}` : `, só em ${mesDele(era.mes!)}`;
  // o de um mês que ainda vem diz de qual é, se o resto da frase não disser
  const mudou = `${dito.join(", ")}${ate}${saldo}`, deQual = x.fixo && !adiante(n) && era.mes && era.mes > atual && !mudou.includes(mesDele(era.mes)) ? ` de ${mesDele(era.mes)}` : "";
  return { nome: `*${x.nome}*${deQual}${mudouTotal ? "" : quanto}`, mudou, era, ficou };
}
/**
 * A conferência 7, uma só, para a resposta e para a pergunta: o texto conta tudo que mudou no que falta receber? Cada valor e cada data
 * que ficou gravado está escrito, e a soma de cada mês (o seguinte ao último também, que nasce copiando) muda só o que está escrito.
 */
function contaTudo(novos: Novo[], linhas: Contado[], base: Doc, feita: Doc, hoje: string) {
  const [a, b] = [base, feita].map((d) => { const x = structuredClone(d), ultimo = x.months.map((m) => m.key).sort().pop(); if (ultimo && novos.some((n) => n.item.fixo)) ops.ensureMonth(x, addMonths(ultimo, 1)); return x; });
  const mudou = new Map<string, number>(), soma = (k: string, v: number) => mudou.set(k, (mudou.get(k) ?? 0) + v), onde = (t: Tipo, y: NaConta) => `${t}${y.mes ?? ""}`;
  for (const t of ["G", "E"] as const) { for (const y of naConta(b, t)) soma(onde(t, y), y.falta); for (const y of naConta(a, t)) soma(onde(t, y), -y.falta); }
  novos.forEach((n, k) => {
    const { nome, mudou, era, ficou } = linhas[k], t = n.item.tipo, texto = `${nome}: ${mudou}`, total = r2(ficou.reduce((s, y) => s + y.total, 0));
    if (!era) return;
    soma(onde(t, era), era.falta);
    for (const y of ficou) {
      soma(onde(t, y), -y.falta);
      if (n.apaga || y.falta <= 0.004) continue;
      if (Math.abs(y.falta - era.falta) > 0.004 && ![y.falta, total].some((v) => texto.includes(money(v)))) falhou("o texto não diz quanto falta");
      if ((y.mes !== era.mes || y.dia !== era.dia) && !texto.includes(y.mes && y.mes < monthKeyOf(hoje) ? mesDele(y.mes) : emData(y.mes, y.dia))) falhou("o texto não diz para quando");
    }
  });
  // daqui em diante: os outros meses mudam igual ao primeiro, até a mudança seguinte
  for (const [id, l] of valemEm(a, novos)) {
    const i = novos.some((n) => n.alvo === id) ? undefined : a.incomes.find((x) => x.id === id), dela = l.filter((k) => !k.soNome).map((k) => k.n);
    if (!i || !dela.some(adiante)) continue;
    const { falta } = comVista(a, i);
    soma(`G${i.month}`, dela.some((n) => n.apaga) ? falta : falta - (dela.filter((n) => n.valor != null).pop()?.valor ?? falta));
  }
  const errado = [...mudou].find(([, v]) => Math.abs(v) > 0.009);
  if (errado) falhou(`o que falta receber mudou em ${errado[0]}, e o texto não conta`);
}
const FALTOU: Record<Exclude<Plano["naoDeu"], "">, string> = {
  condicao: "eu ainda não guardo pedido com “se”. Quando acontecer, me avisa aqui que eu mudo na hora",
  mover_mes: "passar uma conta para outro mês eu ainda não faço",
  mudar_dia: "mudar o dia de uma conta só neste mês eu ainda não faço. Dá para mudar o dia dela em todos os meses",
  pagar_parte: "dar baixa em só uma parte disso eu ainda não faço",
  juntar: "juntar duas coisas numa só eu ainda não faço. Dá para apagar uma e mudar o valor da outra",
  fora_da_lista: "não achei isso no que você tem anotado. Me diz o nome ou o valor?",
  pagar_por_ela: "pagar, transferir e cobrar é sempre com você: eu anoto e lembro",
  outro: "isso eu ainda não faço por aqui",
};
const maiuscula = (t: string) => t.replace(/^\p{Ll}/u, (l) => l.toUpperCase()), comPonto = (t: string) => (/[?.]$/.test(t) ? t : `${t}.`);

// ───────── a porta de entrada ─────────

/** O plano, como cada item estava na lista que o cérebro leu, e o que ela escreveu. */
export interface PedidoDePlano { plano: Plano; vistos: Record<string, string>; texto: string; conversa: string[]; /** quem leu foi o modelo leve */ leve?: true; /** a mesma mensagem fez outra coisa: "não mudei nada" não seria verdade */ comOutras?: true; /** ela disse sim ao que está escrito aqui */ viu?: string; /** e aos que são de outro mês */ todos?: true; /** da parte que já estava como recebida, por código: caiu mesmo? */ parte?: Record<string, SeCaiu>; /** o plano põe este valor no lugar do que já tinha caído: ela confirma antes */ troca?: { codigo: string; para: number } }
/** Fica em `esperando.plano` até o "sim" dela (24 h). `dia`: só falta o dia do que já mudou de mês. `nao`: o que dizer quando ela deixa como está. */
export interface PlanoEsperando { pergunta: string; opcoes: { texto: string; pedido: PedidoDePlano }[]; dia?: PedidoDePlano; nao?: string; /** a pergunta é se a parte deste caiu mesmo: a primeira opção é o sim, a segunda é o não */ parte?: EmDuvida; /** e as dos outros do mesmo pedido, já respondidas ou não */ partes?: EmDuvida[]; /** a pergunta é se o valor é no lugar do que estava (a primeira opção) ou a mais */ troca?: true }
export interface RespostaDoPlano { texto: string; /** o fim de `texto`, quando ela precisa responder: com outra coisa na mensagem, vai por último */ pergunta?: string; undo: UndoOp[]; feito?: string; /** mexeu no dinheiro do mês (e não só em quem deve a ela) */ noMes?: boolean; /** o dinheiro que caiu com isto */ caiu?: CaiuAgora[]; botoes?: { titulo: string; texto: string }[] }

const vistosDe = (itens: ItemDela[]) => Object.fromEntries(itens.map((i) => [i.codigo, i.marca]));
/** O que o cérebro escreveu errado (código, forma): é só isso que uma segunda volta conserta. */
export function problemaDoPlano(plano: Plano, itens: ItemDela[], hoje: string): string | null {
  try { lerPlano(plano, { hoje, itens, dito: oQueDisse("", [], hoje), duvidas: [], jaAssim: [], naoDeve: [] }); return null; } catch (e) { return e instanceof Recusa && e.formato ? e.message : null; }
}
export const pedidoDoPlano = (plano: Plano, itens: ItemDela[], texto: string, conversa: string[]): PedidoDePlano => ({ plano, vistos: vistosDe(itens.filter((i) => plano.mudancas.some((m) => m.itens.some((x) => acharItem(x, [i, ...itens.filter((y) => y.resto?.codigo === i.codigo)]))))), texto: texto.slice(0, 1_500), conversa: conversa.slice(-3).map((x) => x.slice(0, 500)) });

/** O que o cérebro mandou junto com o plano. `sobrou`: a frase que não está na lista do app (comandos.ts). */
export interface JuntoDoPlano { acoes: Intent[]; comando?: string; sobrou?: string }
/** O que o app sabe fazer com uma frase que não está na lista, se a entendeu inteira ("emprestei 100 para o Wesley, devolve dia 30"). */
const SEI_FAZER = new Set<Intent["kind"]>(["emprestimo", "devolucao", "recebimento", "ganhoFixo", "gasto", "compromisso"]);
/**
 * O que veio junto do plano. O mesmo dinheiro não entra nem muda duas vezes: o que o plano já faz sai; o que é do mesmo item, e o plano
 * não faz, entra nele ("a comissão agora é 900 e chama bônus"). O resto roda: `antes` ou `depois` dele, e o que não dá é dito. Nada some.
 */
export function juntarAoPlano(junto: JuntoDoPlano, plano: Plano, itens: ItemDela[], texto: string, hoje: string): { plano: Plano; antes: Intent[]; depois: Intent[]; comando?: string } {
  const l: Leitura = { hoje, itens, dito: oQueDisse(texto, [], hoje), duvidas: [], jaAssim: [], naoDeve: [], todos: true }, extra: Mudanca[] = [], antes: Intent[] = [], depois: Intent[] = [], naoFiz: string[] = [];
  let novos: Novo[] = [];
  try { novos = lerPlano(plano, l); } catch (e) { if (!(e instanceof Recusa)) throw e; }
  const perto = (a: number, b: number | undefined) => b != null && Math.abs(a - b) < 0.005, tem = (nome: string, t: string) => tokens(nome).some((x) => casa(x, t));
  /** o item do plano de que se fala: o nome inteiro dele está no que foi dito. `quase`: só uma parte do nome.
   * O mesmo item pode estar em duas linhas ("caiu hoje, e a partir de janeiro é 3500"): `esse` diz qual delas é a que interessa. */
  const doPlano = (dito: string, esse: (n: Novo) => boolean = () => true) => {
    const um = (l: Novo[]) => l.find(esse) ?? l[0], n = um(novos.filter((k) => tokens(k.item.nome).length > 0 && tokens(k.item.nome).every((t) => tem(dito, t)))), quase = n ?? um(novos.filter((k) => mesmoAssunto(dito, k.item.nome)));
    return quase && { n: quase, certo: Boolean(n) };
  };
  const poe = (n: Novo, m: Partial<Mudanca>) => { extra.push({ faz: "mudar", itens: [citar(n.item)], campo: "", para: "", vale: n.vale, desde: adiante(n) ? n.desde ?? "" : "", ...m }); };
  const caiu = (n: Novo) => n.feito === "caiu" || Boolean(n.partes?.some((p) => p.caiu));
  /** já está no plano? `nada`: não é dele, e segue o caminho de sempre */
  const ver = (i: Intent, frase: string): "feito" | "nada" | "depois" => {
    const nome = i.kind === "recebimento" ? i.de : i.kind === "devolucao" ? i.pessoa : i.kind === "corrigir" || i.kind === "apagar" || i.kind === "ganhoFixo" ? i.descricao ?? "" : "";
    const alvo = nome && !((i.kind === "corrigir" || i.kind === "apagar") && !frase && i.alvo && i.alvo !== "ganho") ? doPlano(nome, (k) => i.kind === "recebimento" || i.kind === "devolucao" ? caiu(k) : i.kind === "apagar" ? Boolean(k.apaga) : i.kind === "ganhoFixo" ? k.valor != null && perto(i.valor, k.valor) : i.kind === "corrigir" && i.valorNovo != null && k.valor != null && perto(i.valorNovo, k.valor)) : undefined, n = alvo?.n;
    if (!n) return "nada";
    if (i.kind === "recebimento" || i.kind === "devolucao") {
      if (!caiu(n)) return "depois";
      const partes = (n.partes ?? []).filter((p) => p.caiu).map((p) => p.valor);
      if (i.valor == null || [n.item.falta, n.item.total, n.valor, ...partes].some((v) => perto(i.valor!, v))) return "feito";
      // outro valor, com o mesmo nome: anotar de novo contaria duas vezes
      if (!alvo!.certo) return "depois";
      naoFiz.push(`${money(i.valor)} de ${n.item.nome}, porque esse eu já marquei como recebido. Se é outro dinheiro, me manda só ele`);
      return "feito";
    }
    if (i.kind === "ganhoFixo") {
      // "vai me dar mais 200 dia 20" é dinheiro novo; o de todo mês, com o valor do plano, é o mesmo
      if (i.parcelas || !n.item.fixo) return "depois";
      if (!perto(i.valor, n.valor ?? n.item.total)) { if (n.valor != null || !alvo!.certo) return "depois"; poe(n, { campo: "valor", para: String(i.valor) }); }
      if (i.dia != null && i.dia !== (n.dia ?? n.item.dia)) { if (n.dia != null || !alvo!.certo) return "depois"; poe(n, { campo: "dia", para: String(i.dia) }); }
      return "feito";
    }
    if (i.kind === "apagar") { if (n.apaga) return "feito"; if (!alvo!.certo) return "depois"; poe(n, { faz: "apagar" }); return "feito"; }
    if (i.kind !== "corrigir") return "nada";
    const muda: Partial<Mudanca>[] = [];
    if (i.valorNovo != null && !perto(i.valorNovo, n.valor) && !n.partes) { if (n.valor != null) return "depois"; muda.push({ campo: "valor", para: String(i.valorNovo) }); }
    if (i.descricaoNova && !mesmoNome(i.descricaoNova, n.nome ?? "")) { if (n.nome) return "depois"; muda.push({ campo: "nome", para: i.descricaoNova }); }
    if (muda.length && !alvo!.certo) return "depois";
    for (const m of muda) poe(n, m);
    return "feito";
  };
  for (const i of junto.acoes) {
    if (i.kind === "retorno" || i.kind === "conversa") { depois.push(i.kind === "retorno" ? { ...i, noTeste: true } : i); continue; }
    const r = ver(i, "");
    if (r === "nada") antes.push(i); else if (r === "depois") depois.push(i);
  }
  const frases = (junto.comando ?? "").split("; ").filter(Boolean).filter((x) => {
    const a = lerAdiamento(x, hoje), alvo = a?.quem ? doPlano(a.quem) : undefined;
    if (a) {
      const mudaData = (n: Novo) => Boolean(n.apaga || n.mes != null || n.dia != null || n.partes?.some((p) => p.mes));
      if (a.quem ? alvo && mudaData(alvo.n) : novos.some(mudaData)) return false;
      if (!alvo?.certo) return true;
      poe(alvo.n, { campo: "mes", para: a.dia ? iso(a.mes, a.dia) : a.mes });
      return false;
    }
    const [i, ...mais] = parseMessage(x, hoje);
    return !i || mais.length > 0 || ver(i, x) !== "feito";
  });
  for (const x of (junto.sobrou ?? "").split(/\s*;\s*/).filter(Boolean)) {
    const [i, ...mais] = parseMessage(x, hoje), ditos = oQueDisse(texto, [], hoje);
    // só o que o app leu inteiro, com os números que ela disse
    if (i && !mais.length && SEI_FAZER.has(i.kind) && numerosDitos([x]).every((v) => foiDito(v, ditos))) { const r = ver(i, x); if (r !== "feito") depois.push(i); } else naoFiz.push(`*${nomeLimpo(x).replace(/[?.!]+$/, "")}*. Me manda só isso, com outras palavras?`);
  }
  if (naoFiz.length) depois.push({ kind: "conversa", texto: naoFiz.map((x) => comPonto(`Uma parte eu não fiz: ${x}`)).join("\n") });
  return { plano: extra.length ? { ...plano, mudancas: [...plano.mudancas, ...extra] } : plano, antes, depois, ...(frases.length ? { comando: frases.join("; ") } : {}) };
}

const DEIXA = "deixa como está", PODE_MUDAR = "pode mudar", MUDA_TAMBEM = "muda também";
const eLista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0] ?? "");
/** "Tudo", e algo não mudou: ela fica sabendo o quê, com quem deve a ela junto. Se ela falou só dos bolos, a lista é só dos bolos. */
function oQueFica(novos: Novo[], l: Leitura, titulo: [string, string], itens: ItemDela[]): string[] {
  const f = l.dito.f, tem = (nome: string, t: string) => tokens(nome).some((x) => casa(x, t)), atual = monthKeyOf(l.hoje);
  const assim = l.jaAssim.filter(({ item: x }) => !parteFica(l, x)), jaEstao = [...l.jaAssim.filter((x) => !assim.includes(x)).map(({ item: x }) => aParteFica(x.nome, r2(x.total - x.falta), faltaDe(x))), ...(assim.length ? [`Já ${/está|estão/.test(titulo[0] + titulo[1]) ? (assim.length > 1 ? "estão" : "está") : assim.length > 1 ? "estavam" : "estava"} assim: ${assim.slice(0, 6).map(({ item: x, como }) => `${x.nome} (${como || comoEsta(x)})`).join(", ")}${assim.length > 6 ? ` e mais ${assim.length - 6}` : ""}.`] : [])];
  // (o nome dito depois de "menos" é de quem fica, e não do assunto)
  const comum = /\bresto\b/.test(f) ? [] : tokens(f.split(/\b(?:menos|so|exceto|tirando|fora)\b/)[0]).filter((t) => novos.every((n) => tem(n.item.nome, t)));
  const outros = !TUDO.test(f) || !novos.some((n) => n.item.tipo !== "R") ? [] : itens.filter((o) => o.falta && !novos.some((n) => n.item.codigo === o.codigo || (n.item.tipo === o.tipo && mesmoNome(o.nome, n.item.nome))) && !l.jaAssim.some((x) => x.item.codigo === o.codigo) && !l.outroMes?.some((n) => n.item.codigo === o.codigo) && (!l.naoDeve.length || ehDivida(o)) && (!comum.length || comum.some((t) => tem(o.nome, t))))
    .sort((a, b) => Number((a.mes ?? atual) !== atual) - Number((b.mes ?? atual) !== atual)).filter((o, k, todos) => todos.findIndex((x) => x.tipo === o.tipo && mesmoNome(x.nome, o.nome)) === k);
  const fora = [...l.naoDeve, ...outros];
  return [...jaEstao, ...(fora.length ? [`${titulo[fora.length > 1 ? 1 : 0]}: ${fora.slice(0, 6).map((o) => `${o.nome}${o.falta ? ` (${money(o.falta)}${o.mes && o.mes !== atual ? `, ${mesDele(o.mes)}` : ""})` : ""}`).join(", ")}${fora.length > 6 ? ` e mais ${fora.length - 6}` : ""}.`] : [])];
}
const comoEsta = (x: ItemDela) => [x.total ? money(x.total) : "", x.mes && x.tipo !== "R" ? (x.dia ? emData(x.mes, x.dia) : mesDele(x.mes)) : ""].filter(Boolean).join(", ") || "varia";
/** Tudo já está como ela disse: responde como está, sem "não mudei nada". */
const comoJaEsta = (l: Leitura): string => l.jaAssim.map(({ item: x, como }) => (parteFica(l, x) ? aParteFica(x.nome, r2(x.total - x.falta), faltaDe(x)) : `*${x.nome}* ${como === "já caiu" ? "já está como recebido" : como ? "já está no que falta receber" : `já está assim: ${comoEsta(x)}`}.`)).join("\n");
/** Ela acabou de responder que a parte deste caiu, sim. */
const parteFica = (l: Leitura, x: ItemDela) => l.pedido?.parte?.[x.codigo] === "caiu" && temParte(x);
/** Faz o que o plano pede, tudo ou nada. Na dúvida deixa a pergunta em `d.esperando` e não muda mais nada. */
export function executarPlano(d: Doc, p: PedidoDePlano, hoje: string, receber: Receber): RespostaDoPlano {
  const g: Grava = { hoje, receber, caiu: [] }, faltou = p.plano.naoDeu ? FALTOU[p.plano.naoDeu] : "", nada = p.comOutras ? "" : " Não mudei nada.";
  if (!p.plano.mudancas.length) return { texto: p.comOutras ? comPonto(`Uma parte eu não fiz: ${faltou}`) : `${comPonto(maiuscula(faltou))}${nada}`, undo: [] };
  const itensDeAgora = () => itensDela(d, computeAll(datasetOf(d), hoje), hoje), c = computeAll(datasetOf(d), hoje), itens = itensDela(d, c, hoje);
  /** lê, simula e confere. Um plano só vira gravação passando por aqui */
  const preparar = (plano: Plano, vistos: Record<string, string>, itens: ItemDela[], todos = Boolean(p.todos)) => {
    const so = numGanhoSo(plano, itens, { ...p, vistos }), l: Leitura = { hoje, itens: so.itens, dito: oQueDisse(p.texto, p.conversa, hoje), duvidas: [], todos, jaAssim: [], naoDeve: [], pedido: so.p, ...(so.naDuvida.length ? { naDuvida: so.naDuvida } : {}) };
    l.dito.numeros.push(...so.somas);
    const novos = lerPlano(so.plano, l);
    for (const n of novos) if (so.fora[n.item.codigo]) n.fora = so.fora[n.item.codigo];
    // a tela pode ter mudado o item no meio
    if (novos.some((n) => so.p.vistos[n.item.codigo] !== n.item.marca) || itens.some((y) => y.resto && so.fora[y.resto.codigo]?.partes.some((f) => f.id === y.id) && vistos[y.codigo] !== y.marca)) throw new Recusa("isso mudou enquanto a gente conversava. Me manda de novo?");
    if (!novos.length) return { l, novos, linhas: [], viu: "" };
    const { base, feita } = simular(d, novos, g), linhas = novos.map((n) => contar(n, base, feita, hoje));
    contaTudo(novos, linhas, base, feita, hoje);
    return { l, novos, linhas, viu: linhas.map((x) => `${x.nome}: ${x.mudou}.`).join("\n") };
  };
  const tentar = (...x: Parameters<typeof preparar>) => { try { const r = preparar(...x); return r.viu ? r : null; } catch (e) { if (e instanceof Recusa) return null; throw e; } };
  /** "Tudo pro dia 30", com o bolo de janeiro no meio: os deste mês já mudaram, e este é perguntado pelo nome. */
  const deOutro = (l: Leitura): { texto: string; plano: PlanoEsperando } | null => {
    if (!l.outroMes?.length) return null;
    const agora = itensDeAgora(), marcas = vistosDe(agora), so = (deles: ItemDela[]): Plano => ({ naoDeu: "", mudancas: p.plano.mudancas.flatMap((m) => { const itens = m.itens.filter((x) => acharItem(x, deles)); return itens.length ? [{ ...m, itens, vale: m.vale || "so_este" }] : []; }) });
    const eles = agora.filter((i) => l.outroMes!.some((n) => n.item.codigo === i.codigo)), dao = eles.filter((i) => tentar(so([i]), marcas, agora, true)), r = dao.length ? tentar(so(dao), marcas, agora, true) : null;
    // o que nem daria para mudar (30 de fevereiro) ou já está assim entra na lista do que ficou
    l.outroMes = l.outroMes.filter((n) => dao.some((i) => i.codigo === n.item.codigo));
    if (!r) return null;
    const texto = `${r.novos.map((n, k) => `${r.novos.length > 1 ? "• " : ""}*${n.item.nome}* é de ${mesDele(n.item.mes!)}: ${r.linhas[k].mudou}.`).join("\n")}${r.novos.length > 1 ? "\n" : " "}Mudo também?`;
    return { texto, plano: { pergunta: texto.replace(/\*/g, ""), nao: r.novos.length > 1 ? "Certo, esses ficam como estavam." : "Certo, esse fica como estava.", opcoes: [{ texto: MUDA_TAMBEM, pedido: { ...p, plano: so(dao), vistos: marcas, viu: r.viu, todos: true, comOutras: undefined } }] } };
  };
  const espera = (plano: PlanoEsperando) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano }; };
  const doOutro = [{ titulo: "Muda também", texto: MUDA_TAMBEM }, { titulo: "Deixa como está", texto: DEIXA }];
  try {
    const { troca, ...certo } = p, xis = troca && itens.find((i) => i.codigo === troca.codigo);
    if (troca && xis) {
      // "foram 150", com 200 já anotados: no lugar, ou a mais? Os outros do pedido esperam junto
      const { texto, botoes: [so, mais] } = perguntaDaTroca(xis, troca.para), soValor = p.plano.mudancas.every((m) => m.itens.every((i) => acharItem(i, [xis])) && !/\d{4}-\d\d/.test(m.para)) && tentar(p.plano, p.vistos, itens), sim: PedidoDePlano = { ...certo, parte: { ...p.parte, [xis.codigo]: "nao" }, ...(soValor ? { viu: soValor.viu } : {}) }, outras = p.plano.mudancas.filter((m) => m.campo !== "feito" || !m.itens.some((i) => acharItem(i, [xis]))).map((m) => (xis.resto ? { ...m, itens: m.itens.map((i) => (acharItem(i, [xis]) ? `${xis.resto!.codigo} ${xis.nome}` : i)) } : m));
      const { [xis.codigo]: _dela, ...dosOutros } = p.parte ?? {}, aMais = tentar({ ...p.plano, mudancas: outras }, p.vistos, itens), soma = aMais ? { ...certo, plano: { ...p.plano, mudancas: outras }, parte: dosOutros, ...(soValor ? { viu: aMais.viu } : {}) } : null, pergunta = `${p.comOutras ? "" : "Ainda não mudei nada. "}${texto}`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [{ texto: so.texto, pedido: sim }, ...(soma ? [{ texto: mais.texto, pedido: soma }] : [])], troca: true });
      return { texto: pergunta, pergunta, undo: [], botoes: [so, soma ? mais : { titulo: "Deixa como está", texto: DEIXA }] };
    }
    const { l, novos, linhas, viu } = preparar(p.plano, p.vistos, itens), emLista = novos.length > 1 ? viu.replace(/^/gm, "• ") : viu;
    const [x] = l.naDuvida ?? [];
    if (x) {
      const { texto, botoes } = perguntaDaParte(x), com = (caiu: SeCaiu): PedidoDePlano => ({ ...p, parte: { ...p.parte, [x.codigo]: caiu } });
      const dele = [x, ...itens.filter((i) => i.codigo === x.resto?.codigo)], maisAlgum = p.plano.mudancas.some((m) => m.campo !== "feito" || m.itens.some((i) => !acharItem(i, dele))), pergunta = `${!maisAlgum ? "" : p.comOutras ? "Isto eu ainda não mudei. " : "Ainda não mudei nada. "}${texto}`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [{ texto: botoes[0].texto, pedido: com("caiu") }, { texto: botoes[1].texto, pedido: com("nao") }], parte: parteDe(x), partes: itens.filter((i) => temParte(i) && (p.parte?.[i.codigo] || l.naDuvida!.some((n) => n.codigo === i.codigo))).map(parteDe) });
      return { texto: pergunta, pergunta, undo: [], botoes };
    }
    if (!novos.length) {
      const outro = deOutro(l);
      if (outro) espera(outro.plano);
      return outro ? { texto: `O que é deste mês já está assim.\n\n${outro.texto}`, pergunta: outro.texto, undo: [], botoes: doOutro } : { texto: `${comoJaEsta(l) || "Já está assim."}${faltou ? ` ${comPonto(`O resto eu não fiz: ${faltou}`)}` : ""}`, undo: [] };
    }
    // ela já leu exatamente isto na pergunta (ou isto e mais), e pediu de novo com as palavras dela
    const lido = (v?: string) => v != null && viu.split("\n").every((x) => v.split("\n").includes(x));
    const jaLeu = d.esperando?.plano && !CONDICAO.test(l.dito.f) && !emDuvida(l.dito.f) && Date.now() - Date.parse(d.esperando.em) < 3600_000 && d.esperando.plano.opcoes.some((o) => lido(o.pedido.viu));
    // (o "sim" vale para o que estava escrito. Se a conta de agora dá outra coisa, pergunta de novo)
    // (e o que ela acabou de responder, item por item, não se pergunta de novo)
    const respondeu = p.plano.mudancas.every((m) => m.campo === "feito") && novos.every((n) => l.pedido?.parte?.[n.item.codigo] === "nao");
    const duvidas = p.viu === viu || jaLeu || respondeu ? [] : [...(p.viu != null ? [{ texto: "Mudou desde que eu perguntei." }] : []), ...l.duvidas, ...porquePerguntar(novos, p.plano, l, c, Boolean(p.leve))].filter((x, k, todas) => todas.findIndex((y) => y.texto === x.texto) === k);
    if (duvidas.length) {
      const opcoes = (duvidas.find((x) => x.opcoes)?.opcoes ?? []).flatMap((o) => { const r = tentar(o.plano, vistosDe(itens), itens); 
        // a resposta pode abrir outra dúvida, que ela ainda não leu: aí pergunta
        const abre = !o.certa && r?.l.duvidas.some((x) => x.opcoes && !duvidas.some((y) => y.texto === x.texto));
        return r ? [{ ...o, pedido: { ...p, plano: o.plano, viu: abre ? undefined : r.viu, vistos: vistosDe(r.novos.map((n) => n.item)) } }] : []; });
      const todas = opcoes.length ? opcoes : [{ titulo: "Pode mudar", texto: PODE_MUDAR, pedido: { ...p, viu } }];
      const razoes = [...duvidas].sort((a, b) => Number(Boolean(a.opcoes)) - Number(Boolean(b.opcoes))).map((x) => x.texto).join(" "), pergunta = `${razoes}${razoes.endsWith("?") ? "" : opcoes.length > 1 ? " Como fica?" : " Posso mudar?"}`;
      espera({ pergunta: `${viu} ${pergunta}`.replace(/\*/g, ""), opcoes: todas.map((o) => ({ texto: o.texto, pedido: o.pedido })) });
      const depois = l.outroMes?.length ? [`Depois eu pergunto de ${eLista(l.outroMes.map((n) => `*${n.item.nome}*, que é de ${mesDele(n.item.mes!)}`))}.`] : [];
      const texto = [`${p.comOutras ? "Isto eu ainda não mudei." : "Ainda não mudei nada."} ${novos.length > 1 ? "Entendi assim" : "Entendi"}:\n${emLista}`, ...oQueFica(novos, l, ["Fica como está", "Ficam como estão"], itens), ...depois, ...(faltou ? [comPonto(`O resto eu não faço: ${faltou}`)] : []), pergunta].join("\n\n");
      return { texto, pergunta: texto, undo: [], botoes: [...todas.map(({ titulo, texto }) => ({ titulo, texto })), { titulo: "Deixa como está", texto: DEIXA }] };
    }
    delete d.esperando;
    const undo = aplicar(d, novos, g), outro = deOutro(l);
    const saida = [`${novos.every((n) => n.apaga) ? "Tirei" : "Mudei"}:${novos.length > 1 ? "\n" : " "}${emLista}`, ...oQueFica(novos, l, ["Ficou como estava", "Ficaram como estavam"], itens)];
    if (faltou) saida.push(comPonto(`O resto eu não fiz: ${faltou}`));
    // mudou de mês sem o dia: a resposta dela é a mesma mudança, agora com ele
    const semDia = itensDeAgora().filter((i) => i.falta && i.dia == null && novos.some((n) => n.semDia && n.item.tipo === i.tipo && n.linhas!.includes(i.id))), pedeDia = semDia.length > 0 && !faltou;
    if (pedeDia) saida.push("Ficou sem dia. Se souber, mande só o dia: *dia 10*.");
    if (outro) saida.push(outro.texto);
    if (outro || pedeDia) espera({
      ...(outro?.plano ?? { pergunta: `Em que dia cai: ${semDia.map((i) => i.nome).join(", ")}`, opcoes: [] }),
      ...(pedeDia ? { dia: { plano: { mudancas: [{ faz: "mudar", itens: semDia.map(citar), campo: "dia", para: "", vale: "", desde: "" }], naoDeu: "" }, vistos: vistosDe(semDia), texto: "", conversa: semDia.map((i) => i.nome), todos: true } } : {}),
    });
    return { texto: saida.join("\n\n"), undo, feito: linhas.map((x) => `${x.nome}: ${x.mudou}`.replace(/\*/g, "")).join("; "), noMes: novos.some((n) => n.item.tipo === "G"), ...(g.caiu.length ? { caiu: g.caiu } : {}), ...(outro ? { botoes: doOutro, pergunta: outro.texto } : {}) };
  } catch (e) {
    if (!(e instanceof Recusa)) throw e;
    return { texto: `${p.comOutras ? "Uma parte eu não fiz" : "Não mudei nada"}: ${comPonto(e.message)}${faltou ? ` ${comPonto(maiuscula(faltou))}` : ""}`, undo: [] };
  }
}

const SIM = /^(?:sim|s|ss|isso|isso mesmo|isso ai|pode|pode sim|pode ser|pode mudar|pode tirar|quero|quero sim|claro|ok|certo|aham|uhum|manda|manda ver|faz isso|confirmo|confirma|por favor|sim por favor)$/;
const NAO = /^(?:nao|n|nao precisa|nao quero|nao,? deixa(?: assim)?|deixa(?: como (?:esta|ta)| assim| quieto| pra la| para la)?|cancela|agora nao|depois)$/;
const MENOS = /^(?:sim|pode(?: mudar| tirar)?|isso|claro|ok|certo|beleza|blz|tudo|todos)?[\s,]*(?:tudo |todos )?(?:menos|exceto|tirando|fora|so nao|mas nao) (?:[oa]s? |d[oa]s? )?(.+)$/;
/** "Sim, menos o bônus": o mesmo pedido, sem o que ela tirou, já lido e confirmado. Null: ela falou de outra coisa. */
function menosEsses(p: PedidoDePlano, quais: string): PedidoDePlano | null {
  const nomeDe = (i: string) => i.replace(/^\s*[A-Z]\s?\d+\s*/, ""), itens = [...new Set(p.plano.mudancas.flatMap((m) => m.itens))], ditas = tokens(quais);
  const fora = itens.filter((i) => tokens(nomeDe(i)).some((t) => ditas.some((q) => casa(q, t))));
  if (!fora.length || fora.length === itens.length || ditas.some((q) => !fora.some((i) => tokens(nomeDe(i)).some((t) => casa(q, t))))) return null;
  const viu = p.viu?.split("\n").filter((x) => !fora.some((i) => x.startsWith(`*${nomeDe(i)}*`))).join("\n");
  return { ...p, ...(viu != null ? { viu } : {}), plano: { ...p.plano, mudancas: p.plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((i) => !fora.includes(i)) })).filter((m) => m.itens.length) } };
}
/**
 * O que ela respondeu à pergunta do plano. O botão vale 24 h; o "sim" solto, só na mensagem seguinte. `resto`: o que ela pediu junto com a
 * resposta. Null: é outro assunto, e quem lê é o cérebro.
 */
export function respostaDoPlano(texto: string, d: Pick<Doc, "esperando" | "conversa"> & Partial<Pick<Doc, "actions">>, agora: Date, temQuemLer = false): { pedido: PedidoDePlano; resto?: { dita: string; pede: string } } | { reply: string } | null {
  const e = d.esperando, p = e?.plano, horas = e ? (agora.getTime() - Date.parse(e.em)) / 3600_000 : 0, velha = horas > 24;
  if (!e || !p || horas > (p.parte ? 72 : 24)) return null;
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim(), toque = velha ? undefined : p.opcoes.find((o) => fold(o.texto) === f);
  if (toque) return { pedido: toque.pedido };
  const deixa = { reply: p.nao ?? "Certo, ficou tudo como estava." };
  if (f === fold(DEIXA) && p.opcoes.length && !velha) return deixa;
  const outroAssunto = d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000);
  if (p.parte) {
    const { [p.parte.codigo]: _desta, ...parte } = p.opcoes[0].pedido.parte ?? {}, pedido: PedidoDePlano = { ...p.opcoes[0].pedido, parte }, todas = p.partes ?? [p.parte];
    // o botão de outro do mesmo pedido, já respondido: troca só a resposta dele, e a pergunta deste continua
    const outro = velha ? undefined : todas.find((x) => x.botoes?.some((b) => fold(b) === f));
    if (outro) return { pedido: comResposta(pedido, { partes: { [outro.codigo]: fold(outro.botoes[0]) === f ? "caiu" : "nao" }, certo: true, dita: "" }, todas) };
    const r = lerResposta(texto, p.parte, todas), ultima = d.conversa[d.conversa.length - 1];
    if (!r) return !velha && !outroAssunto && NAO.test(f) ? deixa : null;
    // "foram 95", depois de "mercado 90": o valor pode ser do que ela anotou no meio, e quem lê é o cérebro (sem ele, o app pergunta de novo)
    if (temQuemLer && outroAssunto && typeof r.partes[p.parte.codigo] === "number" && d.actions?.some((a) => !a.undone && a.createdAt > e.em)) return null;
    const resto = r.resto ? { resto: { dita: r.dita, pede: r.resto } } : {};
    // passou tempo ou outro assunto, ou a mesma mensagem chegou duas vezes: não dá para saber se é desta. Pergunta de novo
    const repetida = [...d.conversa].reverse().find((m) => m.de === "voce"), dobrada = Object.keys(parte).length > 0 && fold(repetida?.texto ?? "") === fold(texto) && agora.getTime() - Date.parse(e.em) < 4_000;
    if (velha || outroAssunto || dobrada) return outroAssunto && ultima?.de === "banqueiro" && (ultima.cartoes?.botoes?.length || /\?\s*$/.test(ultima.texto)) && !ultima.texto.replace(/\*/g, "").includes(p.pergunta) ? null : { pedido, ...resto };
    return { pedido: comResposta(pedido, r, todas), ...resto };
  }
  if (outroAssunto) return null;
  if (p.troca && (SIM.test(f) || /^(?:sim,? )?(?:foi |e )?so isso(?: mesmo)?$/.test(f))) return { pedido: p.opcoes[0].pedido };
  if (p.troca && p.opcoes[1] && /^(?:nao, )?(?:e |foi |sao |foram )?a mais$/.test(f)) return { pedido: p.opcoes[1].pedido };
  const dia = p.dia && f.match(/^(?:(?:no |pro |para o |e |ate )?dia )?(\d{1,2})$/);
  if (dia) return { pedido: { ...p.dia!, texto, plano: { ...p.dia!.plano, mudancas: p.dia!.plano.mudancas.map((m) => ({ ...m, para: String(Number(dia[1])) })) } } };
  if (p.opcoes.length === 1 && SIM.test(f)) return { pedido: p.opcoes[0].pedido };
  const menos = p.opcoes.length === 1 && f.match(MENOS), sem = menos ? menosEsses(p.opcoes[0].pedido, menos[1]) : null;
  if (sem) return { pedido: sem };
  return p.opcoes.length && NAO.test(f) ? deixa : null;
}
