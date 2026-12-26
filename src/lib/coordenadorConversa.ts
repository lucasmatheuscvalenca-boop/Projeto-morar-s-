// O coordenador do mês na conversa (app e WhatsApp): lê a pergunta, monta o que o app sabe da pessoa e responde
// com o card (no app) e a imagem com os botões (no WhatsApp). Também guarda as dívidas que a pessoa conta.
import { categorizarCom } from "./categorias";
import { CDI_PADRAO } from "./consultor";
import { ehConsumo, mesesDoPlano, pagouJurosRecentes } from "./consultorDados";
import type { CartaoCoordenador, CartoesConversa } from "./cartaoConversa";
import {
  ondeUsarExtra, ordemDasDividas, planoDaMeta, situacaoReserva, textoDoCoordenador, pctMes,
  type AgendaCoord, type ContextoCoord, type Divida, type RespostaCoord,
} from "./coordenador";
import { gastoNoDiaADia, proximosMovimentos } from "./agendaDinheiro";
import { possoComprar } from "./possoComprar";
import { COM_A_RESERVA, continuaCompra, lerPedidoCoordenador, nomeSemApontar, prazosParaEscolher, type PedidoCoord } from "./coordenadorPedido";
import { addMonths, daysBetween, daysInMonth, isoDate, monthDiff, monthKeyOf, monthLast, parseISO } from "./dates";
import { apertoDoMes, projecaoSaldo } from "./projecao";
import { FALTA_GANHO, diasAteFim, hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import { faturaDaCompra, listaCartoes, type Computed, type Dataset, type MonthView } from "./finance";
import { rendaDasFontes } from "./fontes";
import { emReais } from "./conversaLivre";
import { money, r2 } from "./money";
import { getComputed, ops } from "./repo";
import { ADMIN, mutate, readDoc, readDocDe, usuarioAtual, type Doc, type UndoOp } from "./store";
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
function caixaDeHoje(c: Computed, cur: MonthView, d: Doc, hoje: string): ContextoCoord["caixa"] {
  const a = apertoDoMes(c, cur, d, hoje);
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
  const movimentos = proximosMovimentos(d, ds, c, hoje, 8);
  const vem = addMonths(atual, 1);
  const entraNoQueVem = movimentos.filter((m) => m.valor > 0 && m.data.startsWith(vem)).reduce((a, m) => a + m.valor, 0);
  if (entraNoQueVem <= 0.004 || entraNoQueVem < rendaDoMesQueVem * 0.85) return null;
  // o que há na conta: o livre do mês sem o que ainda vai entrar e com o que ainda vai sair (e nunca mais que o banco mostrou)
  const doMes = movimentos.filter((m) => m.data.startsWith(atual) && !m.varia).reduce((a, m) => a + m.valor, 0);
  const peloMes = r2(livreDoMes(cur).livre - doMes);
  const banco = projecaoSaldo(c, cur, d, hoje)?.base ?? null;
  const na = (v: number) => (banco == null ? v : Math.min(banco, v)), base = na(peloMes);
  return { hoje, base, semGuardar: r2(na(peloMes + guardarHoje) - base), movimentos, ate: monthLast(addMonths(atual, 3)), longe: monthLast(addMonths(atual, 7)), diaADia: gastoNoDiaADia(d, c, hoje), fatura: primeiraFatura(d, hoje) };
}

export function contextoDoCoordenador(d: Doc, ds: Dataset, c: Computed, hoje: string, cdi: number | null = null): ContextoCoord {
  const atual = monthKeyOf(hoje);
  const { meses, irregular } = mesesDoPlano(d, ds, c, hoje);
  const cur = c.overview.atual ?? c.months.find((m) => m.key === atual);
  const dividas = d.dividas ?? [];
  const ehDivida = (nome: string) => EMPRESTIMO.test(fold(nome)) || dividas.some((x) => fold(nome).includes(fold(x.nome)) || fold(x.nome).includes(fold(nome)));
  const parceladas = ds.recurring
    .filter((r) => r.parcelas != null && r.inicio && !(r.fim && r.fim < atual) && !ehDivida(r.conta))
    .map((r) => ({ nome: r.conta, parcela: r.valor, restantes: (r.parcelas as number) - (monthDiff(r.inicio.slice(0, 7), atual) + 1) }))
    .filter((p) => p.restantes > 0);
  const h = cur ? hojeDoMes(cur, hoje, undefined, apertoDoMes(c, cur, d, hoje)) : null;
  const guardarHoje = cur && !cur.comeco ? r2(Math.max(0, cur.guardadoPrevisto - (cur.guardado ?? 0))) : 0;
  return {
    atual,
    meses: meses.map((m) => ({ key: m.key, rotulo: m.rotulo, renda: m.renda, guardar: m.guardar, sobra: m.folga, parcelas: m.parcelas, ...(m.certo ? { certo: m.certo } : {}), ...(m.motivo ? { motivo: m.motivo } : {}) })),
    livreHoje: cur ? livreDoMes(cur).livre : 0,
    guardarHoje,
    rendaAtual: meses[0]?.renda ?? 0,
    diasAteFim: cur ? diasAteFim(cur, hoje) : 30,
    hoje: h ? { limite: h.limite, resta: r2(h.limite - h.gasto) } : null,
    caixa: cur ? caixaDeHoje(c, cur, d, hoje) : null,
    guardado: guardadoDaPessoa(d, r2(c.overview.totalGuardado)),
    ...(guardadoDaPessoa(d, r2(c.overview.totalGuardado)) > c.overview.totalGuardado + 0.004 ? { guardadoDeOnde: c.overview.totalGuardado > 0.004 ? "com o que você me contou" : "você me contou" } : {}),
    custoMes: r2(Math.max(0, c.overview.mediaContas)),
    mesesReserva: d.settings.mesesReserva || 6,
    metas: d.metas.map((m) => ({ nome: m.nome, alvo: m.alvo, atual: m.atual, prazo: m.prazo })),
    dividas: dividas.map((x) => ({ ...x, nasContas: ds.recurring.some((r) => !(r.fim && r.fim < atual) && (fold(r.conta).includes(fold(x.nome)) || fold(x.nome).includes(fold(r.conta)))) })),
    parceladas,
    cdiAno: cdi ?? CDI_PADRAO,
    jurosRecentes: pagouJurosRecentes(ds, atual),
    rendaIrregular: irregular,
    semContas: !ds.recurring.some((r) => !(r.fim && r.fim < atual)) && !ds.bills.some((b) => b.tipo === "Fixa"),
    queVariam: (d.fontes ?? []).filter((f) => !f.meses?.length && meses.some((m) => rendaDasFontes([f], d, m.key, hoje) > 0.004)).map((f) => f.nome),
    agenda: cur ? agendaDaPessoa(d, ds, c, cur, hoje, meses[0]?.renda ?? 0, guardarHoje) : null,
  };
}

/** Anota a dívida ou atualiza a que já existe (com `ja`), guardando quanto era no começo. */
export function guardarDivida(d: Pick<Doc, "dividas" | "dividasPagas">, ja: Divida | null, x: { nome: string; saldo: number; juros: number; parcela?: number }): Divida {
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
  };
  d.dividas = ja ? lista.map((y) => (y.id === ja.id ? nova : y)) : [...lista, nova].slice(-12);
  return nova;
}

/** Tira a dívida da lista. Quitada: guarda o quanto era, para o andamento do plano (a apagada por engano, não). */
export function tirarDivida(d: Pick<Doc, "dividas" | "dividasPagas">, id: string, quitada: boolean): void {
  const alvo = d.dividas?.find((x) => x.id === id);
  if (!alvo) return;
  d.dividas = d.dividas!.filter((x) => x.id !== id);
  if (quitada) d.dividasPagas = [...(d.dividasPagas ?? []), { nome: alvo.nome, comeco: Math.max(alvo.comeco ?? alvo.saldo, alvo.saldo), em: new Date().toISOString() }].slice(-12);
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

/** "e em 10x?", "e se for 3.000?": continua a última compra perguntada (até 2 horas depois). */
async function continuaAUltima(texto: string): Promise<PedidoCoord | null> {
  if (!continuaCompra(texto)) return null;
  const u = (await readDoc()).ultimaCompra;
  return u && Date.now() - Date.parse(u.em) < 2 * 3_600_000 ? continuaCompra(texto, u) : null;
}

/** Responde a uma pergunta do coordenador (ou guarda a dívida contada). null: a mensagem é outra coisa. */
export async function responderCoordenador(texto: string, hoje: string, pedidoPronto?: PedidoCoord | null, origem = "app"): Promise<RespostaCoordenador | null> {
  // a continuação vem antes: sem isto, "e se for uns 2 mil?" virava uma compra chamada "se for uns". Sem a última compra
  // perguntada, quem lê a conversa inteira é que sabe do que se fala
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
  let nota: string | undefined;
  if (pedido.tipo === "anotarDivida" || pedido.tipo === "quitarDivida") {
    await mutate((d) => {
      const lista = [...(d.dividas ?? [])];
      if (pedido.tipo === "anotarDivida") {
        const ja = acharDivida(lista, pedido.nome);
        const nova = guardarDivida(d, ja, { nome: pedido.nome, saldo: pedido.saldo, juros: pedido.juros, parcela: pedido.parcela ?? ja?.parcela });
        nota = `${ja ? "Atualizei" : "Anotei"}: *${nova.nome}*, falta ${money(nova.saldo)} a ${pctMes(nova.juros)} ao mês${nova.parcela ? `, parcela de ${money(nova.parcela)}` : ""}.`;
      } else {
        const alvo = pedido.nome ? acharDivida(lista, pedido.nome) : lista.length === 1 ? lista[0] : null;
        if (alvo) {
          tirarDivida(d, alvo.id, true);
          nota = `Tirei *${alvo.nome}* da lista. Uma dívida a menos!`;
        } else nota = lista.length ? "Não achei essa dívida na lista. As que eu tenho estão abaixo: mande *quitei a dívida do* e o nome dela." : "Não tenho nenhuma dívida anotada.";
      }
    });
  }

  // "paguei 500 da dívida do cartão", "agora devo só 2.000": o saldo da dívida anda, e o pagamento sai do mês
  if (pedido.tipo === "abaterDivida" || pedido.tipo === "saldoDivida") {
    const feito = await mutate((d) => {
      const lista = d.dividas ?? [];
      const alvo = pedido.nome ? acharDivida(lista, pedido.nome) : lista.length === 1 ? lista[0] : null;
      if (!alvo) return null;
      const undo: UndoOp[] = [{ op: "setDividas", value: lista, pagas: d.dividasPagas ?? [] }];
      const novo = pedido.tipo === "abaterDivida" ? r2(Math.max(0, alvo.saldo - pedido.valor)) : pedido.saldo;
      if (novo <= 0.004) tirarDivida(d, alvo.id, true);
      else guardarDivida(d, alvo, { nome: alvo.nome, saldo: novo, juros: alvo.juros, parcela: alvo.parcela });
      if (pedido.tipo === "abaterDivida") undo.push(...ops.addBill(d, { month: monthKeyOf(hoje), conta: `Dívida: ${alvo.nome}`, valor: pedido.valor, dia: parseISO(hoje).d, pago: true, origem }));
      const pago = pedido.tipo === "abaterDivida" ? `Anotei *${money(pedido.valor)}* para *${alvo.nome}*. ` : "";
      const texto = novo <= 0.004 ? `${pago}Quitada! Uma dívida a menos.` : pedido.tipo === "abaterDivida" ? `${pago}Faltam *${money(novo)}*.` : `Atualizei: *${alvo.nome}*, ${novo < alvo.saldo ? "agora faltam" : "faltam"} *${money(novo)}*.`;
      ops.log(d, origem, plain(texto), undo);
      return texto;
    });
    if (!feito) return null;
    nota = feito;
  }

  const { doc, ds, c } = await getComputed(hoje);
  const precisaTaxa = pedido.tipo === "dividas" || pedido.tipo === "anotarDivida" || pedido.tipo === "quitarDivida" || pedido.tipo === "abaterDivida" || pedido.tipo === "saldoDivida" || pedido.tipo === "extra" || pedido.tipo === "comprar";
  const cdi = precisaTaxa ? ((await usuarioAtual()) === ADMIN ? doc : await readDocDe(ADMIN)).taxas?.cdi ?? null : null;
  const ctx = contextoDoCoordenador(doc, ds, c, hoje, cdi);

  // ninguém contou ao app quanto entra: "não cabe em 12 meses" seria mentira; pede o que falta
  const semRenda = ctx.rendaAtual <= 0.004 && ctx.meses.every((m) => m.renda <= 0.004);

  switch (pedido.tipo) {
    case "anotarDivida":
    case "quitarDivida":
    case "dividas":
    case "abaterDivida":
    case "saldoDivida":
      return montar(ordemDasDividas(ctx, nota), "dividas", nota);
    case "extra":
      return montar(ondeUsarExtra({ valor: pedido.valor!, origem: pedido.origem }, ctx), "extra");
    case "reserva":
      return montar(situacaoReserva(ctx), "reserva");
    case "meta": {
      const ja = doc.metas.find((m) => fold(m.nome) === fold(pedido.nome));
      const r = planoDaMeta({ nome: pedido.nome, alvo: pedido.alvo, prazo: pedido.prazo!, jaTem: ja?.atual ?? 0 }, ctx);
      if (semRenda && !("erro" in r) && r.cartao.tom === "atencao") return soTexto(`Ainda não consigo dizer se dá para juntar ${money(pedido.alvo)} até lá. ${FALTA_GANHO}`, "meta");
      return "erro" in r ? soTexto(r.erro, "meta") : montar(r, "meta");
    }
    case "comprar": {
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
      const esperou = pedido.mensal || consumo ? null : combinada(doc, pedido, hoje);
      const r = possoComprar({ preco: pedido.preco, descricao: pedido.descricao, frase: texto, ...(esperou ? { combinada: { antes: esperou.antes, guardou: r2(Math.max(0, cur?.guardado ?? 0)) } } : {}), vezes: pedido.vezes, ...(pedido.parcelado ? { parcelado: true } : {}), ...(pedido.soVista ? { soVista: true } : {}), consumo: consumo && !pedido.mensal, mensal: pedido.mensal, teto, ...(pedido.jaTem ? { jaTem: pedido.jaTem } : {}), ...(pedido.custa ? { custa: pedido.custa } : {}), ...(pedido.oferta ? { oferta: pedido.oferta } : {}), ...(pedido.ate ? { ate: pedido.ate } : {}), ...(pedido.cheio ? { cheio: pedido.cheio } : {}) }, ctx);
      // "comprei", "não comprei", "parcelo ou à vista?" depois da resposta são desta compra (mesmo quando faltou dado para a conta)
      const guardar = !consumo || pedido.mensal ? () => mutate((d) => {
        d.ultimaCompra = { em: new Date().toISOString(), preco: pedido.cheio ?? pedido.preco, descricao: pedido.descricao, vezes: pedido.vezes, ...(pedido.cheio ? { vista: pedido.preco } : {}), ...(pedido.mensal ? { mensal: true as const } : {}), ...(pedido.jaTem ? { jaTem: pedido.jaTem } : {}), ...(pedido.custa ? { custa: pedido.custa } : {}), ...(pedido.ate ? { ate: pedido.ate } : {}), ...(pedido.oferta ? { oferta: pedido.oferta } : {}) };
        if (r.espere) combinar(d, pedido, r.espere, hoje);
      }) : async () => null;
      if ((semRenda || (consumo && cur && semGanhoNoMes(cur, hoje))) && r.cartao.tom !== "bom") {
        await guardar();
        return soTexto(`Ainda não consigo dizer se ${pedido.descricao ? `${pedido.descricao.toLowerCase()} (${money(pedido.preco)})` : money(pedido.preco)} cabe. ${FALTA_GANHO}`, "comprar");
      }
      await guardar();
      // o desconto já foi respondido: o botão dele dá lugar ao "não comprei"
      if (pedido.doDesconto) r.botoes = r.botoes.map((b) => (/^Tem desconto/.test(b.titulo) ? { titulo: "Não comprei", texto: "não comprei" } : b));
      return montar(r, "comprar");
    }
  }
}
