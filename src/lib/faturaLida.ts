// A fatura do cartão que o Claude leu (PDF, print ou planilha): acha de qual cartão ela é (o banco, o modelo, a bandeira
// e o final), cadastra o cartão com a cara dele se ainda não está no app, põe as compras na fatura do mês certo e pergunta
// se é aquele mesmo. Também casa o pagamento da fatura que aparece no extrato com a fatura, na ordem em que os arquivos
// chegarem. Desde 23/12 (a primeira pessoa de fora mandou os extratos e as faturas juntos).
import { contaDaFatura, type FaturaDoClaude } from "./ai";
import { salvarCartaoNoDoc } from "./cadastroCartao";
import { comecoAtivo } from "./comeco";
import type { BotaoConversa } from "./cartaoConversa";
import { NOME_REDE, REDES, bancoPorChave, chaveDoBanco, nomeParaCartao, visualDoCartao, type Rede } from "./cartoesVisual";
import { addDays, addMonths, dataDoBanco, daysInMonth, isoDate, monthDiff, monthKeyOf, monthName, parseISO } from "./dates";
import { avisoDaRegra } from "./donoConversa";
import { acharParcelada, aplicarFatura, AVISO_DATAS, csvComDatasErradas, datasDaFatura, datasErradas, compraParcelada, ddmmFatura, importarFaturaArquivo, inicioDaFatura, linhasDaFaturaCsv, montarFatura, nomeDaCompra, OUTRAS_COMPRAS, type CompraFatura, type LinhaFatura, type ResultadoFatura } from "./faturaArquivo";
import { aindaVem, cartaoDaCompra, chaveFaturaPaga, diasFechaVence, ehContaDaFatura, faturaDaCompra, faturasDoCartao, listaCartoes, mesDaFatura, type CartaoCfg, type CartaoConfig } from "./finance";
import { money, r2 } from "./money";
import { mesDoComeco, ops } from "./repo";
import { mutate, readDoc, trimTail, type Doc, type UndoOp } from "./store";
import { fold } from "./text";

const nomeMes = (k: string) => monthName(k).toLowerCase();
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const PRAZO_CONFIRMA = 3 * 86_400_000;
const PRAZO_PENDENTE = 7 * 86_400_000;
const valendo = (em: string | undefined, prazo: number) => Boolean(em && Date.now() - Date.parse(em) < prazo);

/** O modelo da lista do banco que o texto da fatura diz ("Itaucard Platinum Visa" → "Platinum"). */
function modeloDoTexto(chave: string, texto: string | undefined): string | undefined {
  const f = fold(texto ?? "");
  if (!f) return undefined;
  return bancoPorChave(chave).modelos.find((m) => fold(m.nome) !== "cartao" && new RegExp(`\\b${fold(m.nome)}\\b`).test(f))?.nome;
}

/** De que banco é a fatura: a chave da lista do app ("outro" para os que não estão nela), ou nula quando não dá para saber. */
const chaveDaFatura = (f: FaturaDoClaude) => chaveDoBanco(f.banco) ?? chaveDoBanco(f.modelo) ?? (f.banco ? "outro" : null);

/** Dois dias do mês perto um do outro (30 e 2 também). */
const pertoDoDia = (a: number, b: number) => Math.min(Math.abs(a - b), 31 - Math.abs(a - b)) <= 3;

/** O cartão do app que é o desta fatura: o final igual; senão o do mesmo banco; o único sem banco nenhum também serve. */
export function cartaoDestaFatura(d: Pick<Doc, "settings" | "bills">, f: FaturaDoClaude): CartaoCfg | null {
  const cartoes = listaCartoes(d.settings);
  if (!cartoes.length) return null;
  const chave = chaveDaFatura(f);
  const vence = f.vencimento ? parseISO(f.vencimento).d : null;
  const bancoDe = (c: CartaoCfg) => {
    const v = visualDoCartao(c, cartoes, d.bills).banco.chave;
    return v !== "outro" ? v : c.banco || fold(c.nome) !== "cartao" ? "outro" : null;
  };
  const mesmoBanco = (c: CartaoCfg) => {
    const b = bancoDe(c);
    return !b || !chave ? null : b === chave && (b !== "outro" || !f.banco || fold(c.nome).includes(fold(f.banco)));
  };
  const peloFinal = f.final ? cartoes.find((c) => c.final === f.final && mesmoBanco(c) !== false) : undefined;
  if (peloFinal) return peloFinal;
  const modelo = chave ? modeloDoTexto(chave, f.modelo) : undefined;
  // do mesmo banco: é outro cartão só quando o final não bate e o vencimento ou o modelo também não
  const doBanco = cartoes.filter((c) => {
    if (mesmoBanco(c) !== true) return false;
    const outroFinal = Boolean(c.final && f.final && c.final !== f.final);
    const outroModelo = Boolean(c.modelo && modelo && c.modelo !== modelo);
    const outroDia = vence != null && !pertoDoDia(c.vencimento, vence);
    return !(outroFinal && (outroModelo || outroDia)) && !(outroModelo && outroDia);
  });
  if (doBanco.length) return doBanco.find((c) => vence != null && pertoDoDia(c.vencimento, vence)) ?? doBanco[0];
  const semBanco = cartoes.filter((c) => mesmoBanco(c) == null);
  if (chave == null) return (vence != null ? cartoes.find((c) => pertoDoDia(c.vencimento, vence)) : undefined) ?? (cartoes.length === 1 ? cartoes[0] : null);
  if (semBanco.length === 1 && (cartoes.length === 1 || (vence != null && pertoDoDia(semBanco[0].vencimento, vence)))) return semBanco[0];
  return null;
}

/** Os dias em que o cartão fecha e vence, pela fatura. Sem o fechamento escrito, uns 7 dias antes de vencer. */
function diasDaFatura(f: FaturaDoClaude & { vencimento: string }): { fechamento: number; vencimento: number } {
  const ate = (iso: string, n: number) => iso < f.vencimento && iso >= addDays(f.vencimento, -n);
  let fecha = f.fechamento && ate(f.fechamento, 25) ? f.fechamento : "";
  if (!fecha) {
    const ultima = f.linhas.filter((l) => l.tipo === "compra" && !l.parcelas && ate(l.data, 25)).map((l) => l.data).sort().pop();
    fecha = addDays(f.vencimento, -7);
    if (ultima && ultima >= fecha) fecha = addDays(ultima, 1);
    if (fecha >= f.vencimento) fecha = addDays(f.vencimento, -1);
  }
  return { fechamento: parseISO(fecha).d, vencimento: parseISO(f.vencimento).d };
}

const venceEm = (mes: string, c: Pick<CartaoConfig, "vencimento">) => {
  const { y, m } = parseISO(`${mes}-01`);
  return isoDate(y, m, Math.min(c.vencimento, daysInMonth(y, m)));
};

/** Guarda o cartão mudado no lugar dele (o principal ou um dos outros), com o desfazer. */
function trocarCartao(d: Doc, id: string, patch: Partial<CartaoConfig>): UndoOp[] {
  if (id === "principal") {
    const antes = d.settings.cartao ?? null;
    d.settings.cartao = { ...antes!, ...patch };
    return [{ op: "setCartao", value: antes }];
  }
  const antes = d.settings.cartoes ?? [];
  d.settings.cartoes = antes.map((c) => (c.id === id ? { ...c, ...patch, nome: patch.nome ?? c.nome } : c));
  return [{ op: "setCartoes", value: antes }];
}

/** Cadastra o cartão da fatura, com a cara dele. */
function criarCartao(d: Doc, f: FaturaDoClaude & { vencimento: string }, mes: string, hoje: string): { id: string; undo: UndoOp[] } {
  const chave = chaveDaFatura(f) ?? "outro";
  const modelo = modeloDoTexto(chave, f.modelo);
  const antesPrincipal = d.settings.cartao ?? null;
  const antesOutros = d.settings.cartoes ?? [];
  const outros = listaCartoes(d.settings);
  const nome = chave === "outro" ? (f.banco ?? "Cartão").slice(0, 30) : nomeParaCartao(chave, modelo ?? "", outros);
  const r = salvarCartaoNoDoc(d, {
    id: "novo", desligar: false, ...diasDaFatura(f), limite: f.limite ?? null, temVisual: true, banco: chave,
    ...(modelo ? { modelo } : {}), ...(f.bandeira ? { bandeira: f.bandeira } : {}), ...(f.final ? { final: f.final } : {}), nome,
  }, hoje) as { id: string };
  const undo: UndoOp[] = [r.id === "principal" ? { op: "setCartao", value: antesPrincipal } : { op: "setCartoes", value: antesOutros }];
  // as compras que a pessoa já anotou "no cartão" antes de ele existir entram nas faturas
  const mesHoje = monthKeyOf(hoje);
  const desde = `${addMonths(mes < mesHoje ? mes : mesHoje, -2)}-01`;
  if (r.id === "principal") d.settings.cartao!.desde = desde;
  else d.settings.cartoes!.find((c) => c.id === r.id)!.desde = desde;
  // o primeiro cartão: a fatura que estava como conta fixa sai a partir do mês desta (senão contaria duas vezes)
  if (!outros.length) {
    const ate = addMonths(mes < mesHoje ? mesHoje : mes, -1);
    const cartoes = listaCartoes(d.settings);
    for (const x of d.recurring.filter((y) => ehContaDaFatura(y.conta, cartoes) && y.parcelas == null && !(y.fim && y.fim <= ate))) undo.push(...ops.encerrarFixa(d, x.id, mesHoje, ate));
  }
  delete d.cartaoPendente;
  delete d.semCartao;
  return { id: r.id, undo };
}

/** O que a fatura sabe do cartão que já está no app e ele ainda não tem; e as datas, quando mudaram. */
function completarCartao(d: Doc, c: CartaoCfg, f: FaturaDoClaude, atual: boolean): { undo: UndoOp[]; cara: boolean; datas: boolean } {
  const patch: Partial<CartaoConfig> = {};
  const chave = chaveDaFatura(f);
  if (chave && !c.banco) patch.banco = chave;
  const banco = patch.banco ?? c.banco ?? "outro";
  const modelo = modeloDoTexto(banco, f.modelo);
  if (modelo && !c.modelo) patch.modelo = modelo;
  if (f.bandeira && !c.bandeira) patch.bandeira = f.bandeira;
  if (f.final && !c.final) patch.final = f.final;
  if (chave && fold(c.nome) === "cartao") patch.nome = chave === "outro" ? (f.banco ?? c.nome).slice(0, 30) : bancoPorChave(chave).nome;
  const cara = Object.keys(patch).length > 0;
  if (f.limite && c.limite == null) patch.limite = f.limite;
  let datas = false;
  if (atual && f.vencimento) {
    const dias = diasDaFatura({ ...f, vencimento: f.vencimento });
    // vence dia 30 aparece como 28 em fevereiro: não é outra data
    const { y, m, d: dv } = parseISO(f.vencimento);
    const mudouVence = Math.min(c.vencimento, daysInMonth(y, m)) !== dv;
    if (mudouVence) patch.vencimento = dias.vencimento;
    // o fechamento anda um ou dois dias de um mês para o outro: só troca quando está longe
    if (f.fechamento && (mudouVence || !pertoDoDia(c.fechamento, dias.fechamento))) patch.fechamento = dias.fechamento;
    else if (mudouVence && diasFechaVence({ fechamento: c.fechamento, vencimento: dias.vencimento }) > 20) patch.fechamento = dias.fechamento;
    datas = patch.vencimento != null || patch.fechamento != null;
  }
  return { undo: Object.keys(patch).length ? trocarCartao(d, c.id, patch) : [], cara, datas };
}

/** Desconta um valor das maiores compras à vista (crédito, cashback ou desconto que não diz de qual compra é). */
function abater(compras: CompraFatura[], valor: number): number {
  let falta = valor;
  for (const c of compras.filter((x) => !x.parcelas).sort((a, b) => b.valor - a.valor)) {
    if (falta < 0.005) break;
    const tira = r2(Math.min(falta, c.valor - 0.01));
    if (tira <= 0) continue;
    c.valor = r2(c.valor - tira);
    c.estorno = r2((c.estorno ?? 0) + tira);
    falta = r2(falta - tira);
  }
  return falta;
}

/** A fatura deste mês já veio do banco (e não só as parcelas de uma fatura mais velha). */
const veioDoBanco = (d: Pick<Doc, "bills">, cartoes: CartaoCfg[], id: string, mes: string) =>
  d.bills.some((b) => b.noCartao && b.origem === "fatura" && b.faturaDoBanco === mes && !b.parcelaDe && cartaoDaCompra(b, cartoes) === id);

/** Os cartões sem a fatura deste mês nem a do próximo vindas do banco: faltam as compras de agora. */
export function cartoesSemFatura(d: Pick<Doc, "bills" | "settings" | "faturasInformadas">, hoje: string): string[] {
  const cartoes = listaCartoes(d.settings);
  const mes = monthKeyOf(hoje);
  return cartoes.filter((c) => ![mes, addMonths(mes, 1)].some((k) => veioDoBanco(d, cartoes, c.id, k) || d.faturasInformadas?.[chaveFaturaPaga(k, c.id)] != null)).map((c) => c.nome);
}

/**
 * Marca como paga a fatura cujo pagamento já apareceu: no extrato da conta ("Pagamento da fatura") ou na fatura seguinte
 * ("Pagamento recebido"). Vale em qualquer ordem: chamada depois de cada fatura e de cada extrato.
 */
export function casarFaturasPagas(d: Doc, hoje: string): { undo: UndoOp[]; pagas: { nome: string; mes: string; valor: number }[] } {
  const cartoes = listaCartoes(d.settings);
  const comeco = mesDoComeco(d) ?? d.months.map((m) => m.key).sort()[0] ?? monthKeyOf(hoje);
  const doExtrato = (d.extrato?.grupos ?? []).filter((g) => g.natureza === "fatura_cartao" && g.tipo !== "entrada").flatMap((g) => g.ocorrencias);
  const undo: UndoOp[] = [];
  const pagas: { nome: string; mes: string; valor: number }[] = [];
  for (const c of cartoes) {
    const faturas = faturasDoCartao(d.bills.filter((b) => b.noCartao && !aindaVem(b) && cartaoDaCompra(b, cartoes) === c.id), c);
    for (const [mes, itens] of faturas) {
      const chave = chaveFaturaPaga(mes, c.id);
      if (mes < comeco || mes > addMonths(monthKeyOf(hoje), 1) || d.faturasPagas?.[chave] || !veioDoBanco(d, cartoes, c.id, mes)) continue;
      const total = r2(itens.reduce((s, i) => s + i.valor, 0));
      if (total < 0.01) continue;
      const vence = venceEm(mes, c);
      const naJanela = (p: { data: string }) => p.data >= addDays(vence, -diasFechaVence(c) - 1) && p.data <= addDays(vence, 12) && p.data <= hoje;
      const cobre = (xs: { valor: number }[], soma: boolean) =>
        xs.some((p) => Math.abs(p.valor - total) <= Math.max(1, total * 0.005)) || (soma && xs.length > 0 && r2(xs.reduce((s, p) => s + p.valor, 0)) >= total - 1);
      const daFatura = (d.pagamentosFatura ?? []).filter((p) => p.cartao === c.id && naJanela(p));
      // o extrato não diz de qual cartão foi: com mais de um, só o valor igual serve
      if (!cobre(daFatura, true) && !cobre(doExtrato.filter(naJanela), cartoes.length === 1)) continue;
      undo.push(...ops.setFaturaPaga(d, chave, true));
      pagas.push({ nome: c.nome, mes, valor: total });
    }
  }
  return { undo, pagas };
}

type Feita =
  | { tipo: "posta"; r: ResultadoFatura; criou: boolean; cara: boolean; datas: boolean; futuras: number; acerto: number; paga: boolean; tiradas: string[]; soTotal: boolean }
  | { tipo: "velha"; cartaoId: string; mes: string; total: number; criou: boolean; cara: boolean; parcelas: { nome: string; de: number; ate: number; valor: number }[] };

/** Uma fatura com o vencimento conhecido (ou o cartão): cadastra o cartão se precisa e põe as compras. */
function aplicarUma(d: Doc, f0: FaturaDoClaude, source: string, hoje: string): Feita | null {
  const mesHoje = monthKeyOf(hoje);
  let cart = cartaoDestaFatura(d, f0);
  const datadas = f0.linhas.filter((l) => l.data && l.tipo !== "pagamento" && !l.parcelas).map((l) => l.data).sort();
  let mes: string;
  if (f0.vencimento) mes = monthKeyOf(f0.vencimento);
  else if (cart) mes = mesDaFatura(datadas[datadas.length - 1] ?? hoje, cart);
  else return null;
  const f = f0;
  const undo: UndoOp[] = [];
  const atual = mes >= mesHoje;
  let criou = false;
  let cara = false;
  let datas = false;
  if (!cart) {
    const novo = criarCartao(d, { ...f, vencimento: f.vencimento! }, mes, hoje);
    undo.push(...novo.undo);
    criou = true;
    cart = listaCartoes(d.settings).find((c) => c.id === novo.id)!;
  } else {
    const x = completarCartao(d, cart, f, atual);
    undo.push(...x.undo);
    cara = x.cara;
    datas = x.datas;
    cart = listaCartoes(d.settings).find((c) => c.id === cart!.id)!;
  }
  const cartoes = listaCartoes(d.settings);
  const comeco = inicioDaFatura(mes, cart);
  const vence = venceEm(mes, cart);
  // a data que faltou, ou que não cabe nesta fatura (o ano trocado): o começo dela
  const naFatura = (l: { data: string; parcelas?: number }) => (l.data && l.data <= vence && (l.parcelas || l.data >= addDays(comeco, -20)) ? l.data : comeco);
  const linhas: LinhaFatura[] = f.linhas.map((l) => ({
    tipo: l.tipo === "encargo" ? "compra" : l.tipo, data: l.tipo === "pagamento" ? l.data || comeco : naFatura(l), descricao: l.descricao, valor: l.valor,
    ...(l.parcela && l.parcelas ? { parcela: l.parcela, parcelas: l.parcelas } : {}),
  }));
  const pagamentos = linhas.filter((l) => l.tipo === "pagamento").map((l) => ({ cartao: cart!.id, data: l.data, valor: l.valor }));
  const jaTem = d.pagamentosFatura ?? [];
  const novos = pagamentos.filter((p) => !jaTem.some((x) => x.cartao === p.cartao && x.data === p.data && Math.abs(x.valor - p.valor) < 0.005));
  if (novos.length) d.pagamentosFatura = [...jaTem, ...novos].slice(-60);

  const comecoApp = mesDoComeco(d);
  if (comecoApp ? mes < comecoApp : mes < mesHoje && !d.months.some((m) => m.key === mes)) {
    // de antes de a pessoa começar no app: as compras não entram, mas as parcelas que faltam sim (se nenhuma fatura mais
    // nova chegou: ela é que sabe quais parcelas ainda existem)
    const parcelas: { nome: string; de: number; ate: number; valor: number }[] = [];
    const maisNova = d.bills.some((b) => b.noCartao && b.origem === "fatura" && !b.parcelaDe && (b.faturaDoBanco ?? "") > mes && cartaoDaCompra(b, cartoes) === cart!.id);
    if (!maisNova) {
      const usadas = new Set<number>();
      for (const c of montarFatura(linhas).compras) {
        const de = (c.parcela ?? 1) + monthDiff(mes, mesHoje);
        if (!c.parcelas || de > c.parcelas || acharParcelada(d, cartoes, cart.id, mesHoje, { ...c, parcela: de }, usadas)) continue;
        undo.push(...ops.addBill(d, compraParcelada(c, de, mesHoje, cart, f.banco)));
        usadas.add(d.bills[d.bills.length - 1].id);
        parcelas.push({ nome: nomeDaCompra(c.descricao), de, ate: c.parcelas, valor: c.valor });
      }
    }
    if (undo.length) ops.log(d, source, criou ? `Cartão ${cart.nome} pela fatura` : `Fatura de ${mes}: ${plural(parcelas.length, "parcelada", "parceladas")}`, undo);
    return { tipo: "velha", cartaoId: cart.id, mes, total: f.total ?? contaDaFatura(f).soma, criou, cara, parcelas };
  }

  const lida = montarFatura(linhas);
  let { adiantado } = contaDaFatura(f);
  const { diferenca } = contaDaFatura(f);
  // sem o total impresso (a fatura aberta num print): o que foi pago depois de vencer a anterior adianta esta
  if (!f.total) adiantado = r2(lida.pagamentos.filter((p) => p.data > addDays(venceEm(addMonths(mes, -1), cart!), 5)).reduce((s, p) => s + p.valor, 0));
  // o crédito que não diz de qual compra é desconta das maiores: o total fica o do banco
  const soltos = r2(lida.estornosSoltos.reduce((s, e) => s + e.valor, 0));
  let sobrou = soltos > 0.004 ? abater(lida.compras, soltos) : 0;
  lida.estornosSoltos = [];
  // as linhas somam mais que o total impresso: pouca coisa, acerta pelo total do banco; muita, fica só o total (as linhas
  // não são confiáveis)
  let acerto = 0;
  let soTotal = false;
  if (f.total && diferenca < -1) {
    if (-diferenca <= f.total * 0.1) {
      acerto = -diferenca;
      sobrou = abater(lida.compras, r2(sobrou + acerto));
    } else {
      soTotal = true;
      lida.compras = [];
    }
  }
  if (!lida.compras.length && !f.total) return null;
  // as parceladas de faturas mais velhas que esta não traz mais (antecipou, ou devolveu): saem daqui para a frente
  const eram = new Set(d.bills.filter((b) => b.origem === "fatura" && b.noCartao && b.parcelas && cartaoDaCompra(b, cartoes) === cart!.id).map((b) => b.id));
  const cartaoId = cart.id;
  const total = f.total ?? undefined;
  const tiradas: string[] = [];
  if (total && !soTotal && diferenca <= 1) {
    const usadas = new Set<number>();
    for (const c of lida.compras) if (c.parcelas) acharParcelada(d, cartoes, cartaoId, mes, c, usadas);
    for (const b of d.bills.filter((x) => eram.has(x.id) && !usadas.has(x.id))) {
      const fat = faturaDaCompra(b, cartoes);
      if (!fat || mes < fat.primeira || mes > fat.ultima) continue;
      const ficam = monthDiff(fat.primeira, mes);
      const n = Math.max(1, Math.round(b.parcelas ?? 1));
      if (ficam <= 0) undo.push(...ops.deleteBill(d, b.id));
      else undo.push(...ops.updateBill(d, b.id, { parcelas: ficam, valor: r2((b.valor / n) * ficam), faturaDoBanco: b.faturaDoBanco, parcelaDe: b.parcelaDe ?? 1 }));
      tiradas.push(b.conta);
    }
  }
  const res = aplicarFatura(d, lida, source, f.banco ?? cart.nome, { mes, cartaoId, ...(total ? { total } : {}), adiantado, undo }, hoje);
  if (!res) return null;
  const casou = casarFaturasPagas(d, hoje);
  if (casou.undo.length) ops.log(d, source, `Paga: ${casou.pagas.map((p) => `fatura de ${nomeMes(p.mes)}`).join(", ")}`, casou.undo);
  const cartFinal = listaCartoes(d.settings).find((c) => c.id === cartaoId)!;
  const proxima = r2((faturasDoCartao(d.bills.filter((b) => (b.parcelas || b.parcelaDe) && b.noCartao && cartaoDaCompra(b, cartoes) === cartaoId), cartFinal).get(addMonths(mes, 1)) ?? []).reduce((s, i) => s + i.valor, 0));
  const paga = Boolean(d.faturasPagas?.[chaveFaturaPaga(mes, cartaoId)]);
  return { tipo: "posta", r: { ...res.r, cartao: cartFinal, paga }, criou, cara, datas, futuras: proxima, acerto, paga, tiradas, soTotal };
}

/** "Nubank Ultravioleta, Mastercard, final 1234" */
export function descreverCartao(c: CartaoCfg, comModelo = true): string {
  const v = visualDoCartao(c);
  const modelo = comModelo && c.modelo && !fold(c.nome).includes(fold(c.modelo)) ? ` ${c.modelo}` : "";
  return [`*${c.nome}${modelo}*`, c.bandeira ? NOME_REDE[v.rede] : "", c.final ? `final ${c.final}` : ""].filter(Boolean).join(", ");
}

/** "É esse o seu cartão?": o que a fatura disse dele; sem o modelo escrito, pergunta qual é. */
export function perguntaDoCartao(c: CartaoCfg, criou: boolean): { texto: string; botoes: BotaoConversa[] } {
  const banco = c.banco && c.banco !== "outro" ? bancoPorChave(c.banco) : null;
  const modelos = banco && !c.modelo ? banco.modelos.map((m) => m.nome).filter((n) => fold(n) !== "cartao") : [];
  const datas = `fecha dia ${c.fechamento} e vence dia ${c.vencimento}`;
  const achei = `💳 ${criou ? "Achei o seu cartão na fatura e já pus no app" : "Completei o seu cartão no app com o que está na fatura"}: ${descreverCartao(c)}, ${datas}${c.limite ? `, limite de ${money(c.limite)}` : ""}.`;
  if (modelos.length > 1) {
    const lista = `${modelos.slice(0, -1).join(", ")} ou ${modelos[modelos.length - 1]}`;
    return {
      texto: `${achei}\nQual é o modelo dele: ${lista}? ${modelos.length > 3 ? "Toque ou escreva. " : ""}É só para ele aparecer igual ao seu. Se não for esse cartão, mande, por exemplo, *é o Inter Black*.`,
      botoes: modelos.slice(0, 3).map((n) => ({ titulo: n.slice(0, 20), texto: `é o ${n}` })),
    };
  }
  return {
    texto: `${achei}\nÉ esse mesmo? Se não for, mande, por exemplo, *é o Inter Black*.`,
    botoes: [{ titulo: "É esse mesmo", texto: "é esse mesmo" }, { titulo: "É outro cartão", texto: "é outro cartão" }],
  };
}

export interface RespostaFatura { reply: string; botoes?: BotaoConversa[]; changed: boolean; headline: string }

function textoDaPosta(x: Extract<Feita, { tipo: "posta" }>, d: Doc, hoje: string): string[] {
  const { r } = x;
  const n = r.lancadas.length + r.jaEstavam.length;
  const venceu = r.vence < hoje;
  const linhas = [`Li a fatura de *${nomeMes(r.mes)}* do *${r.cartao.nome}*: *${money(r.total)}*, ${venceu ? "venceu" : "vence"} em ${ddmmFatura(r.vence)}.`];
  if (x.soTotal) linhas.push("As compras que eu li não fecharam com o total, então pus só o total. Se mandar o PDF do app do banco, eu ponho compra a compra.");
  else if (!r.lancadas.length && n) linhas.push(`As ${plural(n, "compra", "compras")} dela já estavam no app: não pus nada de novo.`);
  else if (n) linhas.push(`Pus ${r.lancadas.length === 1 ? "a compra" : `as ${r.lancadas.length} compras`} dela no app, uma a uma${r.jaEstavam.length ? ` (${r.jaEstavam.length === 1 ? "outra já estava" : `outras ${r.jaEstavam.length} já estavam`})` : ""}.`);
  if (r.informadoAntes != null) linhas.push(`Tirei o total que você tinha dito (${money(r.informadoAntes)}): agora ela é a soma das compras.`);
  if (!x.soTotal && r.outras > 0) linhas.push(`${money(r.outras)} do total eu não achei compra a compra: ficou como *${OUTRAS_COMPRAS}*.`);
  if (r.estornos - x.acerto > 0.004) linhas.push(`Os estornos e créditos (${money(r2(r.estornos - x.acerto))}) já estão descontados.`);
  if (x.futuras > 0.004) linhas.push(`As parcelas que ainda vêm também já contam: ${money(x.futuras)} em ${nomeMes(addMonths(r.mes, 1))}.`);
  if (x.tiradas.length) linhas.push(`Tirei as parcelas de ${x.tiradas.slice(0, 4).map((t) => `*${t}*`).join(", ")}: não estão mais na fatura.`);
  if (r.trocadas.length) linhas.push(`Com o valor do banco no lugar do que você anotou: ${r.trocadas.slice(0, 4).map((t) => `*${t.conta}* (era ${money(t.de)}, no banco ${money(t.para)})`).join(", ")}${r.trocadas.length > 4 ? ` e mais ${r.trocadas.length - 4}` : ""}.`);
  if (r.separado) linhas.push(avisoDaRegra(r.separado));
  if (r.soNoApp.length && !x.soTotal) linhas.push(`No app, mas não na fatura: ${r.soNoApp.slice(0, 4).map((t) => `*${t.conta}* (${money(t.valor)}, ${ddmmFatura(t.data)})`).join(", ")}${r.soNoApp.length > 4 ? ` e mais ${r.soNoApp.length - 4}` : ""}. Se foi no débito ou no Pix, mude a forma; se não existiu, apague.`);
  if (x.datas) linhas.push(`Acertei as datas do cartão pela fatura: fecha dia ${r.cartao.fechamento} e vence dia ${r.cartao.vencimento}.`);
  if (x.paga) linhas.push("Achei o pagamento dela: já está como paga.");
  else if (r.adiantado > 0.004) linhas.push(`Você já pagou *${money(r.adiantado)}* dela: faltam *${money(Math.max(0, r2(r.total - r.adiantado)))}*.`);
  else if (venceu) linhas.push(`Ela ainda está como a pagar. Se já pagou, mande *${fraseJaPaguei(d, r.cartao, r.mes)}*.`);
  return linhas;
}
const fraseJaPaguei = (d: Pick<Doc, "settings">, c: CartaoCfg, mes: string) => `paguei a fatura${listaCartoes(d.settings).length > 1 ? ` do ${c.nome}` : ""} de ${nomeMes(mes)}`;

/** Põe no app as faturas lidas de um arquivo e monta a resposta, com a pergunta do cartão. */
export function aplicarFaturas(d: Doc, faturas: FaturaDoClaude[], opts: { source: string; hoje: string }): RespostaFatura {
  const { source, hoje } = opts;
  // no começo guiado, uma pergunta de cada vez: a do cartão (e a do vencimento) sai na vez dela (comecoConversa.ts)
  const guiado = comecoAtivo(d, hoje);
  const partes: string[] = [];
  const botoes: BotaoConversa[] = [];
  const semData: FaturaDoClaude[] = [];
  let changed = false;
  let headline = "";
  let perguntar = null as { id: string; criou: boolean } | null;
  const outros: string[] = [];
  // a data absurda é como a que faltou: a do vencimento o app pergunta, e a compra fica no começo da fatura
  const erradas = new Set<FaturaDoClaude>();
  const certas = faturas.map((f): FaturaDoClaude => {
    const certa = (x?: string) => (x && dataDoBanco(x, hoje)) || undefined, serve = datasDaFatura(f.linhas, hoje);
    const n = { ...f, vencimento: certa(f.vencimento), fechamento: certa(f.fechamento), linhas: f.linhas.map((l) => ({ ...l, data: serve(l.data) ?? "" })) };
    if (datasErradas(f.linhas, hoje)) erradas.add(n);
    return n;
  });
  for (const f of certas.sort((a, b) => (a.vencimento ?? "9").localeCompare(b.vencimento ?? "9"))) {
    const x = aplicarUma(d, f, source, hoje);
    if (!x) {
      if (!f.vencimento && !cartaoDestaFatura(d, f)) semData.push(f);
      else partes.push("Li a fatura, mas não achei as compras nem o total. Mande o PDF dela, ou um print mais nítido.");
      continue;
    }
    changed = true;
    const id = x.tipo === "posta" ? x.r.cartao.id : x.cartaoId;
    if (x.criou || x.cara) {
      if (perguntar && perguntar.id !== id && !outros.includes(perguntar.id)) outros.push(perguntar.id);
      perguntar = { id, criou: x.criou || Boolean(perguntar?.id === id && perguntar.criou) };
    }
    if (x.tipo === "posta") {
      partes.push(textoDaPosta(x, d, hoje).join("\n"));
      if (!f.vencimento && erradas.has(f)) partes.push(AVISO_DATAS);
      headline = `Fatura de ${nomeMes(x.r.mes)}: ${money(x.r.total)}`;
      if (!guiado && !x.paga && x.r.vence < hoje && x.r.adiantado < 0.005) botoes.push({ titulo: "Já paguei a fatura", texto: fraseJaPaguei(d, x.r.cartao, x.r.mes) });
    } else {
      const cart = listaCartoes(d.settings).find((c) => c.id === x.cartaoId)!;
      const linhas = [`Li a fatura de *${nomeMes(x.mes)}* do *${cart.nome}* (${money(x.total)}). Ela é de antes de você começar aqui, então não pus as compras no seu mês.`];
      if (x.parcelas.length) linhas.push(`Das parceladas, já contei o que falta: ${x.parcelas.slice(0, 5).map((p) => `*${p.nome}* ${money(p.valor)} (${p.de}/${p.ate})`).join(", ")}${x.parcelas.length > 5 ? ` e mais ${x.parcelas.length - 5}` : ""}.`);
      if (!guiado && !veioDoBanco(d, listaCartoes(d.settings), cart.id, monthKeyOf(hoje)) && !veioDoBanco(d, listaCartoes(d.settings), cart.id, addMonths(monthKeyOf(hoje), 1)))
        linhas.push(`Para o seu mês ficar certo, mande também a fatura de ${nomeMes(monthKeyOf(hoje))} e a que está aberta agora.`);
      partes.push(linhas.join("\n"));
    }
  }
  if (semData.length) {
    d.faturaPendente = { em: new Date().toISOString(), faturas: semData };
    const f = semData[0];
    const quantas = f.linhas.filter((l) => l.tipo !== "pagamento").length;
    partes.push(`Li a fatura${f.banco ? ` do *${f.banco}*` : ""} (${plural(quantas, "linha", "linhas")}), mas ela não diz o dia em que vence, e o seu cartão ainda não está no app.${guiado ? " Já já eu pergunto isso." : " *Em que dia ela vence?* Mande, por exemplo: *vence dia 10*. Aí eu cadastro o cartão e ponho as compras: não precisa mandar a fatura de novo."}`);
  }
  if (perguntar) {
    const cart = listaCartoes(d.settings).find((c) => c.id === perguntar!.id);
    if (cart) {
      const p = perguntaDoCartao(cart, perguntar.criou);
      if (!guiado) {
        partes.push(p.texto);
        // a pergunta do cartão primeiro; sobrando lugar (são 3), o "já paguei"
        botoes.unshift(...p.botoes);
      }
      // o cartão de outra fatura que a pessoa ainda não confirmou espera a vez, em vez de sumir
      const antes = guiado && d.confirmaCartao && valendo(d.confirmaCartao.em, PRAZO_CONFIRMA) ? [d.confirmaCartao.id, ...(d.confirmaCartao.fila ?? [])] : [];
      const fila = guiado ? [...new Set([...outros, ...antes])].filter((id) => id !== cart.id) : [];
      const criou = perguntar.criou || (d.confirmaCartao?.id === cart.id && d.confirmaCartao.criou === true);
      d.confirmaCartao = { em: new Date().toISOString(), id: cart.id, criou, ...(fila.length ? { fila } : {}) };
    }
  }
  return { reply: partes.join("\n\n"), ...(botoes.length ? { botoes: botoes.slice(0, 3) } : {}), changed, headline };
}

/**
 * A fatura em CSV ou planilha. Com o cartão no app, segue o caminho do arquivo. Sem ele, o vencimento do nome do arquivo
 * ("Nubank_2027-01-10.csv") basta para cadastrar; sem isso, as compras esperam a pessoa dizer o dia (antes, eram jogadas fora).
 */
export async function receberFaturaCsv(csv: string, opts: { source: "app" | "whatsapp"; hoje: string; rotulo: string; nome?: string }): Promise<RespostaFatura> {
  const linhas = linhasDaFaturaCsv(csv) ?? [];
  const doNubank = /\btitle\b/i.test(csv.split(/\r?\n/)[0] ?? "") || /nubank/i.test(opts.nome ?? "");
  const compras = linhas.filter((l) => l.tipo === "compra").map((l) => l.data).sort();
  const noNome = opts.nome?.match(/(20\d\d)-(\d\d)-(\d\d)/)?.[0];
  const ultima = compras[compras.length - 1];
  const vencimento = noNome && ultima && noNome > ultima && noNome <= addDays(ultima, 45) ? noNome : undefined;
  const f: FaturaDoClaude = { ...(doNubank ? { banco: "Nubank" } : {}), ...(vencimento ? { vencimento } : {}), linhas };
  if (!compras.length || cartaoDestaFatura(await readDoc(), f)) return { reply: await importarFaturaArquivo(csv, opts), changed: true, headline: "Fatura do cartão" };
  return mutate((d) => {
    const r = aplicarFaturas(d, [f], opts);
    if (csvComDatasErradas(csv)) r.reply += `\n\n${AVISO_DATAS}`;
    const at = new Date().toISOString();
    d.conversa = trimTail([...d.conversa, { de: "voce", texto: opts.rotulo.slice(0, 2000), at, via: opts.source }, { de: "banqueiro", texto: r.reply.slice(0, 3000), at, via: opts.source, ...(r.botoes ? { cartoes: { botoes: r.botoes } } : {}) }], 120);
    return r;
  });
}

// ── a resposta da pessoa: "é esse mesmo", "é o Ultravioleta", "é o Inter Black", "vence dia 10" ──

const limpar = (t: string) => fold(t).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const E_ESSE = /^(?:(?:sim|isso|e|eh) )*(?:e |eh )?(?:esse|este|ele|isso|o meu)(?: mesmo| cartao| ai)*$/;
const SO_SIM = /^(?:sim|s|isso|certo|ok|correto|exato|confirmo|perfeito|isso mesmo|isso ai|ta certo|esta certo)$/;
const E_OUTRO = /^(?:nao )?(?:e |eh )?(?:outro|outro cartao|nao e esse|nao e esse cartao|nao e este|nao e o meu)$|^nao(?: e| eh)? (?:esse|este|o meu)(?: cartao| nao)?$/;
const MIUDAS = new Set("e eh o a os as do da de no na meu minha cartao cartoes credito modelo sim nao mesmo esse este banco um uma foi com final bandeira aquele".split(" "));
const NIVEIS = /\b(gold|platinum|black|infinite|signature|classic|classico|internacional|nacional|standard|basico|grafite|graphite)\b/g;

/** O que a pessoa disse do cartão ("é o Itaú Black Visa final 1234"): só quando a mensagem é toda sobre isso. */
export function lerCartaoDito(texto: string, bancoAtual: string): { banco?: string; modelo?: string; bandeira?: Rede; final?: string; nivel?: string } | null {
  const f = limpar(texto);
  if (!f || f.length > 60) return null;
  let resto = ` ${f} `;
  const out: { banco?: string; modelo?: string; bandeira?: Rede; final?: string; nivel?: string } = {};
  const dito = chaveDoBanco(f);
  const banco = bancoPorChave(dito ?? bancoAtual);
  const modelo = [...banco.modelos].sort((a, b) => b.nome.length - a.nome.length).find((m) => fold(m.nome) !== "cartao" && new RegExp(`\\b${fold(m.nome)}\\b`).test(f));
  if (modelo) {
    out.modelo = modelo.nome;
    resto = resto.replace(new RegExp(`\\b${fold(modelo.nome)}\\b`), " ");
  }
  if (dito) {
    out.banco = dito;
    resto = resto.replace(new RegExp(banco.re.source, "g"), " ");
  }
  for (const r of REDES) if (new RegExp(`\\b${r}\\b`).test(resto) || (r === "mastercard" && /\bmaster\b/.test(resto)) || (r === "amex" && /\bamerican express\b/.test(resto))) {
    out.bandeira = r;
    resto = resto.replace(/\b(mastercard|master|visa|elo|amex|american express)\b/g, " ");
    break;
  }
  const fin = resto.match(/\b\d{4}\b/);
  if (fin) {
    out.final = fin[0];
    resto = resto.replace(fin[0], " ");
  }
  const nivel = resto.match(NIVEIS);
  if (nivel) {
    out.nivel = nivel[0];
    resto = resto.replace(NIVEIS, " ");
  }
  if (!Object.keys(out).length || resto.split(" ").some((p) => p && !MIUDAS.has(p))) return null;
  return out;
}

/** Este cartão está conferido: passa para o próximo que veio das faturas, se houver. */
function proximoCartao(d: Doc): void {
  const [id, ...resto] = (d.confirmaCartao?.fila ?? []).filter((x) => listaCartoes(d.settings).some((c) => c.id === x));
  if (id) d.confirmaCartao = { em: new Date().toISOString(), id, criou: true, ...(resto.length ? { fila: resto } : {}) };
  else delete d.confirmaCartao;
}

/** A resposta à pergunta do cartão que veio da fatura. Nulo quando a mensagem não é sobre isso. */
export async function responderCartaoDaFatura(texto: string): Promise<RespostaFatura | null> {
  const doc = await readDoc();
  const p = doc.confirmaCartao;
  if (!p || !valendo(p.em, PRAZO_CONFIRMA)) return null;
  const cart = listaCartoes(doc.settings).find((c) => c.id === p.id);
  if (!cart) return null;
  const f = limpar(texto);
  // "sim" e "não" sozinhos podem ser de outra pergunta que está esperando (a lista do extrato, por exemplo)
  const naVez = (x: { em: string; itens: unknown[] } | undefined) => Boolean(x?.itens.length) && valendo(x!.em, PRAZO_CONFIRMA);
  const soEsta = !naVez(doc.revisaoExtrato) && !doc.listaPendente && !naVez(doc.duvidasExtrato);
  if (E_ESSE.test(f) || (soEsta && SO_SIM.test(f))) {
    await mutate((d) => { proximoCartao(d); });
    return { reply: `Fechado! ${descreverCartao(cart)} está no seu app, com a fatura no mês em que vence. Quando gastar nele, é só dizer *no cartão*.`, changed: false, headline: "" };
  }
  if (E_OUTRO.test(f) || (soEsta && /^(?:nao|n)$/.test(f)))
    return { reply: "Qual é, então? Mande o banco e o modelo, por exemplo: *é o Inter Black*. Se o que mudou foi a data: *meu cartão fecha dia 3 e vence dia 10*.", changed: false, headline: "" };
  const dito = lerCartaoDito(texto, visualDoCartao(cart).banco.chave);
  if (!dito) return null;
  return mutate((d) => {
    const cartoes = listaCartoes(d.settings);
    const c = cartoes.find((x) => x.id === p.id);
    if (!c) return null;
    const trocouBanco = Boolean(dito.banco && dito.banco !== visualDoCartao(c).banco.chave);
    const banco = dito.banco ?? c.banco ?? visualDoCartao(c).banco.chave;
    const patch: Partial<CartaoConfig> = {
      banco, ...(dito.modelo ? { modelo: dito.modelo } : trocouBanco ? { modelo: undefined } : {}), ...(dito.bandeira ? { bandeira: dito.bandeira } : {}), ...(dito.final ? { final: dito.final } : {}),
      ...(trocouBanco ? { nome: nomeParaCartao(banco, dito.modelo ?? "", cartoes.filter((x) => x.id !== c.id)) } : {}),
    };
    const undo = trocarCartao(d, c.id, patch);
    if (trocouBanco) {
      // as compras que a fatura pôs dizem de que banco são
      for (const b of d.bills.filter((x) => x.noCartao && x.origem === "fatura" && cartaoDaCompra(x, cartoes) === c.id && x.banco !== patch.nome)) undo.push(...ops.updateBill(d, b.id, { banco: bancoPorChave(banco).nome }));
    }
    proximoCartao(d);
    const agora = listaCartoes(d.settings).find((x) => x.id === c.id)!;
    ops.log(d, "app", `Cartão: ${descreverCartao(agora).replace(/\*/g, "")}`, undo);
    const semDesenho = dito.nivel && !dito.modelo ? ` Não tenho o desenho do ${dito.nivel[0].toUpperCase()}${dito.nivel.slice(1)}, então ele aparece como *${visualDoCartao(agora).modelo.nome}*.` : "";
    return { reply: `Pronto: ${descreverCartao(agora)}. É assim que ele aparece no seu Mês.${semDesenho}`, changed: true, headline: "Cartão conferido" };
  });
}

/** "vence dia 10", "fecha dia 3 e vence dia 10", "dia 10": o que faltava na fatura que ficou esperando. */
export function lerVencimentoDito(texto: string): { vencimento: number; fechamento?: number } | null {
  const f = limpar(texto);
  if (f.length > 70) return null;
  const dia = (m: RegExpMatchArray | null) => (m && Number(m[1]) >= 1 && Number(m[1]) <= 31 ? Number(m[1]) : undefined);
  const vence = dia(f.match(/\bvenc\w*\D{0,14}?(\d{1,2})\b/)) ?? dia(f.match(/^(?:todo )?(?:dia )?(\d{1,2})$/));
  const fecha = dia(f.match(/\bfech\w*\D{0,14}?(\d{1,2})\b/));
  if (!vence) return null;
  const resto = f.replace(/\d{1,2}/g, " ").split(" ").filter((p) => p && !MIUDAS.has(p) && !/^(venc\w*|fech\w*|dia|todo|mes|fatura|ela|ele|sempre|cai|nubank|itau|inter|c6|bradesco|santander|caixa|picpay|xp|brasil)$/.test(p));
  return resto.length ? null : { vencimento: vence, ...(fecha ? { fechamento: fecha } : {}) };
}

/** O vencimento que faltava, ou o cartão que a pessoa acabou de cadastrar: põe as compras da fatura que estava esperando. */
export async function responderFaturaPendente(texto: string | null, opts: { source: string; hoje: string }): Promise<RespostaFatura | null> {
  const doc = await readDoc();
  const p = doc.faturaPendente;
  if (!p || !valendo(p.em, PRAZO_PENDENTE)) return null;
  const dias = texto == null ? null : lerVencimentoDito(texto);
  if (texto != null && !dias) return null;
  if (texto == null && !listaCartoes(doc.settings).length) return null;
  return mutate((d) => {
    const pend = d.faturaPendente;
    if (!pend) return null;
    delete d.faturaPendente;
    const faturas = pend.faturas.map((f): FaturaDoClaude => {
      if (!dias) return f;
      const datas = f.linhas.filter((l) => l.data && l.tipo !== "pagamento" && !l.parcelas).map((l) => l.data).sort();
      const ultima = datas[datas.length - 1] ?? opts.hoje;
      // o vencimento é o primeiro dia dito que vem pelo menos uns dias depois da última compra
      let mes = monthKeyOf(ultima);
      while (venceEm(mes, dias) < addDays(ultima, dias.fechamento ? 1 : 4)) mes = addMonths(mes, 1);
      const vencimento = venceEm(mes, dias);
      let fechamento = "";
      if (dias.fechamento) for (let i = 1; i <= 31 && !fechamento; i++) if (parseISO(addDays(vencimento, -i)).d === dias.fechamento) fechamento = addDays(vencimento, -i);
      return { ...f, vencimento, ...(fechamento ? { fechamento } : {}) };
    });
    return aplicarFaturas(d, faturas, { source: opts.source, hoje: opts.hoje });
  });
}

