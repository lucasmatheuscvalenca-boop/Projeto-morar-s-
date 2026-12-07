// Conferir com o saldo do banco: compara o que você informa com o que o app espera
// desde a última conferência (o que entrou − o que saiu − o que foi guardado). A diferença acumula até ser
// explicada: anotar depois o gasto que faltava zera a diferença na conferência seguinte.
import type { Computed } from "./finance";
import { r2 } from "./money";
import { TIMEZONE } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import type { ConferenciaSaldo, Doc } from "./store";

export function totaisDoApp(c: Computed): { recebido: number; pago: number; guardado: number } {
  const ms = c.months.filter((m) => m.status !== "futuro");
  return {
    recebido: r2(ms.reduce((a, m) => a + m.recebido, 0)),
    pago: r2(ms.reduce((a, m) => a + m.pago, 0)),
    guardado: r2(ms.reduce((a, m) => a + (m.guardado ?? 0), 0)),
  };
}

export interface ResultadoSaldo {
  primeira: boolean;
  saldo: number;
  esperado: number | null;
  diferenca: number | null;
  desde: string | null;
}

/** Os totais do app com os empréstimos: o que saiu para alguém e o que voltou mexem no saldo (sem ser gasto nem ganho). */
function totaisComEmprestimos(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null) {
  const t = totaisDoApp(c);
  for (const e of doc.emprestimos ?? []) {
    if (comeco && e.data.slice(0, 7) < comeco) continue;
    t.pago = r2(t.pago + e.valor);
    t.recebido = r2(t.recebido + e.devolvido);
  }
  return t;
}

/**
 * Gasto anotado depois da conferência, mas de um dia anterior a ela ("uber 300 ontem", ou o extrato colado depois),
 * já estava no saldo que o banco mostrou: não sai de novo.
 */
function jaNoSaldoDoBanco(c: Computed, em: string): number {
  const diaDaConferencia = new Date(em).toLocaleDateString("sv-SE", { timeZone: TIMEZONE });
  let total = 0;
  for (const m of c.months) {
    if (m.status === "futuro") continue;
    for (const b of m.avulsas) if (b.pago && !b.fatura && b.createdAt > em && diaDoGasto(b) < diaDaConferencia) total += b.valor;
  }
  return r2(total);
}

/** O saldo da conta hoje, a partir do que o banco mostrou na última conferência e do que mudou desde então. */
export function saldoDeHoje(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null = null): number | null {
  const ant = doc.saldos[doc.saldos.length - 1];
  if (!ant) return null;
  const t = totaisComEmprestimos(doc, c, comeco);
  const jaNoBanco = jaNoSaldoDoBanco(c, ant.em);
  return r2(ant.saldo + (t.recebido - ant.recebido) - (t.pago - ant.pago - jaNoBanco) - (t.guardado - ant.guardado));
}

/** Calcula a conferência (sem gravar). */
export function conferirSaldo(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, saldo: number, /** mês em que a pessoa começou no app (AAAA-MM) */ comeco: string | null = null): { resultado: ResultadoSaldo; registro: ConferenciaSaldo } {
  const t = totaisComEmprestimos(doc, c, comeco);
  const registro: ConferenciaSaldo = { em: new Date().toISOString(), saldo: r2(saldo), ...t };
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
  const esperado = r2(base + (t.recebido - ant.recebido) - (t.pago - ant.pago - jaNoBanco) - (t.guardado - ant.guardado));
  const diferenca = r2(saldo - esperado);
  return { resultado: { primeira: false, saldo, esperado, diferenca, desde: ant.em }, registro: { ...registro, diferenca } };
}
