// A conta de uma vez por ano (IPVA, IPTU, seguro, matrícula) dita na conversa. Quando a deste ano já foi paga e anotada como
// gasto, é o mesmo dinheiro: ela nasce paga, em vez de contar duas vezes no mês. Testado em tests/conta-do-ano-paga.test.ts.
import type { BotaoConversa } from "./cartaoConversa";
import { proximaVezNoAno } from "./contasFixas";
import { addMonths, formatDay, monthDiff, monthKeyOf, monthName, parseISO } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { aindaVem, contaNoMes, type Bill, type Recurring } from "./finance";
import { cobrancaAParte, eOutraConta } from "./mesmaConta";
import { money, r2 } from "./money";
import type { Intent } from "./parser";
import { ops } from "./repo";
import { antesDaConferencia } from "./saldo";
import type { Doc, UndoOp } from "./store";
import { bestMatch, fold } from "./text";

type ContaAnual = Extract<Intent, { kind: "contaFixa" }> & { anual: string };
export interface PassoDoAno { line: string; undo: UndoOp[]; month: string; feito?: string; botoes?: BotaoConversa[] }

const mesDe = (k: string) => monthName(k).toLowerCase();
const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;
/** "Matrícula" e "Matrícula da escola" são a mesma; "Seguro da casa" e "Seguro do carro", ou a multa do IPVA, não. */
const mesma = (dito: string, nome: string) => fold(dito).trim() === fold(nome).trim() || Boolean(bestMatch(dito, [nome], (x) => x) && !(eOutraConta(dito, nome) && eOutraConta(nome, dito)) && !cobrancaAParte(dito, nome) && !cobrancaAParte(nome, dito));
const paraReler = (v: number) => String(v).replace(".", ",");

/** O que já está anotado e pode ser a conta deste ano: gastos do mês dela e do mês de antes (paga em 30/12, a de janeiro). */
function jaAnotado(d: Doc, it: ContaAnual, vez: string): { pagos: Bill[]; aPagar: Bill[]; parcelas: Recurring | undefined } {
  const meses = [addMonths(vez, -1), vez];
  const soltos = d.bills.filter((b) => meses.includes(b.month) && b.valor > 0 && !b.repasse && !b.ajusteFatura && mesma(it.conta, b.conta));
  return {
    pagos: soltos.filter((b) => b.pago && !aindaVem(b)),
    aPagar: soltos.filter((b) => (!b.pago || aindaVem(b)) && b.month === vez),
    parcelas: d.recurring.find((r) => !r.anual && r.parcelas != null && contaNoMes(r, vez) && mesma(it.conta, r.conta)),
  };
}

export function contaDoAno(d: Doc, it: ContaAnual, today: string): PassoDoAno {
  const hoje = monthKeyOf(today), nome = it.conta.slice(0, 60), mesDela = mesDe(it.anual);
  // a vez de agora, mesmo com o dia dela já passado ("todo ano em janeiro dia 5", dito em 10/01)
  const vez = addMonths(it.anual, -12) === hoje ? hoje : it.anual;
  const ja = d.recurring.find((r) => r.anual && fold(r.conta).trim() === fold(nome).trim());
  const paga = Boolean(ja && (ja.inicio.slice(0, 7) > vez || d.recurringPaid.some((p) => p.recurringId === ja.id && p.month === vez && p.pago)));
  const anotado = !paga && it.desteAno !== "fora" && monthDiff(hoje, vez) <= 1 ? jaAnotado(d, it, vez) : null;
  const iguais = anotado?.pagos.filter((b) => igual(b.valor, it.valor)) ?? [], pagos = iguais.length ? iguais.slice(-1) : anotado?.pagos ?? [];
  const parcelas = pagos.length ? undefined : anotado?.parcelas;
  const soma = parcelas ? r2(parcelas.valor * parcelas.parcelas!) : r2(pagos.reduce((a, b) => a + b.valor, 0));
  const dita = `${nome} ${paraReler(it.valor)} todo ano em ${mesDela}${it.dia ? ` dia ${it.dia}` : ""}`;
  const quando = pagos.length ? [...new Set(pagos.map((b) => formatDay(diaDoGasto(b))))].join(" e ") : "";
  const como = parcelas ? `em ${parcelas.parcelas}x` : `em ${quando}${pagos.every((b) => b.noCartao) ? ", no cartão" : ""}`;

  if (soma > 0 && !igual(soma, it.valor) && !it.desteAno) {
    const mesmo = `${dita}, já paguei a de ${mesDela}`;
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: mesmo };
    return {
      line: `Você já tem *${money(soma)}* de ${nome} anotado ${como}. É a mesma conta? Ainda não cadastrei a de todo ano.`,
      undo: [], month: hoje,
      botoes: [{ titulo: "É o mesmo", texto: mesmo }, ...(soma < it.valor && !parcelas ? [{ titulo: "Foi uma parte", texto: `${dita}, já paguei uma parte` }] : []), { titulo: "É outro gasto", texto: `${dita}, fora o que já paguei` }],
    };
  }

  const parte = it.desteAno === "parte" && soma > 0 && soma < it.valor;
  const quitou = !parte && (soma > 0 || (it.desteAno === "paga" && vez === hoje && !paga));
  // o gasto do próprio mês vira a conta paga. O do cartão, o de outro mês, o que saiu do separado e o que o banco já
  // descontou ficam onde estão, para o livre e o saldo não mudarem: a conta começa a valer no ano que vem
  const conf = d.saldos.at(-1), vira = pagos.length > 0 && pagos.every((b) => b.month === vez && !b.noCartao && !b.doDono && !(conf && antesDaConferencia(b, conf.em)));
  const fica = quitou && soma > 0 && !vira, comeca = fica ? addMonths(vez, 12) : quitou || parte ? vez : it.anual;
  // o que ela ia pagar neste mês, com o mesmo valor, também é esta conta
  const previsto = soma > 0 || quitou ? undefined : anotado?.aPagar.find((b) => igual(b.valor, it.valor) && !b.noCartao);
  const dia = it.dia ?? ja?.dia ?? previsto?.dia ?? null;

  const undo: UndoOp[] = [];
  let conta: Recurring;
  if (ja) {
    conta = ja;
    undo.push({ op: "restoreRecurring", row: { ...ja, ...(ja.valoresMes ? { valoresMes: { ...ja.valoresMes } } : {}) } });
    // mesmo mês do ano: o valor novo vale daqui em diante, e os anos que passaram (e o já pago) ficam como eram
    if (ja.inicio.slice(5, 7) === it.anual.slice(5, 7)) {
      ops.mudarValorFixa(d, ja.id, it.valor, paga || quitou ? addMonths(vez, 1) : hoje);
      ja.dia = dia;
      if (fica && ja.inicio.slice(0, 7) === vez) ja.inicio = `${comeca}-01`;
    } else Object.assign(ja, { valor: it.valor, dia, inicio: `${comeca}-01` });
  } else {
    const nova = ops.addRecurring(d, { conta: nome, valor: it.valor, inicio: `${previsto ? vez : comeca}-01`, parcelas: null, tipo: "Fixa", dia, categoria: vira ? pagos[0].categoria ?? null : null, anual: true });
    undo.push(...nova.undo);
    conta = d.recurring.find((r) => r.id === nova.id)!;
  }
  if (parte) conta.valoresMes = { ...conta.valoresMes, [vez]: r2(it.valor - soma) };
  if (quitou && !fica) {
    if (soma > 0 && !igual(soma, it.valor)) conta.valoresMes = { ...conta.valoresMes, [vez]: soma };
    undo.push(...ops.setRecurringPaid(d, conta.id, vez, true));
    if (soma > 0) for (const b of pagos) undo.push(...ops.deleteBill(d, b.id));
  }
  if (previsto) undo.push(...ops.deleteBill(d, previsto.id));

  const texto = `${nome} · ${money(it.valor)} todo ano em ${mesDela}${dia && (it.dia || previsto) ? `, dia ${dia}` : ""}${ja ? " · atualizada" : ""}`;
  const porMes = r2(it.valor / 12);
  if (paga || quitou) {
    const prox = proximaVezNoAno(conta, paga || !fica ? addMonths(vez, 1) : hoje) ?? addMonths(vez, 12);
    const desta = vez.slice(0, 4) === hoje.slice(0, 4) ? "A deste ano" : `A de ${mesDela}`;
    return { line: `${texto}\n${desta} já está paga${soma > 0 ? `, com os ${money(soma)} que você anotou ${como}: não contei de novo` : ""}. A próxima é em ${mesDe(prox)} de ${prox.slice(0, 4)}, e eu aviso 60 dias antes. Separando *${money(porMes)}* por mês, ela chega sem apertar.`, undo, month: it.anual, feito: texto };
  }
  if (parte) return { line: `${texto}\nVocê já pagou ${money(soma)} ${como}: faltam *${money(r2(it.valor - soma))}* neste ano, nas contas de ${mesDela}.`, undo, month: vez, feito: texto };
  const meses = Math.max(1, monthDiff(hoje, it.anual)), ate = r2(it.valor / meses);
  const guardar = meses < 12 ? `Até ${mesDela} são ${meses} ${meses === 1 ? "mês" : "meses"}: separando *${money(ate)}* por mês, ela chega sem apertar. Depois, ${money(porMes)} por mês dá conta do ano seguinte.` : `Separando *${money(porMes)}* por mês, ela chega sem apertar.`;
  return { line: `${texto}${previsto ? `\nJuntei com os ${money(previsto.valor)} que você já tinha previsto, para não contar duas vezes.` : ""}\nEntra só em ${mesDela}, em Contas fixas → Uma vez por ano, e eu aviso 60 dias antes. ${guardar}`, undo, month: it.anual, feito: texto };
}

/** "paguei 1.200 de IPVA" em 30/12, com o IPVA de todo ano em janeiro ainda a pagar: é o de janeiro, pago antes. O nome da conta com o mês. */
export function anualDoMesQueVem(d: Doc, dito: string, valor: number, hoje: string): string | null {
  const prox = addMonths(hoje, 1);
  const achadas = d.recurring.filter((x) => x.anual && contaNoMes(x, prox) && !d.recurringPaid.some((p) => p.recurringId === x.id && p.month === prox && p.pago) && mesma(dito, x.conta) && valor >= x.valor * 0.7 && valor <= x.valor * 2);
  return achadas.length === 1 ? `${achadas[0].conta} de ${mesDe(prox)}` : null;
}
