// "Recebi 2.800": que dinheiro é este? O salário que ainda ia cair, o do mês que vem que caiu antes, o mesmo dito de novo, ou
// outro? Somar calado contava o salário duas vezes. Quando dá para saber, o app marca; na dúvida pergunta, e nada é anotado até
// ela dizer. Aqui ficam a escolha, as perguntas e a leitura das respostas (quem grava é commands.ts, em "recebimento").
// Funções puras (sem servidor), testadas em tests/uma-vez-so.test.ts.
import { ganhoDeUmaVez, nomeBeneficio, TREZE } from "./beneficio";
import { emReais } from "./conversaLivre";
import { comArtigo } from "./coordenador";
import { addMonths, daysInMonth, isoDate, monthKeyOf, monthName, parseISO } from "./dates";
import type { Computed, Dataset, Income, IncomeView, MonthView } from "./finance";
import { ganhosDeAntes } from "./ganhosDeAntes";
import type { Esperando } from "./iniciativa";
import { money, r2 } from "./money";
import type { Intent } from "./parser";
import { mesCalculado } from "./perguntas";
import type { ExtratoLido } from "./store";
import { bestMatch, fold } from "./text";

/** O ganho de uma resposta, e de que mês: ela marca exatamente este. (O mês que ainda não abriu não tem o ganho: vale o nome e o dia.) */
export interface Alvo { id: number; mes: string; nome: string; dia: number | null }
/** `texto` é o que ela vê; com `alvo`, a frase não é lida de novo. */
export interface Opcao { titulo: string; texto: string; alvo?: Alvo }
/** O dinheiro que caiu e ainda não foi anotado, em `Esperando`: o que ela ainda precisa dizer, e o que cada resposta faz. */
export interface Caiu {
  /** null em "recebi o salário", sem o valor */
  valor: number | null;
  /** o dia em que caiu */
  em?: string;
  /** ela disse que foi hoje */
  agora?: true;
  /** a pergunta de novo, em uma ou duas frases: para quem respondeu "sim" sem dizer qual, e para quem mudou de assunto */
  curta: string;
  opcoes: Opcao[];
  /** o que o "não" faz ("Esse é o salário de janeiro?" "Não": é outro dinheiro); sem isto, fica como está */
  nao?: string;
  /** o salário de cada mês, para "é o de janeiro", "é o deste mês" e "caiu adiantado" */
  meses?: MesDele[];
  /** a pergunta diz que o de um mês já está marcado: "é o mesmo" fica como está, e "salário" sozinho não responde */
  marcado?: true;
  /** a pergunta é "Chegaram mais, além desse?" */
  mais?: true;
  /** ela mudou de assunto, e já ouviu que ainda não está anotado */
  avisou?: true;
  /** ela colou uma lista, e o "sim" agora é da lista: esta pergunta, feita nesta hora, volta depois */
  depois?: string;
  /** para onde ela disse que este dinheiro vai */
  para?: string;
  /** e que quer guardar: não é só onde caiu */
  quer?: true;
}
/** O salário de um mês (`quando`: -1 o passado, 0 este, 1 o que vem) e a frase que marca ele; null: já está marcado. */
export interface MesDele { nome: string; mes: string; quando: number; texto: string | null; alvo?: Alvo; /** o primeiro que ainda ia cair */ antes?: true }
export interface PerguntaDoQueCaiu { texto: string; botoes: Opcao[]; espera: Omit<Esperando, "em"> }

const DIA = 86_400_000, FICA = "não, é o mesmo";
/** "Salário" e "Salário (dia 20)" são o mesmo ganho, em duas datas; "Pagamento do dia 15" e "Pagamento do dia 30", também. */
export const semODia = (nome: string) => fold(nome).replace(/ (?:\(dia \d+\)|do dia \d+)$/, "").trim();
const soNome = (i: IncomeView) => i.descricao.replace(/ \(dia \d+\)$/, "");
/** o nome na frase: "Pagamento (dia 15)", porque "do dia 15" se lê como a data em que caiu */
const naFrase = (i: IncomeView, parte = "") => { const m = soNome(i).match(/^(.+) do (dia \d+)$/); return m ? `${m[1]} (${m[2]})` : `${soNome(i)}${parte}`; };
export const alvo = (i: IncomeView): Alvo => ({ id: i.id, mes: i.month, nome: i.descricao, dia: i.dia ?? null });
const mesDe = (k: string) => monthName(k).toLowerCase();
const a = (i: IncomeView) => (/^as? /.test(comArtigo(soNome(i))) ? "a" : "o");
const noDia = (em: string, today: string) => (em === today ? "" : ` dia ${em.slice(8, 10)}/${em.slice(5, 7)}`);
const igual = (x: number, y: number) => Math.abs(x - y) < 0.005;
/** 2.750 no lugar de 2.800: até 10% de diferença */
const quase = (x: number, y: number) => Math.abs(x - y) <= y * 0.1 + 0.005;
const parecido = (x: number, y: number) => x >= y * 0.5 && x <= y * 1.5;

export interface Caindo { ds: Dataset; c: Computed; cur: MonthView; em: string; today: string }
const fixo = (i: IncomeView) => !i.auto && i.tipo === "Fixo" && !nomeBeneficio(i.descricao);
const recebido = (i: IncomeView) => i.falta <= 0.004 && i.recebido > 0.004;
/** Quantos dias faltam, contando de quando o dinheiro caiu, para o dia deste ganho. Null: sem dia certo. */
function faltam(i: IncomeView, k: Caindo): number | null {
  const { y, m } = parseISO(`${i.month}-01`), dia = i.dia ?? (i.tipo === "Fixo" ? k.ds.settings.diaFixo ?? null : null);
  return dia == null ? null : (Date.parse(isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)))) - Date.parse(k.em)) / DIA;
}
const perto = (i: IncomeView, k: Caindo) => { const n = faltam(i, k); return n != null && Math.abs(n) <= 4; };
const doMes = (k: Caindo, key: string) => k.c.months.find((m) => m.key === key)?.incomes ?? [];
const irmaos = (i: IncomeView, l: IncomeView[]) => l.filter((x) => fixo(x) && semODia(x.descricao) === semODia(i.descricao));
/** a mesma parte, em outro mês: a do dia 30 de dezembro, para a do dia 30 de janeiro */
const par = (i: IncomeView, l: IncomeView[]): IncomeView | undefined => { const dele = irmaos(i, l); return dele.find((x) => x.dia === i.dia) ?? dele[0]; };

/**
 * O ganho fixo do mês que vem que pode ter caído antes (o salário do dia 1º, em 31/12): o deste mês não está por cair, e o dia
 * dele está chegando. Até 10 dias com o mesmo valor ou quase, até 5 com um parecido.
 */
export function adiantado(k: Caindo, valor: number | null, nome?: string): IncomeView | null {
  return (mesCalculado(k.c, k.ds, addMonths(k.cur.key, 1), k.today)?.incomes ?? []).find((i) => {
    const n = faltam(i, k);
    if (!fixo(i) || n == null || i.falta < 0.005 || i.recebido > 0.004 || (nome != null && semODia(i.descricao) !== semODia(nome))) return false;
    // (a outra parte deste mês, por cair, só explica este dinheiro se for do valor dele)
    if (irmaos(i, k.cur.incomes).some((x) => x.falta > 0.004 && (valor == null || x === par(i, k.cur.incomes) || quase(valor, x.falta)))) return false;
    return n >= 0 && (valor == null || quase(valor, i.ganho) ? n <= 10 : n <= 5 && parecido(valor, i.ganho));
  }) ?? null;
}

/** "recebi o salário ontem", dito em 1/1: o de dezembro já está recebido, e o de janeiro, do dia 1, é o que caiu em 31/12. */
export function daVirada(k: Caindo, valor: number | null, nome?: string): IncomeView | null {
  const i = monthKeyOf(k.today) > k.cur.key ? adiantado(k, valor, nome) : null;
  return i && i.month === monthKeyOf(k.today) && perto(i, k) && (valor == null || igual(valor, i.ganho)) ? i : null;
}

/** Nos primeiros dias do mês, o salário do dia 20 ainda está longe, e o do mês passado (esta parte dele) já está recebido: é qual? */
function doMesPassado(i: IncomeView, k: Caindo): boolean {
  const n = faltam(i, k), antes = par(i, doMes(k, addMonths(k.cur.key, -1)));
  return i.month === k.cur.key && Number(k.em.slice(8, 10)) <= 6 && n != null && n > 10 && !!antes && recebido(antes);
}
/** A parte do mês passado que ainda não caiu, com a deste mês longe do dia: é ela que está atrasada (o mais antigo primeiro). */
function atrasado(i: IncomeView, k: Caindo): boolean {
  const deste = fixo(i) ? par(i, k.cur.incomes) : undefined;
  return !!deste && deste.falta > 0.004 && deste.recebido < 0.005 && (faltam(deste, k) ?? 0) > 3;
}

/** De duas partes por cair, qual é a deste dinheiro: a do valor dele (ou quase), a do dia dele, e a mais antiga. */
export const aMelhor = (k: Caindo, valor: number | null) => (x: IncomeView, y: IncomeView) => {
  const nota = (i: IncomeView) => (valor != null && igual(valor, i.falta) ? 0 : valor != null && quase(valor, i.falta) ? 1 : 2);
  return nota(x) - nota(y) || Number(perto(y, k)) - Number(perto(x, k)) || (faltam(x, k) ?? 99) - (faltam(y, k) ?? 99);
};
/**
 * O salário em duas datas (1.680 dia 5 e 1.120 dia 20), dito pelo nome: a parte se acha pelo valor primeiro, e depois pela data.
 * `repetida`: a parte deste valor já caiu, e ela disse de novo.
 */
export function parteDoValor(achou: IncomeView, k: Caindo, valor: number | null, dito: string): { parte: IncomeView } | { repetida: IncomeView } {
  const partes = irmaos(achou, k.cur.incomes);
  if (achou.auto || partes.length < 2) return { parte: achou };
  const abertas = partes.filter((i) => i.falta > 0.004).sort(aMelhor(k, valor));
  const dia = Number(dito.match(/ (?:\(|do )dia (\d+)\)?$/)?.[1] ?? 0), dela = dia ? abertas.find((i) => i.dia === dia) : undefined;
  const certa = dela ?? (valor == null ? undefined : abertas.find((i) => igual(i.falta, valor)));
  if (certa) return { parte: certa };
  const ja = valor == null ? undefined : partes.find((i) => igual(i.recebido, valor));
  return ja ? { repetida: ja } : { parte: abertas[0] ?? achou };
}

/** O que é o dinheiro sem nome ("recebi 2800"): o ganho que ele é, as partes que caíram juntas, ou a pergunta. Null: dinheiro novo. */
export function oQueCaiu(k: Caindo, valor: number, doTrabalho = false): { eh: IncomeView } | { todas: IncomeView[] } | { pergunta: PerguntaDoQueCaiu; qual?: IncomeView[] } | null {
  const virou = daVirada(k, valor);
  if (virou) return { eh: virou };
  // a comissão de um mês que passou, que ela ainda não disse se caiu, só entra na pergunta com o valor dela
  const antes = doMes(k, addMonths(k.cur.key, -1)).filter((i) => perto(i, k) || atrasado(i, k)), abertos = [...ganhosDeAntes(k.c, `${k.cur.key}-01`).filter((i) => !fixo(i) && igual(i.falta, valor) && !antes.some((x) => x.id === i.id)), ...antes, ...k.cur.incomes].filter((i) => !i.auto && i.falta > 0.004);
  // de duas partes do mesmo ganho, a do mês mais antigo, e nele a que mais parece: é a que o botão marca
  const umDeCada = (l: IncomeView[]) => l.filter((x, n) => l.findIndex((y) => semODia(y.descricao) === semODia(x.descricao)) === n)
    .map((x) => irmaos(x, l).filter((y) => y.month === x.month).sort(aMelhor(k, valor))[0] ?? x);
  const perguntar = (l: IncomeView[]): ReturnType<typeof oQueCaiu> => {
    const qual = umDeCada(l);
    if (qual.length === 1 && doMesPassado(qual[0], k)) return { pergunta: qualMes(qual[0], k, valor) };
    // "do trabalho", com um ganho fixo só por cair: é ele, mesmo com outro valor
    return doTrabalho && qual.length === 1 ? { eh: qual[0] } : { pergunta: deOndeVeio(qual, k, valor), qual };
  };
  const iguais = abertos.filter((i) => igual(i.falta, valor)), ele = iguais.find((i) => perto(i, k) && fixo(i));
  if (iguais.length) return ele && umDeCada(iguais).length === 1 ? { eh: ele } : perguntar(iguais);
  // o salário em duas datas, que caiu de uma vez só
  const uma = abertos.find((i) => perto(i, k) && fixo(i) && i.month === k.cur.key), todas = uma ? irmaos(uma, k.cur.incomes).filter((i) => i.falta > 0.004) : [];
  if (todas.length > 1 && igual(todas.reduce((s, i) => s + i.falta, 0), valor)) return { todas };
  const cabe = abertos.filter((i) => fixo(i) && (perto(i, k) ? parecido(valor, i.falta) : quase(valor, i.falta)));
  if (cabe.length) return perguntar(cabe);
  const cedo = adiantado(k, valor);
  // (uma fonte dela, como a comissão do dia 28, só diz de quem é quando o valor não é exatamente o do salário)
  if (cedo) return { pergunta: caiuAntes(cedo, k, valor), ...(igual(valor, cedo.ganho) ? {} : { qual: [cedo] }) };
  const caidos = [...doMes(k, addMonths(k.cur.key, 1)), ...k.cur.incomes].filter((i) => fixo(i) && i.recebido > 0.004);
  const ja = caidos.find((i) => igual(i.recebido, valor)) ?? caidos.find((i) => quase(valor, i.recebido));
  return ja ? { pergunta: chegouMais(ja, k, valor), ...(igual(valor, ja.recebido) ? {} : { qual: [ja] }) } : null;
}

const naoAnotei = (valor: number | null) => (valor == null ? "Ainda não anotei nada." : `Ainda não anotei os *${money(valor)}*.`);
const outroDinheiro = (k: Caindo, valor: number) => ({ titulo: "Outro dinheiro", texto: `recebi ${emReais(valor)} de outro dinheiro${noDia(k.em, k.today)}` });
const comNome = (k: Caindo, valor: number | null) => (valor == null ? {} : { frase: `recebi ${emReais(valor)} {nome}${noDia(k.em, k.today)}` });
/** O salário do mês passado, o deste e o do que vem: o que já está marcado, e a frase que marca o que falta. */
function dosMeses(l: IncomeView[], k: Caindo, valor: number | null): MesDele[] {
  return l.flatMap((i) => {
    const meses = [-1, 0, 1].flatMap((quando) => {
      const key = addMonths(monthKeyOf(k.today), quando), aberto = k.c.months.some((m) => m.key === key);
      const partes = irmaos(i, aberto ? doMes(k, key) : quando === 1 ? mesCalculado(k.c, k.ds, key, k.today)?.incomes ?? [] : []);
      if (!aberto && !partes.length) return [];
      // "já está marcado" é da parte, e não do mês: a que o valor diz que é, e, das duas, a mais parecida
      const abertas = partes.filter((x) => x.falta > 0.004).sort(aMelhor(k, valor)), longe = (x: number) => Math.abs(x - (valor ?? 0));
      const caidas = partes.filter((x) => x.recebido > 0.004 && (valor == null || quase(valor, x.recebido))).sort((x, y) => longe(x.recebido) - longe(y.recebido));
      const ja = valor == null ? (abertas.length ? undefined : caidas[0]) : caidas.find((x) => !abertas.some((y) => longe(y.falta) <= longe(x.recebido)));
      const certa = valor == null || ja ? undefined : abertas.filter((x) => quase(valor, x.falta)).sort((x, y) => longe(x.falta) - longe(y.falta))[0], vai = certa ?? (ja ? undefined : abertas[0]);
      // já veio, com outro valor: não dá para saber se é mais dinheiro dele
      if (!vai && !ja && partes.length) return [];
      const parte = vai && partes.length > 1 && !(certa && igual(certa.falta, valor!)) && vai.dia ? ` (dia ${vai.dia})` : "", texto = vai || !partes.length ? deJaneiro({ ...(vai ?? i), month: key }, k, valor, parte) : null;
      return [{ nome: semODia(i.descricao), mes: mesDe(key), quando, texto, ...(vai ? { alvo: alvo(vai) } : {}), dias: faltam(vai ?? ja ?? { ...i, month: key }, k) }];
    });
    const antes = meses.find((x) => x.dias != null && x.dias >= 0);
    return meses.map(({ dias: _dias, ...x }) => (x.quando === antes?.quando ? { ...x, antes: true as const } : x));
  });
}
const soTexto = (l: Opcao[]) => l.map(({ titulo, texto }) => ({ titulo, texto }));
function perguntar(k: Caindo, valor: number | null, texto: string, curta: string, opcoes: Opcao[], mais: Partial<Caiu>, sim?: string): PerguntaDoQueCaiu {
  return { texto: `${texto} Ainda não anotei.`, botoes: soTexto(opcoes), espera: { nome: "", entrada: false, ...(sim ? { sim } : {}), ...comNome(k, valor), semAnotar: true, caiu: { valor, em: k.em, curta: `${naoAnotei(valor)} ${curta}`, opcoes, ...mais } } };
}

/** "recebi 2500", perto do dia do salário de 2.800: de onde veio? */
function deOndeVeio(qual: IncomeView[], k: Caindo, valor: number): PerguntaDoQueCaiu {
  const opcoes = [...qual.slice(0, 2).map((i) => {
    // o botão de uma das duas partes diz qual é ela
    const parte = irmaos(i, doMes(k, i.month)).length > 1 && !igual(i.falta, valor) && i.dia ? ` (dia ${i.dia})` : "";
    return { titulo: soNome(i), texto: `recebi ${emReais(valor)} de ${naFrase(i, parte)}${noDia(k.em, k.today)}`, alvo: alvo(i) };
  }), outroDinheiro(k, valor)];
  return perguntar(k, valor, `Chegaram *${money(valor)}*. De onde veio: ${qual.map((i) => `*${soNome(i)}* (${money(i.falta)} a receber${i.dia ? `, dia ${i.dia}` : ""})`).join(", ")} ou outro dinheiro?`,
    `É ${opcoes.slice(0, -1).map((o) => `*${o.titulo}*`).join(", ")} ou *outro dinheiro*?`, opcoes, { meses: dosMeses(qual.filter(fixo), k, valor) });
}
/** "Esse é o salário de janeiro, que caiu antes?": o de dezembro já caiu. */
export function caiuAntes(i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu {
  const o = a(i), mes = mesDe(i.month), sim = deJaneiro(i, k, valor), outro = valor == null ? null : outroDinheiro(k, valor);
  // (quem chegou em dezembro pode não ter o de dezembro anotado)
  const deste = irmaos(i, k.cur.incomes).length ? `${o.toUpperCase()} de ${mesDe(k.cur.key)} já está como recebid${o}. ` : "", eh = `é ${comArtigo(soNome(i))} de ${mes}, que caiu antes?`;
  return perguntar(k, valor, `${valor == null ? "" : `Chegaram *${money(valor)}*. `}${deste}Ess${o === "a" ? "a" : "e"} ${eh}`, eh.replace("é", "É"),
    [{ titulo: `É ${o} de ${mes}`, texto: sim, alvo: alvo(i) }, outro ?? { titulo: "Não", texto: FICA }], { marcado: true, meses: dosMeses([i], k, valor), ...(outro ? { nao: outro.texto } : {}) }, sim);
}
const deJaneiro = (i: IncomeView, k: Caindo, valor: number | null, parte = "") => `recebi ${valor == null ? "" : `${emReais(valor)} de `}${naFrase(i, parte)} de ${mesDe(i.month)}${noDia(k.em, k.today)}`;
/** Em 2/1, o salário do dia 20: "recebi o salário" é o de dezembro, que já está marcado, ou o de janeiro? */
function qualMes(i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu {
  const o = a(i), antes = mesDe(addMonths(i.month, -1)), mes = mesDe(i.month), texto = deJaneiro(i, k, valor), eh = `é ${comArtigo(soNome(i))} de ${antes}, que já está marcad${o}, ou ${o} de ${mes}, que caiu antes?`;
  return perguntar(k, valor, `${valor == null ? "" : `Chegaram *${money(valor)}*. `}Ess${o === "a" ? "a" : "e"} ${eh}`, eh.replace("é", "É"),
    [{ titulo: `É ${o} de ${antes}`, texto: `é ${o} de ${antes}` }, { titulo: `É ${o} de ${mes}`, texto, alvo: alvo(i) }, ...(valor == null ? [] : [outroDinheiro(k, valor)])], { marcado: true, meses: dosMeses([i], k, valor) });
}
export const deQualMes = (i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu | null => (doMesPassado(i, k) && (valor == null || parecido(valor, i.falta)) ? qualMes(i, k, valor) : null);
/** O mesmo valor, de um ganho fixo que já está recebido: é o mesmo dinheiro, dito de novo, ou chegou mais? */
export function chegouMais(i: IncomeView, k: Caindo, valor: number): PerguntaDoQueCaiu {
  const mes = mesDe(i.month), vem = irmaos(i, doMes(k, addMonths(i.month, 1))).find((x) => x.falta > 0.004 && perto(x, k)) ?? adiantado(k, valor, i.descricao);
  // "caiu o salário de dezembro", dito em 5/1: o de dezembro já está marcado, e o que chegou é o de janeiro
  if (vem && quase(valor, vem.falta)) return caiuAntes(vem, k, valor);
  const proxima = irmaos(i, k.cur.incomes).find((x) => x.id !== i.id && x.falta > 0.004 && perto(x, k));
  // no dia da outra parte, o que chegou a mais é ela
  const sim: Opcao = proxima?.dia ? { titulo: "Chegaram mais", texto: `recebi ${emReais(valor)} de ${naFrase(proxima, ` (dia ${proxima.dia})`)}${noDia(k.em, k.today)}`, alvo: alvo(proxima) } : { ...outroDinheiro(k, valor), titulo: "Chegaram mais" };
  return perguntar(k, valor, `${i.falta > 0.004 ? `*${i.descricao}*: já anotei ${money(i.recebido)} em ${mes}, e faltam ${money(i.falta)}` : `*${i.descricao}* de ${money(i.ganho)} já está como recebid${a(i)} em ${mes}`}. Chegaram mais *${money(valor)}*, além desse?`,
    "Chegaram mais, ou é o mesmo dinheiro?", [sim, { titulo: "É o mesmo", texto: FICA }], { mais: true, meses: dosMeses([i], k, valor) }, sim.texto);
}

// ───────── o extrato ─────────

type Entrada = { data: string; valor: number };
const ganha = (i: Income) => i.ganhoManual ?? i.valorSistema ?? 0;
const PAGAMENTO = /^(?:salario|pagamento|ordenado)$/;
/** Quantos dias vão deste lançamento até o dia deste ganho, no mês do lançamento (`meses` 0) ou no seguinte (1). */
function ateODia(o: Entrada, i: Income, diaFixo: number | null, meses: 0 | 1): number | null {
  const dia = i.dia ?? diaFixo, { y, m } = parseISO(`${addMonths(o.data.slice(0, 7), meses)}-01`);
  return dia == null ? null : (Date.parse(isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)))) - Date.parse(o.data)) / DIA;
}
type Grupo = ExtratoLido["grupos"][number];
/** A linha do banco já diz de quem é: "SALARIO" é o salário, "MARIA ALUGUEL" é o "Aluguel". */
export const temONome = (g: Grupo, i: Income) => (g.natureza === "salario" && PAGAMENTO.test(semODia(i.descricao))) || bestMatch(g.nome, [i], (x) => x.descricao) != null;
/** O 13º é sempre à parte. As férias, o abono e a PLR também, menos na linha de salário com o valor dele: "SALARIO COM ABONO", "SALARIO FERIAS TURISMO LTDA". */
export function entradaAParte(g: Grupo, incomes: Income[]): string | null {
  const nome = ganhoDeUmaVez(g.nome), ultima = [...g.ocorrencias].sort((x, y) => x.data.localeCompare(y.data)).pop();
  return nome && nome !== TREZE && g.natureza === "salario" && ultima && incomes.some((i) => i.tipo === "Fixo" && !i.auto && PAGAMENTO.test(semODia(i.descricao)) && quase(ultima.valor, ganha(i))) ? null : nome;
}
/**
 * De que ganho é cada entrada do extrato. O banco quase sempre mostra só o nome da empresa: valem o valor (até 3% de diferença,
 * "2.800" pode ser 2.812,40) e o dia (até 4). Cada entrada serve a um ganho só, em um mês só: primeiro os que já estão como
 * recebidos ficam com a sua (a comissão que ela contou não vira também o salário), e o que sobrou vai para o ganho por cair mais
 * parecido. Sem dono, a entrada segue pelo nome, como sempre. `todoMes`: nos meses de antes do app, valem os ganhos de agora.
 */
export function donosDasEntradas(grupos: Grupo[], incomes: Income[], diaFixo: number | null, todoMes = false): Map<Entrada, Income> {
  const entradas = grupos.filter((g) => g.tipo === "entrada" && !["transferencia_propria", "investimento"].includes(g.natureza) && !nomeBeneficio(g.nome) && ganhoDeUmaVez(g.nome) !== TREZE).flatMap((g) => g.ocorrencias.filter((o) => o.valor > 0).map((o) => ({ g, o })));
  const dela = incomes.filter((i) => !i.auto && !nomeBeneficio(i.descricao) && ganha(i) > 0), fixos = dela.filter((i) => i.tipo === "Fixo");
  if (todoMes) for (const mes of new Set(entradas.map(({ o }) => o.data.slice(0, 7)))) {
    if (fixos.some((i) => i.month === mes)) continue;
    const modelo = [...new Set(fixos.map((i) => i.month))].sort().find((m) => m > mes);
    dela.push(...fixos.filter((i) => i.month === modelo).map((i) => ({ ...i, month: mes, status: "Pendente" as const, valorRecebido: null })));
  }
  const pares = entradas.flatMap(({ g, o }) => dela.flatMap((i) => {
    const fixo = i.tipo === "Fixo", dia = i.dia ?? (fixo ? diaFixo : null), caiu = i.status === "Recebido", { y, m } = parseISO(`${i.month}-01`);
    const longe = Math.min(...[ganha(i), i.valorRecebido ?? ganha(i)].map((v) => Math.abs(o.valor - v))), exato = longe < 0.005;
    const dias = dia == null ? null : Math.abs(Date.parse(isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)))) - Date.parse(o.data)) / DIA;
    if (dias == null ? !(caiu && exato && o.data.startsWith(i.month)) : dias > 4 || longe > (fixo ? ganha(i) * 0.03 : 0) + 0.005) return [];
    const nome = temONome(g, i);
    // a linha com o nome de um ganho fixo é dele: só fica com outro se o valor for exatamente o do outro
    if (!nome && !(fixo && exato) && fixos.some((x) => temONome(g, x))) return [];
    return [{ o, i, caiu, nome, longe, dias: dias ?? 0 }];
  }));
  const donos = new Map<Entrada, Income>(), servidos = new Set<Income>();
  // de duas entradas iguais, a que já caiu fica com a que serve menos a quem ainda falta
  const falta = (o: Entrada) => Math.min(...pares.filter((p) => !p.caiu && p.o === o).map((p) => p.longe * 10 + p.dias));
  for (const caiu of [true, false]) for (const p of pares.filter((x) => x.caiu === caiu).sort((x, y) => Number(y.nome) - Number(x.nome) || x.longe - y.longe || x.dias - y.dias || (falta(y.o) > falta(x.o) ? 1 : -1))) {
    if (donos.has(p.o) || servidos.has(p.i)) continue;
    donos.set(p.o, p.i); servidos.add(p.i);
  }
  return donos;
}
/** O extrato sem as entradas que já são de um ganho dela com outro nome ("LTDA" é o salário): senão viram um segundo ganho de todo mês. */
export function semOsGanhosDela(e: ExtratoLido, incomes: Income[], diaFixo: number | null): ExtratoLido {
  const donos = donosDasEntradas(e.grupos, incomes, diaFixo, true);
  return { ...e, grupos: e.grupos.filter((g) => {
    if (g.tipo !== "entrada" || !["outro_ganho", "salario"].includes(g.natureza) || !g.ocorrencias.length) return true;
    // vale o último mês em que apareceu: o salário de um ano atrás era outro
    const ultimo = g.ocorrencias.reduce((m, o) => (o.data > m ? o.data : m), "").slice(0, 7);
    return !g.ocorrencias.filter((o) => o.data.startsWith(ultimo)).every((o) => { const i = donos.get(o); return i?.tipo === "Fixo" && !bestMatch(g.natureza === "salario" ? "Salário" : g.nome, [i], (x) => x.descricao); });
  }) };
}
/**
 * O que caiu do salário no mês, pelo extrato: cada parte (1.680 dia 5, 1.120 dia 20) com o seu lançamento. O de janeiro, que
 * caiu em 31/12, não soma no de dezembro. Devolve também as partes que já estavam recebidas.
 */
export function caiuNoExtrato(inc: Income, fixosDoMes: Income[], entradas: Entrada[], diaFixo: number | null): { id: number; valor: number }[] {
  const partes = fixosDoMes.filter((i) => semODia(i.descricao) === semODia(inc.descricao));
  const livres = [...entradas].sort((x, y) => x.data.localeCompare(y.data));
  while (livres.length > partes.length) {
    const o = livres[livres.length - 1];
    if (!partes.some((i) => { const d = ateODia(o, i, diaFixo, 1); return quase(o.valor, ganha(i)) && d != null && d >= 0 && d <= 10; }) || !livres.slice(0, -1).some((x) => quase(x.valor, o.valor))) break;
    livres.pop();
  }
  const total = r2(livres.reduce((s, o) => s + o.valor, 0));
  if (partes.length < 2) return [{ id: inc.id, valor: total }];
  // as duas de uma vez só
  if (livres.length < partes.length && igual(total, r2(partes.reduce((s, i) => s + ganha(i), 0)))) return partes.map((i) => ({ id: i.id, valor: ganha(i) }));
  const out: { id: number; valor: number }[] = [], faltam = [...partes];
  for (const pelo of ["valor", "dia"]) for (const o of [...livres]) {
    const i = faltam.filter((x) => pelo === "dia" || igual(o.valor, ganha(x))).sort((x, y) => Math.abs(ateODia(o, x, diaFixo, 0) ?? 99) - Math.abs(ateODia(o, y, diaFixo, 0) ?? 99))[0];
    if (!i) continue;
    out.push({ id: i.id, valor: o.valor }); faltam.splice(faltam.indexOf(i), 1); livres.splice(livres.indexOf(o), 1);
  }
  return out;
}

const MESES = Array.from({ length: 12 }, (_, n) => fold(monthName(`2026-${String(n + 1).padStart(2, "0")}`))).join("|");
const TRABALHO = "(?:(?:o|a|do|da|de|meu|minha) )*(?:trabalho|trampo|empresa|servico|emprego|patrao|patroa|firma|chefe)";
export const DO_TRABALHO = new RegExp(`^${TRABALHO}$`);
const OUTRO = / de outro dinheiro/, DELE = new RegExp(`^recebi (?:[\\d.,]+ de )?(.+?)(?: \\(dia \\d+\\))?(?: de (?:${MESES}))?(?: dia [\\d/]+)?$`);
const SIM = /^(?:sim|sim sim|s|ss|isso(?: mesmo| ai)?|exato|exatamente|com certeza|claro|pode(?: sim| ser)?|ok|aham|uhum|(?:(?:sim|isso),? )?(?:e|eh|foi|era)(?: sim| isso| ele| ela| esse| essa)?(?: mesm[oa]| sim)?)$/;
/** "é ele", "é esse mesmo", para "Chegaram mais, além desse?": é o que já está anotado, e não mais dinheiro */
const EH_ELE = /^(?:e|eh|foi|era) (?:ele|ela|esse|essa)(?: mesm[oa]| sim)?$/;
const NAO_SEI = /^(?:(?:eu )?(?:nao (?:sei|lembro|tenho certeza)|sei la|nem sei|sei nao)(?: ainda| direito| nao)?)$/;
const ADIANTOU = "(?:(?:que |ele |ela |ja )*(?:caiu|veio|entrou|pagaram|pagou|depositaram|depositou|recebi) )?(?:antes|adiantad[oa]|mais cedo)|(?:me |eles )?(?:adiantaram|anteciparam|adiantou|antecipou)(?: (?:o |meu )*(?:salario|pagamento))?";
const ANTES = new RegExp(`^(?:${ADIANTOU})$`);
/** o mês da resposta: "de janeiro", "deste mês", "o do mês que vem" */
const DITO = new RegExp(`^(?:(?:o|a|do|da|de|no|meu|minha) )*(.*?)(?: ?(?:do|de) )?(?:mes de )?((?:n?esse|n?este|d?esse|d?este) mes|mes(?: que vem| passado| atual)?|proximo mes|${MESES})?(?: mesmo| sim| ja)?(?:,? (?:atrasad[oa]|que ja esta marcad[oa]|(?:que )?(?:${ADIANTOU})))?$`);
const QUANDO: [RegExp, number][] = [[/passado/, -1], [/ss?e mes|ste mes|atual|^mes$/, 0], [/que vem|proximo/, 1]];
/** "o de sempre", "o que faltava": o salário, sem dizer a palavra */
const O_DE_SEMPRE = /^(?:(?:o|a) )?(?:de sempre|de todo mes|d[eo]le|propri[oa]|normal|cert[oa]|que (?:falta|faltava|estava faltando|(?:eu )?(?:ia|vou|tinha) (?:pra |para |que |a )?receber))$/;
/** "não, foi um bico", "é o 13º": outro dinheiro, com o nome que ela deu */
const NATUREZA = /^(?:(?:o|a|os|as|um|uma|uns|umas|do|da|de|dum|duma|meu|minha|meus|minhas) )*(bicos?|freelas?|freelance|extras?|renda extra|horas? extras?|diarias?|faxinas?|vendas?|presente|gorjetas?|comiss(?:ao|oes)|ferias|bonus|plr|rescisao|acerto|13[ºo°]?(?: salario)?|decimo(?: terceiro)?|restituicao|premio)$/;
const UM_MES = `(?:${MESES}|(?:proximo )?mes(?: que vem| passado| atual)?)$`;
/** O nome que quem lê devolveu termina num mês ("Salário de janeiro"), ou é só um mês ("Janeiro", "deste mês")? */
export const falaDeMes = (nome: string) => new RegExp(`(?:^| )${UM_MES}`).test(fold(nome).trim());
export const soUmMes = (nome: string) => new RegExp(`^(?:(?:o|a|do|da|de|n?esse|n?este|d?esse|d?este) )*${UM_MES}`).test(fold(nome).trim());
/** "não", "não é não", "acho que não": responde a pergunta inteira */
const SO_NAO = /^(?:(?:ah|acho que|claro que|com certeza|que|nao) )*(?:nao|n|nada|negativo|nada (?:disso|a ver)|de jeito nenhum|(?:nao|n|nem) (?:e|eh|foi|era)(?: (?:isso|ele|ela|esse|essa))?)(?: nao| mesmo)*$/;
/** "não é salário", "nada a ver com salário", "salário não": o "não" nega o que ela diz junto */
const NEGA = new RegExp(`^(?:ah |acho que |que )*(?:(?:isso|esse|essa|ele|ela)(?: dinheiro)?(?: ai| ja)? )?(?:(?:nao|n)(?: tem)?(?: nada)? a ver com|nada a ver com|(?:ainda )?(?:nao|n|nem)(?: (?:e|eh|foi|era|veio|vem|sao))?) (.{2,34}?)(?: nao| mesmo| ainda)*$|^(?:(?:e|eh|foi) )?(.{2,34}?) (?:nao|n)(?: (?:e|eh|foi|era))?$`);
const NEGA_COM_VERBO = /(?:^| )(?:nao|n|nem) (?:e|eh|foi|era|veio|vem|sao) |a ver com /, O_SALARIO = new RegExp(`^(?:${TRABALHO}|(?:(?:o|a|do|da|de|meu|minha) )*(?:salario|pagamento))$`);
/**
 * O que ela nega e o que ela afirma: "não é salário, é da Ana" nega o salário e afirma "é da Ana". Com vírgula, o "não" responde a
 * pergunta, e vale o que vem depois ("não, foi um bico"). Null: não nega nada disto ("não paguei o aluguel" é outro assunto).
 */
export function oQueNega(texto: string): { nega: string[]; afirma: string } | null {
  const nega: string[] = [], afirma: string[] = [];
  for (const p of texto.replace(/\s+/g, " ").trim().split(/\s*(?:[;\n]|,(?!\d)|\.(?=\s))\s*(?:(?:e sim|mas|e)\s+)?|\s+(?:e sim|mas)\s+/i)) {
    const f = fold(p).replace(/[.!?]+$/, "").trim(), m = f.match(NEGA), o = (m?.[1] ?? m?.[2] ?? "").trim();
    if (!f) continue;
    if (SO_NAO.test(f)) nega.push("");
    else if (/^(?:ainda (?:nao|n)|(?:ainda )?(?:nao|n) (?:caiu|entrou|veio|recebi)(?: ainda| nada)*)$/.test(f)) nega.push("ainda");
    // sem o "é", só o que fala do salário, do mês ou de ter caído antes: "não paguei o aluguel" não é resposta
    else if (o && !NAO_SEI.test(f) && !/\d{2}/.test(o) && (NEGA_COM_VERBO.test(f) || O_SALARIO.test(o) || falaDeMes(o) || /^d[aeo] /.test(o) || ANTES.test(o))) nega.push(o);
    else afirma.push(p.trim());
  }
  return nega.length ? { nega, afirma: afirma.join(", ") } : null;
}
/** "Outro dinheiro", "a comissão": o destino que ela disse junto do valor vale para o ganho que ela escolher. */
export const comODestino = (q: Caiu, xs: Intent[]): Intent[] => (q.para ? xs.map((i) => (i.kind === "recebimento" && !i.para && i.valor === q.valor ? { ...i, para: q.para, ...(q.quer ? { quer: true as const } : {}) } : i)) : xs);
/** O que a resposta pede: o ganho daquela opção, no mês dele, com o valor que caiu no dia em que caiu. Null: a opção não é de um ganho. */
export function pedidoDaResposta(q: Caiu, texto: string, hoje: string): Extract<Intent, { kind: "recebimento" }> | null {
  const doMes = q.meses?.find((x) => x.texto === texto && x.alvo), dele = (doMes ?? q.opcoes.find((x) => x.texto === texto))?.alvo;
  return dele ? { kind: "recebimento", de: "", valor: q.valor, alvo: dele, ...(doMes ? { mesCerto: true as const } : {}), ...(q.em && q.em !== hoje ? { data: q.em } : q.agora ? { agora: true as const } : {}) } : null;
}
/** "é o do dia 30", "Pagamento do dia 15", "o do dia 30 de dezembro" */
const DO_DIA = new RegExp(`^(?:(?:o|a|do|da|de|meu) )*(.*?) ?\\(?(?:(?:do|no|de) )?dia (\\d{1,2})\\)?(?: de (${MESES}))?$`);
/** A resposta escrita: a frase que ela completa, ou o que dizer. Null: é o nome de alguém ("da Ana") ou outro assunto. */
export function respostaDoQueCaiu(texto: string, e: Omit<Esperando, "em"> & { caiu: Caiu }): { texto: string } | { reply: string; espera?: Omit<Esperando, "em">; botoes?: Opcao[] } | null {
  const q = e.caiu, f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  const fica = { reply: "Certo, fica como está." }, repete = { reply: q.curta, espera: (({ em: _em, ...x }: Partial<Esperando>) => x)(e) as Omit<Esperando, "em">, botoes: soTexto(q.opcoes) };
  // sem saber, nada é anotado, e ela ouve isso
  const semSaber = { reply: `Certo. ${naoAnotei(q.valor)}${q.valor == null ? "" : ` Quando souber, mande de quem: *recebi ${emReais(q.valor)} da Ana*.`}` };
  const faz = (t: string) => (t.startsWith("recebi ") ? { texto: t } : fica);
  const botao = q.opcoes.find((o) => fold(o.texto) === f);
  if (botao) return faz(botao.texto);
  const negou = oQueNega(texto);
  if (negou) {
    const { nega, afirma } = negou, semSalario = nega.some((o) => O_SALARIO.test(o)), perguntou = q.nao ? q.meses?.find((x) => x.texto === e.sim)?.mes : undefined;
    // "não", ou "não é o de janeiro" para "Esse é o salário de janeiro?"
    const daPergunta = (o: string) => !o || !!(perguntou && falaDeMes(o) && o.endsWith(fold(perguntou)));
    // "não é salário, foi um bico": vale o que ela afirma, menos quando diz e desdiz ("não, é esse mesmo", "não é salário, caiu antes")
    if (afirma) {
      const r = respostaDoQueCaiu(afirma, e);
      return r && "texto" in r && ((r.texto === e.sim && (q.mais ? SIM.test(fold(afirma)) : nega.some((o) => daPergunta(o) || o === "ainda" || ANTES.test(o)))) || (semSalario && /salario|pagamento/.test(fold(r.texto)) && q.opcoes.concat((q.meses ?? []).map((x) => ({ titulo: "", texto: x.texto ?? "" }))).some((o) => o.texto === r.texto))) ? repete : r;
    }
    const o = nega.find(Boolean) ?? "";
    if (/\?\s*$/.test(texto)) return repete;
    // "acho que não" não é certeza: nada vira dinheiro
    if (/\bacho que\b/.test(f) && (semSalario || (daPergunta(o) && q.nao))) return semSaber;
    if (daPergunta(o)) return q.nao ? { texto: q.nao } : e.sim ? fica : repete;
    // "não é salário": é o outro dinheiro, se a pergunta só tinha o salário e ele. O resto, pergunta de novo: nunca faz o contrário
    const outro = q.opcoes.find((x) => OUTRO.test(x.texto)), so = q.opcoes.filter((x) => x !== outro && x.texto.startsWith("recebi ")).every((x) => /salario|pagamento/.test(fold(x.texto)));
    return semSalario && !q.mais && outro && so ? { texto: outro.texto } : repete;
  }
  // "Chegaram mais, além desse?": "é ele" é o que já está anotado; "sim, é ele" não diz qual
  if (q.mais && EH_ELE.test(f)) return fica;
  if (q.mais && /^(?:sim|isso),? /.test(f) && EH_ELE.test(f.replace(/^\w+,? /, ""))) return repete;
  if (SIM.test(f)) return e.sim ? { texto: e.sim } : repete;
  if (/^nao (?:anot[ae]|(?:precisa|quero)(?: anotar)?)$|^(?:nao )?deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?$/.test(f)) return fica;
  if (NAO_SEI.test(f)) return semSaber;
  const duvida = f.match(/^(?:nao (?:sei|lembro|tenho certeza)|sei la|nem sei),? (.+)$/);
  if (duvida && respostaDoQueCaiu(duvida[1], e)) return repete;
  if (/^(?:os dois|ambos|tudo|(?:ja )?(?:caiu|entrou|veio)(?: agora| hoje| na conta)?)$/.test(f)) return repete;
  // "sim, é o de janeiro": o que vem depois diz mais
  const dito = f.replace(/^(?:(?:sim|isso|ah|acho que),? (?!e |eh |foi ))+/, "").replace(/^(?:(?:sim|ah|acho que),? )+/, "").replace(/^(?:(?:ess[ea]|isso|ele)(?: ai)? )?(?:e|eh|foi|era|veio|vem|sao) (?:sim )?(?:(?:referente|relativo) (?:a|ao) )?/, "").replace(/,? (?:ne|viu|ta|que (?:mandou|pagou|depositou))$/, "");
  const r = O_DE_SEMPRE.test(dito) ? "salario" : dito;
  const n = r.match(/^(?:[oa] )?(?:(1|um|uma|primeir[oa])|(2|segund[oa])|(3|terceir[oa]))(?: opcao)?$/), qual = n ? q.opcoes[n[1] ? 0 : n[2] ? 1 : 2] : undefined;
  if (qual) return faz(qual.texto);
  if (/^(?:de )?outr[oa]s?(?: (?:dinheiro|coisa|ganho|lugar))?$/.test(r)) { const o = q.opcoes.find((x) => OUTRO.test(x.texto)); return o ? { texto: o.texto } : null; }
  if (/^(?:o mesm[oa]|a mesma|mesm[oa])(?: dinheiro| salario)?$|^(?:so )?repetid[oa]$|^o de antes$|^(?:que )?ja (?:esta|ta|estava|tava|foi) (?:marcad|anotad|recebid)[oa]$/.test(r)) return q.marcado || e.sim ? fica : repete;
  if (/^(?:(?:chegaram|chegou|veio|vieram) )?mais$|^alem (?:desse|dele)$/.test(r)) return q.mais ? { texto: e.sim! } : null;
  // pelo dia da parte: a que o botão marca, ou a do mês que ela disse. Sem uma certa, pergunta de novo
  const [, quem = "", doDia, doMes] = r.match(DO_DIA) ?? [];
  const dele = (x: { alvo?: Alvo }) => x.alvo != null && (!quem || semODia(x.alvo.nome) === quem || DO_TRABALHO.test(quem) || [quem, semODia(x.alvo.nome)].every((y) => PAGAMENTO.test(y)));
  // ("foi no dia 5" é quando caiu, e não qual é)
  if (doDia && (quem || /\bdo dia\b/.test(r)) && [...q.opcoes, ...(q.meses ?? [])].some(dele)) {
    const estas = (doMes ? (q.meses ?? []).filter((x) => fold(x.mes) === doMes) : q.marcado ? [] : q.opcoes).filter((x) => dele(x) && x.alvo!.dia === Number(doDia));
    return estas.length === 1 ? { texto: estas[0].texto! } : repete;
  }
  // de que mês é: marca o daquele mês, ou ele já está marcado. Sem saber qual, pergunta de novo: um mês nunca é o nome de um ganho
  const marca = (l: MesDele[]) => (l.length !== 1 ? repete : l[0].texto ? { texto: l[0].texto } : fica);
  if (new RegExp(`^(?:(?:o|a) )?(?:(?:patrao|patroa|firma|empresa|chefe) )?(?:${ADIANTOU})$`).test(r)) return marca((q.meses ?? []).filter((x) => x.antes));
  const m = r.match(DITO), nome = (m?.[1] ?? "").trim(), mes = m?.[2], salario = DO_TRABALHO.test(nome) || /^(?:salario|pagamento)$/.test(nome);
  const chama = (x: string) => nome === x || (salario && /salario|pagamento/.test(x)) || DO_TRABALHO.test(nome);
  if (mes) {
    const meses = (q.meses ?? []).filter((x) => !nome || chama(x.nome)), quando = QUANDO.find(([re]) => re.test(mes))?.[1];
    // "salário do mês", com o deste mês já marcado, não diz se é ele ou o que vem
    if (mes === "mes" && q.marcado) return repete;
    return nome && !salario && !meses.length ? null : marca(meses.filter((x) => (quando == null ? fold(x.mes) === mes : x.quando === quando)));
  }
  // os ganhos de que a pergunta fala, pelo nome
  const deles = q.opcoes.filter((o) => o.texto.startsWith("recebi ") && !OUTRO.test(o.texto)).filter((o) => chama(fold(o.texto).match(DELE)?.[1] ?? ""));
  const outro = !deles.length && e.frase ? r.match(NATUREZA)?.[1] : undefined;
  if (outro) return { texto: e.frase!.replace("{nome}", `de ${outro}`) };
  // "é o adiantamento", "é o vale": do salário de que mês? Pergunta de novo
  if (!deles.length && /^(?:adiantamento|vale|antecipacao)$/.test(nome)) return repete;
  // "Pensão ou outro dinheiro?", e ela diz "é o salário"
  if (salario && !deles.length && !e.sim && e.frase) return { texto: e.frase.replace("{nome}", "de salário") };
  if (!nome || (!deles.length && !(salario && e.sim))) return null;
  // "é o meu salário", para "Chegaram mais, além desse?": é o que já está anotado
  if (q.mais && !deles.length) return fica;
  // "salário", quando a dúvida é entre dois salários, não responde
  return deles.length === 1 && (q.marcado ? e.sim : !e.sim) ? { texto: deles[0].texto } : repete;
}
