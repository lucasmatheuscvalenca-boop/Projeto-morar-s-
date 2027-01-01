// "Paguei a internet", em janeiro, com a de dezembro em aberto: o app marca a de dezembro. "Era a de janeiro" troca: a de dezembro volta a ficar em
// aberto, e a de janeiro fica paga, do mesmo jeito (Pix ou cartão). Antes o app pedia para mandar de novo, e uma internet só saía duas vezes da conta.
import type { BotaoConversa } from "./cartaoConversa";
import { contrario } from "./contrario";
import { monthKeyOf, monthName } from "./dates";
import { listaCartoes, valorNoMes } from "./finance";
import { mesMaisProximo, type Intent } from "./parser";
import { ops } from "./repo";
import type { ActionLog, Doc, UndoOp } from "./store";
import { fold } from "./text";

type Pagar = Extract<Intent, { kind: "pagar" }>;
/** A conta que ela pagou agora há pouco, e o mês dela. `ref`: a mesma dos avisos (contaPorRef.ts). */
export type PagaAgora = Omit<NonNullable<ActionLog["troca"]>, "ops">;

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const HORAS = 12, nomeDoMes = (k: string) => monthName(k).split(" ")[0].toLowerCase(), igual = (a: string, b: string) => fold(a).trim() === fold(b).trim();
/** A frase que o app ensina, e a do botão. Com mais de uma conta, leva o nome. */
export const fraseDaTroca = (mes: string, nome?: string) => `era a ${nome ? `${nome.toLowerCase()} ` : ""}de ${nomeDoMes(mes)}`;
export const botaoDaTroca = (mes: string): BotaoConversa => ({ titulo: `Era a de ${nomeDoMes(mes)}`, texto: fraseDaTroca(mes) });

const recentes = (d: Doc) => d.actions.filter((a) => !a.undone && a.undo?.length && Date.now() - Date.parse(a.createdAt) < HORAS * 3600_000).reverse();
/** As contas que uma anotação marcou como pagas, e que continuam pagas. */
function pagasNela(d: Doc, a: ActionLog): PagaAgora[] {
  return soOPago(a).flatMap((u): PagaAgora[] => {
    if (u.op === "setRecurringPaid" && !u.pago) {
      const p = d.recurringPaid.find((x) => x.recurringId === u.recurringId && x.month === u.month && x.pago && x.cheia == null), r = p && d.recurring.find((x) => x.id === p.recurringId);
      return r ? [{ ref: `rec:${r.id}:${u.month}`, nome: r.conta, mes: u.month, acao: a.id }] : [];
    }
    if (u.op === "restoreBill" && !u.row.pago && !(u.row.previsto && u.row.tipo === "Variável")) return d.bills.some((b) => b.id === u.row.id && b.pago) ? [{ ref: `bill:${u.row.id}`, nome: u.row.conta, mes: u.row.month, acao: a.id }] : [];
    if (u.op === "setFaturaPaga" && !u.pago && d.faturasPagas?.[u.chave]) return [{ ref: `fatura:${u.chave}`, nome: "Fatura", mes: u.chave.slice(0, 7), acao: a.id }];
    return [];
  });
}

/** "Paguei 50 da internet": saiu só uma parte da conta, ou da fatura. */
const soUmaParte = (d: Doc, a: ActionLog) => a.undo!.some((u) => u.op === "setFaturaParcial" || (u.op === "deleteBill" && d.bills.some((b) => b.id === u.id && b.pago && (b.tipo === "Fixa" || a.undo!.some((x) => x.op === "restoreRecurring" && igual(x.row.conta, b.conta))))));
/** A anotação de que ela fala: a última que pagou uma conta. Com um ganho, ou uma parte de outra conta, depois dela, "era a de janeiro" pode ser de lá. */
function aUltima(d: Doc, nome: string[]): PagaAgora[] {
  const dela = (p: PagaAgora) => nome.every((x) => fold(p.nome).split(/[^a-z0-9]+/).includes(x));
  for (const a of recentes(d)) {
    const pagas = pagasNela(d, a).filter(dela);
    if (pagas.length) return pagas;
    if (!nome.length && (soUmaParte(d, a) || a.undo!.some((u) => u.op === "deleteIncome" || u.op === "restoreIncome"))) return [];
  }
  return [];
}

const COMECO = "(?:(?:nao|ops|opa|ixi|errei|me enganei|desculpa|pera(?: ai)?|perai|alias|na verdade|entao|ah|sim|isso)[ ,.:;]+)*";
const TROCA = new RegExp(`^${COMECO}(?:nao (?:era|foi) (?:[ao] )?(?:de |do )?(?:${MESES}|mes passado)[ ,.;]+(?:e sim |mas sim |mas )?)?(?:(?:essa|isso|esta|ela) )?(?:(era|foi|e|eh|eram|foram|sao) )?(?:so )?(?:(a|o|as|os) )?(?:([^,;.]{2,40}?) )?(?:de |do )?(${MESES}|mes passado|mes atual|dest[ea](?: mes)?|dess[ea](?: mes)?)(?: mesmo)?$`);
const AS_DUAS = /^(?:(?:sim|isso|eu|ja|foram|foi|paguei|quitei)[ ,]+)*(?:as |os )?(?:duas|dois|ambas|ambos)(?: contas| mesmo| sim)*$/;
/** O fim que não muda nada: "era a de janeiro, tá?" */
const FIM = /[ ,]+(?:ta(?: bom| certo)?|viu|ok|por favor|obrigad[oa]|valeu)[?.! ]*$/;
/** A pergunta do app, e de qual conta e mês ela é. */
const PERGUNTA = /\*([^*]+)\* de [^*]{4,12} já está paga\. Você pagou as duas, ou era só a de ([^?]+)\?/;
const LIGA = new Set([...MESES.split("|"), "nao", "era", "foi", "a", "o", "e", "eh", "conta", "do", "da", "de", "so", "essa", "esta"]);

/** A conta como estava antes de ela pagar: com "foram 110" dito depois do pagamento, o valor daquele mês também é desse pagamento. Undefined: o valor não mudou. */
function antesDePagar(d: Doc, p: PagaAgora, id: number) {
  const agora = d.recurring.find((y) => y.id === id)?.valoresMes?.[p.mes];
  const u = d.actions.slice(d.actions.findIndex((a) => a.id === p.acao)).filter((a) => !a.undone).flatMap((a) => a.undo ?? []).find((x) => x.op === "restoreRecurring" && x.row.id === id);
  return u?.op === "restoreRecurring" && u.row.valoresMes?.[p.mes] !== agora ? u.row : undefined;
}

/** Como ela pagou a de antes: a de agora sai do mesmo jeito. O valor só vai junto se ela tinha dito outro. */
function deNovo(d: Doc, p: PagaAgora, mes: string, hoje: string, outra?: Pagar): Pagar {
  const a = d.actions.find((x) => x.id === p.acao), [tipo, x] = p.ref.split(":"), id = Number(x), r = tipo === "rec" ? d.recurring.find((y) => y.id === id) : undefined;
  const pago = r && d.recurringPaid.find((y) => y.recurringId === id && y.month === p.mes), b = d.bills.find((y) => y.id === (tipo === "bill" ? id : pago?.noCartao)), compra = b?.noCartao ? b : undefined, cartoes = listaCartoes(d.settings);
  if (tipo === "fatura") { const c = cartoes.find((y) => y.id === (p.ref.split(":")[2] ?? "principal")); return { kind: "pagar", descricao: `fatura ${cartoes.length > 1 && c ? c.nome : "do cartão"}`, valor: null, data: a?.pagaEm ?? hoje, mesDito: mes, troca: p }; }
  const era = a?.undo?.find((u) => u.op === "restoreBill" && u.row.id === id), cheio = r ? valorNoMes(r, p.mes) : era?.op === "restoreBill" ? era.row.valor : null, saiu = b ? b.valor : r && antesDePagar(d, p, id) ? cheio : null;
  const valor = outra?.valor ?? (r?.semana != null ? r.valor : saiu != null && (!b || cheio == null || Math.abs(saiu - cheio) > 0.005) ? saiu : null), disseODia = r?.dia != null && a && d.recurring.some((y) => y.id !== id && igual(y.conta, r.conta)) && d.conversa.some((x) => x.de === "voce" && new RegExp(`\\bdia ${r.dia}\\b`).test(fold(x.texto)) && Math.abs(Date.parse(a.createdAt) - Date.parse(x.at)) < 120_000);
  const data = outra && outra.data < hoje ? outra.data : compra ? `${compra.month}-${String(compra.dia ?? 1).padStart(2, "0")}` : a?.pagaEm ?? hoje, cartao = cartoes.length > 1 ? cartoes.find((c) => c.id === compra?.cartaoId)?.nome : undefined;
  const noCartao = outra?.noCartao ?? (compra && !outra?.forma ? { kind: "gasto" as const, valor: valor ?? compra.valor, descricao: p.nome, data, noCartao: true, ...(compra.parcelas ? { parcelas: compra.parcelas } : {}), ...(cartao ? { cartao } : {}), ...(compra.banco ? { banco: compra.banco } : {}) } : undefined), forma = outra?.forma ?? (b && !compra && b.forma !== "credito" ? b.forma : undefined);
  return { kind: "pagar", descricao: p.nome, valor, data, mesCerto: mes, /* "a diarista do dia 22", com outra do dia 8 */ ...(disseODia ? { daDia: r!.dia! } : {}), ...(valor != null ? { parte: false as const } : {}), ...(noCartao ? { noCartao } : forma ? { forma: forma as Pagar["forma"] } : {}), troca: p };
}

/** "Era a de janeiro", "foi a deste mês", "não, era a internet de janeiro" e, na pergunta do app, "paguei as duas". Null: é outro assunto. */
export function lerTrocaDeMes(texto: string, d: Doc, hoje: string): { intents: Pagar[] } | { texto: string; botoes?: BotaoConversa[] } | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(FIM, "").replace(/[.! ]+$/, "").trim(), ult = d.conversa.findLast((x) => x.de === "banqueiro"), perguntou = Boolean(ult && /\?[\s*_.]*$/.test(ult.texto) && Date.now() - Date.parse(ult.at) < 2 * 3600_000);
  if (!f || f.length > 90) return null;
  const duas = perguntou ? d.esperando?.duas : undefined;
  if (duas && AS_DUAS.test(f)) return { intents: [duas] };
  // "Qual era a de janeiro: Luz ou Internet?", respondido por escrito: "a luz", "as duas"
  const quais = perguntou && /^Qual era a de /.test(ult!.texto) ? ult!.cartoes?.botoes : undefined, dito = quais?.find((b) => igual(b.titulo, f.replace(/^(?:(?:era|foi) )?(?:[ao] )?/, "")));
  if (dito || (quais && AS_DUAS.test(f))) return lerTrocaDeMes(dito?.texto ?? `eram as de ${ult!.texto.match(/^Qual era a de ([^:]+):/)?.[1]}`, d, hoje);
  // (o botão da pergunta, tocado depois de outra mensagem: "paguei as duas" não é um gasto chamado Duas)
  const ficou = !duas && /^paguei (?:as duas|ambas)$/.test(f) ? d.conversa.findLast((x) => x.de === "banqueiro" && Date.now() - Date.parse(x.at) < HORAS * 3600_000 && PERGUNTA.test(x.texto)) : undefined, qual = ficou && PERGUNTA.exec(ficou.texto);
  if (qual) return recentes(d).flatMap((a) => pagasNela(d, a)).some((p) => nomeDoMes(p.mes) === qual[2] && (igual(p.nome, qual[1]) || /^fatura\b/i.test(qual[1]) && p.nome === "Fatura")) ? { texto: "Certo, já está anotado assim." } : { texto: `Para marcar também a de ${qual[2]}, mande *paguei ${qual[1].toLowerCase()} de ${qual[2]}*.` };
  const m = TROCA.exec(f);
  // sem o "era", só logo depois de o app falar dela: "as de janeiro", depois de "quais contas faltam?", é outro assunto. E "e a de janeiro" é mais uma, e não "é a de janeiro"
  const verbo = m?.[1] ?? m?.[3]?.match(/ (?:era|foi|eram|foram)\b/)?.[0];
  if (m && (verbo ? verbo === "e" && !/(?:^|[\s,.!])é\s/i.test(texto) : !/\bera (?:so )?a /.test(fold(ult?.texto ?? "")))) return null;
  // (com outra pergunta no ar, "a de janeiro" é a resposta dela)
  if (!m || !(m[1] || m[2]) || (perguntou && !duas && !ult!.cartoes?.botoes?.some((b) => b.texto.startsWith("era a ")))) return null;
  const mes = /^(?:mes atual|des[st])/.test(m[4]) ? monthKeyOf(hoje) : mesMaisProximo(m[4], hoje), pagas = aUltima(d, (m[3] ?? "").split(/[^a-z0-9]+/).filter((x) => x && !LIGA.has(x)));
  if (!mes || !pagas.length) return null;
  const outras = pagas.filter((p) => p.mes !== mes);
  if (!outras.length) return { texto: "Certo, já está anotado assim." };
  if (outras.length > 1 && !/^(?:eram|foram|sao|as|os)$/.test(m[1] ?? m[2])) return { texto: `Qual era a de ${nomeDoMes(mes)}: ${outras.map((p) => `*${p.nome}*`).join(", ").replace(/, ([^,]*)$/, " ou $1")}?`, botoes: outras.slice(0, 3).map((p) => ({ titulo: p.nome.slice(0, 20), texto: fraseDaTroca(mes, p.nome) })) };
  return { intents: outras.map((p) => deNovo(d, p, mes, hoje, duas)) };
}

/** A de antes volta a ficar em aberto, com o valor que tinha. */
function desmarcar(d: Doc, p: PagaAgora): UndoOp[] {
  const a = d.actions.find((x) => x.id === p.acao), [tipo, x] = p.ref.split(":"), id = Number(x);
  if (tipo === "rec") {
    const r = d.recurring.find((y) => y.id === id), era = antesDePagar(d, p, id), undo = ops.setRecurringPaid(d, id, p.mes, false);
    if (!r || !era) return undo;
    const { [p.mes]: _era, ...outros } = r.valoresMes ?? {}, v = era.valoresMes?.[p.mes];
    undo.push({ op: "restoreRecurring", row: structuredClone(r) });
    r.valoresMes = v == null ? outros : { ...outros, [p.mes]: v };
    return undo;
  }
  const chave = p.ref.slice("fatura:".length), dela = (u: UndoOp) => (tipo === "bill" ? u.op === "restoreBill" && u.row.id === id : (u.op === "setFaturaPaga" && u.chave === chave) || (u.op === "restoreBill" && u.row.noCartao && !u.row.pago));
  return structuredClone((a?.undo ?? []).filter(dela)).reverse().flatMap((u) => { const c = contrario(d, u) ?? []; ops.applyUndo(d, u); return c; });
}

/** Troca o mês: `paga` marca a certa. Se não der, nada muda. */
export function trocarDeMes<T extends { line: string; undo: UndoOp[]; feito?: string; troca?: ActionLog["troca"] }>(d: Doc, { troca, ...it }: Pagar, paga: (it: Pagar) => string | T): string | T {
  const p = troca!, undo = desmarcar(d, p), r = paga(it);
  const era = nomeDoMes(p.mes), para = nomeDoMes(it.mesCerto ?? it.mesDito!);
  if (typeof r !== "string" && r.undo.length && /^Pag[ao]:/.test(r.line)) {
    return { ...r, line: `${r.line}\nTroquei: a de ${era} voltou a ficar em aberto.`, undo: [...undo, ...r.undo], feito: `${r.line.split("\n")[0].replace(/\*/g, "")}, no lugar da de ${era}`, troca: { ...p, ops: undo.length } };
  }
  for (const op of [...undo, ...(typeof r === "string" ? [] : r.undo)].reverse()) ops.applyUndo(d, op);
  if (typeof r === "string") return r;
  delete d.esperando;
  return `Não achei *${p.nome}* em ${para}, então não mudei nada: a de ${era} continua paga. Se não foi ela, mande *desfazer*.`;
}

/** O que esta anotação pagou: numa troca, sem o que ela fez na conta de antes. */
export const soOPago = (a: ActionLog): UndoOp[] => (a.undo ?? []).slice(a.troca?.ops ?? 0);
/** A última anotação foi uma troca, e ela conta mais uma coisa dela ("foi no cartão"): refeita, continua sendo a troca. */
export const trocaNela = (d: Doc): { troca: PagaAgora } | undefined => { const a = d.actions.findLast((x) => !x.undone && x.undo?.length); return a?.troca && { troca: a.troca }; };

/** Para quem lê (o Claude): o que ainda pode ser trocado, e as frases. */
export function oQueTroca(d: Doc, hoje: string): string | null {
  const e = d.esperando?.duas, mes = monthKeyOf(hoje), p = aUltima(d, []).find((x) => x.mes !== mes);
  if (e) return `O app perguntou se ela pagou as duas (${p?.nome ?? e.descricao}), a de ${nomeDoMes(p?.mes ?? mes)} e a de ${nomeDoMes(e.mesCerto ?? e.mesDito ?? mes)}, ou se era só a última. "comando": *paguei as duas* ou *${fraseDaTroca(e.mesCerto ?? e.mesDito ?? mes)}*.`;
  return p ? `${p.nome} paga agora ficou sendo a de ${nomeDoMes(p.mes)}. Se ela disser que o pagamento era de outro mês, não anote outro: "comando": *${fraseDaTroca(mes)}*.` : null;
}

/** "Paguei internet de novo" (ou "a de janeiro"), logo depois de o app dizer como trocar: pode ser a troca, e não a segunda conta. Pergunta. */
export function pagouAsDuas(d: Doc, it: Pagar, conta: { nome: string; valor: number; fatura: boolean }, mes: string): { line: string; undo: UndoOp[]; botoes: BotaoConversa[] } | null {
  if (it.duas || it.certa || it.parte || it.resto || it.mais || it.adiantou) return null;
  const p = recentes(d).flatMap((a) => pagasNela(d, a)).find((x) => x.mes < mes && (conta.fatura ? x.ref.startsWith("fatura:") : igual(x.nome, conta.nome))), frase = `*${fraseDaTroca(mes)}*`;
  if (!p || !d.conversa.some((x) => x.de === "banqueiro" && Date.now() - Date.parse(x.at) < HORAS * 3600_000 && x.texto.includes(frase) && x.texto.includes(`*${conta.nome}*`))) return null;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), semAnotar: true, duas: { ...it, ...(conta.fatura ? { mesDito: mes } : { descricao: conta.nome, mesCerto: mes, mesDito: undefined }), duas: true } };
  return { line: `*${conta.nome}* de ${nomeDoMes(p.mes)} já está paga. Você pagou as duas, ou era só a de ${nomeDoMes(mes)}?`, undo: [], botoes: [{ titulo: "Paguei as duas", texto: "paguei as duas" }, botaoDaTroca(mes)] };
}

/** O que dizer quando ela desfaz uma troca (lido antes de desfazer). */
export function desfazATroca(d: Doc, a: ActionLog | undefined): string | null {
  const t = a?.troca, paga = t && !a.refez && !a.junto ? pagasNela(d, a)[0] : undefined;
  return paga ? `Desfeito: *${t!.nome}* de ${nomeDoMes(t!.mes)} está paga de novo, e a de ${nomeDoMes(paga.mes)} voltou a ficar em aberto.` : null;
}
