// O coordenador do mês na conversa (app e WhatsApp): lê a pergunta, monta o que o app sabe da pessoa e responde
// com o card (no app) e a imagem com os botões (no WhatsApp). Também guarda as dívidas que a pessoa conta.
import { categorizarCom } from "./categorias";
import { CDI_PADRAO } from "./consultor";
import { ehConsumo, mesesDoPlano, pagouJurosRecentes } from "./consultorDados";
import type { CartaoCoordenador, CartoesConversa } from "./cartaoConversa";
import {
  ondeUsarExtra, ordemDasDividas, planoDaMeta, possoComprar, situacaoReserva, textoDoCoordenador, pctMes,
  type ContextoCoord, type Divida, type RespostaCoord,
} from "./coordenador";
import { lerPedidoCoordenador, prazosParaEscolher, type PedidoCoord } from "./coordenadorPedido";
import { monthDiff, monthKeyOf } from "./dates";
import { apertoDoMes } from "./projecao";
import { FALTA_GANHO, diasAteFim, livreDoMes, semGanhoNoMes } from "./diaADia";
import type { Computed, Dataset, MonthView } from "./finance";
import { money, r2 } from "./money";
import { getComputed } from "./repo";
import { ADMIN, mutate, readDocDe, usuarioAtual, type Doc } from "./store";
import { fold } from "./text";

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
  return {
    atual,
    meses: meses.map((m) => ({ key: m.key, rotulo: m.rotulo, renda: m.renda, guardar: m.guardar, sobra: m.folga, parcelas: m.parcelas, ...(m.motivo ? { motivo: m.motivo } : {}) })),
    livreHoje: cur ? livreDoMes(cur).livre : 0,
    rendaAtual: meses[0]?.renda ?? 0,
    diasAteFim: cur ? diasAteFim(cur, hoje) : 30,
    caixa: cur ? caixaDeHoje(c, cur, d, hoje) : null,
    guardado: r2(Math.max(0, c.overview.totalGuardado)),
    custoMes: r2(Math.max(0, c.overview.mediaContas)),
    mesesReserva: d.settings.mesesReserva || 6,
    metas: d.metas.map((m) => ({ nome: m.nome, alvo: m.alvo, atual: m.atual, prazo: m.prazo })),
    dividas: dividas.map((x) => ({ ...x, nasContas: ds.recurring.some((r) => !(r.fim && r.fim < atual) && (fold(r.conta).includes(fold(x.nome)) || fold(x.nome).includes(fold(r.conta)))) })),
    parceladas,
    cdiAno: cdi ?? CDI_PADRAO,
    jurosRecentes: pagouJurosRecentes(ds, atual),
    rendaIrregular: irregular,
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

/** Responde a uma pergunta do coordenador (ou guarda a dívida contada). null: a mensagem é outra coisa. */
export async function responderCoordenador(texto: string, hoje: string, pedidoPronto?: PedidoCoord | null): Promise<RespostaCoordenador | null> {
  const pedido = pedidoPronto ?? lerPedidoCoordenador(texto, hoje);
  if (!pedido) return null;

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

  const { doc, ds, c } = await getComputed(hoje);
  const precisaTaxa = pedido.tipo === "dividas" || pedido.tipo === "anotarDivida" || pedido.tipo === "quitarDivida" || pedido.tipo === "extra" || pedido.tipo === "comprar";
  const cdi = precisaTaxa ? ((await usuarioAtual()) === ADMIN ? doc : await readDocDe(ADMIN)).taxas?.cdi ?? null : null;
  const ctx = contextoDoCoordenador(doc, ds, c, hoje, cdi);

  // ninguém contou ao app quanto entra: "não cabe em 12 meses" seria mentira; pede o que falta
  const semRenda = ctx.rendaAtual <= 0.004 && ctx.meses.every((m) => m.renda <= 0.004);

  switch (pedido.tipo) {
    case "anotarDivida":
    case "quitarDivida":
    case "dividas":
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
      const consumo = ehConsumo(pedido.descricao);
      const cat = pedido.descricao ? categorizarCom(pedido.descricao, doc.regrasCategoria) : null;
      const limite = cat ? doc.limites?.[cat] : undefined;
      const cur = c.overview.atual;
      const teto = cat && limite && cur ? { categoria: cat, limite, ja: cur.porCategoria.find((g) => g.categoria === cat)?.total ?? 0 } : null;
      const r = possoComprar({ preco: pedido.preco, descricao: pedido.descricao, vezes: pedido.vezes, consumo, teto }, ctx);
      if ((semRenda || (consumo && cur && semGanhoNoMes(cur, hoje))) && r.cartao.tom !== "bom")
        return soTexto(`Ainda não consigo dizer se ${pedido.descricao ? `${pedido.descricao.toLowerCase()} (${money(pedido.preco)})` : money(pedido.preco)} cabe. ${FALTA_GANHO}`, "comprar");
      return montar(r, "comprar");
    }
  }
}
