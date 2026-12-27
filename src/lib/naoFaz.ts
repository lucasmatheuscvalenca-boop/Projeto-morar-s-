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
];

/** Em que lugar da lista está o pedido: 0 é Pix ou transferência, 1 é pagar conta. */
const qual = (p: NaoFaz): number => NAO_FAZ.findIndex((x) => x.pede === p.pede);
const PARA_GUARDAR = /\b(?:pr[ao]|para(?: [ao])?) (?:(?:minha|meu|conta|a) )*(poupanca|caixinha|cofrinho|porquinho|reserva)\b/;
/** "faz um pix de 50 pro João", "paga meu boleto", "investe 500 pra mim": null quando não é um pedido desses. */
export function pedeOQueNaoFaz(texto: string): NaoFaz | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim();
  if (!f || f.length > 140 || /\n/.test(texto.trim())) return null;
  // "pedir pizza sexta 60", "pagar a luz dia 20": é ela falando dela mesma
  if (/^[a-z]+(?:ar|er|ir) /.test(f)) return null;
  // "peça carro 300", "compra roupa 120": é o nome do que ela comprou, com o valor. "Peça um carro" é pedido
  if (/^(?:pecas?|compras?) (?!uma? |[ao]s? |.* (?:pra|para|por) mim\b)[a-z ]+ (?:r\$ ?)?\d/.test(f)) return null;
  // "como pago meu boleto?", "me lembra de fazer um pix", "fiz", "já paguei": é outra conversa
  if (/\b(?:lembr\w+|avis\w+|posso|devo|como|onde|quando|quanto|fiz|paguei|mandei|transferi)\b/.test(f)) return null;
  const p = NAO_FAZ.find((x) => x.re.test(f)) ?? null, para = p && qual(p) === 0 ? f.match(PARA_GUARDAR) : null;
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

export interface PedidoNoMeio { /** o que o app responde, uma vez cada */ texto: string; /** pediu Pix ou transferência */ pix?: true; /** o que ela manda se já tiver feito ("guardei 100") */ anotar?: string; /** só o pedido */ pediu: string; /** o que ela contou além dele, que o app anota */ resto: string }
/** `contas`: as dela, pelo nome. `leuGasto`: quem lê a conversa entendeu esse pedaço como um gasto ("compra roupa pra mim 120"). */
interface Sabe { contas?: readonly string[]; leuGasto?: (pedaco: string) => boolean }

const oQueDiz = (p: NaoFaz): Pick<PedidoNoMeio, "texto" | "pix" | "anotar"> => ({ texto: p.texto, ...(qual(p) === 0 ? { pix: true as const } : {}), ...(p.anotar ? { anotar: p.anotar } : {}) });
/**
 * O pedido do que o app não faz, no começo, no meio ou no fim da mensagem: "gastei 20 no uber e manda um pix de 50 pra ana"
 * tem um gasto de 20 e um pedido. Null: não pediu nada disso. O Pix é sempre pedido; o resto pode ser um gasto (`leuGasto`).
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
    if (!p || (qual(p) !== 0 && sabe.leuGasto?.(linha.slice(0, fim)))) continue;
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

/** As contas dela que o pedido cita: em "faz o pix do aluguel 950", o aluguel. */
export const contasNoPedido = (pediu: string, contas: readonly string[]): string[] => {
  const dito = fold(pediu).split(/[^a-z0-9]+/);
  return contas.filter((c) => { const p = fold(c).split(/[^a-z0-9]+/).filter((x) => x.length > 2); return p.length > 0 && p.every((x) => dito.includes(x)); });
};

/** "Faz um pix de 50 pra ana e me diz quanto posso gastar": os 50 são do Pix, e não uma compra que ela quer fazer. */
export const pedePix = (texto: string): boolean => Boolean(pedidoNaMensagem(texto)?.pix);

const NEGOU = /\b(?:nao|nem|nunca)\b(?: [a-z]+){0,3}? (?:faco|fazer|consigo|posso|mexo|mexer|movimento|transfiro|transferir|mando|envio|pago|pagar|invisto|abro|peco|empresto|entro|acesso|ligo|falo|negocio|declaro|compro)\b/;
const frases = (t: string) => t.split(/(?<=[.!?])\s+/);
/** Quem respondeu já disse que isso o app não faz? */
export const jaAvisou = (resposta: string): boolean => frases(fold(resposta).replace(/\*/g, "")).some((x) => NEGOU.test(x));
/** Sem as frases dele sobre o pedido: quem avisa é o app, uma vez só. */
export const semOAviso = (resposta: string): string => frases(resposta).filter((x) => !NEGOU.test(fold(x).replace(/\*/g, "")) && !/\b(?:pix|transfer\w*)\b/.test(fold(x))).join(" ");

/** Para as instruções: "fazer Pix ou transferência (perto: lembrar no dia e na hora)". */
export const naoFazEmTexto = (): string => NAO_FAZ.map((x) => `${x.pede} (perto: ${x.perto})`).join("; ");

const ALVO = String.raw`(?:(?:fazer|faco|fazendo|faca|mandar|mando|mande|enviar|envio|envie|agendar|agendo) (?:o |um |esse |seu |a |uma |essa |sua )?(?:pix|ted|transferencia|pagamento)|(?:transferir|transfiro|transferindo|transfira)|(?:pagar|pago|pagando|pague|quitar|quito) (?:o |a |os |as |seu |sua |seus |suas |esse |essa |isso|ele|ela|tudo|para voce|por voce|pra voce)|(?:investir|invisto|investindo|invista|aplicar|aplico|aplique) (?:o |a |os |as |seu |esse |isso|para voce|por voce|pra voce|r\$|\d)|(?:abrir|abro|abrindo|abra) (?:a |uma |sua )?conta|(?:ligar|ligo|ligue|falar|falo|fale|negociar|negocio|negocie) (?:para|pra|pro|com|direto com) (?:o |a |seu |sua )?(?:banco|loja|operadora|nubank|itau|bradesco|santander|caixa|inter)|(?:aumentar|aumento|aumente|liberar|libero|libere) (?:o |seu )?limite|(?:emprestar|empresto|empreste)|(?:pedir|peco|peca|chamar|chamo|chame) (?:o |um |a |uma |seu )?(?:uber|ifood|carro|comida|pizza|cartao))`;
const PROMESSA = new RegExp(String.raw`(?<!\bn(?:ao|em) (?:eu )?)\b(?:vou|irei|posso|consigo|deixa que eu|quer que eu|se quiser,? eu|eu|(?:ja )?(?:estou|to)) (?:(?:ja|te|lhe|agora|sim|mesmo|tambem|isso|ate) )*${ALVO}\b`);
/** A resposta promete o que o app não faz? "Vou fazer o Pix", "quer que eu pague a luz?". "Não consigo fazer o Pix" não promete. */
export const prometeOQueNaoFaz = (resposta: string): boolean => PROMESSA.test(fold(resposta).replace(/\*/g, ""));
