// A conta de uma vez por ano (IPVA, IPTU, seguro, matrícula) dita na conversa. Quando a deste ano já foi paga e anotada como
// gasto, é o mesmo dinheiro: ela nasce paga, em vez de contar duas vezes no mês. Testado em tests/conta-do-ano-paga.test.ts.
import type { BotaoConversa } from "./cartaoConversa";
import { desmarcar } from "./contasConversa";
import { proximaVezNoAno } from "./contasFixas";
import { art, minusc } from "./coordenador";
import { addMonths, diaLocal, formatDay, monthDiff, monthKeyOf, monthName, parseISO } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { aindaVem, contaNoMes, valorNoMes, type Bill, type Recurring } from "./finance";
import { cobrancaAParte, eOutraConta } from "./mesmaConta";
import { money, r2 } from "./money";
import { BANCOS_RE, type Intent } from "./parser";
import { ops } from "./repo";
import { antesDaConferencia } from "./saldo";
import type { Doc, UndoOp } from "./store";
import { bestMatch, faltaDoNome, fold, sobraDoNome } from "./text";

type ContaAnual = Extract<Intent, { kind: "contaFixa" }> & { anual: string };
export interface PassoDoAno { line: string; undo: UndoOp[]; month: string; feito?: string; botoes?: BotaoConversa[] }

const mesDe = (k: string) => monthName(k).toLowerCase();
const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;
/** "Anuidade do cartão" e "Anuidade do CREA": o "do cartão" diz de quê, e não como pagou ("no cartão"). */
const soUmaDoCartao = (a: string, b: string) => /\bd[eo] cartao\b/.test(fold(a)) !== /\bd[eo] cartao\b/.test(fold(b)) && [sobraDoNome(a, b), faltaDoNome(a, b)].every((ps) => ps.some((p) => !/^\d/.test(p) && !new RegExp(`^(?:${BANCOS_RE})$`).test(p)));
/** "Matrícula" e "Matrícula da escola" são a mesma; "Seguro da casa" e "Seguro do carro", ou a multa do IPVA, não. */
const mesma = (dito: string, nome: string) => fold(dito).trim() === fold(nome).trim() || Boolean(bestMatch(dito, [nome], (x) => x) && !(eOutraConta(dito, nome) && eOutraConta(nome, dito)) && !cobrancaAParte(dito, nome) && !cobrancaAParte(nome, dito) && !soUmaDoCartao(dito, nome) && !(sobraDoNome(dito, nome).some((p) => !/^\d/.test(p)) && faltaDoNome(dito, nome).some((p) => !/^\d/.test(p))));
const paraReler = (v: number) => (/^20[23]\d$/.test(String(v)) ? `2.${String(v).slice(1)}` : String(v).replace(".", ","));

/**
 * O que já está anotado e pode ser a conta deste ano: gastos do mês dela e do mês de antes (paga em 30/12, a de janeiro). Quando
 * ela diz quanto pagou, ou corrige o mês da conta, também os últimos meses (`ultimos`, contando com o de agora).
 */
function jaAnotado(d: Doc, it: ContaAnual, vez: string, hoje: string, ultimos: number): { pagos: Bill[]; aPagar: Bill[]; parcelas: Recurring | undefined } {
  const meses = [addMonths(vez, -1), vez, ...Array.from({ length: ultimos }, (_, i) => addMonths(hoje, -i))];
  const soltos = d.bills.filter((b) => meses.includes(b.month) && b.valor > 0 && !b.repasse && !b.ajusteFatura && mesma(it.conta, b.conta));
  return {
    pagos: soltos.filter((b) => b.pago && !aindaVem(b)),
    aPagar: soltos.filter((b) => (!b.pago || aindaVem(b)) && (b.month === vez || (ultimos > 0 && b.month === hoje))),
    parcelas: d.recurring.find((r) => !r.anual && r.parcelas != null && contaNoMes(r, vez) && mesma(it.conta, r.conta)),
  };
}

export function contaDoAno(d: Doc, it: ContaAnual, today: string, origem = "app"): PassoDoAno {
  const hoje = monthKeyOf(today), nome = it.conta.slice(0, 60), mesDela = mesDe(it.anual);
  const ja = d.recurring.find((r) => r.anual && fold(r.conta).trim() === fold(nome).trim());
  // "já paguei 600", de 1.200, é uma parte; "já paguei 1.164" pode ser a conta com desconto ou só uma parte
  // na dúvida se ela pagou, vale só o que já está anotado ou marcado
  const duvida = it.desteAno === "duvida";
  let diz = duvida ? undefined : it.pago == null || it.desteAno ? it.desteAno : it.pago > it.valor - 0.005 ? "paga" : it.pago < it.valor * 0.7 ? "parte" : "quase";
  // a vez de agora, mesmo com o dia dela já passado ("todo ano em janeiro dia 5", dito em 10/01). Em fevereiro, "já paguei
  // 600" ou "ainda não paguei a deste ano" fala da de janeiro, que acabou de vencer, e não da do ano que vem
  const passou = addMonths(it.anual, -12);
  const venceu = passou < hoje && monthDiff(passou, hoje) < monthDiff(hoje, it.anual) && (diz === "parte" || diz === "quase" || (diz === "paga" && it.pago != null && monthDiff(passou, hoje) === 1) || ((diz === "aberta" || duvida) && passou.slice(0, 4) === hoje.slice(0, 4)));
  // o mês do ano mudou: é a mesma conta, corrigida. O que ela pagou nela no último ano vai junto, como gasto do dia em que pagou
  const outroMes = Boolean(ja && ja.inicio.slice(5, 7) !== it.anual.slice(5, 7));
  const pagouNela = ja && outroMes && diz !== "aberta" ? d.recurringPaid.filter((p) => p.recurringId === ja.id && p.pago && monthDiff(p.month, hoje) < 12) : [];
  // e é o pagamento da vez mais perto: o de março de 2027, corrigido para janeiro em fevereiro, é o de janeiro de 2027
  const paguei = pagouNela.map((p) => p.month).sort().at(-1), foiAnterior = paguei != null && paguei.slice(0, 4) !== it.anual.slice(0, 4) && monthDiff(passou, paguei) <= monthDiff(paguei, it.anual);
  const vez = venceu || passou === hoje || foiAnterior ? passou : it.anual;
  const nela: Bill[] = pagouNela.map((p) => {
    const em = p.paidAt ?? new Date().toISOString(), month = p.month > hoje ? hoje : p.month, dia = diaLocal(em);
    return { id: 0, month, conta: nome, tipo: "Fixa", dia: dia.slice(0, 7) === month ? parseISO(dia).d : null, valor: valorNoMes(ja!, p.month), pago: true, noCartao: false, origem, createdAt: em };
  });
  const marcada = Boolean(ja && d.recurringPaid.some((p) => p.recurringId === ja.id && p.month === vez && p.pago));
  const paga = Boolean(ja && !outroMes && diz !== "aberta" && (marcada || (ja.inicio.slice(0, 7) > vez && it.pago == null && !duvida && diz !== "fora" && diz !== "parte")));
  const procura = !paga && diz !== "fora" && (monthDiff(hoje, vez) <= 1 || it.pago != null || outroMes);
  const anotado = procura ? jaAnotado(d, it, vez, hoje, outroMes ? 3 : it.pago != null || venceu ? 2 : 0) : null;
  const iguais = it.pago == null ? anotado?.pagos.filter((b) => igual(b.valor, it.valor)) ?? [] : [];
  const pagos = nela.reduce((a, b) => a + b.valor, 0) > it.valor - 0.005 ? nela : [...nela, ...(iguais.length ? iguais.slice(-1) : anotado?.pagos ?? [])];
  const parcelas = pagos.length ? undefined : anotado?.parcelas;
  const soma = parcelas ? r2(parcelas.valor * parcelas.parcelas!) : r2(pagos.reduce((a, b) => a + b.valor, 0));
  // uma parte já estava paga: a mesma frase de novo não muda nada, e "já paguei a deste ano" é o resto que ela pagou
  const emPartes = Boolean(ja && !outroMes && soma > 0 && ja.valoresMes?.[vez] != null && igual(ja.valoresMes[vez] + soma, ja.valor));
  if (emPartes && !diz) diz = "parte";
  const disse = it.pago ?? (emPartes && diz === "paga" ? it.valor : null);
  // o que ela disse que pagou, se não for o que já está anotado; `novo` é o que ainda falta anotar
  const dito = parcelas || paga || disse == null || (soma > 0 && Math.abs(soma - disse) <= it.valor * 0.05) ? null : disse;
  const pago = Math.max(dito ?? 0, soma), novo = r2(Math.max(0, pago - soma));
  const dita = `${nome} ${paraReler(it.valor)} todo ano em ${mesDela}${it.dia ? ` dia ${it.dia}` : ""}`;
  const quando = pagos.length ? [...new Set(pagos.map((b) => formatDay(diaDoGasto(b))))].join(" e ") : "";
  const como = parcelas ? `em ${parcelas.parcelas}x` : `em ${quando}${pagos.every((b) => b.noCartao) ? ", no cartão" : ""}`;
  const pergunta = (line: string, sim: string, nao: string, botoes: BotaoConversa[]): PassoDoAno => {
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim, nao, semAnotar: true };
    return { line: `${line}${ja ? "" : " Ainda não cadastrei a de todo ano."}`, undo: [], month: hoje, botoes };
  };

  const longe = outroMes && pagos.some((b) => b.month !== vez && b.month !== addMonths(vez, -1));
  if (soma > 0 && !nela.length && (diz === "aberta" || soma > pago + 0.005 || (!diz && (longe || !igual(soma, it.valor))))) {
    const mesmo = `${dita}, já paguei a de ${mesDela} por ${paraReler(soma)}`, outro = `${dita}, fora o que já paguei`;
    return pergunta(`Você já tem *${money(soma)}* de ${nome} anotado ${como}. É a mesma conta?`, mesmo, outro,
      [{ titulo: "É o mesmo", texto: mesmo }, ...(soma < it.valor && !parcelas ? [{ titulo: "Foi uma parte", texto: `${dita}, já paguei uma parte` }] : []), { titulo: "É outro gasto", texto: outro }]);
  }
  if (diz === "quase" && !parcelas && !paga) {
    const inteira = `${dita}, já paguei a de ${mesDela} por ${paraReler(it.pago!)}`, parte = `${dita}, já paguei uma parte de ${paraReler(it.pago!)}`;
    return pergunta(`Os *${money(it.pago!)}* foram a conta inteira de ${mesDela}?`, inteira, parte, [{ titulo: "Foi a inteira", texto: inteira }, { titulo: "Foi uma parte", texto: parte }]);
  }

  const parte = diz === "parte" && pago > 0 && pago < it.valor - 0.005, falta = r2(it.valor - (parte ? pago : 0));
  const quitou = !parte && diz !== "aberta" && (soma > 0 || (!paga && (dito != null ? monthDiff(hoje, vez) <= 1 : diz === "paga" && vez === hoje)));
  // o gasto do próprio mês vira a conta paga. O do cartão, o de outro mês, o que saiu do separado e o que o banco já
  // descontou ficam onde estão, para o livre e o saldo não mudarem: a conta começa a valer no ano que vem
  const conf = d.saldos.at(-1), vira = !nela.length && pagos.length > 0 && pagos.every((b) => b.month === vez && !b.noCartao && !b.doDono && !(conf && antesDaConferencia(b, conf.em)));
  const fica = quitou && soma > 0 && !vira;
  // a de janeiro, dita em fevereiro: a conta de todo ano só começa no ano que vem, e o que falta deste entra nas contas de agora
  const solta = venceu && !quitou && !paga && !(ja && !outroMes && contaNoMes(ja, vez));
  const comeca = fica ? addMonths(vez, 12) : solta ? it.anual : quitou || diz === "parte" || diz === "aberta" || duvida ? vez : it.anual;
  // o que ela ia pagar neste mês, com o mesmo valor (ou com o que faltava), também é esta conta
  const eOque = (b: Bill) => (quitou ? igual(b.valor, r2(it.valor - soma)) : igual(b.valor, falta) || igual(b.valor, it.valor) || (solta && fold(b.conta) === fold(nome)));
  const previsto = paga ? undefined : anotado?.aPagar.find((b) => !b.noCartao && eOque(b));
  const dia = it.dia ?? ja?.dia ?? previsto?.dia ?? null;

  const undo: UndoOp[] = [];
  let conta: Recurring;
  if (ja) {
    conta = ja;
    undo.push({ op: "restoreRecurring", row: { ...ja, ...(ja.valoresMes ? { valoresMes: { ...ja.valoresMes } } : {}) } });
    // apagada antes, e agora cadastrada de novo: volta a valer
    delete ja.fim;
    // mesmo mês do ano: o valor novo vale daqui em diante, e os anos que passaram (e o já pago) ficam como eram
    if (!outroMes) {
      ops.mudarValorFixa(d, ja.id, it.valor, paga || quitou ? addMonths(vez, 1) : hoje);
      ja.dia = dia;
      if (fica ? ja.inicio.slice(0, 7) === vez : !paga && ja.inicio.slice(0, 7) > comeca) ja.inicio = `${comeca}-01`;
      // estava como paga, e ela disse que não pagou
      if (diz === "aberta" && marcada) undo.push(...desmarcar(d, `rec:${ja.id}:${vez}`, vez, today, () => ops.setRecurringPaid(d, ja.id, vez, false)));
      // o que contava como parte dela já não é
      if ((diz === "aberta" && marcada) || (diz === "fora" && !paga)) delete ja.valoresMes?.[vez];
    } else {
      Object.assign(ja, { valor: it.valor, dia, inicio: `${comeca}-01` });
      delete ja.valoresMes;
      for (const p of pagouNela) undo.push(...ops.setRecurringPaid(d, ja.id, p.month, false));
      for (const b of nela) {
        undo.push(...ops.addBill(d, b));
        d.bills.at(-1)!.createdAt = b.createdAt;
      }
    }
  } else {
    const nova = ops.addRecurring(d, { conta: nome, valor: it.valor, inicio: `${previsto && !solta && !quitou ? vez : comeca}-01`, parcelas: null, tipo: "Fixa", dia, categoria: vira ? pagos[0].categoria ?? null : null, anual: true });
    undo.push(...nova.undo);
    conta = d.recurring.find((r) => r.id === nova.id)!;
  }
  // o que ela já pagou e não estava anotado
  if (novo > 0 && (parte || fica)) undo.push(...ops.addBill(d, { month: hoje, conta: nome, dia: parseISO(today).d, valor: novo, pago: true, origem, categoria: conta.categoria ?? null }));
  if (parte && !solta) conta.valoresMes = { ...conta.valoresMes, [vez]: falta };
  if (quitou && !fica) {
    if (pago > 0 && (conta.valoresMes?.[vez] != null || !igual(pago, it.valor))) conta.valoresMes = { ...conta.valoresMes, [vez]: pago };
    undo.push(...ops.setRecurringPaid(d, conta.id, vez, true));
    if (soma > 0) for (const b of pagos) undo.push(...ops.deleteBill(d, b.id));
  }
  if (previsto) undo.push(...(solta ? ops.updateBill(d, previsto.id, { valor: falta }) : ops.deleteBill(d, previsto.id)));
  else if (solta) undo.push(...ops.addBill(d, { month: hoje, conta: nome, dia: it.dia && it.dia >= parseISO(today).d ? it.dia : null, valor: falta, pago: false, tipo: "Fixa", origem, previsto: true }));

  const texto = `${nome} · ${money(it.valor)} todo ano em ${mesDela}${dia && (it.dia || previsto) ? `, dia ${dia}` : ""}${ja ? " · atualizada" : ""}`;
  const porMes = r2(it.valor / 12), desta = vez.slice(0, 4) === hoje.slice(0, 4) ? "A deste ano" : `A de ${mesDela}`, onde = solta ? hoje : vez;
  if (paga || quitou) {
    const prox = proximaVezNoAno(conta, paga || !fica ? addMonths(vez, 1) : hoje) ?? addMonths(vez, 12);
    const com = soma > 0 ? `, com os ${money(soma)} que você anotou ${como}: não contei de novo` : pago > 0 && !igual(pago, it.valor) ? `, por ${money(pago)}` : "";
    return { line: `${texto}\n${desta} já está paga${com}. A próxima é em ${mesDe(prox)} de ${prox.slice(0, 4)}, e eu aviso 60 dias antes. Separando *${money(porMes)}* por mês, ela chega sem apertar.`, undo, month: it.anual, feito: texto };
  }
  const juntei = previsto && !solta ? `\nJuntei com os ${money(previsto.valor)} que você já tinha previsto, para não contar duas vezes.` : "";
  if (parte) {
    const anotei = !novo ? ` ${como}` : ` (${soma > 0 ? `${money(novo)} ` : ""}anotei agora, nos gastos de hoje)`;
    return { line: `${texto}${juntei}\nVocê já pagou ${money(pago)}${anotei}: faltam *${money(falta)}* neste ano, nas contas de ${mesDe(onde)}.`, undo, month: onde, feito: texto };
  }
  const meses = Math.max(1, monthDiff(hoje, it.anual)), ate = r2(it.valor / meses);
  const guardar = it.anual === hoje ? `Ela entra nas contas deste mês. Para a do ano que vem, separe *${money(porMes)}* por mês.` : meses < 12 ? `Até ${mesDela} são ${meses} ${meses === 1 ? "mês" : "meses"}: separando *${money(ate)}* por mês, ela chega sem apertar. Depois, ${money(porMes)} por mês dá conta do ano seguinte.` : `Separando *${money(porMes)}* por mês, ela chega sem apertar.`;
  // disse que pagou, mas não deu para saber quanto ou qual: fica em aberto, e pergunta
  const pergunte = duvida || diz === "parte" || (diz === "paga" && monthDiff(hoje, vez) < monthDiff(passou, hoje));
  const perto = pergunte && (solta || monthDiff(hoje, vez) <= 1), meia = `${dita}, já paguei ${paraReler(Math.round(it.valor / 2))}`, tudo = `paguei ${art(nome)} ${minusc(nome)} ${paraReler(it.valor)}`;
  const aberta = diz === "aberta" || pergunte ? `${desta} está em aberto${solta ? `, nas contas de ${mesDe(hoje)}` : ""}.${perto ? ` Se já pagou tudo, mande *${tudo}*. Se foi uma parte, mande *${meia}*.` : pergunte ? ` Se já pagou, me diga quanto: *${meia}*.` : ""} ` : "";
  // "já paguei", "1200": a resposta curta, logo em seguida, é desta conta (fraseCompletada, em iniciativa.ts)
  if (perto) d.esperando = { nome, entrada: false, em: new Date().toISOString(), sim: `já ${tudo}`, frase: `${dita}, já paguei {v}` };
  // em fevereiro, "já paguei" é a de janeiro
  if (diz === "paga" && !pergunte) return { line: `${texto}\n${passou.slice(0, 4) === hoje.slice(0, 4) ? "A deste ano" : `A de ${mesDela}`} já está paga. A próxima é em ${mesDela} de ${it.anual.slice(0, 4)}.`, undo, month: it.anual, feito: texto };
  return { line: `${texto}${juntei}\n${aberta}Entra só em ${mesDela}, em Contas fixas → Uma vez por ano, e eu aviso 60 dias antes. ${guardar}`, undo, month: aberta ? onde : it.anual, feito: texto };
}

/** A conta de todo ano que cai no mês que vem e ainda não foi paga, com quanto falta dela. */
const doMesQueVem = (d: Doc, dito: string, prox: string) => d.recurring.filter((x) => x.anual && contaNoMes(x, prox) && !d.recurringPaid.some((p) => p.recurringId === x.id && p.month === prox && p.pago) && mesma(dito, x.conta)).map((x) => ({ x, falta: valorNoMes(x, prox) }));
/** "paguei 1.200 de IPVA" em 30/12, com o IPVA de todo ano em janeiro ainda a pagar: é o de janeiro, pago antes. O nome da conta com o mês. */
export function anualDoMesQueVem(d: Doc, dito: string, valor: number, hoje: string): string | null {
  const prox = addMonths(hoje, 1), achadas = doMesQueVem(d, dito, prox).filter(({ falta }) => valor >= falta * 0.7 && valor <= falta * 2);
  return achadas.length === 1 ? `${achadas[0].x.conta} de ${mesDe(prox)}` : null;
}
/** "paguei 400 de IPVA" em janeiro, com o de fevereiro sendo pago em partes: é mais uma. Falta menos, para o total do ano não dobrar. */
export function maisUmaParte(d: Doc, dito: string, valor: number, hoje: string): { undo: UndoOp[]; line: string } | null {
  const prox = addMonths(hoje, 1), achadas = doMesQueVem(d, dito, prox).filter(({ x, falta }) => falta < x.valor && valor < falta - 0.005);
  if (achadas.length !== 1) return null;
  const { x, falta } = achadas[0], resta = r2(falta - valor);
  const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...x, valoresMes: { ...x.valoresMes } } }];
  x.valoresMes = { ...x.valoresMes, [prox]: resta };
  return { undo, line: `\nMais uma parte da conta *${x.conta}* de ${mesDe(prox)}: faltam *${money(resta)}*.` };
}

/**
 * O cérebro não tem como dizer "todo ano": a conta virava de todo mês, e "não sei se já paguei" saía paga. O que é da conta do ano
 * (ela e o pagamento) fica como o app leu, pela mesma conferência de sempre; o resto da mensagem é dele.
 */
export function comContaDoAno(dele: Intent[], lido: Intent[]): Intent[] {
  // o nome que ele deu vale quando só tira a sobra da frase ("O ipva que chegou" é o IPVA). "Seguro" não tira o "do carro"
  const doApp = lido.map((a) => {
    if (a.kind !== "contaFixa" || !a.anual) return a;
    const f = fold(a.conta), limpo = dele.find((i) => i.kind === "contaFixa" && igual(i.valor, a.valor) && fold(i.conta).split(" ").every((p) => ` ${f} `.includes(` ${p} `)));
    return limpo?.kind === "contaFixa" && limpo.conta.length < a.conta.length && !f.startsWith(`${fold(limpo.conta)} d`) ? { ...a, conta: limpo.conta } : a;
  });
  const anuais = doApp.filter((i): i is ContaAnual => i.kind === "contaFixa" && Boolean(i.anual));
  const nome = (i: Intent) => (i.kind === "contaFixa" || i.kind === "contaAvulsa" ? i.conta : i.kind === "pagar" || i.kind === "gasto" || i.kind === "gastoPrevisto" ? i.descricao : "");
  const dela = (i: Intent) => Boolean(nome(i)) && anuais.some((a) => mesma(a.conta, nome(i)) || (i.kind === "contaFixa" && !i.anual && i.parcelas == null && igual(i.valor, a.valor) && !doApp.some((x) => nome(x) && mesma(nome(x), i.conta))));
  return anuais.length ? [...doApp.filter(dela), ...dele.filter((i) => !dela(i))] : dele;
}
