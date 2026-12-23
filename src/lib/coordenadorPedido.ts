// Lê as perguntas do coordenador do mês na conversa (app e WhatsApp), sem o Claude: meta com prazo, sair das
// dívidas, dinheiro extra, reserva, "posso comprar?", e as dívidas que a pessoa conta ("empréstimo 4.000 a 3% ao
// mês") ou quita. Sem nada de servidor; testado em tests/coordenador.test.ts.
import { addMonths, monthKeyOf } from "./dates";
import { lerPerguntaConsultor } from "./consultorPedido";
import { parseValor } from "./money";
import { capitalize, fold } from "./text";

export type PedidoCoord =
  | { tipo: "meta"; nome: string; alvo: number; prazo: string | null }
  | { tipo: "dividas" }
  | { tipo: "extra"; valor: number | null; origem: string }
  | { tipo: "reserva" }
  | { tipo: "comprar"; preco: number; descricao: string; vezes: number | null }
  | { tipo: "anotarDivida"; nome: string; saldo: number; juros: number; parcela: number | null }
  | { tipo: "quitarDivida"; nome: string | null };

const NUM = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?`;
const valorDe = (n: string, mil?: string) => {
  const v = parseValor(n.replace(/\s/g, ""));
  return v == null ? null : mil ? v * 1000 : v;
};
const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES_RE = MESES.join("|");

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

/** A mensagem é uma pergunta do coordenador (ou uma dívida contada)? O pedido, ou null. */
export function lerPedidoCoordenador(texto: string, hoje: string): PedidoCoord | null {
  const orig = texto.replace(/\s+/g, " ").trim();
  const f = fold(orig);
  if (!f || f.length > 220) return null;
  const nomeBonito = (pedaco: string) => capitalize(doOriginal(orig, pedaco.trim()).trim());

  // "quitei a dívida do empréstimo", "apaga a dívida do cheque especial"
  const q = f.match(/^(?:ja\s+)?(?:quitei|paguei toda|paguei tudo d[ao]|terminei de pagar|acabei de pagar|apaga|apague|apagar|tira|tire|tirar|remove|remover)\s+(?:a\s+|minha\s+)?divida(?:\s+(?:d[aoe]s?|no|na|com o|com a)\s+(.{2,40}?))?[.!]?$/);
  if (q) return { tipo: "quitarDivida", nome: q[1] ? nomeBonito(q[1]) : null };

  // "empréstimo 4.000 a 3% ao mês", "fatura parcelada de 1.800 com juros de 9% ao mês, parcela 300", "devo 2 mil no cheque especial a 8% ao mês"
  const juros = String.raw`(?:a|com|com juros de|juros de|de juros de|a juros de|com taxa de|taxa de)\s+(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:%|por cento)\s*(ao mes|a\.?\s?m\.?|por mes|mensais|mensal|ao ano|a\.?\s?a\.?|por ano|anual)`;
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
  if (origem && QUESTAO_EXTRA.test(f) && !/^(?:quanto|qual)\b.*\b(?:recebo|vou receber|cai|vem)\b/.test(f)) {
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
  if (/\breserva\b/.test(f) && !/^(?:guardei|coloquei|botei|pus|tirei|usei|peguei|saquei|resgatei|transferi|depositei|mandei)\b/.test(f)) {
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
  const temValor = /\d/.test(f);
  const pergunta = /^(?:quando (?:e que )?(?:eu |a gente )?(?:posso|consigo|da pra|da para|vai dar pra|vai dar para|vou poder|vou conseguir)|posso|da pra|da para|daria pra|daria para|cabe|caberia|consigo|tenho como|e se eu)\b|\bposso (?:gastar|comprar|pagar|pegar|trocar)\b/.test(f);
  const vontade = /^(?:eu\s+)?(?:quero|queria|to querendo|estou querendo|tou querendo|pensando em) comprar\b/.test(f) && !/\b(?:vou|preciso|tenho que|tenho de|amanha|hoje|ontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \d)/.test(f);
  if (temValor && (pergunta || vontade) && !/^quanto\b/.test(f)) {
    const p = lerPerguntaConsultor(texto);
    if (p.preco >= 1) return { tipo: "comprar", preco: p.preco, descricao: p.descricao, vezes: p.vezes };
  }
  return null;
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
