// Aba "Plano": o que vem pela frente. Função pura, testada em tests/plano.test.ts.
import { addMonths, monthDiff, monthKeyOf, monthShort } from "./dates";
import { donoDeTodoMes } from "./destinoDoDono";
import { cobertoNoMes } from "./dinheiroComDono";
import { comOsMeses, computeResumo, faturasDoMes, fixoDeTodoMes, recurringForMonth, type Computed, type Dataset, type IncomeView } from "./finance";
import { r2 } from "./money";

export interface Meta {
  id: number;
  nome: string;
  alvo: number;
  /** Mês final, AAAA-MM. */
  prazo: string;
  /** Quanto já tem guardado para esta meta. */
  atual: number;
}

export interface PlanoMes {
  key: string;
  short: string;
  contas: number;
  /** Só o que já está lançado no mês (sem a comissão que ainda não existe); se o mês não foi criado, o fixo. */
  entraFixo: number;
  /** Com a média de ganhos dos meses fechados (nunca menos que o já lançado). */
  entraMedia: number | null;
  /** das contas, a parte que o dinheiro separado paga ("a comissão é para a viagem", e a viagem foi no cartão): não sai do que entra */
  doSeparado?: number;
  sobraFixo: number;
  sobraMedia: number | null;
  guardarFixo: number;
  guardarMedia: number | null;
}

export interface ParcelaFim {
  conta: string;
  valor: number;
  ultima: string; // mês da última parcela
  libera: string; // mês em que o valor sobra
  parcelas: number;
}

export interface Plano {
  atual: string;
  meses: PlanoMes[];
  fixo: number;
  media: number | null;
  mesesFechados: number;
  totais: { contas: number; sobraFixo: number; sobraMedia: number | null };
  parcelas: ParcelaFim[];
  liberaAteFim: number;
  reserva: {
    meta: number;
    atual: number;
    pct: number | null;
    falta: number;
    prontaMedia: string | null;
    prontaFixo: string | null;
  };
  metas: (Meta & { pct: number; meses: number; porMes: number; atrasada: boolean })[];
}

/** Quantos meses de "ritmo" para cobrir "falta", contando a partir do mês seguinte. */
function prontaEm(atual: string, falta: number, ritmo: number | null): string | null {
  if (falta <= 0.004) return atual;
  if (!ritmo || ritmo <= 0) return null;
  const n = Math.ceil(falta / ritmo - 1e-9);
  return n > 600 ? null : addMonths(atual, n);
}

export function computePlano(ds: Dataset, c: Computed, metas: Meta[] = [], n = 6): Plano {
  const s = ds.settings;
  const atual = monthKeyOf(c.today);
  const resumo = computeResumo(c.months, s);
  // a média do que entra para as contas: sem o que veio com dono nos meses que fecharam
  const fechados = c.months.filter((m) => m.status === "finalizado");
  const media = resumo.mediaGanhos == null ? null : resumo.mediaGanhos - fechados.reduce((a, m) => a + (m.donoEntrou ?? 0), 0) / fechados.length;

  // o ganho que já tem dono ("a comissão é para a viagem") não é dinheiro para as contas nem para sobrar
  const doMes = (i: IncomeView) => !i.dono?.separa, repete = (i: IncomeView) => fixoDeTodoMes(i) && !donoDeTodoMes(ds.separa, i);
  // Renda fixa: os ganhos "Fixo" do mês atual (ou do último mês que tenha)
  const comFixo = [...c.months].reverse().find((m) => m.key <= atual && m.incomes.some(fixoDeTodoMes));
  const fixo = r2(comFixo ? comFixo.incomes.filter(repete).reduce((a, i) => a + i.ganho, 0) : 0);

  // a compra que saiu do separado está na fatura, mas já saiu do livre quando ela separou
  const comDono = ds.bills.some((b) => b.doDono && (b.noCartao || b.month > atual)) ? comOsMeses(ds, c, Array.from({ length: n }, (_, k) => addMonths(atual, k + 1))) : null;
  const meses: PlanoMes[] = [];
  for (let k = 1; k <= n; k++) {
    const key = addMonths(atual, k);
    const view = c.months.find((m) => m.key === key);
    const recorrentes = recurringForMonth(ds, key, c.today).reduce((a, r) => a + r.valor, 0);
    const avulsas = ds.bills.filter((b) => b.month === key && !b.noCartao).reduce((a, b) => a + b.valor, 0);
    // as faturas de todos os cartões que vencem no mês também são contas dele (igual à tela do mês),
    // mesmo num mês que ainda não foi montado (compra parcelada no cartão)
    const fatura = faturasDoMes(ds, key);
    const contas = r2(recorrentes + avulsas + fatura);
    const doSeparado = cobertoNoMes(comDono?.months.find((m) => m.key === key));
    const lancado = view ? r2(view.incomes.filter((i) => !i.auto && doMes(i)).reduce((a, i) => a + i.ganho, 0)) : 0;
    // mês que ainda não existe: herda os ganhos fixos do último mês montado (como o app faz quando ele chega), VR incluído
    const modelo = view ? null : [...c.months].reverse().find((m) => m.key < key);
    const fixoDoMes = modelo ? r2(modelo.incomes.filter(repete).reduce((a, i) => a + i.ganho, 0)) : fixo;
    // mês já montado: vale o que está nele (antes o Plano mostrava o fixo de hoje e o Mês, o valor menor de janeiro)
    const entraFixo = view ? (comFixo?.key === atual && !view.incomes.some((i) => !i.auto) ? fixo : lancado) : fixoDoMes;
    const entraMedia = media == null ? null : r2(Math.max(entraFixo, media));
    const guardarFixo = r2(entraFixo * s.metaGuardar);
    const guardarMedia = entraMedia == null ? null : r2(entraMedia * s.metaGuardar);
    meses.push({
      key,
      short: monthShort(key),
      contas,
      entraFixo,
      entraMedia,
      guardarFixo,
      guardarMedia,
      ...(doSeparado ? { doSeparado } : {}),
      sobraFixo: r2(entraFixo - contas + doSeparado - guardarFixo),
      sobraMedia: entraMedia == null || guardarMedia == null ? null : r2(entraMedia - contas + doSeparado - guardarMedia),
    });
  }
  const fim = meses.length ? meses[meses.length - 1].key : atual;

  // Parcelas que terminam do mês atual até um ano à frente
  const parcelas: ParcelaFim[] = ds.recurring
    .filter((r) => r.parcelas != null && r.inicio && !(r.fim && r.fim < atual))
    .map((r) => {
      const ultima = addMonths(r.inicio.slice(0, 7), (r.parcelas as number) - 1);
      return { conta: r.conta, valor: r.valor, ultima, libera: addMonths(ultima, 1), parcelas: r.parcelas as number };
    })
    .filter((p) => p.ultima >= atual && monthDiff(atual, p.ultima) <= 12)
    .sort((a, b) => a.ultima.localeCompare(b.ultima) || a.conta.localeCompare(b.conta));
  const liberaAteFim = r2(parcelas.filter((p) => p.libera <= fim).reduce((a, p) => a + p.valor, 0));

  // Reserva de emergência
  const meta = c.overview.metaReserva;
  const guardado = c.overview.totalGuardado;
  const falta = r2(Math.max(0, meta - guardado));
  const reserva = {
    meta,
    atual: guardado,
    pct: meta === 0 ? null : Math.min(1, guardado / meta),
    falta,
    prontaMedia: media == null ? null : prontaEm(atual, falta, media * s.metaGuardar),
    prontaFixo: prontaEm(atual, falta, fixo * s.metaGuardar),
  };

  const metasView = metas.map((m) => {
    const meses = Math.max(1, monthDiff(atual, m.prazo));
    const faltaMeta = Math.max(0, m.alvo - m.atual);
    return {
      ...m,
      pct: m.alvo > 0 ? Math.min(1, m.atual / m.alvo) : 0,
      meses,
      porMes: r2(faltaMeta / meses),
      atrasada: m.prazo < atual && faltaMeta > 0,
    };
  });

  const soma = (f: (m: PlanoMes) => number) => r2(meses.reduce((a, m) => a + f(m), 0));
  return {
    atual,
    meses,
    fixo,
    media,
    mesesFechados: resumo.finalizados,
    totais: {
      contas: soma((m) => m.contas),
      sobraFixo: soma((m) => m.sobraFixo),
      sobraMedia: media == null ? null : soma((m) => m.sobraMedia ?? 0),
    },
    parcelas,
    liberaAteFim,
    reserva,
    metas: metasView,
  };
}
