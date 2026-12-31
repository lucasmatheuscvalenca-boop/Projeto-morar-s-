// A dívida dentro do mês: a parcela está nas contas ou não ("Essa parcela já está nas suas contas do mês?"), e quanto sobra
// por dia pagando ela. O valor do dia sai da mesma conta do "dá pra gastar hoje?", refeita numa cópia dos dados: nunca há
// uma segunda conta, e a parcela nunca é descontada duas vezes.
import { feminino, margem, quitar, type Divida, type PagandoNoMes } from "./coordenador";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { hojeDoMes, livreDoMes } from "./diaADia";
import { computeAll, contaNoMes, ehContaDaFatura, entraSemDono, listaCartoes, valorNoMes, type MonthView } from "./finance";
import { money, r2 } from "./money";
import { apertoDoMes } from "./projecao";
import { datasetOf, ops } from "./repo";
import { acabou, antesDaParcela, contaDaParcela, mesmoNome, mesmoValor, nomeDoPagamento, parcelaNova } from "./parcelaPaga";
import type { Doc, UndoOp } from "./store";
import { fold } from "./text";

/** A parcela já sai do livre? (ela disse que sim, ou a conta está lá) */
export const parcelaNasContas = (d: Pick<Doc, "recurring">, x: Divida, mes: string): boolean => Boolean(x.nasContas) || contaDaParcela(d, x, mes) != null;

/** A parcela de que o app ainda não sabe: a da dívida que ela acabou de contar, ou a primeira da lista. */
export const parcelaSemResposta = (dividas: Divida[], id?: string): Divida | null => {
  const l = dividas.filter((x) => (x.parcela ?? 0) > 0.004 && x.saldo > 0.004 && x.nasContas === false);
  return l.find((x) => x.id === id) ?? l[0] ?? null;
};
const da = (nome: string) => (feminino(nome) ? "da" : "do");
/** "Essa parcela de R$ 400,00 já está nas suas contas do mês?", com o Sim e o Não. */
export function perguntaDaParcela(x: Divida, quantas: number): { texto: string; botoes: { titulo: string; texto: string }[] } {
  const nome = x.nome.toLowerCase();
  return {
    texto: `${quantas > 1 ? `A parcela de ${money(x.parcela!)} ${da(x.nome)} *${x.nome}*` : `Essa parcela de ${money(x.parcela!)}`} já está nas suas contas do mês?`,
    botoes: [{ titulo: "Sim", texto: `a parcela ${da(x.nome)} ${nome} já está nas contas` }, { titulo: "Não", texto: `a parcela ${da(x.nome)} ${nome} não está nas contas` }],
  };
}

const COMECA_SIM = /^(?:sim|s|ss|ja|isso|ta|esta|aham|uhum|claro)$/, SEGUE_SIM = /^(?:estao|la|anotad[oa]|contad[oa]|nas|contas|do|mes|mesmo)$/;
const dizSim = (f: string) => { const l = f.split(/[ ,]+/).filter(Boolean); return COMECA_SIM.test(l[0] ?? "") && l.every((x) => COMECA_SIM.test(x) || SEGUE_SIM.test(x)); };
const DIZ_NAO = /^(?:(?:ainda )?nao|n|nn)(?:[ ,]+(?:ta|esta|nao|ainda|anotad[oa]|nas contas(?: do mes)?|(?:pode )?(?:poe|por|coloca|colocar|anota|anotar|bota|botar)|pra mim|la|ela))*(?:[ ,]+(?:e )?(?:(?:ela )?(?:vence|cai|pago|e) )?(?:tod[oa] )?(?:no )?dia (\d{1,2}))?$/;

export type RespostaDaParcela = { divida: Divida } & ({ tem: boolean; dia: number | null } | { conta: number | null } | { adianta: { mes: string; valor: number } } | { mesma: true });
/** A resposta dela à pergunta da parcela. O botão diz de qual dívida é, e vale mesmo depois de outra conversa. */
export function lerRespostaDaParcela(texto: string, d: Pick<Doc, "dividas" | "esperando" | "conversa" | "recurring">, agora: Date): RespostaDaParcela | null {
  const dividas = d.dividas ?? [], f = fold(texto).replace(/\s+/g, " ").replace(/[.!?]+$/, "").trim();
  if (!dividas.length || f.length > 90) return null;
  const botao = f.match(/^a parcela d[aeo] (.+?) (ja|nao) esta nas contas(?: do mes)?(?:,? (?:e )?(?:vence )?dia (\d{1,2}))?$/);
  if (botao) {
    const divida = dividas.find((x) => fold(x.nome) === botao[1]) ?? dividas.find((x) => mesmoNome(x.nome, botao[1]));
    return divida ? { divida, tem: botao[2] === "ja", dia: diaDe(botao[3]) } : null;
  }
  // o botão de "Qual destas é a parcela?" e o "É a mesma": valem mesmo depois de outra conversa
  const e = f.match(/^a parcela d[aeo] (.+?) (?:e (a mesma)|e a conta (.+)|nao e nenhuma delas)$/), deQual = e ? dividas.find((x) => fold(x.nome) === e[1]) ?? null : null;
  if (e && deQual) {
    if (e[2]) return { divida: deQual, mesma: true };
    const r = e[3] ? d.recurring.find((y) => fold(y.conta).trim() === e[3]) : null;
    return !e[3] ? { divida: deQual, conta: null } : r ? { divida: deQual, conta: r.id } : null;
  }
  return respostaEscrita(f, d, agora);
}
/** A pergunta foi a última coisa que o app disse? Um assunto novo no meio encerra a pergunta: o "sim" de depois já não é dela. */
export const perguntouAgora = (d: Pick<Doc, "conversa">, pergunta: RegExp): RegExpMatchArray | null => d.conversa.filter((m) => m.de === "banqueiro").at(-1)?.texto.match(pergunta) ?? null;
/** As três perguntas da parcela, do jeito que saem na conversa. */
const PERGUNTAS = { tem: /já está nas suas contas do mês\?/, qual: /Qual destas é a parcela\?/, adianta: /já está paga\. Essa é a de / };
export const parcelaPerguntadaAgora = (d: Pick<Doc, "conversa" | "esperando">): boolean => perguntouAgora(d, PERGUNTAS[d.esperando?.adianta ? "adianta" : d.esperando?.qual ? "qual" : "tem"]) != null;
/** A resposta escrita, se a pergunta foi a última coisa dita. */
function respostaEscrita(f: string, d: Pick<Doc, "dividas" | "esperando" | "conversa" | "recurring">, agora: Date): RespostaDaParcela | null {
  const dividas = d.dividas ?? [];
  const e = d.esperando, em = Date.parse(e?.em ?? ""), divida = e?.divida ? dividas.find((x) => x.id === e.divida) : null;
  if (!divida || agora.getTime() - em > 20 * 3600_000 || !parcelaPerguntadaAgora(d)) return null;
  if (e!.adianta) {
    const mes = monthName(e!.adianta.mes).split(" ")[0], soMes = f.match(new RegExp(`^(?:(?:sim|isso|e|eh|essa|ja|foi)[ ,]+)*(?:a )?(?:(?:parcela )?(?:de|do mes de) )?(${MESES})$`))?.[1];
    if (dizSim(f) || (soMes && soMes === fold(mes))) return { divida, adianta: e!.adianta };
    return /^(?:nao[ ,]*)?(?:(?:e|eh|foi) )?(?:a |o )?(?:mesm[ao]|mesma coisa|repeti|repetid[ao])(?: (?:parcela|pagamento|de antes))?$/.test(f) || /^(?:nao|n|nn)(?:[ ,]+(?:nao|e|eh|essa|foi))*$/.test(f) ? { divida, mesma: true } : null;
  }
  if (e!.qual) {
    if (/^(?:nao[ ,]*)?(?:(?:e|eh) )?(?:nenhuma?(?: (?:delas|dessas|destas))?|nao sei|outra|nao)$/.test(f)) return { divida, conta: null };
    const dito = f.replace(/^(?:(?:e|eh|sim|acho que|foi)[ ,]+)*(?:(?:a|o) )?(?:(?:conta|numero) )?(?:d[aeo] )?/, "").trim(), contas = e!.qual.map((id) => d.recurring.find((r) => r.id === id)).filter((r) => r != null);
    const achou = /^[1-9]$/.test(dito) ? [contas[Number(dito) - 1]].filter((r) => r != null) : dito.length >= 3 ? contas.filter((r) => fold(r.conta).includes(dito)) : [];
    return achou.length === 1 ? { divida, conta: achou[0].id } : contas.length === 1 && dizSim(f) ? { divida, conta: contas[0].id } : null;
  }
  const nao = f.match(DIZ_NAO);
  return nao ? { divida, tem: false, dia: diaDe(nao[1]) } : dizSim(f) ? { divida, tem: true, dia: null } : null;
}
const diaDe = (n?: string) => (n && Number(n) >= 1 && Number(n) <= 31 ? Number(n) : null);

/** "Não está": a parcela vira conta do mês até a dívida acabar. Se a deste mês já foi anotada, começa no mês que vem. */
export function porNasContas(d: Doc, x: Divida, dia: number | null, hoje: string): UndoOp[] {
  const mes = monthKeyOf(hoje), alvo = d.dividas?.find((y) => y.id === x.id), parcela = x.parcela ?? 0;
  if (!alvo || parcela <= 0.004 || contaDaParcela(d, alvo, mes)) return [];
  const jaFoi = d.bills.some((b) => b.month === mes && !b.noCartao && mesmoNome(b.conta, x.nome) && mesmoValor(b.valor, parcela));
  const vezes = quitar(x.saldo, x.juros, parcela)?.meses ?? null;
  // o nome de um cartão seria lido como a fatura dele, e outra conta com o mesmo nome ficaria no lugar desta
  const semCartao = ehContaDaFatura(x.nome, listaCartoes(d.settings)) ? x.nome.replace(/(?:fatura|cart[aã]o)(?: de cr[eé]dito)?(?: d[aoe]s?)?/gi, " ").replace(/\s+/g, " ").trim() || "dívida" : x.nome;
  const outra = semCartao !== x.nome || d.recurring.some((r) => !acabou(r, mes) && fold(r.conta) === fold(x.nome));
  // a lista é nova: a de antes está guardada no Desfazer
  const era: UndoOp = { op: "setDividas", value: d.dividas!, pagas: d.dividasPagas ?? [] };
  const { id, undo } = ops.addRecurring(d, { conta: outra ? `Parcela: ${semCartao}` : x.nome, valor: parcela, inicio: `${jaFoi ? addMonths(mes, 1) : mes}-01`, parcelas: vezes, tipo: vezes ? "Parcela" : "Fixa", dia, categoria: null });
  d.dividas = d.dividas!.map((y) => (y.id === alvo.id ? { ...y, conta: id } : y));
  return [era, ...undo];
}

/**
 * O pagamento da dívida dá baixa na parcela deste mês, no lugar de entrar como outro gasto (saía duas vezes do livre).
 * Null: a parcela não está nas contas deste mês, ou já foi paga.
 */
export function pagarParcela(d: Doc, x: Divida, valor: number, hoje: string, origem: string, mes = monthKeyOf(hoje)): UndoOp[] | null {
  const r = contaDaParcela(d, x, mes);
  if (!r || !contaNoMes(r, mes) || d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago)) return null;
  const era = valorNoMes(r, mes), resta = r2(era - valor), undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...r, ...(r.valoresMes ? { valoresMes: { ...r.valoresMes } } : {}) } }];
  if (resta > era * 0.05) {
    // só uma parte: ela sai, e o resto da parcela continua a pagar
    r.valoresMes = { ...r.valoresMes, [mes]: resta };
    return [...undo, ...ops.addBill(d, { month: mes, conta: nomeDoPagamento(x), valor, dia: Number(hoje.slice(8, 10)), pago: true, tipo: "Fixa", previsto: true, origem, abateu: { divida: x.id, valor } })];
  }
  if (Math.abs(resta) > 0.004) r.valoresMes = { ...r.valoresMes, [mes]: valor };
  return [...undo, ...ops.setRecurringPaid(d, r.id, mes, true)];
}

/** Como a dívida ficou depois de a parcela ser paga. `antes`: a lista de antes. "": nenhuma andou. */
export function comoFicaADivida(antes: Divida[] | undefined, d: Pick<Doc, "dividas" | "bills" | "actions" | "recurring">, soEla = false): string {
  const x = (antes ?? []).find((y) => { const z = d.dividas?.find((w) => w.id === y.id); return !z || z.saldo !== y.saldo || parcelaNova(y, z); }), agora = x && d.dividas?.find((z) => z.id === x.id);
  if (!x) return "";
  if (!agora) return `Era a última: ${soEla ? "essa dívida" : `a dívida *${x.nome}*`} acabou, e a parcela sai das contas daqui para a frente.`;
  const era = antesDaParcela(d, x, agora), juros = r2(era * x.juros), faltam = `${soEla ? "Faltam" : `Dívida *${x.nome}*: faltam`} *${money(agora.saldo)}*`;
  return agora.saldo > era ? `${faltam}: os juros do mês (${money(juros)}) foram maiores que a parcela.` : `${faltam}${juros >= 0.01 ? ` (${money(juros)} da parcela foram juros)` : ""}.`;
}

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
/**
 * "paguei o empréstimo", "paguei a parcela", "empréstimo 400", "paguei a parcela de janeiro do empréstimo": o pagamento da
 * parcela, com ou sem o valor. `nome` null: não disse de qual dívida. Null: é outra coisa ("o empréstimo do João", "a fatura").
 */
export function lerPagouParcela(texto: string, dividas: readonly Divida[], hoje: string): { divida: Divida | null; mes: string | null; valor: number | null } | null {
  let f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (!dividas.length || f.length > 90 || f.includes("?")) return null;
  const pagou = /^(?:(?:ja|eu|hoje|acabei de|oi|ola|entao)[ ,]+)*(?:paguei|adiantei)\b/.test(f);
  f = f.replace(/^(?:(?:ja|eu|hoje|acabei de|oi|ola|entao)[ ,]+)*(?:paguei|adiantei)\s+/, "").replace(/\s+(?:hoje|agora|ja|adiantad[oa])$/, "").replace(/\s+(?:d?n?(?:este|esse)|do) mes$/, "");
  let valor: number | null = null, mes: string | null = null;
  f = f.replace(/(?:^|\s+)(?:de |no valor de )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?(?=$| )/, (_t, v: string) => { valor = Number(v.replace(/\.(?=\d{3})/g, "").replace(",", ".")); return " "; }).replace(/\s+/g, " ").trim();
  if (/\d/.test(f)) return null;
  f = f.replace(new RegExp(` (?:de|do mes de) (${MESES})(?=$| )`), (_t, nome: string) => {
    const n = MESES.split("|").indexOf(nome) + 1, [a, m] = hoje.split("-").map(Number);
    // o mês mais perto: "de janeiro" em dezembro é o que vem, "de dezembro" em janeiro é o que passou
    const ano = n - m > 6 ? a - 1 : m - n > 6 ? a + 1 : a;
    mes = `${ano}-${String(n).padStart(2, "0")}`;
    return "";
  }).trim();
  const p = f.match(/^(?:(?:a|minha|essa|uma) )?(?:parcela|prestacao)(?: (?:da|de|do) (?:(?:minha |a )?divida(?: (?:da|de|do))? ?)?(.*))?$/);
  if (p ? !pagou : !pagou && valor == null) return null;
  // "paguei 400 da dívida do cartão": com o valor, é um pagamento dela. Sem ele, pode ser a dívida toda
  const dela = !p && valor != null ? f.match(/^(?:d?a )?(?:minha )?divida (?:da|de|do) (.+)$/) : null;
  const nome = (p ? p[1] ?? "" : dela ? dela[1] : f.replace(/^(?:d?[oa]|meu|minha) /, "")).trim();
  // "paguei o cartão" é a fatura: a dívida do cartão, só quando ela diz "parcela" ou "dívida"
  if (!p && !dela && (nome.length < 3 || /\b(?:fatura|cartao|credito|divida|dividas)\b/.test(nome))) return null;
  if (!nome) return { divida: null, mes, valor };
  const certa = dividas.find((x) => fold(x.nome) === nome) ?? (nome.length >= 4 ? dividas.filter((x) => ` ${fold(x.nome)} `.includes(` ${nome} `)) : []);
  const x = Array.isArray(certa) ? (certa.length === 1 ? certa[0] : null) : certa;
  // sem o "paguei", só o valor da parcela mesmo: "empréstimo 50" é outro gasto
  return x && (pagou || (valor != null && mesmoValor(valor, x.parcela ?? 0))) ? { divida: x, mes, valor } : null;
}

/** Quem cai no dia em que o próximo dinheiro entra: "até o salário (dia 5)" e "depois do salário (dia 5)". */
function ateQuando(m: MonthView, entra: number | null, semData: boolean, proximoMes: boolean): { ate: string; depois: string } {
  if (entra == null) return { ate: "até o fim do mês", depois: "" };
  if (semData) return { ate: "até o próximo dinheiro cair", depois: "quando o próximo dinheiro cair" };
  const salario = m.incomes.some((i) => i.dia === entra && (proximoMes || i.falta > 0.004) && /^salario\b/.test(fold(i.descricao)));
  return { ate: `${salario ? "até o salário" : "até o dinheiro cair"} (dia ${entra})`, depois: `${salario ? "depois do salário" : "quando o dinheiro cair"} (dia ${entra})` };
}

/**
 * Quanto sobra por dia pagando a dívida neste mês, com `extra` a mais. Se o extra não cabe, vale o que cabe: o dia nunca
 * fica abaixo da folga que o plano já deixa nos outros meses.
 */
export function pagandoNoMes(d: Doc, hoje: string, extra: number): PagandoNoMes | null {
  const mes = monthKeyOf(hoje);
  const conta = (mais: number) => {
    const x = structuredClone(d);
    // sem dia, como a parcela: é do mês inteiro, e não some com o dinheiro que está na conta até o salário
    if (mais > 0.004) ops.addBill(x, { month: mes, conta: "Extra da dívida", valor: mais, dia: null, pago: false });
    const c = computeAll(datasetOf(x), hoje), m = c.overview.atual ?? c.months.find((v) => v.key === mes);
    if (!m) return null;
    const aperto = apertoDoMes(c, m, x, hoje), h = hojeDoMes(m, hoje, undefined, aperto);
    return { m, h, aperto, livre: livreDoMes(m).livre };
  };
  const so = conta(0);
  if (!so || so.m.ganhos <= 0.004) return null;
  const folga = margem({ renda: entraSemDono(so.m) }) / 30;
  const cabe = Math.max(0, Math.min(so.livre - folga * so.h.dias, so.aperto?.proximoMes ? so.aperto.disponivel - folga * so.aperto.dias : Infinity));
  const usa = cabe >= extra - 0.004 ? extra : Math.floor(cabe / 50) * 50;
  const com = usa > 0.004 ? conta(usa) ?? so : so;
  const texto = (x: typeof so) => ateQuando(x.m, x.h.entra, Boolean(x.aperto?.semData), Boolean(x.aperto?.proximoMes));
  return {
    extra: r2(usa), porDia: com.h.porDia, so: so.h.porDia, ate: texto(com).ate, livre: so.livre,
    // o dia já é apertado pelo que está na conta: o extra sai do próximo dinheiro, e até lá nada muda
    ...(usa > 0.004 && so.h.entra != null && Math.abs(com.h.porDia - so.h.porDia) < 0.005 ? { depois: texto(so).depois } : {}),
  };
}

const NUM = String.raw`(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(\s*mil\b)?(?:\s*reais)?`;
const NA_DIVIDA = String.raw`(?:\s+(?:n[ao]s?|d[ao]s?|pr[ao]|para\s+[ao])\s+(?:minhas?\s+|meu\s+)?([a-z][a-z ]{2,38}?))?`;
const POR_MES = String.raw`(?:\s+(?:por|todo|ao|cada)\s+mes)?`;
const MAIS = new RegExp(String.raw`\b(?:pag(?:ar|asse|ando)|p(?:or|user|usesse|ondo)|coloc(?:ar|asse|ando)|bot(?:ar|asse|ando)|adiant(?:ar|asse|ando)|der|desse|dando)\s+(?:(mais)\s+)?${NUM}${POR_MES}(\s+(?:a\s+mais|de\s+extra|extra))?${POR_MES}${NA_DIVIDA}$`);
/** "quanto sobra por dia pagando isso?" (extra null) e "e se eu pagar 300 a mais?", de quem tem dívida anotada. */
export function lerPagandoMais(texto: string, dividas: readonly Divida[]): { extra: number | null } | null {
  if (!dividas.length) return null;
  const f = fold(texto).replace(/[?!.,;]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  if (f.length > 110) return null;
  const SOBRA = String.raw`(?:(?:e|entao|mas|ai) )*quanto (?:e que )?(?:me |vai |ainda )*(?:sobra|sobraria|sobrar|fica|ficaria|resta|restaria)(?: (?:pra|para) (?:mim|gastar|viver|eu gastar))?(?: por dia| no dia| ao dia)?`;
  const antes = f.match(new RegExp(`^${SOBRA} (?:se |caso |pagando|pondo|colocando)`)), depois = f.match(new RegExp(` ${SOBRA}$`));
  const meio = (depois ? f.slice(0, depois.index) : f).replace(new RegExp(`^${SOBRA} (?=se |caso |pagando|pondo|colocando)`), "");
  const falaDela = (n?: string) => !n || /^(?:dividas?|plano)$/.test(n) || dividas.some((x) => mesmoNome(x.nome, n.replace(/^dividas? (?:d[aoe] )?/, "")));
  const m = meio.match(MAIS);
  if (m && (m[1] || m[4]) && falaDela(m[5]) && (antes || depois || /^(?:(?:e|mas|entao) )*(?:se |caso |da (?:pra|para) |posso |consigo |pagando|pondo|colocando)/.test(meio) || /\?\s*$/.test(texto))) {
    const v = Number(m[2].replace(/\./g, "").replace(",", ".")) * (m[3] ? 1000 : 1);
    return v >= 1 ? { extra: v } : null;
  }
  if (!(antes || depois) || /\d/.test(f) || !/\b(?:por|no|ao) dia\b/.test(f)) return null;
  const isso = meio.match(/^(?:(?:e|mas|entao) )*(?:se (?:eu )?pagar|pagando) (?:isso(?: tudo)?|assim|tudo isso|ess[ea]s? (?:parcelas?|dividas?|plano)|(?:(?:a|as|o|minha|minhas|meu) )?(.{3,40}))$/);
  return isso && falaDela(isso[1]?.replace(/^parcelas?(?: d[aeo]s?)?\s*/, "") || undefined) ? { extra: null } : null;
}

/** O extra de que acabaram de falar ("Com R$ 300,00 a mais por mês…"), para o "isso" da pergunta. */
export function extraDaConversa(conversa: Doc["conversa"]): number | null {
  for (const m of [...conversa].slice(-6).reverse()) {
    const x = m.de === "banqueiro" ? m.texto.match(/\bCom R\$\s?([\d.]+(?:,\d{2})?) a mais por mês/) : null;
    if (x) return Number(x[1].replace(/\./g, "").replace(",", "."));
  }
  return null;
}
