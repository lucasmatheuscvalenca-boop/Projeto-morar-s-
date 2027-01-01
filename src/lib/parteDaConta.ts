// "Já paguei só 500 do aluguel": pagou uma parte. Quem lê (o app ou o cérebro) devolve "pagou, 500, Aluguel", e a conta inteira de 1.200 saía
// como paga. Aqui se marca, pelo que ela disse, que o pagamento foi uma parte; quem grava os 500 e deixa o resto em aberto é o commands.ts.
// "Paguei 500 do aluguel", sem mais nada: uma parte, ou o aluguel que ficou mais barato? Aí o app pergunta, e a resposta também se lê aqui.
// O sinal ("só", "uma parte", "falta o resto") só vale se for daquela conta. Na dúvida, pergunta: nunca apaga nem dobra.
import { oNomeDela } from "./coordenador";
import { addMonths, diaLocal, monthKeyOf, monthName } from "./dates";
import { pagasNaSemana, valorNoMes, type Bill, type Recurring } from "./finance";
import { iconeDoNome } from "./icones";
import { money, parseValor, r2 } from "./money";
import { lerDiaNovo, mesMaisProximo, numerosPorExtenso, parseMessage, type Intent } from "./parser";
import { fechouPeloPreco, parteDaFixa, somaDasPartes } from "./parcelaPaga";
import { ops } from "./repo";
import { parteSaiu } from "./saldo";
import type { Doc, UndoOp } from "./store";
import { fold, tokens } from "./text";

type Pagar = Extract<Intent, { kind: "pagar" }>;
const igual = (a: number | null | undefined, b: number) => a != null && Math.abs(a - b) < 0.005;

// ───────── o que ela disse ─────────

// (o número começa inteiro: "1.200" não é também "200", e uma fileira de números não é relida a cada um)
const V = String.raw`(?:r\$\s*)?(?<!\d[.,]?)(\d[\d.]*(?:,\d{1,2})?)(?:\s*(?:reais|real|contos?|pilas?|paus?|mangos?))?(?![\d/])`;
const SO = String.raw`\b(?:so|apenas|somente)(?:\s+mais)?\s+(?:os\s+|uns\s+|paguei\s+|consegui\s+pagar\s+)?`, PARTE = "(?:parte|partezinha|metade|pedaco|pedacinho)", RESTO = `(?:resto|restante|outra (?:parte|metade))`;
/** "só 90 na internet", "só 90 de luz": pode ser o preço */
const SO_VALOR = new RegExp(`${SO}${V}`, "g");
const PARTE_SOLTA = new RegExp(`\\b(?:(?:uma|1|primeira|so|foi) ${PARTE}\\b(?! d[aeo]s? )|parcial(?:mente)?\\b)`);
/** "ficou em 500", "a luz veio 150", "saiu por 900": o valor da conta, e o mesmo que ela pagou. "Veio 500 de freela" é outra coisa */
const FICOU = new RegExp(String.raw`\b(?:(?:ficou|fechou|baixou)(?: (?:em|por|a|pra|para))?|saiu (?:por|a)|veio|deu)(?: (?:so|apenas))? ${V}(?! (?:d[aeo]s?|pr[ao]s?|para|com|na|no)\b)`, "g");
const DESCONTO = /\b(?:com|teve|tive|tinha|deu|deram|ganhei|consegui) (?:um |o |uns )?(?:bom )?(?:(?:r\$ ?)?\d[\d.,]* ?(?:%|por cento|reais|real)? de )?(?:bom )?desconto\b|\bpromo(?:cao|cional)?\b|\bmais (?:barat[oa]|em conta)\b|\bbarateou\b/;
/** "não teve desconto", "com desconto, 50, e falta o resto": não explica o valor menor */
const SEM_EXPLICAR = /\b(?:sem|nao (?:teve|tive|tinha|deu|deram|ganhei|consegui)|perdi) (?:\w+ )?(?:desconto|promocao)\b|(?<!\bnao )\b(?:falt(?:a|am|ou|ando|aram)|resto|restante|devo|devendo|metade|parte|partezinha|parcial\w*)\b/;
/** "esse mês foi 85", "dessa vez veio só 85" */
const ESTE = "[nd]?(?:ess[ea]|est[ea]) (?:mes|vez)", FOI_ESTE_MES = new RegExp(String.raw`\b${ESTE},? (?:(?:ela|ele|a conta|so|apenas) )*(?:foi|veio|ficou|deu|custou|saiu|cobraram)(?: (?:so|apenas|por|em|a|de|uns))* ${V}`, "g");
/** "60 esse mês", depois da conta: é quanto ela foi. "Paguei 60 esse mês" é só o que saiu */
const VALOR_ESTE_MES = new RegExp(String.raw`(?<!\b(?:paguei|pagamos|pago|dei|so|apenas|somente|mais|uns)\s+(?:r\$\s*)?)${V},? ${ESTE}\b`, "g");
/** "Já paguei só 500 do aluguel?" pergunta; "paguei só 500 do aluguel, tá?" conta. */
const PERGUNTA = /(?<!\b(?:ta|ok|blz|beleza|viu|certo|ne|tudo bem|pode ser))\s*\?\s*$/;
/** o número depois de "de" é o ano, e não a conta inteira: "500 do aluguel de 2026" */
const ANO = /^20[2-4]\d$/;

/** nome de conta e resposta a uma pergunta são curtos: mais que isso é outra coisa, e não se lê */
const NOME_ATE = 120, RESPOSTA_ATE = 300;
const maiuscula = (n: string, d: string) => (n ? n[0].toUpperCase() + n.slice(1) : d);
/** o nome da conta sem o que veio junto: "Parte do aluguel", "Consegui só do aluguel", "Aluguel e falta o resto", "500 de do aluguel" */
const soONome = (d: string): string => d.length > NOME_ATE ? d : maiuscula(d.replace(/^(?:[\d.,]+\s+)?(?:(?:de|só|so|apenas|somente|mais|consegui|pagar|outra|uma?|a|o)\s+)*(?:(?:parte|partezinha|metade|pedaço|pedaco|pedacinho|resto|restante)\s+)?d[aeo]s?\s+/i, "").replace(/[\s,]+(?:(?:e|mas|só|so|ainda|uma?)\s+)*(?:(?:me\s+)?falt\w*|devo|o\s+resto|o\s+restante|resto|parte|parcial\w*)\b.*$/i, "").replace(/(?:\s+de\s+[\d.,]+|[\s,]+(?:e\s+)?(?:tá|ta|ok|blz|beleza|viu|né|ne|certo))$/i, "").trim(), d);
/** o nome da conta sem isso: "Aluguel todo", "Tudo do aluguel", "Luz com desconto", "Luz veio" */
const O_PORQUE = /[\s,]+(?:e\s+)?(?:(?:com|teve|tive|tinha|deu|deram|ganhei|consegui)\s+(?:um\s+|o\s+|uns\s+)?(?:bom\s+)?(?:(?:r\$\s*)?[\d.,]*\s*(?:%|por cento|reais|real)?\s*de\s+)?(?:bom\s+)?desconto|(?:(?:na|em|teve|com|era|foi)\s+)?(?:uma\s+)?promo(?:[cç][aã]o|cional)?|mais\s+(?:barat[oa]|em\s+conta)|barateou|[nd]?(?:ess[ea]|est[ea])\s+(?:m[eê]s|vez))(?![a-zà-ú]).*$/i;
const semToda = (d: string): string => d.length > NOME_ATE ? d : maiuscula(d.replace(O_PORQUE, "").replace(/^(?:tudo|tod[oa]|(?:a )?conta (?:toda|inteira)) d[aeo] /i, "").replace(/[\s,]+(?:(?:tod|inteir|complet)[oa]|tudo|com (?:um )?desconto|veio|ficou(?: em)?|deu|saiu(?: por)?)$/i, "").trim(), d);

/** "do aluguel", "da conta de luz": o que liga o sinal à conta. Sem o nome dela no texto (quem leu trocou "ap" por "Aluguel"), qualquer uma */
function dela(f: string, conta: string): { de: string; nome: string } {
  const p = tokens(semToda(soONome(conta.slice(0, NOME_ATE)))).filter((x) => temPalavra(f, x)).sort((a, b) => b.length - a.length);
  const nome = p.length ? `(?:${p.join("|")})\\b` : "(?!contas?\\b|tudo\\b|mes\\b|dia\\b|coisas\\b|pessoal\\b|despesas\\b|dividas\\b)[a-z][a-z ]{1,24}\\b";
  return { nome, de: `d[aeo]s?\\s+(?:(?:minha|meu|nossa|nosso|conta|boleto|mensalidade|parcela|prestacao)(?:\\s+d[aeo]s?)?\\s+)*${nome}` };
}
/** "uma parte do aluguel", "metade da luz"; "minha parte do aluguel", de quem divide a casa, é a dela inteira */
const parteDe = (de: string) => `(?<!\\b(?:minha|nossa|sua) )\\b${PARTE} ${de}`;
const temPalavra = (f: string, p: string) => new RegExp(`\\b${p}\\b`).test(f);
/** "o aluguel todo", "tudo do aluguel", "quitei a luz", "a conta inteira": o "tudo" é o desta conta, e não "recebi tudo" */
const todaEla = (f: string, nome: string) => new RegExp(`\\b(?:a conta|o valor) (?:tod[oa]|inteir[oa]|complet[oa])\\b|\\b(?:tudo d[aeo]|tod[oa] [ao]|quitei(?: [ao])?) ${nome}|\\b${nome}(?: \\w+){0,3}? (?:tod[oa]|inteir[oa]|complet[oa])\\b(?! (?:mes|dia|semana|ano))`).test(f);

/**
 * Sem o cérebro, o leitor do app tropeça no motivo: "mais barato", "este mês veio 60" e "com 10 reais de desconto" viravam outra coisa. Aqui o
 * mesmo é dito do jeito que ele já lê ("com desconto", "ficou 60"). Só na frase de quem pagou uma conta; as outras ficam como vieram.
 */
export function motivoCurto(texto: string): string {
  if (texto.length > RESPOSTA_ATE || texto.includes("?") || !/^\s*(?:(?:j[aá]|eu|oi|ah|ent[aã]o)[\s,]+)*(?:paguei|pagamos)\s+(?:(?:o|a|os|as|meu|minha)\s|(?:r\$\s*)?\d[\d.,]*\s*(?:reais\s+)?(?:n|d)[ao]s?\s)/i.test(texto)) return texto;
  const este = "[nd]?(?:ess[ea]|est[ea])\\s+(?:m[eê]s|vez)", valor = "(?:r\\$\\s*)?\\d[\\d.,]*(?:\\s*reais)?[\\s.!]*$";
  return texto
    .replace(/\bcom\s+(?:um\s+|uns\s+)?(?:r\$\s*)?\d[\d.,]*\s*(?:(?:reais|real)\s+)?de\s+desconto(?![a-z])/i, "com desconto")
    .replace(new RegExp(`[\\s,]+(?:(?:ficou|foi|veio|saiu|t[aá]|tava|estava)\\s+)?mais\\s+(?:barat[oa]|em\\s+conta)(?:\\s+${este})?(?=[\\s,]+(?:por\\s+)?${valor}|[\\s.!]*$)`, "i"), " com desconto")
    .replace(new RegExp(`[\\s,]+(?:${este},?\\s+)?veio\\s+(?=(?:s[oó]\\s+)?${valor})`, "i"), ", ficou ");
}

/** As contas do "já pagou?" do app (o do dia 1º) que ainda está no ar: a resposta é da conta do mês, e não de uma semana. A de outra conta, não. */
const contasDoJaPagou = (d: Pick<Doc, "esperando">, agora: Date): string[] => (d.esperando?.um && agora.getTime() - Date.parse(d.esperando.em) < 20 * 3600_000 ? d.esperando.um.filter((x) => x.startsWith("paguei ")).map((x) => x.slice(7)) : []);
const NOME_DO_MES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro", MES_DITO = new RegExp(`\\b(?:mes|meses|${NOME_DO_MES})\\b`), DO_MES_DITO = new RegExp(`\\b(?:d[eo]|em|no) (?:mes passado|${NOME_DO_MES})\\b`);
/** "faxina" e "Faxina de dezembro" são a mesma; "faxina da casa" e "faxina da loja", não. */
const mesmaConta = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((n) => tokens(n).filter((t) => !MES_DITO.test(t))), cabe = (p: string[], q: string[]) => p.length > 0 && p.every((t) => q.some((u) => t === u || `${t}s` === u || t === `${u}s`));
  return cabe(x, y) || cabe(y, x);
};
const QUANTAS: Record<string, number> = { uma: 1, um: 1, primeira: 1, segunda: 1, terceira: 1, quarta: 1, quinta: 1, ultima: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5 };
/** "paguei a faxina, a segunda do mês", "foi a última de dezembro": uma semana. ("a segunda e a terceira do mês" são duas: fica como estava) */
const UMA_DO_MES = new RegExp(`(?<!\\be )\\b(?:uma|a (?:primeira|segunda|terceira|quarta|quinta|ultima|[1-5] ?[ªa])) d[eo] (?:mes|${NOME_DO_MES})\\b`);
/**
 * "Paguei a faxina", sem o valor: na conta de toda semana, é uma semana, como "paguei a faxina 100". "Duas semanas da faxina" são duas, e "uma
 * faxina de dezembro", uma. Com o mês e sem dizer quantas ("a faxina do mês", "de dezembro"), "todas as faxinas", "quitei a faxina" ou na resposta
 * ao "já pagou?" dela, é o mês. Quem sabe se a conta é de toda semana é o commands.ts.
 */
export function quantasSemanas(intents: Intent[], texto: string, d: Pick<Doc, "esperando" | "recurring">, agora = new Date()): Intent[] {
  const pagam = intents.filter((i): i is Pagar => i.kind === "pagar"), f = fold(texto).replace(/\s+/g, " ");
  if (!pagam.length || texto.length > RESPOSTA_ATE || /\b(?:tudo|tod[ao]s?|inteir[ao]s?|complet[ao]s?|resto|restante|outras|demais)\b/.test(f)) return intents;
  // ("de uma vez" é tudo junto, e não uma semana)
  const ditas = [...f.matchAll(new RegExp(`\\b(\\d|${Object.keys(QUANTAS).join("|")}) (?:d[ao]s )?([a-z]{3,})\\b`, "g"))], ehDela = (x: RegExpMatchArray) => tokens(pagam[0].descricao).some((t) => t === x[2] || `${t}s` === x[2]);
  const m = pagam.length > 1 ? undefined : ditas.find((x) => (x[2] === "vez" ? !f.slice(0, x.index).endsWith("de ") : /^(?:(?:semana|diaria)s?|vezes)$/.test(x[2]) || ehDela(x))), n = m ? QUANTAS[m[1]] ?? Number(m[1]) : pagam.length === 1 && UMA_DO_MES.test(f) ? 1 : 0;
  const comMes = MES_DITO.test(f), perguntadas = contasDoJaPagou(d, agora);
  return intents.map((i) => {
    if (i.kind !== "pagar" || i.certa || i.resto || i.daCompra != null) return i;
    const dela = perguntadas.find((x) => mesmaConta(x, i.descricao)), quantas = n > 0 && d.recurring.some((r) => r.semana != null && mesmaConta(r.conta, i.descricao));
    if ((comMes || dela || i.toda || i.mesCerto || i.mesDito || /\bquit(?:ei|ada)\b/.test(f)) && !quantas) return i;
    // "paguei 2 faxinas": o 2 é quantas, e não R$ 2,00
    if (n && (i.valor == null || (i.valor === n && (f.match(/\d+/g) ?? []).length <= 1))) {
      // o mês é o que ela disse, em qualquer lugar da frase, ou o da pergunta: "já paguei uma faxina", com a de dezembro no ar
      const onde = !quantas || i.mesCerto || i.mesDito || MES_DITO.test(fold(i.descricao)) || /\b(?:com|salario|comissao)\b/.test(f) ? "" : comMes ? f : /\b(?:hoje|hj|agora)\b/.test(f) ? "" : fold(dela ?? ""), mes = onde.match(DO_MES_DITO)?.[0], mesDito = i.mesDito ?? (mes ? mesMaisProximo(mes, i.data) : null);
      return { ...i, valor: null, semanas: n, toda: undefined, ...(mesDito ? { mesDito } : {}), descricao: i.descricao.replace(/\s+(?:\d+|uma|duas|tr[eê]s|quatro|cinco)\s+(?:semanas?|vezes|di[aá]rias?)$/i, "") };
    }
    // "paguei as faxinas" são todas
    return i.valor == null && !new RegExp(`\\bas (?:\\w+ )?(?:${tokens(i.descricao).join("|") || "-"})s?\\b`).test(f) ? { ...i, semanas: 1 } : i;
  });
}

/**
 * "A faxina agora é 120", e quem leu devolveu uma conta fixa sem o dia da semana: ela virava R$ 120,00 por mês. A que já é de toda semana continua
 * sendo, com o preço novo, como o app lê sozinho. Com "por mês", o dia do mês ou as parcelas, é ela que mudou de jeito.
 */
export function continuaDeTodaSemana(intents: Intent[], texto: string, contas: Recurring[], hoje: string): Intent[] {
  // ("a partir do mês que vem" é quando o preço muda, e não de quanto em quanto tempo)
  const f = fold(texto).replace(/\s+/g, " ").replace(/\b(?:a partir )?(?:d[eo]|n[eo]|em) (?:proximo mes|mes que vem|outro mes)\b/g, "");
  if (/\b(?:mes|meses|mensa(?:l|is)\w*|quinzen\w*|dias|todo dia|parcel\w*|vezes|no total|ao todo|de (?:15|quinze) em (?:15|quinze)|(?:2|3|duas|tres) semanas|semana sim)\b/.test(f)) return intents;
  return intents.map((i) => {
    if (i.kind !== "contaFixa" || i.semana != null || i.dia != null || i.anual || i.parcelas) return i;
    const r = contas.find((x) => x.semana != null && fold(x.conta).trim() === fold(i.conta).trim() && !(x.fim && x.fim < monthKeyOf(hoje)));
    // (mais que o dobro é o preço do mês: "cadastra a faxina 480", com a de R$ 100,00 por semana)
    if (!r || i.valor > 2 * valorNoMes(r, monthKeyOf(hoje))) return i;
    return Math.abs(valorNoMes(r, monthKeyOf(hoje)) - i.valor) < 0.005 ? { ...i, semana: r.semana! } : { kind: "corrigir", alvo: "conta_fixa", descricao: r.conta, valor: null, mes: null, dia: null, valorNovo: i.valor, descricaoNova: null, ...(i.aPartirDe && i.aPartirDe > monthKeyOf(hoje) ? { desde: i.aPartirDe.slice(0, 7) } : {}) };
  });
}
/** "paguei o resto do aluguel", "quitei o que faltava do aluguel", "terminei de pagar o aluguel" ("acabei de pagar o aluguel" é só "paguei agora") */
const oResto = (c: { de: string; nome: string }) => `\\b(?:paguei|pagamos|quitei|(?:terminei|acabei|terminamos|acabamos) de (?:pagar|quitar)) (?:[oa] )?(?:${RESTO}|que (?:faltava|falta|faltou|restava)|resto)(?: (?:pagar|ainda))? ${c.de}|\\b(?:terminei|terminamos) de (?:pagar|quitar) (?:(?:[oa]s?|d[aeo]s?|meu|minha|conta|parcela) )*${c.nome}`;
/** "paguei 190 no mercado" diz onde gastou, e "tenho que pagar 360 do oculista" é uma conta: as duas coisas mudam o que fecha o previsto. */
function noLugarOuConta(intents: Intent[], texto: string): Intent[] {
  if (texto.length > RESPOSTA_ATE || !intents.some((i) => (i.kind === "pagar" && i.valor != null) || i.kind === "gastoPrevisto")) return intents;
  const f = fold(texto).replace(/\s+/g, " "), paga = /\b(?:tenho (?:que|de)|preciso|vou(?: ter (?:que|de))?|falta|me lembr[ae] de|lembrar? de) pagar\b/.test(f) && !/\bvou (?:gastar|comprar)\b/.test(f);
  return intents.map((i) => i.kind === "gastoPrevisto" && paga && !i.noCartao ? { ...i, aPagar: true as const }
    : i.kind === "pagar" && i.valor != null && tokens(i.descricao.slice(0, NOME_ATE)).some((p) => new RegExp(`\\b(?:n[ao]s?|em|pel[ao]s?) (?:(?:meu|minha) )?${p}\\b`).test(f)) ? { ...i, noLugar: true as const } : i);
}

/**
 * Marca nos pagamentos da mensagem os que foram só uma parte: `true`, ela disse; `"so"`, só se o valor for bem menor que a conta; `false`,
 * foi a conta toda; `"valor"`, ela disse quanto a conta foi neste mês. `mais`: é mais dinheiro na mesma conta ("mais 700 do aluguel"); entre duas contas, "mais" é só "e". `resto`: o que faltava.
 */
export function soUmaParte(todos: Intent[], texto: string): Intent[] {
  const intents = noLugarOuConta(todos, texto), pagam = intents.filter((i): i is Pagar => i.kind === "pagar"), pagos = pagam.filter((i) => i.valor != null && i.parte == null && i.daCompra == null && !i.certa);
  // "paguei metade do aluguel", sem dizer quanto: a conta inteira saía como paga
  const semValor = pagam.length === 1 && pagam[0].valor == null && !pagam[0].certa && pagam[0].daCompra == null ? pagam[0] : null;
  if (semValor && !semValor.resto) { const f = fold(texto).replace(/\s+/g, " ").replace(/[\s.!]+$/, ""), c = dela(f, semValor.descricao); if (new RegExp(oResto(c)).test(f)) return intents.map((i) => (i === semValor ? { ...semValor, descricao: soONome(semValor.descricao), resto: true } : i)); }
  if (semValor) { const f = fold(texto).replace(/\s+/g, " "); return new RegExp(parteDe(dela(f, semValor.descricao).de)).test(f) ? intents.map((i) => (i === semValor ? { kind: "contaStatus", conta: soONome(semValor.descricao), tipo: "parte" } : i)) : intents; }
  if (!pagos.length) return intents;
  const f = fold(numerosPorExtenso(texto)).replace(/\s+/g, " "), pergunta = PERGUNTA.test(f), soUm = intents.length === 1;
  const talvez = [...f.matchAll(SO_VALOR)].map((m) => parseValor(m[1])), ficou = [...f.matchAll(FICOU)].map((m) => parseValor(m[1]));
  const de = new Map(pagos.map((i) => [i, dela(f, i.descricao)])), daConta = (i: Pagar) => [...f.matchAll(new RegExp(`${V} ${de.get(i)!.de}`, "g"))].some((m) => igual(parseValor(m[1]), i.valor!));
  // "falta o resto", "não paguei tudo": é da conta que veio como "500 do aluguel". Em "paguei a luz 150, mas falta o resto", o resto pode ser das outras
  const comDe = pagam.length === pagos.length ? pagos.filter(daConta) : [];
  const explicou = soUm && !SEM_EXPLICAR.test(f), desteMes = explicou ? [...f.matchAll(FOI_ESTE_MES), ...f.matchAll(VALOR_ESTE_MES)].map((m) => parseValor(m[1])) : [];
  return intents.map((i) => {
    if (i.kind !== "pagar" || !pagos.includes(i)) return i;
    const v = i.valor!, c = de.get(i)!, tem = (re: string) => new RegExp(re).test(f), comValor = (re: string) => [...f.matchAll(new RegExp(re, "g"))].some((m) => igual(parseValor(m[1]), v));
    // "500 de 1.200 do aluguel", "500 do aluguel de 1.200": o segundo número é a conta inteira
    const tanto = [f.match(new RegExp(`${V} (?:dos|de) ${V} ${c.de}`)), f.match(new RegExp(`${V} ${c.de} (?:de|dos|que e|que sao) ${V}`))].flatMap((m) => { const a = m && parseValor(m[1]), b = m && !ANO.test(m[2]) ? parseValor(m[2]) : null; return a != null && b != null && a < b ? [{ parte: a, inteira: b }] : []; })[0];
    const doTanto = tanto && (igual(v, tanto.parte) || igual(v, tanto.inteira)), so = comValor(`${SO}${V} ${c.de}`), unica = pagam.length === 1;
    const resta = `(?! d[aeo]s? (?!${c.nome}))`, sozinha = comDe.length === 1 && comDe[0] === i;
    const falta = `\\b(?:falta|faltou|faltam|faltando|devo|devendo) (?:(?:ainda|so|pagar|o|a|uma) )*(?:${RESTO}|parte|metade)\\b${resta}|\\bo (?:resto|restante) (?:eu )?(?:pago|fica|vou|vai|so|e|depois|dia|amanha|mes|no|na|semana)\\b|\\b(?:falta(?:m|ndo|ram)?|faltou|devo) (?:ainda )?${V}(?! (?:d[aeo]s?|n[ao]s?|pr[ao]s?|para|ao?|dias?)\\b)`;
    const naoToda = `\\b(?:nao|nem) (?:\\w+ ){0,4}(?:${c.nome} (?:\\w+ )?(?:tod[oa]|inteir[oa]|complet[oa])|tod[oa] [oa] ${c.nome}|a conta (?:toda|inteira))\\b`;
    const parte = tem(parteDe(c.de)) || (unica && (PARTE_SOLTA.test(f) || tem(naoToda) || tem(`\\b(?:falta|faltou|devo) (?:ainda )?(?:o )?(?:resto|restante) ${c.de}`))) || (sozinha && (tem(falta) || /\b(?:nao|nem) (?:\w+ ){0,3}(?:tudo|inteir[oa]|complet[oa])\b/.test(f)));
    // "não paguei todas as contas, só 150 da luz": o "só" pode ser das contas
    const disse = parte || (so && !/\bcontas\b/.test(f)), quemSabe = so || talvez.some((x) => igual(x, v));
    if (pergunta) return disse || quemSabe ? { kind: "contaStatus", conta: soONome(i.descricao), tipo: "pergunta" } : i;
    const mais = soUm && (comValor(`\\bmais (?:(?:uns|os) )?${V}`) || tem(`\\b(?:mais uma?|outr[oa]) ${PARTE}\\b`)) ? { mais: true as const } : {};
    if (doTanto) return { ...i, valor: tanto.parte, descricao: soONome(i.descricao), parte: true };
    if (soUm && tem(oResto(c))) return { ...i, descricao: soONome(i.descricao), resto: true };
    if (disse) return { ...i, descricao: soONome(i.descricao), parte: true, ...mais };
    const ela = soUm && todaEla(f, c.nome), toda = ela || (soUm && /\bd(?:o|esse|este) mes\b(?! (?:que vem|passado))/.test(f)) ? { toda: true as const } : {};
    if (soUm && ((explicou && DESCONTO.test(f)) || ficou.some((x) => igual(x, v)) || ela)) return { ...i, descricao: semToda(i.descricao), parte: false, ...toda };
    if (desteMes.some((x) => igual(x, v))) return { ...i, descricao: semToda(i.descricao), parte: "valor", ...toda };
    return quemSabe || mais.mais || "toda" in toda ? { ...i, descricao: soONome(i.descricao), ...(quemSabe ? { parte: "so" as const } : {}), ...mais, ...toda } : i;
  });
}

// ───────── o que fazer com o valor ─────────

/**
 * O valor pago é bem menor que o da conta? Até 5% a menos é o desconto ou o arredondado, e segue como a conta paga por aquele valor;
 * mais que isso, o app pergunta. A conta que varia (a luz de 180 que veio 150) é a que ficou mais barata: só pergunta abaixo da metade.
 */
const bemMenos = (pago: number, conta: number, varia = false) => pago < conta * (varia ? 0.5 : 0.95) - 0.004;
/**
 * As partes desta conta que já saíram no mês: cada uma é um lançamento pago com o nome dela, e a conta guarda só o que falta. Na avulsa, o
 * registro diz qual lançamento saiu dela (duas "Dentista" no mês são duas contas).
 */
export const partesDela = (d: DocDasPartes, conta: string, mes: string, de: Recurring | number | undefined): Bill[] => comAsDesmarcadas(d, conta, mes, de).filter((b) => b.pago);
type DocDasPartes = Pick<Doc, "bills" | "actions"> & Partial<Pick<Doc, "recurring" | "dividas">>;
/** As mesmas, com a parte que ela desmarcou na tela: a pagar, continua sendo um pedaço da conta. */
function comAsDesmarcadas(d: DocDasPartes, conta: string, mes: string, de: Recurring | number | undefined): Bill[] {
  if (de == null) return [];
  if (typeof de !== "number") return d.bills.filter((b) => b.month === mes && parteDaFixa(d, b, de));
  const saiu = (b: Bill) => d.actions.some((a) => !a.undone && a.undo?.some((u) => u.op === "deleteBill" && u.id === b.id) && a.undo.some((u) => u.op === "restoreBill" && u.row.id === de));
  return d.bills.filter((b) => b.id !== de && b.month === mes && b.previsto && !b.noCartao && fold(b.conta).trim() === fold(conta).trim() && saiu(b));
}

/** Quanto já saiu dela no mês, em partes. */
export const jaSaiuDela = (d: DocDasPartes, conta: string, mes: string, de: Recurring | number | null | undefined): number => r2(partesDela(d, conta, mes, de ?? undefined).reduce((s, b) => s + b.valor, 0));
/**
 * A parte paga que ela corrigiu ("era 600") ou apagou: a conta que segue em aberto fica com o que falta de verdade. Mudava só a parte, e o
 * aluguel de 1.200 virava 1.300, ou 700. Com a conta já fechada, cada pagamento é o que saiu, e nada mais muda.
 */
export function acertaOResto(d: Doc, parte: Bill, agora: number): UndoOp[] {
  const muda = r2(parte.valor - agora);
  if (!muda) return [];
  // a de toda semana: apagado, a semana volta sozinha; corrigido, falta mais ou menos da que foi paga só em parte (a inteira só custou outro valor)
  if (parte.daSemana) return agora && (parte.daSemana.falta ?? 0) > 0.004 ? ops.updateBill(d, parte.id, { daSemana: { ...parte.daSemana, falta: Math.max(0, r2(parte.daSemana.falta! + muda)) } }) : [];
  const eDela = (x: Recurring | number) => comAsDesmarcadas(d, parte.conta, parte.month, x).some((b) => b.id === parte.id);
  const rec = d.recurring.find(eDela);
  if (rec) {
    const mes = parte.month, p = d.recurringPaid.find((x) => x.recurringId === rec.id && x.month === mes && x.pago), reabre = fechouPeloPreco(d, rec.id, mes), sobram = r2(somaDasPartes(d, rec, mes) - muda);
    if (p && !reabre) return [];
    const resta = r2(reabre ? p!.cheia! - sobram : rec.valoresMes![mes] + muda);
    if (resta < 0.005) return [];
    const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...rec, valoresMes: { ...rec.valoresMes } } }, ...(reabre ? ops.setRecurringPaid(d, rec.id, mes, false) : [])], { [mes]: _falta, ...outros } = rec.valoresMes!;
    // sem parte nenhuma, e com o valor de sempre: o mês não guarda mais nada (o preço que ela mudar depois vale para ele)
    rec.valoresMes = !sobram && !agora && igual(valorNoMes({ ...rec, valoresMes: undefined }, mes), resta) ? outros : { ...outros, [mes]: resta };
    return undo;
  }
  const avulsa = d.bills.find((b) => !b.pago && b.id !== parte.id && b.month === parte.month && fold(b.conta).trim() === fold(parte.conta).trim() && eDela(b.id)), resta = avulsa ? r2(avulsa.valor + muda) : 0;
  return avulsa && resta >= 0.005 ? ops.updateBill(d, avulsa.id, { valor: resta }) : [];
}

/** Até 30% e até R$ 50,00 a menos (e mais que os 5% do arredondado): na conta de valor fixo, quase sempre é o preço deste mês. Marca, mostra e deixa o botão. */
const umPoucoMenos = (pago: number, conta: number) => bemMenos(pago, conta) && pago >= conta * 0.7 - 0.004 && conta - pago < 50.005;
/** Parcela, financiamento e empréstimo: pagar menos não é desconto, e continua a pergunta. */
export const EH_PARCELA = /\b(?:parcelas?|prestac\w+|financiamento|consorcio|emprestimo)\b/;

/** `paga`: fecha a conta por este valor (`era`: um pouco menos que o dela, e a resposta mostra); `parte`: o resto fica em aberto; senão, a pergunta. `fixa`: o valor dela é sempre o mesmo. */
export function oQueFoi(it: Pick<Pagar, "parte" | "mais" | "resto" | "certa">, v: number, falta: number, partes: number[], varia: boolean, fixa = false): { paga: number; era?: number } | { parte: true } | { pergunta: "parte" | "mais" | "total" } {
  const ja = r2(partes.reduce((s, x) => s + x, 0)), menor = v < falta - 0.004;
  // (o botão "Ficou em R$ 700,00" é o total, mesmo que falte justo isso)
  if (igual(v, falta) && !(ja && it.certa && it.parte === false)) return { paga: v };
  if (!ja && fixa && typeof it.parte !== "boolean" && !it.mais && !it.resto && umPoucoMenos(v, falta)) return { paga: v, era: falta };
  if (!ja) return it.parte === true && menor ? { parte: true } : it.parte === "so" && v < falta * 0.7 ? { parte: true } : it.parte !== false && bemMenos(v, falta, varia && it.parte == null) ? { pergunta: "parte" } : { paga: v };
  if (it.resto) return bemMenos(v, falta, true) && !it.certa ? { pergunta: "mais" } : { paga: v };
  if (it.mais) return menor ? { parte: true } : { paga: v };
  // "ficou em 1.250" e "paguei 1.200 do aluguel" são a conta inteira, com o que já tinha saído dentro
  if (it.parte === false) return v > ja + 0.004 ? { paga: r2(v - ja) } : { pergunta: "mais" };
  // "já paguei só 500", dito de novo, é a mesma parte ou outra?
  if (it.parte === true && menor) return igual(v, ja) || partes.some((x) => igual(x, v)) ? { pergunta: "mais" } : { parte: true };
  if (menor) return bemMenos(v, falta) ? { pergunta: "mais" } : { paga: v };
  return !bemMenos(v, r2(ja + falta)) ? { paga: r2(v - ja) } : v <= falta * 1.05 && it.parte == null || v <= ja ? { paga: v } : { pergunta: "total" };
}

/** A conta de toda semana no mês: quanto é cada vez, quantas faltam, quanto falta de uma paga em parte, e o que falta e já saiu ao todo. */
export interface Semanas { cada: number; abertas: number; falta: number; aberto: number; ja: number }
/**
 * O mesmo, para a conta de toda semana ("paguei a faxina 100"): `vezes` são as semanas que este pagamento cobre, e `falta` o que muda no que se
 * deve delas (50 de uma de 100: uma vez, faltam 50). `paga` fecha o mês. Passou do preço, aquela semana custou mais, e as outras seguem iguais.
 */
export function semanaPaga(it: Pick<Pagar, "parte" | "mais" | "resto" | "certa" | "toda">, v: number, s: Semanas): { paga: number; era?: number } | { vezes: number; falta: number; era?: number } | { pergunta: "parte" } {
  const abate = () => { let n = 0; while (r2(s.falta + n * s.cada) < v - 0.004) n++; return { vezes: n, falta: r2(n * s.cada - v) }; }, todo = r2(s.ja + s.aberto);
  // a última que faltava fecha o mês
  const umaVez = (era?: number) => ({ ...(s.abertas <= 1 && s.falta < 0.005 ? { paga: v } : { vezes: 1, falta: 0 }), ...(era ? { era } : {}) });
  if (igual(v, s.aberto) || (it.resto && it.certa)) return { paga: v };
  // "paguei 400 da faxina", com 100 já pagos: é o mês todo
  if (s.ja > 0.004 && v > s.aberto && v < todo + 0.005 && !bemMenos(v, todo)) return { paga: r2(v - s.ja) };
  // ("a faxina completa, 100" é a desta semana)
  if (it.toda && v >= s.aberto * 0.7) return { paga: v };
  if (it.parte === true && v < s.aberto) return abate();
  // o que faltava de uma, sozinho ou com mais uma inteira junto (65 da meia, e mais 130)
  if (s.falta > 0.004 && (igual(v, s.falta) || (v > s.falta && v < s.aberto && Math.abs(v - s.falta - Math.max(1, Math.round((v - s.falta) / s.cada)) * s.cada) < 0.005))) return abate();
  // ela já disse quanto foi a desta semana
  if (it.parte === false && v < s.cada * 2 && (it.certa || v >= s.cada * 0.5)) return umaVez();
  if (!bemMenos(v, s.aberto)) return { paga: v };
  const n = Math.round(v / s.cada);
  if (n >= 1 && n <= s.abertas && Math.abs(v - n * s.cada) <= n * s.cada * 0.05 + 0.004) return n === 1 ? umaVez() : { vezes: n, falta: 0 };
  if (v > s.cada && v < s.cada * 2) return umaVez();
  if (umPoucoMenos(v, s.cada)) return umaVez(s.cada);
  return v < s.cada && !it.mais && it.parte !== "so" ? { pergunta: "parte" } : abate();
}

/** o valor destas é combinado: um mês com desconto não faz do aluguel uma conta que varia, e "Parcela do celular" não é a do telefone */
const VALOR_CERTO = /\b(?:aluguel|escola|colegio|creche|faculdade|curso|academia|parcelas?|prestac\w+|financiamento|consorcio|emprestimo|seguro|smartphone|iphone|galaxy)\b/;
/** A luz, a água, o gás e o telefone, pelo desenho que o app já dá a elas (icones.ts). */
const DE_CONSUMO = new Set(["raio", "gota", "chama", "telefone"]);
/**
 * O valor desta conta muda de um mês para o outro? É de consumo, ou já teve outro valor num outro mês. Pagar em partes não conta:
 * o mês guarda só o que faltava, e a parte paga é um lançamento com o mesmo nome. Um pouco menos também não: quem marcou foi o app, sem ela dizer.
 */
export function contaQueVaria(nome: string, mes: string, r: Recurring | undefined, bills: Bill[]): boolean {
  if (VALOR_CERTO.test(fold(nome)) || r?.parcelas != null) return false;
  if (DE_CONSUMO.has(iconeDoNome(nome) ?? "")) return true;
  if (!r) return false;
  const partes = (k: string) => bills.filter((b) => b.month === k && b.pago && fold(b.conta).trim() === fold(nome).trim()).reduce((s, b) => s + b.valor, 0);
  return Object.entries(r.valoresMes ?? {}).some(([k, v]) => {
    const foi = r2(v + partes(k)), sempre = valorNoMes({ ...r, valoresMes: undefined }, k);
    return k !== mes && (foi > sempre + 0.004 || (bemMenos(foi, sempre) && !umPoucoMenos(foi, sempre)));
  });
}

/** O aluguel de 1.200 que ela já pagou por 1.100 num dos três meses de antes: 1.100 de novo (fora os centavos) é o preço, e não se pergunta. */
export function jaFoiEsseValor(d: Doc, r: Recurring, mes: string, v: number): boolean {
  return [1, 2, 3].some((n) => { const k = addMonths(mes, -n), p = d.recurringPaid.find((x) => x.recurringId === r.id && x.month === k && x.pago); return p != null && Math.abs(v - (p.valor ?? valorNoMes(r, k)) - somaDasPartes(d, r, k)) < 1; });
}

// ───────── a pergunta, e os botões dela ─────────

/** O pagamento que espera a resposta: a conta, o mês dela, quanto e quando ela pagou, e quanto falta e já saiu da conta. */
export interface PagouQuanto { conta: string; valor: number; data: string; mes: string; falta: number; ja: number; /** o que se pergunta */ qual: "parte" | "mais" | "total" | "dois"; /** o valor da pergunta que ficou sem resposta */ antes?: number; /** a conta é de toda semana, e `falta` é o de cada vez */ semana?: true; /** "paguei o resto", com uma parte paga em mais de um mês: em quais, e quanto falta (`valor` zero: ela não disse quanto) */ restos?: { mes: string; falta: number }[]; /** foi no crédito: a resposta também vai para a fatura */ noCartao?: Extract<Intent, { kind: "gasto" }> }
type Como = "parte" | "mais" | "toda" | "resto";
interface Opcao { titulo: string; texto: string; como: Como; valor: number }
const emV = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",")), nomeDoMes = (k: string) => monthName(k).split(" ")[0].toLowerCase(), limpo = (t: string) => fold(t).replace(/\s+/g, " ").replace(/[\s.!]+$/, "").trim();
/** O que o botão manda: a conta e o mês vão escritos, para valer no dia seguinte e com outra pergunta no ar. */
const frase = (como: Como, conta: string, mes: string, v: number) => `paguei ${{ parte: "uma parte de ", mais: "mais uma parte de ", toda: "", resto: "o resto de " }[como]}${conta.toLowerCase()} de ${nomeDoMes(mes)}, ${como === "toda" ? "ficou em " : ""}${emV(v)}`;
function opcoes(p: PagouQuanto): [Opcao, Opcao] {
  if (p.restos) return p.restos.slice(-3).map((x) => ({ titulo: maiuscula(nomeDoMes(x.mes), ""), texto: frase("resto", p.conta, x.mes, p.valor || x.falta), como: "resto" as const, valor: p.valor || x.falta })) as [Opcao, Opcao];
  const o = (titulo: string, como: Como, valor = p.valor) => ({ titulo: titulo.length > 20 ? titulo.replace(/ (?:em )?R\$.*/, como === "toda" ? " nesse valor" : " esse valor") : titulo, texto: frase(como, p.conta, p.mes, valor), como, valor });
  if (p.qual === "mais") return [o("Mais uma parte", "mais"), o("Fechou a conta", "resto")];
  if (p.qual === "total") return [o("A conta toda", "toda"), o("Paguei agora", "resto")];
  const soma = r2(p.valor + (p.antes ?? 0));
  if (p.qual === "dois") return [o("Paguei os dois", bemMenos(soma, p.falta) ? (p.ja ? "mais" : "parte") : p.ja ? "resto" : "toda", soma), o(`Só ${money(p.valor)}`, p.ja ? "mais" : "parte")];
  return [o("Só uma parte", "parte"), o(`Ficou em ${money(p.valor)}`, "toda")];
}
/** As duas respostas por escrito: o texto dos botões, e o que quem lê devolve em "comando" (comandos.ts). */
export const frasesDaParte = (p: PagouQuanto) => opcoes(p).map((x) => x.texto) as [string, string];
const botoesDaParte = (p: PagouQuanto) => opcoes(p).map(({ titulo, texto }) => ({ titulo, texto }));

function aPergunta(p: PagouQuanto, hoje: string): [string, string] {
  const de = p.mes === monthKeyOf(hoje) ? "" : ` de ${nomeDoMes(p.mes)}`, nome = oNomeDela(p.conta) + de, ficou = /^[ao]s /.test(nome) ? "ficaram" : "ficou", v = `*${money(p.valor)}*`, inteira = money(r2(p.ja + p.falta));
  if (p.restos) { const l = p.restos.slice(-3).map((x) => `o de ${nomeDoMes(x.mes)} (faltam *${money(x.falta)}*)`); return ["", `Qual resto de *${p.conta}* você pagou: ${l.slice(0, -1).join(", ")} ou ${l.at(-1)}?`]; }
  if (p.qual === "dois") return [`Antes você me falou de *${money(p.antes!)}* de *${p.conta}*${de}, que eu ainda não marquei.`, `Você pagou os dois (*${money(r2(p.valor + p.antes!))}*) ou só ${v}?`];
  if (p.qual === "parte") return [`*${p.conta}*${de} aqui é de *${inteira}*${p.semana ? " por semana" : ""}.`, `Foi só uma parte, ou ${nome} ${ficou} em ${v}?`];
  return [`*${p.conta}*${de} é de *${inteira}*: já saíram *${money(p.ja)}* e faltam *${money(p.falta)}*.`, p.qual === "mais" ? `Os ${v} foram mais uma parte, ou fecharam a conta?` : `Os ${v} são a conta toda (já com os *${money(p.ja)}*), ou só o que você pagou agora?`];
}
/** As frases que respondem, para escrever na pergunta: "*x* ou *y*". */
export const ou = (f: string[]) => f.map((x) => `*${x}*`).join(" ou ");
/** "Foi só uma parte, ou o aluguel ficou em R$ 500,00?", com os dois botões; `comOutras`, quando veio mais coisa na mensagem. */
export function perguntaDaParte(p: PagouQuanto, hoje: string): { line: string; comOutras: string; undo: []; botoes: { titulo: string; texto: string }[] } {
  const [antes, pergunta] = aPergunta(p, hoje), f = frasesDaParte(p);
  return { line: `${antes} ${pergunta} Ainda não mudei nada.`.trim(), comOutras: `${antes} ${pergunta} Essa eu ainda não marquei: mande ${ou(f)}.`.trim(), undo: [], botoes: botoesDaParte(p) };
}

// ───────── a resposta ─────────

const doTipo = (como: Como | null) => (como === "parte" ? { parte: true as const } : como === "mais" ? { parte: true as const, mais: true as const } : como === "toda" ? { parte: false as const } : como === "resto" ? { resto: true as const } : {});
const FRASE = /^paguei (uma parte de |mais uma parte de |o resto de )?(.+), (ficou em )?(\d[\d.]*(?:,\d{1,2})?)$/, FOI_SO = /^foi so (uma parte de )(.+), ()(\d[\d.]*(?:,\d{1,2})?)$/;
/** O botão da conta que ficou paga por um pouco menos ("Paga: Internet · R$ 90,00 (aqui era R$ 100,00)"): a conta, o mês e o valor vão escritos. */
export const foiSoUmaParte = (conta: string, mes: string, v: number) => ({ titulo: "Foi só uma parte", texto: `foi só uma parte de ${conta.toLowerCase()} de ${nomeDoMes(mes)}, ${emV(v)}` });
/**
 * O botão da pergunta (ou a frase escrita), lido sem depender da pergunta que está no ar: a conta é a que tem este nome inteiro ("Carro 2" não
 * é "Carro"), no mês escrito. `desde`: a hora da pergunta, para o segundo toque não marcar de novo. Null: não é um deles.
 */
export function lerBotaoDaParte(texto: string, d: Partial<Pick<Doc, "recurring" | "bills" | "conversa" | "esperando">>, hoje: string): Pagar | null {
  const f = texto.length > RESPOSTA_ATE ? "" : limpo(texto), foiSo = f.match(FOI_SO), m = foiSo ?? f.match(FRASE);
  if (!m || Boolean(m[1]) === Boolean(m[3])) return null;
  const doNome = (n: string) => { const c = fold(n).trim(); return c && m[2].startsWith(c) ? { n, resto: m[2].slice(c.length) } : null; };
  const achadas = [...(d.recurring ?? []), ...(d.bills ?? [])].flatMap((x) => { const a = doNome(x.conta), mes = a?.resto.match(/^ de ([a-z]+)$/) ? mesMaisProximo(a.resto, hoje) : null; return a && (!a.resto || mes) ? [{ conta: a.n, mes }] : []; }).sort((a, b) => Number(!a.mes) - Number(!b.mes)); // o botão sempre diz o mês: "aluguel de janeiro" é a conta "Aluguel", mesmo com outra chamada "Aluguel de janeiro"
  const valor = parseValor(m[4]);
  if (!achadas.length || !valor) return null;
  const { conta, mes } = achadas[0], e = d.esperando?.pagou, data = e && limpo(e.conta) === limpo(conta) && igual(e.valor, valor) ? e.data : hoje, como: Como = m[3] ? "toda" : m[1].startsWith("uma") ? "parte" : m[1].startsWith("mais") ? "mais" : "resto";
  const mostrou = (d.conversa ?? []).findLast((x) => x.de === "banqueiro" && (x.cartoes?.botoes?.some((b) => limpo(b.texto) === f) || fold(x.texto).includes(`*${f}*`)))?.at;
  return { kind: "pagar", descricao: conta, valor, data, ...doTipo(como), ...(foiSo ? { volta: true as const } : {}), ...(mes ? { mesCerto: mes } : {}), certa: { desde: mostrou ?? new Date(Date.now() - 3 * 60_000).toISOString() } };
}
/** A pergunta desta conta que ela deixou sem resposta: "paguei 500 do aluguel" e, sem dizer se foi uma parte, "paguei mais 700 do aluguel". */
export function ficouSemResposta(d: Pick<Doc, "conversa" | "bills">, conta: string, mes: string, hoje: string): number | null {
  for (let i = d.conversa.length - 1; i >= 0; i--) {
    const m = d.conversa[i], dela = m.de === "banqueiro" ? (m.cartoes?.botoes ?? []).flatMap((b) => { const x = lerBotaoDaParte(b.texto, { recurring: [{ conta } as Recurring] }, hoje); return x && !x.volta && x.mesCerto === mes ? [x] : []; }) : [];
    // depois dela, o que se fala da conta já é outra coisa
    if (m.de === "banqueiro" && /^(?:Certo, fica como está|Eu ainda não tinha marcado|Desfeito)/.test(m.texto)) return null;
    if (dela.some((x) => x.parte === true)) return d.bills.some((b) => b.month === mes && b.pago && fold(b.conta) === fold(conta) && b.createdAt >= m.at) ? null : Math.max(...dela.map((x) => x.valor!));
  }
  return null;
}

// Só grava o que é claramente resposta. Pergunta ("que parte?", "não falta mais nada né", "dá pra pagar o resto dia 20?") e dúvida ("acho que…") nunca são
const TA_BOM = /,?\s*(?<![a-zà-ú])(?:ok|okay|t[aá](?: bom| ok)?|viu|blz|beleza|combinado)\s*\?+\s*$/i;
const NA_DUVIDA = /\?|\bn(?:e|eh)\b|\b(?:sera|da (?:pra|para|p)|daria|tem como|cade|talvez|acho|achei|quem sabe|sei la|nao (?:sei|lembro)|tomara|queria|gostaria|poderia|podia|posso|pode ser|se)\b/;
const QUE = "o que|oq|de que|que|qual|quais|quantos?|quantas?|quando|onde|aonde|como|quem|por ?que|pq|cade", ANTES_DO_QUE = /^(?:(?:e|mas|entao|ah|oi|opa|ai|olha|sim|nao|eu|me (?:diz|fala|mostra|manda|explica|lembra))[ ,]+)*/;
const COMECA = new RegExp(`^(?:${QUE}|(?:as )?contas)\\b`), DEPOIS_COMECA = /^(?:o que|oq|qual|quais|quantos?|quantas?|por que|que (?:dia|horas|mes))\b/, TERMINA = new RegExp(`\\b(?:${QUE})$`);
/** "O que falta eu pago dia 20" conta, e não pergunta */
const O_QUE_FALTA = /\b(?:o )?que (?:ainda )?(?:falt|rest)\w*/, CONTA_DO_QUE_FALTA = new RegExp(`^${O_QUE_FALTA.source}\\b.*\\b(?:pago|paguei|pagarei|vou pagar|quito|quitei|fica)\\b`);
/** "Academia cancelei", "a faxina tô devendo uma": o nome da conta e um verbo que não é de pagar. ("Paguei a escola que tava devendo" pagou.) */
export const NAO_FOI_PAGA = /(?<!\bque (?:eu )?)(?:\bcancel(?:ei|amos|ad[oa])\b|\b(?:to|tou|estou|fiquei|ainda) devendo\b|\b(?:ainda|so) devo\b)/;
/** "O aluguel já paguei?" pergunta, e não é resposta nem pagamento. "Já paguei, tá?" conta. */
export const terminaPerguntando = (texto: string): boolean => { const t = texto.replace(/\s+/g, " ").trim(); return t.endsWith("?") && t.replace(TA_BOM, "").trim().endsWith("?"); };
export function perguntou(texto: string): boolean {
  const f = fold(texto.replace(TA_BOM, "")).replace(/\s+/g, " ").replace(/[\s.!]+$/, "").trim();
  return NA_DUVIDA.test(f) || TERMINA.test(f) || f.split(LIGA).filter((_, k) => k % 2 === 0).some((x, k) => { const y = x.trim().replace(ANTES_DO_QUE, ""); return (k ? DEPOIS_COMECA : COMECA).test(y) && !CONTA_DO_QUE_FALTA.test(y); });
}

const JA = String.raw`(?:(?:nao,|sim|ah|isso|entao|foi|foram|e|era|eu|ja|paguei|pago|so|somente|apenas)[ ,]+)*`, VALOR = String.raw`(?:uns |os )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?`;
const TODA = "(?:toda|todo|tudo|inteir[oa]|complet[oa])";
const RESP_PARTE = new RegExp(`^${JA}(?:mais |a |uma |um |1 )*(?:${PARTE}|primeira parte|parcial(?:mente)?)(?: (?:so|mesmo|dele|dela|disso|do valor|por enquanto))*$|^${JA}(?:(?:ainda )?(?:falta|devo)|vou pagar) (?:o )?(?:resto|restante)$|^nao(?: (?:foi|e|era|paguei|quitei))? (?:a conta |o valor )?${TODA}$`);
// (só "tudo" ou "já foi tudo" não diz de quê: pode ser o dinheiro dela, ou os 1.200. "A conta toda" diz)
const RESP_TODA = new RegExp(`^${JA}(?:quitei(?: a conta)?|(?:a )?(?:conta|mensalidade|parcela) (?:toda|inteira|completa)|(?:o )?(?:valor|boleto) (?:todo|inteiro|completo)|(?:teve |com |deu |foi |ganhei )*(?:um )?desconto)(?: mesmo)?$|^${JA}(?:o valor )?(?:mudou|baixou|diminuiu)(?: o valor)?$|^${JA}(?:(?:a conta|o valor|o boleto|a mensalidade|a parcela) )?(?:ficou|ficaram|veio|vieram|deu|fechou)(?: (?:em|por|a))?(?: so)? ?(?:nisso|isso|nesse valor|esse valor)(?: mesmo)?$`);
// ("o resto" e "o que falta", sozinhos, não dizem que ela pagou)
const RESP_RESTO = new RegExp(`^(?:(?:sim|ah|isso|entao|ja|eu)[ ,]+)*(?:(?:foi|era) (?:o )?(?:resto|restante|que (?:faltava|falta))|quitei(?: a conta)?|(?:fechou|fecharam)(?: a conta)?|acabou a conta)$`), RESP_AGORA = /^(?:(?:nao,?|sim,?|isso,?|foi|e|so|apenas|eu|ja|o que|que|paguei) )*(?:so|paguei|foi) agora$/, RESP_DOIS = /^(?:(?:sim|isso|foram|paguei|eu|ja|foi)[ ,]+)*(?<!foi )(?:sim|isso|os dois|as duas|tudo|ambos|tambem|os dois juntos|somando)(?: valores)?$/, RESP_SO_ESTE = /^(?:foi |foram |paguei )?(?:so|apenas) (?:ess[ea]s?|est[ea]s?|o de agora|o ultimo|a ultima|o segundo|agora)$/;
/** A resposta dela, no botão ou escrita. `desde`: a hora da pergunta. Null: falou de outra coisa. */
export function respostaDaParte(texto: string, p: PagouQuanto, hoje: string, desde: string): { intents: Intent[] } | { reply: string; botoes?: { titulo: string; texto: string }[]; fica?: true } | null {
  if (texto.length > RESPOSTA_ATE) return null;
  // "o aluguel ficou em 500 esse mês", com as palavras da própria pergunta, é "ficou em 500"
  const f = limpo(texto.replace(TA_BOM, "")).replace(/^(?:(?:nao|sim|ah|entao|foi)[ ,]+)*(?:[ao]s? )?(.{2,60}?) (?=(?:ficou|ficaram|veio|vieram|deu|fechou) )/, (t, n) => ([p.conta, `${p.conta} de ${nomeDoMes(p.mes)}`].some((x) => limpo(x) === n) ? "" : t))
    .replace(/^(fic(?:ou|aram) .+?)(?: so)? [nd]?(?:esse|este) mes$/, "$1"), [a, b] = opcoes(p), dois = p.qual === "dois";
  const paga = (como: Como | null, valor = p.valor, x: Partial<Pagar> = {}) => ({ intents: [{ kind: "pagar" as const, descricao: p.conta, valor, data: p.data, mesCerto: p.mes, ...(p.noCartao ? { noCartao: p.noCartao } : {}), ...doTipo(como), ...x, certa: { desde } }] });
  const denovo = () => ({ reply: `Ainda não mudei nada. ${aPergunta(p, hoje)[1]}`, botoes: botoesDaParte(p), fica: true as const });
  // "1" ou "a primeira": o primeiro botão, e não R$ 1,00
  const qual = p.restos ? undefined : f.match(/^(?:opcao )?(?:([12])|(?:[ao] )?(?:(primeir[ao])|segund[ao]))$/), n = qual && (qual[1] === "1" || qual[2] ? 1 : 2);
  if (f === limpo(a.texto) || n === 1) return paga(a.como, a.valor);
  if (f === limpo(b.texto) || n === 2) return paga(b.como, b.valor);
  if (perguntou(texto)) return null;
  if (/^(?:nao|n|deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?|nenhum(?:a)?(?: d[ao]s (?:dois|duas))?|cancela|esquece(?: isso)?)$/.test(f)) return dois && /^nao?$/.test(f) ? denovo() : { reply: "Certo, fica como está." };
  if (p.restos) {
    const l = p.restos.slice(-3), v = f.match(new RegExp(`^${JA}${VALOR}$`)), mes = f.match(new RegExp(`^${JA}(?:[oa] )?(?:resto )?(?:d[eo] )?([a-z]+)$`));
    const [x] = l.filter((y) => (v ? igual(parseValor(v[1]), y.falta) : mes?.[1] === nomeDoMes(y.mes)));
    return x ? paga("resto", p.valor || x.falta, { mesCerto: x.mes }) : null;
  }
  // "foi 600", "1200", "só 600", "ficou em 600", "mais 700", "faltam 700": o valor é desta conta, e não do gasto de antes
  const num = f.match(new RegExp(`^${JA}(?:na verdade[ ,]+)?${JA}(?:(ficou|ficaram|veio|vieram|deu|fechou)(?: (?:em|por|a))?(?: so)? |(mais) |(?:ainda )?(falta|faltam|faltou) )?${VALOR}(?: mesmo)?$`)), w = num && parseValor(num[4]);
  if (w) {
    if (num[3]) return igual(w, r2(p.falta - p.valor)) && !dois && p.qual !== "total" ? paga(a.como) : denovo();
    if (num[1]) return paga("toda", w);
    if (num[2]) return paga(null, w, { mais: true });
    if (dois && (igual(w, a.valor) || igual(w, b.valor))) return igual(w, a.valor) ? paga(a.como, a.valor) : paga(b.como);
    if (igual(w, p.valor)) return denovo();
    return paga(null, w, /\b(?:so|somente|apenas)\b/.test(f) ? { parte: "so" } : {});
  }
  if (dois) return RESP_DOIS.test(f) ? paga(a.como, a.valor) : RESP_SO_ESTE.test(f) ? paga(b.como) : null;
  // "sim" não diz qual das duas
  if (/^(?:sim|s|ss|isso|isso mesmo|ok|aham|uhum)$/.test(f)) return denovo();
  if (p.qual === "total") return RESP_TODA.test(f) ? paga("toda") : RESP_RESTO.test(f) || RESP_AGORA.test(f) ? paga("resto") : null;
  if (RESP_PARTE.test(f)) return paga(a.como);
  if (p.qual === "mais") return RESP_RESTO.test(f) || RESP_TODA.test(f) ? paga("resto") : null;
  return RESP_TODA.test(f) ? paga("toda") : null;
}

// "Foi só uma parte, ainda falta 700": o que vem junto da resposta fala da mesma conta. Aqui ficam as palavras de quem fala dela
const FALTA = /\b(?:falt(?:a|am|ou|aram|ando|ava|avam)|rest(?:a|am|ou|o|ante|ando)|sobr(?:a|am|ou|ando)|dev(?:o|endo)|outr[ao]s?)\b/, ABATEU = /\b(?:descont\w*|abat\w+|promocao)\b/;
/** "não falta mais nada", "não devo mais nada do aluguel": a frase inteira, e só com as palavras da conta. "Não sobrou nada" é o dinheiro dela */
const NAO_FALTA = /^(?:(?:e|mas|entao|ah|ja|eu|ai|agora|isso|sim) )*nao (?:me )?(?:falta|faltam|faltou|devo|(?:ficou|fiquei) (?:faltando|devendo)) (?:(?:mais|pagar) )*(?:mais|nada)(?: (?:mais|nada|pagar|pra|para|agora|mesmo|nao|dele|dela|disso|desse|dessa|nesse|nessa|esse|essa|mes|d[aeo]|n[ao]|conta|boleto))*$/;
/** "não paguei tudo", "não deu pra pagar tudo": foi uma parte */
const NAO_TUDO = /\bnao (?:(?:foi|deu|paguei|quitei|consegui|pra|para|pagar) ?)*(?:(?:el[ea]|[oa]) )?(?:conta |valor )?(?:tud|tod|inteir|complet)[ao]\b/;
const RESTO_DELA = new RegExp(`\\b${RESTO}\\b`), FALTAR = /\b(?:falt(?:a|am|ou|aram|ando|ava|avam)|rest(?:a|am|ou|ando)|dev(?:o|endo))\b/;
const VAI_PAGAR = /\b(?:vou (?:pagar|quitar|dar)|pago|quito|pagarei|pagar)\b/, JA_PAGOU = /\b(?:paguei|pagamos|quitei|ja|(?:ta|esta|estao|foi|foram|ficou) pag[ao]s?)\b/;
const QUANDO = /\b(?:(?:so|la|ate|em|no|na|pra|pro|para) )*(?:dia \d{1,2}(?:\/\d{1,2}|(?: de| do)? (?:mes que vem|proximo mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?|\d{1,2}\/\d{1,2}|(?:depois de )?amanha|hoje|anteontem|ontem|(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: (?:que vem|passad[ao]))?|(?:mes|semana) que vem|proxim[oa] (?:mes|semana))\b/;
const DO_ASSUNTO = new Set(`a o as os e mas ainda entao eu me so somente apenas agora ja que mais um uma uns umas de do da dos das dele dela deles no na nos nas em por pra pro para pelo pela com ao isso isto disso nisso esse essa ele ela eles aqui la ai ne viu ta to esta estou tao mesmo tambem depois antes logo breve tarde
  foi foram era eram eh sao fica ficou ficaram ficando fico fiquei veio vieram deu deram saiu fechou custa valor conta contas boleto mensalidade parcela total toda todo tudo inteira inteiro completa completo parte partes partezinha metade pedaco pedacinho primeira parcial parcialmente mes reais real conto contos pila pilas vou vai pagar pagarei pago paga pagos paguei pagamos quito quitar quitei dar dei
  falta faltam faltou faltaram faltando faltava faltavam resta restam restou resto restante restando sobra sobram sobrou sobrando devo devendo outro outra outros outras nao nada sem divida diferenca desconto descontou descontaram abateu abateram abatimento promocao dono dona proprietario proprietaria imobiliaria senhorio duas dois vez vezes teve tive tinha ganhei consegui pix dinheiro debito transferencia sim ah isso entao verdade bom r$`.split(/\s+/));
const LIGA = /(\s*(?:[;\n]|(?<!\d)[,.]|[,.](?!\d))\s*(?:(?:e|mas)\s+)?|\s+(?:e|mas)\s+)/i;
/** O que um pedaço diz da conta da pergunta. Null: fala de outra coisa, ou o app não entendeu. */
function daMesmaConta(pedaco: string, p: PagouQuanto): { t: string; valores: number[]; quando: string } | null {
  let t = limpo(pedaco); const quando = t.match(QUANDO)?.[0] ?? "", valores: number[] = [];
  if (quando) t = t.replace(quando, " ");
  t = t.replace(new RegExp(V, "g"), (_, v) => { const x = parseValor(v); if (x) valores.push(x); return " "; }).replace(/[^a-z$ ]/g, " ").replace(/\s+/g, " ").trim();
  const dela = new Set([...tokens(p.conta), nomeDoMes(p.mes), ...(p.restos ?? []).map((x) => nomeDoMes(x.mes))]);
  return t.split(" ").every((x) => !x || DO_ASSUNTO.has(x) || dela.has(x)) && !/\d/.test(quando.replace(QUANDO, "")) ? { t, valores, quando } : null;
}
/**
 * "Mês que vem volta pra 1200", "minha irmã paga 700", "mais 20 de multa": tem cara de lançamento, mas fala desta conta. O valor é um dos números
 * dela, é multa ou combinado, é outra pessoa pagando, ou é de um dia que ainda não chegou. Não vira gasto: quem lê é o cérebro. ("Gastei 20 na farmácia" é gasto, mesmo com 20 faltando.)
 */
const COMBINADO = /\b(?:multa|juros|taxas?|acordo|porque|pq|pois|menos|antes|que vem|combin\w*|(?:re)?negoci\w*|parcel(?:ei|amos|ou|ado|ada)|dividi\w*|racha\w*|volta(?:r|m)?|baixou|aument\w*|reajust\w*|deixou|devolve\w*|paga|pagam|pagou|pagaram|recebeu|vai|vou|transfiro|mando|deposito|acerto|dou|completo|pago|quito)\b/;
const pareceDela = (o: string, l: Intent[], numeros: number[], hoje: string): boolean => COMBINADO.test(limpo(o)) || l.some((i) => (!/\b(?:gastei|comprei)\b/.test(limpo(o)) && "valor" in i && typeof i.valor === "number" && numeros.some((n) => n > 0.004 && igual(n, i.valor as number))) || ("data" in i && typeof i.data === "string" && monthKeyOf(i.data) !== monthKeyOf(hoje)));
/** o que só lê, e não grava nada: sem o cérebro, o próprio app responde a "quanto falta do aluguel?" */
const SO_LE = new Set<Intent["kind"]>(["consulta", "livre", "ajuda", "obrigado", "verAgenda"]);
/** o que ela mandou junto e não deu para ler */
const SO_ISSO = "O resto da mensagem eu não entendi, e não mudei mais nada.";
type Lidos = Extract<Intent, { kind: "gasto" | "pagar" | "recebimento" }>;

/**
 * A resposta com mais alguma coisa: "foi só uma parte, ainda falta 700", "uma parte, o resto dia 25", "ficou em 500, desconto de 700". O que vem
 * junto fala da mesma conta, e só é outro lançamento com o nome de outra coisa e o valor ("mercado 45", "e gastei 20 na farmácia"). O que ela diz
 * que falta (ou que abateram) tem que bater; senão, pergunta de novo. `duvida`: sobrou um pedaço que o app não entendeu, ou ela não respondeu (perguntou,
 * desabafou): quem lê é o cérebro, e sem ele o app repete a pergunta. Null: falou de outra coisa, que o próprio app entende.
 */
export function respostaComMaisDela(texto: string, p: PagouQuanto, hoje: string, desde: string): { intents: Intent[]; duvida?: true } | { reply: string; botoes: { titulo: string; texto: string }[]; fica: true } | { reply: string; botoes: { titulo: string; texto: string }[]; espera: { nome: string; entrada: false; semAnotar: true; pagou: PagouQuanto }; duvida: true } | null {
  if (texto.length > RESPOSTA_ATE) return null;
  const naoRespondeu = (pergunta: boolean) => {
    const lido = parseMessage(texto, hoje).filter((i) => i.kind !== "desconhecido"), daqui = texto.trim().split(LIGA).every((x, k) => k % 2 === 1 || !limpo(x) || daMesmaConta(x, p));
    // ("paguei mais 700 do aluguel", "não paguei o aluguel": com o nome dela, é outro recado, e o app sabe ler)
    // ("não sobrou nada do salário" fechava o mês, com a pergunta no ar)
    const mes = lido.some((i) => i.kind === "fecharMes"), sabe = lido.length > 0 && (lido.every((i) => SO_LE.has(i.kind)) || (!pergunta && tokens(p.conta).some((w) => temPalavra(limpo(texto), w))));
    if (!mes && (sabe || !(pergunta || daqui))) return null;
    const { reply, botoes } = denovo();
    return { reply, botoes, espera: { nome: p.conta, entrada: false as const, semAnotar: true as const, pagou: p }, duvida: true as const };
  };
  const denovo = () => ({ reply: `Ainda não mudei nada. ${aPergunta(p, hoje)[1]}`, botoes: botoesDaParte(p), fica: true as const });
  // ("passadeira 110 toda terça" é o preço novo dela, e não uma resposta)
  if (/\btod[oa]s? (?:[oa]s? )?(?:dia|mes|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo)/.test(limpo(texto))) return null;
  if (perguntou(texto)) return naoRespondeu(true);
  const lista = texto.trim().split(LIGA), [a, b] = opcoes(p), respostas: Pagar[] = [], outras: string[][] = [];
  let falta = false, fecha = false, tudo = false, entendeu = true, dataPaga: string | undefined, para: ReturnType<typeof lerDiaNovo> = null, foraAntes = false;
  const faltam: number[] = [], abateu: number[] = [], soltos: number[] = [];
  for (let k = 0; k < lista.length; k += 2) {
    const pedaco = lista[k].trim();
    if (!pedaco || /^(?:nao|sim|ah|isso|entao|e|mas|ok|oi)$/.test(limpo(pedaco))) continue;
    const direta = respostaDaParte(pedaco, p, hoje, desde), x = direta && "intents" in direta ? (direta.intents[0] as Pagar) : null;
    // (o valor sozinho, "uma parte, 700": é o que falta, ou o que ela pagou? Vê junto com o resto)
    const soValor = x && !p.restos && x.parte == null && !x.resto && !x.mais, m = daMesmaConta(pedaco, p);
    if (x && !soValor) { respostas.push(x); foraAntes = false; continue; }
    if (!m) { if (foraAntes) outras.at(-1)!.push(lista[k - 1], lista[k]); else outras.push([lista[k]]); foraAntes = true; continue; }
    foraAntes = false;
    // (em dinheiro é como ela pagou)
    const t = m.t.replace(/\b(?:em|no|com) dinheiro\b/g, " ").replace(/\s+/g, " ").trim(), v = m.valores, futuro = m.quando ? lerDiaNovo(limpo(m.quando), hoje) : null;
    if (NAO_TUDO.test(t)) { falta = true; faltam.push(...v); continue; }
    if (NAO_FALTA.test(t.replace(new RegExp(`\\b(?:${tokens(p.conta).join("|") || "-"})\\b`, "g"), " ").replace(/\s+/g, " ").trim())) { fecha = true; soltos.push(...v); continue; }
    // "ficou em 500, era 1200", "e não 1200": o preço de antes, e não um número que não bate
    if (v.length && v.every((x) => igual(x, r2(p.falta + p.ja))) && /^(?:nao|(?:que )?(?:era|antes|era antes|antes era))$/.test(t) && /(?<!\bnao )\b(?:ficou|ficaram|veio|vieram|baixou) (?:em |por )?(?:r\$ ?)?\d/.test(limpo(texto))) continue;
    const abate = ABATEU.test(t), nega = /\b(?:nao|nem|nunca|sem)\b/.test(t);
    if (abate && nega) continue;
    // "não ficou em 500", "não foi só uma parte", "não pago o resto dia 25": não dizem qual das duas
    if (nega) return naoRespondeu(false);
    const parte = new RegExp(`(?<!\\boutra )\\b${PARTE}\\b(?! d(?:el[ea]s?)\\b)|\\buma ${PARTE}\\b`).test(t), vai = VAI_PAGAR.test(t) && !JA_PAGOU.test(t), semOQue = t.replace(O_QUE_FALTA, " ");
    // (o "outro" só é o resto desta conta com o valor, "os outros 700", ou quando se perguntou de dois meses)
    const nome = RESTO_DELA.test(t) || (v.length > 0 && /\boutros\b/.test(t)) || Boolean(p.restos && /\boutro\b/.test(t)) || Boolean(p.restos?.some((x) => t.includes(nomeDoMes(x.mes)))), resto = nome || semOQue !== t;
    // "o resto das contas", "a outra pago dia 20", "sobrou 340", "falta dinheiro": as outras contas, ou o dinheiro dela
    if (/\b(?:contas|outras|boletos)\b/.test(t) || (!nome && /\boutr[ao]s?\b/.test(t)) || new RegExp(`\\bdinheiro\\b|\\b${PARTE} d(?:o|esse|este) mes\\b`).test(t) || (/\bsobr\w+/.test(t) && !(v.length && v.every((x) => igual(x, r2(p.falta - p.valor)))))) { entendeu = false; continue; }
    // ("os 900 são a conta toda?", "foi só uma parte": não é a conta toda, e também não diz que fechou)
    if (parte && p.qual === "total") return denovo();
    if (parte && (nome || !(vai || futuro))) respostas.push({ kind: "pagar", ...doTipo(a.como) } as Pagar);
    if (abate) { if (m.quando || /\b(?:vai|vou|dar)\b/.test(t)) entendeu = false; else { fecha = true; abateu.push(...v); } continue; }
    const deFalta = FALTAR.test(semOQue) && (nome || parte || v.length > 0);
    // "o resto já paguei", "paguei os 700 que faltavam": então não foi só uma parte. ("Paguei 500 falta 700" é)
    if ((deFalta || resto) && JA_PAGOU.test(t)) {
      if (semOQue !== t || v.length !== 2 || !/\bpaguei\b.*\d.*\b(?:falt|dev|rest)\w+.*\d/.test(limpo(pedaco))) return denovo();
      falta = true; soltos.push(v[0]); faltam.push(v[1]); continue;
    }
    // o dia novo só vale do resto desta conta: "o resto dia 25", ou "faltam 400, pago dia 25"
    if (deFalta || (resto && (vai || futuro)) || (vai && futuro && !new RegExp(`\\b${TODA}\\b`).test(t) && (falta || respostas.some((x) => x.parte === true)))) {
      falta = true; faltam.push(...v);
      if (futuro) para = futuro; else if (m.quando) entendeu = false;
    } else if (new RegExp(`\\b${TODA}\\b`).test(t)) { tudo = true; soltos.push(...v); }
    else if (resto || vai || futuro || FALTAR.test(semOQue)) entendeu = false;
    else {
      soltos.push(...v);
      if (m.quando) { const y = parseMessage(`paguei luz ${m.quando}`, hoje)[0], dia = y?.kind === "pagar" ? y.data : null; if (dia && dia <= hoje && (!/\bdia\b/.test(m.quando) || monthKeyOf(dia) === monthKeyOf(hoje))) dataPaga = dia; else entendeu = false; }
    }
  }
  const lidas = outras.map((o) => o.join("")).map((o) => ({ o, l: parseMessage(o, hoje) })), eOutra = (i: Intent): i is Lidos => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && Boolean(i.valor) && fold(i.kind === "recebimento" ? i.de : i.descricao).split(/[^a-z0-9]+/).some((w) => w.length > 1 && !/^\d+$/.test(w) && !DO_ASSUNTO.has(w));
  // ("e paguei a luz", sem o valor: ela disse que pagou, e é outra conta)
  const outraPaga = (x: { o: string; l: Intent[] }) => x.l.length === 1 && x.l[0].kind === "pagar" && x.l[0].valor == null && /^(?:e |eu |ja )*paguei /.test(limpo(x.o)) && tokens(x.l[0].descricao).some((w) => !DO_ASSUNTO.has(w)) && !tokens(x.l[0].descricao).some((w) => tokens(p.conta).includes(w));
  const numeros = [p.valor, p.falta, p.ja, p.antes ?? 0, r2(p.falta + p.ja), r2(p.falta - p.valor), r2(p.falta + p.ja - p.valor), r2(p.valor + (p.antes ?? 0)), ...(p.restos ?? []).map((x) => x.falta)];
  const certas = lidas.filter((x) => x.l.length && (x.l.every(eOutra) || outraPaga(x)) && !pareceDela(x.o, x.l, numeros, hoje) && !(FALTA.test(limpo(x.o)) || ABATEU.test(limpo(x.o))));
  if (certas.length < lidas.length) entendeu = false;
  // só o que ela disse da conta vale como resposta: "mercado 45", sozinho, é outra coisa
  const comos = [...new Set(respostas.map((x) => JSON.stringify([x.parte ?? null, x.mais ?? null, x.resto ?? null, x.mesCerto && p.restos ? x.mesCerto : null])))];
  // "paguei tudo, os 1200", com 500 na pergunta: o número não bate
  if (tudo && (comos.length || falta || fecha || (soltos.some((v) => !igual(v, p.valor)) && !tokens(p.conta).some((w) => temPalavra(limpo(texto), w))))) return denovo();
  // "faltam 700, minha irmã paga": o que não diz com todas as letras que foi uma parte (ou que fechou) só vale se o app entendeu a frase inteira
  // ("beleza, fechou" é um "combinado")
  if (!entendeu && (!comos.length || lista.some((x) => /^fechou$/.test(limpo(x))))) return naoRespondeu(false);
  if (!comos.length && !falta && !fecha) return naoRespondeu(false);
  if (p.restos) return comos.length === 1 && !fecha && [...faltam, ...soltos].every((v) => p.restos!.some((x) => igual(v, x.falta)) || igual(v, p.valor)) ? junta(respostas[0]) : comos.length ? denovo() : null;
  if (comos.length > 1 || (falta && fecha)) return denovo();
  const parcial = (c: Como) => c === "parte" || c === "mais", soma = r2(p.valor + (p.antes ?? 0));
  // qual das duas, e por quanto
  let o = comos.length ? [a, b].find((x) => JSON.stringify([doTipo(x.como).parte ?? null, doTipo(x.como).mais ?? null, doTipo(x.como).resto ?? null, null]) === comos[0]) : undefined;
  if (p.qual === "dois") { const v = respostas.find((x) => x.valor)?.valor; o = v ? (igual(v, a.valor) ? a : b) : !falta || !faltam.length ? undefined : [a, b].find((x) => parcial(x.como) && faltam.every((f) => igual(f, r2(p.falta - x.valor)))); }
  else if (!comos.length) o = p.qual === "total" ? undefined : [a, b].find((x) => parcial(x.como) === falta);
  const dita = respostas.find((x) => x.valor && !igual(x.valor, p.valor) && !igual(x.valor, soma))?.valor;
  if (!o || (falta && !parcial(o.como)) || (fecha && parcial(o.como))) return denovo();
  // "uma parte, paguei 600": o valor certo é este. "Uma parte, 700", com 700 faltando, é o que falta
  const inteira = r2(p.falta + p.ja), resta = (v: number) => r2(p.falta - v), sobram = soltos.filter((v) => !igual(v, o!.valor) && !igual(v, p.valor) && !(p.antes && igual(v, p.antes)) && !(p.ja && igual(v, p.ja)) && !(parcial(o!.como) ? igual(v, inteira) : o!.como === "resto" && igual(v, r2(p.ja + o!.valor))) && !(parcial(o!.como) && igual(v, resta(o!.valor))));
  const outroValor = dita ?? (sobram.length && parcial(o.como) && sobram.every((v) => v === sobram[0]) && sobram[0] < p.falta - 0.004 && p.qual !== "dois" && /\b(?:paguei|foi|foram|dei)\b/.test(limpo(texto)) ? sobram[0] : undefined), valor = outroValor ?? o.valor;
  if (sobram.some((v) => !igual(v, valor))) return denovo();
  if (parcial(o.como) ? faltam.some((v) => !igual(v, resta(valor))) : abateu.some((v) => !igual(v, r2((o!.como === "resto" ? p.falta : inteira) - valor)) && !igual(v, valor))) return denovo();
  return junta({ kind: "pagar", descricao: p.conta, valor, data: p.data, mesCerto: p.mes, ...doTipo(o.como), certa: { desde } });

  function junta(x: Pagar) {
    const intents: Intent[] = [dataPaga ? { ...x, data: dataPaga } : x];
    // ("o de dezembro, o outro pago dia 25": o outro é o de janeiro)
    const outros = p.restos?.filter((y) => y.mes !== x.mesCerto), mes = outros ? (outros.length === 1 ? outros[0].mes : null) : p.mes;
    if (para && !mes) entendeu = false;
    else if (para && p.semana) intents.push({ kind: "conversa", texto: `*${p.conta}* é de toda semana, e eu não sei mudar um dia só: os dias continuam os de sempre.` });
    else if (para) intents.push({ kind: "contaStatus", conta: `${p.conta} de ${nomeDoMes(mes!)}`, tipo: "adiar", para });
    intents.push(...certas.flatMap((y) => y.l));
    return entendeu ? { intents } : { intents: [...intents, { kind: "conversa", texto: SO_ISSO } as Intent], duvida: true as const };
  }
}

/**
 * A resposta com mais alguma coisa a "A fatura toda deu R$ 55,00? Aqui ela está com R$ 873,40.": "sim, e mercado 45", "não, foi só uma parte, ainda
 * falta 700", "não, 820". O que ela diz que falta quer dizer que os 55 não são a fatura toda. "denovo": as duas coisas não batem. Null: não respondeu.
 */
export function totalComMaisDela(texto: string, tinha: number, frase: (v: number) => string, disse: number, hoje: string): { intents: Intent[]; duvida?: true } | "denovo" | null {
  if (texto.length > RESPOSTA_ATE) return null;
  // pergunta, ou o dinheiro dela ("não sobrou nada"): não é a resposta. Se o app fosse anotar ("ainda falta 700 né" virava um gasto), pergunta de novo
  const naoRespondeu = () => (parseMessage(texto, hoje).some((i) => i.kind === "gasto" || i.kind === "recebimento" || i.kind === "fecharMes") ? "denovo" : null);
  if (perguntou(texto) || /\bsobr\w+/.test(limpo(texto))) return naoRespondeu();
  const p: PagouQuanto = { conta: "fatura do cartão de crédito", valor: disse, data: hoje, mes: monthKeyOf(hoje), falta: tinha, ja: 0, qual: "parte" }, lista = texto.trim().split(LIGA), mais: Intent[] = [], soltos: number[] = [];
  let sim = false, nao = false, parte = false, entendeu = true;
  for (let k = 0; k < lista.length; k += 2) {
    const pedaco = lista[k].trim().replace(/\b(?:estorn\w*|cr[eé]ditos?)\b/gi, "desconto"), f = limpo(pedaco);
    if (!f || /^(?:e|mas|ah|entao)$/.test(f)) continue;
    if (/^(?:sim|s|ss|isso(?: mesmo)?|deu(?: sim)?|foi|e isso|ok|aham|uhum|certo|pode)$/.test(f)) { sim = true; continue; }
    if (/^(?:nao|n)(?: (?:foi|deu|e))?$/.test(f)) { nao = true; continue; }
    const m = daMesmaConta(pedaco, p);
    if (!m) { const l = parseMessage(lista[k].trim(), hoje); if (l.length && l.every((i) => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && i.valor) && !pareceDela(pedaco, l, [tinha, disse, r2(tinha - disse)], hoje)) mais.push(...l); else entendeu = false; continue; }
    if (NAO_FALTA.test(m.t)) sim = true;
    else if (FALTA.test(m.t) || new RegExp(`\\b${PARTE}\\b`).test(m.t)) parte = true;
    else if (ABATEU.test(m.t)) { if (m.valores.some((v) => !igual(v, r2(tinha - disse)))) parte = true; }
    else soltos.push(...m.valores);
  }
  const total = soltos.find((v) => !igual(v, disse));
  if ((sim && (nao || parte || total)) || soltos.length > 1) return sim || soltos.length > 1 ? "denovo" : null;
  if (!sim && !nao && !parte) return null;
  const intents: Intent[] = [...(sim ? parseMessage(frase(disse), hoje) : total ? parseMessage(frase(total), hoje) : [{ kind: "conversa", texto: "Certo, fica como está." } as Intent]), ...mais];
  return entendeu ? { intents } : { intents: [...intents, { kind: "conversa", texto: SO_ISSO } as Intent], duvida: true };
}

/** O botão "Foi só uma parte" da última resposta do app, para quem lê saber o que foi marcado. */
export const marcouPorMenos = (d: Pick<Doc, "conversa">): string | null => (d.conversa ?? []).findLast((x) => x.de === "banqueiro")?.cartoes?.botoes?.find((b) => FOI_SO.test(limpo(b.texto)))?.texto ?? null;
/**
 * O mesmo, com mais alguma coisa: "foi só uma parte, ainda falta 20", logo depois de "Paga: Internet · R$ 80,00 (aqui era R$ 100,00)". O que não bate
 * ("faltam 50") não muda nada, e a resposta diz como a conta está.
 */
export function foiParteEMais(texto: string, d: Partial<Pick<Doc, "recurring" | "bills" | "conversa" | "esperando">>, hoje: string): { intents: Intent[]; duvida?: true } | null {
  const botao = marcouPorMenos({ conversa: d.conversa ?? [] }), x = botao ? lerBotaoDaParte(botao, d, hoje) : null, era = botao && parseValor(d.conversa!.findLast((m) => m.de === "banqueiro")!.texto.match(/aqui era \*?R\$\s?([\d.,]*\d)/)?.[1] ?? "");
  if (!x?.mesCerto || !era) return null;
  const r = respostaComMaisDela(texto, { conta: x.descricao, valor: x.valor!, data: x.data, mes: x.mesCerto, falta: era, ja: 0, qual: "parte" }, hoje, x.certa!.desde);
  // (sem o cérebro, "só sobrou 700" virava um gasto de R$ 700,00)
  if (!r || ("espera" in r && (JA_PAGOU.test(limpo(texto)) || !parseMessage(texto, hoje).some((i) => i.kind === "gasto")))) return null;
  // (na de toda semana, marcar de novo era pagar a semana seguinte)
  const jaPaga: Intent = d.recurring?.some((y) => y.semana != null && fold(y.conta) === fold(x.descricao)) ? { kind: "conversa", texto: `*${money(x.valor!)}* de *${x.descricao}* já está marcado aqui. Não mudei nada.` } : { ...x, volta: undefined, parte: false };
  if (!("intents" in r)) return { intents: [jaPaga], duvida: true };
  const [p, ...mais] = r.intents as [Pagar, ...Intent[]];
  return p.parte === true && igual(p.valor, x.valor!) ? { ...r, intents: [x, ...mais] } : { intents: [jaPaga, ...mais], duvida: true };
}
const DELA = new RegExp(`^${JA}(?:uma |um )?${PARTE} d[aeo]s? (.{2,60})$|^(?:(?:nao|ah|mas|e|entao)[ ,]+)*(?:[ao]s?|n[ao]s?|d[ao]s?) (.{2,60}?) (?:foi|paguei|era)(?: so| apenas)?(?: uma)? parte$`);
/** O mesmo, escrito: "foi só uma parte", "falta o resto", "faltam 10", logo depois; ou, com o nome dela, "a internet foi só uma parte". */
export function disseQueFoiParte(texto: string, d: Partial<Pick<Doc, "recurring" | "bills" | "conversa" | "esperando">>, hoje: string): Pagar | null {
  const f = texto.length > RESPOSTA_ATE ? "" : limpo(texto), conversa = d.conversa ?? [], agora = f && marcouPorMenos({ conversa });
  if (agora) {
    const x = lerBotaoDaParte(agora, d, hoje), era = conversa.findLast((m) => m.de === "banqueiro")!.texto.match(/aqui era \*?R\$\s?([\d.,]*\d)/)?.[1];
    const w = f.match(new RegExp(`^${JA}(?:ainda )?(?:falta|faltam|faltou|devo)(?: ainda)?(?: pagar)? ${VALOR}$`))?.[1];
    if (x && (w && era ? igual(parseValor(w), r2(parseValor(era)! - x.valor!)) : RESP_PARTE.test(f))) return x;
  }
  const n = f && f.match(DELA), nome = n && (n[1] ?? n[2]);
  for (const m of nome ? [...conversa].reverse() : []) for (const b of (m.de === "banqueiro" && m.cartoes?.botoes) || []) {
    const x = FOI_SO.test(limpo(b.texto)) ? lerBotaoDaParte(b.texto, d, hoje) : null;
    if (x && limpo(x.descricao) === nome) return x;
  }
  return null;
}

/**
 * "Foi só uma parte": a conta que ficou paga por `v`, um pouco menos que o valor dela, volta a ficar em aberto com o resto, e o que saiu fica
 * marcado como uma parte, no dia em que ela pagou. Não soma de novo, nem no saldo do banco. Null: ela não está paga assim.
 */
export function voltaAParte(d: Doc, conta: { rec: Recurring } | { bill: Bill }, mes: string, v: number, cat: string, origem: Bill["origem"]): { undo: UndoOp[]; resta: number } | null {
  const undo: UndoOp[] = [], r = "rec" in conta ? d.recurring.find((x) => x.id === conta.rec.id) : undefined, b = "bill" in conta ? d.bills.find((x) => x.id === conta.bill.id) : undefined;
  // a semana que ficou por um pouco menos
  const semana = r?.semana != null ? pagasNaSemana(d.bills, r.id, mes).findLast((x) => x.pago && igual(x.valor, v) && x.daSemana!.vezes === 1 && !x.daSemana!.falta) : undefined, cada = r ? valorNoMes(r, mes) : 0;
  if (semana) return v < cada - 0.004 ? { undo: ops.updateBill(d, semana.id, { daSemana: { ...semana.daSemana!, falta: r2(cada - v) } }), resta: r2(cada - v) } : null;
  const linha = r && d.recurringPaid.find((p) => p.recurringId === r.id && p.month === mes && p.pago);
  const quando = d.actions.findLast((a) => !a.undone && a.undo?.some((u) => (r ? u.op === "setRecurringPaid" && u.recurringId === r.id && u.month === mes && !u.pago : u.op === "restoreBill" && u.row.id === b?.id && !u.row.pago)));
  const antes = quando?.undo?.flatMap((u) => (u.op === "restoreRecurring" && u.row.id === r?.id ? [valorNoMes(u.row, mes)] : u.op === "restoreBill" && u.row.id === b?.id && !u.row.pago ? [u.row.valor] : []))[0];
  const era = b ? antes : r?.semana != null ? cada : antes ?? (r && valorNoMes({ ...r, valoresMes: undefined }, mes)), resta = r2((era ?? 0) - v);
  if ((r ? !linha : !b?.pago) || resta < 0.005) return null;
  const depois = r ? linha!.depois : b!.pagoDepois, em = (r ? linha!.paidAt : quando?.createdAt) ?? new Date().toISOString(), ref = r ? `rec:${r.id}:${mes}` : `bill:${b!.id}`, dia = diaLocal(em);
  if (r) {
    undo.push({ op: "restoreRecurring", row: { ...r, ...(r.valoresMes ? { valoresMes: { ...r.valoresMes } } : {}) } }, ...ops.setRecurringPaid(d, r.id, mes, false));
    if (r.semana == null) r.valoresMes = { ...r.valoresMes, [mes]: resta };
  } else {
    // a prevista paga antes do dia volta para o dia dela, como era
    const { previstoValor, previsto, dia: seuDia } = quando!.undo!.flatMap((u) => (u.op === "restoreBill" && u.row.id === b!.id ? [u.row] : []))[0];
    undo.push(...ops.updateBill(d, b!.id, { pago: false, valor: resta, previstoValor, previsto, dia: seuDia }));
  }
  const novo = ops.addBill(d, { month: mes, conta: r?.conta ?? b!.conta, valor: v, dia: monthKeyOf(dia) === mes ? Number(dia.slice(8)) : r?.dia ?? b?.dia ?? null, pago: true, tipo: b?.tipo ?? "Fixa", origem, previsto: true, categoria: cat, ...(r?.semana != null ? { daSemana: { rec: r.id, vezes: 1, falta: resta } } : {}) });
  undo.push(...novo);
  // é o mesmo dinheiro de antes: o dia, a hora e o que o último saldo do banco já sabia dele vão junto
  const id = novo.find((u) => u.op === "deleteBill")!.id, x = d.bills.find((y) => y.id === id)!, conf = d.saldos.at(-1), sabia = conf?.jaSem?.[ref];
  x.createdAt = em;
  parteSaiu(d, id, dia, em);
  if (depois) x.pagoDepois = true; else delete x.pagoDepois;
  if (conf && sabia != null) { const { [ref]: _, ...outras } = conf.jaSem!; conf.jaSem = { ...outras, [`bill:${id}`]: sabia }; undo.push({ op: "voltaNoSaldo", em: conf.em, jaSem: { [ref]: sabia } }); }
  return { undo, resta };
}

/** O botão tocado de novo, ou o outro da mesma pergunta: o que já foi marcado, dito, e nada muda. `daVez`: a parte marcada, se a conta está em aberto. */
export function jaMarcado(it: Pagar, conta: string, mes: string, hoje: string, x: { paga: number } | { parte: number; falta: number }, ultima: boolean): string {
  const de = mes === monthKeyOf(hoje) ? "" : ` de ${nomeDoMes(mes)}`, troca = (t: string) => (ultima ? ` ${t}, mande *desfazer* e toque de novo.` : "");
  if ("paga" in x) return `*${conta}*${de} já está paga, com *${money(x.paga)}*. Não mudei nada.${it.parte === true && !it.mais ? troca("Se foi só uma parte") : ""}`;
  return `*${money(x.parte)}* de *${conta}*${de} já está marcado aqui, e faltam *${money(x.falta)}*. Não marquei de novo.${it.parte === false ? troca(`Se a conta ficou em ${money(it.valor!)}`) : ""}`;
}
