// O que pedem ao app e ele não faz: mexer no dinheiro, investir por ela, abrir conta, falar com o banco. A resposta diz isso
// com gentileza e oferece UMA coisa perto, que ele faz de verdade (pedido do Lucas em 27/12). A mesma lista escreve as
// instruções de quem conversa e responde quando ele está fora do ar: assim nenhum dos dois promete o que não existe.
// Função pura, testada em tests/nao-faz.test.ts, que passa cada oferta pelo app de verdade.
import { nomeConhecido } from "./categorias";
import { money, parseValor } from "./money";
import { fold } from "./text";

interface NaoFaz {
  /** como vai nas instruções: o que não faz e a coisa mais perto */
  pede: string;
  perto: string;
  re: RegExp;
  texto: string;
  /** a oferta, do jeito que ela manda (o teste confere que o app faz) */
  exemplo: string;
  /** o que ela manda se já tiver feito ("guardei 100") */
  anotar?: string;
  /** é sempre pedido: quem lê pode ter entendido um gasto, e não é ("gera um boleto de 80 pra cliente") */
  sempre?: true;
}

const PRA_MIM = String.raw`(?: (?:pra|para|por) mim)`;
/** O pedido, dito para o app: "faz", "você faz?", "pode fazer", "consegue fazer", "quero que você faça". */
const PEDE = String.raw`^(?:(?:oi|ola|ei|opa|por favor|pfv|pf|banqueiro|meu banqueiro|bom dia|boa tarde|boa noite|entao|e|ai|agora|hoje|tambem)[ ,!.]+)*(?:(?:voce|vc|tu|da (?:pra|para)|tem como|sera que|quero que|queria que|preciso que|gostaria que|pode|poderia|podia|consegue|conseguiria|sabe|vai)[ ,]+)*`;
const re = (depois: string) => new RegExp(PEDE + depois);
const MOEDA = String.raw`(?:(?:de |uns |umas )?(?:r\$ ?)?\d[\d.,]*(?: mil| reais| conto| pila)?(?: reais)? )?`;

/** O que se paga todo mês. Pedir para o app pagar "luz e internet 100" não paga nenhuma das duas. */
const CONTAS = "(?:contas?|faturas?|boletos?|aluguel|cartao|luz|energia|agua|gas|internet|wi-?fi|condominio|escola|creche|faculdade|curso|academia|telefone|celular|plano|prestacao|parcelas?|financiamento|emprestimo|mensalidade|seguro|consorcio|iptu|ipva|netflix|spotify|vivo|claro|tim)";
const DO_MES = new RegExp(String.raw`^(?:(?:a|o|as|os|minha|meu) )?${CONTAS}\b`);

export const NAO_FAZ: NaoFaz[] = [
  {
    pede: "fazer Pix ou transferência", perto: "lembrar no dia e na hora",
    re: re(String.raw`(?:me (?=.*\d))?(?:(?:faz|faca|fazer|manda|mande|mandar|envia|envie|enviar|passa|passe|passar) (?:um |uma |o |a |esse |essa |aquele |aquela |meu |minha )?(?:pix|ted|doc|transferencia)\b(?! (?:da|de) cobranca)|(?:transfere|transfira|transferir) (?=.*(?:\d|\b(?:dinheiro|grana|saldo)\b)))`),
    texto: "Pix e transferência eu não faço: não mexo no seu dinheiro. O que eu faço é te lembrar na hora certa. Me diz para quem e quando, assim: *me lembra do pix do João amanhã às 10h*.",
    exemplo: "me lembra do pix do João amanhã às 10h",
  },
  {
    pede: "pagar conta ou boleto", perto: "avisar antes de vencer",
    re: re(String.raw`(?:(?:paga|pague|pagar|quita|quite) (?:a|o|as|os|meu|minha|meus|minhas|esse|essa|este|esta) [^\d]*?(?:boletos?\b|${PRA_MIM.slice(3, -1)}\b)|(?:paga|pague|pagar) (?:(?:o |esse |este |meu )boleto|(?:minha|meu|minhas|meus|essa|esse) ${CONTAS}\b|${PRA_MIM.slice(4, -1)}\b))`),
    texto: "Pagar eu não consigo: quem paga é você, pelo app do seu banco. O que eu faço é avisar antes de vencer. Se a conta ainda não está aqui, mande assim: *luz 190 dia 20*.",
    exemplo: "luz 190 dia 20",
  },
  {
    pede: "investir por ela", perto: "a conta de quanto guardar por mês",
    re: re(String.raw`(?:invest(?:e|ir|ie|a)|invista|aplica|aplique|aplicar)(?: ${MOEDA}(?=.*(?:${PRA_MIM.slice(3, -1)}|\b(?:cdb|tesouro|acoes|bitcoin|cripto\w*|fundos?)\b))|${PRA_MIM})|(?:compra|compre|comprar) (?=.*\b(?:cdb|tesouro|acoes|bitcoin|cripto\w*|fundos?)\b)`),
    texto: "Investir por você eu não faço, e também não indico onde. O que eu faço é a conta de quanto guardar por mês para chegar aonde você quer. Me diz o valor e até quando: *quero juntar 3.000 até julho*.",
    exemplo: "quero juntar 3.000 até julho",
  },
  {
    pede: "abrir conta, pedir cartão ou aumentar limite", perto: "acompanhar a fatura",
    re: re(String.raw`(?:(?:abr[ae]|abrir|fech[ae]|fechar|encerr[ae]|encerrar) (?:uma |minha |a )?conta(?!.*\d)(?: (?:pra|para|por) mim)?(?: (?:n[oa]|em|d[oa]) .*| corrente.*| digital.*| (?:pra|para) mim.*)?[?.! ]*$|(?:pede|peca|pedir|solicita) (?:um |outro )?cartao\b|(?:aument[ae]|aumentar|sob[ea]|subir|libera|liberar) (?:o |meu |o meu )?limite\b(?! (?:d[aeo]s?|pr[ao]|com|n[ao]) (?!(?:meu |minha )?(?:cartao|credito|banco|cheque|nubank|itau|bradesco|santander|inter|caixa|conta)\b))|(?:des)?(?:bloquei[ae]|bloquear) (?:o |meu |o meu )?cartao\b)`),
    texto: "Isso é com o banco: eu não abro conta nem mexo no seu cartão. O que eu faço é acompanhar a fatura, para ela não te pegar de surpresa. Mande assim: *fatura de 650, fecha dia 5 e vence dia 12*.",
    exemplo: "fatura de 650, fecha dia 5 e vence dia 12",
  },
  {
    pede: "emprestar dinheiro", perto: "quanto dá para gastar por dia",
    re: re(String.raw`(?:me )?(?:empresta|empreste|emprestar)(?:[?.! ]*$| (?:me |pra mim |para mim )?(?:dinheiro|grana|(?:uns |umas )?(?:r\$ ?)?\d[\d.,]*(?: mil)?(?: reais)?(?: (?:pra|para) mim)?[?.! ]*$))`),
    texto: "Emprestar eu não empresto. O que eu faço é mostrar quanto dá para gastar por dia sem faltar para as contas. Quer ver? Mande *quanto posso gastar?*",
    exemplo: "quanto posso gastar?",
  },
  {
    pede: "entrar no banco dela", perto: "ler o extrato que ela mandar",
    re: re(String.raw`(?:(?:conecta|conecte|conectar|liga|ligar|entra|entrar|acessa|acessar|sincroniza\w*|integra\w*) (?:com o |com a |no |na |o |a |ao |em )?(?:meu |minha )?(?:banco|conta do banco|conta bancaria|nubank|itau|bradesco|santander|inter|caixa|open finance)\b|(?:ve|ver|veja|olha|puxa|pega) (?:o |meu )?(?:saldo|extrato) (?:direto )?(?:no|do) (?:meu )?banco\b)`),
    texto: "No seu banco eu não entro, e nunca peço a senha. O que eu faço é ler o extrato que você me mandar, em PDF ou foto. Pode mandar aqui mesmo.",
    exemplo: "",
  },
  {
    pede: "falar ou negociar com outra pessoa", perto: "escrever a cobrança para ela encaminhar",
    re: re(String.raw`(?:(?:liga|ligue|ligar) (?:pr[ao]|para)\b(?!.*\blembr)|(?:manda|mande|envia|mandar|enviar) (?:uma |a )?(?:mensagem|msg|zap|whats\w*) (?:pr[ao]|para)\b(?! mim)|(?:negocia|negocie|renegocia|renegocie) (?:a |minha |essa |as |minhas ))`),
    texto: "Falar com outra pessoa por você eu não falo. Se for para cobrar quem te deve, eu escrevo a mensagem e você encaminha. Mande assim: *cobrar o João 50*.",
    exemplo: "cobrar o João 50",
  },
  {
    pede: "declarar imposto de renda", perto: "mostrar cada mês",
    re: re(String.raw`(?:(?:declara|declare|declarar) (?:o |meu |o meu )?(?:imposto|ir\b|irpf)|(?:faz|faca|fazer) (?:a |minha |o |meu )?(?:declaracao|imposto de renda|ir\b|irpf))`),
    texto: "A declaração do imposto eu não faço. O que eu faço é mostrar quanto entrou e saiu em cada mês. Mande *resumo de novembro*, por exemplo.",
    exemplo: "resumo de novembro",
  },
  {
    pede: "pedir comida, carro ou comprar por ela", perto: "dizer se cabe no bolso",
    re: re(String.raw`(?:(?:chama|chame|chamar|pede|peca|pedir) (?:um |uma |o |a )?(?:uber|99|taxi|carro|ifood|pizza|comida|lanche|delivery|[a-z]+${PRA_MIM})(?![a-z])|(?:compra|compre|comprar) (?:um |uma |o |a )?[a-z ]{2,30}${PRA_MIM}(?![a-z]))`),
    texto: "Pedir por você eu não consigo. O que eu faço é dizer se cabe hoje. Me fala o valor: *posso gastar 60?*",
    exemplo: "posso gastar 60?",
  },
  {
    // (o texto é o formato que o Lucas aprovou; "faz uma nota: ligar pro João" é outra coisa)
    pede: "gerar boleto, nota ou recibo", perto: "escrever a cobrança com o Pix dela",
    re: re(String.raw`(?:(?:quero|queria|preciso|gostaria de) )?(?:me )?(?:(?:ger[ae]|gerar|emit[ae]|emitir) (?:(?:um|uma|o|a|meu|minha|outr[oa]) )?(?:boletos?|boletinho|notas?|nfs?-?e?|recibos?|pix|qr ?code|link de pagamento)\b|(?:faz|faca|fazer|cri[ae]|criar|mont[ae]|montar) (?:(?:um|uma|o|a|outr[oa]) )?(?:boletos?|recibos?|notas? fisca(?:l|is)|nota(?= (?:de (?:r\$ ?)?\d|pr[ao]|para)))\b|(?:manda|mande|envia|envie) um boleto\b(?=.* (?:pr[ao]|para) (?!mim\b)))`),
    texto: "Não consigo te ajudar com isso. Eu consigo te ajudar a cobrar pelo Pix: escrevo a mensagem com o valor, e você encaminha. Mande assim: *cobrar o João 50 do serviço*.",
    exemplo: "cobrar o João 50 do serviço",
    sempre: true,
  },
];

/** Em que lugar da lista está o pedido: 0 é Pix ou transferência, 1 é pagar conta. */
const qual = (p: NaoFaz): number => NAO_FAZ.findIndex((x) => x.pede === p.pede);
/** "Cria um boleto de 80 pra eu pagar", "faz um boleto da faculdade de 400": é uma conta dela, e não uma cobrança. "Do aluguel, pro inquilino" é cobrança. */
const BOLETO_DELA = new RegExp(String.raw`\b(?:pra|para) (?:eu|mim) pagar\b|\bque (?:eu )?(?:tenho|preciso|vou) (?:(?:de|que) )?pagar\b|\bboletos?(?: de (?:r\$ ?)?\d[\d.,]*(?: reais)?)? d[aeo]s? (?:minha |meu )?${CONTAS}\b(?!.* (?:pr[ao]s?|para) (?:[ao]s? )?(?!mim\b|eu\b|dia\b|hoje\b|amanha\b)[a-z])`);
const PARA_GUARDAR = /\b(?:pr[ao]|para(?: [ao])?) (?:(?:minha|meu|conta|a) )*(poupanca|caixinha|cofrinho|porquinho|reserva)\b/;
/** "faz um pix de 50 pro João", "paga meu boleto", "investe 500 pra mim": null quando não é um pedido desses. */
export function pedeOQueNaoFaz(texto: string): NaoFaz | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim();
  if (!f || f.length > 140 || /\n/.test(texto.trim())) return null;
  // "pedir pizza sexta 60", "pagar a luz dia 20": é ela falando dela mesma
  if (/^(?!(?:gerar|emitir) )[a-z]+(?:ar|er|ir) /.test(f)) return null;
  // "peça carro 300", "compra roupa 120": é o nome do que ela comprou, com o valor. "Peça um carro" é pedido
  if (/^(?:pecas?|compras?) (?!uma? |[ao]s? |.* (?:pra|para|por) mim\b)[a-z ]+ (?:r\$ ?)?\d/.test(f)) return null;
  // "como pago meu boleto?", "me lembra de fazer um pix", "fiz", "já paguei": é outra conversa
  if (/\b(?:lembr\w+|avis\w+|posso|devo|(?<!\btem )como|onde|quando|quanto|fiz|paguei|mandei|transferi)\b/.test(f)) return null;
  const p = NAO_FAZ.find((x) => x.re.test(f) && !(x.sempre && BOLETO_DELA.test(f))) ?? null, para = p && qual(p) === 0 ? f.match(PARA_GUARDAR) : null;
  if (!p || !para) return p;
  // "transfere 100 pra poupança": o app não passa o dinheiro, mas anota o que ela já passou
  const v = parseValor(f.match(/(?:r\$ ?)?(\d[\d.,]*\d|\d)/)?.[1] ?? "") ?? 0, valor = v * (/\d ?mil\b/.test(f) ? 1000 : 1), onde = `para ${/^(?:cofrinho|porquinho)$/.test(para[1]) ? "o" : "a"} ${para[1].replace("poupanca", "poupança")}`;
  const anotar = `guardei ${valor ? money(valor).replace(/^R\$\s*/, "").replace(/,00$/, "") : "100"}`;
  return { ...p, anotar, texto: `${/\bpix\b/.test(f) ? "Pix" : "Transferência"} eu não faço. Se você já passou ${valor ? `os ${money(valor)}` : "o dinheiro"} ${onde}, mande ${valor ? "" : "quanto foi, assim: "}*${anotar}*.` };
}

/** O que ela conta que já aconteceu, com o valor: "gastei 20 no uber", "paguei 30 na padaria", "anota 20 no uber". */
const CONTOU = String.raw`(?:(?:e|mas|ja|hoje|ontem|ai|eu|tambem)[ ,]+)*(?:gastei|comprei|recebi|ganhei|guardei|emprestei|paguei|almocei|jantei|abasteci|caiu|entrou|acabei de (?:gastar|pagar|comprar|receber)|(?:me )?(?:anot[ae]r?|registr[ae]|lanca|(?:coloca|bota)(?! n[ao]s? )))\b.*\d`;
/** Em "transfere 100 pra quem recebi 100 ontem", o "recebi" é parte do pedido. */
const DEPOIS = new RegExp(String.raw`(?:[,.;!?](?!\d)\s*|(?<!\b(?:quem|que|qual|onde|quando|como|quanto)(?: (?:eu|ja|hoje|ontem|tambem|me))*)\s)(?=${CONTOU}|(?:(?:e|ja|eu|hoje|ontem) )*(?:paguei|quitei) (?:[ao]s?|minhas?|meus?) [a-z])`);
/** "… e me diz quanto posso gastar", "…, quais contas faltam?": a pergunta tem a resposta dela. "Como faço?" é sobre o pedido. */
const PERGUNTOU = /(?:[,.;!?](?!\d)\s*|\s)(?:(?:e|mas|ai|depois) )*(?<=[,.;!?]\s*|\s(?:e|mas|ai|depois) )(?=(?:(?:me )?(?:diz|diga|fala|fale|mostra|mostre|conta|conte|ve|veja|responde) )?(?:quanto|quanta|quantos|quantas|quais|qual) )/;
/** "…, mercado 42": a coisa conhecida com o valor, sem o verbo. "Manda um pix pra ana, inter 50" segue sendo o pedido. */
const SECA = /(?:[,;]\s*|\s)(?:e )?(?=([a-z][a-z ]{2,24}) (?:r\$ ?)?\d+(?:[.,]\d{1,2})?(?: reais)?(?:$|,|;| e ))/g;
/** E "… e 20 no uber", com o valor na frente. "E 20 pro João" é outro Pix. */
const SECA_DEPOIS = /(?:[,;]\s*(?:e )?|\se )(?:foi |foram )?(?=(?:r\$ ?)?\d+(?:[.,]\d{1,2})?(?: reais)? (?:n[ao]|em|de|d[ao]|com) ([a-z][a-z ]{2,24}?)(?:$|[,;.!?]| e ))/g;
/** Em "faz o pix do aluguel 950", "manda o pix da conta de luz 165", a coisa é do pedido: a frase ainda não tinha acabado. */
const LIGA = /(?:^|\s)(?:d[aeo]s?|n[ao]s?|pr[ao]s?|para|com|em|contas?|meus?|minhas?|uma?|[ao]s?|e)$/;
/** O pedido sem dizer de quê: "faz o pix", "paga pra mim:". O que vem colado nele é o que ela quer que pague. */
const SEM_DIZER = /(?:pix|ted|doc|transferencias?|boletos?|contas?|(?:pra|para|por) mim)(?: (?:por favor|pfv|pf|ai|agora|hoje|logo|(?:pra|para) mim))*[\s:.!?]*$/;
/** Onde uma coisa nova pode começar: depois da pontuação, do "e", ou, no áudio, do lugar do gasto ("20 no uber manda um pix"). */
const COMECO = /[,.;!?](?!\d)\s*|\s(?:e|ai|mas|entao|depois)\s|(?<=\d (?:reais )?(?:n[ao]|em|de|com|pr[ao]|d[ao]) [a-z]+) (?=(?:faz|manda|passa|envia|transfere) )/g;

export interface PedidoNoMeio { /** o que o app responde, uma vez cada */ texto: string; /** pediu Pix ou transferência */ pix?: true; /** pediu um boleto ou uma nota para cobrar: nem gasto, nem conta a pagar */ boleto?: true; /** o que ela manda se já tiver feito ("guardei 100") */ anotar?: string; /** só o pedido */ pediu: string; /** o que ela contou além dele, que o app anota */ resto: string }
/** `contas`: as dela, pelo nome. `leuGasto`: quem lê a conversa entendeu esse pedaço como um gasto ("compra roupa pra mim 120"). */
interface Sabe { contas?: readonly string[]; leuGasto?: (pedaco: string) => boolean }

const oQueDiz = (p: NaoFaz): Pick<PedidoNoMeio, "texto" | "pix" | "boleto" | "anotar"> => ({ texto: p.texto, ...(p.sempre ? { boleto: true as const } : {}), ...(qual(p) === 0 ? { pix: true as const } : {}), ...(p.anotar ? { anotar: p.anotar } : {}) });
/**
 * O pedido do que o app não faz, no começo, no meio ou no fim da mensagem: "gastei 20 no uber e manda um pix de 50 pra ana"
 * tem um gasto de 20 e um pedido. Null: não pediu nada disso. O Pix e o boleto para gerar são sempre pedido; o resto pode ser um gasto (`leuGasto`).
 */
export function pedidoNaMensagem(texto: string, sabe: Sabe = {}): PedidoNoMeio | null {
  const t = (texto ?? "").trim(), f = fold(t);
  const daConta = (nome: string) => DO_MES.test(nome) || (sabe.contas ?? []).some((c) => { const n = fold(c).trim(); return n === nome || n.split(" ").includes(nome) || nome.split(" ").includes(n); });
  /** "aluguel 950", numa linha ou depois da vírgula, sem dizer que já pagou */
  const contaSeca = (x: string) => { const m = fold(x).match(/^([a-z][a-z ]{2,24}) (?:r\$ ?)?\d[\d.,]*(?: reais)?[.!]?$/); return Boolean(m && daConta(m[1]) && !new RegExp(`^${CONTOU}`).test(fold(x))); };
  if (f.length !== t.length || t.length > 1500) { const p = pedeOQueNaoFaz(t); return p && { ...oQueDiz(p), pediu: t, resto: "" }; }
  for (const c of [0, ...[...f.matchAll(COMECO)].map((m) => m.index! + m[0].length), ...[...f.matchAll(/\n\s*/g)].map((m) => m.index! + m[0].length)].sort((a, b) => a - b)) {
    const antes = f.slice(0, c), linha = f.slice(c).split("\n")[0];
    // "me lembra amanhã: faz um pix pra ana", "anota aí, manda um pix pra ana": não está pedindo para fazer
    if (/\b(?:lembr|avis|marc|agend)\w*/.test(antes) || (/\banot\w*/.test(antes) && !/\d/.test(antes))) return null;
    const conta = linha.match(DEPOIS), pergunta = linha.match(PERGUNTOU), seca = [...linha.matchAll(SECA), ...linha.matchAll(SECA_DEPOIS)].find((m) => {
      const dele = linha.slice(0, m.index!), pede = nomeConhecido(m[1]) && !LIGA.test(dele) ? pedeOQueNaoFaz(dele) : null;
      return pede && !(qual(pede) < 2 && daConta(m[1])) && !(/^\s/.test(m[0]) && !/ e $/.test(m[0]) && SEM_DIZER.test(dele));
    });
    // "faz um pix pra ana e compra roupa pra mim 120": o segundo pedido é lido sozinho
    const outroPedido = pedeOQueNaoFaz(linha) && [...linha.matchAll(COMECO)].find((m) => m.index! > 0 && pedeOQueNaoFaz(linha.slice(m.index! + m[0].length)) && pedeOQueNaoFaz(linha.slice(0, m.index!)));
    const fim = Math.min(...[conta, pergunta, seca, outroPedido].map((m) => (m && m.index) ?? linha.length)), p = pedeOQueNaoFaz(linha.slice(0, fim));
    if (!p || (qual(p) !== 0 && !p.sempre && sabe.leuGasto?.(linha.slice(0, fim)))) continue;
    const sobra = (x: string) => x.replace(/^(?:[\s,.;!?]+|(?:e|mas) )+|(?:[\s,.;]+|\s(?:e|mas|ai|entao|depois))+$/gi, "");
    let [cedo, tarde] = [sobra(t.slice(0, c)), sobra(t.slice(c + fim)).replace(/^((?:me )?anot[ae]r? .*?)[?\s]+$/i, "$1")], pediu = t.slice(c, c + fim);
    // "aluguel 950, faz o pix", "paga pra mim:\nluz 165\ninternet 100": a conta é o que ela pediu para pagar
    if (qual(p) < 2 && SEM_DIZER.test(linha.slice(0, fim))) {
      const antesDele = cedo.split(/[\n,;]\s*/), depoisDele = tarde.split(/[\n,;]\s*/);
      while (cedo && contaSeca(antesDele[antesDele.length - 1] ?? "")) { pediu = `${antesDele.pop()} ${pediu}`; cedo = antesDele.join("\n"); }
      while (tarde && contaSeca(depoisDele[0] ?? "")) { pediu = `${pediu} ${depoisDele.shift()}`; tarde = depoisDele.join("\n"); }
    }
    const resto = [cedo, tarde].filter(Boolean).join("\n"), outro = resto ? pedidoNaMensagem(resto, sabe) : null;
    return { ...oQueDiz(p), ...(outro?.pix ? { pix: true as const } : {}), texto: [...new Set([p.texto, ...(outro ? outro.texto.split("\n\n") : [])])].join("\n\n"), pediu: `${pediu} ${outro?.pediu ?? ""}`.trim(), resto: outro ? outro.resto : resto };
  }
  return null;
}

/** "Cria um boleto da faculdade de 400, vence dia 20", "chegou um boleto de 400 pra pagar dia 20" → "boleto da faculdade de 400, vence dia 20": a conta dela, do jeito que o app lê. Null: não é isso. */
export function contaNoBoleto(texto: string): string | null {
  const t = texto.replace(/\s+/g, " ").trim(), f = fold(t), cria = f.length === t.length && f.length <= 140 ? (BOLETO_DELA.test(f) ? f.match(CRIA_BOLETO) : null) ?? f.match(BOLETO_A_PAGAR) : null;
  return cria && t.slice(cria[0].length).replace(/,? *\b(?:pra|para) (?:(?:mim|eu)(?: pagar)?|pagar)\b/i, "").replace(/^(boletos?) de ((?:r\$ ?)?\d[\d.,]*\d(?: reais)?),? (d[aeo]s? (?:minha |meu )?[a-zà-ÿ]+)/i, "$1 $3 de $2").replace(/(\d)[, ]+(?=dia \d)/i, "$1, vence ");
}
/** "Boleto de 80 pra eu pagar dia 20": ainda vai pagar. */
const BOLETO_A_PAGAR = /^(?:(?:chegou|veio|recebi|tenho) )?(?:um |o |outro |meu )?(?=boletos? .*\b(?:pra|para) (?:(?:eu|mim) )?pagar,? dia \d{1,2}(?:\/\d{1,2})?(?: de [a-z]+)?[.! ]*$)/;
const CRIA_BOLETO = new RegExp(String.raw`${PEDE}(?:(?:quero|queria|preciso) )?(?:me )?(?:ger[ae]r?|emit[aei]r?|faz|faca|fazer|cri[ae]r?|mont[ae]r?) (?:um |o |outro )?(?=boleto)`);

/** O que ela conta que já entrou, no mesmo pedido: "emite uma nota de 1500, recebi hoje da Ana", "gera um recibo de 900, o inquilino me pagou". */
const JA_ENTROU = /\b(?:recebi|caiu|entrou|(?:me )?pag(?:ou|aram)|(?:me )?depositou|depositaram)\b/;
const NEGA_QUE_ENTROU = /\b(?:nao|nunca|nem)\b(?: [a-z]+){0,3}? (?:recebi|caiu|entrou|pag(?:ou|aram)|depositou|depositaram)\b/;
/** "Meu marido pagou a luz" não é dinheiro que entrou. */
const DA_FAMILIA = /\b(?:marido|esposa|mulher|namorad[oa]|pai|mae|filh[oa]|irma[o]?)\b.*(?<!\bme )\bpagou\b/;
/** Só uma parte, um dia, ou quem ela é ("pra cliente que me pagou mês passado"): não dá para saber quanto entrou agora. */
const NAO_E_CERTO = /\b(?:nao|nem|ainda|quando|se|vai|vou|falta|metade|parte|sinal|entrada|parcela|menos|passad[oa]|(?:pr[ao]|para) [a-z ]+ que (?:ja )?(?:me )?pag(?:ou|aram))\b/;
const GENTE = String.raw`(?!(?:el[ea]s?|voce|me|ja|que|hoje|ontem|agora|um|uma|servico|trabalho|valor|dinheiro|pix|pagamento)\b)([a-z]+(?: (?!(?:hoje|ontem|agora|ja|me|pra|por|no|na|e|pelo|pela)\b)[a-z]+){0,2})`;
const DE_QUEM = [new RegExp(String.raw`\b(?:recebi|caiu|entrou)\b(?: (?:hoje|ontem|agora|ja|tudo|isso|o|pagamento|pix|dinheiro|valor))* d[aeo]s? ${GENTE}`), new RegExp(String.raw`(?:^|[\s,.])(?:[ao]s? |minhas? |meus? )*${GENTE} (?:(?:ja|hoje|ontem|agora) )*(?:me )?(?:pag(?:ou|aram)|depositou|depositaram)\b`)];
/** Onde acaba uma coisa e começa outra: "…, recebi hoje da Ana e gastei 50 no mercado". */
const OUTRA_COISA = /[,;!?\n]+\s*(?!\d)|\.\s+|\s+(?:e|mas)\s+(?=(?:(?:ja|hoje|ontem|eu|me|tambem|preciso|quero) )*(?:gastei|comprei|paguei|recebi|caiu|entrou|guardei|emit|ger[ae]|faz|cri[ae]|el[ea] |[ao] ))/g;
/**
 * O ganho que veio junto do pedido, do jeito que o app lê ("recebi 1500 de Ana"), e o que ela contou além dele. O valor é o do pedido, e
 * nunca o de outra coisa da mensagem ("gastei 50 no mercado e gera um recibo pra Ana, ela pagou"). `entrou` vazio: ela disse que recebeu,
 * e não dá para saber quanto. Null: não disse, ou já disse por inteiro ("recebi 1500 da Ana e preciso emitir a nota").
 */
export function recebeuNoPedido(texto: string, valores: (x: string) => number[]): { entrou: string; resto: string } | null {
  const t = texto.trim(), f = fold(t);
  if (f.length !== t.length || !JA_ENTROU.test(f)) return null;
  const partes: string[] = []; let de = 0;
  for (const m of [...f.matchAll(OUTRA_COISA), null]) { const p = t.slice(de, m?.index ?? t.length).trim(); if (p) partes.push(p); if (m) de = m.index + m[0].length; }
  const pede = (p: string) => Boolean(pedeOQueNaoFaz(p)?.sempre), disse = (p: string) => { const x = fold(p); return JA_ENTROU.test(x) && !NEGA_QUE_ENTROU.test(x) && !DA_FAMILIA.test(x) && (pede(p) || !/\d/.test(x) || !/\b(?:recebi|caiu|entrou)\b/.test(x)); };
  const deste = partes.filter((p) => pede(p) || disse(p)), outros = partes.filter((p) => !deste.includes(p)), resto = outros.join(", ");
  if (!deste.some(disse) || outros.some((p) => /\b(?:recebi|caiu|entrou)\b.*\d/.test(fold(p)))) return null;
  const doGanho = valores(deste.filter((p) => !pede(p)).join(", ")), v = [...new Set(doGanho.length ? doGanho : valores(deste.join(", ")))], dito = deste.join(", "), x = fold(dito);
  if (v.length !== 1 || NAO_E_CERTO.test(x)) return { entrou: "", resto };
  const m = DE_QUEM.map((re) => x.match(re)).find(Boolean), quem = m ? dito.slice(x.indexOf(m[1], m.index)).slice(0, m[1].length) : "";
  return { entrou: `recebi ${String(v[0]).replace(".", ",")}${quem ? ` de ${quem.charAt(0).toUpperCase()}${quem.slice(1)}` : ""}${/\bontem\b/.test(x) ? " ontem" : ""}`, resto };
}
export const NAO_ANOTEI_O_QUE_RECEBEU = "O que você recebeu eu não anotei. Me manda só isso, assim: *recebi 200 da Ana*.";

/** As contas dela que o pedido cita: em "faz o pix do aluguel 950", o aluguel. */
export const contasNoPedido = (pediu: string, contas: readonly string[]): string[] => {
  const dito = fold(pediu).split(/[^a-z0-9]+/);
  return contas.filter((c) => { const p = fold(c).split(/[^a-z0-9]+/).filter((x) => x.length > 2); return p.length > 0 && p.every((x) => dito.includes(x)); });
};

/** "Faz um pix de 50 pra ana e me diz quanto posso gastar": os 50 são do Pix, e não uma compra que ela quer fazer. */
export const pedePix = (texto: string): boolean => Boolean(pedidoNaMensagem(texto)?.pix);

const NEGOU = /\b(?:nao|nem|nunca)\b(?: [a-z]+){0,3}? (?:faco|fazer|consigo|posso|mexo|mexer|movimento|transfiro|transferir|mando|envio|pago|pagar|invisto|abro|peco|empresto|entro|acesso|ligo|falo|negocio|declaro|compro|gero|gerar|emito|emitir)\b/;
const frases = (t: string) => t.split(/(?<=[.!?])\s+/);
/** Quem respondeu já disse que isso o app não faz? */
export const jaAvisou = (resposta: string): boolean => frases(fold(resposta).replace(/\*/g, "")).some((x) => NEGOU.test(x));
/** Sem as frases dele sobre o pedido: quem avisa é o app, uma vez só. */
export const semOAviso = (resposta: string): string => frases(resposta).filter((x) => !NEGOU.test(fold(x).replace(/\*/g, "")) && !/\b(?:pix|transfer\w*)\b/.test(fold(x))).join(" ");

/** Para as instruções: "fazer Pix ou transferência (perto: lembrar no dia e na hora)". */
export const naoFazEmTexto = (): string => NAO_FAZ.map((x) => `${x.pede} (perto: ${x.perto})`).join("; ");

const ALVO = String.raw`(?:(?:fazer|faco|fazendo|faca|mandar|mando|mande|enviar|envio|envie|agendar|agendo) (?:o |um |esse |seu |a |uma |essa |sua )?(?:pix|ted|transferencia|pagamento)|(?:transferir|transfiro|transferindo|transfira)|(?:pagar|pago|pagando|pague|quitar|quito) (?:o |a |os |as |seu |sua |seus |suas |esse |essa |isso|ele|ela|tudo|para voce|por voce|pra voce)|(?:investir|invisto|investindo|invista|aplicar|aplico|aplique) (?:o |a |os |as |seu |esse |isso|para voce|por voce|pra voce|r\$|\d)|(?:abrir|abro|abrindo|abra) (?:a |uma |sua )?conta|(?:ligar|ligo|ligue|falar|falo|fale|negociar|negocio|negocie) (?:para|pra|pro|com|direto com) (?:o |a |seu |sua )?(?:banco|loja|operadora|nubank|itau|bradesco|santander|caixa|inter)|(?:gerar|gero|gerando|gere|emitir|emito|emitindo|emita) (?:o |um |a |uma |seu |sua )?(?:boleto|nota|recibo)|(?:aumentar|aumento|aumente|liberar|libero|libere) (?:o |seu )?limite|(?:emprestar|empresto|empreste)|(?:pedir|peco|peca|chamar|chamo|chame) (?:o |um |a |uma |seu )?(?:uber|ifood|carro|comida|pizza|cartao))`;
const PROMESSA = new RegExp(String.raw`(?<!\bn(?:ao|em) (?:eu )?)\b(?:vou|irei|posso|consigo|deixa que eu|quer que eu|se quiser,? eu|eu|(?:ja )?(?:estou|to)) (?:(?:ja|te|lhe|agora|sim|mesmo|tambem|isso|ate) )*${ALVO}\b`);
/** "Pronto, abri o modo teste", "saí do teste": quem abre e fecha é o app (modoTeste.ts). O período de teste grátis é outra coisa. */
const MEXEU_NO_TESTE = /\b(?:abri|abrimos|abrindo|abrir|entrei|entramos|entrou|entrando|entrar|ativei|ativando|liguei|ligando|iniciei|iniciando|comecei|comecando|coloquei|sai|saiu|saimos|saindo|sair|fechei|fechando|fechar|encerrei|encerrando|desliguei|desativei|esta|estamos|estou|ta|to) (?:(?:voce|agora|ja|o|do|no|em|a|na|da|uma|seu|sua) )*(?:modo (?:de )?testes?|conta de testes?)\b|\b(?:modo (?:de )?testes?|conta de testes?) (?:(?:ja|agora|esta|ta|foi|ficou) )*(?:abert|ativ|ligad|iniciad|fechad|encerrad|desligad|desativad)|\b(?:abri|entrei|entramos|sai|saimos|fechei|encerrei|desliguei) (?:(?:voce|agora|ja|o|do|no|em) )*teste\b(?! (?:gratis|gratuito|de|da|do)\b)/;
/** A resposta promete o que o app não faz? "Vou fazer o Pix", "quer que eu pague a luz?". "Não consigo fazer o Pix" não promete. */
export const prometeOQueNaoFaz = (resposta: string): boolean => { const f = fold(resposta).replace(/\*/g, ""); return PROMESSA.test(f) || MEXEU_NO_TESTE.test(f); };
