// O que a conversa faz com as contas além do "paguei a luz": o mês dito ("paguei o aluguel de janeiro"), a pergunta
// ("já paguei a luz?", "quando vence a internet?"), o "não paguei", a conta que veio com outro valor ("a luz veio 210"),
// duas contas numa frase ("paguei a luz e a internet") e o último lançamento, para "o certo é 32".
import { comoVoltouADivida } from "./pagamentoRefeito";
import { addMonths, isoDate, daysInMonth, diaLocal, monthKeyOf, monthName, parseISO, addDays } from "./dates";
import type { ContaNaAgenda } from "./agendaDoMes";
import { type ContaAberta, aindaCombinada, contasAbertasDoMes, marcaContas, mesesDeAntes, mesesQueContam, refDeQuemMarca, venceEm } from "./contasAbertas";
import { antesTexto, linhaDaConta } from "./compromissos";
import { chaveFaturaPaga, computeAll, contaNoMes, passaAdiante, valorNoMes, type Computed, type MonthView } from "./finance";
import { naoFoiPaga } from "./jaNoSaldo";
import { perguntadas } from "./saldo";
import { money, r2 } from "./money";
import { lerDiaNovo, mesMaisProximo, parseMessage, type Intent } from "./parser";
import { datasetOf, ops } from "./repo";
import type { Doc, UndoOp } from "./store";
import { osDias } from "./contasIguais";
import { bestMatch, fold, sobraDoNome } from "./text";
import { cobrancaAParte, eOutraConta, nomeDito, perguntaQualConta } from "./mesmaConta";
import { jaSaiuDela, NAO_FOI_PAGA } from "./parteDaConta";
import { parcelaCorrigida } from "./parcelaPaga";

const nomeDoMes = (k: string) => monthName(k).toLowerCase();
const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const MES_DITO = new RegExp(`(?:^|\\s+)(?:(?:d[eo]|em|n?o|do mes de|no mes de|pra|para)\\s+)?(?:mes passado|mes que vem|proximo mes|(?:${MESES})(?:\\s+(?:de\\s+|do\\s+)?(?:20\\d\\d|ano passado))?)\\s*$`);

/** "aluguel de janeiro" → janeiro (o mais perto de hoje) e "aluguel". Sem mês no fim do nome, null. */
export function mesDito(nome: string, today: string): { key: string; nome: string } | null {
  const f = fold(nome);
  const m = f.match(MES_DITO);
  if (!m || m.index == null) return null;
  const resto = nome.slice(0, m.index).trim();
  const key = mesMaisProximo(m[0], today);
  return resto && key ? { key, nome: resto } : null;
}

/** "paguei sim", "eu já paguei", "paguei ela": o que vem no lugar do nome não é nome de conta nem de gasto. */
const SEM_NOME = /^(?:sim|eu|ja|ela|ele|essa|esse|isso)(?: (?:sim|ja))?$/;
export const semNomeDeConta = (nome: string, d: Pick<Doc, "recurring">): boolean => SEM_NOME.test(fold(nome).trim()) && !d.recurring.some((r) => fold(r.conta).trim() === fold(nome).trim());
const PAGUEI_SIM = /^((?:(?:sim|ja|eu|isso|hoje|ontem|anteontem|agora)[ ,]+){0,4})(?:paguei|acabei de pagar)((?:[ ,]+(?:sim|ja|ela|ele|essa|esse|isso)){0,3})((?:[ ,]+(?:hoje|ontem|anteontem|agora|(?:no )?dia \d{1,2}|(?:no|em|com o|pelo) (?:pix|dinheiro|debito|boleto|cartao|credito)|foi|foram|deu|(?:r\$ ?)?\d[\d.,]*(?: reais)?)){0,6})$/;
/** Só quando a frase fala da conta que ficou em aberto. "Se foi outra vez, mande *paguei mais 50 de luz*" não é: seria pagar em dobro. */
const DISSE_COMO = /(\bquando pagar,|\bse j[aá] pagou,|\bj[aá] pagou\?) mande:? (?:\*paguei ([^*\n]{2,60})\*|paguei (?!e o nome)([^*;\n]{2,60}?)(?=[;\n]|\.(?:\s|$)|$))/gi;
type Aberta = Pick<ContaAberta, "nome" | "mes" | "data" | "previsto">;
/** A conta que o app disse ainda não venceu, e outra vence hoje ou já venceu: "já paguei" pode ser da outra. */
function podeSerOutra(citada: string, /** o mês que o app disse dela */ mes: string | null, abertas: Aberta[], today: string): boolean {
  const nome = fold(citada).trim(), eEla = (a: Aberta) => (/\bfatura\b/.test(nome) ? /^fatura\b/.test(fold(a.nome)) : fold(a.nome).trim() === nome), venceu = (a: Aberta) => a.data != null && a.data <= today;
  return !(mes && mes < monthKeyOf(today)) && abertas.some((a) => !a.previsto && !eEla(a) && venceu(a)) && !abertas.some((a) => eEla(a) && (!mes || a.mes === mes) && (a.data == null || venceu(a)));
}
/**
 * "Paguei sim ontem", logo depois de "Quando pagar, mande *paguei condomínio*": é o condomínio, com o dia, o jeito e o valor que ela
 * disse. Duas contas na última resposta, ou nenhuma: o app pergunta qual. Null: é outra coisa, ou um "paguei" sozinho sem conta antes.
 */
export function pagueiSim(texto: string, d: Pick<Doc, "conversa" | "recurring">, today: string, /** o que está em aberto */ abertas: Aberta[] = [], agora = new Date()): Intent[] | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!\s]+$/, "").trim(), m = f.length <= 70 ? f.match(PAGUEI_SIM) : null;
  if (!m) return null;
  const sim = /\b(?:sim|ja|isso)\b/.test(m[1]) || Boolean(m[2]), fim = d.conversa.filter((x) => x.de === "banqueiro").at(-1), ult = fim?.texto ?? "";
  // (só a fala de hoje, ou de até 3 horas atrás, quando passou da meia-noite: depois disso ela pode estar respondendo ao aviso do celular, que não fica na conversa)
  const velha = Boolean(fim) && diaLocal(fim!.at ?? "") !== today && !(agora.getTime() - Date.parse(fim!.at) <= 3 * 3600_000);
  // "paguei 380" não diz que é dela: segue o caminho de sempre
  if (/\d/.test(m[3].replace(/\bdia \d+/, "")) && !sim) return null;
  // ("A de novembro também está em aberto. Já pagou? Mande: *paguei…*", depois de dar baixa: só o "sim" responde. Um "paguei ontem" fala da que ela acabou de contar)
  const citadas = [...new Set([...ult.matchAll(DISSE_COMO)].filter((x) => sim || !x[1].endsWith("?")).map((x) => (x[2] ?? x[3]).trim().toLowerCase()))];
  if (!citadas.length && !m[2]) return null;
  // "*Condomínio* de dezembro fica para 20/12": é o de dezembro, mesmo com o de novembro em aberto
  const [citada] = citadas, so = citadas.length === 1, dele = so ? mesDito(citada, today) : null, falou = so && !dele ? fold(ult).match(new RegExp(`(?<![a-z0-9])${fold(citada).replace(/[^a-z0-9 ]/g, "\\$&")}\\*? de (${MESES})\\b`))?.[1] : null, mesDela = dele?.key ?? (falou ? mesMaisProximo(falou, today) : null);
  const nomes = velha || (so && podeSerOutra(dele?.nome ?? citada, mesDela, abertas, today)) ? [] : citadas, [nome] = nomes;
  // o resto da frase é lido com um nome qualquer, e o dela entra depois: "curso 2" e "dr. silva" se perdiam na leitura
  const fatura = nomes.length === 1 && /\bfatura\b/.test(nome), resto = `${m[3].replace(/,(?!\d)/g, " ").replace(/\b(?:foi|foram|deu)\b/, "")} ${m[1].match(/\b(?:ontem|anteontem)\b/)?.[0] ?? ""}`;
  const lido = parseMessage(`paguei ${fatura ? nome : "luz"}${resto}`.replace(/\s+/g, " ").trim(), today);
  if (fatura) return lido;
  const descricao = nomes.length === 1 ? (dele?.nome ?? nome) : "Sim";
  // (a de toda semana segue sem o mês: "paguei a faxina" é uma semana, e não as quatro)
  const semanal = d.recurring.some((r) => r.semana != null && fold(r.conta).trim() === fold(descricao).trim()), mes = nomes.length === 1 && (dele || !semanal) ? mesDela : null;
  return lido.map((i) => (i.kind === "pagar" ? { ...i, descricao, ...(mes ? { mesDito: mes } : {}), ...(i.noCartao ? { noCartao: { ...i.noCartao, descricao } } : {}) } : i));
}

const MES_NA_FRASE = new RegExp(`(?:\\bd[eo] )?\\b(?:mes passado|mes que vem|proximo mes|(?:${MESES})(?: (?:de |do )?(?:20\\d\\d|ano passado))?)\\b`, "g");
/** entre a conta e o mês dela: "paguei 180 da luz no pix de janeiro" */
const LIGA = new Set("a o as os e de do da dos das no na conta contas boleto parcela mensalidade valor pix debito dinheiro credito reais real rs r minha meu tambem ja".split(" "));
/** o mês é de outra coisa: "a luz com o salário de janeiro", "a luz dia 5 de janeiro", "a luz e recebi o de janeiro" */
const DE_OUTRA_COISA = /\b(?:com|dia|em|hoje|ontem|mas|quando|que|salario|comissao|ganhei|caiu|entrou|veio|sobrou|gastei|comprei|guardei|receb\w+|venc\w+)\b|[.;:!?()\n]/;
/**
 * "Paguei a luz de janeiro": quem leu devolve só "Luz", e o mês dito se perdia (a conta deste mês ficava paga no lugar). Só vale
 * o mês que está colado no nome da conta, ou no fim da lista de contas ("a luz e a internet de janeiro").
 */
export function comOMesDito(intents: Intent[], texto: string, today: string): Intent[] {
  const f = fold(texto), meses = [...f.matchAll(MES_NA_FRASE)], contas = intents.filter((i): i is Extract<Intent, { kind: "pagar" }> => i.kind === "pagar");
  if (!meses.length || !contas.length) return intents;
  const nomes = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !LIGA.has(p));
  const todos = new Set(contas.flatMap((i) => nomes(i.descricao)));
  return intents.map((i) => {
    if (i.kind !== "pagar" || i.mesCerto || i.daCompra != null || !i.descricao || new RegExp(MES_NA_FRASE).test(fold(i.descricao))) return i;
    const meu = nomes(i.descricao);
    for (const m of meses) {
      const antes = f.slice(0, m.index);
      // "paguei a net de janeiro", e a conta se chama Internet: com uma só, vale o que vem depois do "paguei"
      const fim = Math.max(-1, ...meu.map((p) => { const k = antes.lastIndexOf(p); return k < 0 ? -1 : k + p.length; }), ...(contas.length === 1 ? [...antes.matchAll(/\b(?:pag\w+|quitei|adiantei)\b/g)].map((x) => x.index + x[0].length) : []));
      const meio = fim < 0 ? "" : antes.slice(fim);
      if (fim < 0 || DE_OUTRA_COISA.test(meio) || (/(?<!r\$ ?)\b\d{1,2} $/.test(antes) && !(/\d$/.test(i.descricao.trim()) && antes.trimEnd().endsWith(fold(i.descricao).trim())))) continue; // "Curso 2 de janeiro": o 2 é do nome
      const sobra = meio.split(/[^a-z0-9]+/).filter((p) => p && !LIGA.has(p) && !/^\d+$/.test(p) && !todos.has(p));
      const mes = sobra.length > (contas.length === 1 && !/,|\be\b/.test(meio) ? 2 : 0) ? null : mesMaisProximo(m[0], today);
      if (mes) return { ...i, mesDito: mes };
    }
    return i;
  });
}

export interface ContaAchada {
  nome: string;
  /** o que falta pagar (na aberta) ou o que foi pago */
  valor: number;
  pago: boolean;
  dia: number | null;
  /** o dia que ela disse, em outro mês */
  vence?: string;
  mes: string;
  rec?: MonthView["recorrentes"][number];
  bill?: MonthView["avulsas"][number];
}

function contasDe(m: MonthView): ContaAchada[] {
  return [
    ...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.noCartao ?? r.valor, pago: r.pago, dia: r.recurring.dia ?? null, ...(r.vence ? { vence: r.vence } : {}), mes: m.key, rec: r })),
    ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.pago ? b.valor : r2(b.valor - (b.pagoParcial ?? 0)), pago: b.pago, dia: b.dia ?? null, ...(b.vence ? { vence: b.vence } : {}), mes: m.key, bill: b })),
  ];
}

/** A conta com esse nome no mês: a fixa e a que está em aberto valem mais que um gasto já pago com o mesmo nome. */
export function acharConta(m: MonthView | undefined, nome: string): ContaAchada | null {
  if (!m) return null;
  const f = fold(nome);
  if (/\b(faturas?|cartao|cartoes)\b/.test(f)) {
    const faturas = contasDe(m).filter((x) => x.bill?.fatura);
    const pista = f.replace(/\b(faturas?|cartao|cartoes|credito|do|da|de|dos|das|meu|minha|o|a)\b/g, " ").trim();
    const f0 = pista ? bestMatch(pista, faturas, (x) => x.nome) : (faturas.find((x) => !x.pago) ?? faturas[0]);
    if (f0) return f0;
  }
  const todas = contasDe(m), doDia = f.trim().match(/^(.+) do dia (\d{1,2})$/), dela = doDia && todas.filter((x) => x.dia === Number(doDia[2]) && fold(x.nome).trim() === doDia[1]);
  // "a diarista do dia 22", com outra do dia 8
  if (dela?.length) return dela.find((x) => !x.pago) ?? dela[0];
  return (
    // o nome inteiro vale mais que um pedaço: "Seguro do carro" não é a conta fixa Carro. (Com duas iguais, a que vence primeiro)
    todas.filter((x) => !x.pago && fold(x.nome).trim() === f.trim()).sort((a, b) => Number(Boolean(b.rec)) - Number(Boolean(a.rec)) || (a.dia ?? 32) - (b.dia ?? 32))[0] ??
    bestMatch(nome, todas.filter((x) => x.rec || x.bill?.fatura), (x) => x.nome) ??
    bestMatch(nome, todas.filter((x) => x.bill && !x.pago), (x) => x.nome) ??
    bestMatch(nome, [...todas].reverse().filter((x) => x.bill && x.pago), (x) => x.nome)
  );
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "vence dia 10", "venceu dia 10", "vence hoje" */
function vencimento(x: ContaAchada, today: string): string {
  if (x.vence) return `, fica para ${ddmm(x.vence)}`;
  if (!x.dia) return "";
  const { y, m } = parseISO(`${x.mes}-01`);
  const data = isoDate(y, m, Math.min(x.dia, daysInMonth(y, m)));
  return data === today ? ", vence hoje" : data < today ? `, venceu dia ${x.dia}` : `, vence dia ${x.dia}`;
}

const semConta = (nome: string, m: MonthView, contas: (m: MonthView) => string) => `Não achei “${nome}” nas suas contas de ${nomeDoMes(m.key)}.\n\n${contas(m)}`;

/** "já paguei a luz?", "quando vence a internet?", "não paguei a luz", "paguei metade da luz". */
export function respostaDaConta(it: Extract<Intent, { kind: "contaStatus"; tipo: "pergunta" | "naoPaguei" | "parte" }>, d: Doc, c: Computed, cur: MonthView, today: string, contasTexto: (m: MonthView) => string): { line: string; undo: UndoOp[]; month: string; quieto?: string } | string {
  const dito = mesDito(it.conta, today);
  const nome = dito?.nome ?? it.conta;
  const m = (dito && c.months.find((v) => v.key === dito.key)) || cur;
  const achada = acharConta(m, nome);
  // (a que ficou em aberto há mais tempo; sem nenhuma, a do mês passado)
  const passados = dito ? [] : c.months.filter((v) => v.key < m.key), contam = mesesQueContam(c, today), passada = acharConta(passados.find((v) => contam.has(v.key) && acharConta(v, nome)?.pago === false) ?? passados.at(-1), nome);
  const vencida = passada && !passada.pago ? passada : null;
  if (it.tipo === "pergunta") {
    const x = achada ?? passada;
    if (!x) return semConta(nome, m, contasTexto);
    if (!x.pago) {
      // (com a de dezembro combinada para o dia 5, "paguei aluguel" é a de dezembro: aqui se fala da de janeiro, e a frase diz o mês)
      const tambem = vencida && vencida !== x ? `\nA de ${nomeDoMes(vencida.mes)} também está em aberto.` : "";
      return `*${x.nome}* de ${nomeDoMes(x.mes)}: ainda *em aberto*, ${money(x.valor)}${vencimento(x, today)}.${tambem}\nQuando pagar, mande *paguei ${x.nome.toLowerCase()}${tambem && vencida?.vence ? ` de ${nomeDoMes(x.mes)}` : ""}*.`;
    }
    const seguinte = addMonths(x.mes, 1);
    const volta = x.rec && contaNoMes(x.rec.recurring, seguinte);
    return `*${x.nome}* de ${nomeDoMes(x.mes)}: *paga*, ${money(x.valor)}.${volta ? ` A próxima é em ${nomeDoMes(seguinte)}${x.dia ? `, dia ${x.dia}` : ""}.` : ""}${vencida ? `\nA de ${nomeDoMes(vencida.mes)} ainda está em aberto (${money(vencida.valor)}).` : ""}`;
  }
  // "não paguei a internet", em 1/1, com a de dezembro em aberto e a de janeiro só no dia 20: é a de dezembro
  const aindaVence = Boolean(achada && vencida && contam.has(vencida.mes) && achada.mes === monthKeyOf(today) && (achada.dia ?? 99) > parseISO(today).d);
  const x = achada && !achada.pago && !aindaVence && !aindaCombinada(vencida?.vence, today, venceEm(achada.mes, achada.dia, achada.vence)) ? achada : (vencida ?? achada);
  if (!x) return `Não tenho “${nome}” nas contas de ${nomeDoMes(m.key)}. Se é uma conta para pagar, mande com o valor e o dia, por exemplo: *${nome.toLowerCase()} 180 vence dia 28*.`;
  if (it.tipo === "parte") {
    if (x.bill?.fatura) return `Quanto você pagou da fatura? Mande com o valor, por exemplo: *paguei 300 da fatura*.`;
    if (x.pago) return `*${x.nome}* de ${nomeDoMes(x.mes)} está como paga inteira (${money(x.valor)}). Se ainda falta uma parte, mande *não paguei ${x.nome.toLowerCase()}*.`;
    return `*${x.nome}* de ${nomeDoMes(x.mes)} aqui ${x.valor > 0 ? `está com *${money(x.valor)}*` : "está sem valor"}, em aberto. Quanto você pagou? Mande, por exemplo: *paguei uma parte de ${x.nome.toLowerCase()} de ${monthName(x.mes).split(" ")[0].toLowerCase()}, ${Math.max(1, Math.round(x.valor / 2))}*. Ainda não mudei nada.`;
  }
  // não paguei
  const volte = `Quando pagar, mande *paguei ${x.nome.toLowerCase()}*.`;
  const ref = refDa(x), perguntou = perguntadas(d, c).some((a) => a.ref === ref), acaba = naoFoiPaga(d, ref);
  if (!x.pago) {
    const line = `Certo: *${x.nome}* de ${nomeDoMes(x.mes)} segue em aberto, ${money(x.valor)}${vencimento(x, today)}. ${volte}`;
    // de um mês que passou, dito por ela: sai do que dá por dia, mesmo de quem não marca conta (contasAbertas.ts)
    acaba.push(...disseQueDeve(d, ref, x.mes, today));
    return acaba.length && !perguntou ? { line, undo: acaba, month: x.mes, quieto: `a sua resposta sobre ${x.nome}` } : perguntou ? { line: `${line}\n\nEntão os ${money(-d.saldos.at(-1)!.diferenca!)} que faltaram no saldo são outra coisa: mande o que faltou, ou *lançar diferença*.`, undo: acaba, month: x.mes, quieto: `a sua resposta sobre ${x.nome}` } : line;
  }
  if (x.bill && !x.bill.fatura && !x.bill.previsto && x.bill.tipo === "Variável")
    return `*${x.nome}* está anotado como gasto (${money(x.valor)}${x.dia ? `, dia ${x.dia}` : ""}). Se ele não aconteceu, mande *apaga ${x.nome.toLowerCase()}*.`;
  const undo = desmarcar(d, ref, x.mes, today, () => x.rec
    ? ops.setRecurringPaid(d, x.rec.recurring.id, x.mes, false)
    : x.bill!.fatura
      ? ops.setFaturaPaga(d, chaveFaturaPaga(x.mes, x.bill!.cartaoId ?? "principal"), false)
      : ops.updateBill(d, x.bill!.id, { pago: false }));
  undo.push(...acaba);
  return { line: `Voltei *${x.nome}* de ${nomeDoMes(x.mes)} para *em aberto*: ${money(x.valor > 0.004 || !x.rec ? x.valor : valorNoMes(x.rec.recurring, x.mes))}${vencimento(x, today)}. ${volte}`, undo, month: x.mes };
}

const refDa = (x: ContaAchada): string => (x.rec ? `rec:${x.rec.recurring.id}:${x.mes}` : x.bill!.fatura ? `fatura:${chaveFaturaPaga(x.mes, x.bill!.cartaoId ?? "principal")}` : `bill:${x.bill!.id}`);
/** Ela disse que ainda não pagou esta, e o dia em que vai pagar (ou vazio). As últimas 60. */
export function aindaDeve(d: Doc, ref: string, quando: string | null): UndoOp {
  const era = d.aindaDevo, { [ref]: _antes, ...outras } = era ?? {}, novas = { ...outras, ...(quando == null ? {} : { [ref]: quando }) };
  if (Object.keys(novas).length) d.aindaDevo = Object.fromEntries(Object.entries(novas).slice(-60)); else delete d.aindaDevo;
  return { op: "setAindaDevo", value: era };
}
/** "Não paguei" a de um mês que passou: fica guardado, sem mudar o dia que ela já tenha dito. */
export const disseQueDeve = (d: Doc, ref: string, mes: string, today: string): UndoOp[] => (passaAdiante(mes, today) && !(ref in (d.aindaDevo ?? {})) ? [aindaDeve(d, ref, "")] : []);
/** Desmarca uma conta. A de um mês que passou é ela dizendo que não pagou; e, sem nenhuma outra marcada, ela não vira quem nunca marca. */
export function desmarcar(d: Doc, ref: string, mes: string, today: string, faz: () => UndoOp[]): UndoOp[] {
  if (!passaAdiante(mes, today)) return faz();
  const c = computeAll(datasetOf(d), today), marcava = c.months.some((m) => m.key === mes && marcaContas(c, m)), undo = faz(), era = d.aindaDevo;
  disseQueDeve(d, ref, mes, today);
  if (marcava) aindaDeve(d, refDeQuemMarca(mes), "");
  return [...undo, { op: "setAindaDevo", value: era }];
}

/** A conta em aberto com esse nome: a do mês dito. Sem ele, a deste mês, se já passou do dia; senão, a do último mês que ficou em aberto. O gasto previsto não é conta. */
function aberta(c: Computed, cur: MonthView, conta: string, today: string): ContaAchada | null {
  const dito = mesDito(conta, today), contam = mesesQueContam(c, today), antes = mesesDeAntes(c, today).reverse();
  const em = (v: MonthView | undefined) => { const x = acharConta(v, dito?.nome ?? conta); return x && !x.pago && !(x.bill?.previsto && x.bill.tipo === "Variável") ? x : null; };
  if (dito) return em(c.months.find((v) => v.key === dito.key && (v.key >= cur.key || passaAdiante(v.key, today))));
  const agora = em(cur), passada = antes.filter((v) => contam.has(v.key)).map(em).find(Boolean) ?? null;
  return agora && (!passada || ((agora.dia ?? 99) <= parseISO(today).d && !aindaCombinada(passada.vence, today, venceEm(agora.mes, agora.dia, agora.vence)))) ? agora : passada ?? em(antes[0]);
}

/** "Vou pagar a internet só dia 10", "a internet eu só consigo pagar mês que vem": a frase inteira, de uma conta em aberto daqui. Senão, null. */
export function lerAdiarConta(texto: string, c: Computed, today: string): Extract<Intent, { tipo: "adiar" }> | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim(), VOU = "(?:eu )?(?:acho que )?(?:so )?(?:vou (?:conseguir )?|consigo )pagar", ART = "(?:o |a |os |as |minha |meu )?(?:conta d[aeo] |boleto d[aeo] )?", cur = c.overview.atual;
  if (!cur || f.length > 120 || /\?|\n/.test(texto)) return null;
  const m = f.match(new RegExp(`^(?:(?:nao|n|ainda nao),? )?${VOU} (?:so )?${ART}([a-z].*?)(?<! d[eo]) ((?:so |somente |la |n[oa] |em |pr[oa] |para (?:o )?)*(?:dia|amanha|depois de|semana|mes|proxim[oa]|segunda|terca|quarta|quinta|sexta|sabado|domingo|\\d{1,2}\\/|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\\b.*|(?:n[oa] |para (?:o )?)?\\d{1,2}\\/\\d{1,2})$`))
    ?? f.match(new RegExp(`^(?:eu )?(?:ainda )?nao paguei ${ART}([a-z].*?),? (?:e |mas )?${VOU} (.+)$`)) ?? f.match(new RegExp(`^${ART}([a-z].*?),? ${VOU} (.+)$`));
  const para = m && lerDiaNovo(m[2], today), nome = m?.[1].replace(/ so$/, "").trim() ?? "";
  if (!para || /\d/.test(nome)) return null;
  const x = aberta(c, cur, nome, today);
  return x && !sobraDoNome(mesDito(nome, today)?.nome ?? nome, x.nome).length ? { kind: "contaStatus", conta: nome, tipo: "adiar", para } : null;
}

/** A conta que mudou de dia. */
export interface Adiada { nome: string; mes: string; data: string }
const NOS_OUTROS = " Nos outros meses, o dia é o de sempre.";
/**
 * O dia em que ela vai pagar: muda só a deste mês (ou a do mês que passou), e a conta de todo mês continua no dia dela. Indo para outro
 * mês, continua nas contas do mês de onde é, para a soma dos meses não mudar, e aparece no dia novo.
 */
export function adiarConta(it: Extract<Intent, { tipo: "adiar" }>, d: Doc, c: Computed, cur: MonthView, today: string, contasTexto: (m: MonthView) => string): { line: string; undo: UndoOp[]; month: string; adiou: Adiada } | string {
  const x = aberta(c, cur, it.conta, today);
  if (!x) return semConta(mesDito(it.conta, today)?.nome ?? it.conta, cur, contasTexto);
  const de = `*${x.nome}* de ${nomeDoMes(x.mes)}`, dia = it.para.dia ?? x.dia;
  if (x.rec?.recurring.semana != null) return `${de} é de toda semana, e eu não sei mudar um dia só. Não mudei nada.`;
  if (dia == null) {
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: `vou pagar ${x.nome.toLowerCase()} de ${nomeDoMes(x.mes)} dia {dia} de ${nomeDoMes(it.para.mes)}` };
    return `Que dia de ${nomeDoMes(it.para.mes)} você paga ${de}? Pode mandar só o dia.`;
  }
  const { y, m } = parseISO(`${it.para.mes}-01`), data = isoDate(y, m, Math.min(dia, daysInMonth(y, m))), dele = parseISO(`${x.mes}-01`), era = x.vence ?? (x.dia ? isoDate(dele.y, dele.m, Math.min(x.dia, daysInMonth(dele.y, dele.m))) : null);
  if (data < today || it.para.mes > addMonths(monthKeyOf(today), 6)) return `Essa data já passou ou está longe demais. Que dia você paga ${de}?`;
  if (data === era) return `${de} já está para ${ddmm(data)}. Não mudei nada.`;
  const ref = refDa(x), undo = naoFoiPaga(d, ref), noMes = data.startsWith(x.mes), sozinha = x.bill && !x.bill.fatura;
  if (sozinha && noMes) { undo.push(...ops.updateBill(d, x.bill!.id, { dia })); if (ref in (d.aindaDevo ?? {})) undo.push(aindaDeve(d, ref, null)); }
  else undo.push(aindaDeve(d, ref, data));
  return { line: `Certo: ${de} fica para *${ddmm(data)}*${era ? ` (era ${ddmm(era)})` : ""}.${sozinha ? "" : NOS_OUTROS}${noMes ? "" : ` Ela continua nas contas de ${nomeDoMes(x.mes)}.`} Quando pagar, mande *paguei ${x.nome.toLowerCase()}*.`, undo, month: x.mes, adiou: { nome: x.nome, mes: x.mes, data } };
}
/**
 * "Vou pagar tudo dia 5": eram cinco contas, com as mesmas frases cinco vezes. Com todas as do mês no mesmo dia (de três para cima), vai uma linha só (a de toda
 * semana, que não muda de dia, tem a dela). Senão, o "nos outros meses" sai uma vez.
 */
export function juntarAdiadas(lines: string[], adiadas: (Adiada & { line: string })[], c: Computed): string[] {
  if (adiadas.length < 2) return lines;
  const { mes, data } = adiadas[0], m = c.months.find((v) => v.key === mes), iguais = adiadas.every((a) => a.mes === mes && a.data === data);
  const semDia = new Set(m?.recorrentes.filter((r) => r.recurring.semana != null).map((r) => `rec:${r.recurring.id}:${mes}`));
  if (m && iguais && adiadas.length > 2 && contasAbertasDoMes(m).every((a) => a.previsto || semDia.has(a.ref) || a.data === data)) {
    const n = adiadas.length, nomes = adiadas.map((a) => a.nome), quantas = ["três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"][n - 3] ?? String(n);
    const junta = `Certo: as ${quantas} de ${nomeDoMes(mes)} ficam para *${ddmm(data)}*: ${nomes.slice(0, -1).join(", ")} e ${nomes[n - 1]}.${adiadas.some((a) => a.line.includes(NOS_OUTROS)) ? NOS_OUTROS : ""} Quando pagar, mande "paguei" e o nome da conta.`;
    return lines.flatMap((l) => (l === adiadas[0].line ? [junta] : adiadas.some((a) => a.line === l) ? [] : [l]));
  }
  let disse = false;
  return lines.map((l) => { if (!adiadas.some((a) => a.line === l) || !l.includes(NOS_OUTROS)) return l; const antes = disse; disse = true; return antes ? l.replace(NOS_OUTROS, "") : l; });
}

/** "a luz veio 210": o valor da conta fixa neste mês (nos outros, o cadastrado), sem marcar como paga. null: não há conta fixa com esse nome. */
export function valorDaContaNoMes(d: Doc, cur: MonthView, conta: string, valor: number, today: string, /** o dia da conta, quando há duas com o mesmo nome */ dia?: number): { line: string; feito?: string; undo: UndoOp[]; month: string } | string | null {
  const dela = contasDe(cur).filter((y) => (y.rec && y.rec.previsaoFatura == null && y.rec.recurring.semana == null) || (y.bill && !y.pago && !y.bill.fatura && y.bill.tipo === "Fixa")), achada = bestMatch(conta, dela, (y) => y.nome);
  const iguais = achada?.rec ? dela.filter((y) => y.rec && y.dia != null && fold(y.nome).trim() === fold(achada.nome).trim()) : [], x = iguais.length > 1 ? iguais.find((y) => y.dia === dia) : achada;
  if (achada && !x) { const n = achada.nome.toLowerCase(); return `Você tem ${iguais.length} contas *${achada.nome}*: ${osDias(iguais.map((y) => y.dia))}. De qual delas são os ${money(valor)}? Mande, por exemplo, *${n} do dia ${iguais[0].dia} veio ${String(valor).replace(".", ",")}*. Ainda não mudei nada.`; }
  if (!x || cobrancaAParte(conta, x.nome)) return null;
  // "a luz do salão veio 90" não é a Luz de casa
  if (eOutraConta(conta, x.nome)) { const v = String(valor).replace(".", ","); return perguntaQualConta(conta, { nome: x.nome, valor: x.valor }, `${x.nome.toLowerCase()} veio ${v}`, { frase: `gastei ${v} com ${nomeDito(conta)}`, titulo: "Foi outro gasto" }); }
  const quando = nomeDoMes(x.mes);
  const depois = x.pago ? "Ela já estava paga: agora conta com esse valor." : `Segue em aberto${vencimento(x, today)}: quando pagar, mande *paguei ${x.nome.toLowerCase()}*.`;
  // com uma parte já paga, o valor que ela diz é o da conta toda, e a conta guarda só o que falta: somava os dois
  const rec = x.rec && d.recurring.find((r) => r.id === x.rec!.recurring.id), ja = jaSaiuDela(d, x.nome, x.mes, x.bill ? x.bill.id : rec), resta = r2(valor - ja);
  const saiu = !ja ? "" : x.pago ? "" : ` Já saíram ${money(ja)} e faltam *${money(resta)}*.`;
  // já paga e com outro valor: "agora conta com esse valor"
  if (Math.abs(x.valor + ja - valor) < 0.005) return `*${x.nome}* de ${quando} já está com ${money(valor)}.${saiu} ${x.pago ? "E já está paga." : depois}`;
  if (ja && resta < 0.005) return `Já saíram *${money(ja)}* de *${x.nome}* de ${quando}: com a conta em *${money(valor)}*, não falta nada. Ainda não mudei nada. Se algum pagamento está errado, me diga qual.`;
  if (x.bill) return { line: `*${x.nome}* de ${quando}: ${money(r2(x.valor + ja))} → *${money(valor)}*.${saiu} ${depois}`, feito: `${x.nome} de ${quando} em ${money(valor)}`, undo: ops.updateBill(d, x.bill.id, { valor: resta }), month: x.mes };
  if (!rec) return null;
  // paga no cartão: o valor que conta é o da compra, que está na fatura
  const compra = x.rec?.noCartao != null ? d.recurringPaid.find((p) => p.recurringId === rec.id && p.month === x.mes)?.noCartao : undefined;
  if (compra != null) {
    const dividas = d.dividas, undo = ops.updateBill(d, compra, { valor: resta }), divida = comoVoltouADivida(dividas, d, "Da dívida, faltam");
    return { line: `*${x.nome}* de ${quando}: ${money(r2(x.valor + ja))} → *${money(valor)}*. Ela foi paga no cartão, então a fatura mudou junto.${divida && ` ${divida}`}`, feito: `${x.nome} de ${quando} em ${money(valor)}`, undo, month: x.mes };
  }
  const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...rec, ...(rec.valoresMes ? { valoresMes: { ...rec.valoresMes } } : {}) } }];
  rec.valoresMes = { ...rec.valoresMes, [x.mes]: resta };
  const dividas = d.dividas;
  if (x.pago) undo.push(...parcelaCorrigida(d, rec.id, x.mes, resta));
  const divida = comoVoltouADivida(dividas, d, "Da dívida, faltam");
  return { line: `*${x.nome}* de ${quando}: *${money(valor)}* (o cadastrado é ${money(valorNoMes({ valor: rec.valor, valoresAntes: rec.valoresAntes }, x.mes))} e nos outros meses não muda).${saiu} ${depois}${divida && ` ${divida}`}`, feito: `${x.nome} de ${quando} em ${money(valor)}`, undo, month: x.mes };
}

/**
 * Quem leu só conversou ("a luz fica em aberto", "boa, menos uma!"): o que ela disse que pagou, ou que não pagou, ainda muda alguma
 * conta? Só com as contas ditas pelo nome, todas daqui, e sem dúvida de qual é.
 */
export function mudaAConta(texto: string, lidos: Intent[], c: Computed, cur: MonthView, today: string): boolean {
  // "acho que já paguei a luz": ela não tem certeza, e a pergunta de quem leu vale mais
  if (/\b(?:acho|talvez|sera|parece|nao (?:sei|lembro))\b/.test(fold(texto))) return false;
  // "paga a internet" é um pedido, que o app não faz: só o que já aconteceu
  if (lidos.some((i) => i.kind === "pagar") && !/\b(?:paguei|pagamos|quitei|(?:ta|tao|esta|estao|foi|foram) pag[oa]s?)\b/.test(fold(texto))) return false;
  const achadas = separarPagamentos(lidos, c, cur, today).map((i) => {
    const dito = i.kind === "pagar" ? i.descricao : i.kind === "contaStatus" && i.tipo === "naoPaguei" ? i.conta : "";
    const mes = mesDito(dito, today), nome = (mes?.nome ?? dito).replace(/(?<=\s)(?:já|ja|ainda|tá|ta|está|esta|foi)(?=\s|$)/gi, " ").trim(), m = mes ? c.months.find((v) => v.key === mes.key) : cur;
    const x = nome && m ? acharConta(m, nome) : null;
    if (!x || !m || sobraDoNome(nome, x.nome).length) return null;
    const outras = contasDe(m).filter((y) => fold(y.nome) !== fold(x.nome) && !sobraDoNome(nome, y.nome).length);
    return outras.length && fold(x.nome).trim() !== fold(nome) ? null : { muda: x.pago !== (i.kind === "pagar") };
  });
  return achadas.length > 0 && achadas.every(Boolean) && achadas.some((x) => x!.muda);
}

/** "paguei a luz e a internet": uma de cada vez, quando pelo menos duas partes são contas daqui (senão, é um nome só: "Água e esgoto"). */
export function separarPagamentos(lista: Intent[], c: Computed, cur: MonthView, today: string, texto = ""): Intent[] {
  // "luz já paguei, academia cancelei", "a faxina tô devendo uma": o app dizia que estava paga. A cancelada ele só mostra como está
  // "ainda devo o gás e a internet": as duas. ("Ainda devo o gás, a luz paguei": a luz ela pagou)
  const devidas = fold(texto).split(/(?<!\bque (?:eu )?)\b(?:(?:to|tou|estou|fiquei|ainda) devendo|(?:ainda|so) devo)\b/).slice(1).join(",").split(/[,;.\n]|\be (?=(?:eu )?(?:ja )?(?:paguei|quitei)\b)/).filter((p) => !/\b(?:paguei|quitei|pag[oa]s?|foi|foram)\b/.test(p));
  return emPartes(lista, c, cur, today).flatMap((i): Intent[] => {
    const nega = i.kind === "pagar" && i.valor == null && !i.certa ? fold(i.descricao).match(NAO_FOI_PAGA) : null;
    if (!nega || i.kind !== "pagar") return [i.kind === "pagar" && i.valor == null && !i.certa && devidas.some((p) => p.includes(fold(i.descricao))) ? { kind: "contaStatus", conta: i.descricao, tipo: "naoPaguei" } : i];
    const tipo = /cancel/.test(nega[0]) ? "pergunta" as const : "naoPaguei" as const, antes = i.descricao.slice(0, nega.index).replace(/[\s,]+(?:(?:eu|já|ja|mas|porém|só que|e)\s*)*$/i, "").trim();
    // "a luz mas ainda devo a internet", "a academia, cancelei o cartão": a de antes ela pagou, e o verbo é da outra
    const outra = i.descricao.slice(nega.index! + nega[0].length).replace(/^\s*(?:(?:uma|duas|ela|ele|isso|semanas?|m[eê]s|ainda|s[oó]|[oa]s?)(?=\s|$)\s*)*/i, "").trim();
    if (outra && antes) return [{ ...i, descricao: antes }, ...(tipo === "naoPaguei" ? [{ kind: "contaStatus" as const, conta: outra, tipo }] : [])];
    return [{ kind: "contaStatus", conta: outra || antes.replace(/^.*,\s*/, "").replace(/^(?:e\s+)?(?:[oa]s?\s+)?/i, "") || i.descricao, tipo }];
  });
}
function emPartes(lista: Intent[], c: Computed, cur: MonthView, today: string): Intent[] {
  return lista.flatMap((it) => {
    if (it.kind !== "pagar" || it.valor != null || !/\s+e\s+|,/i.test(it.descricao)) return [it];
    const partes = it.descricao.split(/\s*,\s*(?:e\s+)?|\s+e\s+/i).map((p) => p.replace(/^(?:a|o|as|os)\s+/i, "").trim()).filter(Boolean);
    const contas = [cur, ...c.months.filter((v) => v.key < cur.key)].flatMap(contasDe).filter((x) => x.rec || !x.pago);
    if (partes.length < 2 || contas.some((x) => fold(x.nome).trim() === fold(it.descricao).trim())) return [it];
    // o mês dito no fim vale para todas ("a luz e a internet de novembro")
    const mes = mesDito(partes[partes.length - 1], today);
    const nomes = partes.map((p, i) => bestMatch(i === partes.length - 1 && mes ? mes.nome : p, contas, (x) => x.nome)?.nome ?? null);
    const achados = nomes.filter((n): n is string => n != null);
    if (new Set(achados.map((n) => fold(n))).size < 2) return [it];
    const sufixo = mes ? ` de ${nomeDoMes(mes.key)}` : "";
    return partes.map((p, i) => ({ ...it, descricao: i === partes.length - 1 ? p : `${p}${sufixo}` }));
  });
}

/** O que foi anotado por último, para "o certo é 32", "não, foi 32": um gasto, um ganho ou o valor de uma conta fixa paga. */
export type Ultimo = { tipo: "gasto" | "ganho"; id: number } | { tipo: "conta"; id: number; mes: string } | { tipo: "varios" } | null;
export function ultimoAnotado(d: Doc, valor: number | null): Ultimo {
  const a = [...d.actions].reverse().find((x) => !x.undone && x.undo?.length);
  if (!a?.undo || Date.now() - Date.parse(a.createdAt) > 24 * 3600e3) return null;
  const bate = (v: number | null | undefined) => valor == null || (v != null && Math.abs(v - valor) < 0.006);
  const vistos = new Set<string>();
  const achados: NonNullable<Ultimo>[] = [];
  const poe = (x: Exclude<Ultimo, { tipo: "varios" } | null>, v: number | null | undefined) => {
    if (vistos.has(`${x.tipo}${x.id}`) || !bate(v)) return;
    vistos.add(`${x.tipo}${x.id}`);
    achados.push(x);
  };
  for (const u of a.undo) {
    if (u.op === "deleteBill" || u.op === "restoreBill") {
      const b = d.bills.find((x) => x.id === (u.op === "deleteBill" ? u.id : u.row.id));
      if (b) poe({ tipo: "gasto", id: b.id }, b.valor);
    } else if (u.op === "deleteIncome" || u.op === "restoreIncome") {
      const i = d.incomes.find((x) => x.id === (u.op === "deleteIncome" ? u.id : u.row.id));
      if (i) poe({ tipo: "ganho", id: i.id }, i.valorRecebido ?? i.ganhoManual);
    } else if (u.op === "setRecurringPaid" && !u.pago) {
      const r = d.recurring.find((x) => x.id === u.recurringId), compra = d.recurringPaid.find((p) => p.recurringId === u.recurringId && p.month === u.month && p.pago)?.noCartao;
      // ("paguei a luz no cartão" é uma coisa só: o valor da conta é o da compra, que já está na lista)
      if (r && !(compra != null && a.undo.some((v) => v.op === "deleteBill" && v.id === compra))) poe({ tipo: "conta", id: r.id, mes: u.month }, r.valoresMes?.[u.month] ?? r.valor);
    }
  }
  return achados.length > 1 ? { tipo: "varios" } : (achados[0] ?? null);
}

const QUEIXA = /^(?:(?:opa|ops|ei|ih|ah|epa|eita|mas|foi mal|desculpa|(?:isso |ai )?(?:(?:ta|esta|ficou|saiu) )?errad[oa]|(?:voce|vc|ce) (?:errou|(?:anotou|entendeu|colocou|botou) errado)|err(?:ou|ei)|me enganei|(?:nao|n) (?:e|eh|foi|era) (?:bem )?(?:isso|assim)|na verdade)[ ,.!:;]+|nao ?[,.!:;]+ ?)+/;
const FORMA_NO_FIM = /^(.+?) ((?:no|pelo|com o|com|em) (?:meu )?)(cartao de debito|cartao|credito|debito|pix|dinheiro|especie)(?: de credito)?( em \d{1,2} ?(?:x|vezes))?(?: sem juros)?$/;
const SOLTAS = new Set("eu ja tudo paguei passei gastei comprei dei mandei a o as os meu minha de da do das dos no na nos nas pra para pro conta boleto parcela prestacao mensalidade divida reais real conto r rs".split(" "));
/**
 * "Errado, paguei 500 da tia no cartão", depois de "paguei 500 da tia no pix": é o mesmo pagamento, e só a forma muda (a dívida descia duas vezes).
 * Só com "errado", "não," ou "na verdade" na frente, e com o nome e o valor do último. Devolve "foi no cartão"; `igual`: já está assim.
 */
export function repetiuComOutraForma(texto: string, d: Doc, cartoes: string[]): { frase: string; dia?: string; igual?: true } | null {
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, ""), q = f.length <= 120 && !f.includes("?") ? f.match(QUEIXA)?.[0] : null;
  if (!q || !/\b(?:nao|n|verdade|errad[oa]|errou|errei|enganei)\b/.test(q)) return null;
  let resto = f.slice(q.length).replace(/(?:^| )(?:hoje|agora|ontem|anteontem)\b,?/g, "").trim();
  for (const c of cartoes) if (fold(c).trim() && resto.endsWith(` ${fold(c).trim()}`)) resto = resto.slice(0, -fold(c).trim().length).replace(/ (?:d[oa] )?$/, "");
  const m = resto.match(FORMA_NO_FIM), ult = m ? ultimoAnotado(d, null) : null;
  if (!m || !ult || ult.tipo === "varios" || ult.tipo === "ganho") return null;
  const r = ult.tipo === "conta" ? d.recurring.find((x) => x.id === ult.id) : undefined, b = ult.tipo === "gasto" ? d.bills.find((x) => x.id === ult.id && x.pago) : undefined;
  const nome = r?.conta ?? b?.conta, valor = ult.tipo === "conta" ? r?.valoresMes?.[ult.mes] ?? r?.valor : b?.valor;
  const limpo = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w && !SOLTAS.has(w)).join(" "), dele = nome ? limpo(nome) : "";
  if (!dele || valor == null) return null;
  // com o valor na frase, tem de ser o mesmo; "curso 2" é nome
  const semValor = [...m[1].matchAll(/(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)( mil)?\b/g)].filter((x) => Math.abs(Number(x[1].replace(/\./g, "").replace(",", ".")) * (x[2] ? 1000 : 1) - valor) < 0.005).map((x) => `${m[1].slice(0, x.index)} ${m[1].slice(x.index + x[0].length)}`);
  // "tia", e a anotada foi a "Tia Rosa": é ela, a não ser que outra conta ou dívida se chame só "Tia"
  const outras = [...(d.dividas ?? []).map((x) => x.nome), ...d.recurring.map((x) => x.conta)].map(limpo);
  if (![m[1], ...semValor].map(limpo).some((x) => x === dele || (x !== "" && x.split(" ").every((w) => dele.split(" ").includes(w)) && !outras.includes(x)))) return null;
  const noCartao = /^(?:cartao|credito)$/.test(m[3]), dia = f.match(/\b(?:ontem|anteontem)\b/)?.[0];
  return { frase: `foi ${m[2]}${m[3] === "cartao de debito" ? "debito" : m[3]}${m[4] ?? ""}`, ...(dia ? { dia } : {}), ...(ult.tipo === "conta" && !noCartao ? { igual: true as const } : {}) };
}

/** Os avisos que ainda cabem antes do compromisso ("Te lembro na véspera e no dia"): não promete o que já passou. */
export function avisosQueCabem(data: string, hora: string | null | undefined, hoje: string, agoraMin: number, antes?: number): string {
  const h = hora ? Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) : null;
  if (data === hoje) {
    if (h == null) return "É hoje, então não mando outro aviso.";
    const falta = h - agoraMin;
    return falta > (antes ?? 60) ? `Te lembro ${antesTexto(antes)}.` : falta > 20 ? "É daqui a pouco: te lembro antes da hora." : "É agora, então não mando outro aviso.";
  }
  const noDia = `no dia${hora ? `, de manhã e ${antesTexto(antes)}` : ""}`;
  if (data === addDays(hoje, 1)) return `Te lembro ${agoraMin < 23 * 60 ? "ainda hoje e " : ""}${hora ? `amanhã, de manhã e ${antesTexto(antes)}` : "amanhã de manhã"}.`;
  return data >= addDays(hoje, 3) ? `Te lembro 2 dias antes, na véspera e ${noDia}.` : `Te lembro na véspera e ${noDia}.`;
}

/** As contas em aberto que vencem entre dois dias ("o que vence amanhã?", "o que vence nos próximos dias?"). `contas`: as da Agenda (agendaDoMes.ts). */
export function contasDoPeriodo(contas: (ContaNaAgenda & { data: string })[], de: string, ate: string, today: string): string {
  const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const rot = de === ate ? (de === today ? "hoje" : de === addDays(today, 1) ? "amanhã" : `dia ${dm(de)}`) : `de ${dm(de)} a ${dm(ate)}`;
  // o gasto previsto no cartão não vence: está dentro da fatura, e contaria duas vezes no total
  const vencem = contas.filter((x) => !x.noCartao), itens = vencem.filter((x) => x.data >= de && x.data <= ate), depois = de === ate ? undefined : vencem.find((x) => x.data > ate);
  if (!itens.length) return `Nenhuma conta em aberto vence ${rot}.${depois ? ` Depois disso: ${linhaDaConta(depois, today)}.` : ""}`;
  const total = r2(itens.reduce((a, x) => a + x.valor, 0));
  const linhas = itens.map((x) => `${de !== ate ? `${dm(x.data)} · ` : ""}${x.nome}: ${money(x.valor)}`);
  return `*Vence ${rot}*\n${linhas.join("\n")}${itens.length > 1 ? `\nTotal *${money(total)}*` : ""}\n\nQuando pagar, mande "paguei" e o nome da conta.`;
}
