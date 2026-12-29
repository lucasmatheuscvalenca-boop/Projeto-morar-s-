// O que a conversa faz com as contas além do "paguei a luz": o mês dito ("paguei o aluguel de janeiro"), a pergunta
// ("já paguei a luz?", "quando vence a internet?"), o "não paguei", a conta que veio com outro valor ("a luz veio 210"),
// duas contas numa frase ("paguei a luz e a internet") e o último lançamento, para "o certo é 32".
import { addMonths, isoDate, daysInMonth, monthKeyOf, monthName, parseISO, addDays } from "./dates";
import type { ContaNaAgenda } from "./agendaDoMes";
import { antesTexto, linhaDaConta } from "./compromissos";
import { chaveFaturaPaga, contaNoMes, valorNoMes, type Computed, type MonthView } from "./finance";
import { naoFoiPaga } from "./jaNoSaldo";
import { perguntadas } from "./saldo";
import { money, r2 } from "./money";
import { mesMaisProximo, type Intent } from "./parser";
import { ops } from "./repo";
import type { Doc, UndoOp } from "./store";
import { bestMatch, fold, sobraDoNome } from "./text";
import { cobrancaAParte, eOutraConta, nomeDito, perguntaQualConta } from "./mesmaConta";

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
      if (fim < 0 || DE_OUTRA_COISA.test(meio) || /(?<!r\$ ?)\b\d{1,2} $/.test(antes)) continue;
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
  mes: string;
  rec?: MonthView["recorrentes"][number];
  bill?: MonthView["avulsas"][number];
}

function contasDe(m: MonthView): ContaAchada[] {
  return [
    ...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.valor, pago: r.pago, dia: r.recurring.dia ?? null, mes: m.key, rec: r })),
    ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.pago ? b.valor : r2(b.valor - (b.pagoParcial ?? 0)), pago: b.pago, dia: b.dia ?? null, mes: m.key, bill: b })),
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
  const todas = contasDe(m);
  return (
    // o nome inteiro vale mais que um pedaço: "Seguro do carro" não é a conta fixa Carro
    todas.find((x) => !x.pago && fold(x.nome).trim() === f.trim()) ??
    bestMatch(nome, todas.filter((x) => x.rec || x.bill?.fatura), (x) => x.nome) ??
    bestMatch(nome, todas.filter((x) => x.bill && !x.pago), (x) => x.nome) ??
    bestMatch(nome, [...todas].reverse().filter((x) => x.bill && x.pago), (x) => x.nome)
  );
}

/** "vence dia 10", "venceu dia 10", "vence hoje" */
function vencimento(x: ContaAchada, today: string): string {
  if (!x.dia) return "";
  const { y, m } = parseISO(`${x.mes}-01`);
  const data = isoDate(y, m, Math.min(x.dia, daysInMonth(y, m)));
  return data === today ? ", vence hoje" : data < today ? `, venceu dia ${x.dia}` : `, vence dia ${x.dia}`;
}

const semConta = (nome: string, m: MonthView, contas: (m: MonthView) => string) => `Não achei “${nome}” nas suas contas de ${nomeDoMes(m.key)}.\n\n${contas(m)}`;

/** "já paguei a luz?", "quando vence a internet?", "não paguei a luz", "paguei metade da luz". */
export function respostaDaConta(it: Extract<Intent, { kind: "contaStatus" }>, d: Doc, c: Computed, cur: MonthView, today: string, contasTexto: (m: MonthView) => string): { line: string; undo: UndoOp[]; month: string; quieto?: string } | string {
  const dito = mesDito(it.conta, today);
  const nome = dito?.nome ?? it.conta;
  const m = (dito && c.months.find((v) => v.key === dito.key)) || cur;
  const achada = acharConta(m, nome);
  const passada = dito ? null : acharConta(c.months.find((v) => v.key === addMonths(m.key, -1)), nome);
  const vencida = passada && !passada.pago ? passada : null;
  if (it.tipo === "pergunta") {
    const x = achada ?? passada;
    if (!x) return semConta(nome, m, contasTexto);
    if (!x.pago) {
      const tambem = vencida && vencida !== x ? `\nA de ${nomeDoMes(vencida.mes)} também está em aberto.` : "";
      return `*${x.nome}* de ${nomeDoMes(x.mes)}: ainda *em aberto*, ${money(x.valor)}${vencimento(x, today)}.${tambem}\nQuando pagar, mande *paguei ${x.nome.toLowerCase()}*.`;
    }
    const seguinte = addMonths(x.mes, 1);
    const volta = x.rec && contaNoMes(x.rec.recurring, seguinte);
    return `*${x.nome}* de ${nomeDoMes(x.mes)}: *paga*, ${money(x.valor)}.${volta ? ` A próxima é em ${nomeDoMes(seguinte)}${x.dia ? `, dia ${x.dia}` : ""}.` : ""}${vencida ? `\nA de ${nomeDoMes(vencida.mes)} ainda está em aberto (${money(vencida.valor)}).` : ""}`;
  }
  const x = achada && !achada.pago ? achada : (vencida ?? achada);
  if (!x) return `Não tenho “${nome}” nas contas de ${nomeDoMes(m.key)}. Se é uma conta para pagar, mande com o valor e o dia, por exemplo: *${nome.toLowerCase()} 180 vence dia 28*.`;
  if (it.tipo === "parte") {
    if (x.bill?.fatura) return `Quanto você pagou da fatura? Mande com o valor, por exemplo: *paguei 300 da fatura*.`;
    if (x.pago) return `*${x.nome}* de ${nomeDoMes(x.mes)} está como paga inteira (${money(x.valor)}). Se ainda falta uma parte, mande *não paguei ${x.nome.toLowerCase()}*.`;
    return `Certo: deixei *${x.nome}* em aberto (${money(x.valor)}${vencimento(x, today)}). Conta paga em duas vezes eu só marco inteira: quando pagar o resto, mande *paguei ${x.nome.toLowerCase()}*.`;
  }
  // não paguei
  const volte = `Quando pagar, mande *paguei ${x.nome.toLowerCase()}*.`;
  const ref = x.rec ? `rec:${x.rec.recurring.id}:${x.mes}` : x.bill!.fatura ? `fatura:${chaveFaturaPaga(x.mes, x.bill!.cartaoId ?? "principal")}` : `bill:${x.bill!.id}`, perguntou = perguntadas(d, c).some((a) => a.ref === ref), acaba = naoFoiPaga(d, ref);
  if (!x.pago) {
    const line = `Certo: *${x.nome}* de ${nomeDoMes(x.mes)} segue em aberto, ${money(x.valor)}${vencimento(x, today)}. ${volte}`;
    return perguntou ? { line: `${line}\n\nEntão os ${money(-d.saldos.at(-1)!.diferenca!)} que faltaram no saldo são outra coisa: mande o que faltou, ou *lançar diferença*.`, undo: acaba, month: x.mes, quieto: `a sua resposta sobre ${x.nome}` } : line;
  }
  if (x.bill && !x.bill.fatura && !x.bill.previsto && x.bill.tipo === "Variável")
    return `*${x.nome}* está anotado como gasto (${money(x.valor)}${x.dia ? `, dia ${x.dia}` : ""}). Se ele não aconteceu, mande *apaga ${x.nome.toLowerCase()}*.`;
  const undo = x.rec
    ? ops.setRecurringPaid(d, x.rec.recurring.id, x.mes, false)
    : x.bill!.fatura
      ? ops.setFaturaPaga(d, chaveFaturaPaga(x.mes, x.bill!.cartaoId ?? "principal"), false)
      : ops.updateBill(d, x.bill!.id, { pago: false });
  undo.push(...acaba);
  return { line: `Voltei *${x.nome}* de ${nomeDoMes(x.mes)} para *em aberto*: ${money(x.valor)}${vencimento(x, today)}. ${volte}`, undo, month: x.mes };
}

/** "a luz veio 210": o valor da conta fixa neste mês (nos outros, o cadastrado), sem marcar como paga. null: não há conta fixa com esse nome. */
export function valorDaContaNoMes(d: Doc, cur: MonthView, conta: string, valor: number, today: string): { line: string; undo: UndoOp[]; month: string } | string | null {
  const x = bestMatch(conta, contasDe(cur).filter((y) => (y.rec && y.rec.previsaoFatura == null && y.rec.recurring.semana == null) || (y.bill && !y.pago && !y.bill.fatura && y.bill.tipo === "Fixa")), (y) => y.nome);
  if (!x || cobrancaAParte(conta, x.nome)) return null;
  // "a luz do salão veio 90" não é a Luz de casa
  if (eOutraConta(conta, x.nome)) { const v = String(valor).replace(".", ","); return perguntaQualConta(conta, { nome: x.nome, valor: x.valor }, `${x.nome.toLowerCase()} veio ${v}`, { frase: `gastei ${v} com ${nomeDito(conta)}`, titulo: "Foi outro gasto" }); }
  const quando = nomeDoMes(x.mes);
  const depois = x.pago ? "Ela já estava paga: agora conta com esse valor." : `Segue em aberto${vencimento(x, today)}: quando pagar, mande *paguei ${x.nome.toLowerCase()}*.`;
  // já paga e com outro valor: "agora conta com esse valor"
  if (Math.abs(x.valor - valor) < 0.005) return `*${x.nome}* de ${quando} já está com ${money(valor)}. ${x.pago ? "E já está paga." : depois}`;
  if (x.bill) return { line: `*${x.nome}* de ${quando}: ${money(x.valor)} → *${money(valor)}*. ${depois}`, undo: ops.updateBill(d, x.bill.id, { valor }), month: x.mes };
  const rec = d.recurring.find((r) => r.id === x.rec!.recurring.id);
  if (!rec) return null;
  const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...rec, ...(rec.valoresMes ? { valoresMes: { ...rec.valoresMes } } : {}) } }];
  rec.valoresMes = { ...rec.valoresMes, [x.mes]: valor };
  return { line: `*${x.nome}* de ${quando}: *${money(valor)}* (o cadastrado é ${money(valorNoMes({ valor: rec.valor, valoresAntes: rec.valoresAntes }, x.mes))} e nos outros meses não muda). ${depois}`, undo, month: x.mes };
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
export function separarPagamentos(lista: Intent[], c: Computed, cur: MonthView, today: string): Intent[] {
  return lista.flatMap((it) => {
    if (it.kind !== "pagar" || it.valor != null || !/\s+e\s+|,/i.test(it.descricao)) return [it];
    const partes = it.descricao.split(/\s*,\s*(?:e\s+)?|\s+e\s+/i).map((p) => p.replace(/^(?:a|o|as|os)\s+/i, "").trim()).filter(Boolean);
    const contas = [cur, c.months.find((v) => v.key === addMonths(cur.key, -1))].filter((m): m is MonthView => Boolean(m)).flatMap(contasDe).filter((x) => x.rec || !x.pago);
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
      const r = d.recurring.find((x) => x.id === u.recurringId);
      if (r) poe({ tipo: "conta", id: r.id, mes: u.month }, r.valoresMes?.[u.month] ?? r.valor);
    }
  }
  return achados.length > 1 ? { tipo: "varios" } : (achados[0] ?? null);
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
