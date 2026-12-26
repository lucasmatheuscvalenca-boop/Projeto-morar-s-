/** Minúsculas e sem acento, mantendo o mesmo tamanho do texto original (posições batem). */
export function fold(s: string): string {
  let out = "";
  for (const ch of s) {
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    out += base.length === ch.length ? base : ch.toLowerCase().slice(0, ch.length).padEnd(ch.length, " ");
  }
  return out;
}

export const STOPWORDS = new Set([
  "a", "o", "as", "os", "um", "uma", "de", "do", "da", "dos", "das", "no", "na", "nos", "nas", "em", "com",
  "pra", "pro", "para", "por", "e", "ao", "aos", "dr", "dra", "sr", "sra", "meu", "minha", "mais", "so", "ai", "la",
  "que", "eu", "me", "hoje", "ontem", "agora", "reais", "real",
]);

/** Palavras genéricas: contam pouco na hora de achar a conta certa. */
const GENERIC = new Set(["parcela", "parcelas", "conta", "contas", "fatura", "boleto", "mensalidade", "pagamento", "valor"]);

const SYNONYMS: Record<string, string[]> = {
  fatura: ["cartao"],
  cartao: ["cartao", "fatura"],
  salario: ["fixo", "mensal"],
  fixo: ["fixo", "mensal", "salario"],
  bonus: ["bonus"],
  luz: ["energia", "luz"],
  energia: ["energia", "luz"],
  celular: ["telefone", "celular"],
  telefone: ["telefone", "celular"],
  saldo: ["saldo", "anterior"],
};

export function tokens(s: string): string[] {
  return fold(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/**
 * A palavra dita (`dito`) é a do nome da conta? Vale a abreviação ("acad" em "Academia"), o plural e o nome abreviado
 * ("Cond" dito "condomínio"). Uma palavra maior que só começa igual é outra coisa: "casamento" não é "Casa", "motorista"
 * não é "Moto". "Inter" é o banco, não o começo de "Internet".
 */
function tokenMatch(dito: string, nome: string): boolean {
  if (dito === nome) return true;
  if (dito.length < 4 || nome.length < 4) return false;
  if (nome.startsWith(dito)) return dito !== "inter";
  // palavra em português não termina nessas letras: o nome está abreviado
  return dito.startsWith(nome) && nome !== "inter" && (dito.length - nome.length <= 2 || /[bcdfgkpqtv]$/.test(nome));
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** O nome inteiro aparece no texto, como palavra ("luz" não aparece em "luzia")? */
const temOnome = (texto: string, nome: string) => new RegExp(`(^|[^a-z0-9])${escapar(nome)}($|[^a-z0-9])`).test(texto);

/** As palavras ditas que o nome não tem: de "aluguel do carro" para "Aluguel", sobra "carro". */
export function sobraDoNome(dito: string, nome: string): string[] {
  const n = tokens(nome);
  return tokens(dito).filter((t) => !GENERIC.has(t) && !n.some((x) => [t, ...(SYNONYMS[t] ?? [])].some((v) => tokenMatch(v, x))));
}

/** As palavras do nome que não foram ditas: de "escola" para "Escola do João", falta "joao". */
export function faltaDoNome(dito: string, nome: string): string[] {
  const ditas = tokens(dito).flatMap((t) => [t, ...(SYNONYMS[t] ?? [])]);
  return tokens(nome).filter((x) => !GENERIC.has(x) && !ditas.some((v) => tokenMatch(v, x)));
}

/** Acha o item cujo nome mais combina com o texto. Devolve null se nada combinar. */
export function bestMatch<T>(query: string, items: T[], name: (t: T) => string): T | null {
  const q = tokens(query);
  if (!q.length) return null;
  const qExpanded = q.map((t) => [t, ...(SYNONYMS[t] ?? [])]);
  const fq = fold(query);
  let best: T | null = null;
  let bestScore = 0;
  for (const it of items) {
    const n = tokens(name(it));
    if (!n.length) continue;
    let score = 0;
    for (const variants of qExpanded) {
      const igual = n.find((nt) => variants.includes(nt));
      const hit = igual ?? n.find((nt) => variants.some((v) => tokenMatch(v, nt)));
      // a palavra igual vale um pouco mais que a parecida ("casa" é "Casa", não "Casamento")
      if (hit) score += GENERIC.has(hit) ? 0.4 : igual ? 1 : 0.95;
    }
    const fn = fold(name(it)).trim();
    if (fn.length >= 3 && temOnome(fq, fn)) score += 1.5;
    if (score > bestScore) {
      best = it;
      bestScore = score;
    }
  }
  return bestScore >= 0.9 ? best : null;
}

export function capitalize(s: string): string {
  const t = s.trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/**
 * Corta o texto em `max` caracteres sem partir um emoji no meio: cortado entre as duas partes dele, sobrava meia letra
 * (um texto quebrado, que o WhatsApp e o banco de dados recusam).
 */
export function cortar(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max).replace(/[\uD800-\uDBFF]$/, "").replace(/\u200D$/, "");
}

/** Remove o *negrito* e _itálico_ do WhatsApp. */
export function plain(s: string): string {
  return s.replace(/[*_~]/g, "");
}

/** "R$ 42,00" nunca se parte em duas linhas: o "R$" fica preso ao número. */
export const prendeReal = (t: string): string => t.replace(/R\$ (?=-?\d)/g, "R$\u00a0");

/**
 * Para texto que quebra linha (cartões do WhatsApp e do app): o "R$" fica colado no número e as duas últimas
 * palavras ficam juntas, para nenhuma palavra ficar sozinha na última linha.
 */
export function semPalavraSozinha(t: string): string {
  const s = prendeReal(t);
  const i = s.lastIndexOf(" ");
  if (i <= 0) return s;
  const fim = s.slice(i + 1);
  return fim.length <= 14 ? `${s.slice(0, i)}\u00a0${fim}` : s;
}

/** O que vem depois de "cê": sem um destes, "ce" pode ser um nome, uma sigla ou um pedaço de outra coisa. */
const DEPOIS_DE_CE = "(?:ach\\w+|pod\\w+|sab\\w+|consegu\\w+|entend\\w+|viu|v[eê]|vai|t[aá]|est[aá]|tem|tinha|quer|queria|faz|fez|faria|lembr\\w+|anot\\w+|cuid\\w+|falou|fala|disse|diz|pens\\w+|recomend\\w+|indic\\w+|conhece|precisa|me|j[aá]|ainda|n[aã]o|n|que|q)";
/** "vc", "q", "hj", "tb", "cê", "da pra i", "p comprar": como se escreve no celular, por extenso. */
export function semInternetes(t: string): string {
  return t
    .replace(new RegExp(`(^\\s*[Cc]|(?<!(?:^|\\s)(?:a|à|o|da|na|do|no|com|dona|pr[ao]|para)\\s*)(?<=[\\s,.!?])c)[eê]s?(?=\\s+${DEPOIS_DE_CE}(?![\\wà-ú]))`, "g"), "você")
    // "da pra i no cinema": o "i" só é "ir" depois de "pra" ("pra i food" é o app)
    .replace(/(^|\s)([Pp](?:r[ao]|ara)?)((?:\s+(?:eu|a gente|nos|nós|nois|ele|ela))?)\s+[ií](?=\s*(?:$|[?,.!])|\s+(?!(?:food|phone|pad|cloud|mac)\b))/g, "$1$2$3 ir")
    // "guardar p comprar um tênis": só antes de verbo ("camiseta p" e "R$ 5 p/ pessoa" ficam como estão)
    .replace(/(^|\s)p(?=\s+(?:eu\s+|a gente\s+)?[a-zà-ú]*(?:ar|er|ir)(?![\wà-ú]))(?!\s+(?:celular|mulher|bar|lar|colher|qualquer)(?![\wà-ú]))/g, "$1para")
    .replace(/\b(?:qro|kero)\b/gi, "quero").replace(/\bqria\b/gi, "queria")
    .replace(/(^|\s)[qk](?=\s)/gi, "$1que").replace(/(^|\s)(?:vc|vcs|c)(?=\s)/gi, "$1você")
    .replace(/(^|\s)eh(?=\s)/gi, "$1é").replace(/(^|\s)hj(?=\s|$|[?,.])/gi, "$1hoje").replace(/(^|\s)(?:tbm|tb)(?=\s|$|[?,.])/gi, "$1também")
    .replace(/(^|\s)pq(?=\s)/gi, "$1porque").replace(/\bn(?:um|aum) sei\b/gi, "não sei").replace(/(^|\s)n(?=\s)/gi, "$1não");
}
/** A pergunta por extenso e sem rodeio, para o leitor de sempre: "ce acha q da pra i no cinema" é "da pra ir no cinema?". */
export function perguntaPorExtenso(t: string): string {
  const s = semInternetes(t).trim(), semRodeio = s.replace(/^(?:(?:oi|ei|olha|ent[aã]o|e a[ií]|banqueiro|me diz)[ ,]+)*(?:ser[aá] que )?voc[eê]s? acha(?:m)? que (?=(?:eu )?(?:d[aá] p|posso|consigo|devo|cabe|rola|vale))/i, "");
  return semRodeio === s || /[?]\s*$/.test(s) ? semRodeio : `${semRodeio.replace(/[.!\s]+$/, "")}?`;
}
