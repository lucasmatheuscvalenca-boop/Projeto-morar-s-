// Lê as perguntas do coordenador do mês na conversa (app e WhatsApp), sem o Claude: meta com prazo, sair das
// dívidas, dinheiro extra, reserva, "posso comprar?", e as dívidas que a pessoa conta ("empréstimo 4.000 a 3% ao
// mês") ou quita. Sem nada de servidor; testado em tests/coordenador.test.ts.
import { nomeDaCompra } from "./frasesDoDia";
import { addMonths, monthKeyOf } from "./dates";
import { jurosDaFrase, lerPerguntaConsultor, parcelaComJuros } from "./consultorPedido";
import { money, parseValor } from "./money";
import { pedePix } from "./naoFaz";
import { numerosDaPergunta } from "./parser";
import { capitalize, fold, semInternetes } from "./text";

export type PedidoCoord =
  | { tipo: "meta"; nome: string; alvo: number; prazo: string | null }
  | { tipo: "dividas" }
  | { tipo: "extra"; valor: number | null; origem: string }
  | { tipo: "reserva" }
  | { tipo: "comprar"; preco: number; descricao: string; vezes: number | null; /** "e parcelado?", sem dizer em quantas */ parcelado?: true; /** "e à vista?" */ soVista?: true; /** já respondeu se tem desconto à vista: não pergunta de novo */ doDesconto?: true; /** até que dia vale o desconto, se ela disse */ prazo?: string; /** "em até 12x": o máximo da loja, e não o número dela */ ate?: number; /** o preço sem o desconto do Pix */ cheio?: number; mensal?: true; /** "tenho 1.000 guardado": o que ela já separou */ jaTem?: number; /** o preço à vista da coisa, quando o valor é da parcela ("carro de 35 mil em 48x de 1.100") */ custa?: number; /** a loja deu os dois preços: este é o parcelado, mais caro */ oferta?: { n: number; parcela: number }; /** disse os juros e não disse as vezes: falta perguntar em quantas */ juros?: number }
  | { tipo: "anotarDivida"; nome: string; saldo: number; juros: number; parcela: number | null }
  | { tipo: "quitarDivida"; nome: string | null }
  /** "paguei 500 da dívida do cartão": o saldo desce, e os 500 saíram do bolso */
  | { tipo: "abaterDivida"; nome: string | null; valor: number; /** "400 a mais": não é a parcela */ aMais?: true }
  /** "agora devo só 2.000 no cartão" */
  | { tipo: "saldoDivida"; nome: string | null; saldo: number };

const NUM = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?`;
const valorDe = (n: string, mil?: string) => {
  const v = parseValor(n.replace(/\s/g, ""));
  return v == null ? null : mil ? v * 1000 : v;
};
const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES_RE = MESES.join("|");

/** Contas que se pagam, não coisas que se compram. */
const CONTA_DE_PAGAR = String.raw`(?:faturas?|cartao|cartoes|luz|energia|agua|gas|internet|aluguel|condominio|contas?|boletos?|ipva|iptu|escola|faculdade|creche|parcelas?|prestac\w+|impostos?|multas?|seguro|mensalidades?|telefone|carne)`;
/**
 * Tem valor e jeito de pergunta, mas não é "posso comprar X?": emprestar, vender o carro, onde deixar o dinheiro, pagar a
 * fatura, quanto dá por dia. Quem lê melhor responde; aqui, a conta de compra sairia fora de contexto.
 */
const OUTRO_ASSUNTO = [
  /\b(?:emprest\w*|ofereceu|ofereceram|oferecendo|oferta|proposta|pediu|pediram|vendo|vender|venderia|vendi|parad[oa]s?|poupanca|cdb|cdi|tesouro|renda fixa|cripto\w*|bitcoin|acoes|invest\w*|aplic(?:o|ar|ando)|rende|render|guard(?:o|ar|asse)|junt(?:o|ar)|poupar|economizar)\b/,
  /\b(?:viver|vivo|sobreviver|passar o mes|passar a semana) com\b|\b(?:por|ao|cada) (?:dia|semana)\b|\bate o (?:fim|final)\b|\bsobra(?:r|ria|va)?\b|\blimite\b|\ba mais\b|\b(?:e|ta|esta|muito|achei|acha) (?:muito )?(?:car[oa]|barat[oa])\b|\bcobr(?:ou|aram|ando|a)\b/,
  /\bo que (?:que )?(?:eu |da pra |posso )?(?:compr|faco|fazer)\w*|\bchefe\b|\bpatr(?:ao|oa)\b|\baumento\b|\balcool\b|\betanol\b|\bsenha\b|\bde entrada\b|\besper(?:o|ar|asse)\b/,
  /\bvale a pena\b(?! (?:eu )?(?:comprar|pegar|levar|trocar|parcelar))/,
  /\b(?:divida|dividas|devendo|devo|agiota)\b/,
  // "e se eu receber 2 mil?", "posso apostar 100?", "e se eu usar o 13º?"
  /\be se (?:eu )?(?:receb\w*|ganhar|entrar|cair|vier)\b|\b(?:apost\w*|tigrinho|cassino|roleta|raspadinha|jogo do bicho)\b|\busar o 13\b/,
  new RegExp(String.raw`\b(?:pagar|pago|quitar|adiantar)\s+(?:(?:a|o|as|os|minha|meu|minhas|meus|essa|esse|toda|todas|todo|logo|ja|a vista)\s+){1,2}(?:[a-z]+\s+){0,1}?${CONTA_DE_PAGAR}\b`),
];
/** Dois preços na mesma pergunta ("a de 900 ou a de 1.200?"): é uma escolha, não uma compra. */
function doisPrecos(f: string): boolean {
  const vs = new Set<number>();
  for (const m of f.matchAll(new RegExp(String.raw`(?<![a-z\d.,])(?:r\$\s*)?${NUM}(?!\s*(?:x\b|vezes|parcelas|prestac|%|por cento|polegadas|pol\b|litros|btus?|gb|kg|meses|anos?)|[a-z])`, "g"))) {
    const v = valorDe(m[1], m[2]);
    if (v != null && v >= 100 && !/\b(?:em|\d{1,2}\s*(?:x|vezes|parcelas) de|parcelas? de|prestac\w+ de)\s*(?:r\$\s*)?$/.test(f.slice(0, m.index))) vs.add(v);
  }
  return vs.size >= 2;
}
/** Tem cara de compra, mas fala de outra coisa? (texto já dobrado) */
export const naoECompra = (f: string): boolean => OUTRO_ASSUNTO.some((re) => re.test(f)) || doisPrecos(f);

/**
 * "moto por 400 de parcela em 36 vezes", "um curso, 350 todo mês": o valor é de todo mês, não o preço. Com as vezes, quando a
 * pessoa disse ("por 48 meses"). null: o valor é o preço da coisa.
 */
export function porMesDito(f: string): { valor: number | null; vezes: number | null } | null {
  const vz = f.match(/\b(?:em|por|durante)\s+(?:ate\s+)?(\d{1,3})\s*(?:x\b|vezes|parcelas|prestac\w+|meses)/) ?? f.match(/\b(\d{1,3})\s*(?:x\b|vezes|parcelas|prestac\w+)/);
  const vezes = vz && Number(vz[1]) >= 2 && Number(vz[1]) <= 420 ? Number(vz[1]) : null;
  const deParcela = f.match(new RegExp(String.raw`\b(?:parcelas?|prestac\w+|mensalidades?)\s+(?:de|por|a|fica(?:m)? em|e de|sai(?:a|u|em)? (?:por|a))\s*(?:uns\s+|umas\s+)?(?:r\$\s*)?${NUM}`)) ?? f.match(new RegExp(String.raw`(?:r\$\s*)?${NUM}\s*(?:reais\s*)?(?:de|a|por)\s+(?:parcela|prestacao|mensalidade)\b`));
  if (deParcela) return { valor: valorDe(deParcela[1], deParcela[2]), vezes };
  // "60x de 900": financiamento. "10x de 300" é a compra de loja, com o preço certo pela soma
  const longo = f.match(new RegExp(String.raw`\b(\d{2,3})\s*(?:x|vezes|parcelas|prestac\w+)\s*de\s*(?:r\$\s*)?${NUM}`));
  if (longo && (Number(longo[1]) > 24 || (Number(longo[1]) >= 13 && /\b(?:financi\w+|carro|moto|casa|apartamento|ape|terreno)\b/.test(f)))) return { valor: valorDe(longo[2], longo[3]), vezes: Number(longo[1]) };
  if (/\b(?:por mes|ao mes|todo mes|cada mes|todos os meses|mensa(?:l|is|lmente)|\/mes)\b/.test(f) || /\b(?:mensalidade|aluguel|assinatura)\s+(?:de|d[ao]|por|a|que|com)\b/.test(f)) return { valor: null, vezes };
  // "posso assinar o spotify de 23,90?", "consigo pagar uma academia de 120?": é conta de todo mês
  if (!vezes && !/\b(?:a vista|avista|ano|anual|por ano|material|roupa)\b/.test(f) && /\bassinar\b|\b(?:uma|a|de|o|um)\s+(?:academia|plano de (?:saude|celular|internet)|spotify|netflix|streaming|disney|hbo|max|prime|personal|pilates)\b/.test(f)) return { valor: null, vezes: null };
  return null;
}

/** O pedaço como a pessoa escreveu (com acento e maiúsculas): o texto dobrado tem o mesmo tamanho do original. */
function doOriginal(orig: string, pedaco: string): string {
  const i = fold(orig).indexOf(pedaco);
  return i >= 0 ? orig.slice(i, i + pedaco.length) : pedaco;
}

/** "julho", "julho de 2028", "o fim do ano", "6 meses", "dezembro do ano que vem": o mês final (AAAA-MM). */
export function lerPrazo(f: string, hoje: string): string | null {
  const atual = monthKeyOf(hoje);
  const m = f.match(new RegExp(String.raw`\b(?:ate|para|pra|em|no fim de|no final de|ate o fim de|ate o final de)\s+(?:o\s+)?(?:fim\s+de\s+|final\s+de\s+)?(${MES_RE})(?:\s+(?:de\s+)?(\d{4})|\s+(do ano que vem|que vem))?\b`));
  if (m) {
    const n = MESES.indexOf(m[1]) + 1;
    if (m[2]) return `${m[2]}-${String(n).padStart(2, "0")}`;
    // o próximo mês com esse nome (o deste ano, se ainda vem; senão, o do ano que vem)
    for (let k = 1; k <= 12; k++) {
      const key = addMonths(atual, k);
      if (Number(key.slice(5, 7)) === n) return m[3] === "do ano que vem" && key.slice(0, 4) === atual.slice(0, 4) ? addMonths(key, 12) : key;
    }
  }
  const em = f.match(/\b(?:em|daqui a|dentro de|nos proximos|ate)\s+(\d{1,2})\s+(meses|anos?)\b/);
  if (em) {
    const n = Number(em[1]) * (em[2].startsWith("ano") ? 12 : 1);
    return n >= 1 && n <= 60 ? addMonths(atual, n) : null;
  }
  const um = f.match(/\b(?:em|daqui a|dentro de)\s+(um|1)\s+ano\b/);
  if (um) return addMonths(atual, 12);
  if (/\b(?:ate|para|pra) o (?:fim|final) do ano que vem\b/.test(f)) return `${Number(atual.slice(0, 4)) + 1}-12`;
  if (/\b(?:ate|para|pra) o (?:fim|final) do ano\b/.test(f)) return monthKeyOf(hoje).slice(5, 7) === "12" ? `${Number(atual.slice(0, 4)) + 1}-12` : `${atual.slice(0, 4)}-12`;
  const ano = f.match(/\b(?:ate|para|pra|em)\s+(20\d{2})\b/);
  if (ano && Number(ano[1]) > Number(atual.slice(0, 4))) return `${ano[1]}-12`;
  return null;
}

/** O nome da meta: "para a viagem", "pra trocar de carro" (sem o prazo). */
function nomeDaMeta(f: string): string {
  const semPrazo = f
    .replace(new RegExp(String.raw`\b(?:ate|em|no fim de|no final de)\s+(?:o\s+)?(?:fim\s+de\s+|final\s+de\s+)?(?:${MES_RE})(?:\s+(?:de\s+)?\d{4}|\s+do ano que vem|\s+que vem)?\b`, "g"), " ")
    .replace(new RegExp(String.raw`\b(?:para|pra)\s+(?:${MES_RE})(?:\s+(?:de\s+)?\d{4})?\b`, "g"), " ")
    .replace(/\b(?:em|daqui a|dentro de|nos proximos|ate)\s+\d{1,2}\s+(?:meses|anos?)\b/g, " ")
    .replace(/\b(?:ate|para|pra) o (?:fim|final) do ano(?: que vem)?\b/g, " ");
  const m = semPrazo.match(/\b(?:para|pra|pro|na|no)\s+(?:a\s+|o\s+|minha\s+|meu\s+|uma\s+|um\s+)?([a-z0-9][a-z0-9 ]{1,30}?)\s*(?:[?.!,]|$)/);
  if (!m) return "Minha meta";
  const nome = m[1].replace(/\b(?:ate|em|de|do|da|e|que|eu|consigo|da pra|da para)$/, "").trim();
  if (!nome || /^(?:isso|ela|ele|guardar|juntar|mim|mes|o mes)$/.test(nome) || /^\d/.test(nome)) return "Minha meta";
  return capitalize(nome.split(" ").slice(0, 3).join(" "));
}

const ORIGENS: [RegExp, string][] = [
  [/\b(?:decimo terceiro|decimo|13o salario|13 salario|13º salario|13º|13o)\b|\b13\s*(?:º|o)(?=\s|$|[?.,!])/, "décimo terceiro"],
  [/\b(?:plr|ppr|participacao nos lucros)\b/, "PLR"],
  [/\b(?:restituicao|restituicao do ir|restituicao do imposto)\b/, "restituição"],
  [/\b(?:bonus|bonificacao|premio)\b/, "bônus"],
  [/\b(?:ferias)\b/, "férias"],
  [/\b(?:rescisao|acerto)\b/, "rescisão"],
  [/\b(?:heranca)\b/, "herança"],
  [/\b(?:dinheiro extra|grana extra|um extra|uma grana|um dinheiro)\b/, "dinheiro extra"],
];

const QUESTAO_EXTRA = /\?|\b(?:o que (?:eu )?(?:faco|fazer)|quito|quitar|guardo|guardar|onde (?:eu )?(?:uso|usar|ponho|por|coloco|colocar|aplico)|melhor (?:quitar|guardar|pagar|usar)|vale (?:a pena )?(?:quitar|guardar|pagar)|devo (?:quitar|guardar|pagar|usar)|como (?:uso|usar|aproveito|aproveitar))\b/;

const A_MAIS = String.raw`(?:a mais|extras?|por fora)`;
const NA_DATA = new RegExp(String.raw`,?\s+(?:n?o |em )?(?:dia \d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?| de (?:${MES_RE}))?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)$`);
const NO_CARTAO = /,?\s+(?:n[oa]|com o|pelo)\s+(?:meu\s+)?((?:cart[aã]o(?:\s+de\s+cr[eé]dito)?|cr[eé]dito)\b)/i;
/** "… no cartão", "… no crédito do Inter". "No crédito pessoal", de quem deve no *Crédito pessoal*, é o nome da dívida. */
const pagoNoCartao = (texto: string, nomes: readonly string[]): RegExpMatchArray | null => {
  const m = texto.match(NO_CARTAO), resto = m && fold(texto.slice(m.index! + m[0].length - m[1].length));
  return m && !nomes.some((n) => resto!.startsWith(fold(n).trim())) ? m : null;
};
const DATA_ANTES = /^(?:ontem|anteontem|(?:no )?dia \d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?)?|(?:n[ao] )?(?:segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(?:-feira)?),?\s+(?=(?:eu\s+)?(?:paguei|abati|amortizei)\s)/i;
/**
 * "paguei 500 do empréstimo", "devo só 1.200 no empréstimo", de quem já contou a dívida *Empréstimo*: é ela que desce, e não um
 * gasto solto. A do cartão fica de fora: "paguei 500 do cartão" costuma ser a fatura. "200 a mais no empréstimo" segue "a mais":
 * não é a parcela. Null: não fala de nenhuma dívida dela.
 */
export function daDividaDela(texto: string, nomes: readonly string[]): string | null {
  const m = texto.trim().replace(DATA_ANTES, "").match(new RegExp(String.raw`^((?:(?:eu|hoje|j[aá]|agora|consegui|s[oó]|ainda)\s+)*(?:paguei|abati|amortizei|devo|t[oô] devendo|estou devendo|faltam?)\s+(?:(?:s[oó]|agora|ainda|mais)\s+)*(?:r\$\s*)?${NUM}(?:\s*reais)?)(\s+${A_MAIS})?\s+(?:d[aoe]s?|n[ao]s?|para o|para a|pro|pra|ao?)\s+(?:meu\s+|minha\s+)?(.{3,40}?)(\s+${A_MAIS})?(?:\s+hoje)?[.!]?$`, "i"));
  // (no cartão, não sai do saldo: é uma compra na fatura, e a dívida desce com ela em commands.ts)
  if (!m || (/paguei|abati|amortizei/i.test(m[1]) && pagoNoCartao(texto, nomes))) return null;
  // "… do empréstimo dia 20/12": a data não é do nome. "Empréstimo 2", o nome inteiro, continua sendo dele
  const cru = fold(m[5]).trim(), exata = nomes.find((n) => fold(n).trim() === cru), dito = exata ? cru : cru.replace(NA_DATA, "");
  const nome = /\b(?:cartao|fatura|divida)/.test(dito) ? undefined : exata ?? nomes.find((n) => fold(n) === dito || fold(n).split(" ").includes(dito) || dito.includes(fold(n)));
  // "… do empréstimo e gastei 30 no mercado" é mais que a dívida
  if (!nome || (/\d/.test(dito) && fold(nome).trim() !== dito)) return null;
  return `${m[1]}${m[4] || m[6] ? " a mais" : ""} da dívida do ${nome}`;
}

/** Onde uma parte da mensagem acaba e outra começa. */
const PARTE = /[,;]\s+|\n+|\s+e\s+(?=(?:(?:eu|hoje|j[aá])\s+)*(?:gastei|paguei|comprei|recebi|guardei|abati|amortizei)\s|(?:r\$\s*)?\d[\d.,]*\s+(?:n[ao]|em|com)\s)/i;
export interface PagouDaDivida { /** com as palavras dela */ parte: string; /** do jeito que o app lê */ frase: string; nome: string; valor: number; aMais: boolean; /** o que mais ela contou, uma coisa por linha */ resto: string }
/**
 * O pagamento da dívida dentro da mensagem: em "paguei 200 a mais no empréstimo e gastei 30 no mercado" são duas partes, e o
 * mercado é lido sozinho. "A mais" vem na frente: não é a parcela. Null: não pagou nenhuma dívida dela.
 */
export function pagouDaDivida(texto: string, nomes: readonly string[], hoje: string): PagouDaDivida | null {
  const partes = texto.split(PARTE).map((x) => x.trim()).filter(Boolean);
  const pagou = partes.flatMap((parte, k): PagouDaDivida[] => {
    const frase = daDividaDela(parte, nomes) ?? parte, p = lerPedidoCoordenador(frase, hoje), nome = p?.tipo === "abaterDivida" && (p.nome ?? (nomes.length === 1 ? nomes[0] : null));
    if (!nome || p?.tipo !== "abaterDivida") return [];
    return [{ parte, frase, nome, valor: p.valor, aMais: Boolean(p.aMais), resto: partes.filter((x, n) => n !== k && /\d|\b(?:paguei|quitei)\b/i.test(x)).join("\n") }];
  });
  return pagou.find((x) => x.aMais) ?? pagou[0] ?? null;
}

/** "paguei 500 da tia ontem no cartão Inter em 2x": o mesmo pagamento, no cartão. `cartoes`: os nomes dos dela. Null: não é de nenhuma dívida, ou é mais que isso. */
export function pagouNoCartao(texto: string, nomes: readonly string[], cartoes: readonly string[], hoje: string): { nome: string; valor: number } | null {
  const m = texto.length <= 120 ? pagoNoCartao(texto, nomes) : null;
  if (!m) return null;
  const depois = texto.slice(m.index! + m[0].length).replace(/^\s+(?:d[oea]\s+)?/, " "), cartao = cartoes.find((n) => fold(depois).trim().startsWith(fold(n).trim()));
  const frase = `${texto.slice(0, m.index)}${cartao ? depois.trimStart().slice(cartao.trim().length) : depois}`.replace(/,?\s+em\s+\d{1,2}\s*(?:x|vezes)\b(?:\s+sem\s+juros)?/i, "").replace(/\s+(?:ontem|anteontem|hoje)\b/i, "").trim().replace(/^passei\b/i, "paguei");
  const p = pagouDaDivida(frase, nomes, hoje);
  if (!p || p.aMais || p.resto) return null;
  // "paguei 500 do presente da tia" não é a dívida da tia: o que vem depois do valor é só o nome dela
  const dito = fold(frase).match(/\d[\d.,]*(?: ?mil)?(?: reais)? (?:d[aoe]s?|n[ao]s?|para o|para a|pro|pra|ao?) (?:minha |meu )?(?:divida (?:d[aoe]s? |com [ao] )?(?:minha |meu )?)?(.+?)[.!]*$/)?.[1], nome = nomes.find((n) => dito && (fold(n).trim() === dito || fold(n).split(" ").includes(dito)));
  return nome ? { nome, valor: p.valor } : null;
}

/** "quanto falta do empréstimo?", "quanto ainda devo?", de quem já contou a dívida: o que falta dela. Null: é outra coisa. */
export function quantoFalta(texto: string, dividas: readonly { nome: string; saldo: number; comeco?: number }[]): string | null {
  const f = fold(texto).replace(/[?!.\s]+$/, "").replace(/\s+/g, " ").trim();
  if (!dividas.length || f.length > 80) return null;
  const m = f.match(/^(?:(?:e|entao|oi|me diz|sabe) )*quanto (?:e que )?(?:eu )?(?:ainda )?(?:falta|resta|devo|to devendo|estou devendo)(?: (?:ainda|eu|pra mim))*(?: (?:pagar|quitar|pra pagar|para pagar|pra quitar|para quitar|acabar))?(?: (?:d[aoe]s?|n[ao]s?|pr[ao]|para [ao]) (?:meu |minha |meus |minhas )?(.{3,40}))?(?: (?:ainda|hoje|agora))?$/);
  if (!m) return null;
  const linha = (d: { nome: string; saldo: number; comeco?: number }) => `${money(d.saldo)}${d.comeco && d.comeco > d.saldo + 0.5 ? ` de ${money(d.comeco)}` : ""}`;
  const dito = (m[1] ?? "").replace(/^dividas?(?: (?:d[aoe]s?|n[ao]s?|com [oa]?) ?)?/, "").trim();
  if (dito) {
    if (/\b(?:cartao|fatura)\b/.test(dito)) return null;
    const d = dividas.find((x) => fold(x.nome) === dito) ?? dividas.find((x) => fold(x.nome).split(" ").includes(dito) || dito.includes(fold(x.nome)));
    return d ? `Faltam *${linha(d)}* · ${d.nome}` : null;
  }
  // "quanto falta?", sem dizer de quê, pode ser do mês
  if (!m[1] && !/devo|devendo/.test(f)) return null;
  if (dividas.length === 1) return `Faltam *${linha(dividas[0])}* · ${dividas[0].nome}`;
  return `*O que você ainda deve*\n${dividas.map((d) => `• ${d.nome}: ${linha(d)}`).join("\n")}\nTotal: *${money(dividas.reduce((a, d) => a + d.saldo, 0))}*`;
}

/** A mensagem é uma pergunta do coordenador (ou uma dívida contada)? O pedido, ou null. */
export function lerPedidoCoordenador(texto: string, hoje: string): PedidoCoord | null {
  const orig = texto.replace(/\s+/g, " ").trim();
  const f = fold(orig);
  if (!f || f.length > 220 || pedePix(texto)) return null;
  const nomeBonito = (pedaco: string) => capitalize(doOriginal(orig, pedaco.trim()).trim());

  // "quitei a dívida do empréstimo", "apaga a dívida do cheque especial"
  const q = f.match(/^(?:ja\s+)?(?:quitei|paguei toda|paguei tudo d[ao]|terminei de pagar|acabei de pagar|apaga|apague|apagar|tira|tire|tirar|remove|remover)\s+(?:a\s+|minha\s+)?divida(?:\s+(?:d[aoe]s?|no|na|com o|com a)\s+(.{2,40}?))?[.!]?$/);
  if (q) return { tipo: "quitarDivida", nome: q[1] ? nomeBonito(q[1]) : null };

  // "paguei 500 da dívida do cartão", "abati 300 da dívida"
  const ab = f.match(new RegExp(String.raw`^(?:(?:eu|hoje|ja|consegui)\s+)*(?:paguei|pagar|abati|abater|amortizei|dei)\s+(?:r\$\s*)?${NUM}(?:\s*reais)?\s+(?:a mais\s+)?(?:d[ao]s?|n[ao]s?|para\s+a|pra)\s+(?:minhas?\s+)?dividas?(?:\s+(?:d[aoe]s?|no|na|com\s+[oa])\s+(.{2,40}?))?(?:\s+hoje)?[.!]?$`));
  // ("… da dívida da tia no cartão" não saiu do saldo: é uma compra na fatura, e a dívida desce com ela em commands.ts)
  if (ab && !NO_CARTAO.test(` ${(ab[3] ?? "").replace(/^(?:cartao|credito)\b/, "")}`)) { const v = valorDe(ab[1], ab[2]); if (v && v >= 1) return { tipo: "abaterDivida", nome: ab[3] ? nomeBonito(ab[3]) : null, valor: v, ...(/ a mais d/.test(f) ? { aMais: true as const } : {}) }; }
  // "empréstimo 4.000 a 3% ao mês", "fatura parcelada de 1.800 com juros de 9% ao mês, parcela 300", "devo 2 mil no cheque especial a 8% ao mês"
  const juros = String.raw`(?:(?:a|com|com juros de|juros de|de juros de|a juros de|com taxa de|taxa de|juros)\s+)?(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:%|por cento)\s*(ao mes|a\.?\s?m\.?|por mes|mensais|mensal|ao ano|a\.?\s?a\.?|por ano|anual)`;
  const parcela = String.raw`(?:\s*(?:,|;|e)?\s*(?:parcela|parcelas|prestacao|prestacoes|pago|pagando)\s*(?:de\s*)?(?:r\$\s*)?${NUM}(?:\s*(?:por mes|ao mes|mensal|mensais))?)?`;
  const fim = String.raw`[.!]?$`;
  const d1 = f.match(new RegExp(String.raw`^(?:(?:tenho|anota|anote|anotar|minha|meu)\s+)?(?:(?:uma|um)\s+)?(?:divida\s+(?:d[aoe]s?\s+|no\s+|na\s+|com o\s+|com a\s+)?)?([a-z][a-z ]{1,38}?)\s+(?:de\s+)?(?:r\$\s*)?${NUM}\s*(?:reais\s*)?,?\s*${juros}${parcela}${fim}`));
  const d2 = d1 ? null : f.match(new RegExp(String.raw`^(?:eu\s+)?devo\s+(?:r\$\s*)?${NUM}\s*(?:reais\s*)?(?:no|na|ao|a|em|pro|pra|de|do|da)\s+([a-z][a-z ]{1,38}?)\s*,?\s*${juros}${parcela}${fim}`));
  if (d1 || d2) {
    const nomeBruto = d1 ? d1[1] : d2![3];
    const v = d1 ? valorDe(d1[2], d1[3]) : valorDe(d2![1], d2![2]);
    const taxa = Number((d1 ? d1[4] : d2![4]).replace(",", ".")) / 100;
    const anual = /ano|a\.?\s?a/.test(d1 ? d1[5] : d2![5]);
    const pv = d1 ? (d1[6] ? valorDe(d1[6], d1[7]) : null) : d2![6] ? valorDe(d2![6], d2![7]) : null;
    const nome = nomeBruto.replace(/^(?:o|a|meu|minha|um|uma)\s+/, "").trim();
    if (v && v >= 10 && taxa > 0 && taxa <= (anual ? 10 : 0.5) && nome.length >= 2 && !/^(?:gastei|paguei|comprei|recebi|guardei|ganhei)\b/.test(nome)) {
      const mensal = anual ? Math.pow(1 + taxa, 1 / 12) - 1 : taxa;
      return { tipo: "anotarDivida", nome: nomeBonito(nome).slice(0, 40), saldo: v, juros: Math.round(mensal * 100000) / 100000, parcela: pv && pv > 0 ? pv : null };
    }
  }

  // "agora devo só 2.000 no cartão", "a dívida do cartão caiu para 2.000", "faltam 1.200 da dívida"
  const sd = f.match(new RegExp(String.raw`^(?:(?:agora|ja|eu|hoje|entao|so|ainda)\s+)*(?:devo|(?:estou|to|tou)\s+devendo|faltam?)\s+(?:(?:so|agora|ainda|mais|uns)\s+)*(?:r\$\s*)?${NUM}(?:\s*reais)?\s+(?:d[aoe]s?|n[ao]s?|para|pra|ao?)\s+(.{2,40}?)[.!]?$`))
    ?? null;
  const sd2 = sd ? null : f.match(new RegExp(String.raw`^(?:(?:agora|a|minha)\s+)*divida\s+(?:d[aoe]s?|no|na|com\s+[oa])\s+([a-z][a-z ]{1,38}?)\s+(?:agora\s+)?(?:(?:caiu|baixou|desceu|foi|esta|ta|e|ficou)\s+)+(?:agora\s+)?(?:para|pra|em|de|por)?\s*(?:r\$\s*)?${NUM}(?:\s*reais)?[.!]?$`));
  if ((sd || sd2) && !/%|por cento/.test(f)) {
    const v = sd ? valorDe(sd[1], sd[2]) : valorDe(sd2![2], sd2![3]);
    const nome = (sd ? sd[3] : sd2![1]).replace(/^(?:a |minha )?dividas?(?: (?:d[aoe]s?|no|na|com [oa]) )?/, "").trim();
    if (v && v >= 1) return { tipo: "saldoDivida", nome: nome ? nomeBonito(nome) : null, saldo: v };
  }

  // "como saio das dívidas?", "minhas dívidas", "qual dívida pago primeiro?"
  if (
    /^(?:minhas dividas|dividas|ver (?:minhas )?dividas|como estao (?:as )?minhas dividas|sair das dividas)\??$/.test(f)
    || /\b(?:sair|saio|sai|livrar|livro|quitar|quito|pagar|pago|organizar|organizo|acabar com|acabo com)\b.{0,24}\b(?:dividas|endividamento)\b/.test(f)
    || /\bqual (?:divida|conta) (?:eu )?(?:pago|quito|pagar|quitar)\b.*\b(?:primeiro|antes)\b/.test(f)
    || (!/\d/.test(f) && /\b(?:sair|saio|sai|saindo) do vermelho\b/.test(f))
    || /\b(?:estou|to|tou|ando) (?:muito )?(?:endividad[oa]|cheio de dividas|cheia de dividas)\b/.test(f)
  ) {
    if (!/^(?:paguei|quitei|gastei)\b/.test(f)) return { tipo: "dividas" };
  }

  // "vou receber 2.400 de décimo terceiro. quito a fatura ou guardo?"
  // sem dizer de onde vem: só com a pergunta no fim ("vou receber 500. quito a fatura ou guardo?"), senão é um ganho para anotar
  const semOrigem = /^(?:eu\s+)?(?:vou receber|vou ganhar|vai entrar|vai cair|recebi|ganhei|entrou|entraram|caiu|cairam)\b.*\d.*\b(?:quito|quitar|guardo|guardar|o que (?:eu )?(?:faco|fazer))\b.*\?$/.test(f);
  const origem = ORIGENS.find(([re]) => re.test(f)) ?? (semOrigem ? ORIGENS.find(([, nome]) => nome === "dinheiro extra") : undefined);
  // "espero o 13º pra comprar?": é sobre a compra, não sobre o que fazer com o dinheiro
  if (origem && QUESTAO_EXTRA.test(f) && !(/\besper(?:o|ar)\b/.test(f) && !/\d{3}/.test(f)) && !/^(?:quanto|qual)\b.*\b(?:recebo|vou receber|cai|vem)\b/.test(f)) {
    let valor: number | null = null;
    for (const m of f.matchAll(new RegExp(String.raw`(?:r\$\s*)?${NUM}`, "g"))) {
      const depois = f.slice((m.index ?? 0) + m[0].length);
      if (/^\s*(?:%|x\b|vezes|o\b|º|anos?)/.test(depois)) continue;
      const v = valorDe(m[1], m[2]);
      if (v && v >= 50 && (valor == null || v > valor)) valor = v;
    }
    return { tipo: "extra", valor, origem: origem[1] };
  }

  // "quanto tenho de reserva?", "minha reserva", "minha reserva está boa?"
  // ("posso pegar 200 da reserva?" quer saber se pode, e não como ela está)
  if (/\breserva\b/.test(f) && !/\b(?:pegar|usar|usando|tirar|tirando|mexer|sacar|gastar|comprar)\b/.test(f) && !/^(?:guardei|coloquei|botei|pus|tirei|usei|peguei|saquei|resgatei|transferi|depositei|mandei)\b/.test(f)) {
    if (/\?/.test(f) || /^(?:minha reserva|reserva|reserva de emergencia|minha reserva de emergencia|ver (?:a |minha )?reserva)$/.test(f) || /\b(?:quanto|como (?:esta|ta)|cobre|suficiente|ideal|preciso ter|devo ter)\b/.test(f)) return { tipo: "reserva" };
  }

  // "quero juntar 5 mil até julho", "meta de 3.000 para a viagem em 6 meses"
  const meta =
    f.match(new RegExp(String.raw`^(?:eu\s+)?(?:quero|queria|preciso|vou|pretendo|gostaria de|como (?:eu )?(?:faco para |faco pra |consigo )?|da pra |da para |consigo )\s*(?:juntar|guardar|economizar|poupar|separar|ter guardado|chegar a|chegar em)\s+(?:uns?\s+|umas?\s+)?(?:r\$\s*)?${NUM}`))
    ?? f.match(new RegExp(String.raw`^(?:(?:quero|queria|vou)\s+)?(?:criar\s+|fazer\s+|montar\s+|ter\s+)?(?:uma\s+)?meta\s+de\s+(?:r\$\s*)?${NUM}`));
  // "quero guardar 400 por mês" e "guardar 20%" são a meta de guardar do mês (outro caminho); "vou guardar 500", sem prazo, é guardar
  const prazo = lerPrazo(f, hoje);
  if (meta && !/%|por cento|\b(?:por|todo|ao|a cada|cada|esse|este|neste|nesse) mes\b|\bmensa(?:l|is)\b|\/mes/.test(f) && !(prazo == null && /^(?:eu\s+)?vou\s+guardar\b/.test(f))) {
    const alvo = valorDe(meta[1], meta[2]);
    if (alvo && alvo >= 50) {
      const nome = nomeDaMeta(f.slice(meta[0].length));
      return { tipo: "meta", nome: nome === "Minha meta" ? nome : nomeBonito(nome.toLowerCase()), alvo, prazo };
    }
  }

  // "posso comprar uma geladeira de 3.500?", "cabe um tênis de 300?", "quero comprar um celular de 2 mil"
  return lerCompra(orig, f);
}

const NAO_E_VONTADE = /\b(?:meta|juntar|guardar|economizar|poupar|emprestimo|saber|ver|anotar|apagar|mudar|corrigir|lembrete|relatorio|resumo|grafico|extrato)\b/;
const TEM_DIA = /\b(?:vou|preciso|tenho que|tenho de|amanha|hoje|ontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \d)/;
const VERBO_DE_COMPRA = /\b(?:compr(?:ar|o|asse)|gast(?:ar|o|asse)|peg(?:ar|o|asse)|lev(?:ar|o|asse)|troc(?:ar|o|asse)|financi(?:ar|o|asse)|parcel(?:ar|o|asse)|assin(?:ar|o|asse)|assum(?:ir|o|isse)|adquirir)\b/;

/** A pergunta de compra: o preço, o nome da coisa, as vezes, e se o valor é de todo mês. */
/** "com a reserva", "com o que guardei": de onde sai o dinheiro da compra (não é o nome dela). */
export const COM_A_RESERVA = /\s+(?:com|usando|tirando d)\s*(?:a |o |minha |meu )*(?:reserva|poupan[cç]a|caixinha|cofrinho|porquinho|cofre|dinheiro guardado|guardado|que (?:eu )?(?:tenho guardado|guardei|juntei))\b/i;
/** "tô vendo um casaco aqui de 780, posso comprar?": está olhando na loja. "Tô vendo minha bicicleta por 500" é de quem vende. */
const OLHANDO = /^((?:oi|ol[aá]|opa|ent[aã]o|olha|ei)[\s,!.]+)?(?:eu\s+)?(?:t[oô]|tou|estou|tava|estava)\s+(?:aqui\s+)?(?:(?:na|no|numa|num)\s+[a-zà-ú]+\s+)?(?:aqui\s+)?(?:e\s+)?(?:vendo|olhando)\s+(?=(?:um|uma|uns|umas|o|a|os|as|esse|essa|este|esta|aquele|aquela|aqui)\s)/i;
const DE_COMPRAR = /\b(?:comprar|levar|compro|levo)\b|\b(?:posso|consigo|cabe|rola)[\s?!.]*$/;
/** O nome sem o que aponta: "um casaco aqui" e "esse casaco" são "Casaco". */
export const nomeSemApontar = (nome: string): string => {
  const n = (nome ?? "").trim()
    // "oi casaco", "ei mochila", "então presente": o cumprimento não é o nome da compra
    .replace(/^(?:(?:oi+|ol[aá]|opa|ei|hey|e a[ií]|ent[aã]o|olha|bom dia|boa tarde|boa noite|banqueiro|cara|gente|amig[oa]|tipo|por favor|ser[aá]|quantas|quantos|quanto|qual|melhor|vou|quero|queria|preciso|quantidade|parcelas?|parcelamento|comprar)[\s,!.]+)+(?=\S)/i, "")
    // "TV número", "celular quantas", "TV bom": sobra da pergunta de quantas vezes
    .replace(/(?:\s+(?:quantas|quantos|quanto|n[uú]mero|melhor|bom|vezes|parcelas))+$/i, "")
    // "cadeira, à vista ou parcelado?": o jeito de pagar não é o nome
    .replace(/[\s,]+(?:de\s+|d[aeo]\s+)?(?:[aà] vista|avista|parcelad[oa]|parcelar|no pix)(?:\s+ou(?:\s+\S+)?)?$/i, "")
    // "celular de 1500, parcelo ou pago à vista?", "compensa parcelar ou dar tudo?"
    .replace(/[\s,]+(?:de\s+)?(?:parcelo|parcelar|parcela|divido|dividir|pago|pagar)(?:\s+(?:ou|tudo).*)?$/i, "").replace(/\s+(?:dar|pagar|compensa)$/i, "").replace(/[\s,]+(?:de|por)(?:[\s,]+(?:e|ou))?[\s,]*$/i, "")
    // "fogão bocas", "TV polegadas": sem o número, a medida não diz nada
    .replace(/^(\D+?)\s+(?:bocas|polegadas|litros|lugares|portas|gigas?|gb|quilos|kg|btus?|metros|pe[cç]as)$/i, "$1")
    .replace(/^(?:(?:um|uma|uns|umas|esse|essa|este|esta|aquele|aquela|desse|dessa)\s+)+(?=\S)/i, "").replace(/(?:\s+(?:aqui|ali|l[aá]|a[ií]|desse|dessa|deste|desta|esse|essa))+$/i, "");
  return capitalize(n);
};
/** "oi, tudo bem? … um casaco aqui, ele custa 350. Posso comprar?": o jeito de falar no áudio, virado numa frase só. */
const falaDaLoja = (t: string): string => t
  .replace(/^(?:(?:oi+|ol[aá]|opa|e a[ií]|ei|bom dia|boa tarde|boa noite|tudo bem|tudo bom|tudo certo|beleza|(?:meu )?banqueiro|como (?:voc[eê]|vc) (?:est[aá]|t[aá]))[\s,!.?]+)+(?=\S)/i, "")
  .replace(/\s*[,.;]?\s+(?:(?:e|que|mas)\s+)?(?:(?:el[ea]s?|isso|o pre[cç]o(?: del[ea])?|o valor(?: del[ea])?)\s+)?(?:custa|custam|(?:t[aá]|est[aá])\s+(?:custando|saindo|por)|sai|saem|saindo|[eé])\s+(?:por\s+)?(?:uns\s+|umas\s+)?(?=(?:r\$\s*)?\d)/i, " de ");
/** "no pix tem 10% de desconto", "com 5% à vista", "à vista sai por 1.800", "em até 12x": o que a loja oferece, dito junto da pergunta. */
const PCT_NO_PIX = /[\s,;.?]*(?<![a-zà-ú])(?:(?:e|mas|que|sendo que|só que|so que)\s+)?(?:(?:no pix|[aà] vista|avista)\s+)?(?:(?:ela|ele|a loja|eles|me)\s+)?(?:(?:tem|com|d[aá]|d[aã]o|deram|deu|faz|fazem|ganha|ganho|sai com|fica com|consigo|consegui)\s+)?(?:um\s+)?(?:desconto\s+de\s+)?(\d{1,2})\s*(?:%|por cento)(?:\s+de\s+desconto)?(?:\s+(?:no pix|[aà] vista|avista|pagando [aà] vista|se (?:eu )?pagar (?:no pix|[aà] vista)))?/i;
const VALOR_NO_PIX = /[\s,;.?]*(?<![a-zà-ú])(?:(?:e|mas|ou|que|sendo que)\s+)?(?:no pix|[aà] vista|avista)\s+(?:(?:ela|ele)\s+)?(?:sai|fica|custa|[eé]|t[aá]|est[aá]|cai)\s+(?:por|pra|para|a)?\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(\s*(?:mil|k)\b)?(?:\s*reais)?/i;
const ATE_VEZES = /[\s,;.]*\b(?:(?:e|ou|mas)\s+)?(?:(?:d[aá] (?:pra|para) )?(?:parcelar|dividir|parcela|parcelam|divide|dividem|fazem|faz)\s+)?(?:em\s+)?at[eé]\s+(\d{1,2})\s*(?:x\b|vezes|parcelas)(?:\s+sem juros)?/i;
function lerCompra(origem: string, dobrado: string): PedidoCoord | null {
  const vezesDaLoja = origem.length <= 200 && !/\b(?:juros de|com juros)\b/.test(dobrado) ? origem.match(ATE_VEZES) : null;
  const semVezes = vezesDaLoja ? origem.replace(vezesDaLoja[0], " ") : origem;
  const pct = origem.length <= 200 && /\b(?:desconto|pix|a vista|avista)\b/.test(dobrado) ? semVezes.match(PCT_NO_PIX) : null;
  const noPix = !pct && origem.length <= 200 ? semVezes.match(VALOR_NO_PIX) : null;
  const oferta = pct ?? noPix;
  // "…em 10x ou com 5% à vista?", com as vezes certas, é a conta de comparar os dois (consultorPedido.ts)
  const comVezes = /\d\s*(?:x\b|vezes|parcelas)/i.test(semVezes);
  // "em 12x, à vista tem 10% de desconto": as vezes são da loja, e o desconto é só do à vista
  if ((oferta || vezesDaLoja) && (!comVezes || (oferta && !/\bou\b/.test(dobrado)))) {
    const resto = (oferta ? semVezes.replace(oferta[0], " ") : semVezes).replace(/\s+/g, " ").replace(/\s+([?!.,])/g, "$1").trim();
    // "geladeira custa 3.600, com 10% à vista ou em até 12x": está na loja, com a oferta na mão
    const naLoja = /^(?:(?:um|uma|o|a|esse|essa)\s+)?([a-zà-ú][a-zà-ú0-9 ]{1,28}?)\s+(?:custa|est[aá] por|t[aá] por|sai por|por|de|[eé])\s+((?:r\$\s*)?\d[\d.,]*(?:\s*mil)?)[\s,.?!]*$/i.exec(resto);
    const r = lerCompra(resto, fold(resto)) ?? (naLoja && !/^(?:comprei|paguei|gastei|parcelei|peguei|recebi|ganhei)\b/.test(fold(naLoja[1])) ? lerCompra(`posso comprar um ${naLoja[1]} de ${naLoja[2]}?`, fold(`posso comprar um ${naLoja[1]} de ${naLoja[2]}?`)) : null);
    if (r?.tipo === "comprar") {
      const ate = Number(vezesDaLoja?.[1]);
      const base = ate >= 2 && ate <= 24 && !r.vezes ? { ...r, ate } : comVezes && r.vezes && r.vezes >= 2 ? { ...r, vezes: null, ate: Math.min(24, r.vezes) } : r;
      const vista = pct ? Math.round(r.preco * (100 - Number(pct[1]))) / 100 : noPix ? valorDe(noPix[1], noPix[2]) : null;
      if (!vista || r.mensal || r.oferta || r.juros || vista >= r.preco || vista < r.preco * 0.4) return base;
      return { ...base, preco: vista, cheio: r.preco, doDesconto: true };
    }
    if (oferta && !comVezes) return null;
  }
  if (origem.length <= 200 && DE_COMPRAR.test(dobrado)) {
    const dita = falaDaLoja(origem.length > 160 ? origem : numerosDaPergunta(origem));
    if (dita !== origem) { origem = dita; dobrado = fold(dita); }
  }
  const visto = origem.replace(OLHANDO, "$1vi ");
  if (visto !== origem && DE_COMPRAR.test(fold(visto)) && !/\b(?:pra|para) comprar\b/.test(fold(visto))) { origem = visto; dobrado = fold(visto); }
  // no áudio o preço e as vezes vêm falados: "um tênis de trezentos reais", "em doze vezes"
  let orig = origem.length > 160 ? origem : numerosDaPergunta(semInternetes(origem));
  // "uma bicicleta de 500 em vez da academia": o que fica de fora não é o nome da compra
  orig = orig.replace(/\s+(?:em vez|no lugar|ao inv[eé]s) d[aeo]s?\s+[^?.!]*/i, "").replace(COM_A_RESERVA, "")
    // "não dá para esperar" é a pressa, que `naoPodeEsperar` lê na frase inteira
    .replace(/(^|[\s,.;:!?])\s*(?:e |mas |pois |porque )?n[aã]o (?:d[aá]|posso|consigo|tem como)(?: (?:mais|pra|para))* esperar(?: mais)?[\s,.;:!]*/i, (_, antes: string) => (/[?,]/.test(antes) ? `${antes} ` : antes ? ", " : "")).replace(/[\s,]+$/, "");
  let f = orig === origem ? dobrado : fold(orig);
  // "posso pegar 200 da reserva?": é dinheiro guardado, e não uma compra
  if (/\b(?:pegar|usar|tirar|sacar|mexer)\b[^?]*\b(?:(?:da|na|minha) (?:reserva|poupanca|caixinha)|(?:do|no|meu) (?:meu )?(?:guardado|cofrinho|porquinho|cofre))\b/.test(f) && !/\bcompr/.test(f)) return null;
  // "tenho 1.000 guardado, posso comprar um sofá de 1.600?": o que ela já tem sai da frase e entra na conta
  const tem = jaTemDito(f);
  if (tem && f.length === orig.length) {
    orig = `${orig.slice(0, tem.de)} ${orig.slice(tem.ate)}`.replace(/\s+/g, " ").replace(/^[\s,.;e]+(?=\s|[a-zà-ú])/i, "").trim();
    f = fold(orig);
  }
  if (!/\d/.test(f) || /^quanto\b/.test(f)) return null;
  // "… à vista ou é melhor esperar?": esperar já é uma das saídas que ele compara
  const espera = f.match(/,?\s*(?:a vista\s+)?ou\s+(?:e\s+)?(?:melhor\s+)?(?:eu\s+)?(?:esper(?:ar|o)|segur(?:ar|o)|deix(?:ar|o) (?:pra|para) depois)\b[^?\d]*\?*$/);
  if (espera && f.length === orig.length) { orig = `${orig.slice(0, espera.index)}?`; f = fold(orig); }
  // "queria saber se dá pra eu comprar…", "será que cabe…", "vc acha que dá pra…"
  const semRodeio = f.replace(/^(?:oi|ola|opa|e ai|ei|bom dia|boa tarde|boa noite|me ajuda|ajuda)[\s,!.]+/, "")
    .replace(/^(?:sera que|me diz se|me fala se|(?:eu )?(?:queria|quero|gostaria de|preciso) saber se|(?:voce|vc|tu) acha que|acha que)\s+/, "");
  // "qual o melhor jeito de comprar um celular de 1.500?", "como é melhor pagar uma tv de 2.000?"
  const melhorJeito = /\b(?:melhor|mais em conta|mais vantajos[oa]) (?:jeito|forma|maneira|modo|opcao)\b.*\b(?:compr|pag|parcel|lev)(?:ar|o)\b|^(?:como|qual)\b.*\b(?:e melhor|compensa|vale mais)\b.*\b(?:compr|pag|parcel|lev)(?:ar|o)\b|^como (?:(?:e que )?(?:eu )?(?:devo|faco (?:pra|para)|posso|consigo) )?(?:compr|parcel)(?:ar|o)\b/.test(semRodeio) && !/\b(?:ja|paguei|comprei|parcelei)\b/.test(semRodeio);
  if (melhorJeito) {
    if (new RegExp(String.raw`\b${CONTA_DE_PAGAR}\b`).test(f)) return null;
    const direta = `posso comprar ${orig.replace(/[?!.]+$/, "").replace(/^.*?(?<![a-zà-ú])(?:compr|pag|parcel|lev)(?:ar|o)\s+/i, "")}?`;
    return lerCompra(direta, fold(direta));
  }
  const pergunta = /^(?:eu\s+)?(?:quando (?:e que )?(?:eu |a gente )?(?:posso|consigo|da pra|da para|vai dar pra|vai dar para|vou poder|vou conseguir)|posso|da pra|da para|daria pra|daria para|cabe|caberia|consigo|tenho como)\b|\bposso (?:gastar|comprar|pagar|pegar|trocar)\b/.test(semRodeio)
    || (/^e se (?:eu|a gente)\b/.test(semRodeio) && VERBO_DE_COMPRA.test(semRodeio))
    // "é pra eu comprar ou não uma tv de 1.800", "vale a pena comprar…", "devo comprar…", "compro ou não…"
    || /^(?:(?:eu )?(?:devo|deveria)|vale a pena|e (?:pra|para) (?:eu )?|e (?:bom|hora de)|compro)\b/.test(semRodeio) && /\bcompr(?:ar|o)\b/.test(semRodeio)
    // "vi um tênis de 380 na promo, será que rola?", "…, o que você acha?"
    || /^(?:eu )?(?:vi|achei|encontrei|tem|gostei d[eao])\b.*[\s,.;](?:sera que )?(?:eu )?(?:posso|consigo|cabe|(?:da|daria) (?:pra|para)(?: eu)?)(?: (?:comprar|levar|pegar))?(?: (?:ele|ela|esse|essa|isso))?[\s?!.]*$/.test(semRodeio)
    || /^(?:vi|achei|tem|to vendo|estou vendo|to de olho|quero|queria|to querendo)\b.*\b(?:sera que (?:rola|da|cabe|posso|compro|vale)|o que (?:voce )?acha|(?:voce )?acha que (?:da|rola|cabe|vale)|vale a pena|rola|compro)\b[\s?!.]*$/.test(semRodeio);
  // "celular de 2.000 em quantas vezes?", "em quantas vezes é melhor parcelar uma tv de 2.000?"
  const quantasVezes = /\b(?:em )?quantas (?:vezes|parcelas)\b|\b(?:numero|quantidade) (?:\w+ )?de (?:vezes|parcelas)\b|\bmelhor parcela(?:mento)?\b/.test(semRodeio) && !/\b(?:ja|paguei|faltam|falta|foi|comprei|parcelei)\b/.test(semRodeio);
  const vontade = /^(?:eu\s+)?(?:quero|queria|to querendo|estou querendo|tou querendo|to pensando em|tou pensando em|estou pensando em|pensando em|penso em|to afim de|to a fim de|estou a fim de|tava querendo|estava querendo|to namorando|to de olho em|estou de olho em|sonho em)\s+(?:comprar|parcelar|pegar|trocar|adquirir|financiar|assinar|(?:um|uma|uns|umas|num|numa|aquele|aquela|o|a)\s+[a-z])/.test(semRodeio) && !NAO_E_VONTADE.test(semRodeio) && !TEM_DIA.test(semRodeio);
  // "minha tv quebrou, preciso de outra, uns 1.500"
  const quebrou = f.match(/\b(?:minha|meu|a|o)\s+([a-z]+(?: de [a-z]+)?)\s+(?:quebrou|pifou|queimou|estragou|parou|morreu|deu pau)\b.*\b(?:preciso|precisando|tenho que comprar|vou ter que comprar)\b.*\b(?:outr[oa]|nov[oa]|um|uma)\b/);
  if (!pergunta && !vontade && !quebrou && !quantasVezes) return null;
  // "com juros de 4% ao mês": o "ao mês" é dos juros, e não do preço
  const juros = jurosDaFrase(f);
  const semJuros = juros ? `${f.slice(0, juros.de)} ${f.slice(juros.ate)}`.replace(/\s+/g, " ").trim() : f;
  // "minha mãe vai me dar 300, posso comprar um tênis de 400?": o dinheiro que vem também entra na conta. Quem lê a frase toda responde
  if (/\b(?:vai|vao|vou|prometeu|prometeram) (?:me (?:dar|passar|mandar|ajudar|emprestar|pagar)|receber|ganhar)\b[^?]*\d[^?]*\d/.test(f)) return null;
  const varias = quantasDe(semJuros);
  // "uma tv de 1.800 e pagar 300 por mês": são 6 vezes de 300, e não uma conta de todo mês
  const prest = !varias && !juros && !/\d\s*(?:x\b|vezes|parcelas)/.test(f) ? semJuros.match(new RegExp(String.raw`\b(?:pagar|pagando|pago|dar|dando)\s+(?:uns\s+|so\s+)?(?:r\$\s*)?${NUM}(?:\s*reais)?\s+(?:por|ao|todo)\s+mes\b`)) : null;
  const porParcela = prest ? valorDe(prest[1], prest[2]) : null;
  const cheio = porParcela ? Math.max(0, ...[...semJuros.replace(prest![0], " ").matchAll(new RegExp(NUM, "g"))].map((x) => valorDe(x[1], x[2]) ?? 0)) : 0;
  if (porParcela && cheio >= porParcela * 1.5 && Math.ceil(cheio / porParcela) <= 24)
    return { tipo: "comprar", preco: cheio, descricao: nomeDaCompra(lerPerguntaConsultor(orig.replace(/\s+e\s+(?:pag|dar|dando).*$/i, "")).descricao, orig), vezes: Math.ceil(cheio / porParcela), ...(tem ? { jaTem: tem.valor } : {}) };
  const dois = tem || varias || porMesDito(semJuros) ? null : duasCompras(orig, f);
  if (!dois && naoECompra(semJuros)) return null;
  const p = lerPerguntaConsultor(orig);
  const descricao = quebrou ? capitalize(doOriginal(orig, quebrou[1])) : nomeDaCompra(p.descricao.replace(/^(?:vi|achei|tem|vendo|gostei|ir(?: aos?| [àa]s?)?)\s+(?=\S)/i, "").replace(/^./, (x) => x.toUpperCase()), orig);
  const mes = porMesDito(semJuros);
  // "2 cadeiras de 150": são 300
  if (varias && !mes) {
    if (varias.total < 20) return null;
    const nome = varias.nome ? `${varias.n} ${doOriginal(orig, varias.nome)}` : descricao;
    const oferta = juros && p.vezes ? { n: p.vezes, parcela: parcelaComJuros(varias.total, juros.mes, p.vezes) } : null;
    return { tipo: "comprar", preco: varias.total, descricao: nome, vezes: oferta ? null : p.vezes, ...(tem ? { jaTem: tem.valor } : {}), ...(oferta ? { oferta } : juros ? { juros: juros.mes } : {}) };
  }
  // "um presente de 150 hoje e um tênis de 300": são duas compras, e a conta é da soma
  const preco = dois?.preco ?? mes?.valor ?? p.preco;
  if (preco < 20) return null;
  // "carro de 35 mil financiado em 48x de 1.100": o preço à vista fica para dizer quanto se paga a mais
  const custa = mes?.valor && mes.vezes && p.preco > mes.valor * 3 && Math.abs(p.preco - mes.valor * mes.vezes) > 1 ? p.preco : null;
  // "1.600 em 12x com juros de 3%": à vista 1.600, e o parcelado sai mais caro
  if (juros && !mes && !dois) {
    const oferta = p.vezes && p.vezes >= 2 && p.parcela ? { n: p.vezes, parcela: p.parcela } : null;
    return { tipo: "comprar", preco, descricao, vezes: null, ...(tem ? { jaTem: tem.valor } : {}), ...(oferta ? { oferta } : { juros: juros.mes }) };
  }
  // "um celular de 1.900 em 12x de 189": parcelado dá 2.268. A conta é com a parcela que ela disse, e não com 1.900 ÷ 12
  if (!mes && !dois && p.vezes && p.vezes >= 2 && p.parcela && p.vezes * p.parcela > preco * 1.005 && p.parcela < preco)
    return { tipo: "comprar", preco, descricao, vezes: null, ...(tem ? { jaTem: tem.valor } : {}), oferta: { n: p.vezes, parcela: p.parcela } };
  return { tipo: "comprar", preco, descricao: dois?.descricao ?? descricao, vezes: mes ? mes.vezes : p.vezes, ...((quantasVezes || (/\bparcel(?:ad[oa]s?|ar|ando|o)\b/.test(f) && !/\ba ?vista\b/.test(f))) && !mes && !p.vezes ? { parcelado: true as const } : {}), ...(mes ? { mensal: true as const } : {}), ...(tem && !mes ? { jaTem: tem.valor } : {}), ...(custa ? { custa } : {}) };
}

const NUMEROS: Record<string, number> = { duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
/** "2 cadeiras de 150", "3 camisas de 70 cada", "o pneu, 2 de 320": o preço é de cada um, e a conta é do total. */
export function quantasDe(f: string): { n: number; total: number; nome: string | null } | null {
  if (/\b(?:no total|ao todo|por tudo|tudo por|tudo junto|o par|o jogo|o conjunto|o kit)\b/.test(f)) return null;
  const QTD = String.raw`(\d{1,2}|${Object.keys(NUMEROS).join("|")})`;
  const m = f.match(new RegExp(String.raw`(\S+\s+)?\b${QTD}\s+(?!x\b|vezes|parcelas|prestac|mil\b|meses|anos?\b|reais|contos?\b|polegadas|litros|quilos|kg\b|gb\b|portas|bocas|lugares|pessoas|dias|semanas)([a-z]{2,}(?:\s+[a-z]+){0,2}?)\s+(?:de|a|por)\s+(?:r\$\s*)?${NUM}(?:\s*reais)?(\s+cada\b)?`));
  if (m) {
    const cada = Boolean(m[6]), plural = /s$/.test(m[3].split(" ")[0]);
    // "mesa com 4 cadeiras de 900", "jogo de 6 copos de 80": o preço é do conjunto
    if (cada || (plural && !/^(?:com|de|e|por)\s+$/.test(m[1] ?? ""))) {
      const n = NUMEROS[m[2]] ?? Number(m[2]), v = valorDe(m[4], m[5]);
      if (n >= 2 && n <= 30 && v && v >= 5) return { n, total: Math.round(n * v * 100) / 100, nome: m[3] };
    }
  }
  const s = f.match(new RegExp(String.raw`,\s*(?:sao\s+)?${QTD}\s+(?:de|a|por)\s+(?:r\$\s*)?${NUM}(?!\s*(?:x\b|vezes))`));
  const n = s ? NUMEROS[s[1]] ?? Number(s[1]) : 0, v = s ? valorDe(s[2], s[3]) : null;
  return s && v && n >= 2 && n <= 30 && v >= 20 ? { n, total: Math.round(n * v * 100) / 100, nome: null } : null;
}

/** "tenho 1.000 guardado", "já juntei 800": onde está na frase, e quanto. Precisa ter outro valor (o preço). */
function jaTemDito(f: string): { valor: number; de: number; ate: number } | null {
  const m = f.match(new RegExp(String.raw`(?:^|[\s,.;])((?:e |mas |sendo que |so que )?(?:eu )?(?:ja )?(?:tenho|juntei|guardei|separei|to com|estou com)\s+(?:uns\s+|umas\s+)?(?:r\$\s*)?${NUM}(?:\s*reais)?(?:\s+(?:guardad[oa]s?|juntad[oa]s?|separad[oa]s?|sobrando|(?:n[ao]|de) (?:poupanca|reserva|caixinha|cofrinho|porquinho|cofre|conta|mao)|pra isso|para isso))?)(?=$|[\s,.;?!])`));
  if (!m || m.index == null) return null;
  const valor = valorDe(m[2], m[3]);
  const de = m.index + m[0].indexOf(m[1]), ate = de + m[1].length;
  // sem outro valor na frase, o que ela tem é o único número: não há preço
  if (!valor || valor < 20 || !/\d{2}|\d ?(?:mil|k)\b/.test(f.slice(0, de) + f.slice(ate)) || /^\s*(?:x\b|vezes|anos?|filh)/.test(f.slice(ate))) return null;
  return { valor, de, ate };
}

/** Duas coisas com preço, ligadas por "e": "um presente de 150 (hoje) e um tênis de 300". */
function duasCompras(orig: string, f: string): { preco: number; descricao: string } | null {
  if (f.length !== orig.length || /\bou\b|\d\s*(?:x|vezes)\b/.test(f)) return null;
  const COISA = String.raw`(?:um|uma|o|a)\s+([a-z][a-z ]{1,24}?)\s+(?:de|por|a)\s+(?:r\$\s*)?${NUM}(?:\s*reais)?`;
  const m = f.match(new RegExp(String.raw`\b${COISA}(?:\s+(?:hoje|agora|amanha))?\s*(?:,\s*)?e\s+(?:mais\s+)?${COISA}(?=\s*(?:$|[?!.,]|hoje|agora|esse mes|este mes))`));
  if (!m) return null;
  const a = valorDe(m[2], m[3]), b = valorDe(m[5], m[6]);
  if (!a || !b || a < 10 || b < 10) return null;
  return { preco: Math.round((a + b) * 100) / 100, descricao: capitalize(`${doOriginal(orig, m[1])} e ${doOriginal(orig, m[4])}`) };
}

/**
 * A continuação da última compra perguntada: "e em 10x?", "e se for 3.000?", "e à vista?". Sem a última, só diz se a
 * frase tem esse jeito (para não abrir os dados da pessoa à toa).
 */
export interface CompraPerguntada { preco: number; descricao: string; vezes: number | null; mensal?: true; jaTem?: number; custa?: number; /** "em até 12x": o máximo da loja */ ate?: number; oferta?: { n: number; parcela: number }; juros?: number; /** com o desconto do Pix que ela contou */ vista?: number }
/** "achei por 250 em outra loja", "deixaram por 280"; e só "250", quando o app acabou de pedir o preço novo. */
export function precoNovoDaCompra(texto: string, u: CompraPerguntada, soNumero: boolean): number | null {
  const f = fold(semInternetes(texto)).replace(/\s+/g, " ").trim().replace(/[?!.]+$/, "");
  const m = f.match(new RegExp(String.raw`^((?:(?:e|mas|agora|ai|opa|olha|oi|entao|o mesmo|ele|ela|eu|ta|esta|sai|fica|caiu|baixou|abaixou|deixaram|deixou|fizeram|fez|faz|fazem|consegui|achei|encontrei|vi|em outra loja|na outra loja|na internet|no site|outro|outra|um|uma|igual|pra|para|por|de|se for|r\$)[ ,]+)*)(?:r\$ ?)?${NUM}(?: reais| conto)?(?:,? (?:na internet|em outra loja|na outra loja|no site|no pix|a vista|mais barato|agora|e agora|da|posso|cabe|e ai))*$`));
  const v = m ? valorDe(m[2], m[3]) : null;
  if (!v || u.mensal || v < u.preco * 0.2 || v > u.preco * 1.5) return null;
  return soNumero || /\b(?:achei|encontrei|consegui|baixou|abaixou|deixaram|deixou|fizeram|(?:caiu|sai|faz|fazem|fez|ta|esta|vi) (?:\w+ )?(?:pra|para|por))\b/.test(m![1]) ? v : null;
}
/** "em quantas vezes?", "e em quantas parcelas é melhor?", "qual o melhor número de vezes pra mim?" */
const EM_QUANTAS = /^(?:(?:e|mas|entao|ai)[ ,]+)*(?:(?:em )?quantas (?:vezes|parcelas)(?: (?:e que )?(?:eu )?(?:devo|posso|compensa|vale|e melhor|seria melhor|fica melhor|e o melhor|voce (?:acha|indica|recomenda)|vc (?:acha|indica|recomenda)|e bom)(?: (?:parcelar|dividir|fazer|comprar|pagar|melhor|a pena))?)?|(?:qual|quais) (?:e |seria )?(?:o |a )?(?:melhor|menor|ideal)? ?(?:numero|quantidade) (?:ideal |melhor |certo |certa )?(?:de|das) (?:vezes|parcelas))(?: (?:pra|para) (?:mim|eu (?:parcelar|pagar)|parcelar|dividir))?$/;
export function continuaCompra(texto: string): boolean;
export function continuaCompra(texto: string, ultima: CompraPerguntada): PedidoCoord | null;
export function continuaCompra(texto: string, ultima?: CompraPerguntada): PedidoCoord | null | boolean {
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[?!.]+$/, "");
  const nao = ultima ? null : false;
  if (!f || f.length > 60) return nao;
  const base = { tipo: "comprar" as const, preco: ultima?.preco ?? 0, descricao: ultima?.descricao ?? "", vezes: ultima?.vezes ?? null, ...(ultima?.jaTem ? { jaTem: ultima.jaTem } : {}), ...(ultima?.ate ? { ate: ultima.ate } : {}) };
  // "tenho 1.000 guardado", "dou 10 mil de entrada", logo depois do conselho: a mesma conta, com o que ela já tem
  const tem = f.match(new RegExp(String.raw`^(?:(?:e|mas|e ai|ah|sendo que|so que)\s+)?(?:se\s+)?(?:(?:eu|a gente)\s+)?(?:ja\s+)?(?:(?:tenho|juntei|guardei|to com|estou com|dou|der|dando|posso dar|consigo dar|vou dar|daria|com)\s+)(?:uma\s+entrada\s+de\s+)?(?:uns\s+|umas\s+)?(?:r\$\s*)?${NUM}(?:\s*reais)?(\s+(?:de|na|no|como|pra|para)\s+(?:dar\s+de\s+)?(?:entrada|poupanca|reserva|caixinha|cofrinho|porquinho|cofre|isso|conta)|\s+(?:guardad|juntad|separad|sobrand)\w*(?:\s+(?:n[ao]|pra|para)\s+\w+)?)?$`));
  if (tem && (tem[3] || /entrada/.test(f))) {
    const valor = valorDe(tem[1], tem[2]);
    if (!valor || valor < 20) return nao;
    return ultima ? (valor < ultima.preco && !ultima.mensal ? { ...base, jaTem: valor } : null) : true;
  }
  const inicio = String.raw`^(?:(?:e|mas|e ai|ta)\s+)?(?:(?:se|e se)\s+)?(?:eu\s+)?(?:(?:for|fosse|fizer|fizesse|parcelar|parcelasse|dividir|dividisse|pagar|pagasse|comprar|comprasse|pegar|achar|sair|custar)\s+)?`;
  const v = f.match(new RegExp(inicio + String.raw`(?:em\s+)?(?:ate\s+)?(\d{1,2})\s*(?:x|vezes)(?:\s+sem juros)?$`));
  if (v) {
    const n = Number(v[1]);
    // "e em 10x?": se a loja já deu a parcela em 10x, é a dela
    return n >= 1 && n <= 24 ? (ultima ? { ...base, vezes: n > 1 ? n : null, ...(ultima.oferta?.n === n ? { oferta: ultima.oferta } : ultima.juros && n > 1 && !/sem juros/.test(f) ? { vezes: null, oferta: { n, parcela: parcelaComJuros(ultima.preco, ultima.juros, n) } } : {}) } : true) : nao;
  }
  // "e em 10x de 170?": o parcelado da loja, contra o preço que ela já disse
  const vz = f.match(new RegExp(inicio + String.raw`(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas)\s+de\s+(?:r\$\s*)?${NUM}(?:\s*reais)?(?:\s+sem juros)?$`));
  if (vz) {
    const n = Number(vz[1]), parcela = valorDe(vz[2], vz[3]);
    if (n < 2 || n > 24 || !parcela) return nao;
    if (!ultima) return true;
    if (ultima.mensal || parcela >= ultima.preco) return null;
    return n * parcela > ultima.preco * 1.005 ? { ...base, vezes: null, oferta: { n, parcela } } : { ...base, vezes: n };
  }
  // "e parcelado?", "e se eu parcelar?": a mesma compra, em vezes
  // e "em quantas vezes?", "qual o melhor número de vezes pra mim?": quem escolhe é o app
  if (EM_QUANTAS.test(f) || /^(?:e|mas|se)\b/.test(f) && new RegExp(inicio + String.raw`(?:parcelad[oa]|parcelar|no cartao|em vezes)$`).test(f)) return ultima ? { ...base, ...(ultima.vezes ? {} : { parcelado: true as const }) } : true;
  // "e com desconto de 300?", "e com 10% de desconto?"
  const desc = f.match(new RegExp(String.raw`^(?:e|mas|se|e se)\s+(?:(?:eu\s+)?(?:conseguir|tiver|pedir|der|derem|com)\s+)?(?:um\s+)?(?:desconto\s+de\s+(?:r\$\s*)?${NUM}\s*(%|por cento)?|(\d{1,2})\s*(?:%|por cento)\s*de\s*desconto)$`));
  if (desc) {
    if (!ultima) return true;
    const n = desc[4] ? Number(desc[4]) : valorDe(desc[1], desc[2]) ?? 0;
    const novo = Math.round((desc[3] || desc[4] ? ultima.preco * (1 - n / 100) : ultima.preco - n) * 100) / 100;
    return novo >= 10 && novo < ultima.preco ? { ...base, preco: novo, ...(ultima.mensal ? { mensal: true as const } : {}) } : null;
  }
  // "e se eu comprar 2?", "e duas?"
  const quantas = f.match(/^(?:e|mas)\s+(?:se\s+)?(?:(?:eu\s+)?(?:comprar|levar|pegar|forem|for)\s+)?(2|3|4|dois|duas|tres|quatro)$/);
  if (quantas) {
    const q = { dois: 2, duas: 2, tres: 3, quatro: 4 }[quantas[1] as "dois"] ?? Number(quantas[1]);
    return ultima ? { ...base, preco: Math.round(ultima.preco * q * 100) / 100, ...(ultima.mensal ? { mensal: true as const } : {}) } : true;
  }
  if (new RegExp(inicio + String.raw`(?:a vista|avista|no pix)$`).test(f) && /^(?:e|mas|se)\b/.test(f)) return ultima ? { ...base, vezes: null, soVista: true as const } : true;
  const p = /^(?:e|mas|se)\b/.test(f) ? f.match(new RegExp(inicio + String.raw`(?:um|uma|por|de|so|uns|umas)?\s*(?:de|por)?\s*(?:r\$\s*)?${NUM}(?:\s*reais)?(?:\s*(?:por mes|ao mes))?$`)) : null;
  if (p) {
    const preco = valorDe(p[1], p[2]);
    return preco && preco >= 10 ? (ultima ? { ...base, preco, ...(ultima.mensal ? { mensal: true as const } : {}) } : true) : nao;
  }
  return nao;
}

/** "Até quando?": os botões com prazos prontos, para a meta sem prazo. */
export function prazosParaEscolher(alvo: number, nome: string): { titulo: string; texto: string }[] {
  const v = Number.isInteger(alvo) ? String(alvo) : alvo.toFixed(2).replace(".", ",");
  const para = nome && fold(nome) !== "minha meta" ? ` para ${nome.toLowerCase()}` : "";
  return [
    { titulo: "Em 6 meses", texto: `quero juntar R$ ${v}${para} em 6 meses` },
    { titulo: "Em 1 ano", texto: `quero juntar R$ ${v}${para} em 12 meses` },
    { titulo: "Em 2 anos", texto: `quero juntar R$ ${v}${para} em 24 meses` },
  ];
}
