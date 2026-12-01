// Conferir com o saldo do banco: compara o que você informa com o que o app espera
// desde a última conferência (o que entrou − o que saiu − o que foi guardado).
import type { Computed } from "./finance";
import { r2 } from "./money";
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

/** Calcula a conferência (sem gravar). */
export function conferirSaldo(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, saldo: number, /** mês em que a pessoa começou no app (AAAA-MM) */ comeco: string | null = null): { resultado: ResultadoSaldo; registro: ConferenciaSaldo } {
  const t = totaisDoApp(c);
  // dinheiro emprestado saiu da conta e o que voltou entrou (não é gasto nem ganho, mas mexe no saldo)
  for (const e of doc.emprestimos ?? []) {
    if (comeco && e.data.slice(0, 7) < comeco) continue;
    t.pago = r2(t.pago + e.valor);
    t.recebido = r2(t.recebido + e.devolvido);
  }
  const registro: ConferenciaSaldo = { em: new Date().toISOString(), saldo: r2(saldo), ...t };
  const ant = doc.saldos[doc.saldos.length - 1];
  // quem começou pelo app (com o que sobrou do mês anterior anotado como ganho): já na primeira dá para conferir
  if (!ant && comeco && t.recebido > 0) {
    const esperado = r2(t.recebido - t.pago - t.guardado);
    const diferenca = r2(saldo - esperado);
    return { resultado: { primeira: false, saldo, esperado, diferenca, desde: `${comeco}-01` }, registro: { ...registro, diferenca } };
  }
  if (!ant) return { resultado: { primeira: true, saldo, esperado: null, diferenca: null, desde: null }, registro: { ...registro, diferenca: null } };
  const esperado = r2(ant.saldo + (t.recebido - ant.recebido) - (t.pago - ant.pago) - (t.guardado - ant.guardado));
  const diferenca = r2(saldo - esperado);
  return { resultado: { primeira: false, saldo, esperado, diferenca, desde: ant.em }, registro: { ...registro, diferenca } };
}
