// Quando não há ninguém para pensar (o Claude falhou ou o teto acabou), o app só anota o que está claro: um gasto que a
// pessoa contou que fez, um dinheiro que ela disse que recebeu, ou o curto "padaria 14". O resto vira uma pergunta curta.
// Antes "meu pai deposita 400 pra mim" e "tô devendo 1.800" viravam gasto. Função pura, testada em tests/anotacao-clara.test.ts.
import { numerosDaPergunta, soComSinal } from "./parser";
import type { Intent } from "./parser";
import { totalEParcela } from "./parcelaETotal";
import { parseValor } from "./money";
import { categorizar } from "./categorias";
import { fold } from "./text";

const ANOTA = new Set<Intent["kind"]>(["gasto", "contaFixa", "recebimento", "pagar", "ganhoFixo"]);
/** Já aconteceu, e foi ela: "gastei", "acabei de pagar", "compramos". */
const EU_GASTEI = /\b(?:gast(?:ei|amos)|pag(?:uei|amos)|compr(?:ei|amos)|torrei|desembolsei|quitei|tomei|comi|bebi|almocei|jantei|lanchei|abasteci|botei|coloquei|pus|deixei|mandei|enviei|transferi|dei|passei|levei|perdi|assinei|parcelei|adiantei|rachei|peguei|pedi|saquei|morri em|fiz um (?:pix|acordo)|tive um gasto|gasto de|pix de|pago)\b/;
/** Um dinheiro que entrou, dito por ela. */
const EU_RECEBI = /\b(?:receb(?:i|emos)|ganh(?:ei|amos)|vendi|faturei|me (?:deu|deram|pagou|pagaram|passou|mandou|devolveu|reembolsou)|caiu|cairam|entrou|entraram|veio|depositou|depositaram|pingou|estornou|fiz \d+)\b/;
/** "comissão 800 Pedro", "estorno uber 4,98": o começo já diz que é dinheiro que entra. */
const DE_ENTRADA = /^(?:(?:n?esse|n?este) mes,? )?(?:(?:e|mais|um|uma|o|a|meu|minha) )*(?:participacao|plr|bico|freela|plantao|horas? extras?|ajuda de custo|bonificacao|premiacao|estorno|devolucao|comissao|reembolso|salario|bonus|premio|gorjeta|deposito|adiantamento|ferias|rescisao|restituicao|venda|vendas|decimo|13)\b/;
/** Só o valor, com o jeito de pagar: "57,80", "foi 250 no débito", "mais 12". */
const SO_VALOR = /^(?:(?:e |ah |oi |foi |foram |deu |mais |hoje |ontem |so |tipo |gastei |paguei |uns |umas |de |por |total )*)(?:r\$ ?)?\d[\d.,]*(?: ?(?:reais|real|conto|contos|pila|pilas|mango|mangos|mil))?(?: (?:e \d{1,2} centavos|hoje|ontem|agora|no|na|em|pix|debito|credito|cartao|dinheiro|especie|a vista|cedo|de manha|a noite))*$/;
/** Palavras que não estão no nome de um gasto nem de uma conta: a frase conta outra coisa. */
const NAO_E_NOME = /^(?:n?esse|n?este) mes\b|\b(?:vem|vir|que|q|eu|ele|eles|elas|voce|vc|vcs|me|mim|mas|nao|ou|se|sera|porque|pq|entre|cada|quanto|quando|quem|acho|acha|talvez|geralmente|costuma\w*|varia\w*|era|eram|foi|foram|deram|vai|vou|vao|cai|caem|caiu|entra|entram|recebe|recebo|recebemos|recebendo|ganho|ganha|tiro|tira|paga|pagou|pagam|pede|pediu|pediram|devem|deve|devo|deposita|depositam|depositar|mandam|manda|passa|passam|ajuda com|ajudam|quer|quero|qro|queria|gostaria|preciso|tenho|tem|to|tou|estou|esta|ta|sou|moro|nasci|acordei|achei|faz|fez|faco|fazem|termina|comeca|vi|vendo|trabalho|rodei|esquece|agora|emprestad\w+|empresta|encaro|meta|limite|parcelando|parcelar|financiar|pensando)\b| (?:da|de|do|em|no|na|por|e|um|uma)$/;
/** Conta uma coisa que não foi um gasto nem um ganho, mesmo com o verbo certo: "quase gastei", "voltei com 12", "faltou 50". */
const NAO_FOI = /\b(?:quase (?:gastei|comprei|paguei|recebi)|desisti|(?:eu )?ia (?:gastar|comprar|pagar)|volt(?:ei|amos) com|descontaram|descontou|veio (?:errad\w+|faltando|a menos|menor)|falt(?:ou|aram)|(?:de|a cada) \d{1,2} em \d{1,2} dias|a cada \d{1,2} dias|toda (?:segunda|terca|quarta|quinta|sexta)|todo (?:sabado|domingo)|aumentou|subiu|encareceu|baixou|abaixou|diminuiu|mais (?:barat|car)[oa]|adiantad[oa])\b|\bcom (?:r\$ ?)?\d[\d.,]* (?:reais )?de (?:multa|juros)\b/;
/** "recebi a conta de luz, 190", "recebi uma multa de 130": chegou uma conta para pagar, não dinheiro. */
export const CHEGOU_UMA_CONTA = /\b(?:recebi|chegou|veio) (?:hoje |ontem )?(?:a|o|um|uma|minha|meu) (?:conta|boleto|fatura|multa|cobranca|notificacao|carta|intimacao|guia|carne)\b/;
/** "minha internet caiu", "caiu meu cabelo": não é dinheiro. */
export const CAIU_OUTRA_COISA = /\b(?:internet|luz|energia|forca|sinal|sistema|site|aplicativo|celular|telefone|ficha|cabelo|dente|rede|wi-?fi|chuva|ligacao|chamada|temperatura)\b/;

/**
 * O número que não é dinheiro: a hora ("a reunião é às 15"), o ano ("meu irmão é de 1998"), o quarto, a sala, a nota, o
 * tamanho. Tem a forma de "padaria 14", e virava gasto. Null: pode ser dinheiro.
 */
export function numeroDeOutraCoisa(texto: string): "hora" | "outro" | null {
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  if (!/\d/.test(f) || /r\$|,\d{2}$|\b(?:reais|real|contos?|pilas?|gastei|paguei|comprei|custou|custa|custam|recebi|ganhei)\b/.test(f)) return null;
  const hora = f.match(/\b(?:as|pelas|ate as) (\d{1,2})(?:h\d{0,2}|:\d{2}| ?(?:horas?|hs?)| (?:e meia|em ponto|da (?:manha|tarde|noite)))*$/);
  if (hora && Number(hora[1]) <= 24) return "hora";
  if (/\b(?:e|eh|era|desde|nasceu em|nasceu|nasci em|nasci|foi em|la de)(?: de)? (?:19\d{2}|20[0-3]\d)$/.test(f)) return "outro";
  // "divide a conta do restaurante em 4", "eu uso o 50 30 20": são partes, e não reais
  if (/^(?:pode )?(?:divid|rach|repart)\w+\b\D*\b(?:em|por|entre|pra|para) \d{1,2}(?: pessoas| amigos| partes)?$/.test(f) || /\b50\W{0,3}(?:e )?30\W{0,3}(?:e )?20\b/.test(f)) return "outro";
  const N = "(?:(?:e|eh|foi|ficou|deu|numero|n|o|a|do|da) )*\\d{1,4}$";
  if (new RegExp(`(?:^|\\b(?:n[oa]|d[oa]|o|a|meu|minha|nosso|nossa|e|eh) )(?:quarto|sala|linha|capitulo|pagina|andar|placar|prazo|portao|poltrona|assento|questao|exercicio|versiculo|nivel|fase|episodio|temporada|turma|canal|ficha|plataforma|corredor|versao|grau) ${N}`).test(f)) return "outro";
  // "meu sapato é 38" é o número que ela calça; "o sapato foi 380" é o preço
  if (/^(?:(?:o|a|e|eu|meu|minha|seu|sua) )*(?:sapato|tenis|calcado|pe|camisa|calca|manequim|tamanho|aro|anel|sutia|numero|idade|vez|posicao|colocacao)(?: d(?:ele|ela|o|a|e|os|as)(?: [a-z]+)?)? (?:e|eh|foi|deu|ficou) (?:de |o |a )?\d{1,2}(?:[.,]\d)?$/.test(f)) return "outro";
  // a nota vai até 10; "a nota do mercado foi 85" é a compra
  if (/^(?:(?:o|a|e|eu|meu|minha|seu|sua) )*(?:nota|media)(?: d(?:ele|ela|o|a|e|os|as)(?: [a-z]+)?)? (?:e|eh|foi|deu|ficou) (?:de )?(?:10|\d(?:[.,]\d{1,2})?)$/.test(f)) return "outro";
  return null;
}
/** "o jogo foi 3", "a fila tá 40": alguma coisa é um número, e o app não conhece essa coisa como gasto. */
export function podeNaoSerDinheiro(texto: string): boolean {
  if (numeroDeOutraCoisa(texto)) return true;
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  // "saí do hospital 2", "cheguei no trabalho 8": a hora, quase sempre
  if (/^(?:(?:eu|ja|hoje|ontem|so) )*(?:sai|cheguei|voltei|entrei|acordei|levantei|dormi) [a-z ]{0,30}\d{1,2}$/.test(f)) return true;
  // "o bico deu 200", "a comissão do Pedro foi 800": é dinheiro que entra
  if (DE_ENTRADA.test(f) || E_ENTRADA.test(f)) return false;
  const m = f.match(/^(?:o |a |os |as |meu |minha )?([a-z][a-z ]{1,30}?) (e|eh|sao|foi|foram|deu|ficou|ta|esta) (?:de |em )?\d[\d.,]*$/);
  return Boolean(m && !/^(?:hoje|ontem|tudo|total|hj|isso|la|ai|na verdade|verdade|certo|correto|valor|preco|nao|conta|a conta)$|\b(?:certo|correto|valor|preco)$/.test(m[1]) && categorizar(m[1]) === "Outros");
}

/** O dinheiro é dela, não um gasto. */
const E_ENTRADA = /\b(?:comissionamento|seguro.?desemprego|salario|aposentadoria|adiantamento|reembolso|participacao|bolsa familia|bico|freela\w*|frila\w*|corridas (?:de|do|da|deram)|pensao que recebo|aluguel que recebo|tirei .{0,30}\bn[oa] (?:99|uber|ifood|rappi|indrive|loggi|corrida|entregas?)|(?:pai|mae|marido|esposa|avo|tia|tio|irma|irmao|filh[oa]|namorad[oa]|ex|patrao|patroa|chefe|empresa|cliente)s? (?:me |que me |vai |vao |deposita|manda|mandam|paga|pagam|ajuda|passa))\b/;
/** Ainda não aconteceu, ou ela não tem certeza do valor. */
const INCERTO = /\b(?:nao lembro|nao sei se|sei la quanto|esses dias|nesses dias|ultimamente|semana que vem|mes que vem|ano que vem|metade|dividi|dividimos|vai ser|vai custar|vai ficar|sairia|custaria)\b/;
const NUMERO_FALADO = /\b(?:vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzent\w+|trezent\w+|quatrocent\w+|quinhent\w+|seiscent\w+|setecent\w+|oitocent\w+|novecent\w+)\b/;

const nomeDe = (i: Intent): string => ("descricao" in i && typeof i.descricao === "string" ? i.descricao : i.kind === "contaFixa" ? i.conta : i.kind === "recebimento" ? i.de : "");
const valorDe = (i: Intent): number | null => ("valor" in i && typeof i.valor === "number" ? i.valor : null);

/** Os valores em dinheiro da frase: sem as datas, as horas, as vezes, os pesos e o 13º. */
export function valoresDaFrase(texto: string): number[] {
  const f = fold(numerosDaPergunta(texto))
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, " ")
    .replace(/\bdias? \d{1,2}(?:o|º)?(?:(?:,| e| ou| a) \d{1,2}(?![\d.,]*\d))*\b/g, " ")
    .replace(/\b(?:as|das|ate as) \d{1,2}(?:h\w*|:\d{2})?\b|\b\d{1,2}(?:h\d{0,2}|:\d{2})\b/g, " ")
    .replace(/\bparcel\w+ em \d{1,2}\b|\bn[oa] 99\b|\b(?:de )?\d{1,2} em \d{1,2} (?:dias|meses|semanas)\b/g, " ")
    .replace(/\b13 ?(?:o|º|°)?(?= salario| em |$)|(?<=\b(?:do|de|o|meu|no) )13 ?(?:o|º|°)?(?=\s*(?:$|[,;?!]|\.(?!\d)|dia\b|de \d|foi\b|e\b|que\b|caiu\b|veio\b|entrou\b))|\bdecimo terceiro\b/g, " ")
    .replace(/\d+(?:[.,]\d+)? ?(?:%|por cento)/g, " ")
    .replace(/\b(?:em |de |ate )?\d{1,3} ?(?:x|vezes|parcelas|prestacoes|meses|anos|pessoas|clientes|corridas|entregas|plantoes|diarias|dias|semanas|kg|kilos?|quilos?|litros?|gb|km|polegadas|un|unidades|ingressos|episodios|minutos?|min|horas?|amig[oa]s|convidad[oa]s|gols|pontos|paginas|capitulos|filh[oa]s|criancas)\b(?: de)?/g, " ");
  const out: number[] = [];
  for (const m of f.matchAll(/(?<![a-z\d.,])(\d[\d.,]*)( ?mil\b| ?k\b)?(?: (?:reais )?e (\d{1,2}) centavos)?(?![a-z\d])/g)) {
    const v = parseValor(m[1].replace(/[.,]+$/, ""));
    if (v == null) continue;
    out.push(Math.round((v * (m[2] ? 1000 : 1) + (m[3] ? Number(m[3]) / 100 : 0)) * 100) / 100);
  }
  return out;
}

/** "almoço 28 janta 35 café 9": vários gastos sem vírgula. Um pedaço para cada nome com o seu valor. */
export function listaSemVirgula(texto: string): string[] | null {
  const t = texto.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const f = fold(t);
  if (f.length !== t.length || !/^(?:(?:e |, ?)?[a-z][a-z ]{1,24} (?:r\$ ?)?\d{1,5}(?:[.,]\d{1,2})?(?: reais| conto)?(?:,? |$)){2,12}$/.test(f)) return null;
  if (EU_RECEBI.test(f) || E_ENTRADA.test(f) || INCERTO.test(f)) return null;
  const partes = [...f.matchAll(/(?:e |, ?)?([a-z][a-z ]{1,24} (?:r\$ ?)?\d{1,5}(?:[.,]\d{1,2})?)(?: reais| conto)?(?:,? |$)/g)];
  const nomes = partes.map((m) => m[1].replace(/ (?:r\$ ?)?[\d.,]+$/, ""));
  if (nomes.some((n) => NAO_E_NOME.test(n) || /\b(?:dia|dias|em|de|do|da|ate|as|por|no|na)$/.test(n))) return null;
  return partes.map((m) => t.slice(m.index! + m[0].indexOf(m[1]), m.index! + m[0].indexOf(m[1]) + m[1].length));
}

/** "minha irmã recebeu 2000", "o João gastou 40": não é dela. */
export const FOI_OUTRO = /\b(?:minha|meu|a|o) [a-z]{2,15} (?:tambem )?(?:gastou|pagou|comprou|torrou|recebeu|ganhou)\b/;
/** Faz tempo: não é do mês. */
const FAZ_TEMPO = /\b(?:ano passado|anos? atras|(?:ha|faz) (?:\d+|uns|muitos|varios) anos|antigamente|naquel[ea] (?:epoca|tempo)|na epoca|quando (?:eu )?(?:era|tinha|morava|trabalhava|estudava)|retrasado)\b/;

/** Está claro o bastante para anotar sem ninguém conferir? */
export function anotacaoClara(texto: string, itens: Intent[]): boolean {
  const anota = itens.filter((i) => ANOTA.has(i.kind));
  if (!anota.length) return true;
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  // "Pix João +500,00", "-80,00": o sinal do banco já diz se entrou ou saiu
  if (/[-+−]/.test(texto) && itens.every((i) => i.kind === "gasto" || i.kind === "recebimento") && soComSinal(texto)) return true;
  // "paguei a luz do mês que vem": já pagou, e o mês é o da conta
  const semOMes = itens.every((i) => i.kind === "pagar") ? f.replace(/ d[eo] (?:mes que vem|proximo mes)\b/, "") : f;
  if (INCERTO.test(semOMes) || podeNaoSerDinheiro(texto)) return false;
  const deTodaSemana = anota.every((i) => i.kind === "contaFixa" && (i.semana != null || i.anual != null));
  if (NAO_FOI.test(f) && !deTodaSemana) return false;
  // "gastei 22 na padaria e minha irmã gastou 30": o dela não é daqui
  if (FOI_OUTRO.test(f)) return false;
  // todo valor que ela disse tem de estar em algum lançamento: "almoço 28 janta 35" não pode virar só um deles
  // (o empréstimo com o nome de quem deve também guarda o valor dele: "recebi 50 da Ana e emprestei 30 pro Bruno")
  const ditos = valoresDaFrase(texto), guardados = [...anota, ...itens.filter((i) => i.kind === "emprestimo" && i.pessoa && i.valor > 0)].map(valorDe).filter((v): v is number => v != null);
  const vezes = [...f.matchAll(/\b(\d{1,2}) ?(?:x|vezes|parcelas)\b/g)].map((m) => Number(m[1]));
  const igual = (a: number, b: number) => Math.abs(a - b) < 0.006;
  // "87 e 50" na farmácia é 87,50
  const comCentavos = (g: number) => ditos.some((a) => ditos.some((b) => b < 100 && igual(g, a + b / 100)));
  const temValor = (v: number) => guardados.some((g) => igual(g, v) || vezes.some((n) => Math.abs(g - v * n) < 0.02 * n || Math.abs(g * n - v) < 0.02 * n) || (comCentavos(g) && (igual(Math.floor(g), v) || igual(Math.round((g % 1) * 100), v))));
  // e o contrário: o que vai ser guardado foi dito ("tenho 13º em dezembro" não é um ganho de R$ 13)
  if (guardados.some((g) => !ditos.some((v) => igual(g, v) || vezes.some((n) => Math.abs(g - v * n) < 0.02 * n || Math.abs(g * n - v) < 0.02 * n)) && !comCentavos(g))) return false;
  // "2 pastel 16", "3 cervejas 27": o número pequeno na frente do nome é a quantidade; "2 camisas de 60" pode ser 60 cada
  // ("almoço 22 janta 35": ali o 22 é o preço do almoço)
  const quantas = [...f.matchAll(/(?:^|\b(?:comprei|peguei|pedi|comi|bebi|tomei|gastei|paguei|levei|com|de|em|e|mais|foi|foram|deu)\s)(\d{1,2}) (?!de |mil|reais|real|conto|pila|no |na |em |e |com |do |da )[a-z]{3,}/g)].map((m) => Number(m[1]));
  if (/\b\d{1,2} (?!de |mil|reais|conto|pila|no |na |em |e |com |do |da |x )[a-z]{3,}(?: [a-z]+)? (?:de|a|por) (?:r\$ ?)?\d/.test(f) && !vezes.length) return false;
  const soltos = ditos.filter((v) => !temValor(v));
  if (soltos.some((v) => !quantas.includes(v))) return false;
  if (NUMERO_FALADO.test(fold(numerosDaPergunta(texto)))) return false;
  const gastei = EU_GASTEI.test(f), recebi = EU_RECEBI.test(f);
  // "salário dia 5 e uma ajuda dia 15" com um valor só: falta o outro
  const comDia = new Set([...f.matchAll(/\bdia (\d{1,2})\b/g)].map((m) => m[1])).size;
  if (anota.every((i) => i.kind === "ganhoFixo") && comDia > anota.length) return false;
  return anota.every((i) => {
    const nome = fold(nomeDe(i)).replace(/ \(dia \d+\)$/, "").trim(), estranho = NAO_E_NOME.test(nome) || nome.split(" ").length > 6;
    if (i.kind === "recebimento" && (CHEGOU_UMA_CONTA.test(f) || (valorDe(i) == null && CAIU_OUTRA_COISA.test(nome)))) return false;
    if (i.kind === "ganhoFixo" && /^(?:esse|este|nesse|neste) mes\b|\bdescont/.test(nome)) return false;
    // "paguei 3 meses de academia, 270": a conta do mês é 90, e os outros dois sumiriam
    if (i.kind === "pagar" && /\b\d{1,2} (?:meses|mensalidades|parcelas)\b/.test(f)) return false;
    // "recebi 1.150 de comissão e paguei a luz": são duas coisas, e o que entrou não pode sumir dentro da conta paga
    if (i.kind === "pagar" && /\b(?:recebi|ganhei|entrou|caiu|veio|deu)\b| e (?:o|a|os|as) /.test(nome)) return false;
    if (i.kind === "recebimento") return valorDe(i) == null ? recebi && !NAO_E_NOME.test(nome) && !/,|%|\bveio\b/.test(nome) && nome.split(" ").length <= 5 : ((recebi || (DE_ENTRADA.test(f) && !/\bagora\b|\bcostuma\b/.test(f))) && !/\b(?:mas|nao|esquece|aumentou|mudou|varia\w*|ja gastei|todo mes|cai e)\b/.test(nome));
    if (i.kind === "ganhoFixo") return !/\b(?:quinzena|semana|diaria|cliente|hora|mas|nao|umas?|uns|varia\w*|comissao de|comissoes|eu vender|total|duas vezes|assim)\b|%/.test(nome) && nome.split(" ").length <= 5;
    if (E_ENTRADA.test(f) && !gastei) return false;
    if (i.kind === "contaFixa") return !estranho && !/^(?:conta fixa|gasto|parcela)$/.test(nome) && !recebi;
    if (gastei && nome.split(" ").length > 6) return false;
    if (gastei) return !/\b(?:tenho que|tem que|vou|vai|amanha|me deve|me devem|cai|deposita)\b/.test(nome);
    if (i.kind === "pagar") return !estranho;
    return nome === "gasto" ? SO_VALOR.test(f) || /^(?:foi |deu )?(?:r\$ ?)?\d[\d.,]*(?: reais| conto)? (?:e )?mais \d/.test(f) : !estranho;
  });
}

/** Mais jeitos de contar que o dinheiro já andou, dela ou da conta: "custou 120", "saiu 90", "emprestei 50", "guardei 100". */
const JA_FOI = /\b(?:custou|custaram|saiu|sairam|ficou|ficaram|deu|deram|foi|foram|acabei de (?:gastar|pagar|comprar|receber|guardar)|emprestei|devolvi|guardei|juntei|poupei|economizei|investi|separei|reservei|gastamos|pagamos)\b/;
/** O pedaço é um plano, uma dúvida, uma vontade, um orçamento, ou diz que não aconteceu. */
const PLANO = /^(?:e )?(?:se|caso|quando|quanto|quantos|quantas|qual|sera|imagina)\b|\b(?:quase|ia|iria|queria|quero|gostaria|pretendo|poderia|posso|devo|teria|tivesse|talvez|sera que|se (?:eu|a gente)|orcamento|cotacao|febre|temperatura|pressao|placar|nota|prova)\b|\b(?:pens|sonh)\w+ (?:em|que)\b/;
const NEGOU = new RegExp(String.raw`\b(?:nao|n|nem|jamais|nunca)\s+(?:(?:eu|ainda|nem|mais|me|consegui) )*(?:${EU_GASTEI.source.slice(5, -3)}|${EU_RECEBI.source.slice(5, -3)}|${JA_FOI.source.slice(5, -3)})\b`);
/** "meu pai deu 500 pro meu irmão": o dinheiro é dos outros. */
const DOS_OUTROS = /^(?:(?:hoje|ontem|e|ai) )*(?:o |a )?(?:(?:meu|minha) )?(?:pai|mae|irma|irmao|marido|esposa|esposo|mulher|namorad[oa]|noiv[oa]|ex|prim[oa]|ti[oa]|avo|amig[oa]|chefe|vizinh[oa]|sogr[oa]|cunhad[oa]|filh[oa]|colega)\b(?!.*\b(?:me|mim|gente|comigo)\b)|\b(?:deu|deram) (?:r\$ ?)?\d\S* (?:reais )?(?:pra|pro|para) (?!mim\b|a gente\b|nos\b)/;
/** A resposta de quem leu termina perguntando do que ela contou ("foi no crédito?"). "Valeu a pena?" é só conversa. */
export const perguntaDoDinheiro = (resposta: string): boolean => /\b(?:anot|marc|registr|conta|gast|pag|compr|receb|ganh|guard|cart|pix|debito|credito|dinheiro|valor|parcel|vezes|hoje|ontem|dia|mes|dev|emprest|qual|quais|quant|quem|quando|onde|de que)\w*\b|r\$|\d/.test(fold(resposta).match(/[^.!?\n]*\?[\s*_.]*$/)?.[0] ?? "");
/** O número que conta coisas, e não reais: "mandei 3 currículos". */
const QUANTAS = /\b\d{1,3} (?!(?:reais|contos|pilas|mangos|paus|pratas|centavos|(?:n|d|a|pr)?[ao]s|mais|menos|depois|antes|mes)\b)[a-z]{2,}s\b/g;
/** "jantar com a Ana 90", "62 de uber pro aeroporto": a coisa conhecida e o valor, e mais nada no meio. */
const COISA_E_VALOR = /^(?:(?:um|uma|o|a) )?([a-z]{3,})(?: (?:com|de|da|do|pro|pra|no|na|em|e) [a-z ]+?)?(?: de)? (?:r\$ ?)?\d[\d.,]*(?: reais)?(?: hoje| ontem)?[.! ]*$|^(?:r\$ ?)?\d[\d.,]*(?: reais)? (?:com|de|no|na|em) (?:um |uma )?([a-z]{3,})(?: (?!.*\b(?:por (?:dia|mes|semana)|tod[oa]s?|amanha)\b)[a-z ]+)?[.! ]*$/;

/**
 * Ela contou uma coisa que aconteceu, com o valor: "gastei 40 com o João no bar", "caiu 350 de um freela", "fiz as unhas, 45". Quem leu
 * só comentar não basta: isto se anota, ou se pergunta. Pergunta, plano, "não gastei", o que faz tempo e o dinheiro dos outros não são.
 * Com uma pergunta no ar (`respondendo`), "800 no mercado" pode ser a resposta: só conta o que tem o verbo.
 */
export function contouComValor(texto: string, lidos: Intent[], hoje: string, ler: (t: string) => Intent[], respondendo = false): boolean {
  const t = numerosDaPergunta(texto).replace(/\s+/g, " ").trim(), f = fold(t), semCoisas = (x: string) => x.replace(QUANTAS, " ").replace(/\b\d a \d\b/g, " "), ano = Number(hoje.slice(0, 4));
  if (!valoresDaFrase(semCoisas(f)).length || numeroDeOutraCoisa(t) || FAZ_TEMPO.test(f) || [...f.matchAll(/\bem (20\d\d|19\d\d)\b/g)].some((m) => Number(m[1]) < ano)) return false;
  // cada pedaço por si: "gastei 200 no mercado, tá caro, né?" conta o gasto, e a pergunta é outra coisa
  const pedacos = f.replace(/\bnunca (?=[a-z]+ (?:tanto|tao)\b)/g, "").split(/(?<=[.!?;:])\s+|\n|(?<!\d),|,(?=\s)|\s(?:mas|so que|porque|pq)\s/).map((x) => x.trim()).filter(Boolean);
  // ("paguei 3 contas hoje, 400 no total": o valor vem logo depois)
  const conta = (x: string) => (EU_GASTEI.test(x) || EU_RECEBI.test(x) || JA_FOI.test(x)) && !PLANO.test(x) && !NEGOU.test(x) && !DOS_OUTROS.test(x), valor = (x = "") => !/\?$/.test(x) && valoresDaFrase(semCoisas(x)).length > 0;
  if (pedacos.some((x, i) => conta(x) && (valor(x) || (/^(?:(?:foi|deu|uns|umas|total|r\$) )*(?:r\$ ?)?\d/.test(pedacos[i + 1] ?? "") && valor(pedacos[i + 1]))))) return true;
  // sem o verbo junto do valor ("fiz as unhas, 45", "não gastei nada, só 20 de pão"): só o que o app lê com certeza, e que tem cara de gasto.
  // Numa frase só ("mercado uns 50", "cancela o uber 25"), não dá para saber se aconteceu: vale quem leu. "Outro uber 25" é a frase que o app ensina
  const seca = f.match(COISA_E_VALOR), coisa = seca?.[1] ?? seca?.[2];
  if (respondendo || (pedacos.length < 2 && !(coisa && categorizar(coisa) !== "Outros") && !/^(?:(?:e|mais) )?(?:outr[oa]|mais uma?) /.test(f)) || /\?/.test(f) || pedacos.some((x) => PLANO.test(x) || DOS_OUTROS.test(x))) return false;
  const certo = (x: string, xs: Intent[]) => { const c = lerComCerteza(x, xs, ler); return Boolean(c?.length && c.every((i) => i.kind === "recebimento" || (i.kind === "gasto" && (categorizar(i.descricao) !== "Outros" || (x === t && /r\$|\b(?:reais|contos?|pilas?)\b|,\d{2}\b/.test(f)))))); };
  return certo(t, lidos) || pedacos.some((x) => valor(x) && !NEGOU.test(x) && certo(x.replace(/^(?:so|foi) /, ""), ler(x.replace(/^(?:so|foi) /, ""))));
}

/** "fui no mercado e gastei 200, tá caro né?": o que ela contou, sem a pergunta. Null: não há as duas coisas. */
export function semAPergunta(texto: string): string | null {
  const t = texto.replace(/(?:^|(?<=[.!?;\n])\s*|[,;]\s+)(?:[^,;.!?\n]|[.,](?=\d))*\?+/g, "").replace(/\s+/g, " ").trim();
  return t && t !== texto.trim() && valoresDaFrase(t).length ? t : null;
}

/** O começo de cada pedaço que conta outra coisa que aconteceu: "…, mas já gastei 900", "… e paguei a luz". */
const OUTRO_PEDACO = /(?<!\b(?:ja|hoje|ontem|depois|eu|e|mas|ai|oi))(?:\s*[,;.]\s*|\s+)(?:(?:e|mas|ai|depois)\s+)?(?=(?:(?:ja|hoje|ontem|depois)\s+)?(?:gastei|paguei|comprei|recebi|ganhei|caiu|entrou|almocei|jantei|abasteci|peguei)\s)/g;

/** O pedaço sem número que também conta uma compra ("comprei pão"), o que não aconteceu ou uma pergunta: não é só história. */
const NAO_E_SO_HISTORIA = /\b(?:gastei|paguei|comprei|recebi|ganhei|caiu|entrou|almocei|jantei|lanchei|comi|pedi|abasteci|peguei|nao|se|ia|vou|vai|quase|talvez|acho)\b|\?/;

/** O que dá para anotar com certeza, lendo a frase de outros jeitos quando o primeiro mistura as coisas. Null: pergunte. */
export function lerComCerteza(texto: string, itens: Intent[], ler: (t: string) => Intent[]): Intent[] | null {
  if (!itens.some((i) => ANOTA.has(i.kind))) return itens;
  // "ano passado gastei 40 mil no carro": é história, e não um gasto deste mês
  if (FAZ_TEMPO.test(fold(texto))) return null;
  // "1.500 em 5x de 300": a parcela não é outro valor
  texto = totalEParcela(numerosDaPergunta(texto)).compras.length ? totalEParcela(numerosDaPergunta(texto)).texto : texto;
  const f = fold(texto).replace(/\s+/g, " ").trim();
  // "ganho 1.500 de salário dia 5 e 400 de vale dia 20": quem abre dizendo que recebe está contando o que entra
  if (/^(?:eu )?(?:recebo|ganho|minha renda)\b/.test(f) && !/\b(?:pago|gasto|devo|conta|contas)\b/.test(f) && itens.length > 1 && itens.every((i) => i.kind === "ganhoFixo" || (i.kind === "contaFixa" && !i.parcelas)))
    itens = itens.map((i) => (i.kind === "contaFixa" ? { kind: "ganhoFixo", descricao: i.conta, valor: i.valor, dia: i.dia ?? null } : i));
  // "recebo 2.200 dia 6 e pago 700 de aluguel dia 10": os dois são de todo mês
  if (/^(?:eu )?(?:recebo|ganho)\b.*\bpago\b/.test(f) && itens.some((i) => i.kind === "ganhoFixo"))
    itens = itens.map((i) => (i.kind === "pagar" && i.valor != null && i.data ? { kind: "contaFixa", conta: i.descricao, valor: i.valor, dia: Number(i.data.slice(8, 10)), parcelas: null } : i));
  if (anotacaoClara(texto, itens)) return itens;
  // "faturei quatrocentos e vinte hj": o valor falado
  const falado = NUMERO_FALADO.test(f) ? numerosDaPergunta(texto) : texto;
  if (falado !== texto && /\d/.test(falado)) {
    const x = ler(falado);
    if (x.length && !NUMERO_FALADO.test(fold(falado)) && anotacaoClara(falado, x)) return x;
  }
  // "o saco de ração pesa 15 kg e custou 160", "3 kg de carne deu 87": a medida não é o preço
  const semMedida = texto.replace(/\b(?:pesa(?:ndo)?|com|de|tem|mede)?\s*\d+(?:[.,]\d+)?\s?(?:kg|kilos?|quilos?|gramas?|litros?|ml|metros?|m2|m²|km|anos|megas?|gb|polegadas)\b(?:\s+de\b)?(?:\s*[,e]\s+(?=\S*\s*\d))?/gi, " ").replace(/\s+/g, " ").trim();
  if (semMedida !== texto.trim() && /\d/.test(semMedida)) {
    const x = ler(semMedida);
    if (x.length === 1 && x[0].kind === "gasto" && anotacaoClara(semMedida, x)) return x;
  }
  const lista = listaSemVirgula(texto);
  const t = texto.replace(/\s+/g, " ").trim();
  const pedacos = lista ?? (f.length === t.length ? cortarEm(t, [...f.matchAll(OUTRO_PEDACO)].map((m) => [m.index!, m.index! + m[0].length])) : [t]);
  if (pedacos.length < 2) return null;
  const lidos = pedacos.map((p) => ({ p, x: ler(p) }));
  // "arrumei a bagunça da casa, paguei 100 pra faxineira": um pedaço é só a história, e o outro é o gasto inteiro
  const comValor = lidos.filter(({ p }) => /\d/.test(p)), so = comValor.length === 1 && comValor[0].x.length === 1 ? comValor[0].x[0] : null;
  if (so && (so.kind === "gasto" || so.kind === "pagar") && so.valor && !/^(?:gasto|el[ea]s?|isso|tudo)$/.test(fold(so.descricao)) && anotacaoClara(comValor[0].p, [so]) && lidos.every(({ p }) => p === comValor[0].p || !NAO_E_SO_HISTORIA.test(fold(p)))) return [so];
  return lidos.every(({ p, x }) => x.length > 0 && x.every((i) => ANOTA.has(i.kind)) && anotacaoClara(p, x)) ? lidos.flatMap((l) => l.x) : null;
}
function cortarEm(t: string, cortes: [number, number][]): string[] {
  const out: string[] = [];
  let ini = 0;
  for (const [a, b] of cortes) {
    if (a > ini) out.push(t.slice(ini, a));
    ini = b;
  }
  return [...out, t.slice(ini)].map((x) => x.trim()).filter(Boolean);
}
/** O nome lido conta uma história em vez de dizer o que foi ("seu zé pagou os"). */
export const nomeEstranho = (nome: string): boolean => NAO_E_NOME.test(fold(nome).trim());
