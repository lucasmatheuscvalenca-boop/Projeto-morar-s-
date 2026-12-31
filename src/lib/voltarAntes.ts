// "Vixe, confundi: 22 é o imposto. O aluguel tava certo": na mesma mensagem, ela volta atrás no que acabou de mudar e pede outra coisa. O que
// estava no ar volta primeiro, e o resto é lido por cima. Fica guardado o contrário da volta: um "desfazer" depois devolve a mensagem inteira.
import { linhasDasContas } from "./contasPlano";
import { contrario } from "./contrario";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { money } from "./money";
import { computeAll } from "./finance";
import { datasetOf, ops } from "./repo";
import type { ActionLog, Doc, UndoOp } from "./store";
import { fold, tokens } from "./text";

/** O que quem lê escreveu para voltar atrás. */
export type Volta = "cancela" | "desfazer";
export const lerVolta = (frase: string): Volta | null => { const [, x] = frase.trim().match(/^(cancela|desfa(?:z|zer|ça|ca))[.!]*$/i) ?? []; return !x ? null : /^c/i.test(x) ? "cancela" : "desfazer"; };

/** Ela falou de outra coisa depois disto? (a mesma mensagem pode ter vindo em duas) */
const falouDepois = (d: Doc, em: string) => d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(em) + 15_000);
/** O que ela acabou de mudar, do mais novo para o mais velho: a última mensagem inteira, e a de antes, se a última foi o "todo mês" dela. */
function asUltimas(d: Doc, qual: Volta): ActionLog[] {
  const vivas = d.actions.filter((a) => !a.undone && a.undo?.length).reverse(), [a] = vivas;
  // "cancela" é do que está no ar: se ela já falou de outra coisa, não dá para saber
  if (!a || Date.now() - Date.parse(a.createdAt) > (qual === "cancela" ? 24 : 72) * 3600_000 || (qual === "cancela" && falouDepois(d, a.createdAt))) return [];
  const dela = a.junto ? vivas.slice(0, vivas.findIndex((x) => x.junto !== a.junto) < 0 ? undefined : vivas.findIndex((x) => x.junto !== a.junto)) : [a], antes = vivas[dela.length];
  const eraOferta = antes && d.perguntas?.some((p) => p.foi && p.plano.oferta && Date.parse(p.em) >= Date.parse(antes.createdAt) - 1000 && p.em <= dela[dela.length - 1].createdAt);
  return eraOferta ? [...dela, antes] : dela;
}

/** Os totais da resposta de antes ("Total no mês R$ 400") já não valem depois de voltar: fica só o que foi feito. */
export const semTotais = (s: string) => s.replace(/\.? (?:Total no mês|Guardado no mês|Agora) R\$[^|]*/g, "").replace(/\. (?:Restam|Ficam|Quando gastar|Quando pagar|Se era|Se já)\b[^|]*/g, "").trim();
/** Uma pergunta no ar, sem resposta: é dela que ela desistiu, e nada tinha mudado. */
function semResposta(d: Doc): Voltou | null {
  const e = d.esperando;
  if (!e || e.plano?.oferta || Date.now() - Date.parse(e.em) >= 24 * 3600_000 || falouDepois(d, e.em)) return null;
  delete d.esperando;
  return { line: "O que eu tinha perguntado antes ficou como estava.", undo: [] };
}
export interface Voltou { line: string; undo: UndoOp[]; feito?: string; item?: ActionLog["item"]; fim?: string; botoes?: { titulo: string; texto: string }[] }
/** Volta o que estava no ar e diz o que voltou. Uma pergunta sem resposta não mudou nada: só sai do ar. */
export function voltarAntes(d: Doc, qual: Volta, frase = "", itens?: (d: Doc) => Item[]): Voltou {
  const pergunta = semResposta(d);
  if (pergunta) return pergunta;
  // ("deixa a luz como tava, e a internet é dia 20": a luz volta ao que era antes de todas as mudanças seguidas dela)
  const dela = pedeComoEra(frase) ? oQueVolta(d, frase).quais : [], quais = dela[0]?.item ? dela : asUltimas(d, qual);
  const pedaco = itens && !disse(dela[0], frase) && frase.split(/[.,;!?\n]| e (?=[ao]s? )/).find(pedeComoEra), citada = pedaco ? naoMudou(d, pedaco, itens!) : null;
  if (citada) return citada;
  if (!quais.length) return { line: "Uma parte eu não fiz: não achei o que é para voltar ao que era. Me diz o nome?", undo: [] };
  const undo = voltar(d, quais), oque = quais.map((a) => semTotais(a.summary)).reverse().join(" | ");
  return { line: `Desfeito: ${oque}${/[.!?]$/.test(oque) ? "" : "."}`, undo, feito: `a volta de ${oque}` };
}
type AindaDevo = Extract<UndoOp, { op: "setAindaDevo" }>;
const doAindaDevo = (a: ActionLog) => a.undo?.find((u): u is AindaDevo => u.op === "setAindaDevo");
/** Os passos de volta de `a`. O dia de cada conta fica numa tabela só, e o "desfazer" guarda a tabela inteira: daqui volta só o que esta mudança
 *  mexeu nela, e o dia que ela mudou depois em outra conta fica (`agora`: a tabela antes de voltar qualquer coisa). */
function passosDe(d: Doc, a: ActionLog, agora: Doc["aindaDevo"]): (d: Doc) => UndoOp[] {
  const era = doAindaDevo(a), depois = d.actions.find((x) => x.id > a.id && !x.undone && doAindaDevo(x)), ficou = (depois ? doAindaDevo(depois)!.value : agora) ?? {}, antes = era?.value ?? {}, passos = structuredClone(a.undo!).filter((u) => u.op !== "setAindaDevo");
  return (x) => {
    if (!era) return [...passos];
    const value = { ...x.aindaDevo };
    for (const k of new Set([...Object.keys(antes), ...Object.keys(ficou)])) if (antes[k] !== ficou[k]) { if (antes[k] == null) delete value[k]; else value[k] = antes[k]; }
    return [{ op: "setAindaDevo", value: Object.keys(value).length || era.value ? value : undefined }, ...passos];
  };
}
/** Volta estas mudanças (da mais nova para a mais velha), e devolve o que as refaz. Vazio: não deu para guardar. */
function voltar(d: Doc, quais: ActionLog[]): UndoOp[] {
  const agora = structuredClone(d.aindaDevo), deCada = quais.map((a) => passosDe(d, a, agora));
  const undo: UndoOp[] = [], copia = structuredClone(d);
  let guarda = true;
  for (const passos of deCada) for (const op of passos(copia).reverse()) { const c = op.op === "setDividas" ? [{ op: "setDividas" as const, value: structuredClone(copia.dividas ?? []), pagas: structuredClone(copia.dividasPagas ?? []) }] : contrario(copia, op); if (c) undo.push(...c); else guarda = false; ops.applyUndo(copia, structuredClone(op)); }
  delete d.esperando;
  // o contrário fica guardado, e a mudança de antes continua embaixo dele: "desfazer" volta esta mensagem, e outro volta aquela
  quais.forEach((a, k) => { for (const op of deCada[k](d).reverse()) ops.applyUndo(d, structuredClone(op)); if (!guarda) a.undone = true; });
  return guarda ? undo : [];
}

/** "Deixa como tava", "volta a luz do jeito que era": ela quer como era antes de mexer, e não só o passo anterior. ("Como está" é o contrário: fica.) */
const COMO_ERA = /\b(?:como|jeito que|igual|que nem) (?:ja |ela |ele |isso |tudo )?(?:era|tava|estava|tinha)\b|\bdeix(?:a|e|ar) (?:isso |tudo |ai |la )?quiet[oa]\b/;
export const pedeComoEra = (texto: string): boolean => COMO_ERA.test(fold(texto).replace(/\s+/g, " "));
/** Quanto tempo separa duas mudanças seguidas. */
const SEGUIDAS = 3600_000;
const tocou = (a: ActionLog) => (a.undo ?? []).flatMap((u) => ("row" in u ? [`${u.op.replace("restore", "")}${u.row.id}`] : u.op === "deleteBill" || u.op === "deleteIncome" || u.op === "deleteRecurring" ? [`${u.op.replace("delete", "")}${u.id}`] : u.op === "setRecurringPaid" ? [`Recurring${u.recurringId}`] : []));
const mesmas = (a: ActionLog, b: ActionLog) => { const la = tocou(b); return tocou(a).some((x) => la.includes(x)); };
/** As duas guardam de volta a mesma tabela inteira (saldos, quem deve a ela): voltar a de antes levaria a de depois. */
const mesmaTabela = (a: ActionLog, b: ActionLog) => (a.undo ?? []).some((u) => /^(?:set|volta)/.test(u.op) && u.op !== "setRecurringPaid" && u.op !== "setAindaDevo" && b.undo?.some((o) => o.op === u.op));
const mesmoItem = (a: ActionLog, b: ActionLog) => Boolean(a.item && b.item && (a.item.id === b.item.id || mesmas(a, b)));
/** Um pagamento, ou dinheiro que caiu: é o que aconteceu, e não um jeito que a conta tinha. "Deixa como tava" não apaga por baixo de outra mudança. */
const foiDinheiro = (d: Doc, a: ActionLog) => (a.undo ?? []).some((u) => {
  if (u.op === "setRecurringPaid") return !u.pago;
  if (u.op === "deleteBill") return Boolean(d.bills.find((b) => b.id === u.id)?.parteDe);
  if (u.op === "restoreBill") return !u.row.pago && Boolean(d.bills.find((b) => b.id === u.row.id)?.pago);
  if (u.op === "restoreIncome") { const i = d.incomes.find((x) => x.id === u.row.id); return Boolean(i && i.status !== u.row.status && i.status !== "Pendente"); }
  return false;
});
/** As mudanças que ela quer de volta. `sobra`: outra coisa que ela mudou há pouco, antes destas, e que fica como está. */
function oQueVolta(d: Doc, frase: string): { quais: ActionLog[]; sobra?: ActionLog; /** ela disse esta, e outra coisa mexeu nela depois */ presa?: string } {
  const vivas = d.actions.filter((a) => !a.undone && a.undo?.length).reverse(), perto = (a: ActionLog, b?: ActionLog) => (b ? Date.parse(b.createdAt) : Date.now()) - Date.parse(a.createdAt) < (b ? SEGUIDAS : 24 * 3600_000);
  if (!vivas[0] || !perto(vivas[0])) return { quais: [] };
  const ditas = tokens(frase), dela = vivas.find((a) => a.item && perto(a) && tokens(a.item.nome).some((t) => ditas.includes(t)));
  if (dela) {
    // disse o nome: volta a dela, mesmo com outra anotação no meio. O que mexeu nela por outro caminho (a tela, um pagamento) fica
    const quais: ActionLog[] = [];
    for (const a of vivas) if (mesmoItem(a, dela) && (!quais.length || (perto(a, quais[quais.length - 1]) && !foiDinheiro(d, a) && !foiDinheiro(d, quais[0])))) quais.push(a); else if (mesmas(a, dela) || mesmaTabela(a, dela)) break;
    return quais.length ? { quais } : { quais, presa: dela.item!.nome };
  }
  const quais = [vivas[0]];
  if (vivas[0].item && !foiDinheiro(d, vivas[0])) for (const a of vivas.slice(1)) if (mesmoItem(a, vivas[0]) && perto(a, quais[quais.length - 1]) && !foiDinheiro(d, a)) quais.push(a); else break;
  const antes = vivas.slice(quais.length), sobra = antes.find((a) => a.item && perto(a, vivas[0]));
  // com outra coisa no meio, não dá para saber até onde: só o último passo
  return sobra && mesmoItem(sobra, vivas[0]) ? { quais: [vivas[0]], sobra } : { quais, ...(sobra ? { sobra } : {}) };
}
const disse = (a: ActionLog | undefined, frase: string) => { const ditas = tokens(frase); return Boolean(a?.item && tokens(a.item.nome).some((t) => ditas.includes(t))); };
/** Ela disse o nome de uma coisa que não mudou, ou que mudou junto com outras na mesma mensagem: o que está por último é de outra coisa, e fica. */
function naoMudou(d: Doc, frase: string, itens: (d: Doc) => Item[]): Voltou | null {
  const ditas = tokens(frase), x = itens(d).find((i) => tokens(i.nome).length > 0 && tokens(i.nome).every((t) => ditas.includes(t))), ultima = d.actions.findLast((a) => !a.undone && a.undo?.length);
  if (!x) return null;
  const mexeu = ultima ? tocou(ultima) : [], dela = `${{ A: "Bill", G: "Income" }[x.codigo[0]] ?? "Recurring"}${x.id}`;
  // (o pagamento de uma parte, ou de uma semana, é um lançamento com o nome da conta: também é dela)
  const parte = (k: string) => { const b = k.startsWith("Bill") && !["G", "R", "E"].includes(x.codigo[0]) ? d.bills.find((y) => `Bill${y.id}` === k) : undefined; return Boolean(b && b.previsto && fold(b.conta).trim() === fold(x.nome).trim()); };
  return mexeu.length && mexeu.every((k) => k === dela || parte(k)) ? null : { line: `Não mudei *${x.nome}*: não achei uma mudança só dela agora há pouco. Me diz como era, com o valor ou o dia?`, undo: [] };
}
export const FICA_ASSIM = "Deixa como está";
type Item = { codigo: string; id: number | string; tipo: string; nome: string; mes: string | null; dia: number | null; total: number; falta: number };
const DA_PARTE = / \(\d+ de \d+\)$/;
/** Os meses da frente, um a um: a lista (`itens`) traz a de todo mês só no mês em que está, e o que muda "de janeiro em diante" não aparece nela. */
function naFrente(d: Doc, hoje: string): Item[] {
  const atual = monthKeyOf(hoje), x = structuredClone(d); ops.ensureMonth(x, addMonths(atual, 13));
  const ganhos = computeAll(datasetOf(x), hoje).months.filter((m) => m.key > atual).flatMap((m) => m.incomes.filter((i) => !i.auto).map((i): Item => ({ codigo: `${i.descricao}:${m.key}`, id: i.id, tipo: "G", nome: i.descricao, mes: m.key, dia: i.dia ?? null, total: i.ganho, falta: i.falta })));
  return [...linhasDasContas(d, hoje).filter((l) => l.mes > atual).map((l): Item => ({ codigo: l.id, id: l.id, tipo: "C", nome: l.nome, mes: l.mes, dia: l.dia, total: l.total, falta: l.falta })), ...ganhos];
}
/** O que ficou diferente nesta coisa, dito como ficou. Null: nada. */
function comoFicou(antes: Item[], depois: Item[], hoje: string): { nome: string; texto: string; como: string } | null {
  const igual = (a: Item, b?: Item) => b && a.nome === b.nome && a.mes === b.mes && a.dia === b.dia && a.total === b.total && a.falta === b.falta;
  const [x] = depois.filter((i) => !igual(i, antes.find((o) => o.codigo === i.codigo))).sort((a, b) => (a.mes ?? "9").localeCompare(b.mes ?? "9"));
  if (!x) return null;
  const era = antes.find((o) => o.codigo === x.codigo), noDia = x.dia == null ? "" : `dia ${x.dia}`, comMes = x.mes ? `${x.dia == null ? "" : `${x.dia} de `}${monthName(x.mes).toLowerCase()}` : noDia, tudo = [money(x.total), comMes].filter(Boolean).join(", "), partida = era && DA_PARTE.test(era.nome) && !DA_PARTE.test(x.nome);
  const de = x.mes && x.mes !== monthKeyOf(hoje) && era?.mes === x.mes ? ` de ${monthName(x.mes).toLowerCase()}` : "", muda = !era ? [] : [era.nome !== x.nome && !partida && "nome", era.mes !== x.mes && "mes", era.dia !== x.dia && "dia", era.total !== x.total && "total", (partida || (era.falta !== x.falta && era.total === x.total)) && "resto"].filter(Boolean);
  const como = muda.length !== 1 ? tudo : muda[0] === "dia" && noDia ? `o ${noDia}` : muda[0] === "mes" ? comMes : muda[0] === "total" ? money(x.total) : tudo;
  const texto = muda.includes("nome") ? `*${era!.nome}* voltou a ser *${x.nome}* (${tudo})` : muda.length === 1 && muda[0] !== "resto" ? `*${x.nome}*${de} voltou para ${como}` : `*${x.nome}*${de} voltou ao que era: ${tudo}`;
  return { nome: x.nome, texto, como };
}
/** "Deixa como tava": volta ao que era antes da primeira das mudanças seguidas na mesma coisa. Null: ela não mudou nada há pouco por aqui. */
export function voltarComoEra(d: Doc, frase: string, hoje: string, itens: (d: Doc) => Item[]): Voltou | null {
  const pergunta = semResposta(d);
  if (pergunta) return pergunta;
  const { quais, sobra, presa } = oQueVolta(d, frase);
  const citada = presa || disse(quais[0], frase) ? null : naoMudou(d, frase, itens);
  if (citada) return citada;
  if (presa) return { line: `Não mudei nada: *${presa}* mudou de outro jeito depois disso. Me diz como era, com o valor ou o dia?`, undo: [] };
  if (!quais.length || (!quais[0].item && !sobra && (quais[0].junto || quais[0].refez))) return null;
  // (o pagamento que volta é dito com o que ele era, e não "voltou para R$ 180,00")
  const pagou = foiDinheiro(d, quais[0]), antes = itens(d), frente = naFrente(d, hoje), undo = voltar(d, quais), depois = itens(d), ficou = quais[0].item && !pagou ? comoFicou(antes, depois, hoje) ?? comoFicou(frente, naFrente(d, hoje), hoje) : null, nome = quais[0].item?.nome;
  if (quais[0].item && !pagou && !ficou && !sobra) return { line: `*${nome}* já está como era antes. Não mudei nada.`, undo: [] };
  const line = `${ficou?.texto ?? `Desfeito: ${semTotais(quais[0].summary)}`}.`.replace(/([.!?])\.$/, "$1"), feito = ficou ? `a volta de ${ficou.nome} ao que era` : `a volta de ${semTotais(quais[0].summary)}`, item = quais[0].item ? { item: quais[0].item } : {};
  if (!sobra) return { line, undo, feito, ...item };
  // a outra, que ela mudou antes: como era, e se é para voltar também
  const copia = structuredClone(d), delas = oQueVolta(copia, sobra.item!.nome).quais, eram = itens(copia), daFrente = naFrente(copia, hoje); voltar(copia, delas);
  const outra = delas.length ? comoFicou(eram, itens(copia), hoje) ?? comoFicou(daFrente, naFrente(copia, hoje), hoje) : null;
  if (!outra) return { line, undo, feito, ...item };
  const sim = `deixa como era: ${sobra.item!.nome}`;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim };
  return { line, undo, feito, ...item, fim: `Você também mudou *${sobra.item!.nome}*, que antes era ${outra.como.replace(/^o /, "")}. É para voltar para lá?`, botoes: [{ titulo: "Volta como era", texto: sim }, { titulo: FICA_ASSIM, texto: FICA_ASSIM }] };
}
