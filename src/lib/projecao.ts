// Saldo na conta dia a dia até o fim do mês: parte do saldo que o app espera hoje (a última conferência
// com o banco mais o que entrou e saiu desde então), soma os ganhos que vão cair, tira as contas que vão
// vencer e os gastos do dia a dia no ritmo de agora.
import { daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { datasNoMes, type Computed, type MonthView } from "./finance";
import { money, r2 } from "./money";
import { conferirSaldo } from "./saldo";
import type { Doc } from "./store";

export interface DiaSaldo {
  data: string;
  dia: number;
  saldo: number;
  /** o que entra e o que sai neste dia (sem os gastos do dia a dia) */
  eventos: { nome: string; valor: number }[];
}

export interface Projecao {
  base: number;
  /** gastos do dia a dia por dia (a média do mês até hoje) */
  porDia: number;
  dias: DiaSaldo[];
  menor: DiaSaldo;
  fim: DiaSaldo;
  /** o primeiro dia em que fica negativo (ou null) */
  negativoEm: DiaSaldo | null;
  /** quando foi a última conferência com o banco */
  conferidoEm: string;
}

/** null quando ainda não houve nenhuma conferência com o banco (sem ela não dá para saber o saldo). */
export function projecaoSaldo(c: Computed, m: MonthView, doc: Pick<Doc, "saldos" | "settings" | "emprestimos">, hoje: string): Projecao | null {
  if (m.key !== monthKeyOf(hoje) || !doc.saldos.length) return null;
  const comeco = doc.settings.comecoEm && /^\d{4}-\d{2}/.test(doc.settings.comecoEm) ? doc.settings.comecoEm.slice(0, 7) : null;
  const r = conferirSaldo(doc, c, 0, comeco).resultado;
  if (r.esperado == null) return null;
  const base = r.esperado;
  const { y, m: mo, d: hojeDia } = parseISO(hoje);
  const ultimo = daysInMonth(y, mo);
  const dia = (n: number | null | undefined) => Math.min(ultimo, Math.max(hojeDia, n ?? ultimo));
  const eventos = new Map<number, { nome: string; valor: number }[]>();
  const poe = (d: number, nome: string, valor: number) => {
    if (Math.abs(valor) < 0.005) return;
    eventos.set(d, [...(eventos.get(d) ?? []), { nome, valor: r2(valor) }]);
  };
  // ganhos que ainda vão cair (atrasados contam como hoje; sem dia, ficam de fora)
  for (const i of m.incomes) if (i.falta > 0.005 && i.dia != null) poe(dia(i.dia), i.descricao, i.falta);
  // contas que ainda não foram pagas: as fixas, as de toda semana, as avulsas e as faturas
  for (const rv of m.recorrentes) {
    if (rv.pago) continue;
    if (rv.recurring.semana != null) {
      const datas = datasNoMes(rv.recurring.semana, m.key, rv.recurring.inicio);
      for (const dt of datas) poe(dia(parseISO(dt).d), rv.recurring.conta, -(rv.valor / Math.max(1, datas.length)));
    } else poe(dia(rv.recurring.dia), rv.recurring.conta, -rv.valor);
  }
  for (const b of m.avulsas) if (!b.pago) poe(dia(b.dia), b.conta, -b.valor);
  // gastos do dia a dia: a média por dia do mês até hoje, nos dias que faltam (o de hoje já está anotado)
  const doDiaADia = m.avulsas.filter((b) => !b.fatura && b.tipo !== "Fixa" && b.pago).reduce((a, b) => a + b.valor, 0);
  const porDia = r2(doDiaADia / Math.max(1, hojeDia));
  const dias: DiaSaldo[] = [];
  let saldo = base;
  for (let d = hojeDia; d <= ultimo; d++) {
    const ev = eventos.get(d) ?? [];
    saldo = r2(saldo + ev.reduce((a, e) => a + e.valor, 0) - (d > hojeDia ? porDia : 0));
    dias.push({ data: isoDate(y, mo, d), dia: d, saldo, eventos: ev });
  }
  const menor = dias.reduce((a, b) => (b.saldo < a.saldo ? b : a), dias[0]);
  return { base, porDia, dias, menor, fim: dias[dias.length - 1], negativoEm: dias.find((x) => x.saldo < 0) ?? null, conferidoEm: doc.saldos[doc.saldos.length - 1].em };
}

/** A resposta da conversa: "como fica meu saldo até o fim do mês?" */
export function textoProjecao(p: Projecao | null, nomeMes: string): string {
  if (!p) return "Para eu prever o saldo dia a dia, preciso do saldo do banco uma vez. Mande, por exemplo: *saldo 1.090* (a soma das suas contas).";
  const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const linhas = [`*Saldo na conta até o fim de ${nomeMes}*`, `Hoje: ${money(p.base)} (pelo que foi anotado desde a última conferência).`];
  const marcos = p.dias.filter((d) => d.eventos.length).slice(0, 6);
  for (const d of marcos) linhas.push(`${ddmm(d.data)}: ${d.eventos.map((e) => `${e.nome} ${e.valor > 0 ? "+" : "−"}${money(Math.abs(e.valor))}`).join(", ")} → ${money(d.saldo)}`);
  if (p.negativoEm) linhas.push(`\nAtenção: no ritmo de agora (${money(p.porDia)} por dia), fica negativo no dia ${ddmm(p.negativoEm.data)}. O mais apertado é ${ddmm(p.menor.data)}: ${money(p.menor.saldo)}.`);
  else linhas.push(`\nNo ritmo de agora (${money(p.porDia)} por dia), termina o mês com *${money(p.fim.saldo)}*. O dia mais apertado é ${ddmm(p.menor.data)}: ${money(p.menor.saldo)}.`);
  return linhas.join("\n");
}
