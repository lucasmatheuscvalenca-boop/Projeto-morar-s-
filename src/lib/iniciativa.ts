// A iniciativa do banqueiro: a pergunta que ele faz por conta própria, na hora certa. São três:
//  1. o retorno combinado: a pessoa contou que "sexta vou negociar o cartão" e, na sexta, ele pergunta como foi;
//  2. o dinheiro que costuma cair hoje (comissão, reembolso): pergunta se caiu e quanto;
//  3. como ela separa o dinheiro: uma vez só, para quem já usa o app há alguns dias (separar.ts).
// Uma por dia, no máximo, de dia, e nunca por cima de uma conversa. A pessoa pode calar ("para de me perguntar").
// Função pura (sem servidor), testada em tests/iniciativa.test.ts. Quem manda é rodarIniciativa.ts.
import { oQueNega, pedidoDaResposta, respostaDoQueCaiu, type Caiu } from "./caiuQual";
import { comecoAtivo } from "./comeco";
import { addDays, diaLocal, monthKeyOf, nationalHolidays, weekday } from "./dates";
import type { Dataset } from "./finance";
import { ehDaFonte, lerFontesInteiro, quedasDoMes } from "./fontes";
import { lerMeuJeito } from "./meuJeito";
import { parseValor } from "./money";
import { lerSeparacao, sabeParaSeparar } from "./separar";
import { numerosDaPergunta, parseMessage, type Intent } from "./parser";
import type { Doc } from "./store";
import { fold, semInternetes } from "./text";

export interface Retorno { id: string; data: string; pergunta: string; em: string }
export const MAX_RETORNOS = 10;
/** Das 10h às 20h: de manhã cedo e à noite, silêncio. */
export const PRIMEIRA_HORA = 10, ULTIMA_HORA = 20;
/** A pergunta de como ela separa: no fim da tarde, para não tomar o lugar da pergunta do dinheiro do dia. */
const HORA_DA_OFERTA = 17, DIAS_DE_USO = 5;
/** O dinheiro do dia: só depois do almoço, quando já deu tempo de cair. */
const HORA_DO_DINHEIRO = 13;
const MINUTOS_DE_SOSSEGO = 30;

export interface Iniciativa {
  /** a marca do que já foi perguntado */
  chave: string;
  titulo: string;
  texto: string;
  retorno?: string;
  /** a resposta pode ser só o valor: "480" vira o recebimento desta fonte */
  espera?: { nome: string; entrada: true };
  /** "como você separa o seu dinheiro?" (uma vez só), com os botões */
  separa?: { botoes: { titulo: string; texto: string }[] };
}

/** Guarda o retorno: um por dia, os mais próximos primeiro. O do mesmo dia dá lugar ao novo. */
export function juntarRetorno(atuais: Retorno[] | undefined, novo: { data: string; pergunta: string }, agora: string): Retorno[] {
  // os que já passaram do prazo saem primeiro, para não tomar o lugar de um que ainda vem
  const vence = addDays(diaLocal(agora), -2);
  const outros = (atuais ?? []).filter((r) => r.data >= vence && r.data !== novo.data && fold(r.pergunta) !== fold(novo.pergunta));
  return [...outros, { id: `r${Date.parse(agora).toString(36)}`, ...novo, em: agora }].sort((a, b) => a.data.localeCompare(b.data)).slice(0, MAX_RETORNOS);
}

type DocIniciativa = Pick<Doc, "incomes" | "sent" | "conversa" | "lembretes"> & Partial<Doc>;

/** Pode puxar assunto agora? Nada de noite, com os avisos desligados, no começo guiado, nem no meio de uma conversa. */
export function podePuxarAssunto(d: DocIniciativa, hoje: string, hora: number, agora: Date): boolean {
  if (d.semIniciativa || d.lembretes.modo === "off") return false;
  if (hora < PRIMEIRA_HORA || hora >= ULTIMA_HORA) return false;
  if (d.sent.includes(`iniciativa:${hoje}`)) return false;
  if (d.listaPendente?.intents.length || d.duvidasExtrato?.itens.length || d.revisaoExtrato?.itens.length) return false;
  if (comecoAtivo(d as Doc, hoje)) return false;
  const ult = d.conversa[d.conversa.length - 1];
  return !ult || agora.getTime() - Date.parse(ult.at) >= MINUTOS_DE_SOSSEGO * 60_000;
}

/**
 * Quantas perguntas seguidas ficaram sem resposta. A do dinheiro espera a pessoa falar de novo já na primeira; o que ela
 * mesma combinou ainda vai mais uma vez, e depois também espera.
 */
function semResposta(d: DocIniciativa): number {
  const falou = d.conversa.filter((m) => m.de === "voce").map((m) => diaLocal(m.at)).sort().pop() ?? "";
  return d.sent.filter((s) => /^iniciativa:\d{4}/.test(s) && s.slice(11) > falou).length;
}

const naoUtil = (dia: string) => weekday(dia) === 0 || weekday(dia) === 6 || nationalHolidays(Number(dia.slice(0, 4))).some((x) => x.date === dia);
/** Os dias de que se pergunta hoje: o próprio e, na volta do fim de semana ou do feriado, os que ficaram para trás. */
function diasDeHoje(hoje: string): string[] {
  const dias = [hoje];
  for (let k = 1; k <= 5 && naoUtil(addDays(hoje, -k)); k++) dias.push(addDays(hoje, -k));
  return dias;
}

/** O que perguntar agora (uma coisa só), ou null. */
export function escolherIniciativa(d: DocIniciativa, ds: Pick<Dataset, "incomes">, hoje: string, hora: number, agora: Date): Iniciativa | null {
  if (!podePuxarAssunto(d, hoje, hora, agora)) return null;
  // o combinado vem primeiro; se o dia passou sem dar (avisos desligados, sem agendamento), ainda vale por 2 dias
  const r = (d.retornos ?? []).filter((x) => x.data <= hoje && x.data >= addDays(hoje, -2)).sort((a, b) => a.data.localeCompare(b.data))[0];
  if (r && semResposta(d) < 2) return { chave: `retorno:${r.id}`, titulo: "Como foi?", texto: r.pergunta, retorno: r.id };
  // no fim de semana e no feriado o banco não paga: a pergunta fica para o dia útil seguinte
  if (hora < HORA_DO_DINHEIRO || semResposta(d)) return null;
  return doDinheiro(d, ds, hoje) ?? daSeparacao(d, hora);
}

/** Cada um separa o dinheiro de um jeito, e quem sabe explicar é a pessoa: pergunta uma vez na vida. */
function daSeparacao(d: DocIniciativa, hora: number): Iniciativa | null {
  if (hora < HORA_DA_OFERTA || d.separa || d.perguntouSepara || d.regrasCategoria?.length) return null;
  if (!d.incomes.length || Object.values(d.atividade?.dias ?? {}).filter((n) => n > 0).length < DIAS_DE_USO) return null;
  return {
    chave: "oferta:separa",
    titulo: "Como você separa o seu dinheiro?",
    texto: "Cada pessoa separa o dinheiro de um jeito. Como você separa o seu? Me conta com as suas palavras, por texto ou áudio, que eu arrumo o app assim.\nPor exemplo: *casa, carro e filha*.",
    separa: { botoes: [{ titulo: "Essencial e vontade", texto: "separo em essencial e vontade" }, { titulo: "Casa e trabalho", texto: "separo em casa e trabalho" }, { titulo: "Deixa como está", texto: "deixa como está" }] },
  };
}

/** O dinheiro que costuma cair hoje. */
function doDinheiro(d: DocIniciativa, ds: Pick<Dataset, "incomes">, hoje: string): Iniciativa | null {
  if (naoUtil(hoje)) return null;
  const dias = diasDeHoje(hoje), desde = dias[dias.length - 1];
  const caiHoje = [...new Set([monthKeyOf(desde), monthKeyOf(hoje)])]
    .flatMap((mes) => quedasDoMes(d.fontes, { incomes: ds.incomes as Doc["incomes"], historico: d.historico }, mes, desde))
    .filter((q) => dias.includes(q.data) && !q.semDia)
    .filter((q) => !d.sent.includes(`caiu:${q.fonte.id}:${q.data}`))
    // já anotada hoje com o nome dela (no mês em que a pessoa conta o dinheiro): não pergunta
    .find((q) => !d.incomes.some((i) => !i.auto && i.status === "Recebido" && i.month >= monthKeyOf(q.data) && i.dia != null && i.dia >= Number(q.data.slice(8, 10)) - 3 && ehDaFonte(i.descricao, q.fonte)));
  if (!caiHoje) return null;
  const nome = caiHoje.fonte.nome;
  return {
    chave: `caiu:${caiHoje.fonte.id}:${caiHoje.data}`,
    titulo: `${nome}: já caiu?`,
    texto: `${nome} costuma cair ${caiHoje.data === hoje ? "hoje" : `dia ${Number(caiHoje.data.slice(8, 10))}`}. Já caiu? Me diz quanto foi que eu ponho no seu mês.`,
    espera: { nome, entrada: true },
  };
}

// ───────── a resposta que é só o valor ─────────

export interface Esperando {
  nome: string;
  entrada: boolean;
  em: string;
  /** "quanto entra de salário por mês?": a resposta é o ganho de todo mês, no dia que a pessoa já disse */
  fixo?: { dia: number | null };
  /** "quanto costuma vir?": a resposta é o valor (ou de quanto a quanto) da fonte que varia */
  faixa?: true;
  /** "tiro a academia das contas?": a resposta é "sim", e isto é o que se faz */
  sim?: string;
  /** "é a mesma conta?": o "não" também faz alguma coisa (cadastra como outra) */
  nao?: string;
  /** "é o que você recebe ou o que você paga?": o que cada resposta faz */
  ou?: { entrou: string; saiu: string };
  /** "posso comprar um ps5?" sem o preço: a resposta é quanto custa */
  compra?: true;
  /** "como você separa o seu dinheiro?": a resposta é a divisão dela (separar.ts) */
  separa?: true;
  /** "De onde veio: Salário ou outro dinheiro?": o dinheiro que caiu, e o que cada resposta faz (caiuQual.ts) */
  caiu?: Caiu;
  /** o dinheiro da pergunta ainda não foi anotado: "desfazer" só desiste dela */
  semAnotar?: true;
  /** falta um pedaço da frase ({v}: o valor; {dia}: o dia): a resposta completa, e a frase inteira é lida de novo */
  frase?: string;
}

/** "uns mil e duzentos", "dois mil e quinhentos em dez vezes": o valor falado sozinho, com ou sem rodeio, em algarismos. */
export function valorFalado(texto: string): string {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!?]+$/, "").trim();
  if (f.length > 90) return f;
  const m = f.match(/^((?:(?:uns|umas|custa|custou|e|eh|ta|esta|fica|sai|por|acho que|mais ou menos|cerca de|sao|o total e|total|da|deu)\s+)*)(.+?)((?:,? (?:em|ou em|de ate) \S.*)?)$/);
  return m ? `${m[1]}${numerosDaPergunta(m[2])}${numerosDaPergunta(m[3])}` : f;
}

const NATUREZA_DO_GANHO = /^(?:pensao|aluguel|mesada|comissao|bico|freela|aposentadoria|beneficio|bolsa|vale|renda extra|ajuda|diarias?|aulas?|faxina|salario)$/;
/** A resposta que completa a frase que ficou esperando ("são 3.000 no total", "o total é 3 mil", "dia 5"). */
export function fraseCompletada(texto: string, e: Esperando | undefined, conversa: { at: string }[], agora: Date): string | null {
  if (!e?.frase) return null;
  const em = Date.parse(e.em);
  if (agora.getTime() - em > VALE_POR.entrada || conversa.some((m) => Date.parse(m.at) > em + 15_000)) return null;
  const f = valorFalado(texto);
  if (e.frase.includes("{nome}")) {
    // "de onde veio: Salário ou outro dinheiro?"
    if (e.frase.startsWith("recebi ") && /^(?:(?:e|eh|foi|veio) )?(?:de )?outr[oa]s?(?: (?:dinheiro|coisa|ganho|lugar))?$/.test(f)) return e.frase.replace("{nome}", "de outro dinheiro");
    // "a Ana", "é da minha mãe", "pensão": só o que tem cara de nome, e não outra conversa ("tô cansada", "não sei")
    // "não, veio da Ana": o "não" já respondeu, e o nome vem depois
    const t = (e.caiu ? oQueNega(texto)?.afirma ?? texto : texto).replace(/\s+/g, " ").replace(/[.!\s]+$/, "").trim().replace(e.caiu ? /^veio (?=d[aeo]s? )/i : /^$/, ""), m = t.match(/^(?:(?:[eé]|foi|vem|quem paga [eé]|s[aã]o)\s+)?((?:d[eao]s?|[oa]s?|(?:d[ao] )?(?:meu|minha))\s+)?([\p{L}]{2,20}(?: (?!(?:e|que|n[aã]o)\b)[\p{L}]{2,20}){0,2})$/iu);
    if (!m || (!m[1] && !/^\p{Lu}\p{Ll}/u.test(m[2]) && !NATUREZA_DO_GANHO.test(fold(m[2]))) || /^(?:nao|sim|sei|nada|ninguem|tudo|dois|duas|ambos|ambas|mesm[oa]|oi|ok|depois|mesmo|mes|dia|resumo|ajuda|menu|desfazer|cancela|quanto|qual|como|quando|obrigad[oa]|valeu|beleza|certo|esquec\w*|deix\w*|tanto|ta|era|foi|engano|err\w*|calma|pera|perai|espera|credo|nossa|mudou|mudei|muda|aument\w*|ja|te|falei|brincadeira|apaga|tira|isso|[nd]?es[st][ea]s?|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|salario (?:mudou|novo|aument\w*))\b/.test(fold(m[2])) || parseMessage(t, diaLocal(agora.toISOString())).some((i) => i.kind !== "desconhecido")) return null;
    // "o patrão adiantou", "o salário velho": fala do salário, e não é nome de quem mandou
    if (e.caiu && /\b(?:adiant|antecip|pag(?:ou|aram)|mand(?:ou|aram)|deposit|caiu|entrou|atrasad|sempre|proprio)|^(?:salario|pagamento)\b(?! d[aeo]s? )/.test(fold(m[2]))) return null;
    if (/^salario$/.test(fold(m[2])) && e.frase.startsWith("recebo")) return e.frase.replace(/^recebo (\S+) \{nome\} todo (?:m[eê]s|(dia \d+))$/, (_x, v, dia) => `meu salário é ${v}${dia ? ` ${dia}` : ""}`);
    const de = fold(m[1] ?? "").trim();
    return e.frase.replace("{nome}", `${/meu|minha/.test(de) ? `de ${de.split(" ").pop()}` : /a$/.test(de) ? "da" : /o$/.test(de) ? "do" : "de"} ${m[2]}`);
  }
  if (e.frase.includes("{dia}")) {
    const m = f.match(/^(?:(?:o resto|os outros|sao|cai|caem|e|eh|no|todo|la pelo|perto do)[ ,]*)*(?:dia )?(\d{1,2})$/);
    return m && Number(m[1]) >= 1 && Number(m[1]) <= 31 ? e.frase.replace("{dia}", m[1]) : null;
  }
  // "Se já pagou tudo, mande…" (contaDoAno.ts): "já paguei", "paguei tudo", "já paguei 1.200"
  const pagou = e.frase.endsWith(", já paguei {v}") ? f.match(/^(?:(?:sim|eu|ja|ela)[ ,]+)*(?:paguei|quitei|(?:(?:foi|esta|ta) )?paga)(?: (?:tudo|inteira|ela|a conta))*( .*\d.*)?$/) : undefined;
  // ou a frase que ele sugeriu, com o valor ou sem: "paguei o IPVA 1200"
  const dela = fold(e.sim ?? "").replace(/^ja /, "");
  if (pagou !== undefined && ((pagou && !pagou[1]) || [dela, dela.replace(/ [\d.,]+$/, "")].includes(f.replace(/^(?:eu )?(?:ja )?/, "")))) return e.sim!;
  const m = (pagou?.[1].trim() ?? f).match(/^(?:(?:o|a|total|salario|inteiro|tudo|somando|junto|da|dao|e|eh|sao|deu|uns|umas|recebo|ganho|mais ou menos|de|r\$|,)\s*)*(\d[\d.,]*)(\s?(?:mil|k)\b)?(?: reais| conto| contos)?(?: (?:no|ao|de|em) (?:total|todo|tudo|mes)| por mes| tudo| somando(?: tudo)?)*$/);
  const v = m ? parseValor(m[1].replace(/[.,]$/, "")) : null;
  // "2 mil": só depois de multiplicar dá para saber se é pouco
  const total = v ? (m![2] ? v * 1000 : v) : 0;
  if (pagou !== undefined && total === parseValor(e.sim!.split(" ").at(-1)!)) return e.sim!;
  return total >= 10 ? e.frase.replace("{v}", String(total).replace(".", ",")) : null;
}
/** A resposta de "quanto custa o ps5?" ("3.500", "uns 3 mil", "3500 em 10x"), virada na pergunta inteira. */
export function precoDaCompra(texto: string, e: Esperando | undefined, conversa: { at: string }[], agora: Date): string | null {
  if (!e?.compra) return null;
  const em = Date.parse(e.em);
  if (agora.getTime() - em > VALE_POR.gasto || conversa.some((m) => Date.parse(m.at) > em + 15_000)) return null;
  // no áudio o preço vem falado: "novecentos", "mil e duzentos"
  const f = valorFalado(texto);
  const m = f.match(/^(?:(?:e|eh|custa|ta|esta|sai|fica|por|uns|umas|mais ou menos|acho que|cerca de|na faixa de|r\$|,)\s*)*(\d[\d.,]*(?:\s?(?:mil|k)\b)?)(?: reais| conto| contos| pila| pau)?((?: |, ?)(?:em |de |ou )?(?:ate )?\d{1,2} ?(?:x|vezes|parcelas)(?: (?:sem juros|de \d[\d.,]*))?|(?: |, ?)(?:a vista|parcelad[oa]|no pix|mais ou menos))?$/);
  return m ? `posso comprar ${e.nome.replace(/^os? /i, "um ").replace(/^as? /i, "uma ")} de ${m[1].replace(/[.,]$/, "")}${(m[2] ?? "").replace(/ mais ou menos$/, "")}?` : null;
}
/** Quanto tempo a resposta curta ainda é daquela pergunta. */
const VALE_POR = { entrada: 20 * 3600_000, gasto: 2 * 3600_000 };

/** O pedido que o "sim" confirma, lido como se a pessoa tivesse escrito. */
function feito(pedido: string, hoje: string, d: Partial<Doc>): Intent[] {
  const j = lerMeuJeito(pedido);
  if (j) return [{ kind: "jeito", pedido: j }];
  const s = lerSeparacao(pedido, sabeParaSeparar({ recurring: [], ...d }));
  if (s?.tipo === "separar") return [{ kind: "separar", pedido: s }];
  const f = lerFontesInteiro(pedido);
  return f?.completo ? [{ kind: "fontes", fontes: f.fontes }] : parseMessage(pedido, hoje);
}

/** "já, e gastei 20 no mercado": o que a resposta faz, e o que veio junto. Null: não é uma resposta com mais alguma coisa. */
function comOResto(texto: string, hoje: string, responde: (t: string) => RespostaEsperada | null): [Intent[], Intent[]] | null {
  const m = texto.match(/^\s*([^,;.\n]{1,40}?)(?:\s*[,;.\n]\s*(?:(?:e|mas)\s+)?|\s+e\s+)(\S.{3,})$/i);
  const ja = m ? responde(m[1]) : null, mais = ja && "intents" in ja ? parseMessage(m![2], hoje) : [];
  return ja && "intents" in ja && mais.length && mais.every((i) => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && i.valor) ? [ja.intents, mais] : null;
}

/** O que fazer com a resposta: os pedidos, ou uma frase (que pode deixar outra pergunta no ar). */
export type RespostaEsperada = { intents: Intent[]; /** a pergunta não foi respondida, e continua no ar */ continua?: true } | { reply: string; espera?: Omit<Esperando, "em">; botoes?: { titulo: string; texto: string }[] };

/**
 * "Quanto foi?" respondido só com o número ("45", "foi 45,90", "caiu 480"), se a pergunta foi a última coisa dita.
 * "ainda não caiu" também responde. Null: a mensagem é outra coisa.
 */
export function respostaDoEsperado(texto: string, d: Pick<Doc, "conversa"> & Partial<Doc>, hoje: string, agora: Date): RespostaEsperada | null {
  const e = d.esperando;
  if (!e) return null;
  const em = Date.parse(e.em);
  if (agora.getTime() - em > (e.entrada || e.sim || e.caiu ? VALE_POR.entrada : VALE_POR.gasto)) return null;
  if (d.conversa.some((m) => Date.parse(m.at) > em + 15_000)) return null;
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  // "Recebi 2.800": o salário de janeiro, o mesmo de antes ou outro dinheiro? "da Ana" completa a frase (fraseCompletada)
  if (e.caiu) {
    const responde = (t: string): RespostaEsperada | null => { const r = respostaDoQueCaiu(t, { ...e, caiu: e.caiu! }); return r && "texto" in r ? { intents: [pedidoDaResposta(e.caiu!, r.texto, hoje) ?? parseMessage(r.texto, hoje)].flat() } : r; };
    const so = responde(texto), junto = so ? null : comOResto(texto, hoje, responde);
    if (so) return so;
    // "não, recebi 2800 da Ana": é o mesmo dinheiro, agora com o nome, e soma uma vez só
    const mesmo = (l: Intent[], de = /^/) => l.some((i) => i.kind === "recebimento" && i.valor === e.caiu!.valor && de.test(i.de));
    if (junto) return { intents: mesmo(junto[0], /^outr[oa]s?\b/i) && mesmo(junto[1]) ? junto[1] : junto.flat() };
    // "não é de janeiro, gastei 40 no mercado": o gasto entra, e a pergunta continua
    const afirma = oQueNega(texto)?.afirma, mais = afirma ? parseMessage(afirma, hoje) : [];
    if (!mais.length || !mais.every((i) => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && i.valor)) return null;
    return { intents: mais, ...(mesmo(mais) ? {} : { continua: true as const }) };
  }
  if (e.compra || e.frase) return null;
  if (e.nao && /^(?:nao|n)(?: e(?: [oa] mesm[oa](?: conta)?)?)?$|^(?:nao,? )?(?:(?:e|foi) )?outr[oa](?: (?:conta|gasto|coisa))?$/.test(f)) return { intents: feito(e.nao, hoje, d) };
  if (e.sim && /^(?:nao|n|nao(?: precisa| quero| obrigad[oa]|,? deixa(?: assim)?)|deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?|como (?:esta|ta)|agora nao|nao agora|depois|(?:e |era |foi )?(?:so|apenas) (?:o )?precos?|(?:ainda )?nao gastei(?: nada| ainda)?)$/.test(f)) return { reply: "Certo, fica como está." };
  if (e.sim) return /^(?:sim|s|ss|isso|isso mesmo|pode|pode sim|pode ser|quero|quero sim|claro|tira|pode tirar|ok|aham|uhum|por favor|sim por favor|manda|faz isso)$/.test(f) ? { intents: feito(e.sim, hoje, d) } : null;
  if (e.separa) return null;
  // "é o que você recebe ou o que você paga?", respondido por escrito
  if (e.ou) return /^(?:eu |ja )*(?:paguei|gastei|saiu|foi (?:um )?gasto|foi eu que paguei)$/.test(f) ? { intents: feito(e.ou.saiu, hoje, d) } : /^(?:eu |ja )*(?:recebi|ganhei|entrou|caiu)$/.test(f) ? { intents: feito(e.ou.entrou, hoje, d) } : null;
  if (e.faixa) {
    const x = faixaDita(f);
    return x ? { intents: [{ kind: "fontes", fontes: [{ nome: e.nome, dias: [], fixo: false, de: x[0], ate: x[1] }] }] } : null;
  }
  if (e.entrada && !e.fixo && /^(?:(?:ainda )?nao(?: caiu| recebi| veio| entrou)?(?: ainda)?|ainda nao(?: caiu)?|nada ainda|nao caiu nada|atrasou|vai atrasar|so amanha|amanha)$/.test(f)) return { reply: `Tudo bem. Quando cair, é só me dizer quanto foi.` };
  const m = f.match(/^(?:(?:sim|ja|foi|foram|eram|era|caiu|cairam|veio|vieram|entrou|deu|ficou|custou|paguei|gastei|recebi|uns|umas|mais ou menos|por|em|r\$|,)\s*)*(\d[\d.,]*(?:\s?mil|\s?k)?)(?: reais| conto| contos| pila| pau)?(?: hoje| agora)?$/);
  const v = m ? parseValor(m[1].replace(/[.,]$/, "")) : null;
  if (!v || v <= 0) return null;
  return { intents: [e.fixo ? { kind: "ganhoFixo", descricao: e.nome, valor: v, dia: e.fixo.dia } : e.entrada ? { kind: "recebimento", de: e.nome, valor: v } : { kind: "gasto", valor: v, descricao: e.nome, data: hoje, noCartao: false }] };
}

/** "geralmente entre 500 e 1200", "uns 800", "de 1 a 3 mil": de quanto a quanto. Null: fala de outra coisa. */
export function faixaDita(f: string): [number, number] | null {
  const m = f.match(/^(?:(?:geralmente|normalmente|costuma|vir|vem|vai|varia|fica|ficar|em media|media|mais ou menos|as vezes|entre|de|uns|umas|cerca|na faixa|por volta|depende|mas|ah|olha|r\$|,)\s*)*(\d[\d.,]*)(\s?(?:mil|k)\b)?(?: reais)?(?:\s*(?:a|ate|e|ou|-)\s*(?:r\$ ?)?(\d[\d.,]*)(\s?(?:mil|k)\b)?(?: reais)?)?(?: por mes| no mes| cada vez| mais ou menos)?$/);
  if (!m) return null;
  const v = (n: string | undefined, mil?: string) => { const x = n ? parseValor(n.replace(/[.,]$/, "")) : null; return x == null ? null : mil ? x * 1000 : x; };
  const b = v(m[3], m[4]);
  // "de 1 a 3 mil": o "mil" do fim vale para os dois
  const a = v(m[1], m[2] ?? (m[4] && Number(m[1].replace(",", ".")) < 100 ? m[4] : undefined));
  if (!a || a < 10 || (b != null && b < 10)) return null;
  return b == null ? [a, a] : [Math.min(a, b), Math.max(a, b)];
}

/** "para de me perguntar" (calar) e "pode me perguntar" (voltar). */
export function pedidoDeSilencio(texto: string): "calar" | "voltar" | null {
  const f = fold(semInternetes(texto)).replace(/[?!.,]+/g, " ").replace(/\s+/g, " ").trim().replace(/ (?:toda hora|o tempo todo|todo dia|direto|sempre)$/, "");
  if (f.length > 70) return null;
  if (/^(?:por favor )?(?:nao (?:precisa|quero que (?:voce|vc)?) ?(?:ficar )?(?:me )?pergunt\w+(?: mais)?(?: nada)?|nao me pergunt\w+(?: mais)?(?: nada)?(?: disso)?|(?:para|pare|parar|chega) de (?:ficar )?(?:me )?pergunt\w+(?: (?:as |essas |tantas? )?coisas?| tudo)?|nao (?:puxa|puxe) assunto)(?: por favor)?$/.test(f)) return "calar";
  if (/^(?:(?:por favor|cara|po|meu) )?(?:(?:ja )?(?:para|pare|parar|chega) (?:de |com )?(?:ficar )?(?:me )?(?:encher|perturb\w+|incomod\w+|enche)(?: (?:o |meu )?(?:saco|paciencia))?|(?:para|pare|parar|chega) (?:de |com )(?:mandar |fazer |essas |tant[ao]s? |as |ficar mandando )*pergunt\w+|me deixa? (?:em paz|quiet[oa]|sossegad[oa])|nao (?:me )?(?:enche|perturba|incomoda)(?: (?:o |meu )?saco)?|(?:eu )?nao quero(?: mais)?(?: que)?(?: (?:voce|vc|tu))?(?: fique| ficar)? ?(?:me )?(?:pergunt\w+|receber (?:essas |mais |suas )*pergunt\w+|puxando assunto|puxe assunto)(?: (?:essas|estas|tantas|mais|as|sobre|coisas|nada|isso|disso|perguntas|toda|hora|todo|dia))*|nao (?:me )?(?:manda|mande|faz|faca|mandar|fazer)(?: mais)?(?: essas| nenhuma| mais)* pergunt\w+(?: mais)?)(?: por favor)?$/.test(f)) return "calar";
  if (/^(?:pode|volta a|volte a) (?:voltar a )?(?:me )?pergunt\w+(?: de novo| as coisas| sim)?$/.test(f)) return "voltar";
  return null;
}
