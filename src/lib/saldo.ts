// Conferir com o saldo do banco: compara o que você informa com o que o app espera
// desde a última conferência (o que entrou − o que saiu − o que foi guardado). A diferença acumula até ser
// explicada: anotar depois o gasto que faltava zera a diferença na conferência seguinte.
import { AJUSTE_LIVRE, guardadoNoMes, type Computed, type Income, type MonthView } from "./finance";
import { r2 } from "./money";
import { contasAbertasDoMes, mesesDeAntes, saiDaConta, type ContaAberta } from "./contasAbertas";
import { addMonths, monthKeyOf, monthName, parseISO, TIMEZONE } from "./dates";
import { eDe, fraseRepetida } from "./coordenador";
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
  /** contas que o app tinha tirado do saldo na dúvida, e que o saldo novo mostra que já não estavam nele */
  jaTinhamSaido?: string[];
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
    // a parte da irmã na água: enquanto a água está em aberto, nada saiu do banco
    // (e se ela apagou a conta, também não: o mês dela existe, e a conta não está mais nele)
    const [, idDela, mesDela] = e.daConta?.match(/^rec:(\d+):(\d{4}-\d{2})$/) ?? [], semConta = mesDela != null && c.months.some((m) => m.key === mesDela && !m.recorrentes.some((r) => r.recurring.id === Number(idDela)));
    if (!e.daConta || (!semConta && !c.months.some((m) => contasAbertasDoMes(m, true).some((a) => a.ref === e.daConta)))) t.pago = r2(t.pago + e.valor + (e.perdido ?? 0));
    t.recebido = r2(t.recebido + e.devolvido);
  }
  return t;
}

const diaDa = (em: string) => new Date(em).toLocaleDateString("sv-SE", { timeZone: TIMEZONE });
/** Anotado depois da conferência, mas de um dia antes dela. */
export const antesDaConferencia = (b: Parameters<typeof diaDoGasto>[0], em: string): boolean => b.createdAt > em && diaDoGasto(b) < diaDa(em);
const gastosDepois = (c: Computed, em: string) => c.months.filter((m) => m.status !== "futuro").flatMap((m) => m.avulsas.filter((b) => b.pago && !b.fatura && !AJUSTE_LIVRE.test(b.conta) && b.createdAt > em));
/** Os gastos anotados depois da conferência que são de um dia anterior a ela ("uber 300 ontem", ou o extrato colado depois): já estavam no saldo que o banco mostrou, não saem de novo. */
const jaNoSaldoDoBanco = (c: Computed, em: string): number => soma(gastosDepois(c, em).filter((b) => antesDaConferencia(b, em)));

const soma = (xs: { valor: number }[]): number => r2(xs.reduce((t, x) => t + x.valor, 0));
/** A régua, uma só: o mesmo valor, com até 2% de diferença (ou R$ 2). */
const margem = (valor: number): number => Math.max(2, valor * 0.02);
const doTamanho = (valor: number, falta: number): boolean => r2(Math.abs(valor - falta)) <= margem(valor);
/** As contas que somam a `falta` (uma, duas, todas), da soma mais parecida para a menos. Com mais de seis, só uma ou todas. */
function explicam<T extends { valor: number }>(contas: T[], falta: number): T[][] {
  const longe = (xs: T[]) => Math.abs(soma(xs) - falta), juntas = contas.length > 6 ? [...contas.map((a) => [a]), contas] : contas.reduce<T[][]>((g, a) => [...g, ...g.map((xs) => [...xs, a])], [[]]);
  return falta < 1 ? [] : juntas.filter((xs) => xs.length && doTamanho(soma(xs), falta)).sort((a, b) => longe(a) - longe(b));
}

/** Guarda a conferência. O que faltou é o valor de uma conta vencida em aberto, ou de algumas juntas? A resposta pergunta delas, e a pergunta fica no saldo. Se há mais de um jeito de somar, não pergunta. */
export function guardarSaldo(d: Doc, c: Computed, hoje: string, registro: ConferenciaSaldo): ContaAberta[] {
  const mes = monthKeyOf(hoje), passam = mesesDeAntes(c, hoje), abertas = c.months.filter((m) => m.key === mes || m.key === addMonths(mes, -1) || passam.includes(m)).flatMap(saiDaConta).filter((a) => a.data != null && a.data <= hoje);
  const explica = explicam(abertas, -(registro.diferenca ?? 0)), contas = explica.length === 1 ? explica[0] : [];
  d.saldos = [...d.saldos, { ...registro, ...(contas.length ? { pergunta: Object.fromEntries(contas.map((a) => [a.ref, a.valor])) } : {}) }].slice(-24);
  return contas;
}
/** As contas de que o último saldo perguntou "Já pagou?", enquanto a pergunta vale: a diferença não foi lançada, nenhum gasto anotado depois a explica (sozinho ou somado), e a conta segue em aberto com o mesmo valor. */
export function perguntadas(d: Pick<Doc, "saldos">, c: Computed): ContaAberta[] {
  const s = d.saldos.at(-1), pergunta = s?.pergunta;
  if (!pergunta || s.lancada) return [];
  const gastos = gastosDepois(c, s.em), valores = [...gastos.map((b) => b.valor), soma(gastos), jaNoSaldoDoBanco(c, s.em)];
  if ([-(s.diferenca ?? 0), ...Object.values(pergunta)].some((x) => valores.some((v) => doTamanho(x, v)))) return [];
  return c.months.flatMap(saiDaConta).filter((a) => pergunta[a.ref] != null && doTamanho(pergunta[a.ref], a.valor));
}
/** Quanto do que faltou naquele saldo já se sabe: os gastos de antes dele e as contas que ele já não tinha, menos o ganho que ele já tinha. */
const jaExplicou = (c: Computed, s: ConferenciaSaldo): number => r2(jaNoSaldoDoBanco(c, s.em) + marcadasDepois(c, s) - recebidasNela(c, s));
/** Naquele saldo faltou pelo menos o valor desta conta, sem contar o que já se explicou? Na primeira conferência não há com o que comparar. */
export const faltouNele = (c: Computed, s: ConferenciaSaldo, valor: number): boolean =>
  s.diferenca == null || r2(-s.diferenca - jaExplicou(c, s)) >= valor - margem(valor);

/** O nome do gasto que "lançar diferença" cria. */
export const GASTO_LANCADO = "Gasto não anotado (conferência do saldo)";
/** E o do ganho. */
export const ENTRADA_LANCADA = "Entrada não anotada (conferência do saldo)";
const lancou = (ms: MonthView[], valor: number): boolean => ms.some((m) => m.avulsas.some((b) => b.conta === GASTO_LANCADO && doTamanho(valor, b.valor)));
/** A diferença lançada como gasto neste mês, do tamanho desta conta? Com a conta marcada também, o mesmo dinheiro sai duas vezes do mês. */
export const lancouNoMes = (c: Computed, valor: number): boolean => lancou(c.overview.atual ? [c.overview.atual] : [], valor);

/** A conta da referência ("rec:10:2026-12", "bill:50", "fatura:2026-12:itau"), se está paga pela conta do banco (a que foi para o cartão não saiu dela): o nome e o mês dela. */
function contaPagaDaRef(c: Computed, ref: string): { nome: string; mes: string } | null {
  const [tipo, a, b] = ref.split(":");
  for (const m of c.months) {
    const nome = tipo === "rec" ? (m.key === b ? m.recorrentes.find((r) => r.recurring.id === Number(a) && r.pago && r.noCartao == null)?.recurring.conta : undefined)
      : m.avulsas.find((x) => x.pago && (tipo === "bill" ? !x.fatura && x.id === Number(a) : x.fatura && m.key === a && (x.cartaoId ?? "principal") === (b ?? "principal")))?.conta;
    if (nome) return { nome, mes: m.key };
  }
  return null;
}
/** O que ela marcou como pago depois da conferência, e que o banco já não mostrava nela (jaNoSaldo.ts). A desmarcada não conta. */
const marcadasDepois = (c: Computed, ant: ConferenciaSaldo): number => r2(Object.entries(ant.jaSem ?? {}).reduce((t, [ref, v]) => t + (v > 0 && contaPagaDaRef(c, ref) ? v : 0), 0));
/** O ganho da referência ("inc:5"), se já caiu: o nome, o mês e quanto caiu dele. */
function ganhoDaRef(c: Computed, ref: string): { nome: string; mes: string; valor: number } | null {
  const id = ref.startsWith("inc:") ? Number(ref.slice(4)) : NaN;
  for (const m of c.months) { const i = m.incomes.find((x) => x.id === id && x.recebido > 0.004); if (i) return { nome: i.descricao, mes: m.key, valor: i.recebido }; }
  return null;
}
/** O espelho das contas: o que ela marcou como recebido depois da conferência, e que já estava nela. O desmarcado não conta. */
const recebidasNela = (c: Computed, ant: ConferenciaSaldo): number => r2(Object.entries(ant.jaSem ?? {}).reduce((t, [ref, v]) => t + (v > 0 ? Math.min(v, Math.max(0, (ganhoDaRef(c, ref)?.valor ?? 0) - (ant.caiuAntes?.[ref] ?? 0))) : 0), 0));
/** Os ganhos marcados depois do último saldo: `fora`, o que não somou nele, porque o dinheiro já estava lá. */
export const ganhosNoSaldo = (c: Computed, ant: ConferenciaSaldo | undefined): { nome: string; mes: string; ref: string; fora: boolean }[] =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v !== 0 && ganhoDaRef(c, ref); return x ? [{ nome: x.nome, mes: x.mes, ref, fora: v > 0 }] : []; });
/**
 * O dinheiro deste ganho já estava no saldo que ela mandou? O que veio a mais nele é bem o valor do ganho; ou ele era para ter caído até
 * aquele dia (ou caiu, pelo que ela disse) e o que veio a mais dá para pelo menos a metade. Na primeira conferência, o que veio a mais é
 * o saldo todo. Na dúvida, estava: dinheiro que não existe é o pior erro, e a resposta diz como somar.
 */
export function jaEstavaNele(c: Computed, s: ConferenciaSaldo, valor: number, /** o dia dele: o que ela disse, ou o de sempre */ dia: string | null, dito: boolean): boolean {
  const conferiu = diaDa(s.em);
  if (dia && dia > conferiu && dito) return false;
  if (dito && dia && dia < conferiu) return true;
  const jaSei = jaExplicou(c, s), aMais = r2((s.diferenca ?? s.saldo) + jaSei);
  // (e nunca mais do que havia na conta: 900 no banco não têm um salário de 3.000 dentro, por maior que seja a diferença)
  return (s.diferenca != null && doTamanho(valor, aMais)) || (dia != null && dia <= conferiu && Math.min(aMais, r2(s.saldo + jaSei)) >= valor / 2);
}
/** Os ganhos com dia marcado (ou de um mês que passou), ainda sem cair, que somam o que veio a mais neste saldo: a resposta pergunta, em vez de mandar lançar a diferença. */
export function sobrouDoGanho(c: Computed, hoje: string, diferenca: number | null): { nome: string; mes: string }[] {
  const mes = monthKeyOf(hoje), abertos = [...mesesDeAntes(c, hoje), ...c.months.filter((v) => v.key === mes)].flatMap((v) => v.incomes.filter((i) => !i.auto && i.falta > 0.004 && (v.key < mes || i.dia != null)).map((i) => ({ nome: i.descricao, mes: v.key, valor: i.falta })));
  const explica = explicam(abertos, diferenca ?? 0);
  return explica.length === 1 ? explica[0] : [];
}
/** "Lançar diferença", quando ela já se explicou: o gasto lançado antes que repete uma conta, ou a conta que ela marcou. A resposta diz isso, e nada é lançado. */
export function jaExplicada(c: Computed, ult: ConferenciaSaldo): string {
  if (ult.aMais?.lancado) return fraseRepetida(ult.aMais.lancado, ult.diferenca!);
  const caiu = ganhosNoSaldo(c, ult).filter((x) => x.fora);
  if (caiu.length && doTamanho(recebidasNela(c, ult), ult.diferenca ?? 0)) return `Essa diferença já é o dinheiro ${eDe(caiu.map((x) => x.nome))}, que você marcou. Não precisa lançar.`;
  const pagas = Object.entries(ult.jaSem ?? {}).flatMap(([ref, v]) => (v > 0 && contaPagaDaRef(c, ref)?.nome) || []);
  return pagas.length && doTamanho(marcadasDepois(c, ult), -(ult.diferenca ?? 0)) ? `Essa diferença já é o dinheiro ${eDe(pagas)}, que você marcou. Não precisa lançar.` : "";
}
/** As que ela marcou depois do último saldo, com o app já sabendo ou em dúvida: `fora`, a que não saiu dele, porque ele já estava sem esse dinheiro. */
export const marcadasNoSaldo = (c: Computed, ant: ConferenciaSaldo | undefined): { nome: string; mes: string; ref: string; fora: boolean }[] =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v !== 0 && contaPagaDaRef(c, ref); return x ? [{ ...x, ref, fora: v > 0 }] : []; });
/** As que ela marcou depois do último saldo e saíram dele, sem o app saber se ele já estava sem esse dinheiro. */
const tiradas = (c: Computed, ant: ConferenciaSaldo | undefined) =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v < 0 && contaPagaDaRef(c, ref); return x ? [{ ...x, ref, valor: -v }] : []; });
/** Até que dia do mês novo a resposta ainda conta que tirou do saldo uma conta já paga do mês passado: a primeira semana. (Não é prazo de conta em aberto, que não tem.) */
const DIAS_DO_AVISO = 7;
/** As do mês passado, para a resposta contar. */
export function tiradasDoSaldo(c: Computed, saldos: ConferenciaSaldo[], hoje: string, /** na resposta de quem acabou de marcar; depois, só na primeira semana */ agora = false): ContasTiradas | null {
  if (!agora && parseISO(hoje).d > DIAS_DO_AVISO) return null;
  const ant = saldos.at(-1), mes = addMonths(hoje.slice(0, 7), -1);
  const nomes = tiradas(c, ant).filter((x) => x.mes === mes).map((x) => x.nome);
  return ant && nomes.length ? { mes, nomes, saldo: ant.saldo, em: diaDa(ant.em) } : null;
}
export interface ContasTiradas { /** vazio: cada nome já diz o seu, se precisa */ mes: string; nomes: string[]; saldo: number; em: string }

/** Sem conferência com o banco: o que deve estar na conta só pelo que foi anotado (recebido menos pago e guardado). */
export function saldoPeloAnotado(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null = null): number {
  const t = totaisComEmprestimos(doc, c, comeco);
  return r2(t.recebido - t.pago - t.guardado);
}

/** O que veio a mais naquele saldo ela explicou depois (contou que entrou outro dinheiro, ou apagou o gasto repetido): ele já estava lá, e não entra de novo. */
function explicouDepois(c: Computed, ant: ConferenciaSaldo, recebido: number): number {
  const x = ant.aMais, entrou = x && (doTamanho(x.valor, recebido - ant.recebido) || c.months.some((m) => m.incomes.some((i) => i.id > x.ate && doTamanho(x.valor, i.recebido))));
  return x && (entrou || (x.lancado && !lancou(c.months, x.valor))) ? x.valor : 0;
}
const ultimoGanho = (c: Computed): number => Math.max(0, ...c.months.flatMap((m) => m.incomes.map((i) => i.id)));

/** O saldo da conta hoje, a partir do que o banco mostrou na última conferência e do que mudou desde então. */
export function saldoDeHoje(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null = null): number | null {
  const ant = doc.saldos[doc.saldos.length - 1];
  if (!ant) return null;
  // na mesma conta com que ela foi guardada
  const t = totaisComEmprestimos(doc, c, comeco, versaoDe(ant));
  const jaNoBanco = jaNoSaldoDoBanco(c, ant.em) + marcadasDepois(c, ant);
  return r2(ant.saldo + (t.recebido - ant.recebido - recebidasNela(c, ant)) - (t.pago - ant.pago - jaNoBanco) - (t.guardado - ant.guardado) - explicouDepois(c, ant, t.recebido));
}

/**
 * Calcula a conferência (sem gravar). O saldo veio maior bem do tamanho de uma conta tirada na dúvida: não entrou dinheiro, o de antes é que já
 * estava sem o dela, e só o saldo se acerta. Se ela já tinha lançado esse dinheiro como gasto neste mês, a diferença aparece: o livre conta duas vezes.
 */
export function conferirSaldo(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, saldo: number, /** mês em que a pessoa começou no app (AAAA-MM) */ comeco: string | null = null): { resultado: ResultadoSaldo; registro: ConferenciaSaldo } {
  const naDuvida = tiradas(c, doc.saldos.at(-1)), [acerto] = explicam(naDuvida, naDuvida.length ? r2(saldo - saldoDeHoje(doc, c, comeco)!) : 0);
  const repetida = acerto?.find((x) => lancouNoMes(c, x.valor));
  if (acerto && !repetida) {
    const era = doc.saldos.at(-1)!, jaSem = { ...era.jaSem, ...Object.fromEntries(acerto.map((x) => [x.ref, x.valor])) };
    const { resultado, registro } = conferirSaldo({ ...doc, saldos: [...doc.saldos.slice(0, -1), { ...era, jaSem }] }, c, saldo, comeco);
    return { resultado: { ...resultado, jaTinhamSaido: acerto.map((x) => x.nome) }, registro: { ...registro, aMais: { valor: soma(acerto), ate: ultimoGanho(c) } } };
  }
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
  const dif = ant.lancada ? 0 : ant.diferenca ?? 0, base = r2(ant.saldo - dif);
  // a primeira conferência (sem diferença) parte do saldo do banco: o gasto de um dia anterior a ela, anotado depois
  // (o extrato colado depois, por exemplo), já estava nesse saldo e não sai de novo. Com a diferença lançada, o gasto
  // anotado depois continua contando: é o aviso de que ele e o "Gasto não anotado" são a mesma coisa.
  // a conta marcada depois, que aquele saldo já não tinha, explica o que faltou nele. O que passa da falta não sai de novo, como em saldoDeHoje
  const compras = jaNoSaldoDoBanco(c, ant.em), jaNoBanco = (!ant.lancada && ant.diferenca == null ? compras : 0) + Math.max(0, r2(marcadasDepois(c, ant) - Math.max(0, -dif - compras)));
  // compara com a anterior na conta dela (a guardada antes da mudança, na conta antiga); a nova já vai na conta nova
  const ta = versaoDe(ant) === VERSAO_TOTAIS ? t : totaisComEmprestimos(doc, c, comeco, versaoDe(ant));
  // e o ganho marcado depois, que já estava nele, explica o que veio a mais: o que passa disso não soma de novo
  const jaVeio = Math.max(0, r2(recebidasNela(c, ant) - Math.max(0, dif)));
  const esperado = r2(base + (ta.recebido - ant.recebido - jaVeio) - (ta.pago - ant.pago - jaNoBanco) - (ta.guardado - ant.guardado) - (ant.aMais?.lancado ? 0 : explicouDepois(c, ant, ta.recebido)));
  const diferenca = r2(saldo - esperado);
  return { resultado: { primeira: false, saldo, esperado, diferenca, desde: ant.em }, registro: { ...registro, diferenca, ...(repetida ? { aMais: { valor: repetida.valor, ate: ultimoGanho(c), lancado: repetida.nome } } : {}) } };
}
