// Quando não há ninguém para pensar (o Claude falhou ou o teto acabou), o app só anota o que está claro: um gasto que a
// pessoa contou que fez, um dinheiro que ela disse que recebeu, ou o curto "padaria 14". O resto vira uma pergunta curta.
// Antes "meu pai deposita 400 pra mim" e "tô devendo 1.800" viravam gasto. Função pura, testada em tests/anotacao-clara.test.ts.
import { numerosDaPergunta } from "./parser";
import type { Intent } from "./parser";
import { parseValor } from "./money";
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
const NAO_E_NOME = /^(?:n?esse|n?este) mes\b|\b(?:vem|vir|que|q|eu|ele|eles|elas|voce|vc|vcs|me|mim|mas|nao|ou|se|sera|porque|pq|entre|cada|quanto|quando|quem|acho|acha|talvez|geralmente|costuma\w*|varia\w*|era|eram|foi|foram|deram|vai|vou|vao|cai|caem|caiu|entra|entram|recebe|recebo|recebemos|recebendo|ganho|ganha|tiro|tira|paga|pagou|pagam|pede|pediu|pediram|devem|deve|devo|deposita|depositam|depositar|mandam|manda|passa|passam|ajuda com|ajudam|quer|quero|qro|queria|preciso|tenho|tem|to|tou|estou|esta|ta|sou|moro|nasci|acordei|achei|faz|fez|faco|fazem|termina|comeca|vi|vendo|trabalho|rodei|esquece|agora|emprestad\w+|empresta|encaro|meta|limite|parcelando|parcelar|financiar|pensando)\b| (?:da|de|do|em|no|na|por|e|um|uma)$/;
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
    .replace(/\bparcel\w+ em \d{1,2}\b|\bn[oa] 99\b/g, " ")
    .replace(/\b13 ?(?:o|º|°)?(?= salario| em |$)|(?<=\b(?:do|de|o|meu|no) )13 ?(?:o|º|°)?(?=\s*(?:$|[,;?!]|\.(?!\d)|dia\b|de \d|foi\b|e\b|que\b|caiu\b|veio\b|entrou\b))|\bdecimo terceiro\b/g, " ")
    .replace(/\d+(?:[.,]\d+)? ?(?:%|por cento)/g, " ")
    .replace(/\b(?:em |de |ate )?\d{1,3} ?(?:x|vezes|parcelas|prestacoes|meses|anos|pessoas|clientes|corridas|entregas|plantoes|diarias|dias|semanas|kg|kilos?|quilos?|litros?|gb|km|polegadas|un|unidades)\b(?: de)?/g, " ");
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

/** Está claro o bastante para anotar sem ninguém conferir? */
export function anotacaoClara(texto: string, itens: Intent[]): boolean {
  const anota = itens.filter((i) => ANOTA.has(i.kind));
  if (!anota.length) return true;
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (INCERTO.test(f)) return false;
  // todo valor que ela disse tem de estar em algum lançamento: "almoço 28 janta 35" não pode virar só um deles
  const ditos = valoresDaFrase(texto), guardados = anota.map(valorDe).filter((v): v is number => v != null);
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

/** O começo de cada pedaço que conta outra coisa que aconteceu: "…, mas já gastei 900", "… e paguei a luz". */
const OUTRO_PEDACO = /(?<!\b(?:ja|hoje|ontem|depois|eu|e|mas|ai|oi))(?:\s*[,;.]\s*|\s+)(?:(?:e|mas|ai|depois)\s+)?(?=(?:(?:ja|hoje|ontem|depois)\s+)?(?:gastei|paguei|comprei|recebi|ganhei|caiu|entrou|almocei|jantei|abasteci|peguei)\s)/g;

/** O que dá para anotar com certeza, lendo a frase de outros jeitos quando o primeiro mistura as coisas. Null: pergunte. */
export function lerComCerteza(texto: string, itens: Intent[], ler: (t: string) => Intent[]): Intent[] | null {
  if (!itens.some((i) => ANOTA.has(i.kind))) return itens;
  const f = fold(texto).replace(/\s+/g, " ").trim();
  // "ganho 1.500 de salário dia 5 e 400 de vale dia 20": quem abre dizendo que recebe está contando o que entra
  if (/^(?:eu )?(?:recebo|ganho|minha renda)\b/.test(f) && !/\b(?:pago|gasto|devo|conta|contas)\b/.test(f) && itens.length > 1 && itens.every((i) => i.kind === "ganhoFixo" || (i.kind === "contaFixa" && !i.parcelas)))
    itens = itens.map((i) => (i.kind === "contaFixa" ? { kind: "ganhoFixo", descricao: i.conta, valor: i.valor, dia: i.dia ?? null } : i));
  if (anotacaoClara(texto, itens)) return itens;
  // "faturei quatrocentos e vinte hj": o valor falado
  const falado = NUMERO_FALADO.test(f) ? numerosDaPergunta(texto) : texto;
  if (falado !== texto && /\d/.test(falado)) {
    const x = ler(falado);
    if (x.length && !NUMERO_FALADO.test(fold(falado)) && anotacaoClara(falado, x)) return x;
  }
  const lista = listaSemVirgula(texto);
  const t = texto.replace(/\s+/g, " ").trim();
  const pedacos = lista ?? (f.length === t.length ? cortarEm(t, [...f.matchAll(OUTRO_PEDACO)].map((m) => [m.index!, m.index! + m[0].length])) : [t]);
  if (pedacos.length < 2) return null;
  const lidos = pedacos.map((p) => ({ p, x: ler(p) }));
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
