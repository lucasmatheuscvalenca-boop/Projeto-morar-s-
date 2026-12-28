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
const SENHA = String.raw`(?:senhas?|pins?|cvvs?|cvcs?|tokens?|c[oó]digo (?:de seguran[cç]a|de acesso|de verifica[cç][aã]o|que (?:chegou|veio|recebi)|do (?:banco|cart[aã]o|sms|app)))`;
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
/** "4821", "48-21-59", "48 21". */
const NUMERO_DELA = String.raw`(?:\d{3,8}|\d{2}([ -])\d{2}(?:\1\d{2}){0,2})(?!\d|[.,]\d)`;
/** "4821 senha do cartão", sem vírgula. "120 senha do estacionamento" é o que ela pagou. */
const COLADA = String.raw`(?:${SOLTO}|(?<= e ))${NUMERO_DELA}(?= +(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}(?! d[aeo]s? (?:estacionamento|parque|festa|show|evento|fila|brinquedo))${DE_QUE_SENHA.replace("(?=$", "(?= e | \\d|$")})`;
/** "4821 é a senha do cartão", e sem o acento só quando a frase acaba aí ("mercado 350 e a senha do cartão é 4821"). */
const SENHA_ATRAS = new RegExp(String.raw`${COLADA}|(?<![\d,.])(?:\d{2}-\d{2}(?:-\d{2}){0,2}|\d{3,8})(?=(?:(?:,| e| ou) *\d{3,8})*,?\s*(?:é|eh|=|s[aã]o)\s*(?:a |o |as |os )?(?:minhas? |meus? |nossas? )?${SENHA}(?![\wà-ú]))|${SOLTO}(?:\d{2}-\d{2}(?:-\d{2}){0,2}|\d{3,8})(?=(?:,| e)\s*(?:a |o |as )?(?:minha |meu |nossa )?${SENHA}${DE_QUE_SENHA})`, "gi");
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
const A_OUTRA = String.raw`\(senha escondida\)(?:[,;.]?\s*(?:e |mas |agora |depois )*(?:(?:a|o|pra|para|por) )*(?:nova|novo|antiga|outra|atual|velha|anterior|agora)(?: senha)?,?\s*(?:(?:é|eh|:|=|virou|ficou)\s*)?|\s+(?:para|pra|por|ou)(?: a)?\s+|,?\s+(?:e (?:a )?|a )d[aeo] (?:meu |minha )?(?:banco|cart[aã]o|app|celular|e-?mail|wi-?fi|gov(?:\.br)?|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay|m[aã]e|pai|espos[ao]|marido|mulher|filh[ao]|irm[aã]o?|namorad[ao])\s*(?:(?:é|eh|:|=)\s*)?)`;
/** As palavras de quem conta que trocou de senha: entre duas delas, um número solto é a outra senha, e não um valor. */
const DA_TROCA = String.raw`(?:d[aeo]|para|pra|pro|por|pel[ao]|ou|e|a|o|as|no lugar d[aeo]|em vez d[aeo]|nov[ao]|antig[ao]|velh[ao]|atual|outr[ao]|anterior|primeira|segunda|agora|antes|depois|hoje|ontem|era|é|eh|foi|virou|ficou|passou|mudou|mudei|troquei|trocada|usava|que|eu|minha|meu|senhas?|banco|cart[aã]o|app|celular|e-?mail|wi-?fi|gov(?:\.br)?|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay)(?![\wà-ú])`;
/** Depois do número vem o que ele pagou ("1200 de luz", "50 no mercado", "30 reais"): é valor. */
const PAGOU_ALGO = String.raw`(?! *(?:reais|real|contos?|pilas?|mil|x|vezes)(?![\wà-ú])| +(?:d[aeo]s?|n[ao]s?|pr[aoe]s?|para|com|em|foi|é|eh) +(?!\d|${DA_TROCA}))`;
/** De onde é a senha: "do cartão 5932", "4821 (banco)". Sem o "do", só o que não é um gasto ("celular 120" é a conta do celular). */
const LUGAR = String.raw`(?:banco|cart[aã]o|app|cofre|port[aã]o|alarme|cadeado|e-?mail|wi-?fi|gov(?:\.br)?)(?![\wà-ú])`, LUGAR_DO = String.raw`(?:${LUGAR}|(?:celular|porta|site|computador|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay|whats\w*|insta\w*)(?![\wà-ú]))`;
/** Um número sem nada que diga o que ele pagou: acabou ali (no áudio, a frase vem entre aspas), vem outro da fila, ou vem o lugar da senha. */
const SOZINHO = String.raw`(?![\d])(?![.,]\d)(?=\s*(?:$|[\n,;/|.!?)”"'’-]|\((?=[a-zà-ú])|(?:e|ou) |d[aeo]s? (?:meu |minha )?${LUGAR_DO}))`;
/** O código que chega por SMS: "483920", "483 920", "G-483920", "4 8 3 9 2 0". Com quatro ou cinco números, só se não for o que ela pagou. O boleto, em grupos de cinco, não é. */
const DO_SMS = String.raw`(?:(?:(?:g-)?\d{6,8}|\d{3}[ -]\d{3}|\d(?:[ -]\d){3,7})${FIM}${NAO_E_VALOR}|(?:g-)?\d{4,5}${FIM}${PAGOU_ALGO})(?![ .-]\d{4})`;
/** De quem é o código: "do banco", "Itaú", "do Google". O do portão, o do jogo e o do boleto não são. */
const DE_QUEM = String.raw`(?: (?:d[aeo]s? )?(?:meu |minha )?(?:banco|cart[aã]o|app|conta|sms|celular|e-?mail|google|gmail|apple|gov(?:\.br)?|nubank|ita[uú]|inter|bradesco|santander|caixa|picpay|c6|mercado pago|whats\w*|insta\w*|face\w*)(?![\wà-ú]))?`;
const CHEGOU_AQUI = String.raw`(?: (?:aqui|agora|hoje|novo|(?:n[ao]|por|pel[ao]) (?:meu )?(?:celular|sms|e-?mail|whats\w*|mensagem)))*`;
/** "O conserto do código deu 4800", "comprei um código": ali o número é o preço. */
const NAO_E_PRECO = String.raw`(?<!(?<![\wà-ú])(?:(?:conserto|reparo|troca|compra|instala[cç][aã]o) d[aeo]s?|(?:paguei|comprei|gastei|vendi)(?: [a-zà-ú]+)?) )(?<![\wà-ú])`;
/** O que vem depois do nome: "a senha do banco é Abacate#77", "senha 4821", "meu rg é 12.345.678-9", "pix: 11 90000-0000". */
const DA_SENHA: [RegExp, string][] = [
  // "chegou aqui o código 483920", "o código do nubank que chegou no celular foi 483 920", "o código deu 483920"
  [new RegExp(String.raw`${NAO_E_PRECO}(c[oó]d(?:igo|\.)?(?![\wà-ú])${DE_QUEM}${CHEGOU_AQUI}(?: que (?:me )?(?:chegou|veio|recebi|mandaram|apareceu)${CHEGOU_AQUI})?\s*(?:(?:é|eh|:|=|foi|era|deu|apareceu|(?:chegou|veio)[:,]?)\s*)?)${DO_SMS}`, "gi"), "(código escondido)"],
  // "o token do banco deu 5521"
  [new RegExp(String.raw`${NAO_E_PRECO}(tokens?${DE_QUEM}\s+(?:deu|d[aá]|mostrou|gerou|apareceu|veio)\s+)${DO_SMS}`, "gi"), "(senha escondida)"],
  // "483920 é o código", "G-483920 é seu código do Google"
  [new RegExp(String.raw`(?<![\d,.])()(?:(?:g-)?\d{4,8}|\d{3}[ -]\d{3})(?=\s*(?:é|eh)\s*(?:o |a )?(?:meu |seu |nosso )?c[oó]digo(?![\wà-ú])(?! d[aeo]s? (?:produto|barras|boleto|cupom)))`, "gi"), "(código escondido)"],
  // "senha 1: 4821, senha 2: 5932", "senha 48-21", "pin 48 21" e "troquei a senha, 4821" (sozinho: em "…, 250 no mercado" são os 250)
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA} \d\s*[:=]\s*)(\d{3,8})${FIM}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?: (?:d[aeo]s? (?:meu |minha )?)?${LUGAR_DO})? +)(\d{3}-\d{3}(?![\d-])|\d{2}( |-)\d{2}(?:\3\d{2}){0,2}${SOZINHO})${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?: d[aeo]s? (?:meu |minha )?${PALAVRA}){0,2}\s*[,;.]\s*(?:(?:era|foi|é|eh|agora|ficou|virou) +){0,2})(\d{3,8})${SOZINHO}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  // "4 8 2 1", "4, 8, 2, 1" e "quatro oito dois um": a senha dita número por número. De dois em dois ("48 21"), só depois do "é"
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:é|eh|:|=)?\s*)(${UM_NUMERO}( |, |-)${UM_NUMERO}(?:\3${UM_NUMERO}){1,6})${FIM_SENHA}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:é|eh|:|=)\s*)(\d{2}( |-)\d{2}(?:\3\d{2}){0,2}|(\d{4}) \4)${FIM_SENHA}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}(?: d[aeo]s? (?:meu |minha )?(?:banco|cart[aã]o|app|conta|gov\.br|gov|e-?mail|celular|wi-?fi|nubank|ita[uú]|inter|caixa|bradesco|santander|picpay))?\s+(?:foi|era)\s+)(\d{4,8})${FIM}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
  [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo(?: d[aeo] [a-zà-ú]{2,14})?\s*(?:é|eh|:|=)\s*)((?:g-)?\d{4,8}|\d{3}[- ]\d{3})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"],
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${TAMANHO}(?:(?! +(?:nenhum|n[aã]o\b|nunca))(?:${NO_MEIO}|, *(?:(?:a|o|aquela) )?(?:d[aeo]s?|que) ${PALAVRA})){0,5}?${TAMANHO},?\s*(?:é|eh|=|:|-)\s*)(?!\()([^\s,;”]{3,})`, "gi"), "(senha escondida)"],
  // "troquei a senha e 120 de luz" são os 120 da luz
  [new RegExp(String.raw`(?<![\wà-ú])(${SENHA}${NO_MEIO}{0,4}?\s*(?:e|:|=|-)?\s*)(?<![a-zà-ú])((?<! e )\d{3,8}|\d{3,8}(?!\d| de ))${FIM}${NAO_E_VALOR}`, "gi"), "(senha escondida)"],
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

/** "1) 4821", "2. 5932": o número da linha não é a senha. */
const DA_LISTA = String.raw`(?:\d{1,2} ?[).-]\s+)?`;
const ENTRE = String.raw`(?:\s*(?:[,;/|\n-]|(?:e|ou)(?= ))\s*(?:(?:e|ou) +)?${DA_LISTA}|\s+\d{1,2} ?[).]\s+)`;
const DONO = String.raw`(?:\s*\([a-zà-ú .]{2,20}\)|\s+(?:d[aeo]s? (?:meu |minha )?${LUGAR_DO}|${LUGAR}))?`;
/** O começo de uma fila: "senhas:", "as senhas são", "códigos do banco". Em "esqueci as senhas, mercado 250", a vírgula já é outra coisa. */
const CABECA = new RegExp(String.raw`(?<![\wà-ú])(?:senhas|pins|tokens|c[oó]digos)(?![\wà-ú])(?! de barras)(?: d[aeo]s? (?:meus? |minhas? )?${LUGAR_DO})?(?:\s*(?:s[aã]o|:|=))*\s*${DA_LISTA}`, "gi");
const DITA = String.raw`(?:é|eh|:|=)?\s*`;
/** "netflix 4821", numa fila de senhas: qualquer nome, menos o de quem conta um gasto ("gastei 50"). */
const COM_NOME = String.raw`(?!${VERBO}|(?:e|com|eu|mas|para|pra|por|que|r\$) )[a-zà-ú][\wà-ú.&-]*\s*${DITA}(?!r\$)(?=[^\s,;]*\d)[^\s,;()]{3,}${NAO_E_VALOR}`;
/**
 * "senhas: 4821, 5932 e 7788", "senha do banco 4821, do cartão 5932": uma senha puxa as outras da fila. Para no primeiro
 * número que diz o que pagou ("senhas 4821, 150 no mercado"). `tira`: some a fila inteira, e fica só uma no lugar dela.
 */
function daFila(texto: string, tira = false): string {
  const UMA = "(senha escondida)", min = tira ? 1 : 3;
  // na fila também vale "4821 banco" e "1. 4821 2. 5932"
  const solta = String.raw`\d{${min},8}(?:${SOZINHO}|(?= +(?:${LUGAR}|\d{1,2} ?[).]\s)))${NAO_E_VALOR}`, lugar = String.raw`(?:(?:a |o )?d[aeo]s? (?:meu |minha )?${LUGAR_DO}|(?:a |o )?${LUGAR})\s*${DITA}\d{3,8}${SOZINHO}${NAO_E_VALOR}`;
  let fora = "", resto = texto;
  const anda = (nome: boolean) => {
    const outra = new RegExp(String.raw`^${DONO}${ENTRE}(${solta}|${lugar}${nome ? `|${COM_NOME}` : ""})`, "i");
    for (let m = outra.exec(resto); m; m = outra.exec(resto)) {
      if (!tira) fora += m[0].replace(/\S+$/, UMA);
      resto = resto.slice(m[0].length);
    }
    if (tira) resto = resto.replace(new RegExp(`^${DONO}`, "i"), "");
  };
  // as filas com "senhas", e depois o que veio logo atrás de uma já escondida
  for (let m = new RegExp(CABECA).exec(resto); m; m = new RegExp(CABECA).exec(resto)) {
    fora += resto.slice(0, m.index + m[0].length);
    resto = resto.slice(m.index + m[0].length);
    const nua = new RegExp(`^${solta}`, "i").exec(resto), comNome = nua ? null : new RegExp(`^${COM_NOME}`, "i").exec(resto), p = nua ?? comNome;
    if (!p) continue;
    fora = `${tira ? fora.replace(/\s*(?:\d{1,2} ?[).-])?\s*$/, " ") : fora}${tira ? UMA : p[0].replace(/\S+$/, UMA)}`;
    resto = resto.slice(p[0].length);
    anda(!nua);
  }
  resto = fora + resto; fora = "";
  for (let m = /\((?:senha|código) escondid[ao]\)/.exec(resto); m; m = /\((?:senha|código) escondid[ao]\)/.exec(resto)) {
    fora += resto.slice(0, m.index + m[0].length);
    resto = resto.slice(m.index + m[0].length);
    anda(false);
  }
  return fora + resto;
}

const trocar = (t: string, lista: [RegExp, string][]) => lista.reduce((x, [re, por]) => x.replace(re, (_m, antes: string) => `${antes}${por}`), t);

/** O texto sem o que não pode sair do app. Sem nada para esconder, volta igual. `dela`: foi a pessoa que escreveu (o app fala de senha, mas nunca diz uma). */
export function semSegredos(texto: string, dela = true): string {
  if (!TEM.test(texto)) return texto;
  let t = texto;
  for (const [re, por] of TROCAS) t = typeof por === "string" ? t.replace(re, por) : t.replace(re, (x: string) => por(x, texto));
  if (dela) t = daFila(trocar(daFila(t), DA_SENHA));
  return trocar(t, DEPOIS).replace(EMAIL, "(e-mail escondido)");
}

/** "código 4821 do uber eats, gastei 50": não é segredo, e também não é valor. */
const CODIGO_SOLTO: [RegExp, string] = [new RegExp(String.raw`(?<![\wà-ú])(c[oó]digo (?:de n[uú]mero |n[uú]mero )?)(\d{3,8})${FIM}${NAO_E_VALOR}`, "gi"), "(código escondido)"];

/** "Esqueci a senha do banco, ", "troquei a senha e ": o que ela contou da senha, antes ou depois do gasto. */
const CONTOU = String.raw`(?:(?:eu|j[aá]|hoje|ontem) +)*(?:esqueci|perdi|errei|bloqueei|troquei|mudei|n[aã]o (?:lembro|sei|acho)|confundi) +(?:d?[ao]s? )?(?:minhas? |meus? )?${SENHA}(?: d[aeo]s? (?:meu |minha )?${PALAVRA}){0,2}`;
const SO_CONTOU = new RegExp(String.raw`(^|[,.;!\n]\s*)${CONTOU}(?:\s*[,.;!\n]\s*(?:e )?|\s+e\s+(?=(?:eu )?${VERBO}))(?=[^\n]*\d)`, "gi"), CONTOU_NO_FIM = new RegExp(String.raw`(\d[^\n]*?)(?:[,.;!\n]\s*(?:e )?|\s+e\s+)${CONTOU}[\s.!]*$`, "i");
/** "Minha senha tem 6 números": o 6 também não é valor. */
const TEM_TANTOS = new RegExp(String.raw`(?<![\wà-ú])(?:(?:as?|minhas?|meus?) +){0,2}${SENHA}[^\d,.;\n(]{0,25}\d{1,2} (?:d[ií]gitos|n[uú]meros|letras|caracteres)`, "gi");

/** O telefone, o CPF ou o CNPJ de quem recebeu. Dez números seguidos ou mais também: ninguém gasta bilhões. */
const DE_GENTE = String.raw`(?<![\d.,+]|r\$ ?)(?:\d{2}\.\d{3}\.\d{3}\/\d{4}-?\d{2}|\d{3}\.\d{3}\.\d{3}-?\d{2}|\d{9}-\d{2}|\+?\d{10,14}|(?:\+?55[ .-]?)?\(?[1-9][1-9]\)?[ .-]?(?:9[ .-]?)?\d{4}-\d{4}|(?:\+?55 ?)?(?:\([1-9][1-9]\) ?(?:9 ?)?|[1-9][1-9] 9 ?)\d{4} ?\d{4}|9\d{4}-?\d{4})(?!\d|[.,]\d)`;
/** E o que anuncia o número: "chave 11 9…", "telefone dele 11 9…". O "pix" fica: diz como ela pagou. */
const CHAVE_DE_QUEM = new RegExp(String.raw`(?:[,;]?\s*(?<![\wà-ú])(?:(?:n?[ao]|pel[ao]|é) )?(?:chave(?: (?:do )?pix)?|telefone|tel|cel(?:ular)?|fone|whats\w*|zap|n[uú]mero|cnpj|cpf)(?: (?:del[ae]|d[aeo] [a-zà-ú]{2,14}))?\s*(?:é|eh|:|=)?\s*)?${DE_GENTE}`, "gi");
/** "Paguei 30 pro pedreiro pix 11988880000" são 30. No lembrete ("liga pra 11 9…"), na chave dela e no boleto, o número fica. */
const semChaveDeQuem = (t: string): string =>
  /(?<![\wà-ú])(?:lembr|avis|agend|marc|lig(?:a|ue|ar)(?![\wà-ú])|minha chave|meu pix)|\d(?:[ .-]{0,2}\d){43,}|000201/i.test(t) ? t : t.replace(CHAVE_DE_QUEM, " ").replace(/ {2,}/g, " ").replace(/\s+(?=[,;.!?\n]|$)/g, "").trim() || "(chave Pix escondida)";

/**
 * Sem quem entenda a conversa, a leitura do app procura valores: "paguei 50 no mercado, a senha do cartão é 4821" não são
 * R$ 4.821. Sai só o pedaço da senha, e a chave Pix de quem recebeu; o boleto e o documento têm quem cuide deles.
 */
export function semSenha(dito: string): string {
  if (!TEM.test(dito)) return dito;
  const texto = semChaveDeQuem(dito);
  // "esqueci a senha, mercado 250": o nome do gasto é só o mercado
  const t = daFila(trocar(daFila(texto.replace(SENHA_ATRAS, "(senha escondida)"), true), [...DA_SENHA, DEPOIS[0], CODIGO_SOLTO]), true)
    .replace(SO_CONTOU, "$1").replace(CONTOU_NO_FIM, "$1").replace(TEM_TANTOS, "(senha escondida)");
  if (t === texto || !/escondid/.test(t)) return t;
  const limpo = t
    .replace(new RegExp(String.raw`(?:${A_OUTRA}|\(senha escondida\)(?: +${DA_TROCA})* +)(?=\(senha escondida\))`, "gi"), "")
    // "mudei de 4821 para 5932 a senha do banco e gastei 30": sai a troca, ficam os 30
    .replace(new RegExp(String.raw`(?<![\wà-ú])(?:(?:eu|j[aá]) +)*(?:troquei|mudei|alterei|atualizei)(?: +${DA_TROCA})* +\(senha escondida\)(?: +(?:${DA_TROCA}|n[ao]))* +${SENHA}(?: +${DA_TROCA})*`, "gi"), "")
    .replace(new RegExp(String.raw`[,.;]?\s*(?<![\wà-ú])(?:e\s+)?(?:(?:(?:eu|j[aá])\s+)*(?:troquei|mudei|alterei)\s+)?(?:(?:as?|os?|minhas?|meus?|nossas?)\s+){0,2}(?:${SENHA}|c[oó]digo|cpf|rg|cnh|cnpj|pis|passaporte)(?![\wà-ú])[^,;\n(]*\((?:senha|código|documento) escondid[ao]\)`, "gi"), "")
    .replace(new RegExp(String.raw`\(senha escondida\)(?:,\s*(?:a |o )?(?:minha |meu )?${SENHA}(?![\wà-ú]))?(?:(?! e (?:eu )?${VERBO})[^,;\n])*`, "gi"), "")
    .replace(/^(?:[\s,;]+|e\s+)+|(?:\s+e)?[\s,;]*$/gi, "").replace(/\s{2,}/g, " ");
  return limpo || t;
}
