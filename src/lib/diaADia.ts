// O livre do mês (o número que diminui a cada gasto) e o "dia a dia": os gastos pequenos que mais pesam no mês.
import { daysInMonth, monthKeyOf, parseISO } from "./dates";
import type { BillView, Computed, MonthView } from "./finance";
import { r2 } from "./money";
import { gastosDoDia } from "./diaDoGasto";
import type { Aperto } from "./projecao";

/** O mês de hoje ainda não tem nenhum ganho, nem previsto: sem ele não dá para dizer quanto sobra. */
export function semGanhoNoMes(m: Pick<MonthView, "key" | "ganhos">, hoje: string): boolean {
  return m.key === monthKeyOf(hoje) && m.ganhos <= 0.004;
}

/** O pedido do ganho, no lugar de um "livre" negativo que assusta quem acabou de chegar (ou o mês que acabou de virar). */
export const FALTA_GANHO = "Para eu dizer quanto ainda dá para gastar, mande quanto você ganha. Por exemplo: *recebo 3000 dia 5* ou *recebi 300 hoje*.";

/** Do gasto, a parte que saiu do livre: sem o que ela já tinha separado para isto. */
const doLivre = (b: Pick<BillView, "valor" | "doDono">): number => b.valor - (b.doDono?.valor ?? 0);

/** Livre no mês: o que entra menos as contas e o guardado. Começa cheio e cai a cada gasto. */
export function livreDoMes(m: MonthView): { livre: number; inicial: number; gastos: number } {
  // no primeiro mês começado no fim, o dinheiro já tinha ido: reserva só o que foi guardado de fato
  const reserva = m.comeco ? m.guardado ?? 0 : Math.max(m.guardado ?? 0, m.guardadoPrevisto);
  const livre = r2(m.restantePrevisto - reserva);
  // os gastos do dia a dia (não as contas fixas nem a fatura): somando de volta, é o livre do começo do mês
  // (o que saiu do que ela tinha separado, "gastei 300 na viagem", nunca esteve neste livre)
  const gastos = r2(m.avulsas.filter((b) => !b.fatura).reduce((s, b) => s + doLivre(b), 0));
  return { livre, inicial: r2(livre + gastos), gastos };
}

/**
 * Pagando tudo, quanto sobra no mês sem guardar nada, e quanto disso está separado para guardar. O livre já vem sem
 * essa parte: livre negativo com sobra positiva quer dizer que as contas cabem, e só o que ia guardar não cabe inteiro.
 */
export interface SobraDoMes { sobra: number; separado: number; /** do separado, o que ela já guardou neste mês */ guardado: number }
export function sobraDoMes(m: MonthView): SobraDoMes {
  const sobra = r2(m.restantePrevisto);
  return { sobra, separado: r2(Math.max(0, sobra - livreDoMes(m).livre)), guardado: r2(Math.max(0, m.guardado ?? 0)) };
}

/** O livre conta com dinheiro que ainda não caiu? (o que falta cair e já tem dono não está nele) */
export const livreEsperaDinheiro = (m: Pick<MonthView, "aReceber" | "donoEntrou" | "donoCaiu">): boolean => m.aReceber - ((m.donoEntrou ?? 0) - (m.donoCaiu ?? 0)) > 0.004;

/** Dias que faltam no mês, contando hoje (0 se o mês acabou). */
export function diasAteFim(m: MonthView, hoje: string): number {
  const [y, mo] = m.key.split("-").map(Number);
  const ultimo = daysInMonth(y, mo);
  if (m.status === "finalizado") return 0;
  if (m.status === "futuro") return ultimo;
  return Math.max(1, ultimo - parseISO(hoje).d + 1);
}

/** O dia de hoje no mês: o que já saiu, quanto dava para gastar e quanto dá por dia daqui até o fim. */
export interface HojeDoMes {
  /** os gastos de hoje (também os no cartão) */
  itens: ReturnType<typeof gastosDoDia<MonthView>>;
  /** o que os gastos de hoje tiraram do livre deste mês: é o que conta contra o limite do dia */
  gasto: number;
  /** quanto dava para gastar hoje: o livre de antes dos gastos de hoje dividido pelos dias que faltam (com hoje) */
  limite: number;
  /** compras de hoje no cartão que vão para a fatura de um mês que vem (não tiram do livre deste mês) */
  noCartaoDepois: number;
  /** o livre de agora dividido pelos dias que faltam: cai a cada gasto (com aperto, o que está na conta até o dinheiro cair) */
  porDia: number;
  dias: number;
  /** com aperto: o dia em que o próximo dinheiro cai (até lá, o valor do dia vem do que está na conta) */
  entra: number | null;
  /** o que saiu hoje e já estava previsto ("quarta vou gastar 200 no mercado"): já tinha saído do livre, não conta no
   *  limite (o que passou do previsto conta, e está em "gasto") */
  previsto: number;
}

/**
 * O "hoje" do mês, igual no app, no WhatsApp e nos avisos. O limite do dia é fixo no dia (muda só se entrar
 * um ganho ou uma conta nova); no dia seguinte recomeça com o livre que sobrou dividido pelos dias que faltam.
 * A compra no cartão conta no mês em que a fatura vence: a que cai na fatura deste mês tira do livre de hoje;
 * a que vai para a fatura do mês que vem não muda o limite de hoje (antes, ela fazia o limite subir).
 */
export function hojeDoMes(m: MonthView, hoje: string, timeZone?: string, aperto?: Aperto | null): HojeDoMes {
  const itens = gastosDoDia(m, hoje, timeZone);
  const { livre } = livreDoMes(m);
  const dias = diasAteFim(m, hoje);
  // o gasto previsto (e a conta avulsa) já tinha saído do livre quando foi anotado: pagar no dia não come o valor de hoje
  // (no cartão, só o que cai na fatura deste mês: o que vai para a do mês que vem nunca saiu deste livre, e é compra como as outras)
  const faturas = [m.fatura, ...m.faturasExtras].flatMap((f) => f?.itens ?? []), daqui = new Set(faturas.map((i) => i.billId));
  const jaTinhaSaido = (b: BillView) => Boolean(b.previsto && (!b.noCartao || daqui.has(b.id)));
  const previstos = itens.filter(jaTinhaSaido);
  const contam = itens.filter((b) => !jaTinhaSaido(b));
  const doCartao = new Set(contam.filter((b) => b.noCartao).map((b) => b.id));
  // a parte das compras de hoje que está nas faturas que vencem neste mês (a 1ª parcela, quando cai aqui)
  const naFatura = faturas
    .filter((i) => i.billId != null && doCartao.has(i.billId))
    .reduce((a, i) => a + i.valor, 0);
  const noCartao = contam.filter((b) => b.noCartao).reduce((a, b) => a + b.valor, 0);
  const fora = contam.filter((b) => !b.noCartao).reduce((a, b) => a + b.valor, 0);
  // previsto que saiu diferente: o que passou é gasto de hoje; o que sobrou volta ao livre sem mexer no limite do dia
  const difs = previstos.map((b) => ({ dif: (b.valor - (b.previstoValor ?? b.valor)) / (b.noCartao ? Math.max(1, b.parcelas ?? 1) : 1), daConta: !b.noCartao }));
  const acima = difs.reduce((a, x) => a + Math.max(0, x.dif), 0), acimaDaConta = difs.reduce((a, x) => a + (x.daConta ? Math.max(0, x.dif) : 0), 0);
  const abaixo = difs.reduce((a, x) => a + Math.min(0, x.dif), 0);
  const gasto = r2(fora + naFatura + acima);
  let limite = dias > 0 ? r2(Math.max(0, (livre + gasto + abaixo) / dias)) : 0;
  let porDia = dias > 0 ? r2(Math.max(0, livre / dias)) : 0;
  let entra: number | null = null;
  // até o dinheiro cair, só o que está na conta: o limite de hoje é o disponível de antes dos gastos de hoje (os que
  // saíram da conta) dividido pelos dias até lá; a compra no cartão não sai da conta hoje
  if (aperto && dias > 0) {
    const limiteCaixa = r2(Math.max(0, (aperto.disponivel + fora + acimaDaConta) / aperto.dias));
    if (aperto.porDia < porDia) {
      porDia = aperto.porDia;
      entra = aperto.entra;
    }
    if (limiteCaixa < limite) limite = limiteCaixa;
  }
  return {
    itens,
    gasto,
    limite,
    noCartaoDepois: r2(Math.max(0, noCartao - naFatura)),
    porDia,
    dias,
    entra,
    previsto: r2(previstos.reduce((a, b) => a + Math.min(b.valor, b.previstoValor ?? b.valor), 0)),
  };
}

/** O livre do mês dia a dia: começa no livre inicial e cai com os gastos de cada dia (para o gráfico do Resumo). */
export function serieLivre(m: MonthView, hoje: string): { dias: number; serie: { dia: number; livre: number }[]; inicial: number } {
  const [y, mo] = m.key.split("-").map(Number);
  const dias = daysInMonth(y, mo);
  const { inicial } = livreDoMes(m);
  const ate = m.status === "aberto" ? parseISO(hoje).d : m.status === "finalizado" ? dias : 0;
  const porDia = new Map<number, number>();
  // cada gasto no dia dele; sem dia, no dia 1; com dia depois de hoje (conta avulsa a pagar), hoje: o livre já conta
  // com ele, então a linha termina hoje no mesmo número do topo
  for (const b of m.avulsas) {
    if (b.fatura) continue;
    const d = Math.min(Math.max(1, b.dia ?? 1), Math.max(1, ate));
    porDia.set(d, (porDia.get(d) ?? 0) + doLivre(b));
  }
  const serie: { dia: number; livre: number }[] = [];
  let livre = inicial;
  for (let d = 1; d <= ate; d++) {
    livre = r2(livre - (porDia.get(d) ?? 0));
    serie.push({ dia: d, livre });
  }
  return { dias, serie, inicial };
}

export interface GrupoDiaADia {
  categoria: string;
  /** os nomes que mais aparecem ("Uber, 99") */
  nomes: string[];
  total: number;
  vezes: number;
  /** quanto fecha o mês, no ritmo de agora */
  previsao: number;
  /** média dos meses anteriores (gastos pequenos da mesma categoria) */
  media: number | null;
  /** sugestão de teto quando passa bem da média (e não tem limite) */
  teto: number | null;
  limite: number | null;
}

/** Gasto pequeno: o café, a coxinha, o Uber. */
const PEQUENO = 100;
const SEM = new Set(["Fatura do cartão", "Contas e assinaturas", "Casa", "Saúde", "Educação"]);
/** Aluguel, luz, remédio, escola: ninguém manda a pessoa segurar isso. */
export const naoDaParaSegurar = (categoria: string): boolean => SEM.has(categoria);

function pequenos(m: MonthView) {
  return [...m.avulsas.filter((b) => !b.fatura), ...m.comprasCartao].filter((b) => b.valor > 0 && b.valor <= PEQUENO && !SEM.has(b.cat));
}

export function diaADia(c: Computed, m: MonthView, hoje: string, limites: Record<string, number> = {}): { total: number; vezes: number; porDia: number; grupos: GrupoDiaADia[] } {
  const [y, mo] = m.key.split("-").map(Number);
  const diasMes = daysInMonth(y, mo);
  const passados = m.status === "aberto" ? parseISO(hoje).d : diasMes;
  const itens = pequenos(m);
  const porCat = new Map<string, { total: number; vezes: number; nomes: Map<string, number> }>();
  for (const b of itens) {
    const g = porCat.get(b.cat) ?? { total: 0, vezes: 0, nomes: new Map() };
    g.total += b.valor;
    g.vezes++;
    const n = b.conta.trim();
    g.nomes.set(n, (g.nomes.get(n) ?? 0) + 1);
    porCat.set(b.cat, g);
  }
  const anteriores = c.months.filter((v) => v.key < m.key && v.status === "finalizado").slice(-3);
  const grupos = [...porCat.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 3)
    .map(([categoria, g]) => {
      const tots = anteriores.map((v) => pequenos(v).filter((b) => b.cat === categoria).reduce((s, b) => s + b.valor, 0));
      const media = tots.length ? r2(tots.reduce((s, x) => s + x, 0) / tots.length) : null;
      const previsao = m.status === "aberto" ? r2((g.total / Math.max(1, passados)) * diasMes) : r2(g.total);
      const limite = limites[categoria] ?? null;
      const teto = !limite && media != null && media > 0 && previsao > media * 1.2 ? Math.ceil(media / 50) * 50 : null;
      return { categoria, nomes: [...g.nomes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n), total: r2(g.total), vezes: g.vezes, previsao, media, teto, limite };
    });
  const total = r2(itens.reduce((s, b) => s + b.valor, 0));
  return { total, vezes: itens.length, porDia: r2(total / Math.max(1, passados)), grupos };
}
