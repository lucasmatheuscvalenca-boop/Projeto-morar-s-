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
  const n = digitos(x), partes = x.split(/[ .-]+/);
  if (partes.length < 3) return true;
  if (!/^[2-6]/.test(n) || partes.every((p) => /[05]$/.test(p))) return false;
  return cartaoCerto(n) || /\bcart[aã]o|\bvalidade|\bcvv|\bvence em/i.test(texto) || !/\b(?:receb\w*|entrou|entraram|ganh\w*|vend\w*|comiss\w*|fatur\w*|mes(?:es)?|m[eê]s|semanas?|gast\w*|pagu\w*|valor(?:es)?)\b/i.test(texto);
}

/** O verbo de quem conta dinheiro: o número que vem depois é valor ("troquei a senha e deixei 120 no estacionamento"). */
const VERBO = String.raw`(?:gast|pagu|compr|receb|caiu|deu|foi|custa|custou|deix[eo]|saqu|tirei|tirou|mand[eo]|transfer|sobrou|bot[eo]|coloq|guard[eo]|deposit|torr[eo]|cobr[eo]|vend[ie]|ganh[eo]|entrou|devolv|emprest|usei|perdi|peguei|separei|abastec|almocei|jantei)`;
/** As palavras entre "senha" e o número: "do gov.br", "do meu e-mail", "que eu mandei ontem". */
const PALAVRA = String.raw`[a-zà-ú]{1,14}(?:[.-][a-zà-ú]{1,6}){0,2}`;
const NO_MEIO = String.raw`(?: +que (?:(?:eu|voc[eê]|el[ea]|o|a|me|te|se|nos) ){0,2}${PALAVRA}|(?! +${VERBO}) +${PALAVRA})`;
const SENHA = String.raw`(?:senhas?|pin|cvv|cvc|token|c[oó]digo (?:de seguran[cç]a|de acesso|de verifica[cç][aã]o|que (?:chegou|veio|recebi)|do (?:banco|cart[aã]o|sms|app)))`;
/** Acabou o número: não vem outro algarismo, nem os centavos. A vírgula de "4821, gastei 50" é da frase. */
const FIM = String.raw`(?!\d|[.,]\d)`;
const NAO_E_VALOR = String.raw`(?! ?(?:reais|contos?|x\b|vezes))`;
/** "de 4 dígitos", "com 6 números": faz parte do nome da senha. */
const TAMANHO = String.raw`(?:[ ]+(?:de |com )?\d{1,2} (?:d[ií]gitos|n[uú]meros))?`;
/** Celular ou fixo com DDD: "11 98765-4321", "(11) 3456-7890", "+55 11987654321". */
const TELEFONE = String.raw`(?<![\d,.])(?:\+?55[ .-]?)?\(?\d{2}\)?[ .-]?(?:9[ .-]?)?\d{4}[ .-]?\d{4}(?!\d)`;

/** Dezesseis números com começo e fim de cartão, no meio de outros números (validade, outro cartão). */
const CARTAO_JUNTO = /(?<!\d)\d{4}[ .-]{1,2}\d{4}[ .-]{1,2}\d{4}[ .-]{1,2}\d{4}(?: \d{3})?(?!\d)/g;
/** Um número só, em algarismo ou por extenso: "4 8 2 1", "quatro oito dois um". */
const UM_NUMERO = String.raw`(?:\d(?!\d)|(?:zero|um|dois|tr[eê]s|quatro|cinco|seis|meia|sete|oito|nove)(?![\wà-ú]))`;
/** O número fechou, e não é valor: "a senha foi 4821", e não "a senha era 30 reais". */
const FIM_SENHA = String.raw`(?![\wà-ú]|[.,]\d)${NAO_E_VALOR}`;
/** "4821, senha do banco": o número no começo da frase, e a senha fechando. Em "paguei 120, senha do banco travou", os 120 são o pagamento. */
const SOLTO = String.raw`(?<=(?:^|[\n.;:!?,]|(?<![\wà-ú])(?:anota|anote|guarda|guarde|lembra|salva)(?: a[ií])?)\s*)`;
const DE_QUE_SENHA = String.raw`(?: d[aeo]s? (?:meu |minha )?${PALAVRA}(?: (?:de )?(?:cr[eé]dito|d[eé]bito|nubank|ita[uú]|inter|bradesco|santander|caixa|picpay))?)?\s*(?=$|[,.;!?\n])`;
/** "4821 é a senha do cartão", e sem o acento só quando a frase acaba aí ("mercado 350 e a senha do cartão é 4821"). */
const SENHA_ATRAS = new RegExp(String.raw`(?<![\d,.])\d{3,8}(?=,?\s*(?:é|eh|=)\s*(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}(?![\wà-ú]))|${SOLTO}\d{3,8}(?=(?:,| e)\s*(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}${DE_QUE_SENHA})`, "gi");
const TROCAS: [RegExp, string | ((achado: string, texto: string) => string)][] = [
  // Pix copia e cola e a chave aleatória
  [/\b000201[\w.+*@/:%$ -]{30,}/g, "(código Pix escondido)"],
  [/\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi, "(chave Pix escondida)"],
  // boleto (44 a 48 números) e cartão (14 a 19, de quatro em quatro); menos que isso, com o 55 na frente, é telefone.
  // Uma fila de valores ("1200 1350 1400…", doze meses) também passa dos 44: grupos iguais de até quatro são valores
  [/\d(?:[ .-]{0,2}\d){43,47}(?!\d)/g, (x) => (/^\d{2,4}(?: \d{2,4})+$/.test(x) ? x : "(código de boleto escondido)")],
  [CARTAO_JUNTO, (x, t) => { const n = digitos(x).slice(0, 16); return /^[2-6]/.test(n) && cartaoCerto(n) && !x.split(/[ .-]+/).every((p) => /[05]$/.test(p)) && (/\bcart|valid|cvv/i.test(t) || !/\b(?:receb|entr|ganh|vend|comiss|fatur|m[eê]s|gast|pagu|valor)/i.test(t)) ? "(número de cartão escondido)" : x; }],
  [new RegExp(String.raw`(?<![\d,.]|\d )(?:\d{4}[ .-]{1,2}\d{4}[ .-]{1,2}\d{4}[ .-]{1,2}\d{2,4}(?:[ .-]\d{3})?|\d{4}[ .-]\d{4}[ .-]\d{4}[ .-]\d{5,7}|\d{4}[ .-]\d{6}[ .-]\d{4,5}|\d{14,19})(?! \d{3,4}\b)${FIM}`, "g"), (x, t) => (pareceCartao(x, t) ? "(número de cartão escondido)" : x)],
  [/(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-?\d{2}(?!\d)/g, "(CNPJ escondido)"],
  [/(?<!\d)\d{3}\.\d{3}\.\d{3}-?\d{2}(?!\d)/g, "(CPF escondido)"],
  [new RegExp(String.raw`(?<![\d,.])(?:\d{9}-?\d{2}|\d{3}[ -]\d{3}[ -]\d{3}[ -]\d{2})${FIM}`, "g"), (x) => (cpfCerto(digitos(x)) ? "(CPF escondido)" : x)],
  // "4821 é a senha do cartão", "11 98765-4321, é minha chave pix"
  [SENHA_ATRAS, "(senha escondida)"],
  [new RegExp(String.raw`${TELEFONE}(?=,?\s*(?:que )?(?:é|eh|=)\s*(?:a |o )?(?:minha |meu |nossa )?(?:chave|pix)(?![\wà-ú]))`, "gi"), "(chave Pix escondida)"],
];
/** Entre uma senha e a segunda: "antiga 4821 nova 5932", "4821 e a nova é 5932", "4821 por 5932", "4821, agora é 5932", "e do banco 5932". */
const A_OUTRA = String.raw`\(senha escondida\)(?:[,;.]?\s*(?:e |mas |agora |depois )*(?:(?:a|o|pra|para|por) )*(?:nova|novo|antiga|outra|atual|velha|anterior|agora)(?: senha)?,?\s*(?:(?:é|eh|:|=|virou|ficou)\s*)?|\s+(?:para|pra|por|ou)(?: a)?\s+|,?\s+e (?:a )?d[aeo] (?:meu |minha )?(?:banco|cart[aã]o|app|celular|e-?mail|wi-?fi|gov(?:\.br)?|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay)\s*(?:(?:é|eh|:|=)\s*)?)`;
/** As palavras de quem conta que trocou de senha: entre duas delas, um número solto é a outra senha, e não um valor. */
const DA_TROCA = String.raw`(?:d[aeo]|para|pra|pro|por|pel[ao]|ou|e|a|o|as|no lugar d[aeo]|em vez d[aeo]|nov[ao]|antig[ao]|velh[ao]|atual|outr[ao]|anterior|primeira|segunda|agora|antes|depois|hoje|ontem|era|é|eh|foi|virou|ficou|passou|mudou|mudei|troquei|trocada|usava|que|eu|minha|meu|senhas?|banco|cart[aã]o|app|celular|e-?mail|wi-?fi|gov(?:\.br)?|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay)(?![\wà-ú])`;
/** Depois do número vem o que ele pagou ("1200 de luz", "50 no mercado", "30 reais"): é valor. */
const PAGOU_ALGO = String.raw`(?! *(?:reais|real|contos?|pilas?|mil|x|vezes)(?![\wà-ú])| +(?:d[aeo]s?|n[ao]s?|pr[aoe]s?|para|com|em|foi|é|eh) +(?!\d|${DA_TROCA}))`;
/** O que vem depois do nome: "a senha do banco é Abacate#77", "senha 4821", "meu rg é 12.345.678-9", "pix: 11 90000-0000". */
const DA_SENHA: [RegExp, string][] = [
  // "4 8 2 1", "4, 8, 2, 1" e "quatro oito dois um": a senha dita número por número. De dois em dois ("48 21"), só depois do "é"
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:é|eh|:|=)?\s*)(${UM_NUMERO}( |, |-)${UM_NUMERO}(?:\3${UM_NUMERO}){1,6})${FIM_SENHA}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:é|eh|:|=)\s*)(\d{2}( |-)\d{2}(?:\3\d{2}){0,2}|(\d{4}) \4)${FIM_SENHA}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?: d[aeo]s? (?:meu |minha )?(?:banco|cart[aã]o|app|conta|gov\.br|gov|e-?mail|celular|wi-?fi|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay))?\s+(?:foi|era)\s+)(\d{4,8})${FIM}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo(?: d[aeo] [a-zà-ú]{2,14})?\s*(?:é|eh|:|=)\s*)((?:g-)?\d{4,8}|\d{3}[- ]\d{3})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${TAMANHO}(?:(?! +(?:nenhum|n[aã]o\b|nunca))(?:${NO_MEIO}|, *(?:(?:a|o|aquela) )?(?:d[aeo]s?|que) ${PALAVRA})){0,5}?${TAMANHO},?\s*(?:é|eh|=|:|-)\s*)(?!\()([^\s,;”]{3,})`, "gi"), "(senha escondida)"],
  // "troquei a senha e 120 de luz" são os 120 da luz
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:e|:|=|-)?\s*)((?<! e )\d{3,8}|\d{3,8}(?!\d| de ))${FIM}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  // sem o "é", só o que mistura letra e número parece senha: "login ana senha abacate77", "troquei a senha pra abacate77"
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?:,?${NO_MEIO}){0,4}?[ ]+)(?!\(|r\$|\d+(?:h\d*|x|k|kg|km|gb|mil|reais)(?![\wà-ú]))((?=[^\s,;]*\d)(?=[^\s,;]*[a-zà-ú@#$%&*!])[^\s,;]{5,})`, "gi"), "(senha escondida)"],
  [/(?<![\wà-ú])((?:login|usu[aá]rio|user)\s[^\n]{1,40}?\ssenha\s+)(?!\()([^\s,;]{4,})/gi, "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo d[aeo] [a-zà-ú]{2,14}\s*(?::|=)\s*)(\d{4,8})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"],
  // "senha antiga 4821 nova 5932": a segunda também é senha
  // na dúvida, some: "mudei a senha para 5932 de 4821", "senha 4821 trocada por 5932", "mudei de 4821 para 5932 a senha do banco"
  [new RegExp(String.raw`()(?=\d{3})(?<=\(senha escondida\)(?: +(?:${DA_TROCA}|\d{3,8}))* +)\d{3,8}${FIM}${PAGOU_ALGO}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`()(?=\d{3})(?<=(?<![\wà-ú])(?:troquei|mudei|alterei|atualizei)(?: +(?:${DA_TROCA}|\d{3,8}))* +)\d{3,8}${FIM}(?=(?: +(?:${DA_TROCA}|n[ao]|\d{3,8}))* +${SENHA}(?![\wà-ú]))`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(${A_OUTRA})(\d{4,8}${FIM}${NAO_E_VALOR}|(?=[^\s,;]*\d)(?=[^\s,;]*[a-zà-ú@#$%&*!])(?!r\$|\d+(?:h\d*|x|k|kg|km|gb|mil|reais)(?![\wà-ú]))[^\s,;()]{5,})`, "gi"), "(senha escondida)"],
];
const DEPOIS: [RegExp, string][] = [
  [/(?<![\wà-ú])((?:cpf|rg|cnh|cnpj|pis|passaporte|t[ií]tulo de eleitor)(?:[ ,]+[a-zà-ú]{1,10}){0,3}?\s*(?:é|eh|e|:|=)?\s*)(?!\d{1,3}\.\d{3}(?:,\d{2})?(?![\d.\-/]))(\d[\d.\-/ ]{4,}\d[\dxX]?)/gi, "(documento escondido)"],
  // a conta do banco: com a agência na frente, ou com o número do fim ("12345-6"). "paguei a agência 2500" é a de viagem
  [/(?<![\wà-ú])(ag(?:(?:ê|e)ncia|\.)?\s*:?\s*)(\d{3,5}(?:-\w)?\s*(?:,|e|\/)?\s*(?:conta(?: corrente| poupan[cç]a)?|c\/?c|c\/?p)\s*:?\s*\d[\d.-]{3,})/gi, "(conta escondida)"],
  [/(?<![\wà-ú])((?:conta(?: corrente| poupan[cç]a)?|c\/?c|c\/?p)\s*(?:é|eh|:|n[uú]mero|n[º.]?)?\s*)(\d[\d.]{3,11}-[\dxX])(?![\wà-ú])/gi, "(conta escondida)"],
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

/** "código 4821 do uber eats, gastei 50": não é segredo, e também não é valor. */
const CODIGO_SOLTO: [RegExp, string] = [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo (?:de n[uú]mero |n[uú]mero )?)(\d{3,8})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"];

/**
 * Sem quem entenda a conversa, a leitura do app procura valores: "paguei 50 no mercado, a senha do cartão é 4821" não são
 * R$ 4.821. Sai só o pedaço da senha; boleto, chave e documento têm quem cuide deles.
 */
export function semSenha(texto: string): string {
  if (!TEM.test(texto)) return texto;
  const t = trocar(texto.replace(SENHA_ATRAS, "(senha escondida)"), [...DA_SENHA, DEPOIS[0], CODIGO_SOLTO]);
  if (t === texto) return texto;
  const limpo = t
    .replace(new RegExp(String.raw`(?:${A_OUTRA}|\(senha escondida\)(?: +${DA_TROCA})* +)(?=\(senha escondida\))`, "gi"), "")
    // "mudei de 4821 para 5932 a senha do banco e gastei 30": sai a troca, ficam os 30
    .replace(new RegExp(String.raw`(?<![\wà-ú])(?:(?:eu|j[aá]) +)*(?:troquei|mudei|alterei|atualizei)(?: +${DA_TROCA})* +\(senha escondida\)(?: +(?:${DA_TROCA}|n[ao]))* +${SENHA}(?: +${DA_TROCA})*`, "gi"), "")
    .replace(new RegExp(String.raw`[,.;]?\s*(?:e\s+)?(?:(?:(?:eu|j[aá])\s+)*(?:troquei|mudei|alterei)\s+)?(?:(?:a|o|as|minha|meu|nossa)\s+){0,2}(?:${SENHA}|c[oó]digo|cpf|rg|cnh|cnpj|pis|passaporte)(?![\wà-ú])[^,;\n(]*\((?:senha|código|documento) escondid[ao]\)`, "gi"), "")
    .replace(new RegExp(String.raw`\(senha escondida\)(?:,\s*(?:a |o )?(?:minha |meu )?${SENHA}(?![\wà-ú]))?[^,;\n]*`, "gi"), "")
    .replace(/^(?:[\s,;]+|e\s+)+|[\s,;]+$/gi, "").replace(/\s{2,}/g, " ");
  return limpo || t;
}
