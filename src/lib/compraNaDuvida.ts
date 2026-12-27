// "sofá de 2.890, dá?", "pneu novo, 180. posso?", "geladeira nova, 3.500?": a pessoa ainda não comprou, está perguntando.
// Até 22/12 isso era anotado como gasto. O nome e o valor saem do mesmo leitor dos lançamentos.
import { numerosDaPergunta, parseMessage } from "./parser";
import { lerPerguntaConsultor } from "./consultorPedido";
import { naoECompra, porMesDito } from "./coordenadorPedido";
import { nomeDaCompra } from "./frasesDoDia";
import { pedePix } from "./naoFaz";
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
  /** o parcelado da loja, quando sai mais caro que o preço */
  oferta?: { n: number; parcela: number };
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

/**
 * "pd compra um tenis de 300", "da p compra", "rola comprar", "mae pd compra", "n consigo compra": é o "posso comprar?" escrito no
 * celular. Sem isto, a leitura do app anotava um gasto de R$ 300 chamado "Pd um tenis". Devolve a frase por extenso, ou
 * null se já está assim (ou não é isso).
 */
const PODE_COMPRAR = /(^|[,.;!?\n]\s*|\s(?:e|mas)\s+)((?:(?:oi+|ola|opa|ei|olha|entao|e ai|bom dia|boa tarde|boa noite|banqueiro|mano|cara|ai|hj|hoje)[ ,!.]+)*(?:(?:sera|(?:vc|voce|ce) acha|me diz|diz) (?:que|q|se) )?(?:(?!(?:qu|onde|como)[a-z]* )[a-z]{2,12},? )?(?:eu |a gente |nao |n )*(?:pd[os]?|pode(?:mos|ria)?|podia|posso|poso|da (?:p|pr[ao]|para)|daria (?:p|pr[ao]|para)|consigo|consegue|rola)(?: (?:eu|a gente|mim))? (compr|lev|gast)ar?)(?=\s+[a-z\d])/g;
export function podeComprar(texto: string): string | null {
  const f = fold(texto ?? "");
  if (f.length !== (texto ?? "").length || f.length > 200) return null;
  let sai = "", ate = 0;
  for (const m of f.matchAll(PODE_COMPRAR)) {
    if (m[3] !== "compr" && !/\d/.test(f)) continue;
    // "uber 25 e pd compra…": com a vírgula, o app anota o uber e responde a pergunta
    sai += `${texto.slice(ate, m.index)}${/[a-z]/.test(m[1]) ? ", " : m[1]}posso ${m[3]}ar`;
    ate = m.index + m[1].length + m[2].length;
  }
  if (!ate) return null;
  const inteira = `${sai}${texto.slice(ate)}`.trim().replace(/[\s.!]*$/, "");
  const nova = /\?$/.test(inteira) ? inteira : `${inteira}?`;
  return fold(nova).replace(/\?$/, "") === f.trim().replace(/[\s.!?]*$/, "") ? null : nova;
}

/** `contas`: os nomes das contas do mês. "aluguel 1300?" fala da conta, não de uma compra. */
export function lerCompraNaDuvida(texto: string, hoje: string, contas: string[] = []): CompraNaDuvida | null {
  // no áudio o preço vem falado: "um tênis de trezentos reais. Dá pra gastar?" (até 22/12 virava gasto)
  const falado = (texto ?? "").trim();
  // "sem juros" é detalhe do parcelado, e não uma pergunta sobre juros
  const t = (falado.length > 140 || /\d/.test(falado) ? falado : numerosDaPergunta(falado)).replace(/ sem juros\b/i, "");
  if (!t || t.length > 140 || /\n/.test(t) || !/\d/.test(t)) return null;
  const f = fold(t);
  if (f.length !== t.length || PERGUNTA_OUTRA.test(f) || pedePix(t)) return null;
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
  // "sofá de 1.500 em 10x de 180, cabe?": o parcelado sai mais caro que o preço, e a conta é com a parcela que ela disse
  const p = lerPerguntaConsultor(base);
  if (p.vezes && p.vezes >= 2 && p.preco >= 20 && (i.kind === "contaFixa" || i.kind === "gasto")) {
    const coisa = nomeDaCompra(soACoisa(p.descricao || (i.kind === "contaFixa" ? i.conta : i.descricao)), texto).replace(/\s+(?:de|por|em|a)$/i, "");
    if (p.parcela && p.parcela < p.preco && p.vezes * p.parcela > p.preco * 1.005) return { tipo: "comprar", preco: p.preco, descricao: coisa, vezes: null, oferta: { n: p.vezes, parcela: p.parcela } };
    // "499 em 3x": o preço é 499, e não 3 vezes a parcela arredondada
    if (!p.parcela && i.kind === "contaFixa" && Math.abs(i.valor * (i.parcelas ?? 0) - p.preco) < 1) return { tipo: "comprar", preco: p.preco, descricao: coisa, vezes: p.vezes };
  }
  if (i.kind === "contaFixa") return i.parcelas && i.parcelas > 1 ? { tipo: "comprar", preco: Math.round(i.valor * i.parcelas * 100) / 100, descricao: i.conta, vezes: i.parcelas } : null;
  if (i.kind !== "gasto" && i.kind !== "gastoPrevisto") return null;
  const nome = fold(i.descricao);
  if ((!rabo || noCaixa) && contas.some((c) => fold(c) === nome)) return null;
  return { tipo: "comprar", preco: i.valor, descricao: nome === "gasto" ? "" : nomeDaCompra(soACoisa(i.descricao), texto), vezes: i.kind === "gasto" ? i.parcelas ?? null : null };
}

/** "comprei", "parcelei em 5x", logo depois do conselho: a compra perguntada, escrita por inteiro. */
export function fechouACompra(texto: string, u: { descricao: string; preco: number; vezes: number | null; mensal?: true; oferta?: { n: number; parcela: number }; vista?: number }): string | null {
  let f = fold(texto).replace(/\s+/g, " ").trim().replace(/[\s.!]+$/, "");
  // "comprei o casaco": o nome é o da compra perguntada
  const coisa = fold(u.descricao ?? "").trim();
  if (coisa.length > 1) f = f.replace(new RegExp(String.raw`\b(comprei|parcelei|levei|peguei|fechei) (?:(?:o|a|os|as|esse|essa|aquele|aquela|meu|minha) )?${coisa.replace(/[^a-z0-9 ]/g, ".")}(?= |$)`), "$1");
  // "comprei por 320", "levei por 320 no pix": o preço que ela conseguiu
  const por = f.match(/^(?:(?:entao|ok|pronto|ja|eu|acabei|e) )*(comprei|levei|peguei|fechei) por (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?((?: em \d{1,2} ?(?:x|vezes))?(?: (?:no|a|em) (?:pix|vista|debito|dinheiro|cartao|credito))?)$/);
  const pago = por ? Number(por[2].replace(/\./g, "").replace(",", ".")) : 0;
  if (por && !u.mensal && pago >= 5 && pago <= Math.max(u.preco, u.vista ?? 0) * 1.6) {
    const nome = (u.descricao || "compra").trim();
    return `comprei ${nome.charAt(0).toLowerCase()}${nome.slice(1)} ${String(pago).replace(".", ",")}${por[3]}`;
  }
  const m = f.match(/^(?:(?:entao|ok|okay|beleza|blz|pronto|ja|eu|acabei de|oi|e|pois) )*(comprei|comprar|parcelei|fechei|levei|peguei)(?: (?:ele|ela|ja|mesmo|assim|hoje|agora|a compra|o negocio))*(?: (?:em|de) (\d{1,2}) ?(?:x|vezes|parcelas))?(?: (sem juros|a vista|no pix|no debito|em dinheiro|no cartao|no credito|parcelad[oa]))?$/);
  if (!m || u.mensal || (m[1] === "comprar" && !/acabei de/.test(f))) return null;
  const vezes = m[2] ? Number(m[2]) : m[1] === "parcelei" || /^parcelad/.test(m[3] ?? "") ? u.vezes ?? u.oferta?.n ?? null : null;
  // a loja cobra mais no parcelado: vale o que ela vai pagar de verdade
  const preco = u.oferta && vezes === u.oferta.n ? Math.round(u.oferta.n * u.oferta.parcela * 100) / 100 : u.vista && !vezes && /a vista|pix|debito|dinheiro/.test(m[3] ?? "") ? u.vista : u.preco;
  if (!m[2] && (m[1] === "parcelei" || /^parcelad/.test(m[3] ?? "")) && !vezes) return null;
  const nome = (u.descricao || "compra").trim();
  return `comprei ${nome.charAt(0).toLowerCase()}${nome.slice(1)} ${String(preco).replace(".", ",")}${vezes && vezes > 1 ? ` em ${vezes}x no cartão` : /cartao|credito/.test(m[3] ?? "") ? " no cartão" : ""}`;
}
/** "paguei no pix", "foi à vista", logo depois do conselho: é a mesma compra. Só com o assunto ainda aberto. */
export function pagouACompra(texto: string): string | null {
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[\s.!]+$/, "");
  const m = f.match(/^(?:(?:entao|ok|pronto|ja|eu|acabei|e|pois) )*(?:paguei|pagando|foi|fui)(?: (?:ele|ela|tudo|ja|mesmo))?(?: de)? (a vista|no pix|no debito|em dinheiro|no cartao|no credito|parcelad[oa]|em \d{1,2} ?(?:x|vezes))$/);
  return m ? (/^(?:parcelad|em \d)/.test(m[1]) ? `parcelei${/^em/.test(m[1]) ? ` ${m[1]}` : ""}` : `comprei ${m[1]}`) : null;
}
/** "foi no cartão", "no crédito em 3x", "em 3x", logo depois de anotar um gasto: é sobre ele. */
export function emendaDoCartao(texto: string): { noCartao: boolean; parcelas: number | null } | null {
  // "em 5x no cartão" é o mesmo que "no cartão em 5x"
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[\s.!]+$/, "").replace(/ sem juros$/, "").replace(/\b(foi|era|ficou) (?=\d{1,2} ?(?:x|vezes)$)/, "$1 em ").replace(/^ficou em /, "em ").replace(/\b((?:em|parcelado em|dividido em|parcelei em|dividi em) \d{1,2} ?(?:x|vezes))(?: sem juros)? ((?:no|pelo|com o) (?:meu )?(?:cartao(?: de credito)?|credito))$/, "$2 $1");
  const m = f.match(/^(?:(?:ah|e|mas|opa|na verdade|esqueci|isso|esse|essa|ele|ela)[ ,]+)*(?:(?:foi|passei|paguei|comprei|era|e)\s+)?(?:(no|pelo|com o|com|de) (?:meu )?(?:cartao(?: de credito)?|credito))?(?:\s*,?\s*(?:(?:em|parcelado em|dividido em|parcelei em|dividi em)\s+)(\d{1,2})\s*(?:x|vezes))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const n = m[2] ? Number(m[2]) : null;
  return n != null && (n < 2 || n > 24) ? null : { noCartao: Boolean(m[1]), parcelas: n };
}

/**
 * "Recebo 1.800 dia 5 e pago 700 de aluguel dia 10, posso comprar um celular de 1.000?": primeiro o que ela conta (que fica
 * anotado), depois a pergunta. Antes o app pegava o salário como se fosse o preço do celular.
 */
export function contaEPergunta(texto: string): { conta: string; pergunta: string } | null {
  const t = texto.trim().replace(/\s+/g, " ");
  const f = fold(t);
  if (t.length > 400 || t.length < 25 || f.length !== t.length) return null;
  const CONTA = /\b(?:recebo|ganho|tiro|pago|(?:meu|o) salario (?:e|eh)|minha renda (?:e|eh))\b[^?]*\d/;
  const PEDE = /(?:^|[\s,.;!?])((?:(?:sera (?:que|q)|(?:vc|voce) acha (?:que|q)|entao|ai|e)\s+)*(?:eu\s+)?(?:posso|consigo|da pra|da para|daria pra|daria para|cabe|devo|vale a pena|quero|queria)(?:\s+eu)?\s+(?:comprar|pegar|trocar|levar|assumir|financiar|um|uma)\b[^?]*\d[^?]*\??)/;
  const p = f.match(PEDE);
  if (!p || p.index == null) return null;
  const ini = p.index + p[0].indexOf(p[1]), fim = ini + p[1].length;
  const antes = t.slice(0, ini).replace(/[\s,.;]+(?:e|ai|entao|mas)?[\s,.;]*$/i, "").trim(), depois = t.slice(fim).replace(/^[\s,.;!?]+/, "").trim();
  const pergunta = t.slice(ini, fim).replace(/^(?:e|ai|entao)\s+/i, "").trim();
  // o que ela contou vem antes ou depois, nunca no meio da pergunta
  if (CONTA.test(fold(antes)) && !depois) return { conta: antes.replace(/^(?:oi|ola|olá|opa|bom dia|boa tarde|boa noite)[\s,!.]+/i, ""), pergunta };
  if (!antes && CONTA.test(fold(depois)) && /\?/.test(t.slice(ini, fim))) return { conta: depois, pergunta };
  return null;
}

/** O começo da pergunta que vem depois do que ela contou: "…, quanto posso gastar?", "… posso gastar mais 50?", "… dá pra pedir uma pizza?" */
const COMECA_PERGUNTA = /(?:^|[\s,.;!?])((?:(?:e|ai|entao|agora|sera que|sera q|vc acha que|voce acha que|me diz|me fala)[ ,]+)*(?:(?:quanto|quantos)(?: (?:e que|que))?(?: (?:eu|a gente))?(?: ainda| mais)*(?: me)? (?:posso|da|dá|sobra|sobrou|resta|restou|falta|fica|ficou|tenho|temos)\b|(?:eu )?(?:ainda )?(?:posso|consigo|da pra|da para|daria pra|daria para|cabe|vale a pena|devo) (?!ser\b)|como (?:fica|ficou|ta|esta|estou|to) (?:o |meu |minha |a )?(?:mes|livre|saldo|conta|situacao)|como (?:eu )?(?:faco|pago|vou)\b))/g;
/** O que ela conta que já aconteceu, com o valor. */
const FATO = /\b(?:gastei|gastamos|paguei|pagamos|comprei|compramos|abasteci|almocei|jantei|recebi|recebemos|ganhei|vendi|caiu|cairam|entrou|entraram|pingou|(?:me )?(?:pagaram|deram|devolveu|devolveram|mandou|mandaram|depositou|depositaram))\b/;
/** "já gastei 500 esse mês": conta o que já foi, não um gasto novo. */
const RESUMO_DO_MES = /\b(?:ja|total|ao todo|no total)\b.*\b(?:gastei|gastamos|paguei|recebi|ganhei)\b|\b(?:n?esse|n?este|no|do) mes\b|\b(?:n?essa|n?esta|na) semana\b|\bate (?:agora|hoje|aqui)\b|\b(?:mes|semana|ano) passad[oa]\b/;

/**
 * "caiu a comissão, 1.420, quanto posso gastar?", "gastei 90 na farmácia, posso pedir uma pizza de 45?": primeiro o que
 * aconteceu, depois a pergunta. Antes a frase inteira virava uma compra, e o dinheiro não era anotado. `claro` diz se o
 * começo dá para anotar com certeza.
 */
export function fatoEPergunta(texto: string, claro: (t: string) => boolean): { conta: string; pergunta: string } | null {
  const t = (texto ?? "").trim().replace(/\s+/g, " ");
  const f = fold(t);
  if (t.length > 300 || f.length !== t.length || !FATO.test(f) || !/\d/.test(f)) return null;
  for (const m of f.matchAll(COMECA_PERGUNTA)) {
    const ini = (m.index ?? 0) + m[0].indexOf(m[1]);
    const conta = t.slice(0, ini).replace(/[\s,.;!?]+(?:e|ai|entao|mas|agora)?[\s,.;!?]*$/i, "").replace(/^(?:oi|ola|olá|opa|bom dia|boa tarde|boa noite|meu banqueiro)[\s,!.]+/i, "").trim();
    const pergunta = t.slice(ini).replace(/^(?:(?:e|ai|aí|entao|então|agora)[\s,]+)+/i, "").trim();
    const fc = fold(conta);
    if (conta.length < 6 || !/\d/.test(fc) || !FATO.test(fc) || RESUMO_DO_MES.test(fc) || FATO.test(fold(pergunta)) || /[?]/.test(conta)) continue;
    return claro(conta) ? { conta, pergunta: /[?]$/.test(pergunta) ? pergunta : `${pergunta.replace(/[.!,]+$/, "")}?` } : null;
  }
  return null;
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
