// Senha, CPF, cartão, boleto e chave Pix não saem do app: antes de alguém ler a mensagem (ou a conversa de antes), o número
// dá lugar a um aviso do que era. Quem lê entende que veio uma senha, sem ver qual.

const digitos = (t: string) => t.replace(/\D/g, "");

/** O CPF certo tem os dois últimos números calculados dos outros: um celular de 11 números quase nunca passa. */
function cpfCerto(n: string): boolean {
  if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
  const dv = (ate: number) => { let s = 0; for (let i = 0; i < ate; i++) s += Number(n[i]) * (ate + 1 - i); return ((s * 10) % 11) % 10; };
  return dv(9) === Number(n[9]) && dv(10) === Number(n[10]);
}

const VERBO = String.raw`(?:gast|pagu|compr|receb|caiu|deu|foi|custa|custou)`;
const SENHA = String.raw`(?:senhas?|pin|cvv|cvc|token|c[oó]digo (?:de seguran[cç]a|de acesso|de verifica[cç][aã]o|que (?:chegou|veio|recebi)|do (?:banco|cart[aã]o|sms|app)))`;

const TROCAS: [RegExp, string | ((achado: string) => string)][] = [
  // Pix copia e cola e a chave aleatória
  [/\b000201[\w.+*@/:%$ -]{30,}/g, "(código Pix escondido)"],
  [/\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi, "(chave Pix escondida)"],
  // boleto (44 a 48 números) e cartão (14 a 19, de quatro em quatro); menos que isso, com o 55 na frente, é telefone
  [/\d(?:[ .-]{0,2}\d){43,47}(?!\d)/g, "(código de boleto escondido)"],
  [/(?<![\d,.])(?:\d{4}[ .-]\d{4}[ .-]\d{4}[ .-]\d{2,7}|\d{4}[ .-]\d{6}[ .-]\d{4,5}|\d{14,19})(?![\d,])/g, "(número de cartão escondido)"],
  [/(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-?\d{2}(?!\d)/g, "(CNPJ escondido)"],
  [/(?<!\d)\d{3}\.\d{3}\.\d{3}-?\d{2}(?!\d)/g, "(CPF escondido)"],
  [/(?<![\d,.])\d{9}-?\d{2}(?![\d,])/g, (x) => (cpfCerto(digitos(x)) ? "(CPF escondido)" : x)],
  // "4821 é a senha do cartão"
  [new RegExp(String.raw`(?<![\d,.])\d{3,8}(?=\s*(?:é|eh|e|=)\s*(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}(?![\wà-ú]))`, "gi"), "(senha escondida)"],
];
/** O que vem depois do nome: "a senha do banco é Abacate#77", "senha 4821", "meu rg é 12.345.678-9", "pix: 11 90000-0000". */
const DEPOIS: [RegExp, string][] = [
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?:(?! ?(?:${VERBO}|nenhum|n[aã]o\b|nunca))[ ,]+[a-zà-ú]{1,14}){0,5}?\s*(?:é|eh|=|:|-)\s*)(?!\()(\S{3,})`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?:(?! ?${VERBO})[ ]+[a-zà-ú]{1,14}){0,4}?\s*(?:e|:|=|-)?\s*)(\d{3,8})(?![\d,]|\.\d| ?(?:reais|conto|x\b|vezes))`, "gi"), "(senha escondida)"],
  [/(?<![\wà-ú])((?:cpf|rg|cnh|cnpj|pis|passaporte|t[ií]tulo de eleitor)(?:[ ,]+[a-zà-ú]{1,10}){0,3}?\s*(?:é|eh|e|:|=)?\s*)(\d[\d.\-/ ]{4,}\d[\dxX]?)/gi, "(documento escondido)"],
  [/(?<![\wà-ú])(ag(?:ê|e)ncia\s*:?\s*)(\d{3,5}(?:-\w)?(?:\s*(?:,|e)?\s*(?:conta(?: corrente| poupan[cç]a)?|c\/c)\s*:?\s*\d[\d.-]{3,})?)/gi, "(conta escondida)"],
  [/(?<![\wà-ú])((?:pix|chave)(?![\wà-ú])[^\n\d@]{0,25}?)([\w.+-]+@[\w-]+\.[\w.]+|\+?\(?\d[\d() .-]{8,}\d)/gi, "(chave Pix escondida)"],
];
const EMAIL = /[\w.+-]+@[\w-]+\.[a-z][\w.]+/gi;

/** O texto sem o que não pode sair do app. Sem nada para esconder, volta igual. `dela`: foi a pessoa que escreveu (o app fala de senha, mas nunca diz uma). */
export function semSegredos(texto: string, dela = true): string {
  if (!/\d|@|senha|token/i.test(texto)) return texto;
  let t = texto;
  for (const [re, por] of TROCAS) t = typeof por === "string" ? t.replace(re, por) : t.replace(re, (x: string) => por(x));
  for (const [re, por] of dela ? DEPOIS : DEPOIS.slice(1)) t = t.replace(re, (_m, antes: string) => `${antes}${por}`);
  return t.replace(EMAIL, "(e-mail escondido)");
}
