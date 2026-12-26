// "quero cancelar minha assinatura", "quero meu dinheiro de volta": o pedido sobre o próprio Meu Banqueiro, que vira um
// pedido no Suporte (suporte.ts). Só lê: "cancela" sozinho é o desfazer, "cancela a netflix" e "cancelei a academia" são
// contas dela, e o reembolso de uma compra é dinheiro que ela vai receber.
// Função pura (sem servidor), testada em tests/promessas-do-site.test.ts.
import { fold } from "./text";

export interface PedidoDoApp {
  tipo: "cancelar" | "devolver";
  /** disse que é daqui ("minha assinatura", "o app"). Sem isto, só vale se nada mais espera resposta na conversa */
  claro: boolean;
  /** disse só "o plano": quem tem planos de juntar dinheiro pode estar falando de um deles */
  plano?: true;
}

/** As frases que o app executa, quando quem lê a mensagem as escolhe (comandos.ts). */
export const FRASE_CANCELAR = "quero cancelar minha assinatura";
export const FRASE_DEVOLVER = "quero o dinheiro da assinatura de volta";

/** O que é nosso, e as palavras que podem vir em volta. Qualquer outra ("da netflix", "da loja") muda o assunto. */
const NOSSO = /^(?:assinatura|mensalidade|renovacao|app|aplicativo|banqueiro|servico)$/;
const EM_VOLTA = /^(?:a|o|as|os|um|uma|minha|meu|meus|essa|esse|esta|este|dessa|desse|desta|deste|disso|isso|da|do|de|na|no|em|com|aqui|daqui|mensal|anual|automatica|agora|hoje|ja|mais|mesmo|por|favor|pfv|pf|pra|para|mim|voces?|vcs?|ai|obrigad[oa]|que|eu|paguei|pago|inteir[oa]|todo|toda|reais|\d[\d.,]*)$/;
/** O que ela conta junto e não muda o pedido. */
const SO_COMENTOU = /^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite|gente|por favor|obrigad[oa]|tudo bem|(?:meu )?banqueiro|eu) ?)+$|^(?:eu |ja |mas |e |que )*(?:nao (?:gostei|uso|usei|quero mais|vou (?:mais )?usar|(?:to|tou|estou) (?:usando|gostando)|deu certo|me adaptei|vale a pena|serviu|funcion\w+)|(?:ta|esta|e|achei|ficou) (?:muito )?car[oa]|me arrependi|desisti)(?: (?:do |o |a |da )?(?:app|aplicativo|meu banqueiro|assinatura|mais))*$/;

const QUERO = "(?:(?:quero|queria|quer[ei]a|gostaria de|preciso|desejo|pretendo|vou|pode|podem|voces? podem?) (?:pedir |solicitar |fazer |ter |receber |pegar )?)";
const CANCELA = new RegExp(`^${QUERO}?(?:cancel(?:a|ar|e|em)|cancelamento|encerr(?:a|ar|e)|o cancelamento)(?: (.*))?$`);
const SAI = new RegExp(`^${QUERO}(?:desistir|sair|parar)(?: de (?:usar|pagar|assinar))?(?: (.*))?$`);
const NAO_QUERO = /^nao (?:quero|vou) (?:mais )?(?:(usar|pagar|assinar|renovar|continuar)(?: (.*))?|(.*))$/;
const DE_VOLTA = new RegExp(`^${QUERO}?(?:de volta )?((?:(?:o|a|um|uma|meu|minha|os|as) )*)(dinheiro|valor|grana|mensalidade|pagamento|reembolso|devolucao|estorno|ressarcimento|\\d[\\d.,]*)(?![a-z]) ?(.*)$`);
const DEVOLVE = new RegExp(`^${QUERO}?(?:que )?(?:voces? |vcs? )?(?:me )?(?:devolv(?:e|a|am|er|em)|reembols(?:a|e|ar|em)|estorn(?:a|e|ar|em))(?: (.*))?$`);

/** Do que ela fala no resto da frase: daqui, de nada em especial, só "do plano", ou de outra coisa (null). */
function assunto(resto: string | undefined, junto?: RegExp): "nosso" | "nada" | "plano" | null {
  const p = (resto ?? "").replace(/\bminha conta\b/g, "assinatura").split(" ").filter(Boolean);
  if (p.some((x) => !NOSSO.test(x) && x !== "plano" && !EM_VOLTA.test(x) && !junto?.test(x))) return null;
  if (p.some((x) => NOSSO.test(x))) return "nosso";
  if (p.includes("plano")) return "plano";
  return p.some((x) => /\d/.test(x)) ? null : "nada";
}

const DINHEIRO = /^(?:dinheiro|valor|grana|volta|pagamento)$/;
function lerParte(f: string): PedidoDoApp | null {
  const feito = (tipo: PedidoDoApp["tipo"], a: ReturnType<typeof assunto>): PedidoDoApp | null => (a ? { tipo, claro: a === "nosso", ...(a === "plano" ? { plano: true as const } : {}) } : null);
  const d = f.match(DEVOLVE);
  if (d) {
    // "vou devolver o dinheiro": quem devolve é ela
    if (/\b(?:devolver|reembolsar|estornar)\b/.test(f) && !/\b(?:podem?|me) (?:me )?(?:devolver|reembolsar|estornar)\b/.test(f)) return null;
    const a = assunto(d[1], DINHEIRO);
    // "devolve" sozinho não diz o quê
    return a === "nada" && !/\b(?:dinheiro|valor|grana|pagamento)\b/.test(f) && !/reembols|estorn/.test(f) ? null : feito("devolver", a);
  }
  const v = f.match(DE_VOLTA);
  if (v) {
    const pede = /^(?:reembolso|devolucao|estorno|ressarcimento)$/.test(v[2]);
    if (!pede && !/\bvolta\b/.test(f)) return null;
    const a = assunto(`${DINHEIRO.test(v[2]) || pede ? "" : `${v[2]} `}${v[3]}`, DINHEIRO);
    // "meu reembolso", sem pedir: é dinheiro que ela espera de outro lugar
    return a === "nada" && pede && !new RegExp(`^${QUERO}`).test(f) ? null : feito("devolver", a);
  }
  const c = f.match(CANCELA);
  if (c) {
    const a = assunto(c[1]);
    // "cancela", "cancela isso": é o desfazer. "Quero cancelar", sem dizer o quê, é o pedido
    return a === "nada" && !/^(?:quero|queria|gostaria|preciso|desejo|pretendo|vou)\b.*\bcancel(?:ar|amento)(?: (?:agora|hoje|ja|por favor|pfv|pf|aqui))*$/.test(f) ? null : feito("cancelar", a);
  }
  const s = f.match(SAI);
  if (s) { const a = assunto(s[1]); return a === "nada" ? null : feito("cancelar", a); }
  const n = f.match(NAO_QUERO);
  if (n) {
    const a = assunto(n[2] ?? n[3]);
    return a === "nada" && n[1] !== "assinar" && n[1] !== "renovar" ? null : feito("cancelar", a);
  }
  return null;
}

/** A frase que o app executa, quando ela pediu com todas as letras ("cancela minha assinatura"). */
export function fraseDoPedido(texto: string): string | null {
  const p = lerPedidoDoApp(texto);
  return p?.claro ? (p.tipo === "devolver" ? FRASE_DEVOLVER : FRASE_CANCELAR) : null;
}

/** O pedido de cancelar o Meu Banqueiro ou de ter o dinheiro dele de volta. Null: é outra coisa, ou é uma pergunta. */
export function lerPedidoDoApp(texto: string): PedidoDoApp | null {
  if (texto.length > 400) return null;
  const partes = fold(texto).replace(/["“”'*_()]/g, " ").split(/[.,;:!?\n]+(?=\s|$)|\s(?:porque|pq|pois|mas)\s|\se\s(?=(?:quero|queria|cancela|receber|ter|nao)\b)/)
    .map((p) => p.replace(/r\$/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite|por favor|entao|olha|eu|so|agora|ja|meu banqueiro|banqueiro) )+/, "")).filter(Boolean);
  const lidas = partes.map(lerParte), achados = lidas.filter((x): x is PedidoDoApp => x != null);
  if (!achados.length) return null;
  const outras = partes.filter((_, i) => !lidas[i]);
  const claro = achados.some((x) => x.claro);
  // "quero meu dinheiro de volta, o tênis veio com defeito": é uma compra. E "minha assinatura, a da netflix" também não é daqui
  if (outras.some((p) => (claro ? /^(?:a |o )?d[aeo]s? /.test(p) : !SO_COMENTOU.test(p)))) return null;
  return { tipo: achados.some((x) => x.tipo === "devolver") ? "devolver" : "cancelar", claro, ...(!claro && achados.every((x) => x.plano) ? { plano: true as const } : {}) };
}

/** "Como eu cancelo?", "dá para cancelar por aqui?", "posso ter meu dinheiro de volta?": pergunta, e ainda não é o pedido. */
export function perguntaComoCancelar(texto: string): boolean {
  const f = fold(texto).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const m = f.match(/^(?:(?:oi|ola|eu|e|mas|quero saber|queria saber|me (?:diz|fala|explica)|se eu quiser) )*(?:como|onde|posso|consigo|da (?:pra|para)|tem como|e possivel|cancelar)\b ?(.*)$/);
  if (!m || !/\b(?:cancel\w+|encerr\w+|reembolso|dinheiro de volta)\b/.test(f)) return false;
  return m[1].split(" ").filter(Boolean).every((p) => NOSSO.test(p) || EM_VOLTA.test(p) || DINHEIRO.test(p) || /^(?:cancel\w+|encerr\w+|plano|conta|reembolso|pedir|peco|faco|fazer|ter|quando|quiser|qualquer|hora|sem|multa|tudo)$/.test(p));
}

/**
 * Quem lê escolheu uma das frases daqui: a mensagem precisa pedir isso mesmo, e sem falar de outra assinatura
 * ("cancela a assinatura da netflix" nunca vira o pedido de sair do app).
 */
export function pediuMesmo(mensagem: string, frase: string): boolean {
  const m = fold(mensagem).replace(/\s+/g, " ");
  if (/\b(?:assinatura|plano|mensalidade|conta|dinheiro|reembolso)s? d[aeo]s? (?!(?:meu |minha )?(?:app|aplicativo|banqueiro|assinatura|plano|mensalidade|servico|mes|ano|volta)\b)[a-z]{3}/.test(m)) return false;
  // ele perguntou se era isso, e ela concordou
  if (/^(?:sim|isso|quero|pode|claro|ok|por favor)\b[\w ,.!]{0,25}$/.test(m.trim())) return true;
  return fold(frase).includes("de volta")
    ? /\b(?:devol\w*|volta|reembols\w*|estorn\w*|ressarc\w*|arrepend\w*|desist\w*)\b/.test(m)
    : /\b(?:cancel\w*|encerr\w*|desist\w*|sair|sai|saindo|parar|parei|nao (?:quero|vou|uso)|assinatura|app|aplicativo|banqueiro|chega)\b/.test(m);
}
