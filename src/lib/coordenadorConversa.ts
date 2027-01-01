// O coordenador do mês na conversa (app e WhatsApp): lê a pergunta, monta o que o app sabe da pessoa e responde
// com o card (no app) e a imagem com os botões (no WhatsApp). Também guarda as dívidas que a pessoa conta.
import { categorizarCom } from "./categorias";
import { CDI_PADRAO } from "./consultor";
import { ehConsumo, mesesDoPlano, pagouJurosRecentes } from "./consultorDados";
import type { CartaoCoordenador, CartoesConversa } from "./cartaoConversa";
import {
  cabeAMais, fraseDasAntigas, fraseDasQueFicam, fraseDasTiradas, frasesDoPlano, linhaDoDia, ondeUsarExtra, ordemDasDividas, planoDaMeta, planoDeSaida, situacaoReserva, textoDoCoordenador, feminino, mesLongo, pctMes,
  type AgendaCoord, type ContextoCoord, type Divida, type RespostaCoord,
} from "./coordenador";
import { gastoNoDiaADia, proximosMovimentos, type Movimento } from "./agendaDinheiro";
import { comoFicaADivida, extraDaConversa, lerPagandoMais, lerPagouParcela, lerRespostaDaParcela, pagandoNoMes, pagarParcela, parcelaNasContas, parcelaSemResposta, perguntaDaParcela, perguntouAgora, porNasContas } from "./dividaNoMes";
import { acabou, baixarParcela, contaDaParcela, contaDesmarcada, contaPaga, contasParecidas, mesmoNome, mesmoValor, nomeDoPagamento, parcelaPagaNo } from "./parcelaPaga";
import { diaLongo, doDono, naoPodeEsperar, possoComprar } from "./possoComprar";
import { descontoTemPrazo, falaDoDesconto, lerPrazo, PERGUNTA_DO_PRAZO, prazoNaFrase } from "./prazoDoDesconto";
import { COM_A_RESERVA, continuaCompra, lerPedidoCoordenador, nomeSemApontar, prazosParaEscolher, type PedidoCoord } from "./coordenadorPedido";
import { addDays, addMonths, daysBetween, daysInMonth, diaLocal, isoDate, monthDiff, monthKeyOf, monthLast, monthName, parseISO, todayISO } from "./dates";
import { apertoDoMes, oQuePassouDoDia, projecaoSaldo } from "./projecao";
import { mesmoDinheiro, tiradasDoSaldo } from "./saldo";
import { ficamNaLista, juntasPorMes, mesesDeAntes, tirarDeAntes, type ContaAberta } from "./contasAbertas";
import { FALTA_GANHO, diasAteFim, hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import { cabeNoSeparado, separadoPara } from "./donoConversa";
import { pagaOSeparado, separadoNaConta } from "./dinheiroComDono";
import { comOsMeses, contaNoMes, ehContaDaFatura, faturaDaCompra, listaCartoes, valorNoMes, type Bill, type Computed, type Dataset, type IncomeView, type MonthView } from "./finance";
import { rendaDasFontes } from "./fontes";
import { emReais } from "./conversaLivre";
import { money, r2 } from "./money";
import { jaSaiuDela } from "./parteDaConta";
import { getComputed, ops } from "./repo";
import { ERROU } from "./reciboTexto";
import { ADMIN, mutate, noModoTeste, readDoc, readDocDe, usuarioAtual, type Doc, type UndoOp } from "./store";
import { guardadoDaPessoa } from "./sobreMim";
import { fold, plain } from "./text";

export interface RespostaCoordenador {
  reply: string;
  cartoes: CartoesConversa;
  cartao?: CartaoCoordenador;
  /** a frase que vai com a imagem no WhatsApp */
  legenda: string;
  /** o que a pessoa usou (não recebe mais a dica disso, e o botão dá lugar a outra coisa) */
  uso: string;
}

const EMPRESTIMO = /\b(emprestimo|financiamento|consignado|credito pessoal|acordo|renegociacao)\b/;

/** O que o coordenador sabe da pessoa: os próximos 12 meses do plano, o guardado, as metas, as dívidas e as parcelas. */
/** O mesmo aperto do cartão de hoje: só quando a conta dá menos por dia que o livre do mês. */
function caixaDeHoje(a: ReturnType<typeof apertoDoMes>, cur: MonthView, hoje: string): ContextoCoord["caixa"] {
  if (!a || a.porDia >= Math.max(0, livreDoMes(cur).livre) / Math.max(1, diasAteFim(cur, hoje)) - 0.004) return null;
  return { disponivel: a.disponivel, porDia: a.porDia, dias: a.dias, quando: a.semData ? "até o próximo dinheiro cair" : `até o dinheiro cair, dia ${a.entra}${a.proximoMes ? " do mês que vem" : ""}` };
}

/** Com um cartão só, em que dia vence a fatura de uma compra feita hoje. Com mais de um, não dá para saber qual. */
function primeiraFatura(d: Doc, hoje: string): AgendaCoord["fatura"] {
  const cartoes = listaCartoes(d.settings);
  if (cartoes.length !== 1) return null;
  const [k] = cartoes;
  const { y, m, d: dia } = parseISO(hoje);
  const f = faturaDaCompra({ noCartao: true, month: isoDate(y, m, 1).slice(0, 7), dia, parcelas: 1, cartaoId: k.id }, cartoes);
  if (!f) return null;
  const v = parseISO(`${f.primeira}-01`);
  return { cartao: k.nome, vence: isoDate(v.y, v.m, Math.min(daysInMonth(v.y, v.m), k.vencimento)) };
}

/** O dinheiro com data: o conselho olha 4 meses, e a lista vai até 8. Null quando a lista não conta quase tudo o que a pessoa ganha (sem datas, erraria). */
function agendaDaPessoa(d: Doc, ds: Dataset, c: Computed, cur: MonthView, hoje: string, rendaDoMesQueVem: number, guardarHoje: number): AgendaCoord | null {
  const atual = monthKeyOf(hoje);
  const movimentos = proximosMovimentos(d, ds, c, hoje, 8).filter((m) => !m.comDono);
  const vem = addMonths(atual, 1);
  // a fatura sai inteira, mas a compra que é do separado quem paga é ele, e não o que entra
  if (ds.bills.some((b) => b.doDono)) for (const x of comOsMeses(ds, c, Array.from({ length: 8 }, (_, k) => addMonths(atual, k))).months) for (const b of x.avulsas) {
    const cobre = pagaOSeparado(b), sai = r2((b.pagoParcial ?? 0) - b.valor), m = cobre ? movimentos.find((y) => y.nome === b.conta && y.valor === sai && (y.de ?? y.data).startsWith(x.key)) : undefined;
    if (m && !(m.valor = r2(m.valor + cobre))) movimentos.splice(movimentos.indexOf(m), 1);
  }
  const entraNoQueVem = movimentos.filter((m) => m.valor > 0 && m.data.startsWith(vem)).reduce((a, m) => a + m.valor, 0);
  if (entraNoQueVem <= 0.004 || entraNoQueVem < rendaDoMesQueVem * 0.85) return null;
  // o que há na conta: o livre do mês sem o que ainda vai entrar e com o que ainda vai sair (e nunca mais que o banco mostrou)
  const doMes = movimentos.filter((m) => (m.de ?? m.data).startsWith(atual) && !m.varia).reduce((a, m) => a + m.valor, 0);
  // o que passou do dia sem ela dizer que caiu: de quem não marca recebimento, conta como o de hoje; o dos outros, só depois que cair
  const passou = oQuePassouDoDia(c, cur, d, hoje), tem = (l: IncomeView[], m: Movimento) => l.some((i) => i.descricao === m.nome), atrasados = movimentos.filter((m) => m.valor > 0 && m.atrasada);
  for (const m of atrasados) if (tem(passou.contei, m)) delete m.atrasada;
  // (menos a conta de um mês que passou e ainda vai sair dele: o livre deste mês não sabe dela)
  const saldo = projecaoSaldo(c, cur, d, hoje)?.base ?? null, banco = saldo == null ? null : r2(saldo - separadoNaConta(c, cur)), antigas = soma(tirarDeAntes(c, hoje));
  const na = (v: number, sai = antigas) => (banco == null ? v : Math.min(r2(banco - sai), v)), semEles = r2(livreDoMes(cur).livre - doMes), fora = banco == null ? [] : atrasados.filter((m) => tem(passou.fora, m));
  // (com o saldo do banco, o que existe é ele: não falta o que não foi marcado. O que a conta já cobre não entra de novo quando cair, e nada
  // dele entra se o saldo é do dia em que ele era para cair, ou de depois)
  const peloMes = r2(semEles + fora.reduce((a, m) => a + m.valor, 0));
  let cobre = r2(na(peloMes) - na(semEles));
  for (const m of fora) {
    const usa = diaLocal(d.saldos.at(-1)!.em) >= m.atrasada! ? m.valor : Math.min(m.valor, cobre);
    cobre = r2(Math.max(0, cobre - usa));
    if (!(m.valor = r2(m.valor - usa))) movimentos.splice(movimentos.indexOf(m), 1);
  }
  const base = na(peloMes), tudo = peloMes + guardarHoje, tirou = r2(na(tudo, 0) - na(tudo));
  return { hoje, base, semGuardar: r2(na(tudo) - base), ...(tirou > 0.004 ? { tirou } : {}), movimentos, ate: monthLast(addMonths(atual, 3)), longe: monthLast(addMonths(atual, 7)), diaADia: gastoNoDiaADia(d, c, hoje), fatura: primeiraFatura(d, hoje) };
}

const soma = (xs: ContaAberta[]) => r2(xs.reduce((t, x) => t + x.valor, 0));

/**
 * O que ficou sem pagar num mês que já passou. Se o dinheiro daquele mês cobria, ele ainda está na conta (ou ela pagou e não marcou).
 * Sem o que entrou nele, ou com mais guardado do que entrou, o app não sabe: não tira nada.
 */
function faltouPagar(c: Computed, hoje: string): number {
  const antigas = tirarDeAntes(c, hoje);
  return r2(mesesDeAntes(c, hoje).reduce((t, m) => t + (m.comeco || m.recebido <= Math.max(0, m.guardado ?? 0) ? 0 : Math.min(soma(antigas.filter((a) => a.mes === m.key)), Math.max(0, (m.guardado ?? 0) - m.restantePrevisto))), 0));
}

export function contextoDoCoordenador(d: Doc, ds: Dataset, c: Computed, hoje: string, cdi: number | null = null): ContextoCoord {
  const atual = monthKeyOf(hoje);
  const { meses, irregular } = mesesDoPlano(d, ds, c, hoje);
  const cur = c.overview.atual ?? c.months.find((m) => m.key === atual);
  const dividas = d.dividas ?? [];
  const ehDivida = (nome: string) => EMPRESTIMO.test(fold(nome)) || dividas.some((x) => fold(nome).includes(fold(x.nome)) || fold(x.nome).includes(fold(nome)));
  const parceladas = ds.recurring
    .filter((r) => r.parcelas != null && r.inicio && !(r.fim && r.fim < atual) && !ehDivida(r.conta) && !dividas.some((x) => x.conta === r.id))
    .map((r) => ({ nome: r.conta, parcela: r.valor, restantes: (r.parcelas as number) - (monthDiff(r.inicio.slice(0, 7), atual) + 1) }))
    .filter((p) => p.restantes > 0);
  const aperto = cur ? apertoDoMes(c, cur, d, hoje) : null, caixa = cur ? caixaDeHoje(aperto, cur, hoje) : null, h = cur ? hojeDoMes(cur, hoje, undefined, aperto) : null;
  // o que ainda vai cair e já tem dono: some da conta, e a resposta diz. A parte que paga conta do mês continua contando
  const vem = proximosMovimentos(d, ds, c, hoje, 3).filter((m) => m.valor > 0 || m.semValor), comDono = vem.filter((m) => m.comDono);
  const soDoDono = (nome: string) => comDono.some((m) => m.nome === nome) && !vem.some((m) => m.nome === nome && !m.comDono);
  const guardarHoje = cur && !cur.comeco ? r2(Math.max(0, cur.guardadoPrevisto - (cur.guardado ?? 0))) : 0;
  return {
    atual,
    meses: meses.map((m) => ({ key: m.key, rotulo: m.rotulo, renda: m.renda, guardar: m.guardar, sobra: m.folga, parcelas: m.parcelas, ...(m.certo ? { certo: m.certo } : {}), ...(m.motivo ? { motivo: m.motivo } : {}) })),
    livreHoje: cur ? livreDoMes(cur).livre : 0,
    guardarHoje,
    rendaAtual: meses[0]?.renda ?? 0,
    diasAteFim: cur ? diasAteFim(cur, hoje) : 30,
    hoje: h ? { limite: h.limite, resta: r2(h.limite - h.gasto) } : null,
    caixa,
    ...(caixa && aperto?.antigas ? { naCaixa: r2(aperto.antigas.contas.reduce((t, x) => t + x.valor, 0)) } : {}),
    guardado: guardadoDaPessoa(d, r2(c.overview.totalGuardado)),
    ...(guardadoDaPessoa(d, r2(c.overview.totalGuardado)) > c.overview.totalGuardado + 0.004 ? { guardadoDeOnde: c.overview.totalGuardado > 0.004 ? "com o que você me contou" : "você me contou" } : {}),
    deAntes: faltouPagar(c, hoje),
    custoMes: r2(Math.max(0, c.overview.mediaContas)),
    mesesReserva: d.settings.mesesReserva || 6,
    metas: d.metas.map((m) => ({ nome: m.nome, alvo: m.alvo, atual: m.atual, prazo: m.prazo })),
    dividas: dividas.map((x) => ({ ...x, nasContas: parcelaNasContas(ds, x, atual) })),
    parceladas,
    cdiAno: cdi ?? CDI_PADRAO,
    jurosRecentes: pagouJurosRecentes(ds, atual),
    rendaIrregular: irregular,
    semContas: !ds.recurring.some((r) => !(r.fim && r.fim < atual)) && !ds.bills.some((b) => b.tipo === "Fixa"),
    queVariam: (d.fontes ?? []).filter((f) => !f.meses?.length && meses.some((m) => rendaDasFontes([f], d, m.key, hoje) > 0.004) && !soDoDono(f.nome)).map((f) => f.nome),
    ...(comDono.length ? { comDono: comDono.map((x) => { const conta = vem.find((m) => m.nome === x.nome && m.data === x.data && !m.comDono)?.valor; return { nome: x.nome, data: x.data, para: x.para ?? "", ...(x.semDia ? { semDia: true as const } : {}), ...(x.guarda ? { guarda: true as const } : {}), ...(conta ? { conta } : {}) }; }) } : {}),
    agenda: cur ? agendaDaPessoa(d, ds, c, cur, hoje, meses[0]?.renda ?? 0, guardarHoje) : null,
  };
}

/** Anota a dívida ou atualiza a que já existe (com `ja`), guardando quanto era no começo. `contou`: o saldo é o que ela disse agora. */
export function guardarDivida(d: Doc, ja: Divida | null, x: { nome: string; saldo: number; juros: number; parcela?: number }, hoje = todayISO(), contou = true): Divida {
  const lista = d.dividas ?? [];
  // a primeira dívida de uma lista vazia abre um plano novo: as que acabaram antes não contam nele
  if (!lista.length) d.dividasPagas = [];
  const nova: Divida = {
    id: ja?.id ?? `div-${Date.now().toString(36)}`,
    nome: ja?.nome ?? x.nome,
    saldo: x.saldo,
    juros: x.juros,
    ...(x.parcela ? { parcela: x.parcela } : {}),
    em: new Date().toISOString(),
    comeco: Math.max(ja?.comeco ?? ja?.saldo ?? 0, x.saldo),
    ...(ja?.nasContas ? { nasContas: true } : {}),
    ...(ja?.conta ? { conta: ja.conta } : {}),
    ...(ja?.suaConta ? { suaConta: true as const } : {}),
    ...(ja?.pagas ? { pagas: ja.pagas } : {}),
    mes: contou || !ja ? monthKeyOf(hoje) : ja.mes ?? ja.em.slice(0, 7),
    ...(!ja || (contou && Math.abs(x.saldo - ja.saldo) > 0.004) ? { disseEm: new Date().toISOString() } : ja.disseEm ? { disseEm: ja.disseEm } : {}),
  };
  // a parcela mudou: a conta que o app criou para ela muda junto
  if (ja?.conta && !ja.suaConta && x.parcela && x.parcela !== ja.parcela) ops.mudarValorFixa(d, ja.conta, x.parcela, monthKeyOf(hoje));
  d.dividas = ja ? lista.map((y) => (y.id === ja.id ? nova : y)) : [...lista, nova].slice(-12);
  return nova;
}

/** Tira a dívida da lista. Quitada: guarda o quanto era, para o andamento do plano (a apagada por engano, não). `pagou`: quem acabou com ela foi um pagamento, e corrigir um deles pode trazê-la de volta. Quando é ela que diz "quitei", não volta. */
export function tirarDivida(d: Doc, id: string, quitada: boolean, hoje = todayISO(), pagou = false): UndoOp[] {
  const alvo = d.dividas?.find((x) => x.id === id);
  if (!alvo) return [];
  d.dividas = d.dividas!.filter((x) => x.id !== id);
  // a parcela acaba junto com a dívida (a que já foi paga continua no mês dela). A conta que já era dela só sai se a dívida
  // foi quitada, e com os meses que passaram: apagar a dívida por engano não a leva
  const mes = monthKeyOf(hoje), r = contaDaParcela(d, alvo, mes), dela = r != null && (alvo.suaConta || alvo.conta !== r.id);
  const paga = r && d.recurringPaid.filter((p) => p.recurringId === r.id && p.pago && p.month >= mes).map((p) => p.month).sort().at(-1);
  const fixa = r && { ...r }, undo = r && (quitada || !dela) ? ops.encerrarFixa(d, r.id, mes, paga ?? (dela ? addMonths(mes, -1) : undefined)) : [];
  if (quitada) d.dividasPagas = [...(d.dividasPagas ?? []), { nome: alvo.nome, comeco: Math.max(alvo.comeco ?? alvo.saldo, alvo.saldo), em: new Date().toISOString(), ...(pagou ? { era: { divida: alvo, mes, ...(fixa ? { fixa } : {}) } } : {}) }].slice(-12);
  return undo;
}

/** O plano das dívidas com o quanto sobra por dia. Se o app não sabe se a parcela já está nas contas, pergunta antes: o dia depende disso. */
async function planoDasDividas(ctx: ContextoCoord, doc: Doc, hoje: string, nota?: string, id?: string): Promise<RespostaCoordenador> {
  const falta = parcelaSemResposta(ctx.dividas, id);
  const extra = planoDeSaida(ctx)?.extra ?? 0;
  if (falta) {
    // sem a resposta, o plano só sugere o que cabe neste mês mesmo com a parcela
    const com = structuredClone(doc);
    for (const x of ctx.dividas) if (x.nasContas === false) porNasContas(com, x, null, hoje);
    const p = pagandoNoMes(com, hoje, extra);
    ctx.pagando = p && { ...p, semDia: true };
  } else ctx.pagando = pagandoNoMes(doc, hoje, extra);
  const r = montar(ordemDasDividas(ctx, nota), "dividas", nota);
  return falta ? perguntando(r, falta, ctx.dividas.length) : r;
}
/** A resposta com a pergunta da parcela no fim, e o Sim e o Não no lugar dos botões. */
async function perguntando(r: RespostaCoordenador, falta: Divida, quantas: number, extra?: number | null): Promise<RespostaCoordenador> {
  const q = perguntaDaParcela(falta, quantas);
  await mutate((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), divida: falta.id, ...(extra ? { extra } : {}) }; });
  return { ...r, reply: `${r.reply}\n\n${q.texto}`, legenda: r.cartao && r.legenda.startsWith("Mudou alguma") ? q.texto : `${r.legenda}\n\n${q.texto}`, cartoes: { ...r.cartoes, botoes: q.botoes } };
}

type ComMudanca = RespostaCoordenador & { mudou: boolean };
const VER_PLANO = { titulo: "Ver o plano", texto: "como saio das dívidas?" };
const DESFAZER = { titulo: "Desfazer", texto: "desfazer" };
const mesCurto = (k: string) => monthName(k).split(" ")[0].toLowerCase();
const daDivida = (x: Pick<Divida, "nome">) => `${feminino(x.nome) ? "da" : "do"} ${x.nome.toLowerCase()}`;
const cortarTitulo = (t: string) => (t.length > 20 ? `${t.slice(0, 19).trim()}…` : t);

/** Quanto a dívida baixou, de `antes` até agora. */
const saiuDela = (d: Doc, antes: Divida) => r2(antes.saldo - (d.dividas?.find((y) => y.id === antes.id)?.saldo ?? 0));

/** "paguei 500 da tia no cartão": a dívida desce como no Pix (a parcela inteira tira os juros antes), e o gasto, na fatura, é de quem chama. */
export function desceADivida(d: Doc, x: Divida, valor: number, hoje: string): { undo: UndoOp[]; abateu: NonNullable<Bill["abateu"]>; linha: string } {
  const lista = d.dividas ?? [], mes = monthKeyOf(hoje), undo: UndoOp[] = [{ op: "setDividas", value: lista, pagas: d.dividasPagas ?? [] }];
  if ((x.parcela ?? 0) > 0.004 && valor >= x.parcela! * 0.95 && !parcelaPagaNo(d, x, mes)) undo.push(...baixarParcela(d, x, mes, valor));
  const andou = d.dividas !== lista, novo = andou ? d.dividas?.find((y) => y.id === x.id)?.saldo ?? 0 : r2(Math.max(0, x.saldo - valor));
  if (!andou && novo <= 0.004) undo.push(...tirarDivida(d, x.id, true, hoje, true));
  else if (!andou) guardarDivida(d, x, { nome: x.nome, saldo: novo, juros: x.juros, parcela: x.parcela }, hoje, false);
  return { undo, abateu: { divida: x.id, valor: !andou && novo > 0.004 ? valor : saiuDela(d, x), ...(andou ? { parcela: mes } : {}) }, linha: novo <= 0.004 ? "Quitada! Uma dívida a menos." : andou ? comoFicaADivida(lista, d, true) : `Faltam *${money(novo)}*.` };
}

/** O que ela disse da parcela: o Sim e o Não de "já está nas contas?", qual conta é, ou que pagou. */
export async function respostaDaParcela(texto: string, hoje: string, agora: Date, origem = "app"): Promise<ComMudanca | null> {
  const antes = await readDoc(), lida = lerRespostaDaParcela(texto, antes, agora);
  if (!lida) {
    // "o carro", logo depois de "Qual parcela você pagou?"
    const p = lerPagouParcela(texto, antes.dividas ?? [], hoje), qual = p || /\d/.test(texto) ? null : perguntouAgora(antes, /^Qual parcela( de [a-zç]+)? você pagou\?/);
    const dela = qual && lerPagouParcela(`paguei a parcela do ${fold(texto).trim().replace(/^(?:(?:foi|e|eh|a|o|do|da|de|parcela|prestacao) )+/, "")}${qual[1] ?? ""}`, antes.dividas ?? [], hoje);
    return p || dela?.divida ? pagouParcela((p ?? dela)!, hoje, origem) : null;
  }
  const { divida } = lida, parcela = money(divida.parcela ?? 0), extra = antes.esperando?.divida === divida.id ? antes.esperando.extra : null;
  if ("adianta" in lida) return pagouParcela({ divida, ...lida.adianta }, hoje, origem);
  if ("mesma" in lida) {
    await mutate((d) => { if (d.esperando?.divida) delete d.esperando; });
    return { ...soTexto(`Certo, é a mesma: não mudei nada. A parcela ${daDivida(divida)} conta uma vez só.`, "dividas"), mudou: false };
  }
  const feito = await mutate((d): Ligada | null => {
    if (d.esperando?.divida) delete d.esperando;
    const x = d.dividas?.find((y) => y.id === divida.id);
    if (!x) return null;
    if ("conta" in lida || lida.tem) return ligarParcela(d, x, "conta" in lida ? lida.conta : undefined, hoje, origem, extra);
    // tinha dito que era outra conta e mudou de ideia: a conta volta a ser só uma conta, e o que ela tinha baixado da dívida volta
    const era: UndoOp = { op: "setDividas", value: d.dividas!, pagas: d.dividasPagas ?? [] }, solta: Divida = { ...x };
    delete solta.nasContas;
    if (x.suaConta) { delete solta.conta; delete solta.suaConta; }
    if (x.suaConta && !contaDaParcela(d, solta, monthKeyOf(hoje))) for (const p of d.recurringPaid) if (p.recurringId === x.conta && p.pago) contaDesmarcada(d, x.conta!, p.month);
    const agoraEla = d.dividas!.find((y) => y.id === x.id)!;
    d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...solta, saldo: agoraEla.saldo, ...(agoraEla.pagas ? { pagas: agoraEla.pagas } : {}) } : y));
    const undo = porNasContas(d, d.dividas.find((y) => y.id === x.id)!, lida.dia, hoje);
    if (!undo.length && noModoTeste() && !((x.parcela ?? 0) > 0.004)) return { nota: `A parcela ${daDivida(x)} eu ainda não sei. De quanto é, por mês, e que dia?` };
    if (!undo.length) return { nota: "Ela já está nas suas contas do mês, então não pus de novo." };
    ops.log(d, origem, `${x.nome}: parcela de ${parcela} nas contas do mês`, [era, ...undo]);
    return { nota: `Pronto: *${d.recurring.at(-1)?.conta ?? x.nome}*, ${parcela}${lida.dia ? `, dia ${lida.dia}` : ""}, entrou nas contas do mês até a dívida acabar.`, livre: true };
  });
  if (!feito) return null;
  if ("qual" in feito) {
    const nome = daDivida(divida), q = `${feito.tirei ? "Tirei a que eu tinha posto nas contas. " : ""}Qual destas é a parcela?\n${feito.qual.map((r, i) => `${i + 1}. ${r.nome}, ${money(r.valor)}`).join("\n")}`;
    const dela = feito.qual.slice(0, feito.qual.length > 2 ? 3 : 2).map((r) => ({ titulo: cortarTitulo(r.nome), texto: `a parcela ${nome} é a conta ${r.nome.toLowerCase()}` }));
    return { ...soTexto(`${q}\nSe não for ${feito.qual.length > 1 ? "nenhuma delas" : "ela"}, mande *nenhuma*.`, "dividas", dela.length < 3 ? [...dela, { titulo: "Nenhuma delas", texto: `a parcela ${nome} não é nenhuma delas` }] : dela), mudou: Boolean(feito.tirei) };
  }
  const { nota } = feito, mudou = Boolean(feito.livre || feito.conta), { doc, ds, c } = await getComputed(hoje), ctx = contextoDoCoordenador(doc, ds, c, hoje);
  const m = c.overview.atual, livre = !feito.livre || !m ? "" : semGanhoNoMes(m, hoje) ? `\n${FALTA_GANHO}` : `\nLivre no mês: *${money(livreDoMes(m).livre)}*`;
  const botoes = feito.conta ? [DESFAZER, VER_PLANO] : [VER_PLANO];
  const falta = parcelaSemResposta(ctx.dividas);
  if (falta) return { ...(await perguntando(soTexto(nota + livre, "dividas"), falta, ctx.dividas.length, extra)), mudou };
  const perguntado = extra ? await pagandoMais({ extra }, hoje) : null;
  if (perguntado) return { ...soTexto(`${nota + livre}\n\n${perguntado.reply}`, "dividas", botoes), mudou };
  ctx.pagando = pagandoNoMes(doc, hoje, planoDeSaida(ctx)?.extra ?? 0);
  return { ...soTexto([nota + livre, ordemDasDividas(ctx).cartao.porque.join("\n")].filter(Boolean).join("\n\n"), "dividas", botoes), mudou };
}

/** O que mudou: a frase, se o livre do mês mudou, se uma conta foi ligada. Ou as contas para ela escolher. */
type Ligada = { nota: string; livre?: boolean; conta?: true } | { qual: { nome: string; valor: number }[]; tirei: boolean };
/**
 * "Já está nas contas": acha qual conta é, para pagar a conta e pagar a dívida serem o mesmo pagamento. Uma só com o mesmo
 * valor é ela; mais de uma parecida, o app pergunta. `qual`: a que ela disse (null: nenhuma das mostradas).
 */
function ligarParcela(d: Doc, x: Divida, qual: number | null | undefined, hoje: string, origem: string, extra?: number | null): Ligada {
  const mes = monthKeyOf(hoje), undo: UndoOp[] = [{ op: "setDividas", value: d.dividas ?? [], pagas: d.dividasPagas ?? [] }];
  // mudou de ideia: a conta que o Não tinha criado sai (os meses em que foi paga ficam), e a parcela conta uma vez só
  const criada = x.conta != null && !x.suaConta ? d.recurring.find((r) => r.id === x.conta && !acabou(r, mes)) : null, tirei = Boolean(criada);
  const sairam: UndoOp[] = criada ? ops.encerrarFixa(d, criada.id, mes, addMonths(mes, -1)) : [];
  if (criada) { undo.push(...sairam); x = { ...x }; delete x.conta; }
  const ja = contaDaParcela(d, x, mes), { iguais, parecidas } = contasParecidas(d, x, mes);
  const r = ja ?? (qual != null ? d.recurring.find((y) => y.id === qual) : qual === undefined && iguais.length === 1 ? iguais[0] : null) ?? null;
  if (!r && qual === undefined && parecidas.length) {
    const lista = (iguais.length ? iguais : parecidas).slice(0, 6);
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), divida: x.id, qual: lista.map((y) => y.id), ...(extra ? { extra } : {}) };
    // sem a resposta, o app volta a perguntar no próximo plano
    if (criada) { d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...x, nasContas: false } : y)); ops.log(d, origem, `Parcela ${daDivida(x)}: tirei a conta ${criada.conta}`, undo); }
    return { qual: lista.map((y) => ({ nome: y.conta, valor: valorNoMes(y, mes) })), tirei };
  }
  // ela pagou antes de responder: o gasto que entrou é a mesma parcela, que já sai das contas
  const jaPagou = x.pagas?.[mes] != null, dobro = jaPagou ? d.bills.find((b) => b.month === mes && b.pago && b.conta === `Dívida: ${x.nome}` && mesmoValor(b.valor, x.parcela ?? 0)) : null;
  if (dobro) { const u = ops.deleteBill(d, dobro.id); undo.push(...u); sairam.push(...u); }
  d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...x, ...(r ? { conta: r.id, ...(x.conta === r.id ? {} : { suaConta: true as const }) } : { nasContas: true }) } : y));
  if (r) {
    const paga = d.recurringPaid.find((p) => p.recurringId === r.id && p.month === mes && p.pago);
    if (jaPagou && !paga) undo.push(...ops.setRecurringPaid(d, r.id, mes, true));
    // marcada depois de ela contar o saldo, e antes de o app saber que era a parcela
    else if (paga?.paidAt && paga.paidAt > x.em) contaPaga(d, r.id, mes);
    // (se ela já tinha pagado, é o mesmo dinheiro: o último saldo do banco não sai de novo)
    if (sairam.length) mesmoDinheiro(d, undo, sairam);
  }
  ops.log(d, origem, r ? `Parcela ${daDivida(x)}: conta ${r.conta}` : `Parcela ${daDivida(x)}: já está nas contas`, undo);
  if (r && !ja) return { nota: `Certo: a parcela é a conta *${r.conta}*, ${money(valorNoMes(r, mes))}. ${criada ? "Tirei a que eu tinha posto nas contas, para não descontar duas vezes." : "Não desconto de novo."}${jaPagou ? ` A de ${mesCurto(mes)} já ficou paga.` : ""}`, conta: true, livre: tirei };
  // pode estar na fatura do cartão, ou anotada só neste mês: aí ela já está contada mesmo
  const cartoes = listaCartoes(d.settings), porAi = r != null || d.bills.some((b) => b.month === mes && mesmoValor(b.valor, x.parcela ?? 0)) || d.recurring.some((y) => ehContaDaFatura(y.conta, cartoes) && contaNoMes(y, mes));
  const certo = criada ? "Certo: tirei a que eu tinha posto nas contas" : "Certo, não desconto de novo";
  if (porAi && qual !== null) return { nota: criada ? `${certo}, para não descontar duas vezes.` : "Certo, ela já está contada. Não desconto de novo.", livre: tirei };
  return { livre: tirei, nota: `${certo}. Só não achei ${qual === null ? "a conta dela" : `uma conta de uns ${money(x.parcela ?? 0)}`} no seu mês. Se ela não estiver lá, mande *a parcela ${daDivida(x)} não está nas contas*.` };
}

/** A parcela deste mês é a de outra vez? O valor dito é o da parcela (ou ela não disse valor). */
function valorDaParcela(d: Doc, x: Divida, mes: string): number | null {
  const r = contaDaParcela(d, x, mes);
  return r && contaNoMes(r, mes) ? valorNoMes(r, mes) : x.parcela ?? r?.valor ?? null;
}

/** "paguei o empréstimo", "paguei a parcela": a conta do mês e a dívida andam juntas, uma vez só. Já paga neste mês: pergunta se é a do mês que vem. */
async function pagouParcela(pedido: { divida: Divida | null; mes: string | null; valor: number | null }, hoje: string, origem: string): Promise<ComMudanca | null> {
  const doc = await readDoc(), mesHoje = monthKeyOf(hoje), todas = doc.dividas ?? [];
  const dito = pedido.mes ? ` de ${mesCurto(pedido.mes)}` : "";
  let x = pedido.divida;
  if (!x) {
    const alvo = pedido.mes ?? mesHoje, bate = (v: number | null) => pedido.valor == null || (v != null && mesmoValor(pedido.valor, v));
    const com = todas.filter((y) => valorDaParcela(doc, y, alvo) != null), faltam = com.filter((y) => !parcelaPagaNo(doc, y, alvo) && bate(valorDaParcela(doc, y, alvo)));
    if (!com.length) return null;
    // "a parcela" também pode ser a de uma compra parcelada que está nas contas
    const daDividas = new Set(com.map((y) => contaDaParcela(doc, y, alvo)?.id)), outras = doc.recurring.filter((r) => r.parcelas != null && contaNoMes(r, alvo) && r.semana == null && !daDividas.has(r.id) && bate(valorNoMes(r, alvo)) && !doc.recurringPaid.some((p) => p.recurringId === r.id && p.month === alvo && p.pago));
    const opcoes = [...(faltam.length || outras.length ? faltam : com).map((y) => ({ nome: y.nome, valor: valorDaParcela(doc, y, alvo)!, texto: `paguei a parcela ${daDivida(y)}${dito}` })), ...outras.map((r) => ({ nome: r.conta, valor: valorNoMes(r, alvo), texto: `paguei ${r.conta.toLowerCase()}${dito}` }))];
    if (opcoes.length > 1) return { ...soTexto(`Qual parcela${dito} você pagou?\n${opcoes.slice(0, 6).map((o) => `• ${o.nome}, ${money(o.valor)}`).join("\n")}`, "dividas", opcoes.slice(0, 3).map((o) => ({ titulo: cortarTitulo(o.nome), texto: o.texto }))), mudou: false };
    x = faltam[0] ?? (outras.length ? null : com[0]);
    if (!x) return null;
  }
  const r = contaDaParcela(doc, x, mesHoje) ?? contaDaParcela(doc, x, addMonths(mesHoje, 1)), alvo = x;
  // outra conta com o mesmo nome da dívida ("Empréstimo" de 150): quem responde é a leitura das contas
  if (doc.recurring.some((y) => y.id !== r?.id && !acabou(y, mesHoje) && fold(y.conta).trim() === fold(alvo.nome).trim())) return null;
  // antes de a conta começar, a daquele mês já tinha sido anotada
  const paga = (k: string) => parcelaPagaNo(doc, alvo, k) || Boolean(r && k < monthKeyOf(r.inicio));
  let mes = pedido.mes ?? mesHoje;
  // a do mês passado ficou em aberto e a deste ainda não vence: é ela (a mesma regra das outras contas)
  const ant = addMonths(mesHoje, -1), vence = r?.dia != null && isoDate(parseISO(hoje).y, parseISO(hoje).m, Math.min(r.dia, daysInMonth(parseISO(hoje).y, parseISO(hoje).m))) <= addDays(hoje, 3);
  if (!pedido.mes && r && contaNoMes(r, ant) && ant >= (alvo.mes ?? alvo.em.slice(0, 7)) && !paga(ant) && (paga(mesHoje) || !vence)) mes = ant;
  const parcela = valorDaParcela(doc, alvo, mes);
  if (parcela == null && pedido.valor == null) {
    await mutate((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: `paguei {v} da dívida ${daDivida(alvo)}` }; });
    return { ...soTexto(`Quanto foi? Pode mandar só o valor, que eu tiro da dívida ${daDivida(alvo).replace(alvo.nome.toLowerCase(), `*${alvo.nome}*`)}.`, "dividas"), mudou: false };
  }
  if (parcela == null || (pedido.valor != null && !mesmoValor(pedido.valor, parcela))) {
    const outro = await responderCoordenador("", hoje, { tipo: "abaterDivida", nome: alvo.nome, valor: pedido.valor! }, origem);
    return outro && { ...outro, mudou: true };
  }
  const valor = pedido.valor ?? parcela;
  if (paga(mes)) {
    if (pedido.mes) return { ...soTexto(`A parcela ${daDivida(alvo)} de ${mesCurto(mes)} já está paga: não mudei nada.`, "dividas"), mudou: false };
    let prox = addMonths(mes, 1);
    for (let i = 0; i < 24 && paga(prox); i++) prox = addMonths(prox, 1);
    const aMais = { titulo: "Paguei a mais", texto: `paguei ${emReais(valor)} a mais da dívida ${daDivida(alvo)}` };
    if (r && !contaNoMes(r, prox)) return { ...soTexto(`A parcela de ${mesCurto(addMonths(prox, -1))} já está paga, e era a última nas suas contas. Não mudei nada.`, "dividas", [aMais]), mudou: false };
    await mutate((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), divida: alvo.id, adianta: { mes: prox, valor } }; });
    return { ...soTexto(`A parcela de ${mesCurto(addMonths(prox, -1))} já está paga. Essa é a de ${mesCurto(prox)}?`, "dividas", [{ titulo: "Sim", texto: `paguei a parcela ${daDivida(alvo)} de ${mesCurto(prox)}` }, { titulo: "É a mesma", texto: `a parcela ${daDivida(alvo)} é a mesma` }, aMais]), mudou: false };
  }
  const linha = await mutate((d) => {
    if (d.esperando?.divida) delete d.esperando;
    const y = d.dividas?.find((z) => z.id === alvo.id), era = d.dividas;
    if (!y) return null;
    const undo: UndoOp[] = [{ op: "setDividas", value: era!, pagas: d.dividasPagas ?? [] }], baixa = pagarParcela(d, y, valor, hoje, origem, mes);
    if (baixa) undo.push(...baixa);
    else {
      undo.push(...baixarParcela(d, y, mes, valor));
      if (!y.nasContas) undo.push(...ops.addBill(d, { month: mesHoje, conta: `Dívida: ${y.nome}`, valor, dia: parseISO(hoje).d, pago: true, origem, abateu: { divida: y.id, valor: saiuDela(d, y), parcela: mes } }));
    }
    const nome = r && !mesmoNome(r.conta, y.nome) ? ` (a conta *${r.conta}*)` : "", texto = `Paga: a parcela de ${mesCurto(mes)} ${feminino(y.nome) ? "da" : "do"} *${y.nome}*${nome}, *${money(valor)}*.\n${comoFicaADivida(era, d, true)}`;
    ops.log(d, origem, `Parcela de ${mesCurto(mes)} ${daDivida(y)}: ${money(valor)}`, undo);
    return texto;
  });
  if (!linha) return null;
  const { doc: agora, ds, c } = await getComputed(hoje), m = c.overview.atual, ctx = contextoDoCoordenador(agora, ds, c, hoje);
  const resposta = soTexto([linha, m && !semGanhoNoMes(m, hoje) ? `Livre no mês: *${money(livreDoMes(m).livre)}*` : "", "Errou? Mande *desfazer*."].filter(Boolean).join("\n"), "dividas", [VER_PLANO]);
  const falta = parcelaSemResposta(ctx.dividas, alvo.id);
  return { ...(falta?.id === alvo.id ? await perguntando(resposta, falta, ctx.dividas.length) : resposta), mudou: true };
}

/** "quanto sobra por dia pagando isso?" e "e se eu pagar 300 a mais?" */
async function pagandoMais(pedido: { extra: number | null }, hoje: string): Promise<RespostaCoordenador | null> {
  const { doc, ds, c } = await getComputed(hoje), ctx = contextoDoCoordenador(doc, ds, c, hoje);
  const falta = parcelaSemResposta(ctx.dividas);
  if (falta) return perguntando(soTexto("Para a conta sair certa, me diga uma coisa.", "dividas"), falta, ctx.dividas.length, pedido.extra);
  const plano = planoDeSaida(ctx, pedido.extra ?? extraDaConversa(doc.conversa) ?? undefined);
  if (!plano) return null;
  ctx.pagando = pagandoNoMes(doc, hoje, plano.extra);
  if (!ctx.pagando) return soTexto(FALTA_GANHO, "dividas");
  const d = plano.ordem[0], nome = `${feminino(d.nome) ? "na" : "no"} ${d.nome.toLowerCase()}`, com = plano.extra > 0.004 ? `Com ${money(plano.extra)}${d.parcela ? " a mais" : ""} por mês ${nome}` : "";
  const acaba = com && plano.fim ? `${com}, acaba em ${mesLongo(ctx.atual, plano.fim)}${plano.semPlano.fim && plano.semPlano.fim > plano.fim ? `, e não em ${mesLongo(ctx.atual, plano.semPlano.fim)}` : ""}.${plano.semPlano.fim && plano.semPlano.juros - plano.juros >= 1 ? ` Você deixa de pagar uns ${money(r2(plano.semPlano.juros - plano.juros))} de juros.` : ""}` : com ? `${com}, os juros ainda comem o pagamento: a dívida não acaba.` : frasesDoPlano(ctx, plano)[0];
  // o extra é dela: se não cabe nos meses que vêm, diz até onde vai, e não promete a data
  const cabe = cabeAMais(ctx), longe = plano.extra > cabe + 0.004 ? `${money(plano.extra)} a mais por mês não ${plano.extra < 2 ? "cabe" : "cabem"}${cabe > 0 ? `: nos próximos meses, sem apertar, vai até uns ${money(cabe)}` : " nos próximos meses sem apertar"}.` : null;
  return soTexto([longe ?? acaba, linhaDoDia(ctx, plano.extra)].filter(Boolean).join("\n"), "dividas", [{ titulo: "Ver o plano", texto: "como saio das dívidas?" }]);
}

/** A dívida da lista com esse nome (igual, ou um contém o outro). */
function acharDivida(dividas: Divida[], nome: string): Divida | null {
  const n = fold(nome).replace(/^(?:o|a|do|da|de)\s+/, "").trim();
  return dividas.find((d) => fold(d.nome) === n) ?? dividas.find((d) => fold(d.nome).includes(n) || n.includes(fold(d.nome))) ?? null;
}

function montar(r: RespostaCoord, uso: string, nota?: string): RespostaCoordenador {
  const texto = textoDoCoordenador(r.cartao);
  const cartao: CartaoCoordenador = { ...r.cartao, texto };
  return {
    reply: nota ? `${nota}\n\n${texto}` : texto,
    cartao,
    cartoes: { coordenador: cartao, ...(r.botoes.length ? { botoes: r.botoes } : {}) },
    legenda: nota ?? r.legenda,
    uso,
  };
}

const soTexto = (reply: string, uso: string, botoes: { titulo: string; texto: string }[] = []): RespostaCoordenador => ({
  reply,
  cartoes: botoes.length ? { botoes } : {},
  legenda: reply,
  uso,
});

/**
 * A data que o app deu para esta compra e que ainda vale (até um mês depois dela). O app não leva a sobra de um mês para
 * o outro: sem lembrar o que combinou, no dia ele só via o dinheiro do mês novo e mandava esperar de novo.
 */
const mesmaCompra = (e: { descricao: string; preco: number }, p: { descricao: string; preco: number }) => fold(e.descricao) === fold(p.descricao) && p.preco <= e.preco + 0.004;
function combinada(d: Doc, pedido: { descricao: string; preco: number }, hoje: string) {
  return (d.esperas ?? []).find((e) => mesmaCompra(e, pedido) && e.ate <= hoje && daysBetween(e.ate, hoje) <= 31) ?? null;
}
/** Guarda a data dada. A primeira vale: perguntar de novo antes do dia não empurra o que já foi combinado. */
function combinar(d: Doc, pedido: { descricao: string; preco: number }, espere: { ate: string; antes: number }, hoje: string): void {
  const valem = (d.esperas ?? []).filter((e) => daysBetween(e.ate, hoje) <= 31);
  const ja = valem.find((e) => mesmaCompra(e, pedido) && e.ate > hoje && e.ate <= espere.ate);
  d.esperas = ja ? valem : [...valem.filter((e) => fold(e.descricao) !== fold(pedido.descricao)), { descricao: pedido.descricao, preco: pedido.preco, ...espere }].slice(-8);
}

/** O desconto acaba antes de o dinheiro dar: a mesma conta, agora com o preço cheio. */
async function semODesconto(prazo: string | null, espere: string, hoje: string): Promise<RespostaCoordenador | null> {
  const u = (await readDoc()).ultimaCompra;
  if (!u) return null;
  const preco = u.oferta ? r2(u.oferta.n * u.oferta.parcela) : u.preco, n = u.oferta?.n ?? u.ate ?? u.vezes;
  await mutate((d) => { d.esperas = (d.esperas ?? []).filter((e) => fold(e.descricao) !== fold(u.descricao)); delete d.ultimaCompra?.prazoPara; });
  const r = await responderCoordenador("", hoje, { tipo: "comprar", preco, descricao: u.descricao, vezes: n ?? null, doDesconto: true });
  if (!r) return null;
  const nota = prazo && prazo < hoje ? `O desconto acabou em ${diaLongo(prazo)}. Sem ele, são ${money(preco)}.` : `${prazo ? `O desconto acaba ${prazo === hoje ? "hoje" : `em ${diaLongo(prazo)}`}, e à vista só dá em ${diaLongo(espere)}: não conte com ele. ` : ""}Sem o desconto, são ${money(preco)}.`;
  return { ...r, reply: `${nota}\n\n${r.reply}`, legenda: nota };
}
/** A resposta a "até que dia ele vale?", logo depois de o app mandar esperar para pagar à vista. */
export async function respostaDoPrazo(texto: string, hoje: string, agora: Date): Promise<RespostaCoordenador | null> {
  const doc = await readDoc(), u = doc.ultimaCompra;
  if (!u?.prazoPara || u.desistiu) return null;
  // um dia solto só é o prazo se for a resposta logo em seguida; falando do desconto, vale até o dia de esperar chegar
  if (falaDoDesconto(texto) ? hoje > u.prazoPara : agora.getTime() - Date.parse(u.em) > 20 * 3_600_000 || !perguntouAgora(doc, PERGUNTA_DO_PRAZO)) return null;
  const prazo = lerPrazo(texto, hoje), espere = u.prazoPara;
  if (!prazo) return null;
  if (prazo === "nao sei") return soTexto(`Tudo bem. Quando souber, mande *o desconto vale até 10/02*. Se acabar antes de ${diaLongo(espere)}, a conta muda.`, "comprar");
  if (prazo === "acabou" || prazo < espere) return semODesconto(prazo === "acabou" ? null : prazo, espere, hoje);
  await mutate((d) => { delete d.ultimaCompra?.prazoPara; });
  return soTexto(`Dá tempo: o desconto vale até ${diaLongo(prazo)}, e em ${diaLongo(espere)} você já consegue pagar os ${money(u.vista ?? u.preco)} à vista.`, "comprar");
}

/** "e em 10x?", "e se for 3.000?": continua a última compra perguntada (até 2 horas depois). */
async function continuaAUltima(texto: string): Promise<PedidoCoord | null> {
  if (!continuaCompra(texto)) return null;
  const u = (await readDoc()).ultimaCompra;
  return u && Date.now() - Date.parse(u.em) < 2 * 3_600_000 ? continuaCompra(texto, u) : null;
}

/** A conta que ficou de um mês que passou mudou a resposta (sem ela, a mesma conta daria outra)? Então a resposta diz, e pergunta se já foi paga. */
function contouComAsAntigas(c: Computed, hoje: string, r: RespostaCoord, deAntes: number | undefined, semElas: (c: Computed) => RespostaCoord): string {
  const contas = tirarDeAntes(c, hoje), deAntesDele = new Set(mesesDeAntes(c, hoje));
  if (!contas.length) return "";
  const pagas = (m: MonthView) => ({ ...m, recorrentes: m.recorrentes.filter((x) => x.pago), avulsas: m.avulsas.filter((x) => x.pago) });
  if (JSON.stringify(semElas({ ...c, months: c.months.map((x) => (deAntesDele.has(x) ? pagas(x) : x)) }).cartao) === JSON.stringify(r.cartao)) return "";
  // da reserva sai só o que o dinheiro daquele mês não cobriu
  return fraseDasAntigas(juntasPorMes(contas), deAntes && /Reserva depois|a reserva fica/.test(JSON.stringify([r.cartao.lados, r.cartao.porque])) ? deAntes : undefined);
}

/** Responde a uma pergunta do coordenador (ou guarda a dívida contada). null: a mensagem é outra coisa. */
export async function responderCoordenador(texto: string, hoje: string, pedidoPronto?: PedidoCoord | null, origem = "app"): Promise<RespostaCoordenador | null> {
  // a continuação vem antes: sem isto, "e se for uns 2 mil?" virava uma compra chamada "se for uns". Sem a última compra
  // perguntada, quem lê a conversa inteira é que sabe do que se fala
  const mais = pedidoPronto ? null : lerPagandoMais(texto, (await readDoc()).dividas ?? []);
  if (mais) return pagandoMais(mais, hoje);
  const pedido = pedidoPronto ?? (continuaCompra(texto) ? await continuaAUltima(texto) : lerPedidoCoordenador(texto, hoje));
  if (!pedido) return null;
  // "casaco aqui", "esse casaco": o nome da compra é só "Casaco" (o que vem de quem leu a frase também)
  if (pedido.tipo === "comprar") pedido.descricao = nomeSemApontar(pedido.descricao);

  // as perguntas que ainda não têm tudo para a conta
  if (pedido.tipo === "meta" && !pedido.prazo) {
    return soTexto(`Faço a conta. Até quando você quer juntar ${money(pedido.alvo)}? Escolha abaixo ou mande, por exemplo: *até julho*.`, "meta", prazosParaEscolher(pedido.alvo, pedido.nome));
  }
  if (pedido.tipo === "extra" && pedido.valor == null) {
    return soTexto("Faço a conta. Quanto vai entrar? Mande, por exemplo: *vou receber 2.400 de décimo terceiro. quito a fatura ou guardo?*", "extra");
  }

  // a dívida contada ou quitada: muda a lista e responde com a ordem nova
  let nota: string | undefined, contada: string | undefined;
  if (pedido.tipo === "anotarDivida" || pedido.tipo === "quitarDivida") {
    await mutate((d) => {
      const lista = [...(d.dividas ?? [])];
      if (pedido.tipo === "anotarDivida") {
        const ja = acharDivida(lista, pedido.nome);
        const nova = guardarDivida(d, ja, { nome: pedido.nome, saldo: pedido.saldo, juros: pedido.juros, parcela: pedido.parcela ?? ja?.parcela }, hoje);
        contada = nova.id;
        nota = `${ja ? "Atualizei" : "Anotei"}: *${nova.nome}*, falta ${money(nova.saldo)} a ${pctMes(nova.juros)} ao mês${nova.parcela ? `, parcela de ${money(nova.parcela)}` : ""}.`;
      } else {
        const alvo = pedido.nome ? acharDivida(lista, pedido.nome) : lista.length === 1 ? lista[0] : null;
        if (alvo) {
          const era = { value: lista, pagas: d.dividasPagas ?? [] }, conta = tirarDivida(d, alvo.id, true, hoje);
          nota = `Tirei *${alvo.nome}* da lista. Uma dívida a menos!${conta.length ? ` A parcela de ${money(alvo.parcela ?? 0)} saiu das contas do mês.` : ""}`;
          if (conta.length) ops.log(d, origem, `Quitou: ${alvo.nome}`, [{ op: "setDividas", ...era }, ...conta]);
        } else nota = lista.length ? "Não achei essa dívida na lista. As que eu tenho estão abaixo: mande *quitei a dívida do* e o nome dela." : "Não tenho nenhuma dívida anotada.";
      }
    });
  }

  // "paguei 500 da dívida do cartão", "agora devo só 2.000": o saldo da dívida anda, e o pagamento sai do mês
  if (pedido.tipo === "abaterDivida" || pedido.tipo === "saldoDivida") {
    // o valor é o da parcela: é ela, e o mesmo pagamento não sai duas vezes
    if (pedido.tipo === "abaterDivida" && !pedido.aMais) {
      const d = await readDoc(), l = d.dividas ?? [], alvo = pedido.nome ? acharDivida(l, pedido.nome) : l.length === 1 ? l[0] : null, parcela = alvo && valorDaParcela(d, alvo, monthKeyOf(hoje));
      // com uma parte já paga ("paguei só 200 do empréstimo"), o valor da parcela inteira, dito depois, é o que faltava dela
      const conta = alvo && parcela ? contaDaParcela(d, alvo, monthKeyOf(hoje)) : undefined, ja = conta ? jaSaiuDela(d, conta.conta, monthKeyOf(hoje), conta) : 0;
      const valor = ja && mesmoValor(pedido.valor, r2(parcela! + ja)) ? parcela! : pedido.valor;
      const r = alvo && parcela && mesmoValor(valor, parcela) ? await pagouParcela({ divida: alvo, mes: null, valor }, hoje, origem) : null;
      if (r) return r;
    }
    const feito = await mutate((d) => {
      const lista = d.dividas ?? [];
      const alvo = pedido.nome ? acharDivida(lista, pedido.nome) : lista.length === 1 ? lista[0] : null;
      if (!alvo) return null;
      const undo: UndoOp[] = [{ op: "setDividas", value: lista, pagas: d.dividasPagas ?? [] }];
      // a parcela deste mês já está nas contas: o pagamento dá baixa nela
      const baixa = pedido.tipo === "abaterDivida" && !pedido.aMais ? pagarParcela(d, alvo, pedido.valor, hoje, origem) : null;
      if (baixa) undo.push(...baixa);
      // a parcela inteira, ou mais que ela, sem conta no mês: os juros saem primeiro, a mesma conta de quando ela está lá
      const mes = monthKeyOf(hoje);
      if (!baixa && pedido.tipo === "abaterDivida" && !pedido.aMais && (alvo.parcela ?? 0) > 0.004 && pedido.valor >= alvo.parcela! * 0.95 && !parcelaPagaNo(d, alvo, mes)) undo.push(...baixarParcela(d, alvo, mes, pedido.valor));
      // a parcela ficou paga inteira: a dívida já andou com ela
      const andou = d.dividas !== lista;
      const novo = andou ? d.dividas?.find((x) => x.id === alvo.id)?.saldo ?? 0 : pedido.tipo === "abaterDivida" ? r2(Math.max(0, alvo.saldo - pedido.valor)) : pedido.saldo;
      if (!andou && novo <= 0.004) undo.push(...tirarDivida(d, alvo.id, true, hoje, pedido.tipo === "abaterDivida"));
      else if (!andou) guardarDivida(d, alvo, { nome: alvo.nome, saldo: novo, juros: alvo.juros, parcela: alvo.parcela }, hoje, pedido.tipo === "saldoDivida");
      // a parcela que ela disse que já está nas contas, sem o app achar qual é: só o que passa dela é gasto novo
      const contada = pedido.tipo === "abaterDivida" && !pedido.aMais && alvo.nasContas && !parcelaPagaNo(d, alvo, monthKeyOf(hoje)) ? Math.min(pedido.valor, alvo.parcela ?? 0) : 0;
      if (pedido.tipo === "abaterDivida" && !baixa && pedido.valor - contada > 0.004) undo.push(...ops.addBill(d, { month: monthKeyOf(hoje), conta: nomeDoPagamento(alvo), valor: r2(pedido.valor - contada), dia: parseISO(hoje).d, pago: true, origem, ...(!andou && novo > 0.004 ? { abateu: { divida: alvo.id, valor: pedido.valor } } : contada ? {} : { abateu: { divida: alvo.id, valor: saiuDela(d, alvo), ...(andou ? { parcela: mes } : {}) } }) }));
      // (no modo teste, a resposta é a mesma de quando quem lê é o cérebro: curta, com o plano no botão)
      if (noModoTeste() && pedido.tipo === "abaterDivida") {
        const curta = novo <= 0.004 ? `Anotei: *${alvo.nome}* quitad${feminino(alvo.nome) ? "a" : "o"} com *${money(pedido.valor)}*${alvo.saldo - pedido.valor > 0.004 ? ` (faltavam ${money(alvo.saldo)})` : ""}. Uma dívida a menos!` : andou ? `Anotei *${money(pedido.valor)}* para *${alvo.nome}*. ${comoFicaADivida(lista, d, true)}` : `Anotei: *${alvo.nome}*: você pagou *${money(pedido.valor)}*. Faltavam ${money(alvo.saldo)}, agora faltam *${money(novo)}*.`;
        ops.log(d, origem, plain(curta), undo);
        return curta;
      }
      const pago = pedido.tipo === "abaterDivida" ? `Anotei *${money(pedido.valor)}* para *${alvo.nome}*. ` : "";
      const texto = novo <= 0.004 ? `${pago}Quitada! Uma dívida a menos.` : pedido.tipo === "abaterDivida" ? pago + (andou ? comoFicaADivida(lista, d, true) : `Faltam *${money(novo)}*.`) : `Atualizei: *${alvo.nome}*, ${novo < alvo.saldo ? "agora faltam" : "faltam"} *${money(novo)}*.`;
      ops.log(d, origem, plain(texto), undo);
      return texto;
    });
    if (!feito) return null;
    nota = feito;
    if (noModoTeste() && pedido.tipo === "abaterDivida") return soTexto(`${nota}\n\n${ERROU}`, "dividas", [VER_PLANO]);
  }

  const { doc, ds, c } = await getComputed(hoje);
  const precisaTaxa = pedido.tipo === "dividas" || pedido.tipo === "anotarDivida" || pedido.tipo === "quitarDivida" || pedido.tipo === "abaterDivida" || pedido.tipo === "saldoDivida" || pedido.tipo === "extra" || pedido.tipo === "comprar";
  const cdi = precisaTaxa ? ((await usuarioAtual()) === ADMIN ? doc : await readDocDe(ADMIN)).taxas?.cdi ?? null : null;
  const ctx = contextoDoCoordenador(doc, ds, c, hoje, cdi);

  // ninguém contou ao app quanto entra: "não cabe em 12 meses" seria mentira; pede o que falta
  const semRenda = ctx.rendaAtual <= 0.004 && ctx.meses.every((m) => m.renda <= 0.004);
  // ela contou, e já disse para onde vai: pedir de novo quanto ela ganha não ajuda
  const falta = doDono(ctx, true) ?? FALTA_GANHO;

  switch (pedido.tipo) {
    case "anotarDivida":
    case "quitarDivida":
    case "dividas":
    case "abaterDivida":
    case "saldoDivida":
      return planoDasDividas(ctx, doc, hoje, nota, contada);
    case "extra":
      return montar(ondeUsarExtra({ valor: pedido.valor!, origem: pedido.origem }, ctx), "extra");
    case "reserva":
      return montar(situacaoReserva(ctx), "reserva");
    case "meta": {
      const ja = doc.metas.find((m) => fold(m.nome) === fold(pedido.nome));
      const r = planoDaMeta({ nome: pedido.nome, alvo: pedido.alvo, prazo: pedido.prazo!, jaTem: ja?.atual ?? 0 }, ctx);
      if (semRenda && !("erro" in r) && r.cartao.tom === "atencao") return soTexto(`Ainda não consigo dizer se dá para juntar ${money(pedido.alvo)} até lá. ${falta}`, "meta");
      return "erro" in r ? soTexto(r.erro, "meta") : montar(r, "meta");
    }
    case "comprar": {
      // "posso gastar 300 na viagem?", com 500 separados para ela: a conta do livre não é a dessa compra
      const separou = pedido.mensal ? null : cabeNoSeparado(c, pedido.descricao, categorizarCom(pedido.descricao, doc.regrasCategoria), pedido.preco);
      if (separou) return soTexto(`${separou}\n\nSe comprar, é só mandar: *gastei ${emReais(pedido.preco)} com ${pedido.descricao.toLowerCase()}*.`, "comprar");
      const f = fold(texto);
      // "em até 12x": é o máximo da loja, e não o número que ela escolheu
      if (pedido.vezes && !pedido.oferta && !pedido.mensal && /\bate\s+(?:em\s+)?\d{1,2}\s*(?:x|vezes)/.test(f)) { pedido.ate = pedido.vezes; pedido.vezes = null; pedido.parcelado = true; }
      // "e agora dá pra máquina?" com a frase inteira no lugar do nome: quem lê a conversa toda responde melhor
      if (/\b(?:vai|vao|vou) (?:me )?(?:dar|emprestar|pagar|receber|ganhar|passar|mandar)\b/.test(fold(pedido.descricao))) return null;
      // "dá pra bancar um plano de internet de 160 no lugar do meu?": o que muda no mês é só a diferença
      // ("uma bicicleta de 500 em vez da academia" e "um roteador no lugar do meu" são compras: a coisa tem de ser um plano também)
      const porOutra = f.match(/\btrocar (?:o |a )?(?:meu |minha )?([a-z][a-z ]{2,25}?) por (?:um|uma|outr[oa])\b/)?.[1];
      const coisa = porOutra ?? fold(pedido.descricao).split(" ")[0] ?? "";
      const servico = /^(?:plano|pacote|assinatura|mensalidade|internet|academia|seguro|streaming|netflix|spotify|curso)\b/.test(coisa) || Boolean(pedido.mensal);
      if (servico && (porOutra || /\b(?:no lugar d[oea]s?|em vez d[oea]s?|trocar (?:o |a )?(?:meu|minha) (?:plano|pacote|assinatura|internet|celular por um plano|academia|seguro)|substituir) ?(?:meu|minha|que (?:eu )?(?:ja )?tenho|atual|de hoje)?\b/.test(f))) {
        const palavras = fold(`${pedido.descricao} ${texto}`).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !/^(?:plano|conta|lugar|posso|pagar|bancar|comprar|trocar|minha|para|cabe|reais|mais|tenho)$/.test(p));
        const mesAtual = hoje.slice(0, 7);
        const atual = doc.recurring.find((r) => !r.parcelas && r.semana == null && !(r.fim && r.fim < mesAtual) && fold(r.conta).split(/[^a-z0-9]+/).some((p) => palavras.includes(p)));
        // muito longe do que ela paga hoje, não é a mesma coisa em outro preço
        if (atual && pedido.preco <= atual.valor * 4) {
          const muda = Math.round((pedido.preco - atual.valor) * 100) / 100, troca = `${money(pedido.preco)} no lugar de *${atual.conta}* (${money(atual.valor)})`;
          if (muda <= 0.004) return soTexto(`Cabe: ${troca} ${muda < -0.004 ? `são *${money(-muda)} a menos* por mês` : "dá na mesma"}.\nQuando trocar, mande *${atual.conta.toLowerCase()} agora é ${emReais(pedido.preco)}*.`, "comprar");
          const r = possoComprar({ preco: muda, descricao: `${atual.conta} nova`, frase: texto, vezes: null, consumo: false, mensal: true, teto: null }, ctx);
          return montar(r, "comprar", `Contei só a diferença: ${troca} são *${money(muda)} a mais* por mês.`);
        }
      }
      // "posso pegar um uber de 45 agora?", "posso gastar 50 hoje?": é gasto de agora, não uma compra para planejar
      const deAgora = pedido.preco <= 200 && !pedido.mensal && !pedido.vezes && !pedido.oferta && (/\b(?:uber|99|taxi|corrida|estacionamento|lanche|almoco|jantar|pizza|cinema|cerveja|bar|passeio)\b/.test(f) || (/\b(?:hoje|agora)\b/.test(f) && !pedido.descricao) || /\bgastar \d[\d.,]* (?:reais )?(?:hoje|agora)\b/.test(f));
      const consumo = ehConsumo(pedido.descricao) || deAgora;
      // "uma tv de 2.000 com juros de 3% ao mês": sem as vezes, não dá para fazer a conta do parcelado
      if (pedido.juros && !pedido.oferta) {
        await mutate((d) => { d.ultimaCompra = { em: new Date().toISOString(), preco: pedido.preco, descricao: pedido.descricao, vezes: null, juros: pedido.juros }; });
        return soTexto(`Faço a conta. Com ${pctMes(pedido.juros)} de juros ao mês, em quantas vezes seria? Pode mandar só *10x*.`, "comprar");
      }
      const cat = pedido.descricao ? categorizarCom(pedido.descricao, doc.regrasCategoria) : null;
      const limite = cat ? doc.limites?.[cat] : undefined;
      const cur = c.overview.atual;
      const teto = cat && limite && cur ? { categoria: cat, limite, ja: cur.porCategoria.find((g) => g.categoria === cat)?.total ?? 0 } : null;
      // "dá pra comprar um fogão de 700 com a reserva?": o que ela já guardou entra na conta
      if (!pedido.jaTem && !pedido.mensal && ctx.guardado > 0.004 && COM_A_RESERVA.test(texto)) pedido.jaTem = ctx.guardado;
      // a meta com o nome da compra ("guardei 300 para a tv"): o que já está nela é para isto
      if (!pedido.jaTem && !pedido.mensal && pedido.descricao) { const ja = doc.metas.find((m) => fold(m.nome) === fold(pedido.descricao))?.atual ?? 0; if (ja > 0.004) pedido.jaTem = ja; }
      // "posso gastar 700 na viagem?", com 500 separados: usa os 500, e a conta é só dos outros 200
      const pote = pedido.mensal ? null : separadoPara(c, pedido.descricao, categorizarCom(pedido.descricao, doc.regrasCategoria));
      const separado = pote && (!pedido.jaTem || Math.abs(pedido.jaTem - pote.valor) < 0.005) ? pote : null;
      if (separado) pedido.jaTem = separado.valor;
      const esperou = pedido.mensal || consumo ? null : combinada(doc, pedido, hoje);
      // "minha geladeira quebrou", e só depois "posso comprar uma de 3.500?": o motivo está na mensagem de antes, sobre a mesma coisa
      const motivo = doc.conversa.filter((m) => m.de === "voce" && Date.now() - Date.parse(m.at) < 30 * 60_000).slice(-3).find((m) => pedido.descricao && fold(m.texto).includes(fold(pedido.descricao)) && naoPodeEsperar(m.texto, pedido.descricao));
      const compra: Parameters<typeof possoComprar>[0] = { preco: pedido.preco, descricao: pedido.descricao, frase: motivo ? `${motivo.texto} ${texto}` : texto, ...(esperou ? { combinada: { antes: esperou.antes, guardou: r2(Math.max(0, cur?.guardado ?? 0)) } } : {}), vezes: pedido.vezes, ...(pedido.parcelado ? { parcelado: true } : {}), ...(pedido.soVista ? { soVista: true } : {}), consumo: consumo && !pedido.mensal, mensal: pedido.mensal, teto, ...(pedido.jaTem ? { jaTem: pedido.jaTem } : {}), ...(pedido.custa ? { custa: pedido.custa } : {}), ...(pedido.oferta ? { oferta: pedido.oferta } : {}), ...(pedido.ate ? { ate: pedido.ate } : {}), ...(pedido.cheio ? { cheio: pedido.cheio } : {}) };
      const conta = (x: ContextoCoord) => possoComprar(compra, separado ? { ...x, guardado: r2(x.guardado + separado.valor) } : x);
      const r = conta(ctx), tiradas = ctx.caixa && r.cartao.tom !== "bom" ? tiradasDoSaldo(c, doc.saldos, hoje) : null, ficam = ficamNaLista(c, hoje);
      const contou = [contouComAsAntigas(c, hoje, r, ctx.deAntes, (semElas) => conta(contextoDoCoordenador(doc, ds, semElas, hoje, cdi))), tiradas ? fraseDasTiradas(tiradas) : "", ficam.length ? fraseDasQueFicam(juntasPorMes(ficam)) : ""].filter(Boolean).join("\n\n");
      if (separado) r.cartao.porque = r.cartao.porque.map((x) => x.replace("que você já tem:", `que você separou (${separado.para}):`));
      // "comprei", "não comprei", "parcelo ou à vista?" depois da resposta são desta compra (mesmo quando faltou dado para a conta)
      const guardar = !consumo || pedido.mensal ? () => mutate((d) => {
        d.ultimaCompra = { em: new Date().toISOString(), preco: pedido.cheio ?? pedido.preco, descricao: pedido.descricao, vezes: pedido.vezes, ...(pedido.cheio ? { vista: pedido.preco } : {}), ...(pedido.mensal ? { mensal: true as const } : {}), ...(pedido.jaTem ? { jaTem: pedido.jaTem } : {}), ...(pedido.custa ? { custa: pedido.custa } : {}), ...(pedido.ate ? { ate: pedido.ate } : {}), ...(pedido.oferta ? { oferta: pedido.oferta } : {}) };
        if (r.espere) combinar(d, pedido, r.espere, hoje);
      }) : async () => null;
      if ((semRenda || (consumo && cur && semGanhoNoMes(cur, hoje))) && r.cartao.tom !== "bom") {
        await guardar();
        return soTexto(`Ainda não consigo dizer se ${pedido.descricao ? `${pedido.descricao.toLowerCase()} (${money(pedido.preco)})` : money(pedido.preco)} cabe. ${falta}`, "comprar");
      }
      await guardar();
      // o desconto já foi respondido: o botão dele dá lugar ao "não comprei"
      if (pedido.doDesconto) r.botoes = r.botoes.map((b) => (/^Tem desconto/.test(b.titulo) ? { titulo: "Não comprei", texto: "não comprei" } : b));
      // esperar só vale se o desconto ainda existir no dia: com a data na frase, a conta sai certa; sem ela, o app pergunta
      const semDesconto = pedido.cheio ?? (pedido.oferta ? r2(pedido.oferta.n * pedido.oferta.parcela) : 0);
      if (r.espere && semDesconto > pedido.preco + 0.5 && (pedido.prazo || descontoTemPrazo(pedido.descricao, texto))) {
        const prazo = pedido.prazo ?? prazoNaFrase(texto, hoje);
        if (prazo && prazo < r.espere.ate) return semODesconto(prazo, r.espere.ate, hoje);
        if (!prazo) {
          const espereAte = r.espere.ate, nome = pedido.descricao, q = `O desconto ${nome ? `${feminino(nome) ? "da" : "do"} ${/^[A-Z]{2,}$/.test(nome) ? nome : nome.toLowerCase()} ` : ""}tem prazo. Até que dia ele vale?`;
          await mutate((d) => { if (d.ultimaCompra) d.ultimaCompra.prazoPara = espereAte; });
          r.cartao.veredito = r.cartao.veredito.replace(/ e pague à vista\.$/, ", se o desconto valer até lá.");
          const m = montar(r, "comprar"), fim = contou ? `${contou}\n\n${q}` : q;
          return { ...m, reply: `${m.reply}\n\n${fim}`, legenda: fim };
        }
      }
      const m = montar(r, "comprar");
      return contou ? { ...m, reply: `${m.reply}\n\n${contou}`, legenda: contou } : m;
    }
  }
}
