// Lê a pergunta "à vista ou parcelado?" da conversa (app e WhatsApp), sem o Claude: o preço, em quantas vezes, a
// parcela, o desconto ou o preço no Pix. E as respostas curtas do que faltava ("5%", "não tem", "10x").
// Sem nada de servidor; testado em tests/consultor.test.ts.
import type { Pergunta } from "./consultor";
import { parseValor } from "./money";
import { capitalize, fold } from "./text";

const NUM = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?`;
const valorDe = (n: string, mil?: string) => {
  const v = parseValor(n.replace(/\s/g, ""));
  return v == null ? null : mil ? v * 1000 : v;
};
const VISTA = String.raw`(?:a vista|avista|no pix|via pix|pelo pix|de uma vez|no debito|no dinheiro|em dinheiro)`;

/**
 * "com juros de 3% ao mês", "2,5% a.m.", "4% de juros": a taxa do parcelado, ao mês. Sem isto, os 3% viravam desconto à
 * vista, e o "ao mês" virava mensalidade. Recebe o texto já dobrado; devolve também onde está, para tirar da frase.
 */
export function jurosDaFrase(f: string): { mes: number; de: number; ate: number } | null {
  const re = /(?:,? ?\b(?:com|a|mais|cobrando|cobram?) )?(?:(?:(?:uma |os )?(?:taxa|juros?)) (?:de |d[ao] loja de |sao de |e de )?)?(\d{1,2}(?:[.,]\d{1,2})?) ?(?:%|por cento)(?: (?:de )?juros)?(?: ?(ao mes|a\.? ?m\b\.?|por mes|mensal|mensais|ao ano|a\.? ?a\b\.?|por ano|anual|anuais)\b)?(?: (?:de )?juros)?/g;
  for (const m of f.matchAll(re)) {
    if (!/juros?|taxa/.test(m[0]) && !m[2]) continue;
    if (/desconto(?: de)?\s*$/.test(f.slice(0, m.index)) || /^\s*(?:de )?desconto/.test(f.slice(m.index! + m[0].length))) continue;
    const taxa = Number(m[1].replace(",", ".")) / 100;
    const mes = /ano|a\.? ?a/.test(m[2] ?? "") ? Math.pow(1 + taxa, 1 / 12) - 1 : taxa;
    if (mes > 0 && mes <= 0.3) return { mes, de: m.index!, ate: m.index! + m[0].length };
  }
  return null;
}
/** A parcela de um preço à vista com juros por mês (a conta que a loja faz). */
export const parcelaComJuros = (preco: number, mes: number, n: number): number => Math.round(((preco * mes) / (1 - Math.pow(1 + mes, -n))) * 100) / 100;
/** Sabendo os juros e as vezes: o preço dito é o à vista, e a parcela sai da conta. */
function comJuros(p: Pergunta): Pergunta {
  if (!p.jurosMes || !p.vezes || p.vezes < 2 || p.preco < 10 || p.parcela != null) return p;
  return { ...p, parcela: parcelaComJuros(p.preco, p.jurosMes, p.vezes), vista: p.vista ?? p.preco, descontoPct: null };
}

/** A mensagem pergunta se compensa parcelar ou pagar à vista? */
export function ehPerguntaConsultor(texto: string): boolean {
  const f = fold(texto).replace(/\s+/g, " ").trim();
  if (f.length > 280) return false;
  const parcela = /\b\d{1,2}\s*(?:x|vezes)\b|\bparcel|\bprestac/.test(f);
  const vista = /\ba vista\b|\bavista\b|\bpix\b|\bdesconto\b|\bde uma vez\b/.test(f);
  const pergunta = /\?|\b(?:ou|vale|compensa|melhor|devo|valeria|compensaria)\b/.test(f);
  // "comprei a TV em 10x" é gasto, não pergunta
  if (/^(?:comprei|gastei|paguei|parcelei|passei)\b/.test(f) && !/\?/.test(f)) return false;
  if (/\b(?:vale a pena|compensa|devo|melhor|e melhor|valeria a pena|compensaria) (?:eu )?(?:parcelar|pagar a vista|pagar no pix|parcelado|a vista)\b/.test(f)) return true;
  if (/\b(?:parcelo|parcelar|parcelado) ou\b|\bou (?:parcelo|parcelar|parcelado)\b/.test(f)) return true;
  // "TV de 3.000 em 10x sem juros. Parcelo?", "em 12x, vale a pena?": a pergunta sem falar do à vista
  if (/\b(?:parcelo|parcelar|parcelado|parcelada)\s*\?/.test(f)) return true;
  if (parcela && /\?/.test(f) && /\b(?:sem juros|vale a pena|compensa|devo|e melhor|melhor)\b/.test(f) && /\d/.test(f)) return true;
  return parcela && vista && pergunta;
}

/**
 * "quero um PS5 de 3.500, melhor à vista ou parcelado?": só o preço, sem dizer as vezes nem o desconto. O "posso
 * comprar?" já responde qual o melhor jeito, sem perguntar mais nada.
 */
export function soQuerSaberComo(texto: string, p: Pergunta): boolean {
  return p.preco >= 10 && p.vezes == null && p.vista == null && p.descontoPct == null && !p.semDesconto
    && /^(?:eu\s+)?(?:quero|queria|to querendo|tou querendo|estou querendo|to pensando em|pensando em|posso|consigo|da pra|da para|sera que|(?:qual )?(?:e )?(?:a |o )?melhor (?:(?:quantidade|numero) de (?:parcelas|vezes)|parcela(?:mento)?)|vou comprar)\b|\b(?:compensa|vale(?: mais)? a pena|e melhor|melhor)\b.{0,12}\bparcelar? ou\b/.test(fold(texto).trim());
}

/** Os números e o nome da coisa, do jeito que a pessoa escreveu. */
export function lerPerguntaConsultor(texto: string): Pergunta {
  const inteira = fold(texto).replace(/\s+/g, " ").trim();
  // os juros saem da frase antes de ler o resto (o lugar fica em branco, para as posições não mudarem)
  const juros = jurosDaFrase(inteira);
  const f = juros ? inteira.slice(0, juros.de) + " ".repeat(juros.ate - juros.de) + inteira.slice(juros.ate) : inteira;
  const limpo = texto.replace(/\s+/g, " ").trim();
  const usado: [number, number][] = [];
  const marca = (m: RegExpMatchArray) => usado.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);

  let vezes: number | null = null;
  let parcela: number | null = null;
  // "12x de 299", "12 vezes de R$ 299"
  const mp = f.match(new RegExp(String.raw`\b(\d{1,2})\s*(?:x|vezes)\s*(?:de\s*)?(?:r\$\s*)?${NUM}`));
  if (mp && !/^\s*%/.test(f.slice((mp.index ?? 0) + mp[0].length))) {
    vezes = Number(mp[1]);
    parcela = valorDe(mp[2], mp[3]);
    marca(mp);
  }
  if (vezes == null) {
    const mv = f.match(/\b(?:em\s*(?:ate\s*)?)?(\d{1,2})\s*(?:x|vezes|parcelas|prestacoes)\b/);
    if (mv) {
      vezes = Number(mv[1]);
      marca(mv);
    }
  }
  if (vezes != null && (vezes < 1 || vezes > 24)) vezes = null;

  let descontoPct: number | null = null;
  const md = f.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:%|por cento)/);
  if (md) {
    descontoPct = Number(md[1].replace(",", "."));
    marca(md);
  }
  const semDesconto = /\b(?:sem desconto|nao tem desconto|nao da desconto|nenhum desconto|mesmo preco|mesmo valor|preco igual)\b/.test(f);

  // o preço no Pix: "2850 no pix", "à vista sai 2850", "no pix por 2.850"
  let vista: number | null = null;
  for (const re of [
    new RegExp(String.raw`(?:r\$\s*)?${NUM}\s*(?:reais\s*)?${VISTA}`),
    new RegExp(String.raw`${VISTA}\s*(?:sai|fica|custa|e|por|de|=|:)?\s*(?:por|em)?\s*(?:r\$\s*)?${NUM}(?!\s*%)`),
  ]) {
    const m = f.match(re);
    if (!m) continue;
    const ini = m.index ?? 0;
    if (usado.some(([a, b]) => ini < b && ini + m[0].length > a)) continue;
    const v = valorDe(m[1], m[2]);
    if (v && v >= 10) {
      vista = v;
      marca(m);
      break;
    }
  }

  // o preço: o maior valor que sobrou
  let preco: number | null = null;
  for (const m of f.matchAll(new RegExp(String.raw`(?:r\$\s*)?${NUM}`, "g"))) {
    const ini = m.index ?? 0;
    if (usado.some(([a, b]) => ini < b && ini + m[0].length > a)) continue;
    if (/^\s*(?:x|vezes|%|por cento|parcelas)/.test(f.slice(ini + m[0].length))) continue;
    if (/[a-z]$/.test(f.slice(Math.max(0, ini - 1), ini))) continue;
    const v = valorDe(m[1], m[2]);
    if (v && v >= 10 && (preco == null || v > preco)) preco = v;
  }
  if (preco == null && parcela && vezes) preco = vista ?? Math.round(parcela * vezes * 100) / 100;
  if (preco == null && vista) preco = descontoPct ? Math.round((vista / (1 - descontoPct / 100)) * 100) / 100 : vista;
  // "12x de 299" e o preço igual à soma: é sem juros, sem preço à vista dito
  return comJuros({
    descricao: descricaoDe(juros && limpo.length === inteira.length ? `${limpo.slice(0, juros.de)} ${limpo.slice(juros.ate)}` : texto),
    preco: preco ?? 0,
    vezes,
    parcela,
    vista,
    descontoPct,
    ...(semDesconto ? { semDesconto: true } : {}),
    ...(juros ? { jurosMes: juros.mes } : {}),
  });
}

const VAZIAS = new Set(
  "oi ola opa ei entao quantas quantos numero ideal meses financiar financio assinar assino contratar contrato pego usando reserva poupanca assumir assumo saber levar levo tu mim por sair indo gastar gastando gasto num numa ao vale a pena parcelar parcelado parcelada parcelo parcelas parcela pagar pago pagando vista avista ou no na pix em x vezes sem com juros de do da desconto compensa melhor devo comprar compro comprando eu um uma o e r$ reais real mil k por cento tem nao cartao credito debito qual que fazer faco fica sai custa custando essa esse este esta isso minha meu pra para prestacoes prestacao se ate uns umas dinheiro uma vez valeria compensaria ser seria loja deu dao preco valor oferta proposta to estou pensando quero queria tava estava ai mesmo igual hoje agora posso consigo cabe caberia daria gastar num numa pegar trocar sera que diz fala acha voce vc me assumir encarar querendo tou querer namorando olho afim por mes todo mensal mensais mensalidade dela dele tava ate la aqui ali aquele aquela aqueles aquelas esses essas estes estas desse dessa desses dessas deste desta destes destas nesse nessa vendo olhando vi achei encontrei ele ela isto quando poder conseguir comprei seria sonho pensar penso da dá e é mais vai vão cada com mãe pai".split(" "),
);

/** O número que faz parte do nome: "iPhone 15", "Galaxy S24", "PlayStation 5". */
const MODELO = /\b(iphone|galaxy|redmi|note|poco|playstation|play|xbox|switch|ipad|moto g|windows|kindle)\s+(\d{1,3})(?![\d.,])/gi;

/** "TV", "Geladeira nova", "PS5": o que vem depois de comprar ou antes do preço. */
function descricaoDe(texto: string): string {
  const palavras = texto
    .replace(/r\$\s*/gi, " ")
    .replace(MODELO, "$1§$2")
    // o número colado numa letra é do nome ("PS5", "S24"); solto, é preço, vezes ou desconto
    .replace(/(?<![\p{L}\d.,§])\d+(?:[.,]\d+)*\s*(?:(?:mil|k|x|vezes)\b|%)?/giu, " ")
    .replace(/[?!.,;:()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const boas = palavras.filter((p) => (!VAZIAS.has(fold(p)) || /^lã$/i.test(p)) && fold(p).length >= 2);
  // sigla fica como veio ("TV", "PS5"); o resto em minúsculas, com a primeira maiúscula
  const jeito = (p: string) => (/^[A-Z0-9]{2,4}$/.test(p) && /[A-Z]/.test(p) ? p : /^(?:[a-z]{1,2}\d{1,3}|tv|pc)$/i.test(p) ? p.toUpperCase() : p.toLowerCase());
  return boas.length ? capitalize(boas.slice(0, 2).map(jeito).join(" ").replace(/§/g, " ")) : "";
}

const PALAVRAS = ["zero", "um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove", "vinte"];
/** "cinco por cento", "doze vezes", "vinte e quatro": o número falado, em algarismos (até 24, e as dezenas). */
const emDigitos = (f: string): string => f
  .replace(/\bvinte e (um|dois|duas|tres|quatro)\b/g, (_m, u: string) => String(20 + (u === "duas" ? 2 : PALAVRAS.indexOf(u))))
  .replace(/\b(?:trinta|quarenta|cinquenta)\b/g, (d) => ({ trinta: "30", quarenta: "40", cinquenta: "50" })[d]!)
  .replace(/\b(?:duas|catorze|[a-z]{3,9})\b/g, (p) => (p === "duas" ? "2" : p === "catorze" ? "14" : PALAVRAS.indexOf(p) >= 2 ? String(PALAVRAS.indexOf(p)) : p));

/** "tem", "tem sim", sem dizer de quanto: falta o número. */
export const temSemDizerQuanto = (texto: string): boolean => /^(?:sim|tem|tem sim|sim tem|da|da sim|fazem|fazem sim|acho que (?:sim|tem)|deve ter)$/.test(fold(texto).replace(/[,.!]+/g, " ").replace(/\s+/g, " ").trim());

/** A resposta curta ao que faltava: devolve a pergunta completa, ou null se a mensagem é outra coisa. */
export function completarPergunta(p: Pergunta, falta: "preco" | "vezes" | "desconto", texto: string): Pergunta | null {
  const f = emDigitos(fold(texto).replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""));
  if (f.length > 60) return null;
  if (falta === "vezes") {
    const m = f.match(/^(?:(?:em|ate|faz|fazem|eles|ela|ele|a loja|la|da|dao|parcela|parcelam|divide|dividem|so|no maximo|maximo|acho que|uns|umas|sao|e|eh)[ ,]+)*(\d{1,2}) ?(?:x|vezes|parcelas)?(?:,? (?:sem juros|no cartao|no maximo|no credito|eu acho|acho))*$/);
    const n = m ? Number(m[1]) : null;
    if (n) return n >= 1 && n <= 24 ? comJuros({ ...p, vezes: n }) : null;
    if (/^(?:so (?:tem |faz |fazem )?(?:a vista|no pix)|(?:eles |a loja )?nao (?:parcela|parcelam|divide|dividem)(?: nao)?)$/.test(f)) return { ...p, vezes: 1 };
    // não sabe até quantas a loja faz: a conta vai até 12, que é o que quase toda loja faz
    return /^(?:nao sei|sei nao|sei la|nao perguntei|nao (?:me )?(?:disse|disseram|falou|falaram)|tanto faz|qualquer uma?|o melhor|voce (?:decide|escolhe)|vc (?:decide|escolhe))(?: (?:ainda|nao|isso))?$/.test(f) ? { ...p, vezes: 12 } : null;
  }
  if (falta === "desconto") {
    if (/^(?:(?:acho que|infelizmente|la|eles|a loja|ai|ah|e|eh)[ ,]+)*(?:n|nada|nenhum|0 ?%?|zero|(?:sem|nao|tem nao|da nao|sei nao|nao perguntei)(?:[ ,]+(?:tem|da|dao|deram|fazem|faz|ha|vi|sei|perguntei|disseram|desconto|nenhum|nada|nao|a vista|no pix|se|ainda|la|por la|de desconto))*|(?:o )?(?:mesmo|igual)(?: (?:preco|valor|e))?(?: (?:nos dois|nos 2|a vista|no pix|dos dois jeitos|igual))?)$/.test(f)) return { ...p, semDesconto: true, descontoPct: null };
    const COM = String.raw`^(?:(?:tem|sim|da|dao|deu|deram|com|uns|umas|e|eh|de|faz|fazem|acho que|ate|la|eles|a loja|ganha|ganho|sai|fica|por|a vista|no pix|custa|ta|cai|vai|pra|para|r\$)[ ,]+)*`;
    const pct = f.match(new RegExp(COM + String.raw`(\d{1,2}(?:[.,]\d{1,2})?)\s*(%|por cento|porcento)?(?:\s*(?:de desconto|desconto|off|no pix|a vista|no dinheiro|em dinheiro|pagando|se for|se eu pagar|de abatimento))*$`));
    if (pct) {
      const v = Number(pct[1].replace(",", "."));
      if (v > 0 && v <= 50 && (pct[2] || v <= 30)) return { ...p, descontoPct: v };
    }
    const tira = f.match(new RegExp(COM + String.raw`(?:r\$\s*)?${NUM}\s*(?:reais)?\s*(?:de desconto|de abatimento|a menos)(?:\s*${VISTA})?$`));
    const menos = tira ? valorDe(tira[1], tira[2]) : null;
    if (menos && menos < p.preco * 0.6) return { ...p, vista: Math.round((p.preco - menos) * 100) / 100 };
    const m = f.match(new RegExp(COM + String.raw`(?:r\$\s*)?${NUM}\s*(?:reais)?(?:\s*${VISTA})?$`));
    const v = m ? valorDe(m[1], m[2]) : null;
    return v && v >= p.preco * 0.4 && v <= p.preco ? { ...p, vista: v } : null;
  }
  const m = f.match(new RegExp(String.raw`^(?:custa\s*|e\s*|eh\s*|ta\s*|uns\s*|por\s*)*(?:r\$\s*)?${NUM}\s*(?:reais)?$`));
  const v = m ? valorDe(m[1], m[2]) : null;
  return v && v >= 10 ? { ...p, preco: v } : null;
}
