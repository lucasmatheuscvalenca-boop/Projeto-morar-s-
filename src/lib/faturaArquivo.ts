// Fatura do cartão em arquivo: o CSV que o app do banco exporta (o do Nubank: date,title,amount). Desde 20/12.
// Cada linha vira uma compra no cartão, e todas ficam na fatura do arquivo: é o banco que diz em qual fatura a compra
// está, não o dia em que ela foi feita. O estorno ("Uber -3,92") abate a compra da mesma loja; o pagamento feito depois
// do vencimento da fatura anterior é um adiantamento desta. O total que a pessoa tinha dito ("fatura de janeiro 900")
// sai: agora a fatura é a soma das compras do banco. O que já estava anotado (mesmo valor, até 3 dias de diferença) não
// entra de novo. Antes, o arquivo da fatura passava pelo leitor do extrato da conta, e cada compra do cartão virava
// gasto da conta (contando em dobro com a fatura).
import { addDays, addMonths, dataDoBanco, daysInMonth, isoDate, mesNoAlcance, monthDiff, monthKeyOf, monthName, parseISO, todayISO } from "./dates";
import { avisoDaRegra, regraDaFatura } from "./donoConversa";
import { aindaVem, cartaoDaCompra, cartaoDaPrevisao, chaveFaturaPaga, contaNoMes, faturaDaCompra, faturasDoCartao, listaCartoes, mesDaFatura, type Bill, type CartaoCfg } from "./finance";
import { money, r2 } from "./money";
import { ops, type NewBill } from "./repo";
import { mutate, trimTail, type Doc, type UndoOp } from "./store";
import { bestMatch, fold } from "./text";

export interface CompraFatura {
  data: string;
  descricao: string;
  /** o valor depois dos estornos */
  valor: number;
  /** quanto de estorno foi abatido dela */
  estorno?: number;
  /** "parcela 3 de 10": 3 e 10 (o valor é o da parcela) */
  parcela?: number;
  parcelas?: number;
}
/** Uma linha da fatura: `valor` positivo é compra (ou juros, IOF…); crédito e pagamento também vêm positivos. */
export interface LinhaFatura { tipo: "compra" | "credito" | "pagamento"; data: string; descricao: string; valor: number; parcela?: number; parcelas?: number }
export interface FaturaLida {
  compras: CompraFatura[];
  pagamentos: { data: string; valor: number }[];
  /** estornos sem uma compra da mesma loja para abater (ficam fora) */
  estornosSoltos: { data: string; descricao: string; valor: number }[];
  /** compras devolvidas inteiras: saíram da fatura */
  devolvidas: CompraFatura[];
}

/** Separa as colunas de uma linha de CSV (aspas protegem a vírgula: "- 3,92"). */
function colunas(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (ch === sep && !aspas) {
      out.push(atual.trim());
      atual = "";
    } else atual += ch;
  }
  out.push(atual.trim());
  return out;
}

const COL_DATA = /^(date|data)$/;
const COL_DESC = /^(title|descricao|estabelecimento|lancamento|historico)$/;
const COL_VALOR = /^(amount|valor|valor \(r\$\)|valor em r\$)$/;

function cabecalho(csv: string): { sep: string; data: number; desc: number; valor: number } | null {
  const primeira = csv.replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? "";
  const sep = (primeira.match(/;/g)?.length ?? 0) > (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const cs = colunas(primeira, sep).map((c) => fold(c).trim());
  const data = cs.findIndex((c) => COL_DATA.test(c));
  const desc = cs.findIndex((c) => COL_DESC.test(c));
  const valor = cs.findIndex((c) => COL_VALOR.test(c));
  return data >= 0 && desc >= 0 && valor >= 0 ? { sep, data, desc, valor } : null;
}

/** "- 3,92" → -3.92; "1.234,56" → 1234.56; "8.9" → 8.9. */
export function valorDaFatura(s: string): number | null {
  const t = s.replace(/r\$/i, "").replace(/\s+/g, "");
  if (!/^[-+]?[\d.,]+$/.test(t)) return null;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? r2(n) : null;
}

function dataDaLinha(s: string): string | null {
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/);
  return br && `${br[3].padStart(4, "0")}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
}

const PAGAMENTO = /\b(pagamento (recebido|efetuado|da fatura|de fatura)|pagto fatura|pagamento)\b/;

/**
 * O arquivo é a fatura de um cartão: colunas de data, descrição e valor, e é o formato do cartão (o do Nubank, em inglês)
 * ou tem pagamento da fatura recebido. O extrato da conta (Data, Valor, Identificador, Descrição) não é.
 */
export function pareceFaturaCsv(csv: string): boolean {
  const cab = cabecalho(csv);
  if (!cab) return false;
  const primeira = fold(csv.replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? "");
  if (/identificador/.test(primeira)) return false;
  const formatoCartao = /\btitle\b/.test(primeira) && /\bamount\b/.test(primeira);
  return formatoCartao || /pagamento recebido/.test(fold(csv));
}

/** A chave da loja, para o estorno achar a compra: "Uber - NuPay" e "Uber" são a mesma. */
const loja = (s: string) => fold(s).replace(/\s+-\s+.*$/, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Palavras que não dizem qual é a loja ("Vercel Inc." e "Vercel" são a mesma). */
const SEM_PESO = new Set(["inc", "ltda", "sub", "com", "br", "www", "nupay", "compra", "compras", "pagamento", "loja", "store", "the", "das", "dos", "para", "app"]);
const palavrasDaLoja = (s: string) => fold(nomeDaCompra(s)).replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length >= 3 && !SEM_PESO.has(w));
/** A compra anotada e a do banco falam da mesma loja: "Claude" e "Anthropic* Claude Sub", "Vercel" e "Vercel Inc.". */
export function mesmoNome(anotada: string, doBanco: string): boolean {
  const a = new Set(palavrasDaLoja(anotada));
  return palavrasDaLoja(doBanco).some((w) => a.has(w));
}

/** O nome que aparece no app: sem o "- NuPay" e sem o prefixo da maquininha ("Ifd*", "MP *"). */
export function nomeDaCompra(s: string): string {
  const t = s
    .replace(/\s+-\s+nupay$/i, "")
    .replace(/^(ifd|mp|pg|pag|ec|dl|pp|ebn|htm|mlp|bkp)\s?\*\s?/i, "")
    .replace(/\*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (t || s).slice(0, 60);
}

/** As linhas do CSV da fatura, com a data do jeito que veio. Nulo quando não é fatura. */
function linhasCruas(csv: string): LinhaFatura[] | null {
  const cab = cabecalho(csv);
  return cab && csv.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1).filter((l) => l.trim()).flatMap((l): LinhaFatura[] => {
    const cs = colunas(l, cab.sep);
    const data = dataDaLinha(cs[cab.data] ?? "");
    const valor = valorDaFatura(cs[cab.valor] ?? "");
    const descricao = (cs[cab.desc] ?? "").trim();
    if (!data || valor == null || Math.abs(valor) < 0.005 || !descricao) return [];
    return [{ tipo: valor > 0 ? "compra" : PAGAMENTO.test(fold(descricao)) ? "pagamento" : "credito", data, descricao, valor: Math.abs(valor) }];
  });
}

type ComData = { tipo: string; data?: string; descricao: string; parcelas?: number };
/**
 * Quais datas servem nesta fatura (null: é absurda, porque não existe ou chega tarde demais). Com alguma compra até daqui a 31 dias,
 * serve até um mês depois dela (ou de hoje). Sem nenhuma, é a fatura de um dos próximos meses, e serve até daqui a 12 meses. A parcela
 * não conta para isso: vem com o dia da compra, de meses atrás.
 */
export function datasDaFatura(linhas: ComData[], hoje: string): (x?: string) => string | null {
  const existe = (x?: string) => (x ? dataDoBanco(x, hoje) : null);
  const compras = linhas.filter((l) => l.tipo !== "pagamento" && !l.parcelas && !/\bparcela \d/i.test(l.descricao)).flatMap((l) => existe(l.data) ?? []);
  const perto = compras.filter((x) => x <= addDays(hoje, 31)).sort().at(-1), ate = perto && addDays(perto > hoje ? perto : hoje, 31);
  return (x) => { const t = existe(x); return t && (!ate || t <= ate) ? t : null; };
}
/** Nenhuma compra tem uma data que serve: elas entram na fatura de agora, e a pessoa fica sabendo. */
export function datasErradas(linhas: ComData[], hoje: string): boolean {
  const compras = linhas.filter((l) => l.tipo !== "pagamento" && l.data);
  return compras.length > 0 && !compras.some((l) => dataDoBanco(l.data!, hoje));
}
export const AVISO_DATAS = "As datas desse arquivo vieram erradas. Confira se as compras são mesmo da fatura de agora.";
export const csvComDatasErradas = (csv: string): boolean => datasErradas(linhasCruas(csv) ?? [], todayISO());

/** As linhas do CSV da fatura. Só a data absurda é mexida (também a de mais de 5 anos antes da última compra). Nulo quando não é fatura. */
export function linhasDaFaturaCsv(csv: string): LinhaFatura[] | null {
  const hoje = todayISO(), linhas = linhasCruas(csv);
  if (!linhas) return null;
  const serve = datasDaFatura(linhas, hoje), datas = linhas.flatMap((l) => (l.tipo !== "pagamento" && serve(l.data)) || []).sort(), ultima = datas.at(-1) ?? hoje;
  const certa = (x: string) => { const t = serve(x); return t && t >= String(parseISO(ultima).y - 5) ? t : null; };
  // a compra com a data absurda fica, no começo da fatura. O pagamento fica sem data: é da fatura anterior, e não adianta esta
  const comeco = datas.find((x) => x >= addDays(ultima, -31)) ?? hoje;
  return linhas.map((l) => ({ ...l, data: certa(l.data) ?? (l.tipo === "pagamento" ? "" : comeco) }));
}

/** Lê o CSV da fatura: compras (com os estornos abatidos) e pagamentos. Nulo quando não é fatura. */
export function lerFaturaCsv(csv: string): FaturaLida | null {
  const linhas = linhasDaFaturaCsv(csv);
  return linhas && montarFatura(linhas);
}

/** Junta as linhas: cada estorno abate a compra da mesma loja, e os pagamentos ficam à parte. */
export function montarFatura(linhas: LinhaFatura[]): FaturaLida {
  const compras: (CompraFatura & { loja: string; ordem: number })[] = [];
  const creditos: { data: string; descricao: string; valor: number }[] = [];
  const pagamentos: { data: string; valor: number }[] = [];
  linhas.forEach(({ tipo, data, descricao, valor, parcela, parcelas }, ordem) => {
    if (tipo === "pagamento") pagamentos.push({ data, valor });
    else if (tipo === "credito") creditos.push({ data, descricao, valor });
    else compras.push({ data, descricao, valor, ...(parcela && parcelas ? { parcela, parcelas } : {}), loja: loja(descricao), ordem });
  });
  // o estorno abate a compra da mesma loja: a do mesmo dia, senão a mais perto antes dele, senão qualquer uma (a maior)
  const estornosSoltos: FaturaLida["estornosSoltos"] = [];
  const devolvidas: CompraFatura[] = [];
  for (const c of creditos) {
    const k = loja(c.descricao);
    // o mesmo valor é a compra devolvida inteira: ela sai da fatura (antes ficava, e a fatura vinha maior que a do banco)
    const inteira = compras.filter((p) => p.loja === k && Math.abs(p.valor - c.valor) < 0.005);
    const cand = inteira.length ? inteira : compras.filter((p) => p.loja === k && p.valor - c.valor > 0.004);
    const dist = (p: (typeof compras)[number]) => (p.data === c.data ? 0 : p.data < c.data ? 1 : 2);
    cand.sort((a, b) => dist(a) - dist(b) || (dist(a) === 1 ? b.data.localeCompare(a.data) : 0) || b.valor - a.valor);
    const alvo = cand[0];
    if (!alvo) {
      estornosSoltos.push(c);
      continue;
    }
    if (inteira.length) {
      compras.splice(compras.indexOf(alvo), 1);
      devolvidas.push({ data: alvo.data, descricao: alvo.descricao, valor: alvo.valor, estorno: r2((alvo.estorno ?? 0) + c.valor) });
      continue;
    }
    alvo.valor = r2(alvo.valor - c.valor);
    alvo.estorno = r2((alvo.estorno ?? 0) + c.valor);
  }
  const ordenadas = compras.sort((a, b) => a.data.localeCompare(b.data) || a.ordem - b.ordem).map(({ loja: _l, ordem: _o, ...c }) => c);
  return { compras: ordenadas, pagamentos: pagamentos.sort((a, b) => a.data.localeCompare(b.data)), estornosSoltos, devolvidas };
}

/** A linha que o cadastro do cartão põe com a fatura dita (commands.ts). */
const TOTAL_DO_CADASTRO = "Compras no cartão até agora";
const dataDe = (b: Pick<Bill, "month" | "dia">) => {
  const { y, m } = parseISO(`${b.month}-01`);
  return isoDate(y, m, Math.min(Math.max(1, b.dia ?? 1), daysInMonth(y, m)));
};
const dias = (a: string, b: string) => Math.round(Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);

export interface ResultadoFatura {
  cartao: CartaoCfg;
  /** a fatura (AAAA-MM do vencimento) */
  mes: string;
  vence: string;
  total: number;
  lancadas: CompraFatura[];
  jaEstavam: CompraFatura[];
  /** compras do cartão anotadas nesta fatura que não estão no arquivo */
  soNoApp: { conta: string; valor: number; data: string }[];
  /** anotadas à mão com outro valor (o de cabeça, ou em dólar): ficou a do banco no lugar */
  trocadas: { conta: string; de: number; para: number }[];
  estornos: number;
  estornosSoltos: FaturaLida["estornosSoltos"];
  /** a parte do total impresso que as linhas lidas não explicam */
  outras: number;
  /** as compras que saíram do que ela tinha separado ("a comissão é para a viagem"), uma por linha, ou "" */
  separado: string;
  /** o total que a pessoa tinha dito e saiu */
  informadoAntes: number | null;
  /** adiantado desta fatura (pagamentos depois do vencimento da anterior) */
  adiantado: number;
  /** o que foi pago da fatura anterior (pagamentos até o vencimento dela) */
  pagoAnterior: number;
  /** compras que, pelo dia em que o cartão fecha no app, seriam de outra fatura */
  foraDoFechamento: number;
  /** esta fatura já estava marcada como paga */
  paga: boolean;
  mesAnterior: string;
  anteriorPaga: boolean;
  venceAnterior: string;
  /** o total da fatura anterior no app (0 quando ela não está aqui) */
  totalAnterior: number;
}

/** O que a fatura em PDF diz e o CSV não: de que mês e de que cartão ela é, e o total impresso (faturaLida.ts). */
export interface FaturaConhecida {
  mes: string;
  cartaoId: string;
  /** o total impresso: o que as linhas não explicam entra como "Outras compras no cartão" */
  total?: number;
  /** quanto desta fatura já foi adiantado (os outros pagamentos foram da anterior) */
  adiantado: number;
  /** o que já mudou nesta mesma leva (o cartão cadastrado): um desfazer só */
  undo: UndoOp[];
}

/** O nome da linha com a parte da fatura que não veio compra a compra. */
export const OUTRAS_COMPRAS = "Outras compras no cartão";

/** A parcelada no app: de quantas ela é ao todo e o número da parcela que cai no mês k. */
const serie = (b: Bill, primeira: string, k: string) => ({ total: (b.parcelaDe ?? 1) - 1 + Math.round(b.parcelas ?? 1), numero: (b.parcelaDe ?? 1) + monthDiff(primeira, k) });

/**
 * A parcela 3/10 da fatura do mês `k` já está no app? Diz a compra (e se ela começa depois: a fatura mais nova chegou
 * primeiro, com a 4/10). `usadas`: duas compras iguais são duas.
 */
export function acharParcelada(d: Pick<Doc, "bills">, cartoes: CartaoCfg[], cartaoId: string, k: string, c: CompraFatura, usadas: Set<number>): { b: Bill; antes: boolean } | null {
  const perto = d.bills.flatMap((b) => {
    if (!b.noCartao || usadas.has(b.id) || cartaoDaCompra(b, cartoes) !== cartaoId) return [];
    const n = Math.max(1, Math.round(b.parcelas ?? 1));
    if (n < 2 && !b.parcelaDe) return [];
    const f = faturaDaCompra(b, cartoes);
    if (!f) return [];
    const s = serie(b, f.primeira, k);
    if (s.total !== c.parcelas || Math.abs(b.valor / n - c.valor) > Math.max(1, c.valor * 0.06)) return [];
    // a anotada à mão pode ter começado um mês antes ou depois do que o banco pôs
    const folga = b.origem === "fatura" ? 0 : 1;
    if (Math.abs(s.numero - c.parcela!) > folga || s.numero > s.total) return [];
    return [{ b, antes: s.numero < (b.parcelaDe ?? 1), nome: mesmoNome(b.conta, c.descricao), exata: s.numero === c.parcela }];
  });
  const par = perto.filter((p) => p.nome).sort((x, y) => Number(y.exata) - Number(x.exata))[0] ?? (perto.length === 1 && perto[0].b.origem !== "fatura" ? perto[0] : undefined);
  if (!par) return null;
  usadas.add(par.b.id);
  return { b: par.b, antes: par.antes };
}

/**
 * Põe a fatura lida no app, no cartão (o único, ou o do banco do arquivo). Devolve o resumo e o desfazer.
 * Nulo quando não há cartão cadastrado ou o arquivo não tem compras.
 */
export function aplicarFatura(d: Doc, lida: FaturaLida, source: string, banco = "Nubank", conhecida?: FaturaConhecida, hoje = todayISO()): { r: ResultadoFatura; undo: UndoOp[] } | null {
  const cartoes = listaCartoes(d.settings);
  if (!cartoes.length || (!lida.compras.length && !conhecida?.total)) return null;
  const cart = (conhecida && cartoes.find((c) => c.id === conhecida.cartaoId)) ?? (cartoes.length === 1 ? cartoes[0] : bestMatch(banco, cartoes, (c) => c.nome) ?? cartoes[0]);
  const datas = lida.compras.map((c) => c.data).sort();
  const mes = conhecida?.mes ?? mesDaFatura(datas[datas.length - 1], cart);
  const chave = chaveFaturaPaga(mes, cart.id);
  const venceEm = (k: string) => {
    const { y, m } = parseISO(`${k}-01`);
    return isoDate(y, m, Math.min(cart.vencimento, daysInMonth(y, m)));
  };
  const undo: UndoOp[] = [...(conhecida?.undo ?? [])];
  const doCartao = (b: Bill) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id;
  // o total dito antes: a marca e a linha "Outras compras no cartão" desta fatura, ou a "Compras no cartão até agora" do
  // cadastro do cartão ("meu cartão fecha dia 5, vence dia 12, fatura 900") que caiu nela
  const naFatura = (b: Bill) => (faturasDoCartao([b], cart).has(mes));
  const linhasInformadas = d.bills.filter(
    (b) => doCartao(b) && (b.ajusteFatura === mes || (!b.faturaDoBanco && !b.ajusteFatura && b.conta === TOTAL_DO_CADASTRO && naFatura(b))),
  );
  const informadoAntes = d.faturasInformadas?.[chave]?.valor ?? (linhasInformadas.length ? r2(linhasInformadas.reduce((s, b) => s + b.valor, 0)) : null);
  for (const b of linhasInformadas) undo.push(...ops.deleteBill(d, b.id));
  if (d.faturasInformadas?.[chave]) undo.push(...ops.setFaturaInformada(d, chave, null));
  // as compras desta fatura que já estavam no app
  const ids = new Set((faturasDoCartao(d.bills.filter((b) => doCartao(b) && !b.ajusteFatura), cart).get(mes) ?? []).map((i) => i.billId));
  // e as do mesmo período que, pelo fechamento do app, caíram numa fatura vizinha ainda aberta: o banco diz que são desta
  const semParcela = lida.compras.filter((c) => !c.parcelas).map((c) => c.data).sort();
  const de = addDays((semParcela.length ? semParcela : datas)[0] ?? `${mes}-01`, -3);
  const ate = addDays(datas[datas.length - 1] ?? `${mes}-01`, 3);
  const vizinha = (b: Bill) => {
    if (ids.has(b.id) || b.ajusteFatura || b.faturaDoBanco || !doCartao(b)) return false;
    const x = dataDe(b);
    const f = faturaDaCompra(b, cartoes)?.primeira;
    const k = f ? chaveFaturaPaga(f, cart.id) : null;
    return x >= de && x <= ate && f !== mes && !(k && (d.faturasPagas?.[k] || d.faturasInformadas?.[k]));
  };
  const anotadas = d.bills
    .filter((b) => (ids.has(b.id) || vizinha(b)) && !(b.parcelas && b.parcelas > 1) && !linhasInformadas.includes(b))
    .map((b) => ({ b, data: dataDe(b), usada: false, vizinha: !ids.has(b.id) }));
  const lancadas: CompraFatura[] = [];
  const jaEstavam: CompraFatura[] = [];
  const trocadas: ResultadoFatura["trocadas"] = [];
  // as compras que entram agora, e o separado de que a anotada no lugar delas já era (a parcela do meio é de compra antiga)
  const postas: { id: number; de?: string }[] = [];
  const pos = (antes?: Bill) => postas.push({ id: d.bills[d.bills.length - 1].id, ...(antes?.doDono ? { de: antes.doDono.para } : {}) });
  // primeiro as iguais (mesmo valor), em todas as compras; depois as parecidas, para a parecida não tomar o par de uma igual
  const pares = new Map<CompraFatura, (typeof anotadas)[number]>();
  // a mesma fatura já tinha sido lida como se fosse o extrato da conta (até 23/12 o PDF da fatura não tinha caminho
  // próprio): a compra que entrou como gasto da conta sai, porque agora entra no cartão
  if (conhecida) {
    for (const c of lida.compras) {
      const daConta = d.bills.find((b) => b.origem === "extrato" && !b.noCartao && b.dia != null && b.month === c.data.slice(0, 7) && b.dia === Number(c.data.slice(8, 10)) &&
        Math.abs(b.valor - r2(c.valor + (c.estorno ?? 0))) < 0.01 && mesmoNome(b.conta, c.descricao));
      if (daConta) undo.push(...ops.deleteBill(d, daConta.id));
    }
  }
  // "parcela 3 de 10": a compra que já está em 10x no app; senão entra com as que faltam (a 3 nesta fatura, a 4 na
  // próxima…), no lugar da parcela que a pessoa tenha anotado sozinha
  const usadas = new Set<number>();
  const naSerie = new Map<CompraFatura, { b: Bill; antes: boolean }>();
  for (const c of lida.compras) {
    if (!c.parcelas) continue;
    const ja = acharParcelada(d, cartoes, cart.id, mes, c, usadas);
    if (ja) naSerie.set(c, ja);
  }
  for (const c of lida.compras) {
    if (c.parcelas) continue;
    const par = anotadas
      .filter((a) => !a.usada && Math.abs(a.b.valor - c.valor) < 0.01 && dias(a.data, c.data) <= 3)
      .sort((x, y) => dias(x.data, c.data) - dias(y.data, c.data))[0];
    if (par) {
      par.usada = true;
      pares.set(c, par);
    }
  }
  // a compra devolvida inteira que estava anotada à mão sai do app também
  for (const c of lida.devolvidas) {
    const cheia = c.estorno ?? c.valor;
    const par = anotadas.find((a) => !a.usada && !a.vizinha && Math.abs(a.b.valor - cheia) < 0.01 && dias(a.data, c.data) <= 3 && mesmoNome(a.b.conta, c.descricao));
    if (!par) continue;
    par.usada = true;
    undo.push(...ops.deleteBill(d, par.b.id));
  }
  // "Loja - TV - Parcela 2/10" de uma compra já anotada em 10x: a parcela deste mês já está na fatura (antes entrava de novo)
  const parceladas = d.bills.filter((b) => doCartao(b) && (b.parcelas ?? 1) > 1 && naFatura(b)).map((b) => ({ b, usada: false }));
  const jaParcelada = (c: CompraFatura): boolean => {
    const n = Number(/\bparcela\s+\d{1,2}\s*(?:\/|de)\s*(\d{1,2})\b/.exec(fold(c.descricao))?.[1] ?? 0);
    if (n < 2) return false;
    const perto = parceladas.filter((p) => !p.usada && Math.round(p.b.parcelas!) === n && Math.abs(p.b.valor / n - c.valor) <= Math.max(1, c.valor * 0.06));
    const par = perto.find((p) => mesmoNome(p.b.conta, c.descricao)) ?? (perto.length === 1 ? perto[0] : undefined);
    if (par) par.usada = true;
    return Boolean(par);
  };
  for (const c of lida.compras) {
    if (c.parcelas) {
      const ja = naSerie.get(c);
      if (ja) {
        // a fatura mais nova chegou antes, com a parcela 4: a compra passa a começar nesta, na 3
        if (ja.antes) undo.push(...ops.updateBill(d, ja.b.id, { faturaDoBanco: mes, parcelaDe: c.parcela, parcelas: c.parcelas - c.parcela! + 1, valor: r2(ja.b.valor + c.valor) }));
        jaEstavam.push(c);
        continue;
      }
      const sozinha = anotadas.find((a) => !a.usada && Math.abs(a.b.valor - c.valor) < 0.01 && (dias(a.data, c.data) <= 3 || mesmoNome(a.b.conta, c.descricao)));
      if (sozinha) {
        sozinha.usada = true;
        undo.push(...ops.deleteBill(d, sozinha.b.id));
      }
      undo.push(...ops.addBill(d, { ...compraParcelada(c, c.parcela!, mes, cart, banco), ...(sozinha?.b.categoria ? { categoria: sozinha.b.categoria } : {}) }));
      if (c.parcela === 1 || sozinha?.b.doDono) pos(sozinha?.b);
      (sozinha ? jaEstavam : lancadas).push(c);
      continue;
    }
    if (!pares.has(c) && jaParcelada(c)) {
      jaEstavam.push(c);
      continue;
    }
    const par = pares.get(c);
    if (par) {
      // (o que ela ia comprar e veio no arquivo foi comprado)
      if (par.vizinha || aindaVem(par.b)) undo.push(...ops.updateBill(d, par.b.id, { ...(par.vizinha ? { faturaDoBanco: mes } : {}), ...(aindaVem(par.b) ? { pago: true } : {}) }));
      jaEstavam.push(c);
      continue;
    }
    // anotada à mão com o valor aproximado (de cabeça, ou a compra em dólar antes do câmbio e do IOF): mesmo nome,
    // valor perto e poucos dias de diferença. Fica a do banco, com o valor certo, no lugar da anotada (antes, as duas
    // ficavam e a fatura contava a compra duas vezes).
    const parecida = anotadas
      .filter((a) => !a.usada && mesmoNome(a.b.conta, c.descricao) && Math.abs(a.b.valor - c.valor) <= Math.max(1, c.valor * 0.06) && dias(a.data, c.data) <= 5)
      .sort((x, y) => Math.abs(x.b.valor - c.valor) - Math.abs(y.b.valor - c.valor) || dias(x.data, c.data) - dias(y.data, c.data))[0];
    if (parecida) {
      parecida.usada = true;
      undo.push(...ops.deleteBill(d, parecida.b.id));
      trocadas.push({ conta: parecida.b.conta, de: parecida.b.valor, para: c.valor });
    }
    const { d: dia } = parseISO(c.data);
    undo.push(...ops.addBill(d, {
      month: monthKeyOf(c.data), conta: nomeDaCompra(c.descricao), tipo: "Variável", dia, valor: c.valor, pago: true, noCartao: true,
      forma: "credito", origem: "fatura", banco, faturaDoBanco: mes, ...(cart.id !== "principal" ? { cartaoId: cart.id } : {}),
      ...(parecida?.b.categoria ? { categoria: parecida.b.categoria } : {}),
    }));
    pos(parecida?.b);
    lancadas.push(c);
  }
  const soNoApp = anotadas.filter((a) => !a.usada && !a.vizinha && !aindaVem(a.b)).map((a) => ({ conta: a.b.conta, valor: a.b.valor, data: a.data }));
  ops.ensureMonth(d, mes);
  const somaDaFatura = () => r2((faturasDoCartao(d.bills.filter((b) => doCartao(b) && !aindaVem(b)), cart).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));
  // o que o total impresso tem e as linhas não (uma página que faltou, o que ficou da fatura anterior): uma linha só
  const somaLida = r2(lida.compras.reduce((s, c) => s + c.valor, 0));
  const outras = conhecida?.total ? r2(conhecida.total + conhecida.adiantado - somaLida) : 0;
  if (outras > 1) {
    const { d: dia } = parseISO(datas[datas.length - 1] ?? `${mes}-01`);
    undo.push(...ops.addBill(d, {
      month: monthKeyOf(datas[datas.length - 1] ?? `${mes}-01`), conta: OUTRAS_COMPRAS, tipo: "Variável", dia, valor: outras, pago: true, noCartao: true,
      forma: "credito", categoria: "Fatura do cartão", origem: "fatura", banco, faturaDoBanco: mes, ajusteFatura: mes, ...(cart.id !== "principal" ? { cartaoId: cart.id } : {}),
    }));
  }
  const separado = regraDaFatura(d, hoje, undo, postas);
  const total = somaDaFatura();
  // a conta fixa que prevê a fatura deste cartão ("Fatura Nubank 900") passa a ser a do banco naquele mês: a fatura de
  // verdade chegou, então a previsão não soma mais nada além dela
  for (const r of d.recurring) {
    if (r.parcelas != null || !contaNoMes(r, mes) || Math.abs((r.valoresMes?.[mes] ?? -1) - total) < 0.005) continue;
    const alvo = cartaoDaPrevisao(r.conta, cartoes);
    if (alvo !== cart.id && !(alvo === "*" && cartoes.length === 1)) continue;
    undo.push({ op: "restoreRecurring", row: { ...r, ...(r.valoresMes ? { valoresMes: { ...r.valoresMes } } : {}) } });
    r.valoresMes = { ...r.valoresMes, [mes]: total };
  }
  // pagamentos: até o vencimento da fatura anterior, foram dela (até cobrir o total dela, quando o app sabe); o resto
  // adianta esta. O arquivo do banco traz os dois juntos (o pagamento da fatura que fechou entra na que está aberta).
  const mesAnterior = addMonths(mes, -1);
  const venceAnterior = venceEm(mesAnterior);
  const chaveAnterior = chaveFaturaPaga(mesAnterior, cart.id);
  const totalAnterior =
    d.faturasInformadas?.[chaveAnterior]?.valor ?? r2((faturasDoCartao(d.bills.filter(doCartao), cart).get(mesAnterior) ?? []).reduce((s, i) => s + i.valor, 0));
  let faltaAnterior = totalAnterior > 0.004 ? totalAnterior : Infinity;
  let adiantado = conhecida?.adiantado ?? 0;
  let pagoAnterior = conhecida ? r2(lida.pagamentos.reduce((s, p) => s + p.valor, 0) - adiantado) : 0;
  if (!conhecida) for (const p of lida.pagamentos) {
    if (p.data <= venceAnterior && faltaAnterior > 0.5) {
      pagoAnterior += p.valor;
      faltaAnterior -= p.valor;
    } else adiantado += p.valor;
  }
  adiantado = r2(adiantado);
  pagoAnterior = r2(pagoAnterior);
  if (adiantado > 0.004 && !d.faturasPagas?.[chave] && adiantado > (d.faturasParciais?.[chave] ?? 0) + 0.004) {
    undo.push(...ops.setFaturaParcial(d, chave, Math.min(adiantado, total)));
  }
  const foraDoFechamento = conhecida ? 0 : lida.compras.filter((c) => mesDaFatura(c.data, cart) !== mes).length;
  if (undo.length) ops.log(d, source, `Fatura de ${mes} do arquivo do banco: ${lancadas.length} ${lancadas.length === 1 ? "compra" : "compras"}`, undo);
  return {
    r: {
      cartao: cart, mes, vence: venceEm(mes), total, lancadas, jaEstavam, soNoApp, trocadas, separado,
      estornos: r2([...lida.compras, ...lida.devolvidas].reduce((s, c) => s + (c.estorno ?? 0), 0)), estornosSoltos: lida.estornosSoltos,
      outras: outras > 1 ? outras : 0,
      informadoAntes, adiantado: d.faturasPagas?.[chave] ? 0 : Math.max(adiantado, d.faturasParciais?.[chave] ?? 0), pagoAnterior, foraDoFechamento,
      paga: Boolean(d.faturasPagas?.[chave]), mesAnterior, anteriorPaga: Boolean(d.faturasPagas?.[chaveAnterior]), venceAnterior, totalAnterior,
    },
    undo,
  };
}

/** A compra parcelada a partir da parcela `de`, na fatura do mês `mes`: o valor é o das parcelas que faltam. */
export function compraParcelada(c: CompraFatura, de: number, mes: string, cart: CartaoCfg, banco?: string): NewBill {
  const n = c.parcelas! - de + 1;
  // o banco às vezes imprime o dia da compra, de meses atrás: aqui ela fica no começo desta fatura
  const comeco = inicioDaFatura(mes, cart);
  const data = c.data && c.data >= addMonths(mes, -2) ? c.data : comeco;
  return {
    month: monthKeyOf(data), conta: nomeDaCompra(c.descricao), tipo: "Variável", dia: parseISO(data).d, valor: r2(c.valor * n), pago: true, noCartao: true,
    forma: "credito", origem: "fatura", faturaDoBanco: mes, parcelas: n, parcelaDe: de, ...(banco ? { banco } : {}), ...(cart.id !== "principal" ? { cartaoId: cart.id } : {}),
  };
}

/** O dia, para as mensagens. */
export const ddmmFatura = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** O primeiro dia possível de uma fatura (para avisar quando o fechamento do app não bate com o do banco). */
export const inicioDaFatura = (mes: string, cart: Pick<CartaoCfg, "fechamento" | "vencimento">) => {
  let x = `${addMonths(mes, -2)}-01`;
  for (let i = 0; i < 100 && mesDaFatura(x, cart) !== mes; i++) x = addDays(x, 1);
  return x;
};

const nomeMes = (k: string) => monthName(k).toLowerCase();
const nCompras = (n: number) => `${n} ${n === 1 ? "compra" : "compras"}`;

/** A resposta da conversa, em português simples. */
export function respostaDaFatura(r: ResultadoFatura): string {
  const nome = r.cartao.nome && r.cartao.nome !== "Cartão" ? `Fatura ${r.cartao.nome}` : "Fatura do cartão";
  const n = r.lancadas.length + r.jaEstavam.length;
  const linhas = [`${nome} de *${nomeMes(r.mes)}*: *${money(r.total)}*, vence ${ddmmFatura(r.vence)}. Agora ela mostra as compras, uma a uma.`];
  if (!r.lancadas.length) linhas.push(`As ${nCompras(n)} do arquivo já estavam no app: não mudei nada nas compras.`);
  else if (r.jaEstavam.length) linhas.push(`Pus ${nCompras(r.lancadas.length)} do arquivo do banco. ${r.jaEstavam.length === 1 ? "Uma já estava anotada" : `${r.jaEstavam.length} já estavam anotadas`} e não entrou de novo.`);
  else linhas.push(`Pus as ${nCompras(r.lancadas.length)} do arquivo do banco.`);
  if (r.informadoAntes != null) linhas.push(`Tirei o total que você tinha dito (${money(r.informadoAntes)}): a fatura agora é a soma das compras.`);
  if (r.estornos > 0.004) linhas.push(`Os estornos (${money(r.estornos)}) já estão descontados das compras.`);
  if (r.estornosSoltos.length) {
    const soma = r2(r.estornosSoltos.reduce((s, e) => s + e.valor, 0));
    linhas.push(`${r.estornosSoltos.length === 1 ? `Um crédito de ${money(soma)} (${nomeDaCompra(r.estornosSoltos[0].descricao)}) não tinha` : `${r.estornosSoltos.length} créditos (${money(soma)}) não tinham`} compra para descontar: ficou fora.`);
  }
  if (r.paga) linhas.push("Ela já está marcada como paga.");
  else if (r.adiantado > 0.004) linhas.push(`Você já adiantou *${money(r.adiantado)}* dela: faltam *${money(Math.max(0, r2(r.total - r.adiantado)))}*.`);
  if (r.pagoAnterior > 0.004) {
    const ant = `Os pagamentos até ${ddmmFatura(r.venceAnterior)} (${money(r.pagoAnterior)}) foram da fatura de ${nomeMes(r.mesAnterior)}`;
    linhas.push(
      r.anteriorPaga ? `${ant}, que já está paga aqui.`
      : r.totalAnterior > 0.004 ? `${ant}. Ela ainda está como a pagar aqui: se pagou toda, mande *paguei a fatura de ${nomeMes(r.mesAnterior)}*.`
      : `${ant}.`,
    );
  }
  if (r.trocadas.length) {
    const quais = r.trocadas.slice(0, 4).map((x) => `*${x.conta}* (era ${money(x.de)}, no banco ${money(x.para)})`).join(", ");
    const mais = r.trocadas.length > 4 ? ` e mais ${r.trocadas.length - 4}` : "";
    linhas.push(`${r.trocadas.length === 1 ? "Uma compra que você anotou com outro valor ficou" : "Compras que você anotou com outro valor ficaram"} com o valor do banco: ${quais}${mais}.`);
  }
  if (r.separado) linhas.push(avisoDaRegra(r.separado));
  if (r.soNoApp.length) {
    const quais = r.soNoApp.slice(0, 4).map((x) => `*${x.conta}* (${money(x.valor)}, ${ddmmFatura(x.data)})`).join(", ");
    const mais = r.soNoApp.length > 4 ? ` e mais ${r.soNoApp.length - 4}` : "";
    linhas.push(`No app, mas não no arquivo: ${quais}${mais}. Se foi no débito ou no Pix, mude a forma; se não existiu, apague.`);
  }
  if (r.foraDoFechamento) linhas.push(`${r.foraDoFechamento === 1 ? "Uma compra" : `${r.foraDoFechamento} compras`}, pelo dia em que o cartão fecha aqui (dia ${r.cartao.fechamento}), ${r.foraDoFechamento === 1 ? "seria" : "seriam"} de outra fatura. Deixei na de ${nomeMes(r.mes)}, como o banco. Se o seu cartão fecha em outro dia, mande *meu cartão fecha dia X e vence dia Y*.`);
  linhas.push("Se algo não ficou certo, mande *desfazer*.");
  return linhas.join("\n");
}

/**
 * O arquivo da fatura mandado na conversa do app: põe as compras e responde (a mensagem e a resposta ficam na conversa).
 */
export async function importarFaturaArquivo(csv: string, opts: { source: "app" | "whatsapp"; rotulo: string }): Promise<string> {
  const lida = lerFaturaCsv(csv);
  // (as compras vêm em ordem)
  const ultimo = monthKeyOf(lida?.compras.at(-1)?.data ?? todayISO());
  return mutate((d) => {
    let reply: string;
    if (!lida || !lida.compras.length) reply = "Não achei compras nesse arquivo da fatura. Ele precisa ter as colunas de data, descrição e valor (o CSV que o app do banco manda).";
    else if (!listaCartoes(d.settings).length)
      reply = "Para montar a fatura compra a compra, preciso do seu cartão aqui. Mande, com as datas do app do banco: *meu cartão fecha dia 25 e vence dia 1*. Depois mande a fatura de novo.";
    // a fatura toda de um ano em que o app não abre mês: a mesma resposta da fatura em PDF
    else if (!mesNoAlcance(ultimo)) reply = `Li a fatura de *${nomeMes(ultimo)}* (${money(lida.compras.reduce((s, c) => s + c.valor, 0))}). Ela é de antes de você começar aqui, então não pus as compras no seu mês.`;
    else {
      const res = aplicarFatura(d, lida, opts.source);
      reply = res ? respostaDaFatura(res.r) + (csvComDatasErradas(csv) ? `\n\n${AVISO_DATAS}` : "") : "Não consegui ler as compras desse arquivo. Mande de novo, por favor.";
    }
    const agora = new Date().toISOString();
    d.conversa = trimTail([...d.conversa, { de: "voce", texto: opts.rotulo.slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
    return reply;
  });
}
