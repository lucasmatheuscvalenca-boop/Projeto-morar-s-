// O dinheiro com data: o que ainda vai entrar e o que ainda vai sair, dia a dia, neste mês e nos próximos. É com isto
// que o conselho diz "espere até 5 de janeiro" em vez de só "cabe" ou "não cabe".
// O que varia (comissão, participação, reembolso) entra pelo valor cauteloso e marcado: nunca como dinheiro certo.
// Função pura (sem servidor), testada em tests/fontes.test.ts.
import { addMonths, daysInMonth, isoDate, monthDiff, monthKeyOf, parseISO } from "./dates";
import { donoDeTodoMes, foraDoDiaADia, type DadosDoDono } from "./destinoDoDono";
import { chaveDoDono, faltaComDono } from "./dinheiroComDono";
import { computeAll, datasNoMes, fixoDeTodoMes, type Computed, type Dataset, type MonthView } from "./finance";
import { quedasDoMes, type FonteRenda } from "./fontes";
import { refDoGanho } from "./ganhosDeAntes";
import { r2 } from "./money";
import type { Doc } from "./store";

export interface Movimento {
  data: string;
  nome: string;
  /** entra: positivo · sai: negativo */
  valor: number;
  /** o valor muda todo mês: aqui vai o cauteloso */
  varia?: true;
  /** cai, mas ninguém sabe quanto */
  semValor?: true;
  /** ela disse que acha que vem (fontes.ts, `previsto`) */
  previsto?: true;
  /** entra, mas ela já disse para onde vai ("a comissão é para a viagem"): não é dinheiro para o dia a dia */
  comDono?: true;
  /** com dono: para onde vai, e se é para guardar */
  para?: string;
  guarda?: true;
  /** com dono, e ela não disse o dia: a `data` é só o fim do mês */
  semDia?: true;
  /** já passou do dia: a conta que venceu e não foi paga, ou o dinheiro que era para ter caído e ela não disse se caiu. O dia que era (em `data` vai hoje) */
  atrasada?: string;
  /** a conta que ela vai pagar em outro mês ("só dia 10 de fevereiro"): o mês (AAAA-MM) de que ela é, e de cujo livre já saiu */
  de?: string;
}

type DadosDaAgenda = Pick<Doc, "settings" | "incomes" | "historico"> & { fontes?: FonteRenda[] } & Partial<DadosDoDono>;

/** Tudo que entra e sai com data, de hoje até o fim do último mês pedido, em ordem. */
export function proximosMovimentos(d: DadosDaAgenda, ds: Dataset, c: Computed, hoje: string, quantos = 3): Movimento[] {
  const atual = monthKeyOf(hoje);
  const keys = Array.from({ length: quantos }, (_, k) => addMonths(atual, k));
  const faltam = keys.filter((k) => !c.months.some((m) => m.key === k));
  // o mês que ainda não existe é calculado como vai ficar (contas fixas, parcelas e faturas)
  const cheio = faltam.length ? computeAll({ ...ds, months: [...ds.months, ...faltam.map((key) => ({ key, guardado: null }))] }, hoje) : c;
  const out: Movimento[] = [];
  for (const key of keys) {
    const { y, m } = parseISO(`${key}-01`);
    const ultimo = daysInMonth(y, m);
    const em = (dia: number | null | undefined) => {
      const dt = isoDate(y, m, Math.min(ultimo, Math.max(1, dia ?? ultimo)));
      // o que atrasou neste mês vai com a data de hoje (o dinheiro que não caiu não entra em conta nenhuma: vai marcado com `atrasada`)
      return dt < hoje ? hoje : dt;
    };
    const venceu = (dia: number | null | undefined): Partial<Movimento> => {
      const dt = dia ? isoDate(y, m, Math.min(ultimo, dia)) : null;
      return dt && dt < hoje ? { atrasada: dt } : {};
    };
    const poe = (data: string, nome: string, valor: number, extra: Partial<Movimento> = {}) => {
      if (Math.abs(valor) >= 0.005 || extra.semValor) out.push({ data, nome, valor: r2(valor), ...extra });
    };
    const mv: MonthView | undefined = cheio.months.find((x) => x.key === key);
    const montado = c.months.some((x) => x.key === key) && Boolean(mv?.incomes.some((i) => !i.auto));
    // o último mês conhecido antes deste: "emprego novo a partir de janeiro" também vale em fevereiro
    const modelo = montado ? mv : [...c.months].reverse().find((x) => x.key <= key && x.incomes.some(fixoDeTodoMes));
    for (const i of modelo?.incomes ?? []) {
      if (i.auto || (!montado && !fixoDeTodoMes(i))) continue;
      const dia = i.dia ?? (i.tipo === "Fixo" ? d.settings.diaFixo : null);
      const cai = montado ? i.falta : i.ganho, dele = montado ? faltaComDono(i) : donoDeTodoMes(d.separa, i) ? i.ganho : 0;
      // (o do próprio dia, com ela já tendo dito que não caiu, também atrasou)
      poe(em(dia), i.descricao, cai - dele, montado && dia && em(dia) === hoje && refDoGanho(i.id) in (ds.aindaDevo ?? {}) ? { atrasada: isoDate(y, m, Math.min(ultimo, dia)) } : venceu(dia));
      if (i.dono) poe(em(dia), i.descricao, dele, { comDono: true, para: i.dono.para, ...(dia ? {} : { semDia: true as const }), ...(i.dono.guardado != null ? { guarda: true as const } : {}) });
    }
    // "a comissão é para a viagem" vale também para a que ainda vai cair. O que paga uma conta do mês continua contando
    const pagas = new Map<string, number>(), daConta = (k: string, v: number) => pagas.set(k, r2((pagas.get(k) ?? 0) + v));
    for (const i of mv?.incomes ?? []) if (i.dono?.contas) daConta(chaveDoDono(i.dono.para), i.dono.contas);
    for (const q of quedasDoMes(d.fontes, d, key, hoje)) {
      const extra: Partial<Movimento> = { varia: true, ...(q.valor == null ? { semValor: true as const } : {}), ...(q.previsto ? { previsto: true as const } : {}) };
      const v = q.valor ?? 0, dono = foraDoDiaADia(d, mv, q.fonte.nome, v, (para) => pagas.get(chaveDoDono(para)) ?? 0);
      if (!dono) { poe(q.data, q.fonte.nome, v, extra); continue; }
      if (dono.fora < v) { poe(q.data, q.fonte.nome, v - dono.fora, extra); daConta(chaveDoDono(dono.para), r2(v - dono.fora)); }
      poe(q.data, q.fonte.nome, dono.fora, { ...extra, comDono: true, para: dono.para, ...(q.semDia ? { semDia: true as const } : {}), ...(dono.guarda ? { guarda: true as const } : {}) });
    }
    for (const rv of mv?.recorrentes ?? []) {
      if (rv.pago) continue;
      if (rv.recurring.semana != null) {
        const datas = datasNoMes(rv.recurring.semana, key, rv.recurring.inicio);
        for (const dt of datas) poe(dt < hoje ? hoje : dt, rv.recurring.conta, -(rv.valor / Math.max(1, datas.length)));
      } else poe(rv.vence ?? em(rv.recurring.dia), rv.recurring.conta, -rv.valor, rv.vence ? { de: key } : venceu(rv.recurring.dia));
    }
    for (const b of mv?.avulsas ?? []) if (!b.pago) poe(b.vence ?? em(b.dia), b.conta, -(b.valor - (b.pagoParcial ?? 0)), b.vence ? { de: key } : venceu(b.dia));
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor);
}

/** O dia a dia de um mês: o que foi gasto fora das contas fixas, da fatura e das parcelas. */
export function diaADiaDoMes(m: MonthView, previsaoDaFatura: boolean): number {
  const soltos = m.avulsas.filter((b) => !b.fatura && b.tipo !== "Fixa" && b.valor > 0 && (b.pago || !b.previsto)).reduce((a, b) => a + b.valor, 0);
  return soltos + (previsaoDaFatura ? 0 : m.comprasCartao.filter((b) => b.valor > 0 && !b.parcelas).reduce((a, b) => a + b.valor, 0));
}

/**
 * Quanto a pessoa costuma gastar por mês no dia a dia (comida, transporte, lazer), pela média dos últimos meses fechados.
 * Os gastos do cartão contam só quando não há uma previsão da fatura nas contas fixas (senão contariam duas vezes).
 * Null: ainda não há mês fechado para saber.
 */
export function gastoNoDiaADia(d: Pick<Doc, "settings" | "recurring">, c: Computed, hoje: string): number | null {
  const atual = monthKeyOf(hoje);
  const comeco = d.settings.comecoEm;
  const fechados = c.months.filter((m) => m.key < atual && monthDiff(m.key, atual) <= 3 && (!comeco || comeco.slice(0, 7) < m.key || (comeco.slice(0, 7) === m.key && Number(comeco.slice(8, 10)) <= 5)));
  if (!fechados.length) return null;
  const previsaoDaFatura = c.overview.atual?.recorrentes.some((r) => r.previsaoFatura != null) ?? false;
  const tot = fechados.map((m) => diaADiaDoMes(m, previsaoDaFatura));
  // um mês só com poucos gastos anotados não diz como a pessoa vive
  const media = r2(tot.reduce((a, b) => a + b, 0) / tot.length);
  return media >= 50 ? media : null;
}
