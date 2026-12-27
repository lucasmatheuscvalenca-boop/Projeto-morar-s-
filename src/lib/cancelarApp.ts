// "quero cancelar minha assinatura", "quero meu dinheiro de volta": o pedido sobre o próprio Meu Banqueiro, que vira um
// pedido no Suporte (suporte.ts). Só lê: "cancela" sozinho é o desfazer, "cancela a netflix" e "cancelei a academia" são
// contas dela, e o reembolso de uma compra é dinheiro que ela vai receber.
// Função pura (sem servidor), testada em tests/promessas-do-site.test.ts.
import { fold } from "./text";

export interface PedidoDoApp {
  /** apagar: a conta inteira, com os dados. É outra coisa: não cancela nem apaga, vai para uma pessoa */
  tipo: "cancelar" | "devolver" | "apagar";
  /** disse que é daqui ("minha assinatura", "o app"). Sem isto, só vale se nada mais espera resposta na conversa */
  claro: boolean;
  /** disse só "o plano": quem tem planos de juntar dinheiro pode estar falando de um deles */
  plano?: true;
}

/** As frases que o app executa, quando quem lê a mensagem as escolhe (comandos.ts). */
export const FRASE_CANCELAR = "quero cancelar minha assinatura";
export const FRASE_DEVOLVER = "quero o dinheiro da assinatura de volta";
export const FRASE_APAGAR = "excluir minha conta";
/** O menu do app, em palavras ("⋯" não se lê em voz alta nem se acha pelo nome). */
export const NO_SUPORTE = "toque nos três pontinhos, no alto da tela, e em *Suporte*";

/** O que é nosso, e as palavras que podem vir em volta. Qualquer outra ("da netflix", "da loja") muda o assunto. */
const NOSSO = /^(?:assinatura|mensalidade|renovacao|app|aplicativo|banqueiro|servico)$/;
const EM_VOLTA = /^(?:a|o|as|os|um|uma|minha|meu|meus|essa|esse|esta|este|dessa|desse|desta|deste|disso|isso|da|do|de|na|no|em|com|aqui|daqui|mensal|anual|automatica|agora|hoje|ja|mais|mesmo|por|favor|pfv|pf|pra|para|mim|voces?|vcs?|ai|obrigad[oa]|que|eu|paguei|pago|inteir[oa]|todo|toda|reais|\d[\d.,]*)$/;
/** O que ela conta junto e não muda o pedido. */
const SO_COMENTOU = /^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite|gente|por favor|obrigad[oa]|tudo bem|(?:meu )?banqueiro|eu) ?)+$|^(?:eu |ja |mas |e |que )*(?:nao (?:gostei|uso|usei|quero mais|vou (?:mais )?usar|(?:to|tou|estou) (?:usando|gostando)|deu certo|me adaptei|vale a pena|serviu|funcion\w+)|(?:ta|esta|e|achei|ficou) (?:muito )?car[oa]|me arrependi|desisti)(?: (?:do |o |a |da )?(?:app|aplicativo|meu banqueiro|assinatura|mais))*$|^(?:eu |ja )*paguei (?:os )?\d[\d.,]*(?: reais)?(?: (?:hoje|ontem|por mes|esse mes|este mes|a toa))*$/;

const QUERO = "(?:(?:quero|queria|quer[ei]a|gostaria de|preciso|desejo|pretendo|vou|pode|podem|voces? podem?) (?:pedir |solicitar |fazer |ter |receber |pegar )?)";
const CANCELA = new RegExp(`^${QUERO}?(?:cancel(?:a|ar|e|em)|cancelamento|encerr(?:a|ar|e)|o cancelamento)(?: (.*))?$`);
/** "Desliga a renovação" (a palavra é a que a tela do plano usa) e "para de me cobrar". */
const DESLIGA = new RegExp(`^${QUERO}?(?:deslig(?:a|ar|ue)|par(?:a|ar|e)|tir(?:a|ar|e)) (?:com )?(?:a |essa |minha )*renovacao(?: automatica)?$|^${QUERO}?(?:que )?(?:voces? )?par(?:a|ar|e|em) de (?:me cobrar(?: (?:todo|por) mes)?|cobrar (?:todo|por) mes)$|^nao me cobr(?:a|e|em) mais$`);
/** "Excluir minha conta", "apaga meus dados". "Apaga minha conta de luz" é uma conta do mês. */
const O_QUE_E_DELA = "(?:minha conta|meu (?:cadastro|perfil|usuario)|(?:todos )?(?:os )?meus dados)(?: e (?:(?:a )?minha conta|(?:todos )?(?:os )?meus dados|tudo))?(?: (?:de vez|daqui|aqui|agora|por favor|d[oe] (?:app|aplicativo|(?:meu )?banqueiro)))*";
const APAGA = new RegExp(`^${QUERO}?(?:exclu(?:i|ir|a|am)|apag(?:a|ar|ue|uem)|delet(?:a|ar|e|em)|remov(?:e|er|a|am)) (?:a |o )?${O_QUE_E_DELA}$`);
const COMO_APAGA = new RegExp(`^(?:como|onde|posso|consigo|da (?:pra|para)|tem como|e possivel)\\b(?: \\w+){0,3}? (?:exclu\\w+|apag\\w+|delet\\w+|remov\\w+) (?:a |o )?${O_QUE_E_DELA}$`);
const SAI = new RegExp(`^${QUERO}(?:desistir|sair|parar)(?: de (?:usar|pagar|assinar))?(?: (.*))?$`);
const NAO_QUERO = /^nao (?:quero|vou) (?:mais )?(?:(usar|pagar|assinar|renovar|continuar)(?: (.*))?|(.*))$/;
const DE_VOLTA = new RegExp(`^${QUERO}?(?:de volta )?((?:(?:o|a|um|uma|meu|minha|os|as) )*)(dinheiro|valor|grana|mensalidade|pagamento|reembolso|devolucao|estorno|ressarcimento|\\d[\\d.,]*)(?![a-z]) ?(.*)$`);
const DEVOLVE = new RegExp(`^${QUERO}?(?:que )?(?:voces? |vcs? )?(?:me )?(?:devolv(?:e|a|am|er|em)|reembols(?:a|e|ar|em)|estorn(?:a|e|ar|em))(?: (.*))?$`);

/** "uma assinatura", "um serviço": ela não disse qual, e quase sempre é uma das contas dela. */
const UMA_QUALQUER = /^(?:de )?(?:uma?|umas|uns) (?!.*\b(?:d[oe]|desse|deste) (?:(?:meu )?banqueiro|app|aplicativo)\b|.*\bdaqui\b)/;
/** Do que ela fala no resto da frase: daqui, de nada em especial, só "do plano", ou de outra coisa (null). */
function assunto(resto: string | undefined, junto?: RegExp): "nosso" | "nada" | "plano" | null {
  if (UMA_QUALQUER.test(`${resto ?? ""} `)) return null;
  const p = (resto ?? "").replace(/\bminha conta\b/g, "assinatura").split(" ").filter(Boolean);
  if (p.some((x) => !NOSSO.test(x) && x !== "plano" && !EM_VOLTA.test(x) && !junto?.test(x))) return null;
  // "a mensalidade" e "o serviço", sem dizer de quê, podem ser da escola ou da academia: como o plano, não é certeza
  if (p.some((x) => NOSSO.test(x) && !/^(?:mensalidade|servico)$/.test(x))) return "nosso";
  if (p.some((x) => /^(?:plano|mensalidade|servico)$/.test(x))) return "plano";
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
    return a === "nada" && !/\b(?:dinheiro|valor|grana|pagamento)\b/.test(f) && !/reembols|estorn/.test(f) || /^estorna(?: |$)/.test(f) && a === "nada" ? null : feito("devolver", a);
  }
  const v = f.match(DE_VOLTA);
  if (v) {
    const pede = /^(?:reembolso|devolucao|estorno|ressarcimento)$/.test(v[2]);
    if (!pede && !/\bvolta\b/.test(f)) return null;
    const a = assunto(`${DINHEIRO.test(v[2]) || pede ? "" : `${v[2]} `}${v[3]}`, DINHEIRO);
    // "meu reembolso", sem pedir: é dinheiro que ela espera de outro lugar
    return a === "nada" && pede && !new RegExp(`^${QUERO}`).test(f) ? null : feito("devolver", a);
  }
  if (DESLIGA.test(f)) return { tipo: "cancelar", claro: true };
  if (APAGA.test(f)) return { tipo: "apagar", claro: true };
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
  return p?.claro ? { devolver: FRASE_DEVOLVER, cancelar: FRASE_CANCELAR, apagar: FRASE_APAGAR }[p.tipo] : null;
}

/** A mensagem em pedaços: "mercado 42 e cancela minha assinatura" são dois. */
const PEDACOS = /\s*\n\s*|[.,;:!?]+(?=\s|$)|\s(?:porque|pq|pois|mas)\s|\se\s(?=(?:quero|queria|cancela|receber|ter|n[aã]o|exclu[ia]|apag(?:a|ue)|delet[ae])\b)/i;
/**
 * Ao contrário também: "cancela minha assinatura e mercado 42" (o que vem antes do "e" já é o pedido inteiro). E sem nada
 * no meio: "mercado 42 cancela minha assinatura", "não gostei quero cancelar".
 */
const pedacos = (texto: string): string[] => texto.split(PEDACOS).flatMap((p) => {
  const m = /^(.+?)\se\s(?:(?:anota|p[oõ]e|coloca|bota)\s)?(\S.*\d.*)$/i.exec(p.trim());
  if (m && lerParte(limpa(m[1]))?.claro && !lerParte(limpa(p))) return [m[1], m[2]];
  const c = /^(.*?\S)\s((?:(?:quero|queria|pode|vou)\s)?cancel(?:a|ar|e)\b.*)$/i.exec(p.trim()), antes = c && limpa(c[1]), pede = c && lerParte(limpa(c[2]));
  return c && antes && pede && (SO_COMENTOU.test(antes) || (pede.claro && /\d/.test(antes) && !/\b(?:nao|pra|para|como|posso|consigo|de|a|se|que|ou)$/.test(antes))) ? [c[1], c[2]] : [p];
});
const limpa = (p: string) => fold(p).replace(/["“”'*_()]/g, " ").replace(/r\$/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite|por favor|entao|olha|eu|so|agora|ja|meu banqueiro|banqueiro) )+/, "");

/**
 * "mercado 42 e cancela minha assinatura": o pedido e o que veio com ele e tem número, com as palavras dela. Quem anota
 * (commands.ts) decide se é gasto. Null: não veio mais nada.
 */
export function juntoDoPedido(texto: string): { pedido: string; resto: string } | null {
  const partes = pedacos(texto).map((p) => p.trim()).filter(Boolean);
  const resto = partes.filter((p) => /\d/.test(p) && !lerPedidoDoApp(p) && !SO_COMENTOU.test(limpa(p)));
  return resto.length && lerPedidoDoApp(texto) ? { resto: resto.join("\n"), pedido: partes.filter((p) => !resto.includes(p)).join(", ") } : null;
}

/** O pedido de cancelar o Meu Banqueiro ou de ter o dinheiro dele de volta. Null: é outra coisa, ou é uma pergunta. */
export function lerPedidoDoApp(texto: string): PedidoDoApp | null {
  if (texto.length > 400) return null;
  const partes = pedacos(texto).map(limpa).filter(Boolean);
  const lidas = partes.map(lerParte), achados = lidas.filter((x): x is PedidoDoApp => x != null);
  if (!achados.length) return null;
  const outras = partes.filter((_, i) => !lidas[i]);
  const claro = achados.some((x) => x.claro);
  // "quero meu dinheiro de volta, o tênis veio com defeito": é uma compra. E "minha assinatura, a da netflix" também não é daqui
  if (outras.some((p) => (claro ? /^(?:a |o )?d[aeo]s? /.test(p) : !SO_COMENTOU.test(p)))) return null;
  return { tipo: (["apagar", "devolver"] as const).find((q) => achados.some((x) => x.tipo === q)) ?? "cancelar", claro, ...(!claro && achados.every((x) => x.plano) ? { plano: true as const } : {}) };
}

/** "Como eu cancelo?", "dá para cancelar por aqui?", "posso ter meu dinheiro de volta?": pergunta, e ainda não é o pedido. */
export function perguntaComoCancelar(texto: string): boolean {
  const f = fold(texto).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const m = f.match(/^(?:(?:oi|ola|eu|e|mas|quero saber|queria saber|me (?:diz|fala|explica)|se eu quiser) )*(?:como|onde|posso|consigo|da (?:pra|para)|tem como|e possivel|cancelar)\b ?(.*)$/);
  if (!m || !/\b(?:cancel\w+|encerr\w+|reembolso|dinheiro de volta)\b/.test(f)) return false;
  return m[1].split(" ").filter(Boolean).every((p) => NOSSO.test(p) || EM_VOLTA.test(p) || DINHEIRO.test(p) || /^(?:cancel\w+|encerr\w+|plano|conta|reembolso|pedir|peco|faco|fazer|ter|quando|quiser|qualquer|hora|sem|multa|tudo)$/.test(p));
}

/** O que não é o pedido, mas é este assunto: a resposta, com os botões. Null: falou de outra coisa. */
export function respostaSemPedido(texto: string): { texto: string; botoes?: { texto: string; titulo: string }[] } | null {
  if (texto.length > 400) return null;
  if (perguntaComoCancelar(texto)) return COMO_CANCELAR;
  // um toque antigo no "Manter como está", com a pergunta já respondida
  if (limpa(texto) === limpa(NAO_CANCELA)) return { texto: "Tudo bem, não mudei nada." };
  // "paguei 150 no tênis, quero meu dinheiro de volta": é de uma compra, e não vira um gasto chamado "Tênis quero meu"
  if (!lerPedidoDoApp(texto) && pedacos(texto).some((p) => lerParte(limpa(p))?.tipo === "devolver")) return { texto: "Se o dinheiro é de uma compra, peça na loja e, quando ele voltar, mande *recebi 50 de estorno*, com o seu valor.\nSe é o que você pagou pelo Meu Banqueiro, toque embaixo.", botoes: [COMO_CANCELAR.botoes[1]] };
  return COMO_APAGA.test(limpa(texto.replace(/[?!.]+\s*$/, ""))) ? { texto: `Quem apaga a conta é uma pessoa, com tudo o que está anotado nela. Para pedir, mande *${FRASE_APAGAR}*.\nSe é só para parar de pagar, toque embaixo: a conta e os dados ficam.`, botoes: [COMO_CANCELAR.botoes[0]] } : null;
}
export const COMO_CANCELAR = {
  texto: "Você cancela o Meu Banqueiro por aqui mesmo, sem multa: usa até o fim do período pago e, em até 7 dias depois de pagar, pode ter o dinheiro de volta. É só tocar embaixo.\nSe era só tirar uma conta fixa, mande o nome: *apaga a conta academia*. Se era o que você acabou de anotar, mande *desfazer*.",
  botoes: [{ texto: FRASE_CANCELAR, titulo: "Cancelar assinatura" }, { texto: FRASE_DEVOLVER, titulo: "Dinheiro de volta" }],
};

/** O que pode vir depois de "cancelar" sem ser o nome de outra coisa: "cancela tudo", "quero cancelar porque tá caro". */
const DITO_JUNTO = /^(?:plano|conta|acesso|cadastro|cobranca|pagamento|tudo|isso|aqui|ai|agora|hoje|ja|logo|mesmo|porque|pq|por|pois|pra|para|e|que|de|da|do|no|na|ta|to|tou|esta|estou|eu|nao|sim|por|favor|pf|pfv|obrigad[oa]|quero|vou|voces?|vcs?|achei|muito|com|sem|antes|depois|se|me|pelo|porcaria|troco|negocio)$/;

/**
 * O dinheiro volta de outro lugar, ou é ela que devolve: "a loja vai me devolver 50", "vou devolver 50 pro João", "me
 * devolveram", "caiu o estorno". Só quem fala com o app ("vocês vão me devolver?") está pedindo o dinheiro dele.
 */
const DEVOLVER = "(?:devolver|reembolsar|estornar)";
const DE_OUTRO = new RegExp(`\\bemprest|\\b(?:vou|tenho (?:que|de)|preciso|devo|quero|queria|falta|fui|fiquei de) ${DEVOLVER}\\b|(?<!\\b(?:voces?|vcs?|app|aplicativo|banqueiro)(?: nao)? )\\b(?:vai|vao|ia|iam|ficou de|ficaram de|prometeu|combinou de|tem que|deve) (?:me |nos )?(?:${DEVOLVER}|(?:dar|mandar|pagar) .*\\bde volta)\\b`);
const JA_VOLTOU = /\b(?:devolv(?:eu|eram|id[oa]s?)|reembols(?:ou|aram|ad[oa]s?)|estorn(?:ou|aram|ad[oa]s?)|recebi|caiu|entrou|chegou|veio|vou receber|vai (?:cair|entrar|chegar|vir))\b/;
const PEDE_DE_VOLTA = /\b(?:quero|queria|preciso|gostaria|posso|podem?)\b.*\b(?:de volta|reembolso|estorno|devolucao|devolver)\b|\bdevolv(?:e|am) (?:o )?meu\b/;
const MANTER = /\bnao (?:(?:quero|vou|queria|pretendo|e (?:pra|para)|era (?:pra|para)|precisa) )(?:mais )?(?:cancelar|desligar|encerrar|sair|parar)\b/;

/**
 * Quem lê escolheu uma das frases daqui: a mensagem precisa pedir isso mesmo, e sem falar de outra assinatura
 * ("cancela a assinatura da netflix" nunca vira o pedido de sair do app).
 */
export function pediuMesmo(mensagem: string, frase: string): boolean {
  const m = fold(mensagem).replace(/\s+/g, " ");
  if (/\b(?:assinatura|renovacao|plano|mensalidade|conta|dinheiro|reembolso|volta|grana|valor)s? d[aeo]s? (?!(?:meu |minha )?(?:app|aplicativo|banqueiro|assinatura|plano|mensalidade|servico|mes|ano|anual|mensal|volta)\b|que (?:eu )?(?:ja )?paguei$)[a-z]{3}/.test(m)) return false;
  const volta = fold(frase).includes("de volta");
  if (volta ? DE_OUTRO.test(m) || (JA_VOLTOU.test(m) && !PEDE_DE_VOLTA.test(m)) : MANTER.test(m)) return false;
  // "desliga a renovação", "para de me cobrar": o que o leitor do app entende como o pedido, ninguém barra
  if (!volta && lerPedidoDoApp(mensagem)?.tipo === "cancelar") return true;
  // "cancela a academia", "cancelar o uber de ontem", "cancela": tem dono, e não é daqui (ou é o desfazer)
  const c = m.replace(/[.!?]+$/, "").match(/\bcancel(?:ar?|em?)\b(?: (?:(?:o|a|os|as|meu|minha|meus|minhas|esse|essa|este|esta|aquele|aquela|uma?) )*([a-z0-9]+))?/);
  if (c && (c[1] ? !NOSSO.test(c[1]) && !DITO_JUNTO.test(c[1]) : /^cancel(?:a|ar|e|em)$/.test(m.replace(/[.!?]+$/, "").trim()))) return false;
  // ele perguntou se era isso, e ela concordou
  if (/^(?:sim|isso|quero|pode|claro|ok|por favor)\b[\w ,.!]{0,25}$/.test(m.trim())) return true;
  return volta
    ? /\b(?:devol\w*|volta|reembols\w*|estorn\w*|ressarc\w*|arrepend\w*|desist\w*)\b/.test(m)
    : /\b(?:cancel\w*|encerr\w*|desist\w*|sair|sai|saindo|parar|parei|nao (?:quero|vou|uso)|assinatura|app|aplicativo|banqueiro|chega)\b/.test(m);
}

/** Os botões da pergunta "Cancelo a sua assinatura?". A frase diz tudo, para um toque antigo nunca virar outra coisa. */
export const SIM_CANCELA = "sim, cancela a minha assinatura";
export const NAO_CANCELA = "não, mantém a minha assinatura";

/** A pergunta, onde quer que ela apareça (o WhatsApp confere por aqui que a última coisa que o app disse foi ela). */
export const PERGUNTA_CANCELA = /cancelo a sua assinatura do Meu Banqueiro\?/i;
/** O "sim" escrito vale por 15 minutos; depois disso, o app pergunta de novo. */
export const VALE_O_SIM = 15 * 60_000;
/** "Você anotou 4 coisas hoje: … Apago todas?" (apagarDia.ts): o "sim" escrito também só vale se o app não falou de outra coisa. */
export const PERGUNTA_DE_HOJE = /Você anotou (?:uma coisa|\d+ coisas) hoje: /;

const DIZ_SIM = /^(?:(?:sim|s|ss|claro|isso|confirmo|confirmado|com certeza)(?: (?:sim|pode|quero|claro|isso|mesmo|confirmo))*(?: cancel(?:a|ar|e|em)(?: sim)?(?: (?:a |minha |a minha )?(?:renovacao|assinatura)(?: automatica)?)?)?|pode(?: sim)?(?: cancelar)?|quero(?: sim)?)(?: (?:agora|por favor|pf|pfv|obrigad[oa]))*$/;
const DIZ_NAO = /^(?:(?:claro que|melhor|acho melhor|acho que|agora|ainda|por enquanto) )?(?:nao|n)(?: (?:cancela|cancelar|cancele|precisa|agora|obrigad[oa]|por favor|quero cancelar|mantem|mantenha|deixa)(?: (?:nao|a (?:minha )?(?:renovacao|assinatura)|como (?:esta|ta)))?)*$|^(?:mantem|mantenha|manter|deixa|quero (?:manter|continuar)|continua|mudei de ideia)(?: (?:como (?:esta|ta)|assim|quieto|pra la|para la|a (?:minha )?(?:renovacao|assinatura)|ligad[oa]))*$/;
/** "Cancela", aqui, pode ser cancelar a assinatura ou deixar o pedido para lá; e o pedido repetido (toque em dobro) não é a resposta: pergunta de novo. */
const NA_DUVIDA = /^(?:(?:quero )?cancel(?:a|ar|e)|ok|okay|ta|ta bom|ta certo|beleza|blz|pode ser|acho que sim|talvez|nao sei|sei la|nao quero mais|desisti|confirmar)$/;

/** Só palavras de quem está respondendo ("siim", "sim, eu quero cancelar", "cancela isso", "sim, mas não agora"): não some nem vira o desfazer, pergunta de novo. */
const AINDA_E_DISSO = /^(?:si+m*|sin|aham|uhum|positivo|ok|pode|ser|quero|eu|eh?|isso|mesmo|cancel(?:a|ar|e)|ai|logo|agora|hoje|ja|nao|mas|so|depois|por|favor|pfv?|claro|manter|deixar|parar|falei|que|bora|obrigad[oa]|aqui|app|mes|vem)$/;

/** O que ela respondeu à pergunta do cancelamento. Null: falou de outra coisa, e a pergunta fica sem resposta. */
export function respostaAoCancelar(texto: string): "sim" | "nao" | "duvida" | null {
  const f = fold(texto).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  return DIZ_SIM.test(f) ? "sim" : DIZ_NAO.test(f) ? "nao" : NA_DUVIDA.test(f) || (f !== "" && f.split(" ").every((p) => AINDA_E_DISSO.test(p))) ? "duvida" : null;
}

/**
 * O que quem lê respondeu dá o cancelamento por feito ("sua assinatura foi cancelada"), e ninguém cancelou nada: só o app
 * cancela, com a pergunta dele. A Netflix que ela mesma cancelou não é isto.
 */
export function disseQueCancelou(resposta: string, mensagem: string): boolean {
  const r = fold(resposta).replace(/\s+/g, " ");
  return /\b(?:cancel(?:ei|amos|ad[oa])|encerr(?:ei|amos|ad[oa])|nao (?:vai|sera) (?:mais )?(?:ser )?cobrad[oa])\b/.test(r) && /\b(?:assinatura|renovacao|plano|banqueiro|app|aplicativo|cobrancas?|cobrad[oa])\b/.test(r)
    && !/\b(?:cancelei|cancelou|cancelamos|encerrei|encerrou)\b/.test(fold(mensagem)) && pediuMesmo(mensagem, FRASE_CANCELAR);
}

/** A frase que faz o app perguntar se é para apagar a conta (ai.ts, quando quem lê disse que apagou e ela não pediu com todas as letras). */
export const FRASE_SE_APAGA = "apago a minha conta?";
/** "Apaga tudo" pode ser só o que ela acabou de anotar: o pedido só abre no sim a esta pergunta (suporte.ts). */
export const PERGUNTA_SE_APAGA = "Você quer apagar a sua conta e todos os seus dados?";
/** Os botões dela dizem tudo, como os do cancelamento: um toque antigo nunca vira outra coisa. */
export const SIM_APAGA = "sim, quero apagar a minha conta e todos os meus dados";
export const NAO_APAGA = "não, mantém a minha conta e os meus dados";

const APAGAR = "(?:apag(?:a|ar|ue|uem)|exclu(?:i|ir|a|am)|delet(?:a|ar|e|em))";
const O_RESTO = "(?: (?:a|os|e|minha|meus|conta|dados|todos|tudo|mesmo|agora|por favor|pf|pfv|obrigad[oa]))*$";
const SIM_AO_APAGAR = new RegExp(`^(?:(?:sim|s|ss|claro|isso|confirmo|com certeza)(?: (?:sim|quero|pode|isso|claro|mesmo))*|quero(?: sim)?|pode(?: sim)?)(?: ${APAGAR})?${O_RESTO}`);
const NAO_AO_APAGAR = new RegExp(`^(?:(?:claro que|melhor|acho que|agora) )?(?:nao|n|deixa|mudei de ideia)(?: (?:nao|quero|precisa|mantem|deixa|assim|pra la|para la|como (?:esta|ta)|${APAGAR}))*${O_RESTO}`);

/** A pergunta de apagar a conta, se foi a última coisa que o app disse na conversa. */
export function perguntaDeApagar<M extends { de: string; texto: string; at: string }>(conversa: M[]): M | null {
  const ult = conversa[conversa.length - 1];
  return ult?.de === "banqueiro" && ult.texto.includes(PERGUNTA_SE_APAGA) ? ult : null;
}

/** O que ela respondeu a "Você quer apagar a sua conta?", no botão ou escrito logo depois. "Não, só o de hoje" não é resposta: segue a conversa. */
export function respostaAoApagar(texto: string, conversa: { de: string; texto: string; at: string }[]): "sim" | "nao" | null {
  const f = fold(texto).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(), e = (x: string) => texto.trim().toLowerCase() === x;
  if (e(SIM_APAGA)) return "sim";
  if (e(NAO_APAGA)) return "nao";
  return !perguntaDeApagar(conversa) ? null : SIM_AO_APAGAR.test(f) ? "sim" : NAO_AO_APAGAR.test(f) ? "nao" : null;
}

/** "A sua conta" é a dela no app quando a frase acaba aí ou segue. Se vem o nome de uma coisa ("a sua conta fixa Netflix"), é uma conta do mês. */
const SEGUE = "(?:e|aqui|n[ao] (?:meu )?(?:banqueiro|app|aplicativo)|d[aeo]s?|ja|agora|hoje|foi|esta|sera|vai|tambem|inteira|toda|de vez|por completo|com (?:sucesso|tod[oa]s?|tudo)|como|conforme|(?:para|pra) sempre|[a-z]+mente)\\b";
const DELA = "(?:(?:(?:a |o |os )?(?:sua conta(?! (?!" + SEGUE + ")[a-z])|seu cadastro|(?:todos )?(?:os )?seus dados)(?! d[aeo]s? (?!(?:meu )?(?:banqueiro|app|aplicativo)\\b)))|tudo (?:o )?que (?:(?:(?!sab)[a-z]+ ){1,4}(?:de|sobre) voce|(?:e|era) seu)\\b)";
const FEITO = new RegExp(`${DELA}(?: (?:aqui|no|do|e|ja|tambem|meu|banqueiro|app|aplicativo|todos|os|seus|dados))* (?:foi|foram|esta|estao|sera|serao|vai ser|vao ser) (?:\\w+ )?(?:exclui|apaga|deleta|removi|encerra)d[oa]s?\\b|(?<!\\b(?:nao|nem) )\\b(?:exclui|apaguei|deletei|removi|encerrei|vou (?:excluir|apagar|deletar|remover))(?: \\w+)? ${DELA}`);
/** "Apaguei tudo": é a conta só quando ela falou de si, e não do que anotou. */
const FEITO_TUDO = /(?<!\b(?:nao|nem) )\b(?:exclui|apaguei|deletei|removi|sumi com) tudo\b|\btudo (?:foi )?(?:exclui|apaga|deleta|removi)do\b/, DE_SI = /\bde mim\b|\bminha conta\b(?! d[aeo])|\bmeus dados\b|\bmeu cadastro\b|\bque (?:e|for|seja) meu\b/;

/**
 * O que quem lê respondeu dá a conta dela por apagada ("sua conta foi excluída"), e quem apaga é uma pessoa. A conta de luz
 * que ela tirou, a conta que o banco encerrou e o que o app lembra dela ("esquece tudo que você sabe de mim") não são isto.
 */
export function disseQueApagou(resposta: string, mensagem: string): boolean {
  const m = fold(mensagem).replace(/\s+/g, " "), r = fold(resposta).replace(/[*_"“”]/g, "").replace(/\s+/g, " ");
  return (FEITO.test(r) || (FEITO_TUDO.test(r) && DE_SI.test(m) && !/\bsabe\b/.test(m))) && /\b(?:exclu|apag|delet|remov|encerr|sumi|sumam)/.test(m) && !/\bbanco\b/.test(m);
}
