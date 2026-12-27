// O cadastro de um cartão (pelo app): o banco, o modelo, a bandeira, o final e as datas da fatura. O primeiro cartão
// de quem não tem nenhum vira o principal; tirar o principal passa o próximo para o lugar dele.
// Tirar um cartão apaga as compras dele. Se ainda há fatura a pagar, a pessoa escolhe: apagar mesmo assim ou manter
// essa fatura como uma conta do mês até pagar.
import { BANCOS_CARTAO, REDES, bancoPorChave, nomeParaCartao } from "./cartoesVisual";
import { monthKeyOf } from "./dates";
import { cartaoDaCompra, chaveFaturaPaga, faturasDoCartao, listaCartoes, type CartaoConfig } from "./finance";
import { parseValor, parseValorCampo, valorCabe } from "./money";
import { nextId, type Doc } from "./store";

export interface CamposCartao {
  /** "principal", o id de um dos outros ou "novo" */
  id: string;
  desligar: boolean;
  /** tirando o cartão com fatura a pagar: "manter" deixa essa fatura como conta do mês; senão as compras só saem */
  compras?: "apagar" | "manter";
  fechamento: number;
  vencimento: number;
  limite: number | null;
  /** veio o banco no formulário (o cadastro novo): o banco, o modelo, a bandeira e o final trocam juntos */
  temVisual: boolean;
  banco?: string;
  modelo?: string;
  bandeira?: string;
  final?: string;
  nome: string;
}

/** Lê o formulário (`campo(nome)` devolve o valor, ou null se não veio). */
export function camposDoCartao(campo: (k: string) => string | null): CamposCartao | { erro: string } {
  const txt = (k: string) => (campo(k) ?? "").trim();
  const id = txt("id") || "principal";
  const desligar = txt("desligar") === "1";
  const fechamento = parseInt(txt("fechamento"), 10);
  const vencimento = parseInt(txt("vencimento"), 10);
  const dia = (n: number) => Number.isInteger(n) && n >= 1 && n <= 31;
  if (!desligar && !(dia(fechamento) && dia(vencimento))) return { erro: "Coloque os dias de fechar e de vencer, de 1 a 31." };
  if (!valorCabe(parseValor(txt("limite")) ?? 0)) return { erro: "Confira o limite do cartão: o número ficou grande demais." };
  const limite = parseValorCampo(campo("limite"));
  const chave = txt("banco");
  const banco = BANCOS_CARTAO.some((b) => b.chave === chave) ? chave : undefined;
  const modelo = banco ? bancoPorChave(banco).modelos.find((x) => x.nome === txt("modelo"))?.nome : undefined;
  const rede = txt("bandeira");
  const fin = txt("final").replace(/\D/g, "");
  return {
    id, desligar, fechamento, vencimento,
    ...(desligar ? { compras: txt("compras") === "manter" ? ("manter" as const) : ("apagar" as const) } : {}),
    limite: limite != null && limite > 0 ? Math.round(limite * 100) / 100 : null,
    temVisual: campo("banco") != null,
    ...(banco ? { banco } : {}),
    ...(modelo ? { modelo } : {}),
    ...((REDES as readonly string[]).includes(rede) ? { bandeira: rede } : {}),
    ...(/^\d{4}$/.test(fin) ? { final: fin } : {}),
    nome: txt("nome").replace(/[<>*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 30),
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface FaturaAPagar {
  /** o mês em que a fatura vence (AAAA-MM) */
  mes: string;
  valor: number;
  /** a parte já paga ("paguei 300 da fatura") */
  pago: number;
}

/** O que sai junto com o cartão: quantas compras e as faturas a pagar (do mês de hoje em diante, sem as já pagas). */
export function oQueSaiComOCartao(d: Pick<Doc, "settings" | "bills" | "regrasCategoria" | "faturasPagas" | "faturasParciais">, id: string, hoje: string) {
  const cartoes = listaCartoes(d.settings);
  const cart = cartoes.find((c) => c.id === id);
  if (!cart) return null;
  const compras = d.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === id);
  const mesHoje = monthKeyOf(hoje);
  const faturas: FaturaAPagar[] = [];
  for (const [mes, itens] of [...faturasDoCartao(compras, cart, d.regrasCategoria)].sort(([a], [b]) => a.localeCompare(b))) {
    if (mes < mesHoje) continue;
    const valor = r2(itens.reduce((t, i) => t + i.valor, 0));
    const chave = chaveFaturaPaga(mes, id);
    const parcial = d.faturasParciais?.[chave] ?? 0;
    if (valor <= 0.004 || d.faturasPagas?.[chave] || parcial >= valor - 0.005) continue;
    faturas.push({ mes, valor, pago: r2(Math.max(0, parcial)) });
  }
  return { nome: cart.nome, vencimento: cart.vencimento, compras: compras.map((b) => b.id), faturas, aPagar: r2(faturas.reduce((t, f) => t + f.valor - f.pago, 0)) };
}

/** Apaga as compras do cartão; com "manter", cada fatura a pagar fica como uma conta do mês em que vence. */
function apagarComprasDoCartao(d: Doc, id: string, hoje: string, manter: boolean) {
  const sai = oQueSaiComOCartao(d, id, hoje);
  if (!sai) return;
  const ids = new Set(sai.compras);
  d.bills = d.bills.filter((b) => !ids.has(b.id));
  if (d.perguntaCartao && d.perguntaCartao.ids.some((x) => ids.has(x))) delete d.perguntaCartao;
  if (!manter) return;
  const agora = new Date().toISOString();
  const conta = (mes: string, nome: string, valor: number, pago: boolean) =>
    d.bills.push({ id: nextId(d, "bill"), month: mes, conta: nome, tipo: "Fixa", dia: sai.vencimento, valor, pago, noCartao: false, origem: "app", createdAt: agora, categoria: "Fatura do cartão" });
  for (const f of sai.faturas) {
    conta(f.mes, `Fatura ${sai.nome}`, r2(f.valor - f.pago), false);
    // a parte já paga continua paga (não volta para o dinheiro do mês)
    if (f.pago > 0.004) conta(f.mes, `Fatura ${sai.nome} (parte paga)`, f.pago, true);
  }
}

/** O cartão `id` virou o principal: as faturas pagas, pagas em parte e informadas dele vão para a chave do principal. */
function trocarChaveDoCartao(d: Doc, id: string) {
  const troca = (r: Record<string, unknown> | undefined) => {
    if (!r) return;
    for (const k of Object.keys(r)) if (!k.includes(":")) delete r[k];
    for (const k of Object.keys(r)) {
      if (!k.endsWith(`:${id}`)) continue;
      r[k.slice(0, -(id.length + 1))] = r[k];
      delete r[k];
    }
  };
  troca(d.faturasPagas);
  troca(d.faturasParciais);
  troca(d.faturasInformadas);
  // e os pagamentos que as faturas dele mostraram (os do principal de antes saem com ele)
  if (d.pagamentosFatura) d.pagamentosFatura = d.pagamentosFatura.filter((p) => p.cartao !== "principal").map((p) => (p.cartao === id ? { ...p, cartao: "principal" } : p));
}

function semVisual<T extends Partial<CartaoConfig>>(c: T): T {
  const x = { ...c };
  delete x.banco;
  delete x.modelo;
  delete x.bandeira;
  delete x.final;
  return x;
}

export function salvarCartaoNoDoc(d: Doc, c: CamposCartao, hoje: string): { id: string } | { tirado: true } {
  const lista = d.settings.cartoes ?? [];
  const temPrincipal = Boolean(d.settings.cartao?.fechamento && d.settings.cartao?.vencimento);
  // o primeiro cartão de quem não tem nenhum: vira o principal
  const id = c.id === "novo" && !temPrincipal ? "principal" : c.id;
  const ok = (n: number) => Math.min(31, Math.max(1, n));
  const visual = { ...(c.banco ? { banco: c.banco } : {}), ...(c.modelo ? { modelo: c.modelo } : {}), ...(c.bandeira ? { bandeira: c.bandeira } : {}), ...(c.final ? { final: c.final } : {}) };
  const outros = [...(id !== "principal" && temPrincipal ? [{ nome: d.settings.cartao!.nome?.trim() || "Cartão" }] : []), ...lista.filter((x) => x.id !== id)];
  const antes = id === "principal" ? d.settings.cartao : lista.find((x) => x.id === id);
  // sem nome escrito: o do banco (com o modelo se já tem outro desse banco); editando sem trocar o banco, fica o de antes
  const nomeAntes = antes?.nome?.trim() || "";
  const bancoMudou = c.temVisual && c.banco && c.banco !== antes?.banco;
  const nome = c.nome || (c.banco && (bancoMudou || !nomeAntes) ? nomeParaCartao(c.banco, c.modelo ?? "", outros) : nomeAntes);
  const base = { fechamento: ok(c.fechamento), vencimento: ok(c.vencimento), limite: c.limite };

  if (id === "principal") {
    if (c.desligar) {
      // sai o principal com as compras dele; o primeiro dos outros passa a ser o principal (com as compras dele)
      if (temPrincipal) apagarComprasDoCartao(d, "principal", hoje, c.compras === "manter");
      const [prox, ...resto] = lista;
      if (prox) {
        for (const b of d.bills) if (b.cartaoId === prox.id) b.cartaoId = null;
        trocarChaveDoCartao(d, prox.id);
        const { id: _x, ...dados } = prox;
        void _x;
        d.settings.cartao = dados;
        d.settings.cartoes = resto;
      } else {
        d.settings.cartao = null;
        // as marcas de fatura paga dele não podem valer para o próximo cartão que virar o principal
        for (const r of [d.faturasPagas, d.faturasParciais, d.faturasInformadas]) if (r) for (const k of Object.keys(r)) if (!k.includes(":")) delete r[k];
      }
      return { tirado: true };
    }
    const atual = d.settings.cartao && temPrincipal ? d.settings.cartao : null;
    d.settings.cartao = { ...(atual ? (c.temVisual ? semVisual(atual) : atual) : {}), ...base, desde: atual?.desde ?? hoje, ...(nome ? { nome } : {}), ...visual };
    delete d.semCartao;
    return { id: "principal" };
  }
  if (c.desligar) {
    if (!lista.some((x) => x.id === id)) return { tirado: true };
    apagarComprasDoCartao(d, id, hoje, c.compras === "manter");
    d.settings.cartoes = lista.filter((x) => x.id !== id);
    for (const b of d.bills) if (b.cartaoId === id) b.cartaoId = null;
    for (const r of [d.faturasPagas, d.faturasParciais, d.faturasInformadas]) if (r) for (const k of Object.keys(r)) if (k.endsWith(`:${id}`)) delete r[k];
    return { tirado: true };
  }
  const atual = lista.find((x) => x.id === id);
  if (atual) {
    d.settings.cartoes = lista.map((x) => (x === atual ? { ...(c.temVisual ? semVisual(atual) : atual), ...base, nome: nome || "Cartão", ...visual } : x));
    return { id };
  }
  // dois cartões cadastrados no mesmo instante (as faturas de um arquivo só) não podem ter o mesmo id
  let idNovo = `c${Date.now().toString(36)}`;
  while (lista.some((x) => x.id === idNovo)) idNovo += "a";
  const novo = { ...base, nome: nome || "Cartão", ...visual, id: idNovo, desde: hoje };
  d.settings.cartoes = [...lista, novo];
  delete d.semCartao;
  return { id: novo.id };
}
