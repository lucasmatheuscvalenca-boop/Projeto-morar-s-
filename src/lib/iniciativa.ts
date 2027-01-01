// A iniciativa do banqueiro: a pergunta que ele faz por conta própria, na hora certa. São cinco:
//  1. o retorno combinado: a pessoa contou que "sexta vou negociar o cartão" e, na sexta, ele pergunta como foi;
//  2. o dinheiro que costuma cair hoje (comissão, reembolso): pergunta se caiu e quanto;
//  3. como ela separa o dinheiro: uma vez só, para quem já usa o app há alguns dias (separar.ts);
//  4. a compra que ela ia fazer no cartão, no dia seguinte ao combinado: foi comprada?
//  5. o que ficou em aberto no mês que acabou, tudo numa mensagem só, nos primeiros dias do mês novo.
// Uma por dia, no máximo, de dia, e nunca por cima de uma conversa. A pessoa pode calar ("para de me perguntar").
// Função pura (sem servidor), testada em tests/iniciativa.test.ts. Quem manda é rodarIniciativa.ts.
import { respostaDoQueFaltou, type Refaz } from "./absurdo";
import { comecoAtivo } from "./comeco";
import { addDays, addMonths, daysInMonth, diaLocal, monthKeyOf, monthName, nationalHolidays, weekday } from "./dates";
import { nomeCurto } from "./beneficio";
import { categorizar } from "./categorias";
import { comArtigo, comMaiuscula, minusc, oNomeDela } from "./coordenador";
import { comODestino, oQueNega, pedidoDaResposta, respostaDoQueCaiu, type Caiu } from "./caiuQual";
import { emReais } from "./conversaLivre";
import { jeitoDeEscrever } from "./daPraGastar";
import { diaDoGasto } from "./diaDoGasto";
import { vencidasDeAntes } from "./contasAbertas";
import { aindaVem, computeAll, valorNoMes, type Bill, type Dataset } from "./finance";
import { ehDaFonte, lerFontesInteiro, quedasDoMes } from "./fontes";
import { ganhosDeAntes } from "./ganhosDeAntes";
import { lerMeuJeito } from "./meuJeito";
import { money, parseValor } from "./money";
import { NAO_FOI_PAGA, perguntou, respostaComMaisDela, respostaDaParte, terminaPerguntando, totalComMaisDela, type PagouQuanto } from "./parteDaConta";
import { datasetOf } from "./repo";
import { confereOTotal } from "./totalDaFatura";
import { contasFaladas, perguntaDasContas, type ContaPerguntada } from "./conferir";
import { lerSeparacao, sabeParaSeparar } from "./separar";
import { lerDiaNovo, numerosDaPergunta, parseMessage, type DiaNovo, type Intent } from "./parser";
import type { Doc } from "./store";
import { bestMatch, fold, semInternetes } from "./text";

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
  /** a resposta pode ser só o valor ("480" vira o recebimento desta fonte), ou o "sim" e o "não" da compra (`comprou`) */
  espera?: Omit<Esperando, "em">;
  /** respostas prontas para tocar */
  botoes?: { titulo: string; texto: string }[];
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
export function escolherIniciativa(d: DocIniciativa, ds: Pick<Dataset, "incomes"> & Partial<Dataset>, hoje: string, hora: number, agora: Date): Iniciativa | null {
  if (!podePuxarAssunto(d, hoje, hora, agora)) return null;
  // o combinado vem primeiro; se o dia passou sem dar (avisos desligados, sem agendamento), ainda vale por 2 dias
  const r = (d.retornos ?? []).filter((x) => x.data <= hoje && x.data >= addDays(hoje, -2)).sort((a, b) => a.data.localeCompare(b.data))[0];
  if (r && semResposta(d) < 2) return { chave: `retorno:${r.id}`, titulo: "Como foi?", texto: r.pergunta, retorno: r.id };
  const virada = semResposta(d) < 2 ? daVirada(d, ds, hoje) : null;
  if (virada) return virada;
  const compra = semResposta(d) < 2 ? daCompra(d, hoje) : null;
  if (compra) return compra;
  // no fim de semana e no feriado o banco não paga: a pergunta fica para o dia útil seguinte
  if (hora < HORA_DO_DINHEIRO || semResposta(d)) return null;
  return doDinheiro(d, ds, hoje) ?? daSeparacao(d, hora);
}

/** Nos primeiros dias do mês, para dar tempo de quem recebeu outra pergunta no dia 1. */
const DIAS_DA_VIRADA = 5, NOMES_NA_VIRADA = 5, ACABOU = " acabou, e ficou sem resposta:";
/**
 * O mês acabou e ela não disse se pagou isto ou se recebeu aquilo: uma mensagem só, com tudo junto, quanto é e o que mandar (Lucas,
 * 30/12). O que ela já disse (a conta que vai pagar dia 10, a comissão que mudou para o dia 20) não entra.
 */
function daVirada(d: DocIniciativa, ds: Partial<Dataset>, hoje: string): Iniciativa | null {
  const mes = addMonths(monthKeyOf(hoje), -1), chave = `virada:${mes}`;
  if (Number(hoje.slice(8)) > DIAS_DA_VIRADA || d.sent.includes(chave) || !ds.months?.some((m) => m.key === mes)) return null;
  const c = computeAll(ds as Dataset, hoje);
  const contas = vencidasDeAntes(c, hoje).filter((a) => a.mes === mes && !(a.ref in (d.aindaDevo ?? {}))), ganhos = ganhosDeAntes(c, hoje).filter((i) => i.month === mes).map((i) => ({ nome: i.descricao, valor: i.falta }));
  if (!contas.length && !ganhos.length) return null;
  const nomeDele = monthName(mes).toLowerCase(), curto = (x: { nome: string }) => minusc(nomeCurto(x.nome));
  const lista = (l: { nome: string; valor: number }[], um: string, muitos: string) => {
    const resto = l.slice(NOMES_NA_VIRADA), n = [...l.slice(0, NOMES_NA_VIRADA).map((x) => `*${curto(x)}* (${money(x.valor)})`), ...(resto.length ? [`mais ${resto.length} ${resto.length > 1 ? muitos : um} (${money(resto.reduce((s, x) => s + x.valor, 0))})`] : [])];
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n.at(-1)}` : n[0];
  };
  // só frases que existem para ela, e cada uma, mandada de volta, funciona
  const manda = [
    ...(contas.length ? [contas.length > 1 ? "já paguei todas" : `já paguei ${oNomeDela(curto(contas[0]))} de ${nomeDele}`] : []), ...(ganhos.length ? [`${comArtigo(curto(ganhos[0]))} caiu`] : []),
    contas.length ? `vou pagar ${oNomeDela(curto(contas[0]))} dia 10` : `${comArtigo(curto(ganhos[0]))} só cai dia 10`,
  ].map((x) => `*${x}*`);
  // o botão diz o mês: amanhã, e com a de janeiro também em aberto, continua sendo a de dezembro
  const todas = `paguei ${contas.map(curto).join(", ").replace(/, ([^,]*)$/, " e $1")} de ${nomeDele}`;
  return {
    chave,
    titulo: `${comMaiuscula(nomeDele)} acabou`,
    texto: [
      `${comMaiuscula(nomeDele)}${ACABOU}`,
      ...(contas.length ? [`A pagar: ${lista(contas, "conta", "contas")}`] : []), ...(ganhos.length ? [`A receber: ${lista(ganhos, "recebimento", "recebimentos")}`] : []),
      `Passei para ${monthName(hoje).toLowerCase()}, para não sumir. Como ficou? Mande ${manda.slice(0, -1).join(", ")} ou ${manda.at(-1)}.`,
    ].join("\n"),
    espera: { nome: "", entrada: false, um: [...contas.map((a) => `paguei ${curto(a)} de ${nomeDele}`), ...ganhos.map((i) => `recebi ${curto(i)} de ${nomeDele}`)].slice(0, 40), comoFicou: true },
    botoes: [
      ...(contas.length && todas.length <= 200 ? [{ titulo: contas.length > 1 ? "Já paguei todas" : "Já paguei", texto: todas }] : []),
      ...(ganhos.length === 1 ? [{ titulo: "Já caiu", texto: `recebi ${curto(ganhos[0])} de ${nomeDele}` }] : []),
    ],
  };
}

/** "O tênis de R$ 200,00 foi comprado?"; do que não é coisa de comprar, "Você gastou os R$ 200,00 de mercado?". */
export function perguntaDaCompra(b: Pick<Bill, "conta" | "valor" | "month" | "dia" | "createdAt">): string {
  const v = money(b.valor), dia = diaDoGasto(b);
  if (/^gasto(?: previsto)?$/.test(fold(b.conta).trim())) return `Você gastou os ${v} previstos para ${dia.slice(8, 10)}/${dia.slice(5, 7)} no cartão?`;
  if (["Mercado", "Alimentação", "Transporte", "Lazer", "Viagem"].includes(categorizar(b.conta))) return `Você gastou os ${v} de ${minusc(b.conta)} no cartão?`;
  const nome = comArtigo(b.conta), varios = /^[oa]s /.test(nome), a = /^a/.test(nome);
  return `${comMaiuscula(nome)} de ${v} ${varios ? "foram" : "foi"} comprad${a ? "a" : "o"}${varios ? "s" : ""}?`;
}
/** Ela ia comprar no cartão e o dia passou: pergunta uma vez por compra. Sem resposta, continua reservado na fatura. */
function daCompra(d: DocIniciativa, hoje: string): Iniciativa | null {
  const chave = (b: Bill) => `comprou:${b.id}:${diaDoGasto(b)}`;
  const b = (d.bills ?? []).filter((x) => aindaVem(x) && diaDoGasto(x) < hoje && !d.sent.includes(chave(x))).sort((x, y) => diaDoGasto(x).localeCompare(diaDoGasto(y)))[0];
  if (!b) return null;
  const nome = b.conta.toLowerCase();
  return {
    chave: chave(b), titulo: `${b.conta}: comprou?`, texto: perguntaDaCompra(b), espera: { nome: b.conta, entrada: false, comprou: b.id },
    botoes: [{ titulo: "Sim", texto: `paguei ${nome}` }, { titulo: "Não", texto: `apaga o gasto ${nome}` }],
  };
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
    texto: `${nome} ${!caiHoje.previsto ? "costuma cair" : caiHoje.data === hoje ? "deve entrar" : "devia entrar"} ${caiHoje.data === hoje ? "hoje" : `dia ${Number(caiHoje.data.slice(8, 10))}`}. Já caiu? Me diz quanto foi que eu ponho no seu mês.`,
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
  /** a oferta da parte da irmã: de que conta ela é */
  daConta?: string;
  /** "é a mesma conta?": o "não" também faz alguma coisa (cadastra como outra) */
  nao?: string;
  /** "é o que você recebe ou o que você paga?": o que cada resposta faz */
  ou?: { entrou: string; saiu: string };
  /** "posso comprar um ps5?" sem o preço: a resposta é quanto custa */
  compra?: true;
  /** "como você separa o seu dinheiro?": a resposta é a divisão dela (separar.ts) */
  separa?: true;
  /** "São contas de todo mês, ou só desta vez?": as que ela falou, e ainda não foram anotadas (conferir.ts) */
  contas?: ContaPerguntada[];
  /** "já caiu?" e "já pagou?": cada coisa perguntada, com o pedido que dá baixa nela ("recebi ana", "paguei natação") */
  um?: string[];
  /** "Qual muda para dia 10: Luz ou Internet?": o dia que ela já disse. A resposta (uma delas, ou todas de `um`) muda a data, e nunca dá baixa */
  muda?: DiaNovo;
  /** "Como ficou?", do mês que virou: "a comissão" ou "sim" sozinho não diz se caiu, e o app pergunta em vez de dar baixa */
  comoFicou?: true;
  /** "quanto você já pagou?": a resposta é uma parte, e o resto continua em aberto */
  parte?: true;
  /** "O tênis de R$ 200,00 foi comprado?": o previsto no cartão de que o app perguntou */
  comprou?: number;
  /** "Esses R$ 35,00 são do tênis ou de outro gasto?": o valor que ela mandou sozinho */
  quanto?: number;
  /** "Foi dia 25 ou hoje?": o pedido dela, que só falta o dia (a fatura muda) */
  qualDia?: Intent;
  /** "Não entendi o dia. Foi quando?", "Não entendi o valor. Quanto foi?": os pedidos dela, que só esperam isso (absurdo.ts) */
  refaz?: Refaz;
  /** "Era o tênis que você ia comprar sexta?": o gasto anotado agora e o previsto */
  era?: { novo: number; previsto: number };
  /** "essa parcela já está nas suas contas do mês?": a dívida de que se fala (dividaNoMes.ts) */
  divida?: string;
  /** ela tinha perguntado "e se eu pagar 300 a mais?": a resposta vem depois do Sim ou do Não */
  extra?: number;
  /** "Essa é a de janeiro?": o mês que o sim paga, e quanto */
  adianta?: { mes: string; valor: number };
  /** "Qual destas é a parcela?": as contas mostradas, na ordem */
  qual?: number[];
  /** "De onde veio: Salário ou outro dinheiro?": o dinheiro que caiu, e o que cada resposta faz (caiuQual.ts) */
  caiu?: Caiu;
  /** o dinheiro da pergunta ainda não foi anotado: "desfazer" só desiste dela */
  semAnotar?: true;
  /** "Posso mudar?": o plano de quem lê, que só espera o sim dela (mudancas.ts) */
  plano?: import("./mudancas").PlanoEsperando;
  /** "Você pagou as duas, ou era só a de janeiro?": o pagamento que só espera isso (trocaDeMes.ts) */
  duas?: Extract<Intent, { kind: "pagar" }>;
  /** "Foi só uma parte, ou o aluguel ficou em R$ 500,00?": o que ela pagou, que ainda não foi marcado (parteDaConta.ts) */
  pagou?: PagouQuanto;
  /** falta um pedaço da frase ({v}: o valor; {dia}: o dia): a resposta completa, e a frase inteira é lida de novo */
  frase?: string;
  /** na pergunta do total da fatura: quanto ela tem aqui, e o total bem menor que ela mandou e o app perguntou se é isso mesmo (totalDaFatura.ts) */
  tinha?: number;
  confere?: string;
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
export function fraseCompletada(texto: string, e: Esperando | undefined, conversa: { at: string }[], agora: Date, hoje = diaLocal(agora.toISOString())): string | null {
  if (!e?.frase) return null;
  const em = Date.parse(e.em);
  if (agora.getTime() - em > VALE_POR.entrada || conversa.some((m) => Date.parse(m.at) > em + 15_000)) return null;
  // "sim?", "deu 55?", depois de "A fatura toda deu R$ 55,00?": ela perguntou de volta, e pergunta não troca o total
  if (e.confere && (perguntou(texto) || /^\s*[^\s?]+\s*\?+\s*$/.test(texto))) return null;
  // ("55 mesmo", "isso, 55 mesmo": é o total, e virava um gasto de R$ 55,00)
  const f = e.confere ? valorFalado(texto).replace(/^(?:(?:sim|isso|e|eh|foi|deu|so)[ ,]+)*(?=[\d.,]+(?: reais)? (?:mesmo|sim|isso)\b)/, "").replace(/(?<=\d(?: reais)?),? (?:(?:mesmo|sim|isso)[ ,]*)+$/, "") : valorFalado(texto);
  if (e.confere && /^(?:sim|s|ss|isso|isso mesmo|deu|deu sim|foi|e isso|ok|aham|uhum|certo|pode)$/.test(f)) return e.confere;
  // "me lembra de pagar o condomínio" → "Para quando?" → "dia 10", "amanhã às 9h", "sexta"
  if (e.frase.includes("{quando}")) {
    const m = f.replace(/[.!]+$/, "").match(/^(?:(?:pode ser|e|eh|no|na|pra|para|la pelo|so)[ ,]+)*(?:(?:o )?(?:dia )?(\d{1,2})|(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|hoje|amanha|depois de amanha|(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?))((?:,? (?:de (?:manha|tarde|noite)|(?:as|a) \d{1,2}(?:[:h]\d{0,2})?(?: horas?)?))?)$/), dia = Number(m?.[1] ?? 1);
    if (!m || dia < 1 || dia > 31) return null;
    // só o número é o próximo dia com ele
    const mes = monthKeyOf(hoje), quando = m[1] ? `${m[1]}/${Number((dia >= Number(hoje.slice(8, 10)) ? mes : addMonths(mes, 1)).slice(5))}` : m[2];
    return (m[3] ? e.frase.replace(/\{quando\}.*$/, "{quando}") : e.frase).replace("{quando}", quando + m[3]);
  }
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
/** A pergunta ainda está no ar: faz pouco tempo, e nada foi dito depois dela. */
function valeAinda(e: Esperando, conversa: { at: string }[], agora: Date): boolean {
  const em = Date.parse(e.em);
  return agora.getTime() - em <= (e.entrada || e.sim || e.um || e.comprou || e.qualDia || e.pagou || e.refaz || e.caiu || e.contas ? VALE_POR.entrada : VALE_POR.gasto) && !conversa.some((m) => Date.parse(m.at) > em + 15_000);
}

/** "Todo mês", "só desta vez", "todo mês, menos a escola": as contas de que o app perguntou, já do jeito que ele anota. A deste mês é a do dia que ainda vai chegar. */
export function respostaDasContas(texto: string, e: Esperando | undefined, conversa: { at: string; de?: string; texto?: string }[], agora: Date, hoje: string): Intent[] | null {
  if (!e?.contas) return null;
  const f = fold(texto).replace(/[*.!]+/g, "").trim(), em = Date.parse(e.em);
  // o botão tocado depois de outro assunto, ou no dia seguinte, ainda é desta pergunta: a lista não tinha sido anotada, e "só desta vez" ouvia "Certo". (Com outra pergunta igual no meio, é dela)
  const botao = /^(?:todo mes|so desta vez)$/.test(f) && agora.getTime() - em < 72 * 3600_000 && !conversa.some((x) => x.de === "banqueiro" && Date.parse(x.at) > em + 15_000 && /de todo mês, ou/.test(x.texto ?? ""));
  if (!botao && !valeAinda(e, conversa, agora)) return null;
  // "sim" não diz qual das duas: pergunta de novo
  if (/^(?:sim|nao|ss?|isso(?: mesmo)?|ok|pode(?: ser)?|certo|as duas|ambas|tod[ao]s|tudo)$/.test(f)) return [perguntaDasContas(e.contas)];
  const m = f.match(/^(?:(?:sim|e|eh|sao|tudo|tod[ao]s|ambas|as duas|contas?|de)[ ,]+)*(?:(todo mes|todos os meses|mensa(?:l|is)|fix[ao]s?|sempre)|(?:(?:so|por) )?(?:d?essa|n?essa|d?esta|uma) vez|so (?:d?es[st]e|neste) mes)(?:,? (?:sim|mesmo|as duas|tod[ao]s))?(?:,? (?:menos|exceto|tirando|fora) (?:[oa]s? )?(.+))?$/);
  const fora = m?.[2]?.split(/,? e (?:[oa] )?|, (?:[oa] )?/).map((x) => e.contas!.find((c) => fold(c.nome) === x)) ?? [];
  if (!m || fora.includes(undefined)) return null;
  hoje = diaLocal(e.em); // o dia que ainda vai chegar é contado de quando ela mandou a lista
  return e.contas.map((c): Intent => {
    if (Boolean(m[1]) !== fora.includes(c)) return { kind: "contaFixa", conta: c.nome, valor: c.valor, dia: c.dia, parcelas: null };
    const mes = c.dia >= Number(hoje.slice(8)) ? monthKeyOf(hoje) : addMonths(monthKeyOf(hoje), 1);
    if (c.minha) return { kind: "valorDaConta", conta: c.nome, valor: c.valor, data: hoje, vem: mes, dia: c.dia };
    return { kind: "contaAvulsa", conta: c.nome, valor: c.valor, data: `${mes}-${String(Math.min(c.dia, daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5))))).padStart(2, "0")}` };
  });
}
/** O pedido que o "sim" confirma, lido como se a pessoa tivesse escrito. */
function feito(pedido: string, hoje: string, d: Partial<Doc>): Intent[] {
  const j = lerMeuJeito(pedido);
  if (j) return [{ kind: "jeito", pedido: j }];
  const s = lerSeparacao(pedido, sabeParaSeparar({ recurring: [], ...d }));
  if (s?.tipo === "separar") return [{ kind: "separar", pedido: s }];
  const f = lerFontesInteiro(pedido);
  return f?.completo ? [{ kind: "fontes", fontes: f.fontes }] : parseMessage(pedido, hoje);
}

const TUDO = "tudo|todos|todas|ambos|ambas|(?:os|as) (?:dois|duas|tres|quatro|cinco)", CAIU = "caiu|cairam|recebi|entrou|entraram|pagou|pagaram|(?:ta|esta) na conta", PAGUEI = "paguei|pagamos|quitei|pag[ao]s?|quitad[ao]s?";
/** "as duas" depois de três coisas, ou "todas" com um dinheiro no meio: não dá para saber de quais ela fala. */
const quantas = (dito: string): number | null => { const n = ["dois", "tres", "quatro", "cinco"].findIndex((x) => dito.endsWith(x)); return /(?:duas|amb[ao]s)$/.test(dito) ? 2 : n < 0 ? null : n + 2; };
const naoDaPara = (dito: string, sao: { entrada: boolean }[], verbo: boolean): boolean => (quantas(dito) ?? sao.length) !== sao.length || (!verbo && /^todas$/.test(dito) && sao.some((x) => x.entrada) && sao.some((x) => !x.entrada));
/** O nome da pergunta, com o artigo que vier antes. */
const nomeNoTexto = (n: string) => `(?:(?:o dinheiro|os|as|o|a) )?(?:d[aeo]s? )?${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
interface RespostaDoDia { sim: boolean; tudo: boolean; /** como ela disse: "todas", "as duas" */ dito: string; caiu: boolean; paguei: boolean; nomes: number[]; so: boolean; metade: boolean; parte: boolean; valor: number | null; data?: string; /** o dia que ela disse ainda vem */ vem?: DiaNovo }
/** A resposta ao "já caiu?" e ao "já pagou?", pedaço por pedaço. O que sobra sem nome diz que a mensagem é outra coisa: null. */
function lerRespostaDoDia(f: string, nomes: string[], hoje: string, /** a pergunta é do mês que passou: "dia 30", em 1/1, é o de dezembro */ deAntes = false): RespostaDoDia | null {
  let s = ` ${f.replace(/,(?!\d)|(?<!\d),|;/g, " ")} `.replace(/\s+/g, " ").replace(/ /g, "  ");
  const tira = (re: string): RegExpMatchArray | null => {
    const m = s.match(new RegExp(` (?:${re.replace(/ /g, " +")}) `));
    if (m) s = s.replace(new RegExp(` (?:${re.replace(/ /g, " +")}) `, "g"), " ");
    return m;
  };
  const r: RespostaDoDia = { sim: false, tudo: false, dito: "", caiu: false, paguei: false, nomes: [], so: false, metade: false, parte: false, valor: null };
  const jeito = nomes.map((n, i) => ({ i, n: fold(n).trim() })).sort((a, b) => b.n.length - a.n.length);
  for (const { i, n } of jeito) if (n && tira(nomeNoTexto(n))) r.nomes.push(i);
  r.nomes.sort((a, b) => a - b); // na ordem da pergunta
  tira("(?:no|em|com|por|pelo) (?:pix|dinheiro|debito|boleto)");
  r.metade = Boolean(tira("(?:a )?metade(?: (?:dele|dela|do valor))?"));
  r.parte = Boolean(tira("(?:uma |a )?part(?:e|inha)(?: (?:dele|dela|do valor))?|(?:um )?(?:pouco|pouquinho|pedaco)"));
  r.dito = tira(TUDO)?.[0].trim().replace(/ +/g, " ") ?? ""; r.tudo = r.dito !== "";
  r.so = Boolean(tira("so|apenas|somente"));
  r.caiu = Boolean(tira(CAIU));
  tira("(?:na|em)(?: minha)? conta");
  const dia = tira("(?:no )?dia (\\d{1,2})|(ontem)|(anteontem)|(hoje)"), comMes = deAntes && !dia ? tira("(?:(?:no )?dia )?(\\d{1,2})/(\\d{1,2})") : null;
  if (dia) r.data = dia[2] ? addDays(hoje, -1) : dia[3] ? addDays(hoje, -2) : dia[4] || Number(dia[1]) > Number(hoje.slice(8)) || !Number(dia[1]) ? undefined : `${hoje.slice(0, 8)}${dia[1].padStart(2, "0")}`;
  if (deAntes && dia?.[1] && Number(dia[1]) > Number(hoje.slice(8))) r.data = diaQueJaFoi(Number(dia[1]), Number(addMonths(monthKeyOf(hoje), -1).slice(5)), hoje);
  if (comMes) r.data = diaQueJaFoi(Number(comMes[1]), Number(comMes[2]), hoje);
  const vem = dia?.[1] && Number(dia[1]) > Number(hoje.slice(8)) ? lerDiaNovo(`dia ${dia[1]}`, hoje) : comMes ? lerDiaNovo(`${comMes[1]}/${comMes[2]}`, hoje) : null;
  if (vem?.dia && dataDe(vem) > hoje) r.vem = vem;
  r.paguei = Boolean(tira(PAGUEI));
  // o número escrito por extenso só depois: "as duas" é quantas, e não quanto
  s = ` ${fold(numerosDaPergunta(s.replace(/\s+/g, " ").trim()))} `.replace(/ /g, "  ");
  const v = tira("(?:uns |umas |r\\$(?: )?)?(\\d[\\d.]*(?:,\\d{1,2})?)(?: (?:reais|real|conto|contos))?");
  r.valor = v ? parseValor(v[1]) : null;
  const foi = tira("foi|foram|deu|veio|vieram|ta|tao|esta|estao");
  r.sim = Boolean(tira("sim|s|ss|ja|isso|aham|uhum|claro")) || Boolean(foi);
  tira("eu|opa|ele|ela|eles|elas|certinho|e|mas");
  return s.trim() || !(r.sim || r.tudo || r.caiu || r.paguei || r.nomes.length || r.metade || r.parte || r.valor || r.data) ? null : r;
}

/** Conta e recebimento com o mesmo nome: "o aluguel caiu" é o que ela recebe, e "paguei o aluguel", a conta. */
const doVerbo = (itens: { nome: string; entrada: boolean }[], i: number, caiu: boolean): number => {
  if (itens[i].entrada === caiu) return i;
  const n = ` ${fold(itens[i].nome).trim()} `, j = itens.findIndex((x) => x.entrada === caiu && ` ${fold(x.nome).trim()} `.includes(n));
  return j < 0 ? i : j;
};
interface Pedaco { nomes: number[]; tudo: string | null; paguei: boolean; caiu: boolean; sim: boolean; nao: boolean; /** o verbo veio antes do nome */ antes: boolean; /** ligado ao de trás por "e" */ e: boolean; data?: string; usado?: true }
/**
 * "já paguei todas e a comissão caiu", "todas menos a luz", "paguei a luz e a internet, a comissão não": o que ela disse de cada coisa,
 * pedaço por pedaço. "duvida": é disto que ela fala, e não dá para saber de qual. Null: tem outro assunto na mensagem.
 */
function emPedacos(f: string, itens: { nome: string; entrada: boolean }[], hoje: string, deAntes: boolean): { foi: { i: number; data?: string }[]; nao: number[] } | "duvida" | null {
  let s = ` ${f.replace(/,(?!\d)|(?<!\d),|;/g, " , ")} `.replace(/\s+/g, " ").replace(/ /g, "  ");
  const troca = (re: string, por: string | ((m: string[]) => string)) => { s = s.replace(new RegExp(` (?:${re.replace(/ /g, " +")}) `, "g"), (...m) => ` ${typeof por === "string" ? por : por(m as string[])} `); };
  for (const { i, n } of itens.map((x, i) => ({ i, n: fold(x.nome).trim() })).sort((a, b) => b.n.length - a.n.length)) if (n) troca(nomeNoTexto(n), `#${i}`);
  troca("(?:no )?dia (\\d{1,2})|(\\d{1,2})/(\\d{1,2})|(ontem)|(anteontem)|(hoje)", ([m, dia, d, mes, ontem, ante, agora]) => {
    if (agora) return "";
    const n = Number(dia), quando = ontem ? addDays(hoje, -1) : ante ? addDays(hoje, -2) : mes ? diaQueJaFoi(Number(d), Number(mes), hoje) : n > Number(hoje.slice(8)) ? (deAntes ? diaQueJaFoi(n, Number(addMonths(monthKeyOf(hoje), -1).slice(5)), hoje) : undefined) : diaQueJaFoi(n, Number(hoje.slice(5, 7)), hoje);
    return quando ? `@${quando}` : m.trim();
  });
  troca("(?:no|em|com|por|pelo) (?:pix|dinheiro|debito|boleto)|(?:na|em) minha conta", "");
  troca("(?:todas )?as contas", "*contas"); troca("nenhum|nenhuma|nada", "nao *tudo"); troca(TUDO, (m) => `*${m[0].trim().replace(/ +/g, "_")}`);
  troca("menos|exceto|tirando|fora", ", falta"); troca("falta(?:m|ou|ram)?(?: so)?(?: pagar| cair)?", "nao"); troca("mas|so|apenas|somente", ",");
  troca(CAIU, "C"); troca(PAGUEI, "P"); troca("sim|s|ss|ja|isso|aham|uhum|claro|foi|foram|deu|ta|tao|esta|estao", "S"); troca("nao|nem", "N"); troca("eu|opa|ele|ela|eles|elas|certinho|tambem|ainda|que", "");
  const novo = (e: boolean): Pedaco => ({ nomes: [], tudo: null, paguei: false, caiu: false, sim: false, nao: false, antes: false, e }), vazio = (x: Pedaco) => !x.nomes.length && !x.tudo && !x.paguei && !x.caiu && !x.sim && !x.nao && !x.data;
  const l = [novo(false)];
  for (const t of s.trim().split(/\s+/)) {
    const x = l[l.length - 1];
    if (t === "," || t === "e") { if (vazio(x)) x.e = x.e && t === "e"; else l.push(novo(t === "e")); continue; }
    if (t[0] === "#") x.nomes.push(Number(t.slice(1))); else if (t[0] === "*") { if (x.tudo) return "duvida"; x.tudo = t.slice(1).replace(/_/g, " "); } else if (t[0] === "@") x.data = t.slice(1);
    else if (t === "P" || t === "C" || t === "N" || t === "S") { x[t === "P" ? "paguei" : t === "C" ? "caiu" : t === "N" ? "nao" : "sim"] = true; if (!x.nomes.length && !x.tudo) x.antes = true; }
    else return null;
  }
  if (vazio(l[l.length - 1])) l.pop();
  const coisas = l.reduce((n, x) => n + x.nomes.length + (x.tudo ? 1 : 0), 0), duvida = coisas > 1 ? "duvida" : null;
  const diz = (x: Pedaco) => x.paguei || x.caiu || x.sim || x.nao || x.tudo != null, serve = (i: number, x: Pedaco) => x.paguei === x.caiu || itens[doVerbo(itens, i, x.caiu)].entrada === x.caiu;
  // o nome solto é do pedaço vizinho: do que está ligado por "e", ou do único em que ele cabe
  for (let k = 0; k < l.length; k++) {
    const x = l[k];
    if (diz(x) || !x.nomes.length) { if (!diz(x)) return duvida; continue; }
    let a = k - 1, b = k + 1;
    while (a >= 0 && !diz(l[a])) a--;
    while (b < l.length && !diz(l[b])) b++;
    const cabe = (y: Pedaco | undefined) => (y && x.nomes.every((i) => serve(i, y)) ? y : null), tras = cabe(l[a]), frente = l[b] && !(l[b].antes && (l[b].nomes.length || l[b].tudo)) && !(l[b].tudo && !l[b].nao) ? cabe(l[b]) : null;
    const juntoDeTras = l.slice(a + 1, k + 1).every((y) => y.e), juntoDaFrente = l.slice(k + 1, b + 1).every((y) => y.e);
    const dele = !tras || !frente ? tras ?? frente : tras.nao === frente.nao || (juntoDeTras && !juntoDaFrente) ? tras : juntoDaFrente && !juntoDeTras ? frente : null;
    if (!dele) return duvida;
    if (x.data && dele === tras) dele.data ??= x.data;
    Object.assign(x, { paguei: dele.paguei, caiu: dele.caiu, nao: dele.nao, sim: true, data: x.data ?? dele.data }); dele.usado = true;
  }
  // "recebi o aluguel e paguei a luz", de quem paga um aluguel e recebe outro
  for (const x of l) if (x.paguei !== x.caiu) x.nomes = x.nomes.map((i) => doVerbo(itens, i, x.caiu));
  // "recebi tudo menos o aluguel": o que falta é do verbo de trás
  for (const [k, x] of l.entries()) if (x.nao && x.paguei === x.caiu) { const y = [...l.slice(0, k).reverse(), ...l.slice(k + 1)].find((y) => y.paguei !== y.caiu); if (y) x.nomes = x.nomes.map((i) => doVerbo(itens, i, y.caiu)); }
  const foi = new Map<number, string | undefined>(), nao = new Set<number>(), dito = new Set(l.flatMap((x) => x.nomes));
  for (const x of l) {
    if (x.nomes.length && x.tudo) return duvida;
    for (const i of x.nomes) { if (x.nao ? foi.has(i) : nao.has(i)) return duvida; if (x.nao) nao.add(i); else foi.set(i, x.data); }
    if (x.nomes.length || (!x.tudo && (x.usado || (x.sim && !x.paguei && !x.caiu && !x.nao)))) continue;
    // "todas", ou só o verbo: as que ele alcança e que ela não disse pelo nome
    const sao = itens.map((y, i) => ({ ...y, i })).filter((y) => (x.tudo === "contas" ? !y.entrada : x.paguei === x.caiu || y.entrada === x.caiu));
    if (!sao.length || (x.tudo && x.tudo !== "contas" && naoDaPara(x.tudo, sao, x.paguei || x.caiu)) || (!x.tudo && (!(x.paguei || x.caiu) || (x.caiu && !x.nao && sao.filter((y) => !dito.has(y.i)).length > 1)))) return duvida;
    for (const { i } of sao) if (!dito.has(i)) { if (x.nao ? foi.has(i) : nao.has(i)) return duvida; if (x.nao) nao.add(i); else foi.set(i, x.data); }
  }
  // (de "recebi tudo menos o aluguel", podendo ser só ele, fica o que falta)
  return foi.size || (nao.size && l.some((x) => x.tudo && !x.nao)) ? { foi: [...foi].map(([i, data]) => ({ i, ...(data ? { data } : {}) })).sort((a, b) => a.i - b.i), nao: [...nao].sort((a, b) => a - b) } : null;
}

/** O dia dito, no ano em que ele já foi. O que não existe ("31/11"), não. */
function diaQueJaFoi(dia: number, mes: number, hoje: string): string | undefined {
  const y = Number(hoje.slice(0, 4)), md = `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`, data = `${`${y}-${md}` <= hoje ? y : y - 1}-${md}`;
  return Number.isNaN(Date.parse(data)) || addDays(data, 0) !== data ? undefined : data;
}
/** " de dezembro", no fim do nome: a pergunta era do que ficou em aberto num mês que passou. */
const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro", DO_MES = new RegExp(` de (?:${MESES})$`);

/** Quanto falta daquilo que o app perguntou se já caiu ou se já pagou. Null: não dá para saber (o que varia, a fatura). */
function quantoFaltava(nome: string, entrada: boolean, d: Partial<Doc>, hoje: string): number | null {
  const dito = fold(nome).match(DO_MES)?.[0], mes = dito ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => addMonths(monthKeyOf(hoje), -k)).find((m) => dito === ` de ${fold(monthName(m))}`) ?? monthKeyOf(hoje) : monthKeyOf(hoje);
  const n = fold(nome).replace(DO_MES, "").replace(/^o /, "").trim(), e = (x: string) => fold(x).trim() === n || fold(x).trim().startsWith(`${n} `);
  if (entrada) {
    const i = (d.incomes ?? []).find((x) => x.month === mes && x.status !== "Recebido" && e(x.descricao));
    return i ? Math.round(((i.ganhoManual ?? i.valorSistema ?? 0) - (i.valorRecebido ?? 0)) * 100) / 100 || null : null;
  }
  const r = (d.recurring ?? []).find((x) => x.semana == null && e(x.conta));
  return (r ? valorNoMes(r, mes) : (d.bills ?? []).find((b) => !b.pago && (!dito || b.month === mes) && e(b.conta))?.valor) || null;
}

const NAO_AINDA = "(?:(?:nao|n|ainda nao|atrasou|vai atrasar|nem)[ ,]+)*(?:mas |e )?(?:eu |ele |ela |acho que |so |somente )*";
/** "só recebo dia 8", "não, vou pagar dia 10", "semana que vem", "só dia 30": outro dia, que ainda vem. Só o dia ("dia 5"), se já passou, é quando foi. */
function outroDia(f: string, hoje: string): { recebe: boolean; paga: boolean; para: DiaNovo } | null {
  const m = f.match(new RegExp(`^${NAO_AINDA}(?:(vou receber|recebo|vai cair|vao cair|cai|caem|vai entrar|entra|vai vir|vem|(?:vao )?me pagam?)|((?:vou (?:conseguir )?|consigo )pagar|pago)|(?:vai )?fica(?:r)?|passa|muda)?(?: (?:ele|ela|isso))? ?(.+)$`)), para = m && lerDiaNovo(m[3], hoje);
  if (!m || !para || (para.dia != null && dataDe(para) <= hoje)) return null;
  return !m[1] && !m[2] && /^dia \d+$/.test(f) && Number(f.slice(4)) <= Number(hoje.slice(8)) ? null : { recebe: Boolean(m[1]), paga: Boolean(m[2]), para };
}
const dataDe = (x: DiaNovo): string => `${x.mes}-${String(x.dia).padStart(2, "0")}`;
interface ItemDaPergunta { pedido: string; nome: string; entrada: boolean }
/** "o seguro do carro", de quem tem as contas Seguro e Carro: é o seguro. O carro só diz de quê, e não é outra conta. */
function semComplemento(f: string, itens: { nome: string }[], d: Partial<Doc>): string {
  const todos = [...itens.map((x) => semO(x.nome)), ...(d.recurring ?? []).map((x) => x.conta), ...(d.bills ?? []).filter((x) => !x.pago).map((x) => x.conta), ...(d.incomes ?? []).filter((x) => !x.auto).map((x) => x.descricao)];
  const nomes = [...new Set(todos.map((x) => fold(x).replace(DO_MES, "").trim()).filter(Boolean))].sort((a, b) => b.length - a.length), um = nomes.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return um ? f.replace(new RegExp(`(?<![a-z0-9])(${um})( de (?:${MESES}))? d[aeo]s? (?:${um})(?![a-z0-9])`, "g"), (m: string, x: string, mes = "") => (nomes.includes(m) ? m : x + mes)) : f;
}
const umItem = (pedido: string): ItemDaPergunta => ({ pedido, nome: pedido.slice(7), entrada: pedido.startsWith("recebi ") });
const semO = (nome: string) => nome.replace(/^o /, "");
const emLista = (l: ItemDaPergunta[], ou: string) => { const n = l.map((x) => comMaiuscula(semO(x.nome))); return n.length > 1 ? `${n.slice(0, -1).join(", ")} ${ou} ${n.at(-1)}` : n[0]; };
const espera = (l: ItemDaPergunta[], parte = false): Omit<Esperando, "em"> => ({ nome: "", entrada: false, um: l.map((x) => x.pedido), ...(parte ? { parte: true as const } : {}) });
/** Na dúvida, pergunta de qual. Com um nome só, ou com um valor no meio, não há o que escolher: que ela mande uma coisa de cada vez. */
const naDuvida = (l: ItemDaPergunta[], texto: string): RespostaEsperada => (l.length < 2 || /\d/.test(fold(texto).replace(/\bdia \d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d+)?/g, "")) ? { intents: [{ kind: "desconhecido", texto }], continua: true, duvida: true } : { ...perguntaQual(l), duvida: true });
/** Ela falou de uma parte, e não dá para saber de qual. */
const perguntaQual = (l: ItemDaPergunta[]) => ({ reply: `Qual: ${emLista(l, "ou")}? Se foi tudo, mande *tudo*.`, espera: espera(l), botoes: l.slice(0, 3).map((x) => ({ titulo: `${x.entrada ? "Caiu" : "Paguei"}: ${comMaiuscula(semO(x.nome))}`.slice(0, 20), texto: x.pedido })) });
/** "Qual muda para dia 10 de janeiro?": guarda o dia, para a resposta mudar a data. O nome sozinho dava baixa na conta, e no que ainda não caiu. */
function perguntaQualMuda(itens: ItemDaPergunta[], para: DiaNovo, /** ela só disse "sim" */ curta = false): RespostaEsperada {
  const dito = `${para.dia ? `dia ${para.dia} de ` : ""}${monthName(para.mes).toLowerCase()}`;
  return {
    reply: curta ? `Qual delas: ${emLista(itens, "ou")}? Se for tudo, mande *tudo*.` : `Qual muda para ${dito}: ${emLista(itens, "ou")}? Ainda não mudei nada.`,
    espera: { nome: "", entrada: false, um: itens.map((x) => x.pedido), muda: para },
    botoes: itens.slice(0, 3).map((x) => ({ titulo: comMaiuscula(semO(x.nome)).slice(0, 20), texto: x.entrada ? `${semO(x.nome)} passa para ${dito.replace(/^dia /, "")}` : `vou pagar ${semO(x.nome)} ${dito}` })),
  };
}
/** Os pedidos que mudam estes de data. Null: algum deles não está mais em aberto. */
function mudaPara(itens: ItemDaPergunta[], para: DiaNovo, d: Partial<Doc>, hoje: string): { intents: Intent[] } | null {
  const mes = monthKeyOf(hoje), abertos = (d.incomes ?? []).filter((i) => !i.auto && i.status !== "Recebido" && i.month <= mes), comMes = (i: { descricao: string; month: string }) => `${i.descricao} de ${monthName(i.month)}`;
  const ids: number[] = [], fontes: string[] = [];
  for (const nome of itens.filter((x) => x.entrada).map((x) => semO(x.nome))) {
    const livres = abertos.filter((y) => !ids.includes(y.id)), i = livres.find((y) => fold(comMes(y)) === fold(nome)) ?? bestMatch(nome, [...livres].sort((a, b) => b.month.localeCompare(a.month)), (y) => y.descricao), fonte = i ? undefined : (d.fontes ?? []).find((y) => ehDaFonte(nome, y));
    if (i) ids.push(i.id); else if (fonte) fontes.push(fonte.id); else return null;
  }
  const contas: Intent[] = itens.filter((x) => !x.entrada).map((x) => ({ kind: "contaStatus", conta: semO(x.nome), tipo: "adiar", para }));
  return { intents: [...contas, ...(ids.length || fontes.length ? [{ kind: "adiarGanhos" as const, ids, fontes, tudo: false, ...para }] : [])] };
}
/** O que muda de data, com o dia que ela disse: a conta, ou o recebimento. Com mais de um na pergunta, qual. Null: ela não disse outro dia. */
function respostaComDia(f: string, itens: ItemDaPergunta[], d: Partial<Doc>, hoje: string): RespostaEsperada | null {
  const novo = outroDia(f, hoje), cabem = novo ? itens.filter((x) => (novo.recebe ? x.entrada : novo.paga ? !x.entrada : true)) : [];
  if (!novo || !cabem.length) return null;
  return cabem.length > 1 ? perguntaQualMuda(cabem, novo.para) : mudaPara(cabem, novo.para, d, hoje);
}

/** De dois dias, o que ainda vem está mais perto de hoje que o que já foi. */
const maisPerto = (vem: string, foi: string, hoje: string) => Date.parse(vem) - Date.parse(hoje) < Date.parse(hoje) - Date.parse(foi);
const JA_FOI = new RegExp(`\\b(?:${CAIU}|${PAGUEI}|veio|vieram)\\b`), AINDA_VAI = "vou (?:conseguir )?pagar|consigo pagar|vou receber|recebo|(?:vai|vao) cair|cai|caem|muda|passa|passam|fica|ficam";
/** De quais ela fala, o que mais ela disse, e a frase sem isso: "a luz, mas dia 12" é a luz, e sobra "dia 12". */
function quaisEDia(f: string, itens: ItemDaPergunta[]): { sao: number[]; tudo: string; resto: string } {
  const nomes = itens.map((x) => fold(semO(x.nome)).trim()), doMes = nomes[0].match(DO_MES)?.[0];
  let s = ` ${f.replace(/,(?!\d)|(?<!\d),|;/g, " ")} `.replace(/\s+/g, " ").replace(/ /g, "  ");
  const tira = (re: string) => { const m = s.match(new RegExp(` (?:${re.replace(/ /g, " +")}) `)); if (m) s = s.replace(m[0], " "); return m?.[0].trim().replace(/ +/g, " ") ?? ""; };
  const curtos = nomes.map((n, i) => (doMes && nomes.every((x) => x.endsWith(doMes)) ? { i, n: n.slice(0, -doMes.length), mes: `(?:${doMes})?` } : { i, n, mes: "" }));
  const sao = curtos.sort((a, b) => b.n.length - a.n.length).filter(({ n, mes }) => n && tira(nomeNoTexto(n) + mes)).map((x) => x.i), tudo = tira(`(?:${TUDO})(?: el[ae]s)?`);
  tira(`(?:(?:eu|ela|ele|elas|eles) )?(?:so )?(?:${AINDA_VAI}|pago|mude|mudar|passar|pode(?: ser| mudar)?|quero(?: mudar)?)`);
  for (let x = " "; x;) x = tira("mas|e|so|apenas|somente|sim|isso|por favor|entao|tambem|eu|a conta d[aeo]");
  return { sao, tudo, resto: s.replace(/\s+/g, " ").trim() };
}
/** "vou pagar a luz dia 10", "a comissão só cai dia 10", com a pergunta no ar: o nome e o dia que ainda vem. */
function nomeComDia(f: string, itens: ItemDaPergunta[], d: Partial<Doc>, hoje: string): RespostaEsperada | null {
  if (!new RegExp(`\\b(?:${AINDA_VAI})\\b`).test(f)) return null;
  const { sao, tudo, resto } = quaisEDia(f, itens), para = sao.length && !tudo && resto ? lerDiaNovo(resto, hoje) : null;
  // "a pensão eu pago dia 10", e a pensão da pergunta é a que ela recebe
  if (/\bvou conseguir pagar\b/.test(f) && sao.some((i) => itens[i].entrada)) return null;
  return para && (para.dia == null || dataDe(para) > hoje) ? mudaPara(itens.filter((_, i) => sao.includes(i)), para, d, hoje) : null;
}
/** "pago o gás dia 10" é o que ela vai pagar. "o gás pago dia 10" pode ser os dois: vale o dia 10 mais perto, o que passou ou o que vem. */
const aindaPaga = (t: string, hoje: string): boolean => {
  const dia = Number(t.match(/\bpago (?:.* )?dia (\d{1,2})\b(?!\/| de)/)?.[1] ?? 0), h = Number(hoje.slice(8)), mes = monthKeyOf(hoje), dias = (m: string) => Number(addDays(`${addMonths(m, 1)}-01`, -1).slice(8)), antes = dias(addMonths(mes, -1));
  if (!dia || dia === h) return false;
  return /^pago (?:[ao] )?#/.test(t.trim()) || (dia > h ? dia > antes || dia - h <= h + antes - dia : dias(mes) - h + dia <= h - dia);
};
const SEMANA = "segunda|terca|quarta|quinta|sexta|sabado|domingo";
const TUDO_PAGO = `(?:${PAGUEI}) (?:${TUDO})|(?:${TUDO}) (?:(?:ja|foi|ta|esta) )*pag[ao]s?`;
/** "Hoje pago a luz", "hoje eu vou pagar a luz e o gás", "a luz pago hoje": é o que ela ainda vai pagar, e a conta ficava paga. Quais são, ou null. ("O aluguel pago hoje" pode ser o que já foi.) */
function hojePago(f: string, itens: ItemDaPergunta[]): ItemDaPergunta[] | null {
  const m = f.length > 120 || !itens.length ? null : f.match(/^(?:(?:sim|nao|so|e|mas)[ ,]+)*(?:hoje|hj),? (?:(?:eu|so|ainda) )*(?:pago|vou (?:conseguir )?pagar) (.+)$/) ?? f.match(/^(?:(?:sim|nao|so|e|mas|eu)[ ,]+)*pago (.+?) (?:(?:so|ainda) )*(?:hoje|hj)(?: ainda| mesmo)?$/) ?? f.match(/^(?:(?:sim|nao|so|e|mas)[ ,]+)*(a .+?) (?:(?:eu|so) )*pago (?:so )?(?:hoje|hj)(?: ainda| mesmo)?$/), q = m && quaisEDia(m[1], itens);
  return q && q.sao.length && !q.tudo && !q.resto && q.sao.every((i) => !itens[i].entrada) ? q.sao.map((i) => itens[i]) : null;
}
/** "amanhã pago o gás", "o gás pago na segunda", "o gás pago dia 10 de janeiro": com o dia dito assim, o "pago" é o que ela vai pagar, e não o que já foi. */
const pagaEm = (t: string, para: DiaNovo | null, hoje: string): boolean => {
  if (!para || !/(?<!\b(?:foi|ja|ta|esta) )\bpago\b/.test(t) || /\bpassad[ao]\b/.test(t)) return false;
  // (com o mês dito, só o que vem por perto: "pago dia 30 de dezembro", em 1/1, já foi)
  if (new RegExp(`\\d/\\d|\\b(?:de|do|em) (?:${MESES})\\b`).test(t)) return para.dia != null ? dataDe(para) > hoje && dataDe(para) < addDays(hoje, 180) : para.mes > monthKeyOf(hoje) && para.mes < addMonths(monthKeyOf(hoje), 6);
  return new RegExp(`\\b(?:dia \\d{1,2} (?:eu )?pago (?:[ao] )?#|${SEMANA}|amanha|que vem|proxim[ao])`).test(t);
};
/**
 * "só pago dia 10", "eu pago amanhã", "dá pra pagar só dia 10": é o que ela ainda vai pagar, e o app lia o "pago" como já feito. Vira "vou
 * conseguir pagar", que não tem outra leitura. "condomínio pago dia 10", sem o "só" nem o "eu", continua sendo o que já foi, se o dia já
 * passou (`hoje` não vem quando a pergunta é do mês que passou).
 */
const DEPOIS_DE_HOJE = `(?:amanha|depois(?: de amanha|(?! d))|mais tarde|outro dia|(?:n?[ao] )?(?:semana|mes|${SEMANA})(?:[- ]feira)? que vem|(?:n?[ao] )?proxim[ao] (?:semana|mes|${SEMANA}))\\b`;
const oQueVaiPagar = (dita: string, hoje?: string): string => {
  // "o gás é hoje", "o gás é dia 10… e o aluguel eu já paguei"
  const f = dita.replace(/ ?(?:…|\.{2,})/g, ",").replace(/(?<=[a-z]{2})(?<!\b(?:ontem|hoje|amanha)) (?:e|eh|vai ser) (?=(?:so )?(?:hoje|hj|amanha|dia \d{1,2})(?: ?[,;.]| (?:e|mas) |$))/g, " ");
  // (com o valor, "eu pago 380 de condomínio todo dia 6" é a conta do mês, e não o dia que vem)
  const valor = /\d/.test(f.replace(/\bdia \d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d+)?/g, "")), VAI = "vou conseguir pagar";
  if (/\?/.test(f) || (valor && /\btodo (?:mes|dia)\b|\bpor mes\b/.test(f))) return f;
  const s = f.replace(/\bn (?=(?:paguei|recebi|caiu)\b)/g, "nao ").replace(/ (?:so )?(?:quando|se|assim que|depois que) (?:(?:(?:eu|o|a|me|meu|minha) )?(?:\w+ )?)??(?:receber|cair|entrar|puder|der|sobrar|tiver)\b(?: (?:(?:o|a|meu|minha) \w+|dinheiro|salario))?/g, " depois");
  // ela disse quando. ("só paga a luz, falta a internet" é só a luz que está paga)
  const tem = QUANDO.test(s.replace(new RegExp(`\\bfalta[mr]?\\b(?:(?!\\bpag)[^,;.])*|(?<!\\d) de (?:${MESES})\\b`, "g"), ""));
  // o dia sem o mês é o mais perto: em 2/1, "a luz pago dia 30" foi no dia 30 de dezembro; em 28/12, ainda vem. "de dezembro", em janeiro, já foi. (E "a luz paga dia 15" é a que já foi.)
  const porVir = (dia: number) => { const h = Number(hoje!.slice(8)), antes = addMonths(monthKeyOf(hoje!), -1), fim = Number(addDays(`${monthKeyOf(hoje!)}-01`, -1).slice(8)); return dia > h && (dia > fim || dia - h <= h + fim - dia) && !new RegExp(` de ${fold(monthName(antes))}\\b`).test(f); };
  return s.replace(/\b(?:deix[oe]i?|vou deixar) (?:pra|para)(?: eu)? pagar\b|\bpagarei\b|(?<=\bso )(?:consigo|da (?:pra|para)(?: eu)?) pagar\b|\b(?:consigo|da (?:pra|para)(?: eu)?) pagar(?= (?:[^,;.]* )?so (?:dia|\d|n[ao]|em|amanha|depois|semana|mes)\b)/g, VAI)
    .replace(/\b(?:pretendo|quero) pagar\b/g, tem ? VAI : "$&").replace(/(?<=\beu )pago\b/g, tem || !valor ? VAI : "pago")
    .replace(new RegExp(`(?<=\\b(?:so|somente|apenas|gente|nos|que|sempre) )(?:pag[ao]|pagamos)\\b${tem ? "" : "(?= (?:hoje|hj|com|mais|ate|perto)\\b)"}`, "g"), VAI)
    .replace(new RegExp(`(?<!\\b(?:foi|ja|ta|esta) )\\bpago(?= (?:(?:so|somente|apenas) |${DEPOIS_DE_HOJE}))|(?<=^|[,;.] ?|\\b(?:e|mas|porem) )pago(?= [^,;.]*\\b${DEPOIS_DE_HOJE})`, "g"), VAI)
    .replace(/(?<!\b(?:foi|ja|ta|esta) )\bpago(?= dia (\d{1,2})\b(?!\/| de))|(?<=^|[,;.] ?|\b(?:e|mas|porem) )pago(?= [^,;.]*\bdia (\d{1,2})\b(?!\/| de))/g, (m, a?: string, b?: string) => (hoje && !valor && porVir(Number(a ?? b)) ? VAI : m))
    // "paguei tudo menos o gás, pago dia 10", "falta o gás, pago dia 10": é o gás que ela ainda vai pagar
    .replace(/\b((?:menos|exceto|tirando|fora|falta[mr]?|nao paguei) [^,;.]*)[,;.]? (?:(?:e|mas|que|ess[ea]) )?pago (?=dia \d{1,2}\b(?!\/| de))/g, valor ? "$&" : `$1, so ${VAI} `)
    .replace(/\b((?:menos|exceto|tirando|fora) [^,;]*?),? (?:que|ess[ea])(?: eu)? (?=(?:so )?vou conseguir pagar\b)/g, "$1, ").replace(/\b(?:a gente|nos|que) (?=(?:so )?vou conseguir pagar\b)/g, "");
};
const QUANDO = new RegExp(`\\b(?:dia \\d|\\d{1,2}/\\d|amanha|que vem|proxim[ao]|fi(?:m|nal) do mes|depois|mais tarde|outro dia|falta[mr]?\\b|(?:${SEMANA}|${MESES})\\b)`);
/** "a internet só depois", "falta a internet", "depois eu pago a internet": ainda não foi, e não disse o dia. (o nome já saiu da frase) */
const DEPOIS = "(?:depois|mais tarde|outro dia)", AINDA_FALTA = new RegExp(`^(?:(?:(?:so|ainda|agora) )*falta[mr]?(?: (?:so|apenas|pagar|receber|cair))*|(?:so |(?:so )?fica (?:so )?)(?:(?:pra|para|pro) )?${DEPOIS}|${DEPOIS} (?:(?:eu|so) )*(?:pago|vejo|vou (?:conseguir )?(?:pagar|ver)|recebo)|(?:(?:eu|so) )*(?:pago|vejo|vou (?:conseguir )?(?:pagar|ver)|recebo|cai|caem) (?:so )?${DEPOIS}|(?:(?:eu|ainda|mas) )*(?:nao(?: (?:paguei|recebi|caiu|cairam))?|esqueci de pagar)(?: ainda)?)$`);
/** Um pedaço de "paguei a luz, a internet só dia 10": o que já foi, o que ainda vem (com o dia, ou sem), ou só o nome. */
interface Metade {
  sao: number[]; foi?: { data?: string }; vem?: DiaNovo | "sem dia"; /** "falta a internet" */ falta?: true; /** "paguei a luz o gás": o último nome pode ser do pedaço seguinte */ junto?: true;
  /** começa pelo nome ("a luz já paguei"): o nome solto de antes pode ser dele */ antes?: boolean; /** acaba no nome ("paguei a luz"): o solto de depois pode ser dele */ depois?: boolean;
  /** é de receber (true) ou de pagar (false) */ quem?: boolean | null; /** o nome solto com o dia dele: "e a internet ontem" */ dia?: string; /** "falta a luz, só dia 10": o dia fechou a lista */ fim?: true;
}
/**
 * "paguei a luz, a internet só dia 10", "já paguei todas e a comissão só cai dia 10": uma parte já foi, e a outra ainda vem. Cada pedaço é
 * lido com o nome dele: junto, o dia ia para as duas, e as duas ficavam pagas. "duvida": é isso, e não dá para saber de qual. Null: não é isso.
 */
function foiEVem(f: string, ditos: { nome: string; entrada: boolean }[], itens: ItemDaPergunta[], d: Partial<Doc>, hoje: string, /** " de dezembro", se a pergunta é do mês que passou */ doMes = "", /** o dia de "Qual muda para dia 10?": "tudo" responde a ela, e é o dia do que falta */ muda?: DiaNovo): Intent[] | "duvida" | null {
  const soHoje = !QUANDO.test(f) && !/\b(?:nao|vou conseguir pagar)\b/.test(f), HOJE_SEM_VERBO = /^(?:hoje #\d+#|(?:eu )?(?:so )?(?:pago|vou (?:conseguir )?pagar) #\d+# (?:so )?hoje|#\d+#(?: (?:so|eu|fica|vence|pra|para|vou (?:conseguir )?pagar))* hoje)$/;
  if ((soHoje && !/\bh(?:oje|j)\b/.test(f)) || /\b(?:paguei|quitei) (?:so )?(?:a |uma )?(?:metade|parte)\b/.test(f)) return null;
  // o nome vira um número, para o "e" de "água e esgoto" não cortar
  const nomes = ditos.map((_, i) => `#${i}#`), mudos = nomes.map((nome, i) => ({ ...itens[i], nome }));
  // "bom dia, paguei a luz agora há pouco, a internet só dia 20, ok": sem o que não muda nada
  let s = f.replace(/\bhj\b/g, "hoje").replace(/\b(?:(?:ainda|ate|talvez|acho que) )?hoje(?: (?:ainda|mesmo|(?:de|pela|a) (?:manha|tarde|noite)))?(?=[,;.]| (?:e|mas) |$)/g, "hoje").replace(/^(?:(?:sim|(?:ainda )?nao(?=,)|opa|oi|ola|olha|isso|bom dia|boa tarde|boa noite)[ ,!]+)+/, "").replace(/(?:[ ,]+(?:ok|ta|viu|beleza|blz|obrigad[oa]|valeu))+$/, "").replace(/ (?:agora(?: mesmo| ha pouco)?|(?:hoje )?(?:de|pela) (?:manha|tarde|noite)|(?:com|em) atraso)\b/g, "").replace(/\b(?:ficou|ficaram|ficam|(?:vai|vao) ficar)\b/g, "fica"), duvida = false, estranho = false, disse = false;
  const dela = new Set<number>(); // "a água": "a água pago dia 20" (e não "paga") é ela dizendo que ainda vai pagar
  for (const { i, n } of ditos.map((x, i) => ({ i, n: fold(x.nome).trim() })).sort((a, b) => b.n.length - a.n.length)) if (n) s = s.replace(new RegExp(`(?<![a-z0-9#])${nomeNoTexto(n)}${doMes ? `(?:${doMes})?` : ""}(?![a-z0-9#])`, "g"), (m) => { if (/^a /.test(m)) dela.add(i); return nomes[i]; });
  // "paguei todas, só o gás que é hoje", "tudo pago, academia hoje": é a que falta
  const comHoje = s; s = s.replace(new RegExp(`^(${TUDO_PAGO})(?:,? (?:(?:e|mas) )?(?:so|menos|exceto|tirando|fora|(?:so )?falta)|,(?: (?:e|mas))?) (#\\d+#(?:(?:, | e )#\\d+#)*)(?: que)?(?: (?:eu )?(?:pago|vou (?:conseguir )?pagar|fica|vence))?(?: (?:so|pra|para))* hoje$`), "$1, falta $2");
  const faltaHoje = s !== comHoje;
  // "gás hoje consórcio já paguei", "academia segunda aluguel já paguei": sem a vírgula
  s = s.replace(new RegExp(`(#\\d+#(?: so)? (?:hoje|(?:n[oa] )?(?:${SEMANA})(?:[- ]feira)?)) (?=#\\d+#)|(#\\d+# (?:eu )?ja (?:paguei|foi)) (?=#\\d+# (?:so )?(?:hoje|amanha|(?:n[oa] )?(?:${SEMANA})|dia \\d))`, "g"), "$&, ").replace(/ , /g, ", ");
  // "luz ok, gás dia 10", "gás dia 10, luz ok": a luz já foi
  s = s.replace(/(#\d+#) (?:ta )?ok(?=[,;.]| e | mas )/g, "$1 ja foi"); if (/[a-z] (?:ta )?ok$/.test(f)) s = s.replace(/((?:[,;.] ?|dia \d{1,2} (?:e|mas) )#\d+#)(?: ta)?$/, "$1 ja foi");
  // "gás dia 10 escola dia 12 aluguel já paguei": sem a vírgula, o dia fecha o pedaço
  s = s.replace(/(?<=^|[,;.] ?|\b(?:e|mas) |dia \d{1,2} )(#\d+# (?:no )?dia \d{1,2}) (?=#\d+#)/g, "$1, ");
  // "só a luz, o resto só pago dia 10": a luz não é do resto, e pode ser a que ela pagou
  if (/^(?:so )?(?:(?:, | e |, e )?(?:[ao]s? )?#\d+#)+,? (?:(?:e|mas) )?(?:(?:tod[ao]s )?[ao]s (?:outr[ao]s|demais)|(?:todo )?o resto)\b/.test(s)) return soHoje ? null : "duvida";
  // "falta o gás, as outras pago dia 10", com a pergunta do mês que passou no ar: é o que ela vai pagar, e não "as outras pagas"
  if (doMes) s = s.replace(/(\b(?:(?:tod[ao]s )?[ao]s (?:outr[ao]s|demais)(?: contas)?|(?:todo )?o resto)) pago(?= dia (\d{1,2})\b(?!\/| de))/g, (m, quais: string, dia: string) => (/ (?:outr[ao]s|demais)/.test(quais) || aindaPaga(`pago dia ${dia}`, hoje) ? `${quais} vou conseguir pagar` : m));
  // "tudo pago menos o condomínio, que só pago dia 10", "não foi pago", "as outras já paguei", "só pago dia 10: a luz e o gás"
  s = s.replace(new RegExp(`(${TUDO_PAGO}),? (?:menos|exceto|tirando|fora) (?=#)`, "g"), "$1, falta ").replace(/\bfalta (#\d+#) (?=(?:so )?vou conseguir pagar(?! #))/g, "$1 ")
    .replace(/\bnao (?:foi|foram|ta|tao|esta|estao) pag[ao]s?\b/g, "nao paguei").replace(/\b(?:(?:tod[ao]s )?[ao]s (?:outr[ao]s|demais)(?: contas)?|(?:todo )?o resto)\b/g, "todas").replace(/:,? /g, " ");
  // "paguei a luz e a internet só falta o condomínio": sem vírgula, o "falta" começa outro pedaço. "só falta a luz dia 10" é "a luz só dia 10"
  s = s.replace(/(#\d+#(?: (?:ontem|anteontem|hoje))?) +(?=(?:(?:so|ainda|agora) )*falta[mr]? (?:(?:so|apenas|pagar|receber) )*(?:[ao]s? )?#)/g, "$1, ").replace(/(^|[,;.] ?|(?:e|mas|porem) )(?:(?:so|ainda|agora) )*falta[mr]? (?:(?:pagar|receber) )?(#\d+# (?:so )?dia \d)/g, "$1so $2");
  // "só pago o condomínio e o dentista dia 10": o dia é dos dois
  s = s.replace(new RegExp(`\\b(vou (?:conseguir )?pagar|vou receber|recebo) (#\\d+#(?:(?:, | e |, e )#\\d+#)+) ((?:so )?(?:(?:n?[ao] )?dia \\d{1,2}|${DEPOIS_DE_HOJE}))`, "g"), (_, verbo: string, nomes: string, dia: string) => nomes.replace(/#\d+#/g, (n) => `${verbo} ${n} ${dia}`));
  // "não paguei o condomínio nem o dentista": os dois são o que falta
  s = s.replace(/^nem (?=#\d+#,? nem #)/, "nao paguei ");
  if (/\bnao\b.* nem /.test(s)) s = s.replace(/( nem #\d+#) (?=(?:so )?vou (?:conseguir )?pagar\b(?! #))/g, "$1, ").replace(/,? (?:e )?nem (?=#)/g, " e ").replace(/,? (?:e )?nem (?=(?:paguei|recebi|caiu) )/g, ", nao ");
  s = s.replace(/(#\d+# (?:de |por )?(?:r\$ ?)?\d{1,6}),(\d{2})(?= )/g, "$1.$2").replace(/ *(?:[,;]|[.!](?= )) *(?:(e|mas|porem) )?| +(e|mas|porem) +/g, (_, depois?: string, so?: string) => `|${so ?? (depois === "e" || !depois ? "," : depois)}|`);
  // "consórcio já paguei dia 30/12, gás dia 10/01": o mês só repete o dia mais perto, e sai
  if (s.split("|").some((x) => new RegExp(`^#\\d+# (?:no )?(?:dia )?\\d{1,2}(?:/\\d{1,2}| de (?:${MESES})|)$`).test(x)))
    s = s.replace(new RegExp(`\\b(?:dia )?(\\d{1,2})(?:/(\\d{1,2})| de (${MESES}))\\b(?!/)`, "g"), (m, dia: string, n?: string, nome?: string) => {
      const mes = monthKeyOf(hoje), h = Number(hoje.slice(8)), perto = aindaPaga(`pago dia ${dia}`, hoje) ? (Number(dia) > h ? mes : addMonths(mes, 1)) : Number(dia) > h ? addMonths(mes, -1) : mes;
      return Number(perto.slice(5)) === (n ? Number(n) : MESES.split("|").indexOf(nome!) + 1) ? `dia ${dia}` : m;
    });
  const l: Metade[] = [], liga: string[] = [], outro = (i: number) => doVerbo(ditos, i, !ditos[i].entrada) !== i, cabe = (sao: number[], caiu: boolean) => sao.every((i) => ditos[i].entrada === caiu);
  /** de quando é, se já passou: "só dia 15" depois de "paguei a luz dia 10" pode ser o dia em que ela pagou */
  const jaPassou: string[] = [];
  const pagou = new RegExp(`\\b(?:${PAGUEI})\\b`).test(s), caiu = new RegExp(`\\b(?:${CAIU})\\b`).test(s);
  let verboDeTras: boolean | null = pagou === caiu ? null : caiu;
  /** "só pago dia 10", sem ela dizer que pagou ou que caiu alguma coisa: "a creche dia 12", junto, também ainda vem */
  const vaiPagar = /\bvou conseguir pagar\b/.test(s), soVem = !new RegExp(`(?<!\\bnao )\\b(?:${PAGUEI}|${CAIU})\\b`).test(s) && (vaiPagar || /\b(?:vou pagar|vou receber|recebo|cai|caem|cair|fica (?:so )?(?:pra|para|pro))\b/.test(s));
  // "tudo só pago dia 10", "não paguei nada, só pago dia 10": são todas as contas da pergunta
  const todas = vaiPagar ? ditos.flatMap((x, i) => (x.entrada || s.includes(nomes[i]) ? [] : [i])) : [];
  if (todas.length && soVem) s = s.replace(/\b(?:(?:todas )?as contas|nada|nenhum[ao]?(?: del[ae]s)?)\b/g, "todas");
  // um pedaço que já foi, sem ser "a creche paga dia 7": aí, "o gás pago dia 8" é igual a ele, e também já foi
  let longe = false;
  const umaFoi = s.split("|").some((x) => new RegExp(`\\b(?:${PAGUEI}|${CAIU}|foi|foram|ja|sim|ok)\\b`).test(x.replace(/\bpag[ao]s? (?:(?!pag).)*dia \d{1,2}/g, "")) && !new RegExp(`\\b(?:nao|falta[mr]?|so|${AINDA_VAI})\\b`).test(x));
  // "gás dia 10, escola dia 12, aluguel já paguei": o aluguel já foi, e as que têm só o dia ainda vêm, se o dia mais perto é o que vem. Com o dia no
  // que já foi ("paguei a luz dia 5, o gás dia 10"), ou sem o nome ("luz dia 5, gás dia 10, já paguei"), é a lista do que ela pagou
  const partes = s.split("|").filter((_, k) => k % 2 === 0), jaFeitas = partes.filter((x) => new RegExp(`\\b(?:${PAGUEI}|${CAIU}|foi|foram|ja)\\b`).test(x) && !new RegExp(`\\b(?:nao|falta[mr]?|so|${AINDA_VAI})\\b`).test(x));
  const SO_DIA = /^#\d+# (?:no )?dia (\d{1,2})$/, resto = /\b(?:outr[ao]s|demais|resto)\b/.test(f), comDia = new RegExp(`\\d|\\b(?:${SEMANA}|${MESES})\\b`), SO_SEMANA = new RegExp(`^#\\d+# (?:n[oa] )?(?:${SEMANA})(?:[- ]feira)?$`);
  // (o nome que o app não conhece também conta: "gás dia 10, consórcio já paguei". "Tudo pago", sem ser o resto, não)
  const deQuem = (x: string) => x.replace(new RegExp(`\\b(?:${PAGUEI}|${CAIU}|foi|foram|ja|ta|tao|esta|estao|eu|sim|viu|ontem|anteontem|hoje|(?:no|em|com|por|pelo) (?:pix|dinheiro|debito|boleto))\\b`, "g"), " ").trim();
  const feitas = jaFeitas.filter((x) => !HOJE_SEM_VERBO.test(x.trim())), NA_FRENTE = new RegExp(`^(?:(?:eu|ja|sim) )*(?:${PAGUEI}|${CAIU}) `), COM_JA = /^(?:(?:eu|sim) )*ja /;
  // (o dia dela não atrapalha: "consórcio já paguei dia 30, gás dia 10". Com o "paguei" na frente, só se o dia mais perto é o que já passou)
  const semODia = (x: string) => x.replace(/#\d+#/g, "").replace(/\bdia (\d{1,2})\b(?!\/| de)/g, (m, dia: string) => (NA_FRENTE.test(x) && !COM_JA.test(x) && aindaPaga(`pago dia ${dia}`, hoje) ? m : ""));
  const algumaPaga = feitas.some(deQuem) && !feitas.some((x) => !resto && new RegExp(`\\b(?:${TUDO})\\b`).test(x)), umaPaga = algumaPaga && !feitas.some((x) => comDia.test(semODia(x)));
  // "gás hoje, consórcio já paguei": sem o "paguei", é hoje que ela vai pagar. ("paguei o consórcio ontem, o gás hoje" é a lista do que ela pagou)
  // ("já paguei a escola dia 30, gás hoje" também é o que falta. "Paguei a escola dia 30, gás hoje" pode ser a lista: pergunta)
  const pagaHoje = (n: number): "vem" | "duvida" | null => { const x = partes.slice(0, n).find((y) => feitas.includes(y) && NA_FRENTE.test(y) && new RegExp(`\\b(?:ontem|anteontem|hoje|dia \\d|${SEMANA})`).test(y)), ja = COM_JA.test(x ?? ""), noDia = /\bdia \d/.test(x ?? ""); return !algumaPaga ? null : !x || (ja && noDia) ? "vem" : ja || noDia ? "duvida" : null; };
  // "gás 90 dia 10, consórcio já paguei": os 90 são o que ela vai pagar, e davam baixa no gás. Com o valor no meio, pergunta
  const COM_VALOR = new RegExp(`^#\\d+# (?:de |por |deu |veio )?(?:r\\$ ?)?\\d[\\d.]*(?: reais)? (?:(?:so|eu|pago|pra|para|pro|n?[oa]) )*(?:dia (\\d{1,2})|hoje|amanha|(?:${SEMANA})(?:[- ]feira)?)$`), ligas = s.split("|").filter((_, k) => k % 2);
  if (partes.some((x, n) => { const m = x.trim().match(COM_VALOR); return m && pagaHoje(n) && !(ligas[n - 1] === "e" && NA_FRENTE.test(partes[n - 1])) && (!m[1] || aindaPaga(`pago dia ${m[1]}`, hoje)); })) return "duvida";
  if (soHoje && !faltaHoje && !partes.some((x, n) => HOJE_SEM_VERBO.test(x.trim()) && pagaHoje(n))) return null;
  // "paguei o consórcio dia 5, gás dia 10", em 1/1: os dois já foram, ou o gás é para o dia 10? Pergunta
  if (partes.some((x, n) => { const dia = x.match(SO_DIA)?.[1]; return dia && aindaPaga(`pago dia ${dia}`, hoje) && partes.slice(0, n).some((y) => feitas.includes(y) && NA_FRENTE.test(y) && !COM_JA.test(y) && comDia.test(semODia(y))); })) return "duvida";
  // "gás dia 10 e escola dia 12", com a pergunta no ar: cada uma no dia dela. ("gás dia 10 e escola dia 28", em 1/1: a escola já foi, ou ainda vem?)
  const dias = partes.map((x) => x.match(SO_DIA)?.[1]), cadaUma = Boolean(doMes) && dias.length > 1 && dias.every(Boolean) && dias.some((dia) => aindaPaga(`pago dia ${dia}`, hoje));
  let vemPago = cadaUma, eHoje = false;
  for (const [k, pedaco] of s.split("|").entries()) {
    if (k % 2) { liga.push(pedaco); continue; }
    const tudo = todas.length && (soVem || /\bvou conseguir pagar\b/.test(pedaco)) && !/#/.test(pedaco) ? pedaco.match(new RegExp(`\\b(?:${TUDO})\\b`))?.[0] : undefined;
    if (tudo && naoDaPara(tudo, todas.map((i) => ditos[i]), true)) duvida = true;
    const t = tudo ? pedaco.replace(tudo, todas.map((i) => nomes[i]).join(" ")) : pedaco;
    const q = quaisEDia(t, mudos), para = q.sao.length && !q.tudo && q.resto ? lerDiaNovo(q.resto, hoje) : null, semNome = t.replace(/#\d+#/g, " ").replace(/\s+/g, " ").trim();
    const daSemana = semNome.match(new RegExp(`\\b(?:${SEMANA})\\b`)), queVem = /\b(?:que vem|proxim[ao])\b/.test(t), feito = new RegExp(`\\b(?:${PAGUEI}|${CAIU})\\b`).test(t);
    // ("a escola paga dia 28, a luz pago dia 10": a que já foi é a "paga")
    // ("paguei a luz, o gás pago dia 10": o "paguei" diz que o "pago" é o que vem. "a luz já foi, o gás pago dia 10" também, se o 10 que vem é o mais perto)
    const vai = new RegExp(`\\b(?:${AINDA_VAI}${/\b(?:paguei|quitei|recebi|caiu)\b/.test(s) || pagaEm(t, para, hoje) || ((umaFoi || (vaiPagar && !/\bso vou conseguir pagar\b/.test(s)) || /^pago #/.test(t.trim())) && (aindaPaga(t, hoje) || (q.sao.length > 0 && q.sao.every((i) => dela.has(i))))) || (/\bpaga dia \d/.test(s) && q.sao.length > 0 && q.sao.every((i) => dela.has(i))) ? "|(?<!\\b(?:foi|ja|ta|esta) )pago" : ""})\\b`).test(t), so = /\b(?:so|somente|apenas)\b/.test(t), quem = /\b(?:receb|cai\b|caem\b|cair\b|nao cai)/.test(t) ? true : /\b(?:pagar|pago|nao paguei)\b/.test(t) ? false : null;
    // "paguei a luz e a internet o aluguel só dia 10": dois nomes no mesmo pedaço é vírgula que faltou, e a internet não é do dia 10
    const juntos = !tudo && (t.match(/#\d+#/g) ?? []).length > 1, antes = /^(?:(?:[ao]s?|tambem) )*#/.test(t), depois = /#$/.test(t.trim());
    // "falta a internet o gás": sem vírgula, os dois são do que falta
    const deFalta = /^(?:(?:so|ainda|agora) )*falta[mr]? (?:(?:so|apenas|pagar|receber) )*(?:(?:[ao]s? )?#\d+# ?)+$/.test(t);
    const poeVem = (vem: DiaNovo | "sem dia") => { const sao = quem == null ? q.sao : q.sao.map((i) => doVerbo(ditos, i, quem)); if ((juntos && !deFalta) || (quem == null ? sao.some(outro) : !cabe(sao, quem))) duvida = true;
      // "paguei a luz o gás e a escola só dia 10": o gás já foi, ou é do dia 10 com a escola?
      if (l.at(-1)?.junto && antes && (liga.at(-1) === "e" || l.at(-1)!.antes)) duvida = true;
      l.push({ sao, vem, antes, depois, quem, ...(vai && depois && !antes ? { falta: true as const } : {}) });
    };
    // "a luz e o gás eu pago dia 10 recebi o aluguel": o que vai pagar e o que já foi, sem vírgula
    if (juntos && antes && vai && new RegExp(`\\b(?:${PAGUEI}|${CAIU})\\b`).test(t.replace(new RegExp(`\\b(?:${AINDA_VAI}|pago)\\b`, "g"), " "))) return "duvida";
    // "falta a internet, só dia 30", "não paguei a luz e a internet, só pago dia 10", "a luz, só pago dia 10": o dia é da que falta, com as
    // ligadas a ela, e fecha a lista
    const ultima = l.findLastIndex((x) => x.foi || x.vem), de = l[ultima]?.vem === "sem dia" ? ultima : vai ? ultima + 1 : l.length;
    const novo = !q.sao.length && !q.tudo && !feito && l[de] && q.resto ? lerDiaNovo(q.resto, hoje) ?? (AINDA_FALTA.test(semNome) ? "sem dia" : null) : null;
    if (novo) {
      const delas = l.slice(de), deQuem = l[de].quem ?? quem;
      if ((novo !== "sem dia" && novo.dia != null && dataDe(novo) === hoje) || (de > ultima && l[ultima]?.foi) || (deQuem != null && !delas.every((x) => cabe(x.sao, deQuem)))) duvida = true;
      for (const x of delas) Object.assign(x, { vem: novo, quem: deQuem, depois: false, fim: true });
      liga.pop(); continue;
    }
    if (q.sao.length && AINDA_FALTA.test(semNome)) {
      const falta = /^(?:(?:so|ainda|agora) )*falta/.test(semNome);
      // "caiu tudo, falta o aluguel": o de uma conta e o de um recebimento, com o mesmo nome, são o do verbo de trás
      const doDeTras = (i: number) => doVerbo(ditos, i, verboDeTras!);
      if (falta && quem == null && verboDeTras != null && q.sao.some(outro) && q.sao.every((i) => fold(ditos[doDeTras(i)].nome) === fold(ditos[i].nome))) {
        if ((juntos && !deFalta) || (l.at(-1)?.junto && antes && (liga.at(-1) === "e" || l.at(-1)!.antes))) duvida = true;
        l.push({ sao: q.sao.map(doDeTras), vem: muda ?? "sem dia", antes, depois });
      }
      else poeVem(muda && /falta/.test(semNome) ? muda : "sem dia");
      if (/falta|\bnao\b/.test(semNome)) Object.assign(l.at(-1)!, { falta: true, ...(juntos && depois ? { junto: true } : {}) });
      continue;
    }
    const soDia = (umaPaga || cadaUma) && para ? t.trim().match(SO_DIA)?.[1] : undefined, feita = l.findLast((x) => x.foi || x.vem);
    // ("paguei a luz e o gás dia 10", "paguei a luz, o gás e a escola dia 10": o dia é de todas, e já foram)
    if (soDia && !(liga.at(-1) === "e" && feita?.foi && feita.depois)) {
      // em 28/12, sem a pergunta no ar, "paguei o aluguel, gás dia 8", com o gás vencido no dia 8: pagou no dia dele, ou só em janeiro? pergunta
      const noDiaDele = !doMes && Number(soDia) < Number(hoje.slice(8)) && [...(d.recurring ?? []), ...(d.bills ?? [])].some((x) => x.dia === Number(soDia) && q.sao.some((i) => [x.conta, nomeCurto(x.conta)].some((n) => fold(n).trim() === fold(ditos[i].nome).trim())));
      if (!noDiaDele && aindaPaga(`pago dia ${soDia}`, hoje)) { poeVem(para!); continue; }
      const data = dataDe(para!) === hoje ? hoje : lerRespostaDoDia(t, nomes, hoje, true)?.data;
      if (data === hoje) eHoje = true; else if (cadaUma || !data || data < addDays(hoje, -6)) longe = true;
      l.push({ sao: q.sao, antes, depois, quem: null, foi: { data } }); continue;
    }
    const daSemanaSo = SO_SEMANA.test(t.trim()), ehHoje = daSemanaSo || HOJE_SEM_VERBO.test(t.trim()) ? (soVem && !daSemanaSo ? "vem" : pagaHoje(k / 2)) : null;
    if (ehHoje && !(liga.at(-1) === "e" && feita?.foi && feita.depois)) {
      // "academia segunda, aluguel já paguei": a segunda que vem, se é a mais perto. A que passou, ou a de hoje, pode ser o dia em que ela pagou
      if (ehHoje === "duvida" || (daSemanaSo && !(para?.dia != null && dataDe(para) > hoje && maisPerto(dataDe(para), addDays(dataDe(para), -7), hoje)))) { duvida = true; l.push({ sao: q.sao, vem: "sem dia" }); continue; }
      poeVem(daSemanaSo ? para! : "sem dia"); if (!daSemanaSo) Object.assign(l.at(-1)!, { falta: true }); continue;
    }
    if (para && !(feito && !vai) && (para.dia == null || dataDe(para) >= hoje)) {
      // "a internet na sexta", "a internet de fevereiro", sem o "só", pode ser a que ela pagou; "a luz e a internet dia 30", o dia das duas
      const solto = (!queVem || /\bdo (?:proximo )?mes\b/.test(t)) && (para.dia == null || daSemana != null), r = lerRespostaDoDia(t, nomes, hoje, true), comMes = semNome.match(new RegExp(`\\d{1,2}/\\d{1,2}|\\d (?:de|do) (?:${MESES})`));
      if (!vai && !so && !soVem && (solto || r?.data || liga.at(-1) === "e")) return null;
      // com o mês dito, o dia mais perto: "só dia 30 de dezembro", em 1/1, é o que passou
      if (comMes && !vai && para.dia != null) { const [dia, mes] = [para.dia, Number(para.mes.slice(5))], foi = diaQueJaFoi(dia, mes, hoje); if (foi && !maisPerto(dataDe(para), foi, hoje)) return null; }
      else if (!vai && so && para.dia != null && !queVem) { const foi = daSemana ? addDays(dataDe(para), -7) : r?.data; if (foi) jaPassou.push(foi); }
      // "só dia 28", dito no dia 28
      if (para.dia != null && dataDe(para) === hoje) { if (!vai && /\bhoje\b/.test(t)) return null; duvida = true; }
      // "falta a luz, pago o gás dia 10": o "pago" é o que vem
      if (vai && l.length && /^pago #\d+# dia \d{1,2}$/.test(t.trim())) vemPago = true;
      poeVem(para); continue;
    }
    // "a internet só em janeiro", dito em janeiro, "a prestação do carro só dia 20": ainda vem, e o app não sabe ler
    if (q.sao.length && !feito && (QUANDO.test(semNome) || /\bvou conseguir pagar\b/.test(t)) && (so || vai || /\bvence\b/.test(semNome) || (liga.at(-1) !== "e" && new RegExp(DEPOIS).test(semNome)))) { duvida = true; l.push({ sao: q.sao, vem: "sem dia" }); continue; }
    // "paguei a luz na quarta": o dia que passou, como em uma conta só
    const semana = feito && daSemana && !queVem ? t.match(new RegExp(` (?:n[oa] )?(?:${SEMANA})(?:[- ]feira)?(?: passad[oa])?$`)) : null, lido = semana ? parseMessage(`paguei luz${semana[0]}`, hoje)[0] : null;
    const r = lerRespostaDoDia(semana ? t.slice(0, -semana[0].length) : t, nomes, hoje, true), data = lido?.kind === "pagar" ? lido.data : r?.data;
    if (!r || r.metade || r.parte || r.valor != null || (r.vem && !r.data)) { estranho = true; disse ||= feito && !/\bnao\b/.test(t); }
    else if (r.paguei || r.caiu || r.sim || (r.tudo && !muda)) {
      // "o gás pago dia 20", sem outra palavra que diga que já foi, e o dia 20 longe: pode ser o que foi ou o que vem, e baixa só com certeza
      if (data && data < addDays(hoje, -6) && /\bpago (?:.* )?dia \d{1,2}\b(?!\/| de)/.test(t) && !/\b(?:paguei|quitei|pag[ao]s|paga|quitad[ao]s?|ja|foi|foram|ta|tao|esta|estao)\b/.test(t) && !/\bso vou conseguir pagar\b/.test(s)) longe = true;
      // "a escola paga dia 28, o gás pago dia 10", em 1/1: o 28 já foi, e o 10 mais perto ainda vem. Os dois já foram, ou o gás é para o dia 10?
      if (data && aindaPaga(t, hoje) && !/\b(?:paguei|ja|foi|foram|ta|tao|esta|estao)\b/.test(t) && s.split("|").some((x) => x !== t && /\bpag[ao] dia \d/.test(x) && !aindaPaga(x.replace(/\bpaga\b/, "pago"), hoje))) return "duvida";
      // "todas": as que ela não disse pelo nome
      const verbo = r.paguei !== r.caiu, sao = r.tudo ? ditos.flatMap((x, i) => ((!verbo || x.entrada === r.caiu) && !s.includes(nomes[i]) ? [i] : [])) : verbo ? r.nomes.map((i) => doVerbo(ditos, i, r.caiu)) : r.nomes;
      if (!sao.length || (r.tudo ? r.nomes.length > 0 || naoDaPara(r.dito, sao.map((i) => ditos[i]), verbo) : verbo ? !cabe(sao, r.caiu) : sao.some(outro))) duvida = true;
      // "falta o gás e a escola paguei a luz": a escola é da que falta, e não do "paguei"
      // (com os nomes todos antes do verbo, e a que falta já fechada, dá para saber: "o gás só dia 10, a luz a internet já paguei")
      if (juntos && l.at(-1)?.vem && antes && (depois || (l.at(-1)!.depois && !/mas|porem/.test(liga.at(-1) ?? "")))) duvida = true;
      if (l.at(-1)?.junto && l.at(-1)!.vem && antes && liga.at(-1) === "e") duvida = true;
      l.push({ sao, antes, depois, quem: verbo ? r.caiu : null, foi: data ? { data } : {}, ...(juntos && depois ? { junto: true as const } : {}) }); verboDeTras = verbo ? r.caiu : null;
    } else if (r.nomes.length && !r.tudo && (!r.data || (!juntos && / (?:ontem|anteontem|hoje)$/.test(t)))) l.push({ sao: r.nomes, dia: r.data });
    else estranho = true;
  }
  const foram = l.filter((x) => x.foi), vem = l.filter((x) => x.vem);
  if ((longe && (umaFoi || vem.length)) || (eHoje && (vem.length || algumaPaga))) return "duvida";
  // um pedaço que o app não lê: o que ainda vem continua sem ser o que ela pagou
  if (estranho) return (vem.length && (disse || foram.length)) || (vaiPagar && /#\d/.test(s)) ? "duvida" : null;
  // só o que ainda vem: "o condomínio só pago dia 10, a creche falta". Sem o "pago", quem lê é o resto do app
  if (!vem.length || (!foram.length && !soVem && !vemPago)) return vem.length && vaiPagar ? "duvida" : null;
  // "paguei a luz dia 10 e a internet só dia 15", no dia 28: pagou no dia 15, ou vai pagar?
  if (jaPassou.some((x) => foram.some((y) => y.foi!.data && x >= y.foi!.data))) return "duvida";
  // o nome sozinho é do pedaço a que está ligado: "paguei a luz e a internet, a comissão só dia 10". Podendo ser dos dois, não dá para saber
  const serve = (x: Metade, y: Metade | undefined) => !y || y.quem == null || cabe(x.sao.map((i) => doVerbo(ditos, i, y.quem!)), y.quem);
  for (let k = 0; k < l.length; k++) if (!l[k].foi && !l[k].vem) {
    let b = k; while (l[b] && !l[b].foi && !l[b].vem) b++;
    const tras = l[k - 1] as Metade | undefined, frente = l[b] as Metade | undefined, soltos = l.slice(k, b), n = b - k;
    // "paguei a luz e a internet ontem, falta o gás": o "ontem" é das duas, e fecha a lista
    const com = soltos.findIndex((x) => x.dia);
    if (com >= 0) {
      if (!tras?.foi || tras.antes || !soltos.slice(0, com + 1).every((x) => serve(x, tras))) return "duvida";
      tras.foi.data ??= soltos[com].dia;
      for (const x of soltos.slice(0, com + 1)) foram.push(Object.assign(x, { foi: { data: soltos[com].dia }, quem: tras.quem }));
      k += com; continue;
    }
    const elo = (i: number) => liga[k - 1 + i] ?? "", mas = (i: number) => /mas|porem/.test(elo(i));
    /** quantos dos soltos são do pedaço de trás (o resto é do da frente). Null: não dá para saber */
    let corte: number | null = null;
    // "falta a mesada, o bico e a luz já paguei": o bico é de receber, e não cabe no "paguei"
    const cortes = Array.from({ length: n + 1 }, (_, c) => c).filter((c) => soltos.every((x, i) => serve(x, i < c ? tras : frente)));
    if (!tras || !frente) corte = tras ? (tras.foi || tras.falta ? n : null) : frente && (frente.foi || elo(n) === "e" || !foram.length || (frente.falta && frente.antes)) ? 0 : null;
    else if (tras.foi && frente.foi) corte = cortes.length === 1 ? cortes[0] : n;
    else if (tras.vem && JSON.stringify(tras.vem) === JSON.stringify(frente.vem)) corte = n;
    // "falta a luz, o gás, paguei a internet": o "paguei" começa outra coisa, e o gás é da que falta
    else if (!frente.antes) corte = tras.foi || tras.depois ? n : null;
    // (o aluguel que ela paga e o que ela recebe: "falta o gás, o aluguel e a pensão do Pedro caiu")
    else if (soltos.some((x) => x.sao.length > 1 || ((tras.quem === true) !== (frente.quem === true) && x.sao.some(outro)))) corte = null;
    else if (cortes.length === 1) corte = cortes[0];
    // "a luz já paguei, a internet e o gás só dia 10"; com "e a internet, o gás só dia 10", pode ser dos dois
    else if (!tras.depois) corte = elo(0) !== "e" && (tras.antes || tras.fim || elo(n) === "e") ? 0 : null;
    else {
      // cada lista acaba no "e": "paguei a luz e a internet, o gás e a escola só dia 10", "falta a luz, a internet e o gás já paguei"
      const lista = (de: number, ate: number) => ate < de || (elo(ate) === "e" && Array.from({ length: ate - de }, (_, i) => elo(de + i)).every((x) => x !== "e"));
      const cabem = cortes.filter(mas).length ? cortes.filter(mas) : cortes.filter((c) => elo(c) !== "e" && lista(0, c - 1) && lista(c + 1, n));
      corte = cabem.length === 1 && (cabem[0] > 0 || mas(0) || tras.falta || frente.falta) ? cabem[0] : null;
    }
    // "falta a luz e o gás e a internet só dia 10": na dúvida, o gás segue em aberto, sem o dia
    if (corte == null && tras?.vem === "sem dia" && frente?.vem) corte = n;
    if (corte == null || !cortes.includes(corte)) return "duvida";
    for (const [i, x] of soltos.entries()) { const dele = (i < corte ? tras : frente)!; (dele.foi ? foram : vem).push(Object.assign(x, { quem: dele.quem }, dele.foi ? { foi: dele.foi } : { vem: dele.vem })); }
    k = b - 1;
  }
  const todos = l.flatMap((x) => x.sao);
  if (duvida || new Set(todos).size !== todos.length) return "duvida";
  // a que já está paga neste mês não volta a ficar em aberto, nem muda de dia: o app só diz como ela está
  const deste = ` de ${fold(monthName(hoje.slice(0, 7)))}`, paga = (i: number) => { const n = fold(ditos[i].nome).trim(), nome = n.endsWith(deste) ? n.slice(0, -deste.length) : n; return !ditos[i].entrada && (d.recurring ?? []).some((r) => [r.conta, nomeCurto(r.conta)].some((x) => fold(x).trim() === nome) && (d.recurringPaid ?? []).some((p) => p.recurringId === r.id && p.month === monthKeyOf(hoje) && p.pago)); };
  const jaFoi = doMes ? [] : vem.flatMap((x) => x.sao.filter(paga));
  for (const x of vem) x.sao = x.sao.filter((i) => !jaFoi.includes(i));
  const mudam = vem.filter((x) => x.sao.length).map((x) => (x.vem === "sem dia" ? { intents: aindaNao(x.sao.map((i) => itens[i]), doMes) } : mudaPara(x.sao.map((i) => itens[i]), x.vem!, d, hoje)));
  return mudam.some((x) => !x) ? null : [...foram.flatMap((x) => x.sao.map((i) => baixaDe(itens[i], x.foi!.data, hoje))), ...mudam.flatMap((x) => x!.intents), ...jaFoi.map((i): Intent => ({ kind: "contaStatus", conta: itens[i].nome, tipo: "pergunta" }))];
}
/** O que ela disse que ainda não foi: a conta segue em aberto, e o recebimento continua esperando. */
function aindaNao(l: ItemDaPergunta[], doMes: string): Intent[] {
  const semCair = l.filter((x) => x.entrada), eles = semCair.map((x) => `*${comArtigo(minusc(semO(x.nome).slice(0, semO(x.nome).length - doMes.length)))}*`);
  return [
    ...l.filter((x) => !x.entrada).map((x): Intent => ({ kind: "contaStatus", conta: semO(x.nome), tipo: "naoPaguei" })),
    ...(semCair.length ? [{ kind: "naoCaiu" as const, nomes: semCair.map((x) => x.nome), diz: `Tudo bem. Quando ${eles.length > 1 ? `${eles.slice(0, -1).join(", ")} e ${eles.at(-1)} caírem` : `${eles[0]} cair`}, é só me contar.` }] : []),
  ];
}
/** O que ela disse que já foi: a conta sai, e o recebimento entra. */
const baixaDe = (x: ItemDaPergunta, data: string | undefined, hoje: string): Intent => (x.entrada ? { kind: "recebimento", de: x.nome, valor: null, ...(data ? { data } : {}) } : { kind: "pagar", descricao: x.nome, valor: null, data: data ?? hoje });
/**
 * A resposta a "Qual muda para dia 10: Luz ou Internet?": "a luz", "só a internet", "as duas", "todas menos a luz", "a segunda", "a luz, mas
 * dia 12". Muda a data, e nunca dá baixa. "já foi": ela disse que pagou, ou que caiu. Null: é outro assunto.
 */
function qualMuda(f: string, itens: ItemDaPergunta[], para: DiaNovo, d: Partial<Doc>, hoje: string): RespostaEsperada | "já foi" | null {
  if (/^(?:(?:(?:ainda )?nao(?: (?:muda|mexe|precisa|quero|paguei|recebi|caiu))?|n|nem|nenhum[ao]?|nada|esquece|cancela|deixa(?: (?:assim|quieto|pra la|para la|como (?:esta|ta)))?)(?: (?:ainda|isso|d[ao]s (?:dois|duas)|d[ae]l[ae]s))?[ ,]*)+$/.test(f)) return { reply: "Certo, não mudei nada." };
  if (/^(?:(?:sim|s|ss|ja|isso(?: mesmo)?|pode(?: ser| mudar| sim)?|muda|quero|claro|ok|aham|uhum|por favor)[ ,]*)+$/.test(f)) return perguntaQualMuda(itens, para, true);
  const menos = f.match(/^(.+?),? (?:menos|exceto|tirando|fora) (.+)$/);
  // "tudo pago menos a luz": as outras já foram, e a que falta é a que vai para o dia
  if (menos && new RegExp(`\\b(?:${PAGUEI}|${CAIU})\\b`).test(menos[1])) return "já foi";
  const x = quaisEDia(menos?.[1] ?? f, itens), fora = menos ? quaisEDia(menos[2], itens) : null;
  if (fora && (!x.tudo || x.sao.length || !fora.sao.length || fora.tudo || fora.resto)) return null;
  const n = f.match(/^(?:[oa] )?(?:(1|primeir[oa])|(2|segund[oa])|(3|terceir[oa]))(?: opcao)?$/), numero = n ? (n[1] ? 0 : n[2] ? 1 : 2) : -1;
  let { sao, resto } = numero >= 0 && itens[numero] ? { sao: [numero], resto: "" } : x;
  // só um pedaço do nome ("o nubank"), quando é de uma só
  if (!sao.length && !x.tudo && resto) {
    const [, nome, quando] = resto.match(/^(.*?)((?:\b(?:(?:pra|para|no) )?(?:dia \d|amanha|semana que|mes que|proxim)|\d{1,2}\/).*)?$/)!, ditas = nome.split(" ").filter((p) => !/^(?:o|a|os|as|d[aeo]s?|conta|dinheiro|)$/.test(p));
    const cabem = ditas.length ? itens.flatMap((y, i) => (ditas.every((p) => fold(y.nome).split(" ").includes(p)) ? [i] : [])) : [];
    if (cabem.length === 1) { sao = cabem; resto = quando ?? ""; } else if (cabem.length) return perguntaQualMuda(itens, para);
  }
  if (/^(?:ja )?(?:(?:ta|esta|foi) )?(?:tudo|todas|todos|as duas|os dois) pag[ao]s?(?: ja)?$/.test(f)) return "já foi";
  const novo = /^(?:(?:pra|para|pro|o|a|no|na|em|de)\b ?)*$/.test(resto) ? para : lerDiaNovo(resto, hoje);
  if (!novo || (novo.dia != null && dataDe(novo) <= hoje)) {
    if (JA_FOI.test(f)) return "já foi";
    // "a luz não, só a internet": é desta pergunta, e o app não sabe ler
    return (sao.length || x.tudo) && /^(?:(?:nao|n|nem)\b ?)+$/.test(resto) ? { ...perguntaQualMuda(itens, para), duvida: true } : null;
  }
  if (x.tudo && (sao.length ? sao.length !== itens.length : (quantas(x.tudo) ?? itens.length) !== itens.length)) return { ...perguntaQualMuda(itens, novo, true), duvida: true };
  const quais = itens.filter((_, i) => (x.tudo ? !fora?.sao.includes(i) : sao.includes(i)));
  return quais.length ? mudaPara(quais, novo, d, hoje) : perguntaQualMuda(itens, novo);
}

/**
 * A resposta a "O dinheiro de Ana já caiu?", "Você já pagou a natação e o judô?" e "O aluguel ainda aparece em aberto. Já pagou?":
 * "já", "caiu ontem", "sim, 1350", "só a natação", "caiu metade", "já paguei só 40" e "ainda não". Dá baixa no que foi
 * perguntado, com o que ela disse: o valor virava um gasto ou um ganho a mais, com o mesmo item ainda em aberto. Quando não dá
 * para saber de qual é, ou quanto foi, pergunta. Null: a pergunta era outra, ou a mensagem é.
 */
function respostaDoDia(texto: string, e: Esperando, d: Partial<Doc>, hoje: string): RespostaEsperada | null {
  // "só falta o gás", "já foi tudo pago mês passado", "gás hoje, o resto dia 5", em resposta ao "Dezembro acabou, e ficou sem resposta". Quem conversa lê
  // primeiro: "só falta o gás" também pode ser de outro assunto
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim(), dito = !e.comoFicou || f.length > 160 ? f : f.replace(/^(?:(?:sim|agora|entao|ja)[ ,]+)*(?:so|somente|apenas) (?:falta[mr]?|faltou|ficou faltando) (?=[a-z])/, "tudo pago, falta ")
    .replace(new RegExp(`^(?:ja )?(?:(?:foi|foram|ta|tao|esta|estao) (tudo|tod[ao]s) (pag[ao]s?)|(${TUDO_PAGO}))(?: (?:[on]o? |em )?mes passado)?$`), (m, a?: string, b?: string, c?: string) => c ?? `${a} ${b}`)
    .replace(/^([^,;.]{2,60} hoje)(?:, (?:e )?| e | )((?:todo )?o resto|(?:tod[ao]s )?[ao]s (?:outr[ao]s|demais)) (?:(?:so|eu|pago|fica|ficam|vou pagar|pra|para|pro|n?o) )*(dia \d{1,2}|amanha)$/, "$1, $2 vou conseguir pagar $3");
  const r = dito !== f && !respondeOQueFoi(texto, e, d, hoje) ? respondeOQueFoi(dito, e, d, hoje) : null;
  return r ? { ...r, duvida: true } : respondeOQueFoi(texto, e, d, hoje);
}
function respondeOQueFoi(texto: string, e: Esperando, d: Partial<Doc>, hoje: string): RespostaEsperada | null {
  // "luz já paguei, academia cancelei", "a faxina tô devendo uma": a que ela não pagou ficava paga. Aqui, só o que é resposta
  if (NAO_FOI_PAGA.test(fold(texto))) return null;
  const pedidos = e.um ?? (e.sim && /^(?:paguei|recebi) \D+$/.test(e.sim) ? [e.sim] : []);
  const seNaoPassou = pedidos.some((x) => DO_MES.test(fold(x))) ? undefined : hoje, dita = semComplemento(fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim(), pedidos.map(umItem), d)
    // "não paguei nada ainda, vou pagar tudo dia 5" é "não paguei nada, só pago dia 5", que o app já lê
    .replace(/^(?:(?:(?:ainda )?nao(?=,| (?:paguei|nada|nenhum[ao]?|ainda|mas|e) )(?: paguei)?(?: (?:nada|nenhum[ao]?))?|(?:ainda )?nada|nenhum[ao]?)(?: ainda)?,? (?:mas |e )?)?(?:eu )?(?:so )?(?:vou (?:conseguir )?pagar|pago) (?:tudo|tod[ao]s(?: (?:el[ae]s|as contas))?) (?:so )?((?:dia \d|amanha|depois de amanha|semana que vem|n?[ao]? ?proxim)[^,;.]{0,20})$/, "nao paguei nada, so pago $1");
  // (o tamanho é o do que ela escreveu: "vou conseguir pagar" é maior que "pago")
  const f = dita.length > 160 ? dita : oQueVaiPagar(dita, seNaoPassou);
  // "O salário já caiu?", da iniciativa: aqui, só o "metade" (o resto é com quem pergunta "quanto foi?")
  const doValor = !pedidos.length && e.entrada && e.nome && !e.fixo && !e.faixa && (/\b(?:metade|parte)\b/.test(f) || Boolean(outroDia(f, hoje)));
  if ((!pedidos.length && !doValor) || dita.length > (pedidos.length > 1 ? 160 : 60)) return null;
  const itens = (doValor ? [`recebi ${e.nome}`] : pedidos).map(umItem);
  // "paguei a luz" em uma linha e "a internet, o gás só dia 10" na outra: a linha separa
  const linhas = /\n/.test(texto.trim()) ? oQueVaiPagar(semComplemento(fold(texto.trim().replace(/[^\S\n]+/g, " ").replace(/[\s.,;!]*\n[\s•*-]*/g, ", ")).replace(/\s+/g, " ").replace(/[.!]+$/, ""), itens, d), seNaoPassou) : f;
  const caem = itens.filter((x) => x.entrada), pagos = itens.filter((x) => !x.entrada), novo = e.muda && /^[oa] segund[oa]$/.test(f) ? null : respostaComDia(f, itens, d, hoje) ?? nomeComDia(f, itens, d, hoje); // ("a segunda" da pergunta, e não segunda-feira)
  if (novo) return novo;
  const deHoje = e.muda ? null : hojePago(f, itens);
  if (deHoje) return { intents: aindaNao(deHoje, itens.every((x) => DO_MES.test(fold(x.nome))) ? fold(itens[0].nome).match(DO_MES)![0] : "") };
  // "Qual muda para dia 10?": o nome sozinho muda a data. Só dá baixa se ela disser que pagou, ou que caiu
  if (e.muda) { const r = qualMuda(f, itens, e.muda, d, hoje); if (r !== "já foi") return r; }
  if (/^(?:(?:nao|n),? )?(?:eu )?(?:ainda )?(?:nao|n)(?: (?:paguei|caiu|recebi|veio|entrou|pagou|foi pag[ao]|(?:ta|esta) pag[ao]))?(?: (?:ele|ela|isso|essa|esse|nenhum|nenhuma|nada))?(?: ainda(?: nao)?)?$|^nada ainda$|^(?:nenhum|nenhuma)(?: (?:deles|delas))?(?: ainda)?$/.test(f)
    || (caem.length && /^(?:atrasou|vai atrasar)$/.test(f)) || (pagos.length && /^(?:nao,? )?(?:eu )?(?:ainda |so )*vou (?:conseguir )?pagar(?: (?:ele|ela|hoje|amanha|depois|mais tarde|essa semana|semana que vem|dia \d{1,2}))?$|^(?:hoje|hj),? (?:eu )?(?:pago|vou (?:conseguir )?pagar) (?:tudo|tod[ao]s|as contas)$/.test(f)))
    return caem.length ? { intents: [{ kind: "naoCaiu", nomes: caem.map((x) => x.nome), diz: pagos.length ? "Certo, fica como está." : "Tudo bem. Quando cair, é só me contar." }] } : { reply: "Certo, fica como está." };
  // "paguei a internet", "já paguei todas de dezembro": a resposta diz o mês ou não diz, e é a da pergunta
  const doMes = fold(itens[0].nome).match(DO_MES)?.[0] ?? "", todos = doMes !== "" && itens.every((x) => fold(x.nome).endsWith(doMes));
  const [fala, chamados] = todos ? [f.replace(new RegExp(`${doMes}\\b`, "g"), ""), itens.map((x) => semO(fold(x.nome).slice(0, -doMes.length)))] : [f, itens.map((x) => semO(x.nome))];
  const ditos = chamados.map((nome, i) => ({ nome, entrada: itens[i].entrada })), misto = foiEVem(linhas.replace(/^(?:(?:sim|ja|tudo|todas|todos)[ ,]+)*(?:menos|exceto|tirando|fora) (?=[^,;]*,.*\bvou conseguir pagar\b)/, "tudo pago, falta "), ditos, itens, d, hoje, todos ? doMes : "", e.muda);
  if (misto) return misto === "duvida" ? naDuvida(itens, texto) : { intents: misto };
  const r = lerRespostaDoDia(fala, chamados, hoje, todos);
  // "já paguei todas e a comissão caiu": havendo um nome, o "todas" se perdia. "paguei a luz e recebi": o "recebi" também. E o nome que é
  // de uma conta e de um recebimento só dá para saber pelo verbo do pedaço dele
  const perde = r != null && (r.nomes.length ? r.tudo || (r.paguei && r.caiu && (new Set(r.nomes.map((i) => itens[i].entrada)).size === 1 || r.nomes.some((i) => doVerbo(ditos, i, !itens[i].entrada) !== i))) : r.paguei && r.caiu && !r.tudo && caem.length > 0 && pagos.length > 0), partes = !r || perde ? emPedacos(fala, ditos, hoje, todos) : null;
  // depois de "Qual muda para dia 10?", "tudo pago menos a luz": as outras já foram, e a luz é que vai para o dia 10
  if (e.muda && partes && partes !== "duvida" && partes.nao.length && /\b(?:menos|exceto|tirando|fora)\b/.test(f)) {
    const falta = mudaPara(partes.nao.map((i) => itens[i]), e.muda, d, hoje);
    if (falta) return { intents: [...partes.foi.map(({ i, data }) => baixaDe(itens[i], data, hoje)), ...falta.intents] };
  }
  // (depois de "Qual muda para dia 10?", "a luz, já paguei a internet" fala das duas coisas, e o app não sabe ler)
  if (e.muda && (perde || partes || (r && r.nomes.length > 1 && /[,;]|\bmas\b/.test(f)))) return { ...perguntaQualMuda(itens, e.muda), duvida: true };
  if (partes === "duvida" || (perde && !partes)) return { ...perguntaQual(itens), duvida: true };
  if (partes) {
    return { intents: [...partes.foi.map(({ i, data }) => baixaDe(itens[i], data, hoje)), ...aindaNao(partes.nao.map((i) => itens[i]), todos ? doMes : "")] };
  }
  if (!r) return null;
  if (r.paguei !== r.caiu) r.nomes = r.nomes.map((i) => doVerbo(ditos, i, r.caiu));
  // "paguei a luz, a internet só dia 10": uma já foi, e a outra ainda vem
  if (r.vem && r.nomes.length > 1 && (r.paguei || r.caiu || r.sim) && (r.so || !r.data || maisPerto(dataDe(r.vem), r.data, hoje))) return { ...perguntaQual(itens), duvida: true };
  // "paguei", quando a pergunta é o que caiu, é de outra coisa; e "caiu", quando é o que ela pagou, também
  const cabem = r.nomes.length ? r.nomes.map((i) => itens[i]) : r.caiu && !r.paguei ? caem : r.paguei && !r.caiu ? pagos : itens;
  if (!cabem.length) return null;
  // "as duas", de três coisas; "todas", com um dinheiro no meio: de quais ela fala?
  if (r.tudo && naoDaPara(r.dito, cabem, r.paguei || r.caiu)) return { ...perguntaQual(itens), duvida: true };
  if (e.comoFicou && (/^(?:sim|s|ss|isso(?: mesmo)?)$/.test(f) || (r.nomes.length && !(r.sim || r.tudo || r.caiu || r.paguei || r.metade || r.parte || r.valor != null || r.data || r.vem)))) {
    const um = cabem.length === 1, nome = comArtigo(minusc(semO(cabem[0].nome).slice(0, -doMes.length)));
    return { reply: `${emLista(cabem, "e")}: ${cabem.every((x) => !x.entrada) ? "já pagou" : cabem.some((x) => !x.entrada) ? "já aconteceu" : um ? "já caiu" : "já caíram"}? Mande *${um ? "sim" : "tudo"}*, ou o dia: *${cabem[0].entrada ? `${nome} só cai dia 10` : `vou pagar ${nome} dia 10`}*.`, espera: espera(cabem), duvida: true };
  }
  // "a comissão só dia 10", "a luz dia 10", em 1/1: ainda vem, e dava baixa. Sem o "só", vale o dia mais perto, e quem lê primeiro é quem conversa
  const vem = r.vem && (r.nomes.length || r.tudo) && !r.paguei && !r.caiu && !r.sim && r.valor == null && !r.metade && !r.parte && (r.so || !r.data || maisPerto(dataDe(r.vem), r.data, hoje)) ? mudaPara(cabem, r.vem, d, hoje) : null;
  if (vem) return r.so || !r.data ? vem : { ...vem, duvida: true };
  const pedacos = r.metade || r.parte || r.valor != null;
  // "recebi 3000", e o que falta são 800 e 300: não é nenhum destes, nem os dois juntos. "recebi 800" é o de 800
  if (e.comoFicou && r.valor != null && !r.nomes.length && !r.tudo && !r.metade && !r.parte && cabem.length > 1 && cabem.every((x) => x.entrada)) {
    const falta = cabem.map((x) => quantoFaltava(x.nome, true, d, hoje)), iguais = cabem.filter((_, i) => Math.abs((falta[i] ?? Infinity) - r.valor!) < 0.005);
    // (e o salário do mês, também de 800 e ainda por cair, pode ser ele: pergunta)
    const outros = (d.incomes ?? []).some((i) => !i.auto && i.status !== "Recebido" && i.month <= monthKeyOf(hoje) && !itens.some((x) => fold(x.nome).replace(DO_MES, "").trim() === fold(i.descricao).trim()) && Math.abs((i.ganhoManual ?? i.valorSistema ?? 0) - (i.valorRecebido ?? 0) - r.valor!) < 0.005);
    if (iguais.length === 1 && !outros) return { intents: [{ kind: "recebimento", de: iguais[0].nome, valor: r.valor, ...(r.data ? { data: r.data } : {}) }] };
    if (r.caiu && r.valor > 1.2 * falta.reduce<number>((t, x) => t + (x ?? Infinity), 0)) return null;
  }
  if (cabem.length > 1 && pedacos) return { reply: `De qual: ${emLista(cabem, "ou")}? Mande o nome e o valor, por exemplo: *${cabem[0].nome.replace(/^o /, "")} ${r.valor ? String(r.valor).replace(".", ",") : 50}*.`, espera: espera(cabem, true) };
  // "Algum destes já caiu?" e um "já" sozinho: não dá para saber qual ("Você já pagou a natação e o judô?" e "já" são os dois)
  if (cabem.length > 1 && !r.nomes.length && !r.tudo && (e.muda || cabem.some((x) => x.entrada)))
    return perguntaQual(cabem);
  const total = cabem.length === 1 ? quantoFaltava(cabem[0].nome, cabem[0].entrada, d, hoje) : null;
  if ((r.parte || (r.metade && !total) || (e.parte && r.valor == null && !r.metade && !r.tudo)) && r.valor == null) return { reply: `Quanto ${cabem[0].entrada ? "já caiu" : "você já pagou"}? Pode mandar só o valor.`, espera: espera(cabem, true) };
  const valor = r.metade ? Math.round(total! * 50) / 100 : r.valor;
  if (valor != null && !(valor > 0)) return null;
  // "recebi 3000", sem o nome, e o que falta são 800: é outro dinheiro (o salário)
  if (e.comoFicou && cabem[0].entrada && !r.nomes.length && valor != null && total != null && valor > total * 1.2) return null;
  // só o número: é a resposta quando é parecido com o que falta. "25" depois de "Já pagou o aluguel?" não paga nada sozinho
  if (valor != null && !r.metade && !e.parte && !(r.sim || r.caiu || r.paguei || r.so || r.nomes.length) && !(total && valor >= total * 0.7 && valor <= total * 1.2)) return null;
  const parte = valor != null && !cabem[0].entrada && total != null && valor < total - 0.005 && (r.metade || r.so || e.parte || valor < total * 0.7);
  return {
    intents: cabem.flatMap((x): Intent[] => (e.um || doValor ? [x.entrada ? { kind: "recebimento", de: x.nome, valor: null } : { kind: "pagar", descricao: x.nome, valor: null, data: hoje }] as Intent[] : feito(x.pedido, hoje, d))
      .map((i) => (i.kind === "recebimento" ? { ...i, valor: valor ?? i.valor, ...(r.data ? { data: r.data } : {}) } : i.kind === "pagar" ? { ...i, valor: valor ?? i.valor, ...(r.data ? { data: r.data } : {}), ...(parte ? { parte: true as const } : {}) } : i))),
  };
}
/**
 * "A faxina já paguei", em 1/1, depois de ela já ter respondido por outra conta: o "Dezembro acabou, e ficou sem resposta" saiu do ar, e o app
 * anotava uma semana de janeiro. Enquanto a de dezembro estiver em aberto, é dela que se fala, como com a pergunta no ar.
 */
export function doMesQueVirou(intents: Intent[], texto: string, d: Doc, hoje: string, agora: Date): Intent[] {
  const f = fold(texto);
  // "paguei o aluguel desse mês", com o de dezembro combinado para hoje: é o de agora (sem o mês, é o combinado, em commands.ts)
  if (/\b(?:d?est[ea]|d?ess[ea]|do|no) mes\b(?! (?:passado|que|de))/.test(f) && Object.values(d.aindaDevo ?? {}).some(Boolean)) return intents.map((i) => (i.kind === "pagar" && !i.mesCerto && !i.mesDito && !i.certa && !DO_MES.test(fold(i.descricao)) ? { ...i, mesDito: monthKeyOf(hoje) } : i));
  const mes = addMonths(monthKeyOf(hoje), -1), serve = (i: Intent): i is Extract<Intent, { kind: "pagar" }> => i.kind === "pagar" && i.valor == null && i.data === hoje && !(i.mesCerto || i.mesDito || i.certa || i.resto || i.noCartao || i.daCompra != null || DO_MES.test(fold(i.descricao)));
  if (!intents.some(serve) || !/\bja\b|\btambem\b|\b(?:foi|ta|esta) pag[ao]s?\b/.test(f) || new RegExp(`\\b(?:hoje|hj|agora|semana|mes|${MESES}|fatura|dia|segunda|terca|quarta|quinta|sexta|sabado|domingo|primeir[oa]|cedo|manha|tarde|noite|ano)\\b|\\d/\\d`).test(f) || !d.sent.includes(`virada:${mes}`)) return intents;
  if (!d.conversa.some((m) => m.de === "banqueiro" && m.texto.includes(ACABOU) && agora.getTime() - Date.parse(m.at) < VALE_POR.entrada)) return intents;
  const abertas = vencidasDeAntes(computeAll(datasetOf(d), hoje), hoje).filter((a) => a.mes === mes);
  // (a de nome parecido não conta: "já paguei a escola de inglês", com a "Escola" de dezembro em aberto)
  const dela = (nome: string) => { const a = bestMatch(nome, abertas, (x) => x.nome), r = a && bestMatch(nome, d.recurring, (x) => x.conta); return Boolean(a && (!r || fold(r.conta).trim() === fold(a.nome).trim())); };
  return intents.map((i) => (serve(i) && dela(i.descricao) ? { ...i, mesDito: mes } : i));
}
/** "O tênis de R$ 200,00 foi comprado?": "sim", "comprei por 230", "foi no pix"; "não" tira ele da fatura; "ainda não" deixa reservado. */
function respostaDaCompra(texto: string, e: Esperando, d: Partial<Doc>, hoje: string): RespostaEsperada | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (e.era && f.length < 60) {
    if (/^(?:sim|s|ss|isso|isso mesmo|(?:sim,? )?(?:era|e|foi) ?(?:ele|ela|esse|essa|esse mesmo|essa mesma|o previsto|o mesmo|a mesma|sim)?)$/.test(f)) return { intents: [{ kind: "eraPrevisto", ...e.era }] };
    if (/^(?:nao|n|(?:nao,? )?(?:e|era|foi|sao|foram) (?:outr[oa]s?(?: \w+)?|dois gastos|duas compras)|nao era(?: (?:ele|ela|esse|essa))?|outr[oa])$/.test(f)) return { reply: "Certo, são dois gastos. O previsto continua." };
    return null;
  }
  const id = e.comprou ?? (e.qualDia?.kind === "gasto" || e.qualDia?.kind === "pagar" ? e.qualDia.daCompra : undefined);
  const b = id ? (d.bills ?? []).find((x) => x.id === id && aindaVem(x)) : null;
  if (!b || f.length > 60) return null;
  const quando = e.qualDia ? diaQueFoi(f, diaDoGasto(b), hoje) : null;
  if (quando) return { intents: [{ ...e.qualDia, data: quando, diaDito: true } as Intent] };
  const baixa = (valor: number | null) => ({ kind: "pagar" as const, descricao: b.conta, valor, data: hoje, daCompra: b.id });
  if (e.quanto) {
    const nome = fold(b.conta).trim();
    if (/^(?:nao,? )?(?:(?:e|era|foi|sao|foram) )?(?:de |d[ao]s? )?outr[oa]s?(?: gastos?| coisas?| compras?)?$/.test(f)) return { reply: `Certo, ${comArtigo(b.conta)} continua reservado. Com o que foram os ${money(e.quanto)}? Mande o nome e o valor, por exemplo: *padaria ${emReais(e.quanto)}*.` };
    if (/^(?:(?:e|era|foi|sao|foram|sim|isso),? )*(?:(?:o preco )?d(?:ele|ela|eles|elas))$/.test(f) || f.replace(/^(?:(?:e|era|foi|sao|foram|sim|isso),? )*(?:o preco )?d(?:o|a|os|as|e) /, "") === nome) return { intents: [baixa(e.quanto)] };
  }
  if (/^(?:nao,? )?(?:ainda nao\b.{0,20}|nao(?: \w+)? ainda|(?:eu )?(?:ainda )?vou (?:comprar|gastar|la)\b.{0,30}|(?:so )?(?:amanha|depois|mais tarde|semana que vem|mes que vem))$/.test(f)) return { reply: "Certo, continua reservado. Quando comprar, é só me contar." };
  // (o botão "Não" manda o apagar: aqui ele vai com o valor e o dia, para não confundir com outro gasto do mesmo nome)
  if (f === fold(`apaga o gasto ${b.conta}`) || /^(?:nao|n)(?:,? (?:comprei|gastei|comprou|foi|fui|rolou|deu|quis|aconteceu|vou mais|mais|precisou|precisei))*(?: (?:ele|ela|nada|nao|comprar|gastar|comprad[oa]))*$|^(?:desisti|deixei pra la|deixa pra la)(?: d\w+(?: \w+)?)?$/.test(f)) {
    const apagar = parseMessage(`apaga o gasto ${b.conta.toLowerCase()}`, hoje);
    return { intents: apagar.map((i) => (i.kind === "apagar" ? { ...i, valor: b.valor, mes: b.month, dia: b.dia } : i)) };
  }
  const r = lerRespostaDoDia(f.replace(/\b(?:comprei|comprou|gastei|custou|saiu|ficou|comprad[oa]s?)\b/g, "paguei").replace(/\b(?:por|so)(?= (?:r\$ ?)?\d)/g, ""), [b.conta], hoje), forma = f.match(/\b(?:no|em|por|pelo) (pix|dinheiro|debito)\b/)?.[1] as "pix" | "dinheiro" | "debito" | undefined;
  if (!r || r.metade || r.parte || r.so) return null;
  // só o número, longe do valor dela: pode ser o preço ou outra coisa que saiu
  const soNumero = r.valor != null && !(r.sim || r.paguei || r.caiu || r.tudo || r.nomes.length);
  if ((soNumero && !(r.valor! >= b.valor * 0.7 && r.valor! <= b.valor * 1.2)) || (e.quanto && r.sim && r.valor == null)) {
    const quanto = r.valor ?? e.quanto!, com = comArtigo(b.conta), dela = `${/^[oa]s? /.test(com) ? "d" : "de "}${com}`;
    return { reply: `Esses ${money(quanto)} são ${dela} ou de outro gasto?`, espera: { nome: b.conta, entrada: false, comprou: b.id, quanto }, botoes: [{ titulo: comMaiuscula(dela).slice(0, 20), texto: dela }, { titulo: "Outro gasto", texto: "outro gasto" }] };
  }
  return { intents: [{ ...baixa(r.valor), data: r.data ?? hoje, ...(forma ? { forma } : {}), ...(HOJE_DITO.test(f) ? { diaDito: true as const } : {}) }] };
}
const HOJE_DITO = /\b(?:hoje|hj|agora|agorinha|acabei de)\b/;
/** Ela disse que foi hoje? (o "hoje" de "quanto posso gastar hoje?" é de outra coisa) */
export const disseHoje = (texto: string): boolean => HOJE_DITO.test(fold(texto).replace(/\b(?:quanto|posso|da (?:pra|para)|sobr\w+)\b[^.!?]*/g, " "));
/** Ela disse que caiu hoje? Também "dia 6", dito no dia 6. Com mais coisa na mensagem (`junto`), só no pedaço que fala do que caiu: "recebi o salário e gastei 20 no mercado hoje" não diz. */
export function caiuHoje(texto: string, hoje: string, junto = false): boolean {
  const [, m, dia] = hoje.split("-").map(Number), mes = fold(monthName(monthKeyOf(hoje)));
  const NO_DIA = new RegExp(`(?<!\\bdo )\\bdia 0?${dia}\\b(?!\\/|(?: de| do)? (?!${mes})(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\\b)|\\b0?${dia}\\/0?${m}\\b|\\b0?${dia} de ${mes}\\b`);
  const pedacos = junto ? fold(texto).split(/[.;,!?\n]+|\be (?=(?:ja |eu )*(?:paguei|gastei|comprei|guardei|saiu|quitei)\b)/).filter((p) => /\b(?:receb|caiu|cairam|entr(?:ou|aram)|ping|ganhei|chegou|veio|pagaram|me pag)/.test(p)) : [texto];
  return pedacos.some((p) => disseHoje(p) || NO_DIA.test(fold(p)));
}
/** "dia 25", "25", "foi hoje", "ontem": o dia que ela tinha dito, ou o mais perto para trás. */
function diaQueFoi(f: string, previsto: string, hoje: string): string | null {
  const m = f.match(/^(?:(?:foi|comprei|gastei|paguei|no|na|em|sim|isso),? )*(?:(hoje|hj|agora)|(ontem)|(anteontem)|(?:dia )?(\d{1,2})(?:\/\d{1,2})?)(?: (?:mesmo|cedo|de manha|de tarde|a tarde|de noite|a noite))?$/);
  if (!m) return null;
  if (m[1]) return hoje;
  if (m[2] || m[3]) return addDays(hoje, m[2] ? -1 : -2);
  if (Number(previsto.slice(8)) === Number(m[4])) return previsto;
  for (let k = 0; k <= 45; k++) if (Number(addDays(hoje, -k).slice(8)) === Number(m[4])) return addDays(hoje, -k);
  return null;
}
/**
 * O "Sim" e o "Não" da pergunta da compra, tocados depois de outra conversa ou no dia seguinte: valem para a compra que foi
 * perguntada, e não para a primeira com aquele nome. Null: não é um desses botões.
 */
export function botaoDaCompra(texto: string, d: Pick<Doc, "conversa" | "bills" | "sent">, hoje: string): Intent[] | null {
  const f = fold(texto).trim();
  if (!d.conversa.slice(-12).some((m) => m.de === "banqueiro" && m.cartoes?.botoes?.some((x) => fold(x.texto).trim() === f))) return null;
  const perguntadas = d.sent.map((k) => Number(k.match(/^comprou:(\d+):/)?.[1] ?? 0)).filter(Boolean).reverse();
  const id = perguntadas.find((n) => d.bills.some((b) => b.id === n && aindaVem(b) && [`paguei ${b.conta}`, `apaga o gasto ${b.conta}`].some((x) => fold(x).trim() === f)));
  const r = id ? respostaDaCompra(texto, { nome: "", entrada: false, em: "", comprou: id }, d, hoje) : null;
  return r && "intents" in r ? r.intents : null;
}
/** O que quem lê entendeu como "paguei" ou "gastei", com o que a frase dela diz a mais: qual é a compra perguntada, e se foi hoje. */
export function comACompra(intents: Intent[], texto: string, d: Pick<Doc, "bills" | "esperando" | "conversa">, hoje: string, agora: Date): Intent[] {
  const e = d.esperando, b = e?.comprou && valeAinda(e, d.conversa, agora) ? d.bills.find((x) => x.id === e.comprou && aindaVem(x)) : null;
  const foiHoje = disseHoje(texto);
  if (!b && !foiHoje) return intents;
  return intents.map((i) => (i.kind !== "pagar" && i.kind !== "gasto" ? i : {
    ...i, ...(foiHoje && i.data === hoje ? { diaDito: true as const } : {}), ...(b && i.kind === "pagar" && i.daCompra == null && fold(i.descricao).trim() === fold(b.conta).trim() ? { daCompra: b.id } : {}),
  }));
}
/**
 * "paguei água, luz e escola da ana", o texto do botão "Já paguei todas" (e a mesma lista escrita): se a frase é só nomes de
 * contas dela, cada um dá baixa na sua, sem outra leitura. Quem lia por pedaços se perdia com quatro contas e com "água e esgoto".
 * "… de dezembro", no fim, é o mês de todas. O nome pode ter número ("parcela 2 do carro") e se repetir (duas "escola").
 */
export function contasPagasEmLista(texto: string, d: Pick<Doc, "recurring" | "bills">, hoje: string): Intent[] | null {
  let resto = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim().match(/^(?:(?:ja|eu) )*paguei (.+)$/)?.[1] ?? "";
  if (!resto) return null;
  const mesDito = Array.from({ length: 12 }, (_, k) => addMonths(monthKeyOf(hoje), -k)).find((k) => resto.endsWith(` de ${fold(monthName(k))}`)), noFim = mesDito ? ` de ${fold(monthName(mesDito))}` : "";
  const mes = mesDito ?? monthKeyOf(hoje), contas = [...d.recurring.filter((r) => !(r.fim && r.fim < mes)), ...d.bills.filter((b) => !b.pago)].map((x) => x.conta);
  const nomes = [...new Set(contas.flatMap((n) => [fold(n).trim(), fold(nomeCurto(n)).trim()]))].filter(Boolean).sort((a, b) => b.length - a.length);
  const achou: string[] = [];
  let comMes = false;
  while (resto) {
    resto = resto.replace(/^(?:o|a|os|as) /, "");
    const n = nomes.find((x) => resto.startsWith(x) && (/^(?:$|,| e )/.test(resto.slice(x.length)) || (noFim !== "" && resto.slice(x.length) === noFim)));
    if (!n) return null;
    achou.push(n);
    comMes = noFim !== "" && resto.slice(n.length) === noFim;
    resto = comMes ? "" : resto.slice(n.length).replace(/^(?:, ?(?:e )?| e )/, "");
  }
  return achou.length > 1 || / e /.test(achou[0]) ? achou.map((descricao) => ({ kind: "pagar", descricao, valor: null, data: hoje, ...(comMes ? { mesDito } : {}) })) : null;
}

/** "já, e gastei 20 no mercado": o que a resposta faz, e o que veio junto. Null: não é uma resposta com mais alguma coisa. */
function comOResto(texto: string, hoje: string, responde: (t: string) => RespostaEsperada | null): [Intent[], Intent[]] | null {
  // (a vírgula dos centavos não separa: "paguei 914,82 do aluguel" não é "paguei 914" e "82 do aluguel")
  const m = texto.match(/^\s*((?:[^,;.\n]|(?<=\d)[,.](?=\d)){1,40}?)(?:\s*(?:[;\n]|(?<!\d)[,.]|[,.](?!\d))\s*(?:(?:e|mas)\s+)?|\s+e\s+)(\S.{3,})$/i);
  const ja = m ? responde(m[1]) : null, mais = ja && "intents" in ja ? parseMessage(m![2], hoje) : [];
  return ja && "intents" in ja && mais.length && mais.every((i) => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && i.valor) ? [ja.intents, mais] : null;
}

/** O que fazer com a resposta: os pedidos, ou uma frase (que pode deixar outra pergunta no ar). */
export type RespostaEsperada = ({ intents: Intent[] } | { reply: string; espera?: Omit<Esperando, "em">; botoes?: { titulo: string; texto: string }[] }) & { /** a pergunta que estava no ar não foi respondida, e continua */ continua?: true; /** o app não tem certeza: quem lê primeiro é quem conversa, e isto só vale sem ele */ duvida?: true };

/**
 * "Quanto foi?" respondido só com o número ("45", "foi 45,90", "caiu 480"), se a pergunta foi a última coisa dita.
 * "ainda não caiu" também responde. Null: a mensagem é outra coisa.
 */
export function respostaDoEsperado(texto: string, d: Pick<Doc, "conversa"> & Partial<Doc>, hoje: string, agora: Date): RespostaEsperada | null {
  const r = daPergunta(texto, d, hoje, agora), lista = contasFaladas(texto, d.recurring ?? []);
  // no dia 1º, com o "já pagou?" no ar, ela manda a lista das contas do mês: "De qual: Escola de dezembro ou Aluguel de dezembro?" não era resposta
  if (r && "reply" in r && d.esperando?.um && lista && lista.contas.length > 1) return null;
  if (r && !r.duvida) return r;
  // (a pergunta do app pode ser de outras contas: "recebi a comissão, a luz só dia 10", depois de "Já pagou a luz e a internet?")
  const sem = pagouEVem(texto, d, hoje);
  if (!sem || (r && "qual" in sem)) {
    // "recebi tudo menos o aluguel", "tudo pago menos a luz", sem o app ter perguntado: o app lia o aluguel, e dava como recebido
    const soFalta = !r && new RegExp(`^(?:(?:ja )?(?:${CAIU}|${PAGUEI}) (?:${TUDO})|(?:${TUDO}) (?:(?:ja|foi|ta|esta) )*pag[ao]s?),? (?:menos|exceto|tirando|fora) [a-z ]+$`).test(fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim());
    return soFalta ? { intents: [{ kind: "desconhecido", texto }], ...(d.esperando ? { continua: true as const } : {}), duvida: true } : r;
  }
  // "aluguel 900 dia 5" e, embaixo, "paguei a luz 180" ou "recebi 3000 hoje": é a lista de contas
  if (!r && "qual" in sem && lista) return null;
  // (outra pergunta do app no ar, "De onde veio?", não foi respondida, e continua)
  return { ...("qual" in sem ? naDuvida(sem.qual, texto) : sem), ...(!r && d.esperando ? { continua: true as const } : {}), duvida: true };
}
/**
 * O mesmo "paguei a luz, a internet só dia 10", sem o app ter perguntado: com as contas e os recebimentos em aberto. "qual": é isso, e não
 * dá para saber de qual das que ela disse. Null: é outro assunto. ("paguei tudo" só é resposta de uma pergunta)
 */
export function pagouEVem(texto: string, d: Partial<Doc>, hoje: string): { intents: Intent[] } | { qual: ItemDaPergunta[] } | null {
  const mes = monthKeyOf(hoje), f = fold(jeitoDeEscrever(texto.trim()).replace(/^[-•*]\s*/, "").replace(/[^\S\n]+/g, " ").replace(/\s*\n[\s•*-]*/g, ", ")).replace(/\s+/g, " ").replace(/[.!]+$/, "").replace(/\bd[eo]s[st]e mes\b/g, `de ${fold(monthName(mes))}`).trim();
  // ("todo mês pago aluguel 900 dia 5, escola 700 dia 7" é o cadastro, e ouvia "me mande um de cada vez")
  if (f.length > 160 || terminaPerguntando(texto) || NAO_FOI_PAGA.test(f) || /^(?:(?:eu|aqui|a gente) )*todo mes\b/.test(f)) return null;
  // (com a pergunta do mês que passou no ar, "condomínio pago dia 5" é o dia 5 de lá)
  const seNaoPassou = d.esperando?.um?.some((x) => DO_MES.test(fold(x))) ? undefined : hoje, OUTRAS = "(?:tod[ao]s )?[ao]s (?:outr[ao]s|demais)(?: contas)?|(?:todo )?o resto";
  // "paguei a luz, o resto só pago dia 10": aqui, o resto não diz de quais
  const lida = oQueVaiPagar(f, seNaoPassou).replace(new RegExp(`(?:^|[,;]? )(?:(?:e|mas) )?(?:${OUTRAS}) (?:eu )?(?:so )?vou conseguir pagar[^,;.]*`), (m, i: number, t: string) => (/\bfalta[mr]?\b/.test(t) ? m : "")), vaiPagar = /\bvou conseguir pagar\b/.test(lida);
  const tudo = new RegExp(`\\b(?:${TUDO}|nada|nenhum[ao]?|as contas)\\b`).test(lida), outras = new RegExp(`\\b(?:${OUTRAS})\\b`).test(lida);
  // "gás dia 10, luz já foi": sem o "paguei", só quando a mensagem inteira é isto. ("aluguel ok, escola dia 25", sem a pergunta, pode ser o cadastro que ela confere)
  const soIsto = !outras && /\bdia \d/.test(lida) && /\b(?:foi|foram)(?:,| |$)/.test(lida) && !new RegExp(`\\b(?:${PAGUEI}|${CAIU})\\b`).test(lida) && lida.split(/, ?/).every((x) => / (?:dia \d{1,2}|foi|foram)$/.test(x));
  // "tudo pago, academia hoje", sem a pergunta: a academia é a que falta, e as outras o app não sabe quais são
  if (tudo && !vaiPagar && new RegExp(`^(?:${TUDO_PAGO})(?:,|,? (?:(?:e|mas) )?(?:so|menos|exceto|tirando|fora|(?:so )?falta)\\b) .*[a-z] hoje$`).test(lida.replace(/\bhj\b/g, "hoje"))) return { qual: [] };
  if ((tudo && !vaiPagar) || (outras && !QUANDO.test(lida) && !/\bh(?:oje|j)\b/.test(lida)) || (!soIsto && !new RegExp(`\\b(?:${PAGUEI}|${CAIU}|vou conseguir pagar)\\b`).test(lida))) return null;
  const um = (nomes: string[], verbo: string) => [...new Set(nomes.flatMap((n) => [n, nomeCurto(n)]).map((n) => n.toLowerCase().trim()))].map((n) => `${verbo} ${n}`);
  const contas = [...(d.recurring ?? []).filter((r) => !(r.fim && r.fim < mes)), ...(d.bills ?? []).filter((b) => !b.pago && b.month === mes)].map((x) => x.conta);
  const todos = [...um(contas, "paguei"), ...um((d.incomes ?? []).filter((i) => !i.auto && i.month <= mes && i.status !== "Recebido").map((i) => i.descricao), "recebi")].map(umItem);
  // "a fatura só pago dia 10": o app não sabe mudar o dia dela sem o nome do cartão, e lia como paga ("vou conseguir pagar a fatura dia 10" ele já sabe ler)
  if (vaiPagar && !/\bvou conseguir pagar\b/.test(f) && QUANDO.test(lida) && !todos.some((x) => new RegExp(`(?<![a-z0-9])${nomeNoTexto(fold(x.nome))}(?![a-z0-9])`).test(lida)) && /^(?:(?:nao|sim|e|mas),? )?(?:a |o )?(?:fatura|cartao)(?: (?:d[eoa] )?(?!pag|foi|ja|ta)\w+)?,? (?:(?:eu|so|ainda|nao|paguei),? )*vou conseguir pagar\b|\bvou conseguir pagar (?:so )?(?:dia \d{1,2} )?(?:a |o )?(?:fatura|cartao)\b/.test(lida)) return { qual: [] };
  if (todos.length < 2) return null;
  // "a luz de dezembro": o mês que ela disse vai junto do nome
  const dito = semComplemento(lida, todos, d), itens = todos.map((x) => { const m = dito.match(new RegExp(`(?<![a-z0-9])${nomeNoTexto(fold(x.nome))}( de (?:${MESES}))(?![a-z0-9])`))?.at(-1); return m ? umItem(x.pedido + m) : x; });
  const deHoje = hojePago(dito, itens);
  if (deHoje) return { intents: aindaNao(deHoje, "") };
  const lidas = tudo ? "duvida" : foiEVem(dito, itens, itens, d, hoje), intents = lidas && outras ? "duvida" : lidas;
  if (intents !== "duvida") return intents && { intents };
  let s = ` ${dito} `; const ditas = new Set<string>();
  for (const n of itens.map((x) => fold(x.nome)).sort((a, b) => b.length - a.length)) { const m = s.match(new RegExp(`(?<![a-z0-9])${nomeNoTexto(n)}(?![a-z0-9])`)); if (m) { ditas.add(n); s = s.replaceAll(m[0], "#"); } }
  return ditas.size ? { qual: itens.filter((x) => ditas.has(fold(x.nome))) } : null;
}
function daPergunta(texto: string, d: Pick<Doc, "conversa"> & Partial<Doc>, hoje: string, agora: Date): RespostaEsperada | null {
  const e = d.esperando;
  if (!e) return null;
  if (!valeAinda(e, d.conversa, agora)) return null;
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  // "Recebi 2.800": o salário de janeiro, o mesmo de antes ou outro dinheiro? "da Ana" completa a frase (fraseCompletada)
  if (e.caiu) {
    const responde = (t: string): RespostaEsperada | null => { const r = respostaDoQueCaiu(t, { ...e, caiu: e.caiu! }); return r && "texto" in r ? { intents: comODestino(e.caiu!, [pedidoDaResposta(e.caiu!, r.texto, hoje) ?? parseMessage(r.texto, hoje)].flat()) } : r; };
    const so = responde(texto), junto = so ? null : comOResto(texto, hoje, responde);
    if (so) return so;
    // "não, recebi 2800 da Ana": é o mesmo dinheiro, agora com o nome, e soma uma vez só
    const mesmo = (l: Intent[], de = /^/) => l.some((i) => i.kind === "recebimento" && i.valor === e.caiu!.valor && de.test(i.de));
    if (junto) return { intents: comODestino(e.caiu, mesmo(junto[0], /^outr[oa]s?\b/i) && mesmo(junto[1]) ? junto[1] : junto.flat()) };
    // "não é de janeiro, gastei 40 no mercado": o gasto entra, e a pergunta continua
    const afirma = oQueNega(texto)?.afirma, mais = afirma ? parseMessage(afirma, hoje) : [];
    if (!mais.length || !mais.every((i) => (i.kind === "gasto" || i.kind === "pagar" || i.kind === "recebimento") && i.valor)) return null;
    return { intents: mais, ...(mesmo(mais) ? {} : { continua: true as const }) };
  }
  if (e.confere && /^(?:nao|n|nao foi|nao deu|deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?|cancela|esquece(?: isso)?)$/.test(f)) return { reply: "Certo, fica como está." };
  if (e.confere && e.frase?.includes("{v}") && e.tinha && !fraseCompletada(texto, e, d.conversa, agora, hoje)) {
    const r = totalComMaisDela(texto, e.tinha, (v) => e.frase!.replace("{v}", String(v).replace(".", ",")), parseValor(e.confere.split(" ").at(-1)!) ?? 0, hoje);
    if (r !== "denovo") return r;
    const q = confereOTotal({ tinha: e.tinha }, e.confere);
    return q && { reply: q.texto, botoes: q.botoes, espera: e };
  }
  if (e.compra || e.frase || e.divida || e.plano || e.contas) return null;
  if (e.pagou) {
    const r = respostaDaParte(texto, e.pagou, hoje, e.em) ?? respostaComMaisDela(texto, e.pagou, hoje, e.em);
    return r && "fica" in r ? { reply: r.reply, botoes: r.botoes, espera: e } : r;
  }
  if (e.refaz) {
    if (/^(?:nao|n|nao sei|nao lembro|nada|deixa(?: pra la| para la| assim| quieto)?|esquece(?: isso)?|cancela)(?:,? nao anota)?$/.test(f)) return { reply: "Tudo bem, não anotei." };
    const intents = respostaDoQueFaltou(texto, e.refaz, hoje);
    return intents && { intents };
  }
  if (e.nao && /^(?:nao|n)(?: e(?: [oa] mesm[oa](?: conta)?)?)?$|^(?:nao,? )?(?:(?:e|foi) )?outr[oa](?: (?:conta|gasto|coisa|cartao))?$/.test(f)) return { intents: feito(e.nao, hoje, d) };
  if (e.nao && e.sim && /^(?:sim,? )?(?:(?:e|foi) )?[oa] mesm[oa](?: (?:cartao|conta))?$/.test(f)) return { intents: feito(e.sim, hoje, d) };
  if (e.comprou || e.era || e.qualDia) {
    const so = respostaDaCompra(texto, e, d, hoje);
    if (so) return so;
    // "sim, e gastei 20 no mercado": os dois. "sim, gastei 230 no tênis" é a mesma compra, com o valor certo
    const [ela, resto] = comOResto(texto, hoje, (t) => respostaDaCompra(t, e, d, hoje)) ?? [], nome = (i: Intent) => fold(i.kind === "gasto" || i.kind === "pagar" ? i.descricao : "").trim();
    const mesma = ela && resto!.find((i) => ela[0].kind === "pagar" && nome(i) === nome(ela[0]));
    return ela ? { intents: [...ela.map((i) => (mesma && i.kind === "pagar" ? { ...i, valor: (mesma as { valor: number }).valor, ...(mesma.kind === "gasto" && (mesma.forma === "pix" || mesma.forma === "debito" || mesma.forma === "dinheiro") ? { forma: mesma.forma } : {}) } : i)), ...resto!.filter((i) => i !== mesma)] } : null;
  }
  // "o aluguel já paguei?", com a pergunta no ar: dava baixa. Quem responde é o app, e a pergunta continua
  if (e.um && terminaPerguntando(texto)) return null;
  const doDia = respostaDoDia(texto, e, d, hoje);
  if (doDia) return doDia;
  // "já, e gastei 20 no mercado": a resposta e o que veio junto (o mercado entrava, e o "já" se perdia)
  const junto = comOResto(texto, hoje, (t) => respostaDoDia(t, e, d, hoje));
  if (junto) return { intents: junto.flat() };
  if (e.um && !e.sim) return null;
  if ((e.sim || e.ou) && /^(?:nao|n|nao(?: precisa| quero| obrigad[oa]|,? deixa(?: assim)?)|deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?|como (?:esta|ta)|agora nao|nao agora|depois|(?:e |era |foi )?(?:so|apenas) (?:o )?precos?|(?:ainda )?nao gastei(?: nada| ainda)?)$/.test(f)) return { reply: "Certo, fica como está." };
  if (e.sim) return /^(?:sim|s|ss|isso|isso mesmo|pode|pode sim|pode ser|quero|quero sim|claro|tira|pode tirar|ok|aham|uhum|por favor|sim por favor|manda|faz isso)$/.test(f) ? { intents: feito(e.sim, hoje, d) } : null;
  if (e.separa) return null;
  // "é o que você recebe ou o que você paga?", respondido por escrito
  if (e.ou && /^(?:sim|s|ss|isso|isso mesmo|pode|ok|aham|uhum)$/.test(f)) return { reply: `Ainda não anotei nada. Se você recebeu, mande *${e.ou.entrou}*. Se pagou, mande *${e.ou.saiu}*.` };
  if (e.ou) return /^(?:(?:foi |e )?o que )?(?:eu |ja )*(?:paguei|gastei|saiu|foi (?:um )?gasto|foi eu que paguei)$/.test(f) ? { intents: feito(e.ou.saiu, hoje, d) } : /^(?:(?:foi |e )?o que )?(?:eu |ja )*(?:recebi|ganhei|entrou|caiu)$/.test(f) ? { intents: feito(e.ou.entrou, hoje, d) } : null;
  if (e.faixa) {
    const x = faixaDita(f);
    return x ? { intents: [{ kind: "fontes", fontes: [{ nome: e.nome, dias: [], fixo: false, de: x[0], ate: x[1] }] }] } : null;
  }
  if (e.entrada && !e.fixo && /^(?:(?:ainda )?nao(?: caiu| recebi| veio| entrou)?(?: ainda)?|ainda nao(?: caiu)?|nada ainda|nao caiu nada|atrasou|vai atrasar|so amanha|amanha)$/.test(f)) return { intents: [{ kind: "naoCaiu", nomes: [e.nome], diz: "Tudo bem. Quando cair, é só me dizer quanto foi." }] };
  // "60 no cartão", "38 em 2x": o valor e como pagou; o nome é o que ela já tinha dito (sumia, e ficava "Gasto")
  const comMeio = !e.entrada && !e.fixo ? f.match(/^(?:(?:ah|olha|foi|foram|deu|ficou|custou|paguei|gastei|uns|r\$|,)\s*)*(\d[\d.,]*(?: reais)? (?:(?:n[oa]|em|com|de|pel[oa]) )?(?:cartao|credito|debito|pix|dinheiro|vr|va|vale(?: refeicao| alimentacao)?|\d{1,2} ?(?:x|vezes))(?: (?:n[oa]|d[oae]|em) [a-z0-9 ]{1,20})?)$/)?.[1] : null;
  const lido = comMeio ? parseMessage(`${e.nome} ${comMeio}`, hoje) : [];
  if (lido.length === 1 && lido[0].kind === "gasto") return { intents: [{ ...lido[0], descricao: e.nome }] };
  // "sim" ou "caiu", sem dizer quanto: pergunta só o valor, e o número que vier depois é dele
  if (e.entrada && !e.fixo && /^(?:(?:opa|sim|ja),? )*(?:sim|s|ss|ja|caiu|entrou|veio|recebi)$/.test(f)) return { reply: `Que bom! Quanto caiu de *${e.nome}*? Pode mandar só o valor.`, espera: { nome: e.nome, entrada: true } };
  const m = f.match(/^(?:(?:ah|olha|hum|sim|ja|so|foi|foram|eram|era|caiu|cairam|veio|vieram|entrou|deu|ficou|custou|paguei|gastei|recebi|uns|umas|mais ou menos|por|em|r\$|,)\s*)*(\d[\d.,]*(?:\s?mil|\s?k)?)(?: reais| conto| contos| pila| pau)?(?: hoje| agora)?$/);
  const v = m ? parseValor(m[1].replace(/[.,]$/, "")) : null;
  if (!v || v <= 0) return null;
  return { intents: [e.fixo ? { kind: "ganhoFixo", descricao: e.nome, valor: v, dia: e.fixo.dia } : e.entrada ? { kind: "recebimento", de: e.nome, valor: v } : { kind: "gasto", valor: v, descricao: e.nome, data: hoje, noCartao: false }] };
}

/**
 * "ah foi 32 e teve padaria 8", depois de "gastei no açougue" e "Quanto foi?": o valor da pergunta e mais um gasto. Só a
 * leitura do próprio app usa: quem conversa entende sem isto.
 */
export function respostaComMais(texto: string, d: Pick<Doc, "conversa"> & Partial<Doc>, hoje: string, agora: Date): Intent[] | null {
  if (!d.esperando || d.esperando.entrada || texto.length > 200) return null;
  const m = texto.replace(/\s+/g, " ").trim().match(/^((?:(?:ah|olha|hum|foi|deu|ficou|custou|paguei|gastei|uns),? )*(?:r\$ ?)?\d[\d.,]*(?: reais)?)\s*(?:,| e | mais )\s*(?:(?:e|mais|tamb[eé]m|teve|ainda|foi|o|a|um|uma)\s+)*([^\d,;]{3,40} (?:r\$ ?)?\d[\d.,]*(?: reais)?)[.!]*$/i);
  if (!m) return null;
  const um = respostaDoEsperado(m[1], d, hoje, agora), outro = parseMessage(m[2], hoje);
  return um && "intents" in um && um.intents.length === 1 && um.intents[0].kind === "gasto" && outro.length === 1 && outro[0].kind === "gasto" && outro[0].descricao !== "Gasto" ? [...um.intents, ...outro] : null;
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
