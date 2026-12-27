// "Recebi 2.800": que dinheiro é este? O salário que ainda ia cair, o do mês que vem que caiu antes, o mesmo dito de novo, ou
// outro? Somar calado contava o salário duas vezes. Quando dá para saber, o app marca; na dúvida pergunta, e nada é anotado até
// ela dizer. Aqui ficam a escolha, as perguntas e a leitura das respostas (quem grava é commands.ts, em "recebimento").
// Funções puras (sem servidor), testadas em tests/uma-vez-so.test.ts.
import { nomeBeneficio } from "./beneficio";
import { emReais } from "./conversaLivre";
import { comArtigo } from "./coordenador";
import { addMonths, daysInMonth, isoDate, monthKeyOf, monthName, parseISO } from "./dates";
import type { Computed, Dataset, Income, IncomeView, MonthView } from "./finance";
import type { Esperando } from "./iniciativa";
import { money, r2 } from "./money";
import { mesCalculado } from "./perguntas";
import type { ExtratoLido } from "./store";
import { fold } from "./text";

export interface Opcao { titulo: string; texto: string }
/** O dinheiro que caiu e ainda não foi anotado, em `Esperando`: o que ela ainda precisa dizer, e o que cada resposta faz. */
export interface Caiu {
  /** null em "recebi o salário", sem o valor */
  valor: number | null;
  /** a pergunta de novo, em uma ou duas frases: para quem respondeu "sim" sem dizer qual, e para quem mudou de assunto */
  curta: string;
  opcoes: Opcao[];
  /** o que o "não" faz ("Esse é o salário de janeiro?" "Não": é outro dinheiro); sem isto, fica como está */
  nao?: string;
  /** o de dezembro já está marcado, e fica; o de janeiro é o que caiu antes, e a frase que marca ele */
  meses?: { fica: string; vai: string; texto: string };
  /** ela mudou de assunto, e já ouviu que ainda não está anotado */
  avisou?: true;
}
export interface PerguntaDoQueCaiu { texto: string; botoes: Opcao[]; espera: Omit<Esperando, "em"> }

const DIA = 86_400_000, FICA = "não, é o mesmo";
/** "Salário" e "Salário (dia 20)" são o mesmo ganho, em duas datas. */
export const semODia = (nome: string) => fold(nome).replace(/ \(dia \d+\)$/, "").trim();
const soNome = (i: IncomeView) => i.descricao.replace(/ \(dia \d+\)$/, "");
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

/**
 * O ganho fixo do mês que vem que pode ter caído antes (o salário do dia 1º, em 31/12): o deste mês não está por cair, e o dia
 * dele está chegando. Até 10 dias com o mesmo valor ou quase, até 5 com um parecido.
 */
export function adiantado(k: Caindo, valor: number | null, nome?: string): IncomeView | null {
  return (mesCalculado(k.c, k.ds, addMonths(k.cur.key, 1), k.today)?.incomes ?? []).find((i) => {
    const n = faltam(i, k);
    if (!fixo(i) || n == null || i.falta < 0.005 || i.recebido > 0.004 || (nome != null && semODia(i.descricao) !== semODia(nome))) return false;
    if (irmaos(i, k.cur.incomes).some((x) => x.falta > 0.004)) return false;
    return n >= 0 && (valor == null || quase(valor, i.ganho) ? n <= 10 : n <= 5 && parecido(valor, i.ganho));
  }) ?? null;
}

/** "recebi o salário ontem", dito em 1/1: o de dezembro já está recebido, e o de janeiro, do dia 1, é o que caiu em 31/12. */
export function daVirada(k: Caindo, valor: number | null, nome?: string): IncomeView | null {
  const i = monthKeyOf(k.today) > k.cur.key ? adiantado(k, valor, nome) : null;
  return i && i.month === monthKeyOf(k.today) && perto(i, k) && (valor == null || igual(valor, i.ganho)) ? i : null;
}

/** Nos primeiros dias do mês, o salário do dia 20 ainda está longe, e o do mês passado já está recebido: é qual dos dois? */
function doMesPassado(i: IncomeView, k: Caindo): boolean {
  const n = faltam(i, k);
  return i.month === k.cur.key && Number(k.em.slice(8, 10)) <= 6 && n != null && n > 10 && irmaos(i, doMes(k, addMonths(k.cur.key, -1))).some(recebido);
}

/**
 * O salário em duas datas (1.680 dia 5 e 1.120 dia 20), dito pelo nome: a parte se acha pelo valor primeiro, e depois pela data.
 * `repetida`: a parte deste valor já caiu, e ela disse de novo.
 */
export function parteDoValor(achou: IncomeView, k: Caindo, valor: number | null, dito: string): { parte: IncomeView } | { repetida: IncomeView } {
  const partes = irmaos(achou, k.cur.incomes);
  if (achou.auto || partes.length < 2) return { parte: achou };
  const abertas = partes.filter((i) => i.falta > 0.004).sort((x, y) => Math.abs(faltam(x, k) ?? 99) - Math.abs(faltam(y, k) ?? 99));
  const dia = Number(dito.match(/\(dia (\d+)\)$/)?.[1] ?? 0), dela = dia ? abertas.find((i) => i.dia === dia) : undefined;
  const certa = dela ?? (valor == null ? undefined : abertas.find((i) => igual(i.falta, valor)));
  if (certa) return { parte: certa };
  const ja = valor == null ? undefined : partes.find((i) => igual(i.recebido, valor));
  return ja ? { repetida: ja } : { parte: abertas[0] ?? achou };
}

/** O que é o dinheiro sem nome ("recebi 2800"): o ganho que ele é, as partes que caíram juntas, ou a pergunta. Null: dinheiro novo. */
export function oQueCaiu(k: Caindo, valor: number, doTrabalho = false): { eh: IncomeView } | { todas: IncomeView[] } | { pergunta: PerguntaDoQueCaiu; qual?: IncomeView[] } | null {
  const virou = daVirada(k, valor);
  if (virou) return { eh: virou };
  const abertos = [...doMes(k, addMonths(k.cur.key, -1)).filter((i) => perto(i, k)), ...k.cur.incomes].filter((i) => !i.auto && i.falta > 0.004);
  const umDeCada = (l: IncomeView[]) => l.filter((x, n) => l.findIndex((y) => semODia(y.descricao) === semODia(x.descricao)) === n);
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
  if (cedo) return { pergunta: caiuAntes(cedo, k, valor) };
  const caidos = [...doMes(k, addMonths(k.cur.key, 1)), ...k.cur.incomes].filter((i) => fixo(i) && i.recebido > 0.004);
  const ja = caidos.find((i) => igual(i.recebido, valor)) ?? caidos.find((i) => quase(valor, i.recebido));
  return ja ? { pergunta: chegouMais(ja, k, valor) } : null;
}

const naoAnotei = (valor: number | null) => (valor == null ? "Ainda não anotei nada." : `Ainda não anotei os *${money(valor)}*.`);
const outroDinheiro = (k: Caindo, valor: number) => ({ titulo: "Outro dinheiro", texto: `recebi ${emReais(valor)} de outro dinheiro${noDia(k.em, k.today)}` });
const comNome = (k: Caindo, valor: number | null) => (valor == null ? {} : { frase: `recebi ${emReais(valor)} {nome}${noDia(k.em, k.today)}` });
function perguntar(k: Caindo, valor: number | null, texto: string, curta: string, opcoes: Opcao[], mais: Partial<Caiu> = {}, sim?: string): PerguntaDoQueCaiu {
  return { texto: `${texto} Ainda não anotei.`, botoes: opcoes, espera: { nome: "", entrada: false, ...(sim ? { sim } : {}), ...comNome(k, valor), semAnotar: true, caiu: { valor, curta: `${naoAnotei(valor)} ${curta}`, opcoes, ...mais } } };
}

/** "recebi 2500", perto do dia do salário de 2.800: de onde veio? */
function deOndeVeio(qual: IncomeView[], k: Caindo, valor: number): PerguntaDoQueCaiu {
  const opcoes = [...qual.slice(0, 2).map((i) => {
    // o botão de uma das duas partes diz qual é ela
    const parte = irmaos(i, k.cur.incomes).length > 1 && !igual(i.falta, valor) && i.dia ? ` (dia ${i.dia})` : "";
    return { titulo: soNome(i), texto: `recebi ${emReais(valor)} de ${soNome(i)}${parte}${noDia(k.em, k.today)}` };
  }), outroDinheiro(k, valor)];
  return perguntar(k, valor, `Chegaram *${money(valor)}*. De onde veio: ${qual.map((i) => `*${soNome(i)}* (${money(i.falta)} a receber${i.dia ? `, dia ${i.dia}` : ""})`).join(", ")} ou outro dinheiro?`,
    `É ${opcoes.slice(0, -1).map((o) => `*${o.titulo}*`).join(", ")} ou *outro dinheiro*?`, opcoes);
}
/** "Esse é o salário de janeiro, que caiu antes?": o de dezembro já caiu. */
export function caiuAntes(i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu {
  const o = a(i), mes = mesDe(i.month), sim = deJaneiro(i, k, valor), outro = valor == null ? null : outroDinheiro(k, valor);
  // (quem chegou em dezembro pode não ter o de dezembro anotado)
  const deste = irmaos(i, k.cur.incomes).length ? `${o.toUpperCase()} de ${mesDe(k.cur.key)} já está como recebid${o}. ` : "", eh = `é ${comArtigo(soNome(i))} de ${mes}, que caiu antes?`;
  return perguntar(k, valor, `${valor == null ? "" : `Chegaram *${money(valor)}*. `}${deste}Ess${o === "a" ? "a" : "e"} ${eh}`, eh.replace("é", "É"),
    [{ titulo: `É ${o} de ${mes}`, texto: sim }, outro ?? { titulo: "Não", texto: FICA }], { meses: { fica: mesDe(k.cur.key), vai: mes, texto: sim }, ...(outro ? { nao: outro.texto } : {}) }, sim);
}
const deJaneiro = (i: IncomeView, k: Caindo, valor: number | null) => `recebi ${valor == null ? "" : `${emReais(valor)} de `}${soNome(i)} de ${mesDe(i.month)}${noDia(k.em, k.today)}`;
/** Em 2/1, o salário do dia 20: "recebi o salário" é o de dezembro, que já está marcado, ou o de janeiro? */
function qualMes(i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu {
  const o = a(i), antes = mesDe(addMonths(i.month, -1)), mes = mesDe(i.month), texto = deJaneiro(i, k, valor), eh = `é ${comArtigo(soNome(i))} de ${antes}, que já está marcad${o}, ou ${o} de ${mes}, que caiu antes?`;
  return perguntar(k, valor, `${valor == null ? "" : `Chegaram *${money(valor)}*. `}Ess${o === "a" ? "a" : "e"} ${eh}`, eh.replace("é", "É"),
    [{ titulo: `É ${o} de ${antes}`, texto: `é ${o} de ${antes}` }, { titulo: `É ${o} de ${mes}`, texto }, ...(valor == null ? [] : [outroDinheiro(k, valor)])], { meses: { fica: antes, vai: mes, texto } });
}
export const deQualMes = (i: IncomeView, k: Caindo, valor: number | null): PerguntaDoQueCaiu | null => (doMesPassado(i, k) && (valor == null || parecido(valor, i.falta)) ? qualMes(i, k, valor) : null);
/** O mesmo valor, de um ganho fixo que já está recebido: é o mesmo dinheiro, dito de novo, ou chegou mais? */
export function chegouMais(i: IncomeView, k: Caindo, valor: number): PerguntaDoQueCaiu {
  const mes = mesDe(i.month), proxima = irmaos(i, k.cur.incomes).find((x) => x.id !== i.id && x.falta > 0.004 && perto(x, k));
  // no dia da outra parte, o que chegou a mais é ela
  const sim = proxima?.dia ? `recebi ${emReais(valor)} de ${soNome(proxima)} (dia ${proxima.dia})${noDia(k.em, k.today)}` : outroDinheiro(k, valor).texto;
  return perguntar(k, valor, `${i.falta > 0.004 ? `*${i.descricao}*: já anotei ${money(i.recebido)} em ${mes}, e faltam ${money(i.falta)}` : `*${i.descricao}* de ${money(i.ganho)} já está como recebid${a(i)} em ${mes}`}. Chegaram mais *${money(valor)}*, além desse?`,
    "Chegaram mais, ou é o mesmo dinheiro?", [{ titulo: "Chegaram mais", texto: sim }, { titulo: "É o mesmo", texto: FICA }], {}, sim);
}

// ───────── o extrato ─────────

type Entrada = { data: string; valor: number };
const ganha = (i: Income) => i.ganhoManual ?? i.valorSistema ?? 0;
/** Quantos dias vão deste lançamento até o dia deste ganho, no mês do lançamento (`meses` 0) ou no seguinte (1). */
function ateODia(o: Entrada, i: Income, diaFixo: number | null, meses: 0 | 1): number | null {
  const dia = i.dia ?? diaFixo, { y, m } = parseISO(`${addMonths(o.data.slice(0, 7), meses)}-01`);
  return dia == null ? null : (Date.parse(isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)))) - Date.parse(o.data)) / DIA;
}
/**
 * O banco mostra só o nome da empresa: a entrada do valor do salário (até 3% de diferença: "2.800" pode ser 2.812,40), perto do
 * dia dele, é o salário que ela já contou, e não outro ganho. Só quando nenhuma linha do extrato diz "salário".
 */
export function salarioNoExtrato(grupos: ExtratoLido["grupos"], incomes: Income[], diaFixo: number | null): ExtratoLido["grupos"] {
  const dela = incomes.filter((i) => !i.auto && i.tipo === "Fixo" && /^(?:salario|pagamento|ordenado)$/.test(semODia(i.descricao)) && ganha(i) > 0);
  if (!dela.length || grupos.some((g) => g.tipo === "entrada" && g.natureza === "salario")) return grupos;
  const batem = (g: ExtratoLido["grupos"][number]) => (g.tipo !== "entrada" || g.natureza !== "outro_ganho" ? 0
    : g.ocorrencias.filter((o) => dela.some((i) => Math.abs(o.valor - ganha(i)) <= ganha(i) * 0.03 && [0, 1].some((n) => { const d = ateODia(o, i, diaFixo, n as 0 | 1); return d != null && Math.abs(d) <= 4; }))).length);
  const ele = [...grupos].sort((x, y) => batem(y) - batem(x))[0];
  return ele && batem(ele) ? grupos.map((g) => (g === ele ? { ...g, natureza: "salario" } : g)) : grupos;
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
export const DO_TRABALHO = /^(?:(?:o|a|do|da|de|meu|minha) )*(?:trabalho|empresa|servico|emprego|patrao|patroa|firma|chefe)$/;
const OUTRO = / de outro dinheiro/, DELE = new RegExp(`^recebi (?:[\\d.,]+ de )?(.+?)(?: \\(dia \\d+\\))?(?: de (?:${MESES}))?(?: dia [\\d/]+)?$`);
const SIM = /^(?:sim|s|ss|isso(?: mesmo)?|exato|claro|pode(?: sim| ser)?|ok|aham|uhum|(?:sim,? )?(?:e|eh|foi|era)(?: sim| isso| ele| ela| esse| essa)?(?: mesmo)?)$/;
const NAO = /^(?:nao|n|nao (?:e|eh|foi|era)(?: (?:ele|ela|esse|essa|[oa] .{3,30}))?)$/;
/** A resposta escrita: a frase que ela completa, ou o que dizer. Null: é o nome de alguém ("da Ana") ou outro assunto. */
export function respostaDoQueCaiu(texto: string, e: Omit<Esperando, "em"> & { caiu: Caiu }): { texto: string } | { reply: string; espera?: Omit<Esperando, "em">; botoes?: Opcao[] } | null {
  const q = e.caiu, f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  const fica = { reply: "Certo, fica como está." }, repete = { reply: q.curta, espera: (({ em: _em, ...x }: Partial<Esperando>) => x)(e) as Omit<Esperando, "em">, botoes: q.opcoes };
  const faz = (t: string) => (t.startsWith("recebi ") ? { texto: t } : fica);
  const botao = q.opcoes.find((o) => fold(o.texto) === f);
  if (botao) return faz(botao.texto);
  if (SIM.test(f)) return e.sim ? { texto: e.sim } : repete;
  if (NAO.test(f)) return q.nao ? { texto: q.nao } : e.sim ? fica : repete;
  if (/^(?:nao,? )?deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?$/.test(f)) return fica;
  // sem saber, nada é anotado, e ela ouve isso
  if (/^(?:eu )?(?:nao (?:sei|lembro)|sei la)(?: ainda| direito)?$/.test(f)) return { reply: `Certo. ${naoAnotei(q.valor)}${q.valor == null ? "" : ` Quando souber, mande de quem: *recebi ${emReais(q.valor)} da Ana*.`}` };
  if (/^(?:os dois|ambos|tudo)$/.test(f)) return repete;
  // "não, é outro dinheiro", "sim, é o de janeiro": o que vem depois diz mais
  const r = f.replace(/^(?:(?:sim|isso|nao|n|ah|acho que),? )+/, "").replace(/^(?:e|eh|foi|era|veio|vem|sao) /, "");
  const n = r.match(/^(?:[oa] )?(?:(1|um|uma|primeir[oa])|(2|segund[oa])|(3|terceir[oa]))(?: opcao)?$/), qual = n ? q.opcoes[n[1] ? 0 : n[2] ? 1 : 2] : undefined;
  if (qual) return faz(qual.texto);
  if (/^(?:de )?outr[oa]s?(?: (?:dinheiro|coisa|ganho|lugar))?$/.test(r)) { const o = q.opcoes.find((x) => OUTRO.test(x.texto)); return o ? { texto: o.texto } : null; }
  if (/^(?:o mesm[oa]|a mesma|mesm[oa])(?: dinheiro| salario)?$|^(?:so )?repetid[oa]$|^o de antes$|^(?:que )?ja (?:esta|ta|estava|tava|foi) (?:marcad|anotad|recebid)[oa]$/.test(r)) return q.meses || e.sim ? fica : null;
  if (/^(?:(?:chegaram|chegou|veio|vieram) )?mais$|^alem (?:desse|dele)$/.test(r)) return e.sim && !q.meses ? { texto: e.sim } : null;
  if (/^(?:(?:que |ele |ela )?(?:caiu|pagaram|depositaram) )?(?:antes|adiantad[oa])$/.test(r)) return q.meses ? { texto: q.meses.texto } : null;
  const m = r.match(new RegExp(`^(?:(?:o|a|do|da|de|meu|minha) )*(.*?)(?: ?(?:do|de) )?(mes que vem|mes passado|${MESES})?(?: mesmo| sim|,? que (?:caiu antes|ja esta marcad[oa]))?$`));
  const nome = (m?.[1] ?? "").trim(), mes = m?.[2], salario = DO_TRABALHO.test(nome) || /^(?:salario|pagamento)$/.test(nome);
  // os ganhos de que a pergunta fala, pelo nome
  const deles = q.opcoes.filter((o) => o.texto.startsWith("recebi ") && !OUTRO.test(o.texto)).filter((o) => { const t = fold(o.texto).match(DELE)?.[1] ?? ""; return nome === t || (salario && /salario|pagamento/.test(t)) || DO_TRABALHO.test(nome); });
  if (mes) return !q.meses || (nome && !deles.length) ? null : mes === fold(q.meses.vai) || mes === "mes que vem" ? { texto: q.meses.texto } : mes === fold(q.meses.fica) || mes === "mes passado" ? fica : null;
  if (!nome || (!deles.length && !(salario && e.sim))) return null;
  // "salário", quando a dúvida é entre dois salários, não responde
  return deles.length === 1 && (q.meses ? e.sim : !e.sim) ? { texto: deles[0].texto } : repete;
}
