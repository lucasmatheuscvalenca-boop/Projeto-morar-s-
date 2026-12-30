// O valor falado (áudio, ou quem escreve por extenso) vira algarismo antes de qualquer leitura: "mil e quinhentos" é 1500,
// "cento e trinta e cinco e cinquenta" é 135,50 e "dia dez" é dia 10. Assim a frase falada passa pelos mesmos caminhos da
// digitada. "Uma pizza", "dois dias" e "mil desculpas" ficam como vieram. Função pura, testada em tests/falado.test.ts.
import { fold } from "./text";

const UNI: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const DEZ: Record<string, number> = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const DEZENAS: Record<string, number> = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const CENTENAS: Record<string, number> = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const NUMERO = [UNI, DEZ, DEZENAS, CENTENAS, { mil: 1000 }].flatMap((x) => Object.keys(x)).join("|");
const CORRIDA = new RegExp(`\\b(?:${NUMERO})(?:\\s+(?:e\\s+)?(?:${NUMERO}))*\\b`, "g");
/** Depois do número, isto diz que ele não é dinheiro nem dia. */
const COISA = /^\s+(?:anos?|mes(?:es)?|dias|horas?|minutos?|semanas?|pessoas?|amig\w+|vez\b|desculpas?|coisas?|maravilhas?|beijos?|abracos?|grauzinhos?|graus?|quilos?|kg|km|metros?|motivos?)\b/;
/** Depois de "mil" sozinho, isto diz que é dinheiro. */
const FECHA = /^\s*(?:$|[.,;!?)]|(?:reais|contos?|pilas?|de|do|da|dia|dias|no|na|nos|nas|em|por|pra|pro|para|com|todo|toda|hoje|ontem|a|e)\b)/;

/** O que vem antes de um preço falado: "gastei …", "custou …", "café de …". */
const PRECO_ANTES = /(?:^|\b(?:gastei|paguei|dei|custou|custa|custava|foi|foram|deu|saiu|cobrou|cobraram|recebi|comprei|por|de|a|ficou|ta|esta|mais|com) )$|\b(?:gastei|paguei|dei|custou|custa|custava|foi|foram|deu|saiu|cobrou|cobraram|recebi|por|de|ficou|mais)$/;

interface Lido { valor: number; texto: string; palavras: number }
/** Lê uma corrida de palavras ("cento", "e", "trinta"…) do começo: o número e quantas palavras gastou. */
function lerCorrida(p: string[], centavos: boolean, preco = false): Lido | null {
  let i = 0;
  const e = (j: number) => p[j] === "e";
  /** até 999: centena, dezena e unidade, na ordem da fala */
  const ate999 = (j: number): { v: number; j: number; fechou: boolean } | null => {
    let v = 0, k = j, fechou = false;
    if (CENTENAS[p[k]]) {
      v = CENTENAS[p[k++]];
      if (p[k - 1] === "cem" || !e(k)) return { v, j: k, fechou: false };
      if (!(DEZENAS[p[k + 1]] || DEZ[p[k + 1]] || UNI[p[k + 1]])) return { v, j: k, fechou: false };
      k++;
    }
    if (DEZENAS[p[k]]) {
      v += DEZENAS[p[k++]];
      fechou = true;
      if (e(k) && UNI[p[k + 1]]) { v += UNI[p[k + 1]]; k += 2; }
    } else if (DEZ[p[k]]) { v += DEZ[p[k++]]; fechou = true; }
    else if (UNI[p[k]]) { v += UNI[p[k++]]; fechou = v >= 100; }
    else return v ? { v, j: k, fechou } : null;
    return { v, j: k, fechou };
  };
  let v = 0, fechou = false;
  if (p[0] === "mil") { v = 1000; i = 1; }
  else {
    const a = ate999(0);
    if (!a) return null;
    // "dois e quinhentos" é 2.500
    if (a.v < 10 && a.j === 1 && !/^(?:uma|duas)$/.test(p[0]) && e(1) && CENTENAS[p[2]] >= 100 && p[2] !== "cento") {
      const c = ate999(2)!;
      return { valor: a.v * 1000 + c.v, texto: String(a.v * 1000 + c.v), palavras: c.j };
    }
    v = a.v; i = a.j; fechou = a.fechou;
    // "gastei dois e cinquenta no café": R$ 2,50 ("às três e trinta" é a hora)
    if (preco && v < 10 && !/^(?:uma|duas)$/.test(p[0]) && e(i) && DEZENAS[p[i + 1]]) fechou = true;
    if (p[i] === "mil") { v *= 1000; i++; fechou = false; }
  }
  if (v >= 1000) {
    const de = e(i) ? i + 1 : i;
    const b = de < p.length ? ate999(de) : null;
    if (b && !(b.v === 1 && /^uma?$/.test(p[de]))) { v += b.v; i = b.j; fechou = b.fechou; }
  }
  // "vinte e sete e noventa": o que vem depois do número já fechado são os centavos
  if (centavos && fechou && e(i) && (DEZENAS[p[i + 1]] || DEZ[p[i + 1]])) {
    const c = ate999(i + 1)!;
    return { valor: v + c.v / 100, texto: `${v},${String(c.v).padStart(2, "0")}`, palavras: c.j };
  }
  return { valor: v, texto: String(v), palavras: i };
}

const FEIRA = ["", "", "segunda", "terça", "quarta", "quinta", "sexta"];
/** "2ª feira", "ficou pra 6ª": é o dia da semana, e não R$ 2,00. "2ª parcela" e "2ª via" ficam como estão. */
export const feiraPorExtenso = (t: string): string => t
  .replace(/(?<![\p{L}\d.,/])([2-6])\s?[ªa][\s-]*feira(s?)(?!\p{L})/giu, (_, n: string, s: string) => `${FEIRA[Number(n)]}-feira${s}`)
  .replace(/(?<!\p{L})((?:pra|para|na|nessa|nesta|essa|esta|at[eé]|s[oó]|toda|cada|desde|da|de|a|e|ou|pr[oó]xima)\s+)([2-6])\s?ª(?=\s*(?:$|[,.;!?)]|(?:que vem|agora|sem falta|mesmo|viu|t[aá]|de manh[aã]|[aà] tarde|de tarde|[aà] noite|de noite|(?:a|e|ou|at[eé]) [2-6]\s?ª)(?!\p{L})))/giu, (_, antes: string, n: string) => `${antes}${FEIRA[Number(n)]}`);

export function numerosFalados(texto: string): string {
  if (/ª|feira/i.test(texto ?? "")) texto = feiraPorExtenso(texto);
  const f = fold(texto ?? "");
  if (f.length !== texto.length || f.length > 1500) return texto;
  let out = "", fim = 0;
  for (const m of f.matchAll(CORRIDA)) {
    const antes = f.slice(0, m.index).trimEnd(), dia = /\bdias?$/.test(antes) || /\bdias? (?:\d{1,2}|[a-z]+)(?:,| e)?$/.test(antes) && /\bdias?\b[^,.;]*$/.test(antes);
    const partes = [...m[0].matchAll(/[a-z]+/g)].map((x) => ({ w: x[0], i: m.index! + x.index! }));
    let k = 0;
    while (k < partes.length) {
      if (partes[k].w === "e") { k++; continue; }
      const naFrase = f.slice(0, partes[k].i).trimEnd();
      // "2 mil", "3 mil e quinhentos": o número já veio em algarismo
      if (/\d$/.test(naFrase)) break;
      // "10 por cento" é porcentagem, e não 100 (mas "por cento e vinte" é preço)
      if (partes[k].w === "cento" && /\bpor$/.test(naFrase) && partes[k + 1]?.w !== "e") { k++; continue; }
      const diaAqui = /\bdias?(?: (?:\d{1,2}|[a-z]+) e)?$/.test(naFrase) || (k > 0 && dia);
      const r = lerCorrida(partes.slice(k).map((x) => x.w), !diaAqui && !/\b(?:entre|as|das|ate as|dias?|uns|umas)$/.test(naFrase), PRECO_ANTES.test(naFrase) && !/^\s+(?:da|de) (?:manha|tarde|noite|madrugada)\b/.test(f.slice(partes[partes.length - 1].i + partes[partes.length - 1].w.length)));
      if (!r) { k++; continue; }
      const ini = partes[k].i, ultima = partes[k + r.palavras - 1], ate = ultima.i + ultima.w.length, depois = f.slice(ate);
      const vezes = /^\s+(?:vezes|parcelas|x)\b/.test(depois);
      const serve = /\bdias?$/.test(naFrase) ? r.valor <= 31
        : vezes ? r.valor >= 2 && /\b(?:em|de|por)$/.test(naFrase)
        : COISA.test(depois) ? false
        : r.valor < 10 && !r.texto.includes(",") ? /^\s+(?:reais|contos?|pilas?)\b/.test(depois)
        : r.palavras === 1 && partes[k].w === "mil" ? FECHA.test(depois) && !/^\s+e\s+uma?\b/.test(depois)
        : true;
      if (serve) { out += texto.slice(fim, ini) + r.texto; fim = ate; }
      k += r.palavras;
      // "às duas e cinquenta": o que vem depois da hora são os minutos, e não um valor
      if (!serve && r.valor <= 24 && /\b(?:as|das|ate as)$/.test(naFrase)) while (k < partes.length && (partes[k].w === "e" || DEZENAS[partes[k].w] || DEZ[partes[k].w] || UNI[partes[k].w])) k++;
    }
  }
  out += texto.slice(fim);
  // "vinte e poucos no estacionamento": uns 20
  return out.replace(/(\d) e (?:poucos?|pouquinhos?|tantos|alguma coisa|qualquer coisa|quebrados?)\b/gi, "$1");
}
