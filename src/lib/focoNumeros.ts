// Os números do foco de cada pessoa (meuJeito.ts), tirados dos dados dela: a linha do topo do mês, o resumo da manhã e
// o quadro de quem conversa leem daqui, para dizerem o mesmo. Função pura, testada em tests/meu-jeito.test.ts.
import { diaADiaDoMes, gastoNoDiaADia } from "./agendaDinheiro";
import { contasAbertasDoMes } from "./contasAbertas";
import { addDays } from "./dates";
import type { Computed } from "./finance";
import { fraseDoFoco, type NumerosDoFoco } from "./meuJeito";
import { money } from "./money";
import { guardadoDaPessoa } from "./sobreMim";
import type { Doc } from "./store";

const r2 = (n: number) => Math.round(n * 100) / 100;

export function numerosDoFoco(d: Pick<Doc, "settings" | "recurring" | "metas"> & Partial<Doc>, c: Computed, hoje: string): NumerosDoFoco | null {
  const m = c.overview.atual;
  if (!m) return null;
  const devidas = d.dividas ?? [], pagas = d.dividasPagas ?? [];
  const falta = r2(devidas.reduce((a, x) => a + x.saldo, 0));
  const comeco = r2(devidas.reduce((a, x) => a + Math.max(x.comeco ?? x.saldo, x.saldo), 0) + pagas.reduce((a, x) => a + x.comeco, 0));
  // a meta mais perto do prazo entre as que ainda não chegaram lá
  const meta = [...d.metas].filter((x) => x.alvo > x.atual + 0.004).sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
  const abertas = contasAbertasDoMes(m).filter((a) => !a.previsto);
  const total = m.recorrentes.length + m.avulsas.filter((b) => (b.fatura || b.tipo === "Fixa" || !b.pago) && !(b.previsto && b.tipo === "Variável")).length;
  const proxima = abertas.filter((a) => a.data != null && a.data >= hoje).sort((a, b) => a.data!.localeCompare(b.data!))[0];
  return {
    dividas: devidas.length || pagas.length ? { falta, comeco, quantas: devidas.length } : null,
    guardado: { mes: r2(m.guardado ?? 0), metaMes: m.comeco ? 0 : r2(m.guardadoPrevisto), total: guardadoDaPessoa({ sobre: d.sobre, settings: d.settings }, r2(c.overview.totalGuardado)) },
    meta: meta ? { nome: meta.nome, atual: meta.atual, alvo: meta.alvo } : null,
    diaADia: { gasto: r2(diaADiaDoMes(m, m.recorrentes.some((r) => r.previsaoFatura != null))), costuma: gastoNoDiaADia(d, c, hoje) ?? 0 },
    contas: {
      pagas: Math.max(0, total - abertas.length), total, vencidas: abertas.filter((a) => a.data != null && a.data < hoje).length,
      proxima: proxima ? { nome: proxima.nome, quando: proxima.data === hoje ? "hoje" : proxima.data === addDays(hoje, 1) ? "amanhã" : `dia ${Number(proxima.data!.slice(8, 10))}` } : null,
    },
  };
}

/** O foco em uma frase, com os números de agora. Null: ela não tem foco, ou ainda não há o que dizer. */
export function focoEmFrase(d: Parameters<typeof numerosDoFoco>[0], c: Computed, hoje: string): string | null {
  const foco = d.jeito?.foco?.tipo, n = foco ? numerosDoFoco(d, c, hoje) : null;
  return foco && n ? fraseDoFoco(foco, n, money) : null;
}
