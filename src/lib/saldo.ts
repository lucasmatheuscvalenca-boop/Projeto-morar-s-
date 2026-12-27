// Conferir com o saldo do banco: compara o que você informa com o que o app espera
// desde a última conferência (o que entrou − o que saiu − o que foi guardado). A diferença acumula até ser
// explicada: anotar depois o gasto que faltava zera a diferença na conferência seguinte.
import { AJUSTE_LIVRE, guardadoNoMes, type Computed, type Income } from "./finance";
import { r2 } from "./money";
import { addMonths, monthName, TIMEZONE } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { aindaGuardado } from "./dinheiroComDono";
import { fold } from "./text";
import type { ConferenciaSaldo, Doc } from "./store";

/**
 * A conta dos totais que cada conferência guarda. 1 (as antigas, sem número): só os meses já começados.
 * 2: todos os meses, sem a sobra que passou de um mês para o outro. Cada conferência é comparada com a conta dela,
 * então as guardadas antes da mudança não pulam; a próxima já vem na conta nova.
 */
export const VERSAO_TOTAIS = 2;

/**
 * "Sobra de novembro" (fechar o mês com "passou para dezembro"): o dinheiro já estava na conta, não entra de novo.
 * As novas vêm marcadas; as de antes da marca, pelo nome que o fechamento dá (e só as que ele cria: sem observação,
 * do tipo Outro, no mês seguinte ao do nome; "recebi 500 sobra de outubro" anotado na conversa é dinheiro novo).
 */
export function sobraJaNaConta(i: Pick<Income, "descricao" | "month" | "tipo" | "obs" | "jaNaConta">): boolean {
  if (i.jaNaConta != null) return i.jaNaConta;
  const m = /^sobra de (\S+)$/i.exec(i.descricao.trim());
  return Boolean(m && i.tipo === "Outro" && i.obs == null && fold(m[1]) === fold(monthName(addMonths(i.month, -1))));
}

export function totaisDoApp(c: Computed, versao: number = VERSAO_TOTAIS): { recebido: number; pago: number; guardado: number } {
  // v1, a conta antiga (para comparar com as conferências guardadas antes): só os meses já começados. A sobra marcada
  // é sempre posterior a essas conferências, então já sai daqui também.
  // v2, todos os meses: o aluguel de janeiro pago em 31/12 saiu da conta em 31/12 (antes, só contava quando janeiro
  // começava, e o saldo de 1/1 caía de novo); a sobra que passou de um mês para o outro já estava na conta
  const ms = versao < 2 ? c.months.filter((m) => m.status !== "futuro") : c.months;
  const naConta = new Set(ms.map((m) => m.key));
  const ehSobra = versao < 2 ? (i: Income) => Boolean(i.jaNaConta) : sobraJaNaConta;
  // a sobra só sai quando o mês de onde ela veio está na conta (lá o dinheiro já entrou). Sem ele (quem começou
  // pelo app com "Sobra de outubro"), ela é o dinheiro que já estava no banco no começo e conta como entrada.
  const sobra = (m: Computed["months"][number]) =>
    (m.incomes ?? []).filter((i) => ehSobra(i) && naConta.has(addMonths(m.key, -1))).reduce((a, i) => a + i.recebido, 0);
  // o ajuste do livre corrige a conta do app: não entrou nem saiu dinheiro do banco
  const ajusteRecebido = (m: Computed["months"][number]) => (m.incomes ?? []).filter((i) => !i.auto && AJUSTE_LIVRE.test(i.descricao)).reduce((a, i) => a + i.recebido, 0);
  const ajustePago = (m: Computed["months"][number]) => (m.avulsas ?? []).filter((b) => b.pago && !b.fatura && AJUSTE_LIVRE.test(b.conta)).reduce((a, b) => a + b.valor, 0);
  return {
    recebido: r2(ms.reduce((a, m) => a + m.recebido - sobra(m) - ajusteRecebido(m), 0)),
    pago: r2(ms.reduce((a, m) => a + m.pago - ajustePago(m), 0)),
    // a compra no cartão com dinheiro da meta já saiu do guardado do mês; do banco, só quando a fatura for paga
    guardado: r2(ms.reduce((a, m) => a + guardadoNoMes(m) + (m.avulsas ?? []).reduce((s, b) => s + aindaGuardado(b), 0), 0)),
  };
}

/** A conta com que esta conferência foi guardada. */
const versaoDe = (x: Pick<ConferenciaSaldo, "v">) => x.v ?? 1;

export interface ResultadoSaldo {
  primeira: boolean;
  saldo: number;
  esperado: number | null;
  diferenca: number | null;
  desde: string | null;
}

/** Os totais do app com os empréstimos: o que saiu para alguém e o que voltou mexem no saldo (sem ser gasto nem ganho). */
function totaisComEmprestimos(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null, versao: number = VERSAO_TOTAIS) {
  const t = totaisDoApp(c, versao);
  for (const e of doc.emprestimos ?? []) {
    if (comeco && e.data.slice(0, 7) < comeco) continue;
    t.pago = r2(t.pago + e.valor);
    t.recebido = r2(t.recebido + e.devolvido);
  }
  return t;
}

const diaDa = (em: string) => new Date(em).toLocaleDateString("sv-SE", { timeZone: TIMEZONE });
/** Anotado depois da conferência, mas de um dia antes dela. */
export const antesDaConferencia = (b: Parameters<typeof diaDoGasto>[0], em: string): boolean => b.createdAt > em && diaDoGasto(b) < diaDa(em);
/**
 * Gasto anotado depois da conferência, mas de um dia anterior a ela ("uber 300 ontem", ou o extrato colado depois),
 * já estava no saldo que o banco mostrou: não sai de novo.
 */
function jaNoSaldoDoBanco(c: Computed, em: string): number {
  let total = 0;
  for (const m of c.months) {
    if (m.status === "futuro") continue;
    for (const b of m.avulsas) if (b.pago && !b.fatura && !AJUSTE_LIVRE.test(b.conta) && antesDaConferencia(b, em)) total += b.valor;
  }
  return r2(total);
}

/** Sem conferência com o banco: o que deve estar na conta só pelo que foi anotado (recebido menos pago e guardado). */
export function saldoPeloAnotado(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null = null): number {
  const t = totaisComEmprestimos(doc, c, comeco);
  return r2(t.recebido - t.pago - t.guardado);
}

/** O saldo da conta hoje, a partir do que o banco mostrou na última conferência e do que mudou desde então. */
export function saldoDeHoje(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null = null): number | null {
  const ant = doc.saldos[doc.saldos.length - 1];
  if (!ant) return null;
  // na mesma conta com que ela foi guardada
  const t = totaisComEmprestimos(doc, c, comeco, versaoDe(ant));
  const jaNoBanco = jaNoSaldoDoBanco(c, ant.em);
  return r2(ant.saldo + (t.recebido - ant.recebido) - (t.pago - ant.pago - jaNoBanco) - (t.guardado - ant.guardado));
}

/** Calcula a conferência (sem gravar). */
export function conferirSaldo(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, saldo: number, /** mês em que a pessoa começou no app (AAAA-MM) */ comeco: string | null = null): { resultado: ResultadoSaldo; registro: ConferenciaSaldo } {
  const t = totaisComEmprestimos(doc, c, comeco);
  const registro: ConferenciaSaldo = { em: new Date().toISOString(), saldo: r2(saldo), ...t, v: VERSAO_TOTAIS };
  const ant = doc.saldos[doc.saldos.length - 1];
  // quem começou pelo app (com o que sobrou do mês anterior anotado como ganho): já na primeira dá para conferir
  if (!ant && comeco && t.recebido > 0) {
    const esperado = r2(t.recebido - t.pago - t.guardado);
    const diferenca = r2(saldo - esperado);
    return { resultado: { primeira: false, saldo, esperado, diferenca, desde: `${comeco}-01` }, registro: { ...registro, diferenca } };
  }
  if (!ant) return { resultado: { primeira: true, saldo, esperado: null, diferenca: null, desde: null }, registro: { ...registro, diferenca: null } };
  // parte do que o app esperava na última conferência (não do saldo do banco): o que explica aquela diferença
  // e é anotado depois (um gasto de ontem, por exemplo) fecha a conta, em vez de virar uma diferença nova ao contrário.
  // Se a diferença foi lançada, o lançamento já entrou nos totais guardados: aí o ponto de partida é o saldo do banco.
  const base = ant.lancada || ant.diferenca == null ? ant.saldo : r2(ant.saldo - ant.diferenca);
  // a primeira conferência (sem diferença) parte do saldo do banco: o gasto de um dia anterior a ela, anotado depois
  // (o extrato colado depois, por exemplo), já estava nesse saldo e não sai de novo. Com a diferença lançada, o gasto
  // anotado depois continua contando: é o aviso de que ele e o "Gasto não anotado" são a mesma coisa.
  const jaNoBanco = !ant.lancada && ant.diferenca == null ? jaNoSaldoDoBanco(c, ant.em) : 0;
  // compara com a anterior na conta dela (a guardada antes da mudança, na conta antiga); a nova já vai na conta nova
  const ta = versaoDe(ant) === VERSAO_TOTAIS ? t : totaisComEmprestimos(doc, c, comeco, versaoDe(ant));
  const esperado = r2(base + (ta.recebido - ant.recebido) - (ta.pago - ant.pago - jaNoBanco) - (ta.guardado - ant.guardado));
  const diferenca = r2(saldo - esperado);
  return { resultado: { primeira: false, saldo, esperado, diferenca, desde: ant.em }, registro: { ...registro, diferenca } };
}
