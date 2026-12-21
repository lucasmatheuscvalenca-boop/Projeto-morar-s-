// O cadastro de um cartão (pelo app): o banco, o modelo, a bandeira, o final e as datas da fatura. O primeiro cartão
// de quem não tem nenhum vira o principal; tirar o principal passa o próximo para o lugar dele, com as compras.
import { BANCOS_CARTAO, REDES, bancoPorChave, nomeParaCartao } from "./cartoesVisual";
import type { CartaoConfig } from "./finance";
import { parseValorCampo } from "./money";
import type { Doc } from "./store";

export interface CamposCartao {
  /** "principal", o id de um dos outros ou "novo" */
  id: string;
  desligar: boolean;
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
  const limite = parseValorCampo(campo("limite"));
  const chave = txt("banco");
  const banco = BANCOS_CARTAO.some((b) => b.chave === chave) ? chave : undefined;
  const modelo = banco ? bancoPorChave(banco).modelos.find((x) => x.nome === txt("modelo"))?.nome : undefined;
  const rede = txt("bandeira");
  const fin = txt("final").replace(/\D/g, "");
  return {
    id, desligar, fechamento, vencimento,
    limite: limite != null && limite > 0 ? Math.round(limite * 100) / 100 : null,
    temVisual: campo("banco") != null,
    ...(banco ? { banco } : {}),
    ...(modelo ? { modelo } : {}),
    ...((REDES as readonly string[]).includes(rede) ? { bandeira: rede } : {}),
    ...(/^\d{4}$/.test(fin) ? { final: fin } : {}),
    nome: txt("nome").replace(/[<>*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 30),
  };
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
      // sai o principal: o primeiro dos outros passa a ser o principal (as compras dos dois ficam nele)
      const [prox, ...resto] = lista;
      if (prox) {
        for (const b of d.bills) if (b.cartaoId === prox.id) b.cartaoId = null;
        trocarChaveDoCartao(d, prox.id);
        const { id: _x, ...dados } = prox;
        void _x;
        d.settings.cartao = dados;
        d.settings.cartoes = resto;
      } else d.settings.cartao = null;
      return { tirado: true };
    }
    const atual = d.settings.cartao && temPrincipal ? d.settings.cartao : null;
    d.settings.cartao = { ...(atual ? (c.temVisual ? semVisual(atual) : atual) : {}), ...base, desde: atual?.desde ?? hoje, ...(nome ? { nome } : {}), ...visual };
    delete d.semCartao;
    return { id: "principal" };
  }
  if (c.desligar) {
    d.settings.cartoes = lista.filter((x) => x.id !== id);
    // as compras desse cartão passam para o principal
    for (const b of d.bills) if (b.cartaoId === id) b.cartaoId = null;
    for (const r of [d.faturasPagas, d.faturasParciais, d.faturasInformadas]) if (r) for (const k of Object.keys(r)) if (k.endsWith(`:${id}`)) delete r[k];
    return { tirado: true };
  }
  const atual = lista.find((x) => x.id === id);
  if (atual) {
    d.settings.cartoes = lista.map((x) => (x === atual ? { ...(c.temVisual ? semVisual(atual) : atual), ...base, nome: nome || "Cartão", ...visual } : x));
    return { id };
  }
  const novo = { ...base, nome: nome || "Cartão", ...visual, id: `c${Date.now().toString(36)}`, desde: hoje };
  d.settings.cartoes = [...lista, novo];
  delete d.semCartao;
  return { id: novo.id };
}
