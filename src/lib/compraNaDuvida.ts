// "sofá de 2.890, dá?", "pneu novo, 180. posso?", "geladeira nova, 3.500?": a pessoa ainda não comprou, está perguntando.
// Até 22/12 isso era anotado como gasto. O nome e o valor saem do mesmo leitor dos lançamentos.
import { numerosDaPergunta, parseMessage } from "./parser";
import { naoECompra, porMesDito } from "./coordenadorPedido";
import { fold } from "./text";

/** O fim que faz a pergunta: "…, dá?", "… posso?", "… cabe esse mês?" */
const RABO = /(?:^|[\s,.;:–—-]+)(?:sera que |nao sei se |sei la se |vc acha que |voce acha que |acha que )?(?:da|daria|posso|pode|podemos|cabe|caberia|rola|compro|levo|consigo|encaro)(?:\s+(?:pra|para)\s+(?:mim|comprar|levar|pagar|encarar|gastar))?(?:\s+(?:hoje|agora|ou nao|ne|(?:n?esse|n?este|no) mes))*\s*[?!.\s]*$/;
/** Já aconteceu (ou é conta que chegou): segue o caminho de anotar, mesmo com a interrogação. */
const JA_FOI = /\b(?:gastei|gastou|gastamos|paguei|pagou|pagamos|comprei|comprou|compramos|recebi|recebeu|ganhei|guardei|anotei|anotou|anota|anote|foi|ficou|deu|custou|saiu|veio|caiu|entrou|vendi|devo|deve|vence|venceu|falta|faltam|fatura|boleto|saldo|divida|dividas|emprestimo|emprestimos|devendo|juros)\b/;
/** No caixa: "mercado deu 187, dá?" o total saiu, mas ainda não foi pago. */
const TOTAL_SAIU = /\b(?:deu|ficou|saiu)\b/;
const PERGUNTA_OUTRA = /^(?:quanto|quanta|quantos|quantas|quem|qual|quais|onde|quando|por ?que|como|cade|o que|sera que (?:eu )?(?:gastei|paguei))\b/;

export interface CompraNaDuvida {
  tipo: "comprar";
  preco: number;
  descricao: string;
  vezes: number | null;
  /** o valor é de todo mês (parcela, curso, plano) */
  mensal?: true;
}

/** "Esse tênis tá", "Tem um tênis", "Achei uma bolsa por": na resposta vai só "Tênis", "Bolsa". */
function soACoisa(nome: string): string {
  const f = fold(nome);
  if (f.length !== nome.length) return nome;
  const rodeio = f.match(/^(?:.*?\b(?:comprar|pegar|levar|trocar de|financiar|vale a pena)\s+)/)?.[0].length ?? 0;
  if (rodeio && nome.length - rodeio >= 2) return soACoisa(nome.slice(rodeio));
  const a = f.match(/^(?:(?:tem|achei|vi|olha|queria|quero|to querendo|estou querendo)\s+)?(?:(?:um|uma|uns|umas|o|a|esse|essa|este|esta|aquele|aquela)\s+)?/)![0].length;
  const z = f.slice(a).match(/\s+(?:ta|esta|custa|sai|por|a|de|e)$/);
  const so = nome.slice(a, z ? a + z.index! : undefined).trim();
  return so.length < 2 ? nome : so[0].toUpperCase() + so.slice(1);
}

/** `contas`: os nomes das contas do mês. "aluguel 1300?" fala da conta, não de uma compra. */
export function lerCompraNaDuvida(texto: string, hoje: string, contas: string[] = []): CompraNaDuvida | null {
  // no áudio o preço vem falado: "um tênis de trezentos reais. Dá pra gastar?" (até 22/12 virava gasto)
  const falado = (texto ?? "").trim();
  const t = falado.length > 140 || /\d/.test(falado) ? falado : numerosDaPergunta(falado);
  if (!t || t.length > 140 || /\n/.test(t) || !/\d/.test(t)) return null;
  const f = fold(t);
  if (f.length !== t.length || PERGUNTA_OUTRA.test(f)) return null;
  const rabo = f.match(RABO);
  const noCaixa = !!rabo && TOTAL_SAIU.test(f);
  if (JA_FOI.test(noCaixa ? f.replace(TOTAL_SAIU, " ") : f)) return null;
  // "me empresta 100?", "coloco no cdb?", "o dentista cobrou 800, é caro?": pergunta de outra coisa
  if (naoECompra(f) || /\bqual\b/.test(f)) return null;
  const interroga = /\?[\s!.?]*$/.test(f);
  // sem a interrogação, só com a pergunta separada: "sofá 2.890, dá"
  if (!interroga && !(rabo && /^\s*[,.;:–—-]/.test(rabo[0]))) return null;
  const base = (rabo ? t.slice(0, rabo.index) : t).replace(/[\s?!.,;:–—-]+$/, "").trim();
  if (!/\d/.test(base)) return null;
  const itens = parseMessage(base, hoje);
  if (itens.length !== 1) return null;
  const i = itens[0];
  const mes = porMesDito(f);
  if (mes && "valor" in i && (i.kind === "gasto" || i.kind === "contaFixa" || i.kind === "gastoPrevisto")) {
    const nome = soACoisa(i.kind === "contaFixa" ? i.conta : i.descricao).replace(/\s+(?:(?:de|por|em|a|na|sao|são)\s*)+(?:parcelas?|presta\S+|mensalidades?)?$/i, "");
    return { tipo: "comprar", preco: mes.valor ?? i.valor, descricao: /^(?:gasto|parcela|prestac\w+)$/i.test(fold(nome)) ? "" : nome, vezes: mes.vezes, mensal: true };
  }
  if (i.kind === "contaFixa") return i.parcelas && i.parcelas > 1 ? { tipo: "comprar", preco: Math.round(i.valor * i.parcelas * 100) / 100, descricao: i.conta, vezes: i.parcelas } : null;
  if (i.kind !== "gasto" && i.kind !== "gastoPrevisto") return null;
  const nome = fold(i.descricao);
  if ((!rabo || noCaixa) && contas.some((c) => fold(c) === nome)) return null;
  return { tipo: "comprar", preco: i.valor, descricao: nome === "gasto" ? "" : soACoisa(i.descricao), vezes: i.kind === "gasto" ? i.parcelas ?? null : null };
}

/** "Meu banqueiro, padaria 14", "banqueiro, dá pra gastar?": chamar pelo nome não faz parte do pedido. */
export function semChamar(texto: string): string {
  // só em mensagem curta de uma linha (texto enorme cheio de espaços travava a leitura)
  if (texto.length > 300 || /\n/.test(texto.trim())) return texto;
  const f = fold(texto);
  if (f.length !== texto.length) return texto;
  let ini = 0;
  let fim = texto.length;
  // "meu banqueiro 29,90" e "meu banqueiro, assinatura 29,90" podem ser o que se paga pelo app: ficam como vieram
  const a = f.match(/^\s*(?:(?:o|ei|ou|fala|diz(?: ai)?)[\s,]+)?(?:meu\s+)?banqueiro\s*[,:!.?]*\s+(?=[a-z])(?!assinatura|mensalidade|anuidade|plano|premium)/);
  if (a) ini = a[0].length;
  const z = f.slice(ini).match(/\s*,\s*(?:meu\s+)?banqueiro\s*(?=[?!.\s]*$)/);
  if (!z || z.index == null || z.index < 2) return texto.slice(ini);
  fim = ini + z.index;
  return texto.slice(ini, fim) + texto.slice(fim + z[0].length);
}
