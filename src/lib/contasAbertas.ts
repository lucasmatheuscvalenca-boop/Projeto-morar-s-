// As contas ainda não pagas, com a data em que vencem. Inclui as do começo do mês que vem quando a data
// pedida já passa da virada (o aluguel do dia 1 é avisado nos dias 29, 30 e 31, não só no dia 1).
import { addDays, addMonths, daysBetween, daysInMonth, isoDate, monthKeyOf, monthName, parseISO } from "./dates";
import { computeAll, passaAdiante, type Computed, type Dataset, type MonthView } from "./finance";
import { aindaGuardado } from "./dinheiroComDono";
import { money } from "./money";

export interface ContaAberta {
  /** único entre os meses (vira parte da chave do aviso) */
  id: string;
  /** o mês de onde ela é (AAAA-MM) */
  mes: string;
  /** o que os botões "Paguei" e "Amanhã" do aviso mexem */
  ref: string;
  nome: string;
  valor: number;
  dia: number | null;
  /** AAAA-MM-DD do vencimento (dia 31 em mês de 30 vira 30) */
  data: string | null;
  /** gasto previsto ("quarta vou gastar 200 no mercado"): o aviso fala "previsto para hoje", não "vence" */
  previsto?: boolean;
  /** o previsto vai ser no cartão: está na fatura, e não separado do livre deste mês */
  noCartao?: true;
  /** boleto: a linha digitável (o aviso leva para a página de copiar o código) */
  codigo?: string;
  /** na fatura, o que ela ia comprar no cartão e ainda não confirmou: o banco pode não cobrar, e fica fora do valor */
  aConfirmar?: { nome: string; valor: number }[];
  /** a fatura só tem isso: aí o valor é o total */
  soAConfirmar?: true;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const juntar = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** O valor da fatura no aviso é o que ela já comprou. O que ela ia comprar e não confirmou vai à parte, com o nome. */
function daFatura(m: MonthView, b: MonthView["avulsas"][number], falta: number): Pick<ContaAberta, "valor" | "aConfirmar" | "soAConfirmar"> {
  if (!b.fatura || !b.porVir) return { valor: falta };
  const f = m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) ?? m.fatura, resto = r2(falta - b.porVir);
  const aConfirmar = (f?.itens ?? []).filter((i) => i.aindaVem).map((i) => ({ nome: i.conta, valor: i.valor }));
  return resto > 0.004 ? { valor: resto, aConfirmar } : { valor: falta, aConfirmar, soAConfirmar: true };
}

/** " Fora da fatura: Tênis (R$ 200,00), que você ainda não confirmou.", logo depois do valor dela. Sem nada assim, vazio. */
export function foraDaFatura(contas: Pick<ContaAberta, "aConfirmar" | "soAConfirmar">[]): string {
  const frase = (so: boolean) => {
    const xs = contas.filter((a) => a.aConfirmar?.length && Boolean(a.soAConfirmar) === so).flatMap((a) => a.aConfirmar!).map((x) => `${x.nome} (${money(x.valor)})`);
    return xs.length ? ` ${so ? "Na fatura só falta" : "Fora da fatura"}: ${juntar(xs)}, que você ainda não confirmou.` : "";
  };
  return frase(false) + frase(true);
}

export function contasAbertasDoMes(m: MonthView, outroMes = false): ContaAberta[] {
  const { y, m: mo } = parseISO(`${m.key}-01`);
  const ultimo = daysInMonth(y, mo);
  const data = (dia: number | null | undefined) => (dia == null ? null : isoDate(y, mo, Math.min(dia, ultimo)));
  const suf = outroMes ? `:${m.key}` : "";
  return [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({
      id: `r${r.recurring.id}${suf}`, mes: m.key, ref: `rec:${r.recurring.id}:${m.key}`, nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia ?? null, data: r.vence ?? data(r.recurring.dia),
    })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({
      id: `b${b.id}${suf}`,
      mes: m.key,
      ref: b.fatura ? `fatura:${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `:${b.cartaoId}` : ""}` : `bill:${b.id}`,
      nome: b.conta, ...daFatura(m, b, b.pagoParcial ? r2(b.valor - b.pagoParcial) : b.valor), dia: b.dia ?? null, data: b.vence ?? data(b.dia),
      ...(b.previsto && b.tipo === "Variável" ? { previsto: true } : {}),
      ...(b.codigo ? { codigo: b.codigo } : {}),
    })),
    ...(m.previstosNoCartao ?? []).map((b) => ({ id: `b${b.id}${suf}`, mes: m.key, ref: `bill:${b.id}`, nome: b.conta, valor: b.valor, dia: b.dia ?? null, data: data(b.dia), previsto: true, noCartao: true as const })),
  ];
}

/**
 * As contas do mês que vem que vencem até `ate` (só quando `ate` já é do mês que vem).
 * Se o mês que vem ainda não foi montado, calcula como ele vai ficar (contas fixas, parcelas e fatura).
 */
export function contasDoProximoMes(c: Computed, ds: Dataset | null | undefined, hoje: string, ate: string): ContaAberta[] {
  const key = addMonths(monthKeyOf(hoje), 1);
  if (ate < `${key}-01`) return [];
  let m = c.months.find((v) => v.key === key);
  if (!m && ds) m = computeAll({ ...ds, months: [...ds.months, { key, guardado: null }] }, hoje).months.find((v) => v.key === key);
  if (!m) return [];
  return contasAbertasDoMes(m, true).filter((a) => a.data != null && a.data <= ate);
}

/** Os meses que já acabaram e passam adiante (finance.ts): o que ficou sem resposta em cada um continua à vista. */
export const mesesDeAntes = (c: Computed, hoje: string): MonthView[] => c.months.filter((m) => passaAdiante(m.key, hoje));

/**
 * As contas dos meses que passaram e que ela ainda não disse se pagou (a luz do dia 28 que ficou para trás): seguem na conversa, na
 * Agenda, no mês, no ícone e nos avisos até ela dizer (Lucas, 30/12). Antes sumiam no dia 8. Cada uma continua sendo do mês dela
 * (`mes`): no mês novo ela aparece à parte, e não entra nas contas dele. O gasto previsto que não aconteceu não é conta. Da mais
 * antiga para a mais nova; a que não tem dia, depois das do mês dela.
 */
export const vencidasDeAntes = (c: Computed, hoje: string): ContaAberta[] => porData(mesesDeAntes(c, hoje).flatMap((m) => contasAbertasDoMes(m, true)).filter((a) => !a.previsto));

/** Guardado com o que ela disse que ainda deve (`aindaDevo`): ela marcava as contas daquele mês, e desmarcou. Continua sendo de quem marca. */
export const refDeQuemMarca = (mes: string): string => `marca:${mes}`;
/** Ela marcou alguma conta deste mês, dentro dele (a resposta de depois da virada fala só daquela conta)? Quem não marca nenhuma quase sempre já pagou. */
export const marcaContas = (c: Computed, m: MonthView): boolean => refDeQuemMarca(m.key) in (c.ds?.aindaDevo ?? {}) || m.recorrentes.some((r) => r.pago && !r.pagoDepois) || m.avulsas.some((b) => !b.pagoDepois && (b.fatura ? b.pago || Boolean(b.pagoParcial) : b.pago && b.tipo === "Fixa"));

/**
 * A que fica só na lista, sem sair do que está na conta: a de quem não marca nenhuma, não respondeu desta e já mandou o saldo do vencimento em
 * diante (o que ela pagou já não está nele). Na primeira semana ainda sai, na dúvida. Sem esse saldo, sai sempre: o anotado ainda tem o dinheiro.
 */
function soNaLista(c: Computed, hoje: string, m: MonthView, a: ContaAberta): boolean {
  const { y, m: mo } = parseISO(`${m.key}-01`), saldo = c.ds?.saldoEm;
  if (marcaContas(c, m) || a.ref in (c.ds?.aindaDevo ?? {}) || !saldo || saldo < (a.data ?? isoDate(y, mo, daysInMonth(y, mo)))) return false;
  return parseISO(hoje).d > 7 || m.key !== addMonths(monthKeyOf(hoje), -1);
}
/** As dos meses que passaram que saem do que está na conta. */
export const tirarDeAntes = (c: Computed, hoje: string): ContaAberta[] => porData(mesesDeAntes(c, hoje).flatMap((m) => saiDaConta(m).filter((a) => !soNaLista(c, hoje, m, a))));
/** As outras: a resposta diz que não tirou, e pergunta. */
export const ficamNaLista = (c: Computed, hoje: string): ContaAberta[] => porData(mesesDeAntes(c, hoje).flatMap((m) => saiDaConta(m).filter((a) => soNaLista(c, hoje, m, a))));
/**
 * As do ícone e dos avisos: as de quem marca, as que ela disse que deve, e as do mês passado na primeira semana, de todo mundo. De quem não marca conta nenhuma, as
 * outras ficam nas listas e não fazem barulho todo dia.
 */
export function vencidasParaAvisar(c: Computed, hoje: string): ContaAberta[] {
  const deve = c.ds?.aindaDevo ?? {}, marca = new Set(mesesDeAntes(c, hoje).filter((m) => marcaContas(c, m)).map((m) => m.key)), passado = parseISO(hoje).d <= 7 ? addMonths(monthKeyOf(hoje), -1) : "";
  return vencidasDeAntes(c, hoje).filter((a) => marca.has(a.mes) || a.ref in deve || a.mes === passado);
}
/** "Paguei a luz", em aberto em mais de um mês que passou: a mais antiga. Só dos meses destas: quem não marca nada pagou a de agora, e não a de três meses atrás. */
export const mesesQueContam = (c: Computed, hoje: string): Set<string> => new Set(vencidasParaAvisar(c, hoje).map((a) => a.mes));

/**
 * "Vou pagar tudo dia 5", dito em 1/1: até 20 dias depois do dia que ela combinou (`vence`), "paguei aluguel" é o do mês que passou, e não o deste.
 * Vale o dia mais perto: em 20/1, com a internet de janeiro vencendo hoje (`desta`), "paguei internet" é a de janeiro, como o aviso pede.
 */
export const aindaCombinada = (vence: string | undefined, dia: string, desta?: string | null): boolean =>
  Boolean(vence && dia <= addDays(vence, 20) && !(desta && Math.abs(daysBetween(desta, dia)) < Math.abs(daysBetween(vence, dia))));
/** O dia em que a conta do mês vence (AAAA-MM-DD): o que ela combinou, ou o de sempre. */
export const venceEm = (mes: string, dia: number | null | undefined, vence?: string): string | null => {
  if (vence || dia == null) return vence ?? null;
  const { y, m } = parseISO(`${mes}-01`); return isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)));
};

/** As contas em aberto dos meses que passaram que entraram numa conta de agora, e o mês delas (AAAA-MM). De meses diferentes, `mes` vai vazio e cada nome diz o seu ("Internet de novembro"). */
export interface ContasAntigas { mes: string; contas: { nome: string; valor: number }[] }
/** "Internet de dezembro": a de um mês que passou vai sempre com o mês escrito. */
export const nomeComMes = (a: { nome: string; mes: string }): string => `${a.nome} de ${monthName(a.mes).toLowerCase()}`;
/** Ela combinou outro dia para esta ("vou pagar tudo dia 5"): a data não é a de sempre. */
const mudouDeDia = (a: ContaAberta): boolean => a.data != null && a.data !== venceEm(a.mes, a.dia);
/**
 * A de dezembro, combinada para o dia 5, e a de janeiro, as duas em aberto: cada uma diz o mês dela, para a frase que o aviso pede ("mande *paguei escola de
 * janeiro*") marcar a que ele mostrou. Em 6/1, "Escola vence amanhã… mande *paguei escola*" marcava a de dezembro. Sem nada combinado, só no mesmo dia.
 */
export const comMesSeRepete = <T extends ContaAberta>(l: T[]): T[] => l.map((a) => (!a.previsto && l.some((x) => !x.previsto && x.mes !== a.mes && x.nome === a.nome && (x.data === a.data || mudouDeDia(x) || mudouDeDia(a))) ? { ...a, nome: nomeComMes(a) } : a));
/** Para a frase: o mês uma vez só, se são todas do mesmo. */
export function juntasPorMes(contas: ContaAberta[]): ContasAntigas {
  const um = contas.every((a) => a.mes === contas[0].mes);
  return { mes: um ? contas[0]?.mes ?? "" : "", contas: contas.map((a) => ({ nome: um ? a.nome : nomeComMes(a), valor: a.valor })) };
}

/** O que ainda sai da conta do banco: o que a meta da conta paga está guardado, e só sai de lá quando ela paga. Da mais antiga para a mais nova. */
export function saiDaConta(m: MonthView): ContaAberta[] {
  const daMeta = new Map(m.avulsas.map((b) => [`b${b.id}:${m.key}`, aindaGuardado(b)]));
  return porData(contasAbertasDoMes(m, true).filter((a) => !a.previsto).map((a) => ({ ...a, valor: r2(a.valor - (daMeta.get(a.id) ?? 0)) })).filter((a) => a.valor > 0.004));
}
const porData = (contas: ContaAberta[]) => { const em = (a: ContaAberta) => a.data ?? `${a.mes}-99`; return contas.sort((a, b) => em(a).localeCompare(em(b))); };
