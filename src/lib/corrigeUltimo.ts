/**
 * "Não, foram 250", "foi no pix", "foi ontem", logo depois de anotar: ela está acertando o que acabou de entrar, e não contando outro gasto.
 * Só vale quando a frase é só isso e é claro de qual se fala: o último registro, sozinho, de há pouco. Por enquanto, só no modo teste.
 */
import { cartoesDaPista } from "./cartoesVisual";
import { tirarParaRefazer } from "./contrario";
import { addDays } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { dividasDela, doNome, falou, nasDividas, type ItemDivida } from "./dividasPlano";
import { numerosFalados } from "./falado";
import { cartaoDaCompra, listaCartoes, NOME_FORMA, type Bill } from "./finance";
import { gastosDela } from "./gastosPlano";
import { numero } from "./itens";
import { money, parseValor } from "./money";
import { casa, DEIXA, mesDele, type Mudanca, type PedidoDePlano } from "./mudancas";
import { nomeDoPagamento } from "./parcelaPaga";
import { BANCOS_RE, diaOuMesDito } from "./parser";
import { ops } from "./repo";
import type { ActionLog, Doc, UndoOp } from "./store";
import { cortar, fold, tokens } from "./text";

export interface Correcao { valor?: number; jeito?: "pix" | "dinheiro" | "debito" | "credito"; /** o cartão, com as palavras dela */ cartao?: string; dia?: string }
const DIAS = "segunda|terca|quarta|quinta|sexta|sabado|domingo", VALOR = String.raw`(?:r\$ ?)?\d[\d.,]*(?: (?:reais|conto))?`, DIA = String.raw`(?:ante|antes de )?ontem|hoje|(?:no )?dia \d{1,2}|(?:n[ao] )?(?:${DIAS})(?:[- ]feira)?(?: passad[ao])?`;
const ABRE = String.raw`(?:(?:nao|opa|ops|ih|ah|errei|me enganei|na verdade|alias|digo|perai|corrigindo|desculpa|quer dizer|foi mal)[ ,.!:]*)*`, VERBO = String.raw`(?:(?:foi|foram|era|eram|sao|paguei|quitei|mandei|dei|gastei|passei|deu|o valor|o certo|certo|e|so|tudo|com(?= (?:r\$ ?)?\d)|por(?= (?:r\$ ?)?\d)) )*`;
/** O que a frase acerta, se ela é só isso. */
export function lerCorrecao(texto: string, hoje: string, bancos = BANCOS_RE): Correcao | null {
  const f = fold(numerosFalados(texto)).replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, ""), JEITO = String.raw`(?:(?:no|em|de|por|pelo|com o|com) )?(?:pix|dinheiro|debito)|(?:no|pelo|com o) (?:(?:meu )?(?:cartao(?: de credito)?|credito)(?: d[oe])?(?: (?:${bancos}))?|(?:${bancos}))`;
  const m = f.length < 70 && f.match(new RegExp(`^(${ABRE})(${VERBO})((?:(?:${VALOR}|${DIA}|${JEITO})(?: e |, | |$))+)(?:(?:mesmo|na verdade|viu|ta|so)[ ,]*)*$`));
  // ("gastei 50", "paguei 50", "e 50", sem "não" nem "foram": é outro gasto, e não o valor certo do que entrou)
  if (!m || (!m[1] && (!m[2] || (/(?:^| )(?:e|paguei|quitei|mandei|dei|gastei|passei)(?: com| por)? $/.test(m[2]) && !/\b(?:foi|foram|era|eram|certo|valor)\b/.test(m[2]) && /\d/.test(m[3].replace(new RegExp(DIA, "g"), "")))))) return null;
  const resto = m[3], dia = resto.match(new RegExp(`\\b(?:${DIA})\\b`))?.[0], jeito = resto.match(/\b(pix|dinheiro|debito)\b/)?.[1] as Correcao["jeito"], semDia = resto.replace(new RegExp(`\\b(?:${DIA})\\b`, "g"), " ");
  // ("foi no dia 10", "foi no sábado": o "no" é do dia, e não do cartão)
  const dele = jeito ? null : semDia.match(new RegExp(`\\b(?:no|pelo|com o) (?:(?:meu )?(?:cartao(?: de credito)?|credito)(?: d[oe])?(?: (${bancos}))?|(${bancos}))`)), noCartao = dele && [dele[0], dele[1] ?? dele[2]];
  const valores = [...semDia.matchAll(/\d[\d.,]*/g)].map((v) => parseValor(v[0].replace(/[.,]+$/, ""))), data = dia && (/\bhoje\b/.test(dia) ? hoje : diaOuMesDito(dia, hoje).data);
  if (valores.length > 1 || (dia && data?.length !== 10) || (valores.length && !(valores[0]! > 0))) return null;
  return { ...(valores.length ? { valor: valores[0]! } : {}), ...(jeito ? { jeito } : noCartao ? { jeito: "credito" as const, ...(noCartao[1] ? { cartao: noCartao[1] } : {}) } : {}), ...(data ? { dia: data } : {}) };
}

const HA_POUCO = 30 * 60_000;
/** O lançamento que acabou de entrar, se foi ele só, e quantos registros são dele (a anotação e os acertos). */
function oUltimo(d: Doc, agora: Date): { b: Bill; voltas: number } | null {
  let id: number | null = null, voltas = 0;
  for (const a of [...d.actions].reverse()) {
    if (a.undone || !a.undo?.length) continue;
    if (agora.getTime() - Date.parse(a.createdAt) > HA_POUCO || voltas > 3 || (a.junto && d.actions.some((o) => o !== a && !o.undone && o.undo?.length && o.junto === a.junto))) return null;
    voltas++;
    const criou = a.undo.flatMap((u) => (u.op === "deleteBill" ? [u.id] : [])), mexeu = [...new Set(a.undo.flatMap((u) => (u.op === "restoreBill" ? [u.row.id] : [])))], [um] = criou.length ? criou : mexeu;
    // (com outra coisa no mesmo registro, não é claro de qual ela fala)
    if (um == null || criou.length + mexeu.length !== 1 || (id != null && id !== um) || a.undo.some((u) => !["deleteBill", "restoreBill", "setDividas", ...(a.undo!.some((x) => x.op === "setDividas") ? ["restoreRecurring"] : [])].includes(u.op))) return null;
    id = um;
    if (criou.length) { const b = d.bills.find((x) => x.id === id); return b ? { b, voltas } : null; }
  }
  return null;
}
const ACABOU = /\b(?:quit\w+|acab\w+|termin\w+|zer(?:ei|ou)|liquid\w+)\b/;
interface Corrigido { texto: string; undo: UndoOp[]; refez?: ActionLog["refez"]; feito?: string; botoes?: { titulo: string; texto: string }[] }
/** Os cartões dela também são nomes que a frase pode dizer. */
const lerDela = (d: Doc, texto: string, hoje: string) => lerCorrecao(texto, hoje, [BANCOS_RE, ...listaCartoes(d.settings).map((x) => fold(x.nome).replace(/[^a-z0-9 ]/g, ".")).filter((n) => n.length > 1)].join("|"));
/** "Não, foi pra moto", "era do cheque especial", "na verdade foi 300 pro cheque": o mesmo dinheiro, em outra dívida. Lido como mais um pagamento, ele saía duas vezes. */
function daOutra(d: Doc, texto: string, hoje: string, b: Bill): { /** sem ela, era outra coisa, e não uma dívida */ i?: ItemDivida; c: Correcao } | null {
  const f = fold(numerosFalados(texto)).replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, ""), todas = dividasDela(d, hoje), nome = b.conta.replace(/^Dívida: /, ""), NEGOU = new RegExp(`^(?:foi|era|e) (?:pr[oa]|para [oa]|d[oa]|[oa]) ([a-z ]+?)(?:,| e sim| mas) ?`);
  if (!/^Dívida: /.test(b.conta) || f.length > 80) return null;
  const abre = f.match(new RegExp(`^${ABRE}`))?.[0] ?? "", negou = f.slice(abre.length).match(NEGOU), semAtual = negou && falou(nome, tokens(negou[1])) ? f.slice(abre.length + negou[0].length) : f.slice(abre.length);
  const m = semAtual.match(new RegExp(`^(?:(?:foi|foram|era|eram|e|paguei|mandei|dei|sao) )*(?:(${VALOR}) )?(?:(?:foi|era) )?(?:pr[oa]|para [oa]|d[oa]|n[oa]|[oa]) ([a-z ]+)$`));
  // ("não paguei a moto", sem vírgula, é que ela não pagou)
  if (!m || (!abre && !/^(?:foi pr|foi para|era )/.test(f)) || (/\bnao $/.test(abre) && !negou && !/^(?:foi|era) /.test(semAtual))) return null;
  const ditas = tokens(m[2]).filter((t) => !/^(?:divida|parcela|emprestimo|verdade|mesmo)$/.test(t)), inteira = (x: ItemDivida) => ditas.every((t) => tokens(x.nome).some((q) => casa(t, q)));
  // ("ah, paguei 200 da moto", "opa, e a moto": ela lembrou de outro pagamento. Só com "não", "errei", "foi" ou "era" é o mesmo dinheiro)
  if (!/\b(?:nao|errei|enganei|verdade|corrigindo|digo|desculpa|dizer|mal)\b/.test(abre) && !/^(?:foi|foram|era|eram) /.test(semAtual) && !/(?:^|[\s,])é\s/i.test(texto) && (m[1] || /^(?:e|paguei) /.test(semAtual))) return null;
  let quais = todas.filter((x) => x.nome !== nome && falou(x.nome, ditas.length ? ditas : ["-"]) > 0);
  // ("primo beto", com um Primo e um Primo Beto: o nome inteiro decide. Só "primo", o app não escolhe, e os 300 não saem de novo)
  if (quais.length > 1) { const t = quais.filter(inteira); if (t.length > 1) return { c: {} }; quais = t; if (!t.length) return null; }
  const valor = m[1] ? parseValor(m[1].replace(/r\$|reais|conto|\s/g, "").replace(/[.,]+$/, "")) : null;
  // ("não, foi pro dentista": os mesmos 300 não podem sair duas vezes, e daqui o app não troca uma dívida por um gasto)
  if (!quais.length && /[a-z] ?[,.!]|\b(?:errei|enganei|verdade|dizer)\b/.test(abre) && /\b(?:pr[oa]|para [oa]|d[oa]) [a-z ]+$/.test(m[0]) && ditas.length && ditas.length < 3 && !falou(nome, ditas) && !/\b(?:bolso|dinheiro|conta|salario|mes|cartao|vista|gente)\b/.test(m[2]) && (valor == null || Math.abs(valor - b.valor) < 0.005)) return { c: {} };
  if (quais.length !== 1 || !inteira(quais[0])) return null;
  return { i: quais[0], c: valor && Math.abs(valor - b.valor) > 0.004 ? { valor } : {} };
}
/** O pagamento de uma dívida, tirado e anotado de novo do jeito certo: as duas coisas de uma vez, e o "desfazer" devolve o de antes. */
function refazer(d: Doc, c: Correcao, hoje: string, agora: Date, /** a dívida certa, quando era de outra */ outra?: ItemDivida): Corrigido | null {
  const u = oUltimo(d, agora), b = u?.b;
  // (uma parte da parcela do mês é da conta, e não um pagamento solto)
  if (!b || b.previsto) return null;
  const cartoes = listaCartoes(d.settings), era = diaDoGasto(b), valor = c.valor ?? b.valor, dia = c.dia ?? era, dela = b.noCartao ? cartoes.find((x) => x.id === cartaoDaCompra(b, cartoes)) : undefined;
  const credito = c.jeito ? c.jeito === "credito" : Boolean(b.noCartao), forma = c.jeito === "credito" ? undefined : c.jeito ?? (b.noCartao ? undefined : b.forma), nome0 = b.conta.replace(/^Dívida: /, "");
  // só o jeito, sem cartão no meio: o dinheiro e a dívida são os mesmos
  if (!outra && !credito && !b.noCartao && c.valor == null && !c.dia && forma) return b.forma === forma ? null : { texto: `Anotei: foi no *${NOME_FORMA[forma].toLowerCase()}*. Continuam os *${money(b.valor)}* ${doNome(nome0)} *${nome0}*.`.replace("no *dinheiro*", "em *dinheiro*"), undo: ops.updateBill(d, b.id, { forma }), feito: `o jeito de pagar (${NOME_FORMA[forma].toLowerCase()}) ${doNome(nome0)} ${nome0}, ${money(b.valor)}` };
  // (a parcela inteira do mês tem os juros dentro: quem acerta é o caminho de todos, que sabe disso)
  if (b.abateu?.parcela) return null;
  const refez = tirarParaRefazer(d, u.voltas);
  // (o que voltou é o mesmo objeto do registro desfeito: mexer num não pode mexer no outro)
  Object.assign(d, structuredClone({ bills: d.bills, recurring: d.recurring, dividas: d.dividas }));
  const i = dividasDela(d, hoje).find((x) => (outra ? x.id === outra.id : x.id === b.abateu?.divida || nomeDoPagamento(x.x) === b.conta));
  if (!refez || !i || (i.conta && b.noCartao)) return null;
  const falas = d.conversa.filter((m) => m.de === "voce" && agora.getTime() - Date.parse(m.at) < HA_POUCO && falou(i.nome, tokens(m.texto))), acabou = !outra && !b.abateu && ACABOU.test(fold(falas.at(-1)?.texto ?? ""));
  // (a parcela em aberto da outra é uma conta do mês: essa ela conta de novo, com as palavras dela)
  if (outra?.conta && outra.abre <= hoje.slice(0, 7)) return null;
  const escolhido = c.jeito === "credito" ? (c.cartao ? cartoesDaPista(c.cartao, cartoes)[0]?.nome ?? c.cartao : "") : dela?.nome ?? "", feita = (m: Partial<Mudanca>): Mudanca => ({ faz: "mudar", itens: [`${i.codigo} ${i.nome}`], campo: "", para: "", vale: "", desde: "", ...m });
  const pedido: PedidoDePlano = {
    plano: { naoDeu: "", mudancas: [...(acabou ? [feita({ campo: "feito", para: "sim" }), feita({ campo: "valor", para: numero(valor) })] : [feita({ faz: "dividir", para: `${numero(valor)}${i.conta ? " a mais" : ""} pago; resto` })]), ...(credito ? [feita({ campo: "forma", para: `credito ${escolhido}`.trim() })] : [])] },
    vistos: {}, conversa: [], resto: true, semOferta: true,
    texto: `${acabou ? "quitei" : "paguei"} ${numero(valor)} ${i.conta ? "a mais " : ""}${doNome(i.nome)} ${i.nome}${credito ? ` no cartao ${escolhido}`.trimEnd() : ""}${(b.parcelas ?? 1) > 1 && credito ? ` em ${b.parcelas}x` : ""}${dia !== hoje ? ` ${dia === addDays(hoje, -1) ? "ontem" : `no dia ${Number(dia.slice(8))} de ${mesDele(dia.slice(0, 7))}`}` : ""}`,
  };
  const r = nasDividas(d, pedido, hoje), novo = d.bills.at(-1);
  if (!r.undo.length || d.esperando?.plano || !novo || novo.conta !== (outra ? nomeDoPagamento(i.x) : b.conta) || Math.abs(novo.valor - valor) > 0.004 || diaDoGasto(novo) !== dia || Boolean(novo.noCartao) !== credito) return null;
  if (forma && !credito) novo.forma = forma;
  const ddmm = (x: string) => (x === hoje ? "hoje" : x === addDays(hoje, -1) ? "ontem" : `dia ${Number(x.slice(8))}/${x.slice(5, 7)}`), como = (x: Bill) => (x.noCartao ? `no cartão${cartoes.length ? ` *${cartoes.find((y) => y.id === cartaoDaCompra(x, cartoes))?.nome ?? ""}*` : ""}` : x.forma ? `no *${NOME_FORMA[x.forma].toLowerCase()}*`.replace("no *dinheiro*", "em *dinheiro*") : "fora do cartão");
  const trocas = [...(outra ? [`era ${doNome(nome0)} *${nome0}*, agora é ${doNome(i.nome)} *${i.nome}*`] : []), ...(c.valor != null && Math.abs(c.valor - b.valor) > 0.004 ? [`era *${money(b.valor)}*, agora é *${money(valor)}*`] : []), ...(c.jeito && como(b) !== como(novo) ? [b.noCartao || novo.noCartao ? `era ${como(b)}, agora é ${como(novo)}` : `foi ${como(novo)}`] : []), ...(c.dia && dia !== era ? [`era *${ddmm(era)}*, agora é *${ddmm(dia)}*`] : [])];
  if (!trocas.length) return null;
  return { texto: `Troquei: ${trocas.join("; ")}.\n${r.texto.replace(/^Anotei: /, "")}`, undo: r.undo, refez, feito: r.feito };
}
/** Troca o pagamento que ela acabou de contar. Sem clareza de qual é, nada muda, e o app ensina o "desfazer". */
export function corrigirPagamento(d: Doc, texto: string, hoje: string, agora: Date, /** de qual pagamento ela fala, quando a pergunta já sabia */ gasto?: number): Corrigido {
  const c = lerDela(d, texto, hoje), cartoes = listaCartoes(d.settings), copia = structuredClone(d), u = oUltimo(d, agora), o = !c && u ? daOutra(d, texto, hoje, u.b) : null;
  if (o) {
    delete copia.esperando; const nome = u!.b.conta.replace(/^Dívida: /, "");
    if (o.i && refazer(copia, o.c, hoje, agora, o.i)) { delete d.esperando; return refazer(d, o.c, hoje, agora, o.i)!; }
    return { texto: `Não mudei nada: os *${money(u!.b.valor)}* estão ${doNome(nome) === "da" ? "na" : "no"} *${nome}*. Manda *desfazer* e me conta de novo, ${o.i ? "na dívida certa" : "do jeito certo"}.`, undo: [] };
  }
  if (c?.jeito === "credito" && !c.cartao && cartoes.length > 1) {
    const pergunta = "Foi em qual cartão?", opcoes = cartoes.slice(0, 3).map((x) => ({ titulo: cortar(x.nome, 20), texto: `foi no cartão ${x.nome.toLowerCase()}${c.valor != null ? ` ${numero(c.valor)}` : ""}${c.dia ? ` dia ${Number(c.dia.slice(8))}` : ""}` }));
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano: { pergunta, opcoes: opcoes.map((o) => ({ texto: o.texto, pedido: { plano: { mudancas: [], naoDeu: "" }, vistos: {}, texto: o.texto, conversa: [], corrige: true, ...(u ? { gasto: u.b.id } : {}) } })) } };
    return { texto: `Ainda não mudei nada. ${pergunta}`, undo: [], botoes: [...opcoes, ...(opcoes.length < 3 ? [{ titulo: "Deixa como está", texto: DEIXA }] : [])] };
  }
  delete copia.esperando;
  if (c && refazer(copia, c, hoje, agora)) { delete d.esperando; return refazer(d, c, hoje, agora)!; }
  // (ela anotou um café antes de tocar no cartão: "desfazer" tiraria o café. Só o jeito de pagar muda, e a dívida é a mesma)
  const b = u?.b.id === gasto ? undefined : d.bills.find((x) => x.id === gasto), cartao = c?.cartao ? cartoesDaPista(c.cartao, cartoes)[0] : undefined;
  if (b && cartao && c?.valor == null && !c?.dia && !b.noCartao && !b.previsto) { delete d.esperando; const nome = b.conta.replace(/^Dívida: /, ""); return { texto: `Troquei: era fora do cartão, agora é no cartão *${cartao.nome}*. Continuam os *${money(b.valor)}* ${doNome(nome)} *${nome}*.`, undo: ops.updateBill(d, b.id, { noCartao: true, cartaoId: cartao.id, forma: undefined }), feito: `o jeito de pagar (cartão ${cartao.nome}) ${doNome(nome)} ${nome}, ${money(b.valor)}` }; }
  // (com outra coisa por último, "manda desfazer" tiraria a outra)
  if (gasto != null && u?.b.id !== gasto) return { texto: "Não mudei nada: esse pagamento não é mais a última coisa que você me contou, e daqui eu não consigo trocar.", undo: [] };
  return { texto: `Não mudei nada: esse pagamento eu não consigo trocar direto. Manda *desfazer* e me conta de novo, do jeito certo.`, undo: [] };
}
/** O pedido que acerta o que acabou de entrar: o pagamento de uma dívida, ou um gasto comum. Null: a frase não é isso, não é claro qual, ou não dá para trocar daqui (segue o caminho de todos, que sabe acertar a parcela e a parte dela). */
export function corrigeOUltimo(d: Doc, texto: string, hoje: string, agora: Date): { pedido: PedidoDePlano; daDivida: boolean } | null {
  if (d.esperando || d.listaPendente || d.perguntaCartao) return null;
  const c = lerDela(d, texto, hoje), u = oUltimo(d, agora);
  if (!u) return null;
  const base = { vistos: {}, texto, conversa: [u.b.conta] };
  if (!c) return daOutra(d, texto, hoje, u.b) ? { daDivida: true, pedido: { ...base, plano: { mudancas: [], naoDeu: "" }, corrige: true } } : null;
  if (/^Dívida: /.test(u.b.conta)) return refazer(structuredClone(d), c, hoje, agora) || (c.jeito === "credito" && !c.cartao && listaCartoes(d.settings).length > 1) ? { daDivida: true, pedido: { ...base, plano: { mudancas: [], naoDeu: "" }, corrige: true } } : null;
  const g = gastosDela(d).find((x) => x.b.id === u.b.id);
  if (!g) return null;
  const m = (campo: string, para: string): Mudanca => ({ faz: "mudar", itens: [`${g.codigo} ${g.nome}`], campo: campo as Mudanca["campo"], para, vale: "", desde: "" });
  return { daDivida: false, pedido: { ...base, plano: { naoDeu: "", mudancas: [...(c.valor != null ? [m("valor", numero(c.valor))] : []), ...(c.jeito ? [m("forma", c.jeito === "credito" ? `credito ${c.cartao ?? ""}`.trim() : c.jeito)] : []), ...(c.dia ? [m("dia", c.dia)] : [])] } } };
}
