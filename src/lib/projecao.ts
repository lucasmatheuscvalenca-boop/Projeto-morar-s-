// Saldo na conta dia a dia até o fim do mês: parte do saldo que o app espera hoje (a última conferência
// com o banco mais o que entrou e saiu desde então), soma os ganhos que vão cair, tira as contas que vão
// vencer e, nos dias que faltam, o que dá para gastar por dia (o mesmo "por dia" da tela do Mês).
// Não usa a média dos dias que passaram: no começo do mês, um gasto grande (uma viagem) viraria um ritmo
// absurdo repetido até o dia 31.
//
// Até o próximo dinheiro cair, o "por dia" é o que está na conta (menos as contas que vencem antes) dividido pelos
// dias até lá, quando isso é menos que o livre do mês por dia: o livre conta com o ganho que ainda não caiu.
import { addMonths, daysInMonth, diaLocal, isoDate, monthDiff, monthKeyOf, monthName, parseISO } from "./dates";
import { juntasPorMes, nomeComMes, tirarDeAntes, type ContasAntigas } from "./contasAbertas";
import { faltaComDono, pagaOSeparado, separadoNaConta } from "./dinheiroComDono";
import { computeAll, datasNoMes, entraSemDono, fixoDeTodoMes, quedasDaSemana, valorNoMes, type Computed, type IncomeView, type MonthView } from "./finance";
import { marcaGanho, refDoGanho } from "./ganhosDeAntes";
import { diasAteFim, livreDoMes } from "./diaADia";
import { money, r2 } from "./money";
import { saldoDeHoje, saldoPeloAnotado, tiradasDoSaldo, type ContasTiradas } from "./saldo";
import type { Doc } from "./store";

export interface DiaSaldo {
  data: string;
  dia: number;
  saldo: number;
  /** o que entra e o que sai neste dia (sem os gastos do dia a dia) */
  eventos: { nome: string; valor: number; /** entra, mas já tem dono ("a comissão é para a viagem") */ comDono?: true; /** sai, e esta parte quem paga é o separado */ doSeparado?: number }[];
}

/** Até o próximo dinheiro cair, só com o que está na conta: quando dá menos por dia que o livre do mês. */
export interface Aperto {
  /** quanto dá por dia, de hoje até `ate`, com o que está na conta */
  porDia: number;
  /** o que está na conta hoje menos as contas que vencem antes de o dinheiro cair */
  disponivel: number;
  /** o último dia contado (o dia antes de o próximo ganho cair) */
  ate: number;
  /** o dia em que o próximo ganho cai */
  entra: number;
  /** quantos dias, com hoje, até a véspera de o dinheiro cair (com os do mês que vem, quando ele cai lá) */
  dias: number;
  /** o dinheiro só cai no mês que vem (dia `entra` de lá): `ate` é o último dia deste mês */
  proximoMes?: boolean;
  /** não há dia de o dinheiro cair (o ganho que falta não tem dia, ou já passou do dia): `entra` é o último dia do mês, e nenhum texto o diz (`diaDeCair`) */
  semData?: boolean;
  /** as contas dos meses que passaram que ainda estão em aberto, já tiradas de `disponivel` */
  antigas?: ContasAntigas;
  /** o que passou do dia de cair neste mês, e ela não disse se caiu: fora do que dá por dia */
  naoCaiu?: { nome: string; valor: number; dia: number }[];
  /** as do mês passado já marcadas como pagas, que saíram do último saldo sem o app saber se ele já estava sem elas */
  tiradas?: ContasTiradas;
}

export interface Projecao {
  base: number;
  /** o valor por dia que o app mostra: o livre do mês pelos dias que faltam, com hoje (ou o aperto, até o dinheiro cair) */
  porDia: number;
  /** até o dinheiro cair, o valor do dia vem do que está na conta (null quando não aperta) */
  aperto: Aperto | null;
  dias: DiaSaldo[];
  menor: DiaSaldo;
  fim: DiaSaldo;
  /** o primeiro dia em que fica negativo (ou null) */
  negativoEm: DiaSaldo | null;
  /** quando foi a última conferência com o banco */
  conferidoEm: string;
  /** as contas dos meses que passaram que ainda estão em aberto, contadas como a pagar hoje */
  antigas?: ContasAntigas;
  naoCaiu?: Aperto["naoCaiu"];
  tiradas?: ContasTiradas;
}

/**
 * O dia em que o dinheiro cai, para escrever: 20, ou "5 de fevereiro" quando é de outro mês (null: ninguém sabe o dia). `dia` é o do
 * aperto; `hoje`, o de quem lê, quando a conta é de um dia mais à frente ("amanhã já é janeiro").
 */
export function diaDeCair(a: Pick<Aperto, "entra" | "semData" | "proximoMes"> | null | undefined, dia: string, hoje = dia): number | string | null {
  if (!a || a.semData) return null;
  const mes = addMonths(monthKeyOf(dia), a.proximoMes ? 1 : 0);
  return mes === monthKeyOf(hoje) ? a.entra : `${a.entra} de ${monthName(mes).toLowerCase()}`;
}

type DocSaldo = Pick<Doc, "saldos" | "settings" | "emprestimos">;

/**
 * O que passou do dia neste mês e ela não disse se caiu, sem o que já tem dono (Lucas, 30/12; antes contava como o de hoje). `fora`: não é
 * dinheiro que já existe, e entra quando ela disser. `contei`: quem não costuma marcar (nenhum assim no mês passado nem neste: `marcaGanho`)
 * quase sempre já recebeu, e segue contando com ele, com o aviso; até ela dizer que não caiu, ou mandar o saldo do dia dele em diante, que
 * é o que existe. O do próprio dia só fica fora quando ela já disse que não caiu.
 */
export function oQuePassouDoDia(c: Computed, m: MonthView, doc: Pick<Doc, "saldos">, hoje: string): { fora: IncomeView[]; contei: IncomeView[] } {
  const { d: dia } = parseISO(hoje), disseQueNao = (i: IncomeView) => refDoGanho(i.id) in (c.ds?.aindaDevo ?? {});
  const passaram = m.key !== monthKeyOf(hoje) ? [] : m.incomes.filter((i) => i.falta > 0.005 && i.dia != null && (i.dia < dia || (i.dia === dia && disseQueNao(i))));
  const deLa = c.months.filter((v) => v.key === m.key || v.key === addMonths(m.key, -1)), em = doc.saldos.at(-1)?.em, conferiu = em ? diaLocal(em) : "";
  const conta = (i: IncomeView) => !deLa.some((v) => marcaGanho(v, i.tipo === "Fixo")) && !disseQueNao(i) && conferiu < `${m.key}-${String(i.dia).padStart(2, "0")}`;
  return { fora: passaram.filter((i) => !conta(i)), contei: passaram.filter(conta) };
}
/** Para a frase: o nome, quanto falta (sem o que já tem dono) e o dia. */
export const paraAFrase = (ganhos: IncomeView[]): NonNullable<Aperto["naoCaiu"]> => ganhos.map((i) => ({ nome: i.descricao, valor: r2(i.falta - faltaComDono(i)), dia: i.dia! })).filter((x) => x.valor > 0.004);

/**
 * O mês passado acabou com dinheiro esperado, nada marcado como recebido, e com o que saiu anotado: o anotado fica negativo sem motivo, e não
 * diz o que há na conta. Se ela disse que não caiu (ou deu outro dia, ou outro mês), o negativo é de verdade, e ele serve.
 */
function semPartida(c: Computed, m: MonthView, comeco: string | null): boolean {
  const key = addMonths(m.key, -1), v = c.months.find((x) => x.key === key), dela = v?.incomes.filter((i) => !i.auto && i.falta > 0.004) ?? [];
  const disse = (i: IncomeView) => refDoGanho(i.id) in (c.ds?.aindaDevo ?? {}) || Boolean(i.adiou);
  return Boolean(v && (!comeco || key >= comeco) && v.pago > 0.004 && v.recebido < 0.005) && dela.some((i) => i.dia != null) && !dela.some(disse) && !c.months.some((x) => x.incomes.some((i) => i.movidoDe === key));
}

/** O saldo de hoje e o que entra e sai em cada dia que falta (null sem conferência com o banco). */
function montar(c: Computed, m: MonthView, doc: DocSaldo, hoje: string, estimar = false) {
  if (m.key !== monthKeyOf(hoje)) return null;
  const comeco = doc.settings.comecoEm && /^\d{4}-\d{2}/.test(doc.settings.comecoEm) ? doc.settings.comecoEm.slice(0, 7) : null;
  const { y, m: mo, d: hojeDia } = parseISO(hoje), ultimo = daysInMonth(y, mo);
  const { fora, contei } = oQuePassouDoDia(c, m, doc, hoje), passou = (i: IncomeView) => fora.includes(i), naoCaiu = paraAFrase(fora);
  let base: number | null;
  if (doc.saldos.length) {
    // o saldo de hoje parte do que o banco mostrou na última conferência (não do que o app esperava)
    base = saldoDeHoje(doc, c, comeco);
  } else {
    // sem conferência: o que já entrou menos o que saiu, pelo anotado, e separando de cada valor recebido a parte
    // de guardar. Só quando algo já foi marcado como recebido (neste mês ou antes: no dia 1, o que sobrou do mês
    // passado ainda é o que há até o primeiro dinheiro cair); sem nada recebido não há de onde partir.
    // (com o salário atrasado, há: é o que saiu, e nada entrou ainda)
    if (!estimar || (!naoCaiu.length && !c.months.some((v) => v.key <= m.key && (!comeco || v.key >= comeco) && v.recebido >= 0.005))) return null;
    // (o dinheiro com dono não paga os 30%: fica fora do que entra e do que já caiu)
    const entra = entraSemDono(m);
    const parte = m.comeco || entra < 0.005 ? 0 : Math.max(0, (m.guardadoPrevisto / entra) * (m.recebido - (m.donoCaiu ?? 0)) - (m.guardado ?? 0));
    base = r2(saldoPeloAnotado(doc, c, comeco) - parte);
  }
  if (base == null) return null;
  const dia = (n: number | null | undefined) => Math.min(ultimo, Math.max(hojeDia, n ?? ultimo));
  const eventos = new Map<number, DiaSaldo["eventos"]>();
  const poe = (d: number, nome: string, valor: number, comDono = false, doSeparado = 0) => {
    if (Math.abs(valor) < 0.005) return;
    eventos.set(d, [...(eventos.get(d) ?? []), { nome, valor: r2(valor), ...(comDono ? { comDono: true as const } : {}), ...(doSeparado ? { doSeparado } : {}) }]);
  };
  // ganhos que ainda vão cair (sem dia, no último dia do mês: o livre conta com eles; o que passou do dia fica de fora, em `naoCaiu`)
  const semData = new Set<number>();
  for (const i of m.incomes)
    if (i.falta > 0.005 && !passou(i)) {
      const dele = faltaComDono(i), livre = r2(i.falta - dele), quando = i.dia != null ? dia(i.dia) : ultimo, nome = i.dia != null ? i.descricao : `${i.descricao} (sem data)`;
      poe(quando, nome, livre);
      poe(quando, nome, dele, true);
      if (i.dia == null && livre > 0.004) semData.add(ultimo);
    }
  // contas que ainda não foram pagas: as fixas, as de toda semana, as avulsas e as faturas
  for (const rv of m.recorrentes) {
    if (rv.pago) continue;
    if (rv.recurring.semana != null) {
      for (const x of quedasDaSemana(rv, m.key)) poe(dia(parseISO(x.data).d), rv.recurring.conta, -x.valor);
    } else poe(dia(rv.recurring.dia), rv.recurring.conta, -rv.valor);
  }
  // a fatura paga em parte: a parte paga já saiu da conta, sai só o resto
  for (const b of m.avulsas) if (!b.pago) poe(dia(b.dia), b.conta, -(b.valor - (b.pagoParcial ?? 0)), false, pagaOSeparado(b));
  // a de um mês que passou e ficou sem pagar também sai daqui, hoje, como a atrasada deste mês: o livre do mês novo não
  // muda (ela é do outro), mas o que está na conta não é para o dia a dia
  const antigas = tirarDeAntes(c, hoje), tiradas = tiradasDoSaldo(c, doc.saldos, hoje);
  for (const a of antigas) poe(hojeDia, nomeComMes(a), -a.valor);
  // só os ganhos com dia marcado tiram o "sem data" do último dia
  const comData = new Set(m.incomes.filter((i) => i.falta > 0.005 && i.dia != null && !passou(i)).map((i) => dia(i.dia)));
  // sem o que não caiu, o livre não passa do que existe: o que está na conta e o que ainda entra, menos o que ainda sai até o fim do mês
  // (quem nunca disse o saldo: o que existe é só pelo anotado, e o que não caiu sai também do livre, com a parte dele que iria para guardar)
  const ja = m.guardado ?? 0, tira = doc.saldos.length ? 0 : naoCaiu.reduce((a, x) => a + x.valor, 0);
  const livre = r2(livreDoMes(m).livre - tira + Math.max(ja, m.guardadoPrevisto) - Math.max(ja, m.guardadoPrevisto - tira * m.metaGuardar));
  // (nem o anotado serve, com o app contando com um ganho que ela não marca, ou depois de um mês em que ela não marcou nenhum. Este só com um
  // ganho deste mês que passou do dia: fora dele o número subia, e na dúvida vale o menor)
  const semBase = !doc.saldos.length && (contei.length > 0 || (naoCaiu.length > 0 && semPartida(c, m, comeco)));
  const separado = separadoNaConta(c, m), existe = semBase ? livre : [...eventos.values()].flat().reduce((a, e) => a + (e.comDono ? 0 : e.valor + (e.doSeparado ?? 0)), base - separado);
  return { base, semBase, eventos, hojeDia, ultimo, y, mo, semData: semData.has(ultimo) && !comData.has(ultimo), separado, ...(tiradas ? { tiradas } : {}), ...(antigas.length ? { antigas: juntasPorMes(antigas) } : {}), ...(naoCaiu.length ? { naoCaiu } : {}), livre: naoCaiu.length ? r2(Math.min(livre, existe)) : livre, /** o `livre` daqui é o que existe na conta, e não o do mês */ doQueExiste: existe < livre - 0.004, proximo: () => proximoDinheiro(c, m, doc.settings) };
}

/**
 * O primeiro dinheiro do mês que vem (o dia) e as contas de lá que vencem antes dele: para quando não entra mais
 * nada neste mês. Usa o mês que vem quando ele já foi montado; senão, este mês como modelo (o ganho fixo e as contas
 * fixas e parcelas que continuam se repetem).
 */
function proximoDinheiro(c: Computed, m: MonthView, settings: DocSaldo["settings"]): { entra: number; antes: number } | null {
  const key = addMonths(m.key, 1);
  const prox = c.months.find((v) => v.key === key);
  // o mês que vem ainda não foi montado: calcula como ele vai ficar, para as faturas e parcelas que vencem antes
  // de o dinheiro cair entrarem na conta (sem isso, só as contas fixas entravam)
  const previsto = prox ? null : c.ds ? computeAll({ ...c.ds, months: [...c.ds.months, { key, guardado: null }] }, c.today).months.find((v) => v.key === key) ?? null : null;
  const { y, m: mo } = parseISO(key);
  const ultimo = daysInMonth(y, mo);
  const diaDo = (i: { dia?: number | null; tipo: string }) =>
    i.dia != null ? Math.min(ultimo, Math.max(1, i.dia)) : i.tipo === "Fixo" ? Math.min(ultimo, Math.max(1, settings.diaFixo ?? 1)) : null;
  const ganhos = prox ? prox.incomes.filter((i) => !i.auto && i.falta > 0.005) : m.incomes.filter((i) => fixoDeTodoMes(i) && i.ganho > 0.005);
  const dias = ganhos.map(diaDo).filter((d): d is number => d != null);
  if (!dias.length) return null;
  const entra = Math.min(...dias);
  const origem = prox ?? previsto ?? m;
  const montado = Boolean(prox ?? previsto);
  const continua = (r: MonthView["recorrentes"][number]["recurring"]) => {
    const k = monthDiff(r.inicio.slice(0, 7), key) + 1;
    return k >= 1 && (r.parcelas == null || k <= r.parcelas) && !(r.fim && key > r.fim) && (!r.anual || (k - 1) % 12 === 0);
  };
  let antes = 0;
  for (const rv of origem.recorrentes) {
    if (montado ? rv.pago : !continua(rv.recurring)) continue;
    if (rv.recurring.semana != null) {
      // (com este mês de modelo, são as semanas do outro inteiras, mesmo com as deste já pagas)
      const quedas = montado ? quedasDaSemana(rv, key) : datasNoMes(rv.recurring.semana, key, rv.recurring.inicio).map((data) => ({ data, valor: valorNoMes(rv.recurring, key) }));
      for (const x of quedas) if (parseISO(x.data).d < entra) antes += x.valor;
    } else if (rv.recurring.dia != null && Math.min(ultimo, rv.recurring.dia) < entra) antes += rv.valor;
  }
  if (montado) for (const b of origem.avulsas) if (!b.pago && b.dia != null && Math.min(ultimo, b.dia) < entra) antes += b.valor - (b.pagoParcial ?? 0) - pagaOSeparado(b);
  return { entra, antes: r2(antes) };
}

function calcularAperto(m: MonthView, hoje: string, b: NonNullable<ReturnType<typeof montar>>): Aperto | null {
  // (cada valor vai com o que saiu dele, e nada mais: é o que a resposta diz que tirou)
  const { hojeDia, ultimo } = b, comNaoCaiu = b.naoCaiu ? { naoCaiu: b.naoCaiu } : {}, comAntigas = { ...(b.antigas ? { antigas: b.antigas } : {}), ...comNaoCaiu, ...(b.tiradas ? { tiradas: b.tiradas } : {}) };
  // o que ela separou ("a comissão é para a viagem") está na conta, mas não é para o dia a dia; o que vem com dono também não
  // (e a compra que é dele, na fatura, quem paga é ele)
  const base = b.base - b.separado, eventos = new Map([...b.eventos].map(([k, es]) => [k, es.filter((e) => !e.comDono).map((e) => ({ ...e, valor: r2(e.valor + (e.doSeparado ?? 0)) }))] as const));
  // o próximo dia em que entra dinheiro
  let entra: number | null = null;
  for (let d = hojeDia; d <= ultimo && entra == null; d++) if ((eventos.get(d) ?? []).some((e) => e.valor > 0)) entra = d;
  const diasMes = diasAteFim(m, hoje);
  const porDiaMes = diasMes > 0 ? Math.max(0, livreDoMes(m).livre) / diasMes : 0;
  // com dinheiro que passou do dia e não caiu, o do dia também não passa do que existe até o fim do mês
  const semEle = b.naoCaiu && diasMes > 0 ? Math.max(0, b.livre) / diasMes : Infinity;
  const oMenor = (x: Aperto | null): Aperto | null =>
    semEle < (x ? x.porDia : porDiaMes) - 0.005 ? { porDia: r2(semEle), disponivel: r2(Math.min(b.livre, x?.disponivel ?? Infinity)), ate: ultimo, entra: ultimo, dias: diasMes, semData: true, ...(b.doQueExiste ? comAntigas : comNaoCaiu) } : x;
  // sem saber o que há na conta, não há aperto: só sai o que ela disse que não caiu, ou que era para ter caído
  if (b.semBase) return oMenor(null);
  // não entra mais nada neste mês: o que está na conta tem de durar até o primeiro dinheiro do mês que vem (em 28/12,
  // com o salário só em 5/1, os R$ 800 livres de dezembro não são para gastar em 4 dias, e sim em 8)
  const proximo = entra == null ? b.proximo() : null;
  if (entra == null && proximo) {
    let disponivel = base - proximo.antes;
    for (let d = hojeDia; d <= ultimo; d++) disponivel += (eventos.get(d) ?? []).reduce((a, e) => a + e.valor, 0);
    const dias = ultimo - hojeDia + 1 + (proximo.entra - 1);
    const porDia = Math.max(0, disponivel) / dias;
    if (porDia >= porDiaMes - 0.005) return oMenor(null);
    return oMenor({ porDia: r2(porDia), disponivel: r2(disponivel), ate: ultimo, entra: proximo.entra, dias, proximoMes: true, ...comAntigas });
  }
  // só falta cair o que atrasou, e não há outro dinheiro para vir: o que está na conta dura até o fim do mês
  const semOutro = entra == null && Boolean(b.naoCaiu);
  if (semOutro) entra = ultimo + 1;
  if (entra == null || entra <= hojeDia) return oMenor(null);
  let disponivel = base;
  for (let d = hojeDia; d < entra; d++) disponivel += (eventos.get(d) ?? []).reduce((a, e) => a + e.valor, 0);
  const dias = entra - hojeDia;
  const porDia = Math.max(0, disponivel) / dias;
  if (porDia >= porDiaMes - 0.005) return oMenor(null);
  return oMenor({ porDia: r2(porDia), disponivel: r2(disponivel), ate: entra - 1, entra: Math.min(entra, ultimo), dias, ...(semOutro || (entra === ultimo && b.semData) ? { semData: true } : {}), ...comAntigas });
}

/**
 * Até o próximo dinheiro cair, quanto dá por dia com o que está na conta (null se não aperta). Com conferência, parte
 * do saldo do banco; sem ela, do que foi anotado como recebido, pago e guardado.
 */
export function apertoDoMes(c: Computed, m: MonthView, doc: DocSaldo, hoje: string): Aperto | null {
  const b = montar(c, m, doc, hoje, true);
  return b ? calcularAperto(m, hoje, b) : null;
}

/** O mesmo, achando o mês de hoje. */
export function apertoDeHoje(c: Computed, doc: DocSaldo, hoje: string): Aperto | null {
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  return m ? apertoDoMes(c, m, doc, hoje) : null;
}

/** null quando ainda não houve nenhuma conferência com o banco (sem ela não dá para saber o saldo). */
export function projecaoSaldo(c: Computed, m: MonthView, doc: DocSaldo, hoje: string): Projecao | null {
  const b = montar(c, m, doc, hoje);
  if (!b) return null;
  const { base, eventos, hojeDia, ultimo, y, mo } = b;
  // gastos do dia a dia nos dias que faltam (os de hoje já estão anotados): o livre do mês repartido por dia; com
  // aperto, até o dinheiro cair vai o valor do dia que cabe na conta, e o resto do livre se reparte depois
  const aperto = calcularAperto(m, hoje, b);
  const livre = Math.max(0, b.livre);
  const restantes = ultimo - hojeDia;
  const passoMes = restantes > 0 ? livre / restantes : 0;
  const depois = aperto ? (ultimo - aperto.ate > 0 ? Math.max(0, livre - aperto.porDia * (aperto.ate - hojeDia)) / (ultimo - aperto.ate) : 0) : passoMes;
  const passo = (d: number) => (d <= hojeDia ? 0 : aperto && d <= aperto.ate ? aperto.porDia : depois);
  const dias: DiaSaldo[] = [];
  let saldo = base;
  for (let d = hojeDia; d <= ultimo; d++) {
    const ev = eventos.get(d) ?? [];
    // a conta corre sem arredondar (centavo a centavo, 28 dias de R$ 33,333… desviariam); arredonda só o que mostra
    saldo += ev.reduce((a, e) => a + e.valor, 0) - passo(d);
    dias.push({ data: isoDate(y, mo, d), dia: d, saldo: r2(saldo), eventos: ev });
  }
  const menor = dias.reduce((a, x) => (x.saldo < a.saldo ? x : a), dias[0]);
  return { base, porDia: r2(aperto ? aperto.porDia : livre / (restantes + 1)), aperto, dias, menor, fim: dias[dias.length - 1], negativoEm: dias.find((x) => x.saldo < 0) ?? null, conferidoEm: doc.saldos[doc.saldos.length - 1].em, ...(b.tiradas ? { tiradas: b.tiradas } : {}), ...(b.antigas ? { antigas: b.antigas } : {}), ...(b.naoCaiu ? { naoCaiu: b.naoCaiu } : {}) };
}

/** "gastando só o livre (R$ 80,00 por dia)" ou, com aperto, "gastando só o de cada dia (R$ 33,00 até o dia 14)". */
export function gastandoTexto(p: Pick<Projecao, "porDia" | "aperto" | "dias">): string {
  if (p.porDia <= 0) return "sem gastar mais nada";
  const cai = diaDeCair(p.aperto, p.dias[0].data);
  return p.aperto ? `gastando só o de cada dia (${money(p.porDia)} por dia ${cai ? `até o dinheiro cair, dia ${cai}` : "até o fim do mês"})` : `gastando só o livre (${money(p.porDia)} por dia)`;
}

/** A resposta da conversa: "como fica meu saldo até o fim do mês?" */
export function textoProjecao(p: Projecao | null, nomeMes: string): string {
  if (!p) return "Para eu prever o saldo dia a dia, preciso do saldo do banco uma vez. Mande, por exemplo: *saldo 1.090* (a soma das suas contas).";
  const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const linhas = [`*Saldo na conta até o fim de ${nomeMes}*`, `Hoje: ${money(p.base)} (pelo que foi anotado desde a última conferência).`];
  const marcos = p.dias.filter((d) => d.eventos.length).slice(0, 6);
  for (const d of marcos) linhas.push(`${ddmm(d.data)}: ${d.eventos.map((e) => `${e.nome} ${e.valor > 0 ? "+" : "−"}${money(Math.abs(e.valor))}`).join(", ")} → ${money(d.saldo)}`);
  const gastando = gastandoTexto(p);
  if (p.negativoEm) linhas.push(`\nAtenção: mesmo ${gastando}, fica negativo no dia ${ddmm(p.negativoEm.data)}${p.negativoEm.eventos.some((e) => e.valor < 0) ? ", quando vencem contas antes de o dinheiro entrar" : ""}. O mais apertado é ${ddmm(p.menor.data)}: ${money(p.menor.saldo)}.`);
  else linhas.push(`\n${gastando[0].toUpperCase()}${gastando.slice(1)}, termina o mês com *${money(p.fim.saldo)}*. O dia mais apertado é ${ddmm(p.menor.data)}: ${money(p.menor.saldo)}.`);
  return linhas.join("\n");
}
