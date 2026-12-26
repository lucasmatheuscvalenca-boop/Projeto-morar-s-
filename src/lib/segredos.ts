// Senha, CPF, cartão, boleto e chave Pix não saem do app: antes de alguém ler a mensagem (ou a conversa de antes), o número
// dá lugar a um aviso do que era. Quem lê entende que veio uma senha, sem ver qual. E valor não é segredo: "1200 1350 1400
// 1500" são quatro meses de comissão, e quem lê precisa deles.

const digitos = (t: string) => t.replace(/\D/g, "");

/** O CPF certo tem os dois últimos números calculados dos outros: um celular de 11 números quase nunca passa. */
function cpfCerto(n: string): boolean {
  if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
  const dv = (ate: number) => { let s = 0; for (let i = 0; i < ate; i++) s += Number(n[i]) * (ate + 1 - i); return ((s * 10) % 11) % 10; };
  return dv(9) === Number(n[9]) && dv(10) === Number(n[10]);
}
/** A conta do último número do cartão, igual em todas as bandeiras. */
function cartaoCerto(n: string): boolean {
  let s = 0;
  for (let i = 0; i < n.length; i++) { let x = Number(n[n.length - 1 - i]); if (i % 2) x = x * 2 > 9 ? x * 2 - 9 : x * 2; s += x; }
  return s % 10 === 0;
}
/** Quatro valores seguidos têm a forma de um cartão ("1200 1350 1400 1500"): valor redondo, começo que cartão não tem, ou conversa de dinheiro. */
function pareceCartao(x: string, texto: string): boolean {
  const n = digitos(x), partes = x.split(/[ .-]/);
  if (partes.length < 3) return true;
  if (!/^[2-6]/.test(n) || partes.every((p) => /[05]$/.test(p))) return false;
  return cartaoCerto(n) || /\bcart[aã]o|\bvalidade|\bcvv|\bvence em/i.test(texto) || !/\b(?:receb\w*|entrou|entraram|ganh\w*|vend\w*|comiss\w*|fatur\w*|mes(?:es)?|m[eê]s|semanas?|gast\w*|pagu\w*|valor(?:es)?)\b/i.test(texto);
}

const VERBO = String.raw`(?:gast|pagu|compr|receb|caiu|deu|foi|custa|custou)`;
const SENHA = String.raw`(?:senhas?|pin|cvv|cvc|token|c[oó]digo (?:de seguran[cç]a|de acesso|de verifica[cç][aã]o|que (?:chegou|veio|recebi)|do (?:banco|cart[aã]o|sms|app)))`;
/** Acabou o número: não vem outro algarismo, nem os centavos. A vírgula de "4821, gastei 50" é da frase. */
const FIM = String.raw`(?!\d|[.,]\d)`;
const NAO_E_VALOR = String.raw`(?! ?(?:reais|contos?|x\b|vezes))`;
/** "de 4 dígitos", "com 6 números": faz parte do nome da senha. */
const TAMANHO = String.raw`(?:[ ]+(?:de |com )?\d{1,2} (?:d[ií]gitos|n[uú]meros))?`;
/** Celular ou fixo com DDD: "11 98765-4321", "(11) 3456-7890", "+55 11987654321". */
const TELEFONE = String.raw`(?<![\d,.])(?:\+?55[ .-]?)?\(?\d{2}\)?[ .-]?(?:9[ .-]?)?\d{4}[ .-]?\d{4}(?!\d)`;

const TROCAS: [RegExp, string | ((achado: string, texto: string) => string)][] = [
  // Pix copia e cola e a chave aleatória
  [/\b000201[\w.+*@/:%$ -]{30,}/g, "(código Pix escondido)"],
  [/\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi, "(chave Pix escondida)"],
  // boleto (44 a 48 números) e cartão (14 a 19, de quatro em quatro); menos que isso, com o 55 na frente, é telefone.
  // Uma fila de valores ("1200 1350 1400…", doze meses) também passa dos 44: grupos iguais de até quatro são valores
  [/\d(?:[ .-]{0,2}\d){43,47}(?!\d)/g, (x) => (/^\d{2,4}(?: \d{2,4})+$/.test(x) ? x : "(código de boleto escondido)")],
  [new RegExp(String.raw`(?<![\d,.]|\d )(?:\d{4}[ .-]\d{4}[ .-]\d{4}[ .-]\d{2,4}(?:[ .-]\d{3})?|\d{4}[ .-]\d{4}[ .-]\d{4}[ .-]\d{5,7}|\d{4}[ .-]\d{6}[ .-]\d{4,5}|\d{14,19})(?! \d{3,4}\b)${FIM}`, "g"), (x, t) => (pareceCartao(x, t) ? "(número de cartão escondido)" : x)],
  [/(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-?\d{2}(?!\d)/g, "(CNPJ escondido)"],
  [/(?<!\d)\d{3}\.\d{3}\.\d{3}-?\d{2}(?!\d)/g, "(CPF escondido)"],
  [new RegExp(String.raw`(?<![\d,.])(?:\d{9}-?\d{2}|\d{3} \d{3} \d{3}[ -]\d{2})${FIM}`, "g"), (x) => (cpfCerto(digitos(x)) ? "(CPF escondido)" : x)],
  // "4821 é a senha do cartão", "11 98765-4321, é minha chave pix"
  [new RegExp(String.raw`(?<![\d,.])\d{3,8}(?=,?\s*(?:é|eh|e|=)\s*(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}(?![\wà-ú]))`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`${TELEFONE}(?=,?\s*(?:que )?(?:é|eh|=)\s*(?:a |o )?(?:minha |meu |nossa )?(?:chave|pix)(?![\wà-ú]))`, "gi"), "(chave Pix escondida)"],
];
/** O que vem depois do nome: "a senha do banco é Abacate#77", "senha 4821", "meu rg é 12.345.678-9", "pix: 11 90000-0000". */
const DA_SENHA: [RegExp, string][] = [
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${TAMANHO}(?:(?! ?(?:${VERBO}|nenhum|n[aã]o\b|nunca))[ ,]+[a-zà-ú]{1,14}){0,5}?${TAMANHO}\s*(?:é|eh|=|:|-)\s*)(?!\()([^\s,;]{3,})`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?:(?! ?${VERBO})[ ]+[a-zà-ú]{1,14}){0,4}?\s*(?:e|:|=|-)?\s*)(\d{3,8})${FIM}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  // sem o "é", só o que mistura letra e número parece senha: "login ana senha abacate77", "troquei a senha pra abacate77"
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?:(?! ?${VERBO})[ ,]+[a-zà-ú]{1,14}){0,4}?[ ]+)(?!\(|r\$|\d+(?:h\d*|x|k|kg|km|gb|mil|reais)(?![\wà-ú]))((?=[^\s,;]*\d)(?=[^\s,;]*[a-zà-ú@#$%&*!])[^\s,;]{5,})`, "gi"), "(senha escondida)"],
  [/(?<![\wà-ú])((?:login|usu[aá]rio|user)\s[^\n]{1,40}?\ssenha\s+)(?!\()([^\s,;]{4,})/gi, "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo d[aeo] [a-zà-ú]{2,14}\s*(?::|=)\s*)(\d{4,8})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"],
];
const DEPOIS: [RegExp, string][] = [
  [/(?<![\wà-ú])((?:cpf|rg|cnh|cnpj|pis|passaporte|t[ií]tulo de eleitor)(?:[ ,]+[a-zà-ú]{1,10}){0,3}?\s*(?:é|eh|e|:|=)?\s*)(\d[\d.\-/ ]{4,}\d[\dxX]?)/gi, "(documento escondido)"],
  // a conta do banco: com a agência na frente, ou com o número do fim ("12345-6"). "paguei a agência 2500" é a de viagem
  [/(?<![\wà-ú])(ag(?:(?:ê|e)ncia|\.)?\s*:?\s*)(\d{3,5}(?:-\w)?\s*(?:,|e|\/)?\s*(?:conta(?: corrente| poupan[cç]a)?|c\/?c|c\/?p)\s*:?\s*\d[\d.-]{3,})/gi, "(conta escondida)"],
  [/(?<![\wà-ú])((?:conta(?: corrente| poupan[cç]a)?|c\/?c|c\/?p)\s*:?\s*)(\d[\d.]{3,11}-[\dxX])(?![\wà-ú])/gi, "(conta escondida)"],
  // "pegar a chave com o corretor 11 9…" é a chave da porta
  [new RegExp(String.raw`(?<![\wà-ú])((?:pix|(?:minha|nossa|sua) chave|chave(?=\s*(?:é|eh|e|:|=|celular|telefone|aleat|e-?mail)))(?![\wà-ú])[^\n\d@+(]{0,25}?)([\w.+-]+@[\w-]+\.[\w.]+|${TELEFONE})`, "gi"), "(chave Pix escondida)"],
];
const EMAIL = /[\w.+-]+@[\w-]+\.[a-z][\w.]+/gi;
const TEM = /\d|@|senha|token/i;

const trocar = (t: string, lista: [RegExp, string][]) => lista.reduce((x, [re, por]) => x.replace(re, (_m, antes: string) => `${antes}${por}`), t);

/** O texto sem o que não pode sair do app. Sem nada para esconder, volta igual. `dela`: foi a pessoa que escreveu (o app fala de senha, mas nunca diz uma). */
export function semSegredos(texto: string, dela = true): string {
  if (!TEM.test(texto)) return texto;
  let t = texto;
  for (const [re, por] of TROCAS) t = typeof por === "string" ? t.replace(re, por) : t.replace(re, (x: string) => por(x, texto));
  if (dela) t = trocar(t, DA_SENHA);
  return trocar(t, DEPOIS).replace(EMAIL, "(e-mail escondido)");
}

/**
 * Sem quem entenda a conversa, a leitura do app procura valores: "paguei 50 no mercado, a senha do cartão é 4821" não são
 * R$ 4.821. Sai só o pedaço da senha; boleto, chave e documento têm quem cuide deles.
 */
export function semSenha(texto: string): string {
  if (!TEM.test(texto)) return texto;
  const t = trocar(texto.replace(TROCAS[7][0], "(senha escondida)"), DA_SENHA);
  if (t === texto) return texto;
  const limpo = t
    .replace(new RegExp(String.raw`[,.;]?\s*(?:e\s+)?(?:(?:a|o|as|minha|meu|nossa)\s+){0,2}(?:${SENHA}|c[oó]digo d[aeo] [a-zà-ú]{2,14})[^,;\n(]*\((?:senha|código) escondid[ao]\)`, "gi"), "")
    .replace(/\(senha escondida\)[^,;\n]*/gi, "")
    .replace(/^[\s,;]+|[\s,;]+$/g, "").replace(/\s{2,}/g, " ");
  return limpo || t;
}
