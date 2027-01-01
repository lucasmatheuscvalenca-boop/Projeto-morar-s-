// "Vixe, confundi: 22 é o imposto. O aluguel tava certo": na mesma mensagem, ela volta atrás no que acabou de mudar e pede outra coisa. O que
// estava no ar volta primeiro, e o resto é lido por cima. Fica guardado o contrário da volta: um "desfazer" depois devolve a mensagem inteira.
import { linhasDasContas } from "./contasPlano";
import { contrario } from "./contrario";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { money } from "./money";
import { computeAll } from "./finance";
import { datasetOf, ops } from "./repo";
import { noModoTeste, type ActionLog, type Doc, type UndoOp } from "./store";
import { fold, tokens } from "./text";

const eLista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0] ?? "");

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
export const semTotais = (s: string) => s.replace(/\nSe era a de \S+, mande era a [^|\n.]*\.?/g, "").replace(/\.? (?:Total no mês|Guardado no mês|Agora) R\$[^|]*/g, "").replace(/\. (?:Restam|Ficam|Quando gastar|Quando pagar|Se era|Se já)\b[^|]*/g, "").trim();
/** Uma pergunta no ar, sem resposta: é dela que ela desistiu, e nada tinha mudado. */
function semResposta(d: Doc, line = "O que eu tinha perguntado antes ficou como estava."): Voltou | null {
  const e = d.esperando;
  // ("Quer que eu anote os R$ 60,00 da Bia?" vem junto com uma mudança: "deixa como tava" é dela)
  // (e "me diz o dia da parcela" também: a dívida já foi trocada)
  if (!e || e.plano?.oferta || e.plano?.jaFez || (e.sim && d.actions.some((a) => !a.undone && a.undo?.length && Math.abs(Date.parse(a.createdAt) - Date.parse(e.em)) < 5000)) || Date.now() - Date.parse(e.em) >= 24 * 3600_000 || falouDepois(d, e.em)) return null;
  // (a outra metade da mensagem já foi anotada: "ficou tudo como estava" não era verdade)
  const p = e.plano, metade = p && [...p.opcoes.map((o) => o.pedido), p.quanto, p.dia, p.nova].some((x) => x?.resto);
  delete d.esperando;
  return { line: metade ? "Certo, isso ficou como estava. O que eu já tinha anotado continua." : line, undo: [] };
}
export interface Voltou { line: string; undo: UndoOp[]; feito?: string; item?: ActionLog["item"]; fim?: string; botoes?: { titulo: string; texto: string }[] }
/** Volta o que estava no ar e diz o que voltou. Uma pergunta sem resposta não mudou nada: só sai do ar. */
export function voltarAntes(d: Doc, qual: Volta, frase = "", itens?: (d: Doc) => Item[]): Voltou {
  const pergunta = semResposta(d);
  if (pergunta) return pergunta;
  // ("deixa a luz como tava, e a internet é dia 20": a luz volta ao que era antes de todas as mudanças seguidas dela)
  const dela = pedeComoEra(frase) ? oQueVolta(d, frase).quais : [], quais = dela[0]?.item ? dela : pedeComoEra(frase) && oQueVolta(d, frase).jaVoltou ? [] : asUltimas(d, qual);
  const pedaco = itens && !disse(dela[0], frase) && frase.split(/[.,;!?\n]| e (?=[ao]s? )/).find(pedeComoEra), citada = pedaco ? naoMudou(d, pedaco, itens!) : null;
  if (citada) return citada;
  const outra = pedaco ? naoEraDela(d, pedaco, quais, itens) : null;
  if (outra) return outra;
  if (!quais.length && pedeComoEra(frase) && oQueVolta(d, frase).jaVoltou) return { line: "O que você tinha mudado já está como era antes.", undo: [] };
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
  if (u.op === "deleteBill") { const b = d.bills.find((y) => y.id === u.id); return Boolean(b?.parteDe || b?.conta.startsWith("Dívida: ")); }
  if (u.op === "restoreBill") return !u.row.pago && Boolean(d.bills.find((b) => b.id === u.row.id)?.pago);
  if (u.op === "restoreIncome") { const i = d.incomes.find((x) => x.id === u.row.id); return Boolean(i && i.status !== u.row.status && i.status !== "Pendente"); }
  return false;
});
/** Esta já foi um "deixa como tava": o que veio antes dela já está desfeito, e não conta de novo. */
const ehVolta = (a: ActionLog) => /^a volta d/i.test(a.summary);
/** As mudanças que ela quer de volta. `sobra`: outra coisa que ela mudou há pouco, antes destas, e que fica como está. */
function oQueVolta(d: Doc, frase: string): { quais: ActionLog[]; sobra?: ActionLog; /** ela disse esta, e outra coisa mexeu nela depois */ presa?: string; /** o que ela mudou já voltou tudo: o nome, se foi uma coisa só */ jaVoltou?: string } {
  const vivas = d.actions.filter((a) => !a.undone && a.undo?.length).reverse(), perto = (a: ActionLog, b?: ActionLog) => (b ? Date.parse(b.createdAt) : Date.now()) - Date.parse(a.createdAt) < (b ? SEGUIDAS : 24 * 3600_000);
  if (!vivas[0] || !perto(vivas[0])) return { quais: [] };
  const ditas = tokens(frase), dela = vivas.find((a) => a.item && perto(a) && tokens(a.item.nome).some((t) => ditas.includes(t)));
  if (dela) {
    // disse o nome: volta a dela, mesmo com outra anotação no meio. O que mexeu nela por outro caminho (a tela, um pagamento) fica
    const quais: ActionLog[] = [];
    for (const a of vivas) if (quais.length && ehVolta(a) && mesmoItem(a, dela)) break; else if (mesmoItem(a, dela) && (!quais.length || (perto(a, quais[quais.length - 1]) && !foiDinheiro(d, a) && !foiDinheiro(d, quais[0])))) quais.push(a); else if (mesmas(a, dela) || mesmaTabela(a, dela)) break;
    // (a dela já voltou, sozinha, de uma mensagem com várias: pedir outra vez não traz de novo o que ela tirou)
    if (noModoTeste() && quais.length === 1 && ehVolta(quais[0])) return { quais: [], jaVoltou: `*${dela.item!.nome}* já está` };
    return quais.length ? { quais } : { quais, presa: dela.item!.nome };
  }
  // já foi voltando uma por vez, e agora quer tudo: a volta não se desfaz. Vai a próxima que ainda não voltou
  if (ehVolta(vivas[0])) {
    const falta = vivas.find((a, k) => !ehVolta(a) && perto(a, vivas[0]) && !vivas.slice(0, k).some((b) => ehVolta(b) && (mesmoItem(b, a) || mesmas(b, a))));
    const nomes = [...new Set(vivas.filter((a) => ehVolta(a) && perto(a, vivas[0])).map((a) => a.item?.nome ?? ""))];
    return !falta ? { quais: [], jaVoltou: nomes.length === 1 && nomes[0] ? `*${nomes[0]}* já está` : "Já está tudo" } : falta.item ? oQueVolta(d, falta.item.nome) : { quais: [falta] };
  }
  const quais = [vivas[0]];
  if (vivas[0].item && !foiDinheiro(d, vivas[0])) for (const a of vivas.slice(1)) if (!ehVolta(a) && mesmoItem(a, vivas[0]) && perto(a, quais[quais.length - 1]) && !foiDinheiro(d, a)) quais.push(a); else break;
  const resto = vivas.slice(quais.length), antes = resto[0] && ehVolta(resto[0]) && mesmoItem(resto[0], vivas[0]) ? resto.filter((a) => !mesmoItem(a, vivas[0])) : resto, sobra = antes.find((a) => a.item && perto(a, vivas[0]));
  // com outra coisa no meio, não dá para saber até onde: só o último passo
  return sobra && mesmoItem(sobra, vivas[0]) ? { quais: [vivas[0]], sobra } : { quais, ...(sobra ? { sobra } : {}) };
}
const disse = (a: ActionLog | undefined, frase: string) => { const ditas = tokens(frase); return Boolean(a?.item && tokens(a.item.nome).some((t) => ditas.includes(t))); };
/** Ela disse o nome de uma coisa que não mudou, ou que mudou junto com outras na mesma mensagem: o que está por último é de outra coisa, e fica. */
function naoMudou(d: Doc, frase: string, itens: (d: Doc) => Item[]): Voltou | null {
  const ditas = tokens(frase), x = itens(d).find((i) => tokens(i.nome).length > 0 && tokens(i.nome).every((t) => ditas.includes(t))), ultima = d.actions.findLast((a) => !a.undone && a.undo?.length);
  if (!x) return null;
  const mexeu = ultima ? tocou(ultima) : [], dela = `${{ A: "Bill", P: "Bill", G: "Income" }[x.codigo[0]] ?? "Recurring"}${x.id}`;
  // (o pagamento de uma parte, ou de uma semana, é um lançamento com o nome da conta: também é dela)
  // (e do gasto, os outros de mesmo nome que mudaram na mesma mensagem)
  const parte = (k: string) => { const b = k.startsWith("Bill") && !["G", "R", "E"].includes(x.codigo[0]) ? d.bills.find((y) => `Bill${y.id}` === k) : undefined; return Boolean(b && (b.previsto || x.codigo[0] === "P") && fold(b.conta).trim() === fold(x.nome).trim()); };
  return mexeu.length && mexeu.every((k) => k === dela || parte(k)) ? null : { line: `Não mudei *${x.nome}*: não achei uma mudança só dela agora há pouco. Me diz como era, com o valor ou o dia?`, undo: [] };
}
/** O que ela disse que é para voltar: "a dívida da tia" em "a dívida da tia deixa como tava". Vazio: ela não disse o nome. */
const VAZIAS = /^(?:conta|valor|resto|cois\w+|tudo|list\w+|mudanca|ultim\w+|gasto|anotacao|negocio|jeito|mes|outr\w+|trem|parada|lancamento|ess\w+|iss\w+|aquel\w+|ela|ele|antes|mesmo|entao|melhor|nao|sim|certo|ja|volta\w*|deix\w+|fic\w+|pode|quero)$/;
const oDito = (frase: string): { nome: string; ditas: string[] } => {
  const f = fold(frase).replace(/\s+/g, " "), art = "(?:[ao]s?|ess[ea]s?|aquel[ea]s?|minh[oa]s?|meus?)", m = f.match(new RegExp(`(?:^|[,.;!] ?| e | mas )${art} ([^,.;!?]{2,40}?),? (?:(?:pode|voce|vc|eu quero|quero|melhor) )*(?:deix\\w+|volt\\w+|fic\\w+|continu\\w+)\\b`)) ?? f.match(new RegExp(`\\b(?:deix\\w+|volt\\w+|traz|devolv\\w+) ${art} ([^,.;!?]{2,40}?) (?:como|do jeito|igual|que nem|quiet)`)) ?? f.match(new RegExp(`\\b(?:era|tava|estava) ${art} ([^,.;!?]{2,40})$`));
  // (como ela escreveu, com os acentos)
  const la = m ? fold(frase).indexOf(m[1]) : -1;
  return { nome: la >= 0 && fold(frase).length === frase.length ? frase.slice(la, la + m![1].length) : m?.[1] ?? "", ditas: tokens(m?.[1] ?? "").filter((t) => !VAZIAS.test(t)) };
};
/** Ela disse um nome, e o que voltaria é de outra coisa: diz isso, e não mexe em nada ("a dívida da tia deixa como tava" apagava o mercado). */
function naoEraDela(d: Doc, frase: string, quais: ActionLog[], itens?: (d: Doc) => Item[]): Voltou | null {
  const { nome, ditas } = noModoTeste() ? oDito(frase) : { nome: "", ditas: [] }, nomes = ditas.filter((t) => t !== "divida" && t !== "dividas"), bate = (t: string, n: string) => tokens(n).some((x) => x === t || (t.length > 3 && x.length > 3 && (x.startsWith(t) || t.startsWith(x))));
  if (!ditas.length || quais.some((a) => (nomes.length ? nomes.some((t) => bate(t, `${a.summary} ${a.item?.nome ?? ""}`)) : (a.undo ?? []).some((u) => u.op === "setDividas")))) return null;
  const dela = [...new Set((itens?.(d) ?? []).filter((i) => (ditas.length === nomes.length || i.tipo === "D") && nomes.length > 0 && nomes.every((t) => bate(t, i.nome))).map((i) => i.nome.replace(DA_PARTE, "")))];
  return { line: dela.length === 1 ? `Não mudei *${dela[0]}*: não achei uma mudança só dela agora há pouco. Me diz como era, com o valor ou o dia?` : `Não achei *${nomes.length ? nome : "a dívida"}* no que você mudou agora há pouco, e não mexi em nada. Me diz o nome e como era?`, undo: [] };
}
export const FICA_ASSIM = "Deixa como está";
/**
 * "Deixa como tava", uma hora depois, sem dizer o quê: se foi uma coisa só no dia, é ela; se foram várias (ou se a última anotação é outra
 * coisa, um gasto), o app não escolhe, e pergunta de qual. Null: dá para saber.
 */
function fazTempo(d: Doc, frase: string, itens: (d: Doc) => Item[]): Voltou | null {
  const ha = (a: ActionLog) => Date.now() - Date.parse(a.createdAt), vivas = d.actions.filter((a) => !a.undone && a.undo?.length && ha(a) < 24 * SEGUIDAS).reverse(), [ultima] = vivas, ditas = tokens(frase);
  if (vivas.some((a) => disse(a, frase)) || itens(d).some((i) => tokens(i.nome).some((t) => ditas.includes(t)))) return null;
  if (!ultima) return { line: "Hoje eu ainda não mudei nada por aqui. Me diz qual conta, e como era?", undo: [] };
  if (ha(ultima) < (ultima.item ? SEGUIDAS : 10 * 60_000)) return null;
  const nomes = [...new Set(vivas.flatMap((a) => (a.item ? [a.item.nome] : partesDe(d, a).filter((x) => !x.mudou).filter((x, _k, l) => l.length > 1 || !x.chaves[0].startsWith("bill:")).map((x) => x.nome))))];
  if (nomes.length === 1 && vivas.every((a) => a.item)) return null;
  if (!nomes.length) return { line: `Já faz um tempo, e não sei do que você fala. A última coisa que você anotou foi: ${semTotais(ultima.summary).split("\n")[0]}. Para tirar, mande *desfazer*.`.replace(/\.\.( Para)/, ".$1"), undo: [] };
  if (nomes.length === 1) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: `deixa como era: ${nomes[0]}` };
  const botoes = nomes.slice(0, nomes.length > 2 ? 3 : 2).map((n) => ({ titulo: nomes.length === 1 ? "Sim" : n.length > 20 ? `${n.slice(0, 19)}…` : n, texto: `deixa como era: ${n}` }));
  return { line: nomes.length === 1 ? `Já faz um tempo. É *${nomes[0]}* que volta ao que era?` : "Já faz um tempo, e hoje eu mudei mais de uma coisa. Qual volta ao que era?", undo: [], botoes: [...botoes, ...(botoes.length < 3 ? [{ titulo: FICA_ASSIM, texto: "deixa como está" }] : [])] };
}
interface Parte { nome: string; nomes: string[]; chaves: string[]; undo: UndoOp[]; /** esta dívida mudou (ou voltou) de novo depois: não volta daqui */ mudou?: true }
/** Os passos de volta de uma mensagem que mudou várias coisas, separados por coisa. Vazio: tem passo que não é de uma coisa só. */
function partesDe(d: Doc, a: ActionLog): Parte[] {
  const partes: Parte[] = [], semParte = (n: string) => n.replace(DA_PARTE, "").trim();
  const da = (u: UndoOp): { nomes: (string | undefined)[]; chave: string } | null => {
    const conta = (id: number) => d.recurring.find((r) => r.id === id)?.conta, deConta = (b: { id: number; conta: string; parteDe?: string | null } | undefined, id: number) => { const rec = b?.parteDe?.match(/^rec:(\d+):/)?.[1]; return { nomes: [rec ? conta(Number(rec)) : b?.conta, d.bills.find((x) => x.id === id && !rec)?.conta], chave: rec ? `rec:${rec}:` : `bill:${id}` }; };
    if (u.op === "restoreRecurring") return { nomes: [u.row.conta, conta(u.row.id)], chave: `rec:${u.row.id}:` };
    if (u.op === "deleteRecurring") return { nomes: [conta(u.id)], chave: `rec:${u.id}:` };
    if (u.op === "setRecurringPaid") return { nomes: [conta(u.recurringId)], chave: `rec:${u.recurringId}:` };
    if (u.op === "restoreBill") return deConta(u.row, u.row.id);
    if (u.op === "deleteBill") return deConta(d.bills.find((b) => b.id === u.id), u.id);
    if (u.op === "restoreIncome") return { nomes: [u.row.descricao, d.incomes.find((i) => i.id === u.row.id)?.descricao], chave: `inc:${u.row.id}` };
    if (u.op === "deleteIncome") return { nomes: [d.incomes.find((i) => i.id === u.id)?.descricao], chave: `inc:${u.id}` };
    return null;
  };
  // (as dívidas guardam a lista inteira: cada uma que mudou é uma parte, e volta só ela. A que mudou de novo depois não dá para separar)
  const eram = (a.undo ?? []).find((u) => u.op === "setDividas");
  if (eram && noModoTeste()) {
    const depois = d.actions.find((x) => x.id > a.id && !x.undone && x.undo?.some((u) => u.op === "setDividas"))?.undo?.find((u) => u.op === "setDividas"), ficaram = { value: depois?.value ?? d.dividas ?? [], pagas: depois?.pagas ?? d.dividasPagas ?? [] }, tem = <T,>(l: T[], x: T) => l.some((y) => JSON.stringify(y) === JSON.stringify(x));
    for (const id of new Set([...eram.value, ...ficaram.value].map((x) => x.id))) {
      const era = eram.value.find((x) => x.id === id), ficou = ficaram.value.find((x) => x.id === id), hoje = d.dividas?.find((x) => x.id === id);
      if (JSON.stringify(era) === JSON.stringify(ficou)) continue;
      const agora = structuredClone(d.dividas ?? []), k = agora.findIndex((x) => x.id === id), lugar = eram.value.findIndex((x) => x.id === id), nomes = [...new Set([ficou?.nome, era?.nome].filter((n) => n != null))];
      if (JSON.stringify(hoje) !== JSON.stringify(ficou)) { partes.push({ nome: nomes[nomes.length - 1], nomes, chaves: [`D:${id}`], undo: [], mudou: true }); continue; }
      if (era && k >= 0) agora[k] = era; else if (era) agora.splice(Math.min(lugar, agora.length), 0, era); else if (k >= 0) agora.splice(k, 1);
      const pagas = [...(d.dividasPagas ?? []).filter((p) => !(nomes.some((n) => fold(n) === fold(p.nome)) && !tem(eram.pagas ?? [], p))), ...(eram.pagas ?? []).filter((p) => nomes.some((n) => fold(n) === fold(p.nome)) && !tem(d.dividasPagas ?? [], p))];
      partes.push({ nome: nomes[nomes.length - 1], nomes, chaves: [`D:${id}`], undo: [{ op: "setDividas", value: agora, pagas }] });
    }
  }
  for (const u of a.undo ?? []) {
    if (u.op === "setAindaDevo" || (u.op === "setDividas" && partes.length)) continue;
    const x = da(u), nomes = [...new Set((x?.nomes ?? []).filter((n) => n != null).map(semParte).map((n) => (partes.length && n.startsWith("Dívida: ") ? n.slice(8) : n)))];
    // (o pagamento da que já voltou já saiu)
    if (!nomes.length && u.op === "deleteBill" && partes.some((p) => p.mudou)) continue;
    if (!x || !nomes.length) return [];
    const la = partes.find((p) => p.chaves.includes(x.chave) || nomes.some((n) => p.nomes.some((o) => fold(o) === fold(n))));
    if (la) { la.undo.push(u); la.chaves.push(x.chave); la.nomes.push(...nomes.filter((n) => !la.nomes.includes(n))); la.nome = la.nomes[la.nomes.length - 1]; }
    else partes.push({ nome: nomes[nomes.length - 1], nomes, chaves: [x.chave], undo: [u] });
  }
  return partes;
}
/** "A luz deixa como tava", e a luz mudou junto com a internet: volta só a luz. Null: não é o caso, ou não dá para separar uma da outra. */
function soDela(d: Doc, frase: string, hoje: string, itens: (d: Doc) => Item[]): Voltou | null {
  const ditas = tokens(frase), vivas = d.actions.filter((a) => !a.undone && a.undo?.length && Date.now() - Date.parse(a.createdAt) < 24 * SEGUIDAS).reverse(), quantos = (n: string) => tokens(n).filter((t) => ditas.includes(t)).length;
  for (const a of vivas) {
    if (disse(a, frase)) return null;
    // (a volta de tudo não se desfaz pedaço por pedaço: "a tia rosa deixa como tava", depois de as duas voltarem, anotava o pagamento de novo)
    if (a.item || (noModoTeste() && ehVolta(a))) continue;
    const partes = partesDe(d, a), forca = (p: { nomes: string[] }) => Math.max(...p.nomes.map(quantos)), maior = Math.max(0, ...partes.map(forca)), delas = partes.filter((p) => forca(p) === maior);
    if (!maior) continue;
    // (mudou de novo depois, por outro caminho: não dá para voltar só o pedaço de antes)
    if (partes.length < 2 || delas.length !== 1 || delas[0].mudou || vivas.slice(0, vivas.indexOf(a)).some((b) => tocou(b).some((k) => tocou({ ...a, undo: delas[0].undo }).includes(k)))) return null;
    const [x] = delas, era = doAindaDevo(a), depois = d.actions.find((k) => k.id > a.id && !k.undone && doAindaDevo(k)), ficou = (depois ? doAindaDevo(depois)!.value : d.aindaDevo) ?? {}, dela = (k: string) => x.chaves.some((c) => k.startsWith(c)), value = era && { ...Object.fromEntries(Object.entries(ficou).filter(([k]) => !dela(k))), ...Object.fromEntries(Object.entries(era.value ?? {}).filter(([k]) => dela(k))) };
    const so: ActionLog = { ...a, undo: [...(value && JSON.stringify(value) !== JSON.stringify(ficou) ? [{ op: "setAindaDevo" as const, value }] : []), ...x.undo] }, copia = structuredClone(d), antes = fotoDe(d, hoje, itens);
    voltar(copia, [so]);
    // (a fatura que anda junto com a compra do cartão não é outra coisa)
    const como = comoEsta(antes, fotoDe(copia, hoje, itens), hoje)?.filter((l, _k, todas) => todas.length === 1 || !/^Fatura\b/.test(l.nome));
    if (!como || como.length !== 1) return null;
    // (o resto da mensagem, se já não voltou também)
    const resto = partes.some((p) => p !== x && !p.mudou && !vivas.slice(0, vivas.indexOf(a)).some((b) => ehVolta(b) && tocou(b).some((k) => tocou({ ...a, undo: p.undo }).includes(k))));
    const undo = voltar(d, [so]), nome = como[0].nome;
    return { line: `Certo. ${como[0].texto}.${resto ? " O resto fica como você pediu." : ""}`, undo, feito: `a volta de ${nome} ao que era`, item: { id: x.chaves[0].startsWith("D:") ? x.chaves[0] : `${x.chaves[0].startsWith("rec") ? "C" : x.chaves[0].startsWith("inc") ? "G" : "A"}${x.chaves[0].match(/\d+/)![0]}`, nome } };
  }
  return null;
}
/** "Volta a academia", "coloca a escola de volta": o nome do que ela tirou há pouco, e quer de novo. Null: não tirou nada com esse nome. */
export function queDeVolta(d: Doc, texto: string, itens: Item[]): string | null {
  const f = fold(texto).replace(/[.!\s]+$/, "").replace(/^(?:(?:nao|ops|opa|ah|pera\w*|entao|na verdade|melhor|quer saber|pensando bem|me arrependi)[, ]+)+/, "");
  // ("a padaria era certa, volta": o nome vem antes)
  const era = f.match(/^(.+?)[,;. ]+(?:(?:entao|pode|quero|ai|ela|ele|e) )*(?:volta(?:r)?|traz(?:er)?|devolve|recoloca|(?:bota|coloca|poe|deixa)(?= .*(?:de volta|de novo)))(?: (?:ela|ele|com ela|com ele|de volta|de novo|(?:pra|para) (?:mim|ca|la|lista)))*$/)?.[1].replace(/\b(?:nao )?(?:era|estava|tava|esta|ta|e|foi)(?: (?:pra|para) (?:tirar|apagar|sair|ficar|ter (?:tirado|apagado|saido|ficado)))?\b|\b(?:cert[oa]s?|mesmo|minh[oa]|meu|sim)\b/g, " ");
  if (!era && !/^(?:pode |quero )?(?:volta(?:r)?|traz(?:er)?|devolve|recoloca)\b/.test(f) && !/^(?:pode |quero )?(?:bota|coloca|poe|colocar|botar|por|deixa)\b.*\b(?:de volta|de novo|outra vez|novamente)$/.test(f)) return null;
  const ditas = tokens((era ?? f).replace(/\b(?:pode|quero|volta(?:r)?|traz(?:er)?|devolve|recoloca|bota|coloca|poe|colocar|botar|por|deixa|de volta|de novo|outra vez|novamente|para as contas|nas contas|pra lista|na lista|com)\b/g, " "));
  if (!ditas.length) return null;
  // ("volta a dívida da tia": a que ela tirou, quitou ou pagou em parte. A que já voltou não volta de novo)
  if (noModoTeste() && ditas.some((t) => /^dividas?$/.test(t))) {
    const nomes = ditas.filter((t) => !/^dividas?$/.test(t)), dela = d.actions.filter((x) => !x.undone && x.undo?.length && Date.now() - Date.parse(x.createdAt) < 24 * SEGUIDAS).reverse().flatMap((a) => partesDe(d, a).filter((p) => !p.mudou && p.chaves[0].startsWith("D:") && p.nomes.some((n) => nomes.every((t) => tokens(n).includes(t)))).map((p) => ({ a, p })));
    if (dela[0] && !ehVolta(dela[0].a) && new Set(dela.map((x) => x.p.chaves[0])).size === 1) return dela[0].p.nome;
  }
  for (const a of d.actions.filter((x) => !x.undone && x.undo?.length && Date.now() - Date.parse(x.createdAt) < 24 * SEGUIDAS).reverse()) for (const p of a.item?.id.startsWith("D:") ? [{ nome: a.item.nome, nomes: [a.item.nome], chaves: [a.item.id] }] : partesDe(d, a).filter((x) => !x.mudou)) {
    // (o gasto, ou a dívida, que mudou e continua lá não precisa voltar)
    if (p.chaves.some((k) => d.bills.some((b) => `bill:${b.id}` === k && !b.parteDe) || d.dividas?.some((x) => `D:${x.id}` === k))) continue;
    if (!p.nomes.some((n) => ditas.every((t) => tokens(n).includes(t))) || itens.some((i) => p.nomes.some((n) => fold(n) === fold(i.nome)) && i.mes === monthKeyOf(new Date(Date.now() - 3 * SEGUIDAS).toISOString().slice(0, 10)))) continue;
    return p.nome;
  }
  return null;
}
type Item = { codigo: string; id: number | string; tipo: string; nome: string; mes: string | null; dia: number | null; total: number; falta: number; /** do gasto: o grupo e como ela pagou */ jeito?: string };
const DA_PARTE = / \(\d+ de \d+\)$/;
/** Os meses da frente, um a um: a lista (`itens`) traz a de todo mês só no mês em que está, e o que muda "de janeiro em diante" não aparece nela. */
function naFrente(d: Doc, hoje: string): Item[] {
  const atual = monthKeyOf(hoje), x = structuredClone(d); ops.ensureMonth(x, addMonths(atual, 13));
  const ganhos = computeAll(datasetOf(x), hoje).months.filter((m) => m.key > atual).flatMap((m) => m.incomes.filter((i) => !i.auto).map((i): Item => ({ codigo: `${i.descricao}:${m.key}`, id: i.id, tipo: "G", nome: i.descricao, mes: m.key, dia: i.dia ?? null, total: i.ganho, falta: i.falta })));
  return [...linhasDasContas(d, hoje).filter((l) => l.mes > atual).map((l): Item => ({ codigo: l.id, id: l.id, tipo: "C", nome: l.nome, mes: l.mes, dia: l.dia, total: l.total, falta: l.falta })), ...ganhos];
}
/** Tudo o que ela tem anotado, com os meses da frente: tirada antes e depois de desfazer, mostra o que voltou. */
export const fotoDe = (d: Doc, hoje: string, itens: (d: Doc) => Item[]): Item[] => [...itens(d).map((i) => ({ ...i })), ...naFrente(d, hoje)];
const doLado = (x: Item): "ganho" | "conta" | "gasto" | "divida" => (["G", "R", "E"].includes(x.tipo) ? "ganho" : x.tipo === "P" ? "gasto" : x.tipo === "D" ? "divida" : "conta");
/** Quanto falta de uma dívida, de novo. */
const dividaComo = (x: Item, era: Item | undefined): string => (!era ? `a dívida *${x.nome}* está de volta: faltam *${money(x.falta)}*` : [...(era.nome !== x.nome ? [`*${era.nome}* voltou a se chamar *${x.nome}*`] : []), ...(era.total !== x.total ? [`da dívida *${x.nome}* faltam *${money(x.falta)}* de novo`] : []), ...(era.jeito !== x.jeito ? [`a dívida *${x.nome}* volta a ${x.jeito ? `ter ${x.jeito}` : "ficar sem parcela"}`] : [])].join(", e ")).replace(/^\p{Ll}/u, (q) => q.toUpperCase());
/** "*R$ 240,00*, 5 de dezembro, no cartão Nubank": o valor e o dia, e o grupo e o jeito de pagar quando foram eles que voltaram. */
const gastoComo = (x: Item, era: Item | undefined, hoje: string): string => [`*${money(x.total)}*`, x.mes === monthKeyOf(hoje) ? `dia ${x.dia}` : `${x.dia} de ${monthName(x.mes!).toLowerCase()}`, ...(x.jeito && x.jeito !== era?.jeito ? [x.jeito] : [])].join(", ");
/** Depois de desfazer: como cada coisa está agora, uma linha para cada. Null: nada do que ela tem anotado mudou (era um gasto, por exemplo). */
export function comoEsta(antes: Item[], depois: Item[], hoje: string): { nome: string; texto: string }[] | null {
  const atual = monthKeyOf(hoje), igual = (a: Item, b: Item) => a.nome === b.nome && a.mes === b.mes && a.dia === b.dia && a.total === b.total && a.falta === b.falta && a.jeito === b.jeito, vistas = new Set<string>(), linhas: { nome: string; texto: string }[] = [];
  const ordem = (l: Item[]) => [...l].sort((a, b) => Number((a.mes ?? "9") < atual) - Number((b.mes ?? "9") < atual) || (a.mes ?? "9").localeCompare(b.mes ?? "9") || (a.dia ?? 0) - (b.dia ?? 0));
  const sai = (nome: string, texto: string, x: Item) => { const k = `${doLado(x)}:${doLado(x) === "gasto" ? x.codigo : fold(nome.replace(DA_PARTE, ""))}`; if (!vistas.has(k)) { vistas.add(k); linhas.push({ nome: nome.replace(DA_PARTE, ""), texto }); } };
  for (const x of ordem(depois)) {
    const era = antes.find((o) => o.codigo === x.codigo);
    if (era && igual(era, x)) continue;
    // (a conta da parcela trocou de nome junto: é dito uma vez só)
    if (doLado(x) === "divida") { const como = dividaComo(x, era && era.nome !== x.nome && linhas.some((l) => l.texto === `*${era.nome}* voltou a se chamar *${x.nome}*`) ? { ...era, nome: x.nome } : era); if (como) sai(x.nome, como, x); continue; }
    if (doLado(x) === "gasto") { sai(x.nome, `${era && era.nome !== x.nome ? `*${era.nome}* voltou a se chamar *${x.nome}*` : `*${x.nome}* ${era ? "voltou ao que era" : "está de volta"}`}: ${gastoComo(x, era, hoje)}`, x); continue; }
    const de = x.mes && x.mes !== atual ? ` de ${monthName(x.mes).toLowerCase()}` : "", dia = era && doLado(x) === "ganho" && era.mes !== x.mes && x.mes ? `, ${x.dia ? `${x.dia} de ` : ""}${monthName(x.mes).toLowerCase()}` : x.dia == null ? "" : `, dia ${x.dia}`, quanto = `*${money(x.total)}*${dia}`, nome = `*${x.nome}*${de}`, antesIgual = !era && antes.some((o) => fold(o.nome) === fold(x.nome) && doLado(o) === doLado(x) && o.mes === x.mes);
    sai(x.nome, era && era.nome !== x.nome && !DA_PARTE.test(era.nome) ? `*${era.nome}* voltou a se chamar *${x.nome}*` : x.falta <= 0.004 ? `${nome} está como ${doLado(x) === "conta" ? "paga" : "recebido"}: *${money(x.total)}*` : (!era || (doLado(x) === "conta" && era.mes !== x.mes)) && !antesIgual ? `${nome} está de volta: ${quanto}` : era && era.falta <= 0.004 && era.total === x.total ? `${nome} ${doLado(x) === "conta" ? "está em aberto" : "ainda não caiu"}: ${quanto}` : `${nome} está em ${quanto}${x.total - x.falta > 0.004 ? `, e ${doLado(x) === "conta" ? "faltam" : "falta receber"} *${money(x.falta)}*` : ""}`, x);
  }
  // (o gasto que sai é dito por gastosQueSaem)
  for (const x of ordem(antes)) if (doLado(x) !== "gasto" && !depois.some((o) => o.codigo === x.codigo) && !depois.some((o) => fold(o.nome.replace(DA_PARTE, "")) === fold(x.nome.replace(DA_PARTE, "")) && doLado(o) === doLado(x))) sai(x.nome, `*${x.nome}* saiu ${doLado(x) === "divida" ? "das suas dívidas" : "de novo"}`, x);
  return linhas.length ? linhas : null;
}
/** Os gastos que saem com este "desfazer", para a resposta dizer também deles ("mercado 45 e a luz agora é 200" foi uma mensagem só). */
export const gastosQueSaem = (d: Doc, a: ActionLog): { nome: string; texto: string }[] => (a.undo ?? []).flatMap((u) => { const b = u.op === "deleteBill" ? d.bills.find((x) => x.id === u.id) : undefined; return b && !b.previsto && !b.parteDe && b.pago ? [{ nome: b.conta, texto: `*${b.conta}* (${money(b.valor)}) saiu` }] : []; });
/** A resposta do "desfazer": até quatro coisas, uma linha para cada; mais que isso, só os nomes. */
export function desfeitoAgora(como: { nome: string; texto: string }[]): string {
  if (como.length === 1) return `Desfeito. ${como[0].texto}.`;
  if (como.length <= 4) return `Desfeito:\n${como.map((x) => `• ${x.texto}`).join("\n")}`;
  const nomes = [...new Set(como.map((x) => x.nome.replace(/^Dívida: /, "")))];
  return `Desfeito. Voltaram como eram: ${nomes.length > 4 ? `${nomes.slice(0, 4).map((x) => `*${x}*`).join(", ")} e mais ${nomes.length - 4}` : eLista(nomes.map((x) => `*${x}*`))}.`;
}
/** O que ficou diferente nesta coisa, dito como ficou. `dela`: a coisa que ela mudou (a fatura, que anda junto, não é ela). Null: nada. */
function comoFicou(antes: Item[], depois: Item[], hoje: string, dela?: ActionLog["item"]): { nome: string; texto: string; como: string } | null {
  const igual = (a: Item, b?: Item) => b && a.nome === b.nome && a.mes === b.mes && a.dia === b.dia && a.total === b.total && a.falta === b.falta && a.jeito === b.jeito;
  const ehEla = (i: Item) => i.codigo === dela?.id || (i.tipo === "P" && i.nome === dela?.nome), [x] = depois.filter((i) => !igual(i, antes.find((o) => o.codigo === i.codigo))).sort((a, b) => Number(!ehEla(a)) - Number(!ehEla(b)) || (a.mes ?? "9").localeCompare(b.mes ?? "9"));
  if (!x) return null;
  if (doLado(x) === "divida") { const era = antes.find((o) => o.codigo === x.codigo); return { nome: x.nome, texto: dividaComo(x, era), como: era && era.total === x.total && era.jeito !== x.jeito && x.jeito ? x.jeito : money(x.total) }; }
  const era = antes.find((o) => o.codigo === x.codigo), noDia = x.dia == null ? "" : `dia ${x.dia}`, comMes = x.mes ? `${x.dia == null ? "" : `${x.dia} de `}${monthName(x.mes).toLowerCase()}` : noDia, tudo = [money(x.total), comMes, x.jeito && x.jeito !== era?.jeito ? x.jeito : ""].filter(Boolean).join(", "), partida = era && DA_PARTE.test(era.nome) && !DA_PARTE.test(x.nome);
  const de = x.mes && x.mes !== monthKeyOf(hoje) && era?.mes === x.mes ? ` de ${monthName(x.mes).toLowerCase()}` : "", muda = !era ? [] : [era.nome !== x.nome && !partida && "nome", era.mes !== x.mes && "mes", era.dia !== x.dia && "dia", era.total !== x.total && "total", era.jeito !== x.jeito && "jeito", (partida || (era.falta !== x.falta && era.total === x.total)) && "resto"].filter(Boolean);
  const como = muda.length !== 1 ? tudo : muda[0] === "dia" && noDia ? `o ${noDia}` : muda[0] === "mes" ? comMes : muda[0] === "total" ? money(x.total) : tudo;
  const texto = muda.includes("nome") ? `*${era!.nome}* voltou a ser *${x.nome}* (${tudo})` : muda.length === 1 && muda[0] !== "resto" && muda[0] !== "jeito" ? `*${x.nome}*${de} voltou para ${como}` : `*${x.nome}*${de} voltou ao que era: ${tudo}`;
  return { nome: x.nome, texto, como };
}
/** "Deixa como tava": volta ao que era antes da primeira das mudanças seguidas na mesma coisa. Null: ela não mudou nada há pouco por aqui. */
export function voltarComoEra(d: Doc, frase: string, hoje: string, itens: (d: Doc) => Item[]): Voltou | null {
  const pergunta = semResposta(d, "Certo, ficou tudo como estava.");
  if (pergunta) return pergunta;
  const longe = fazTempo(d, frase, itens);
  if (longe) return longe;
  const so = soDela(d, frase, hoje, itens);
  if (so) return so;
  const { quais, sobra, presa, jaVoltou } = oQueVolta(d, frase);
  if (jaVoltou) return { line: `${jaVoltou} como era antes. Não mudei nada.`, undo: [] };
  const citada = presa || disse(quais[0], frase) ? null : naoMudou(d, frase, itens);
  if (citada) return citada;
  if (presa) return { line: `Não mudei nada: *${presa}* mudou de outro jeito depois disso. Me diz como era, com o valor ou o dia?`, undo: [] };
  const outra = naoEraDela(d, frase, quais, itens);
  if (outra) return outra;
  if (!quais.length || (!quais[0].item && !sobra && (quais[0].junto || quais[0].refez))) return null;
  // (o pagamento que volta é dito com o que ele era, e não "voltou para R$ 180,00")
  // (o que ela pagou de uma dívida é dito pelo que falta dela)
  const pagou = foiDinheiro(d, quais[0]) && !quais[0].item?.id.startsWith("D:"), antes = itens(d), frente = naFrente(d, hoje), undo = voltar(d, quais), depois = itens(d), volta = comoEsta([...antes, ...frente], fotoDe(d, hoje, itens), hoje), deVolta = /\b(?:volta|traz|devolve)\b(?!.*\b(?:como|jeito)\b)/.test(fold(frase)) && volta?.length === 1 && / está de volta: /.test(volta[0].texto) ? { ...volta[0], como: "" } : null, ficou = quais[0].item && !pagou ? deVolta ?? comoFicou(antes, depois, hoje, quais[0].item) ?? comoFicou(frente, naFrente(d, hoje), hoje) : null, nome = quais[0].item?.nome;
  if (quais[0].item && !pagou && !ficou && !sobra) return { line: `*${nome}* já está como era antes. Não mudei nada.`, undo: [] };
  // (vários gastos na mesma mensagem: uma linha para cada. O que tinha nascido da divisão sai junto)
  const eGasto = (l: Item[]) => l.filter((x) => doLado(x) === "gasto"), sairam = eGasto(antes).filter((x) => !depois.some((o) => o.codigo === x.codigo)).map((x) => `*${x.nome}*`), varios = !quais[0].item && volta && eGasto(depois).some((x) => volta.some((v) => v.nome === x.nome)) ? volta : null;
  // (várias contas de uma vez: o que ficou de cada uma, e não a frase de quando mudou)
  const agora = varios ?? (!quais[0].item && !pagou && volta && volta.length > 1 ? volta : null), foiAntes = semTotais(quais[0].summary);
  const line = `${agora ? desfeitoAgora(agora).replace(/\.$/, "") : ficou?.texto ?? `Desfeito: ${foiAntes}`}${sairam.length && (ficou || agora) ? `, e ${sairam.length > 1 ? `${sairam.slice(0, -1).join(", ")} e ${sairam[sairam.length - 1]} saíram` : `${sairam[0]} saiu`}` : ""}.`.replace(/([.!?])\.$/, "$1"), feito = ficou ? `a volta de ${ficou.nome} ao que era` : agora ? `a volta de ${eLista(agora.map((x) => x.nome))} ao que era` : `a volta de ${foiAntes}`, item = quais[0].item ? { item: quais[0].item } : {};
  if (!sobra) return { line, undo, feito, ...item };
  // a outra, que ela mudou antes: como era, e se é para voltar também
  const copia = structuredClone(d), delas = oQueVolta(copia, sobra.item!.nome).quais, eram = itens(copia), daFrente = naFrente(copia, hoje); voltar(copia, delas);
  const antesEra = delas.length ? comoFicou(eram, itens(copia), hoje, sobra.item) ?? comoFicou(daFrente, naFrente(copia, hoje), hoje) : null;
  if (!antesEra) return { line, undo, feito, ...item };
  const sim = `deixa como era: ${sobra.item!.nome}`;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim };
  return { line, undo, feito, ...item, fim: `Você também mudou *${sobra.item!.nome}*, que antes era ${antesEra.como.replace(/^o /, "")}. É para voltar para lá?`, botoes: [{ titulo: "Volta como era", texto: sim }, { titulo: FICA_ASSIM, texto: FICA_ASSIM }] };
}
