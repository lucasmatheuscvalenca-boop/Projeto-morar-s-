// O dia que não existe ("31/02", "31/12/9999"), o mês que o app não abre e o valor que ninguém tem (R$ 1 quatrilhão), venham da
// leitura do próprio app ou de quem conversa: o pedido não é anotado, fica guardado, e o app pergunta só o que faltou.
// Funções puras (sem servidor), testadas em tests/data-absurda.test.ts.
import { diaExiste, diaImpossivel, mesNoAlcance, monthKeyOf } from "./dates";
import { money, parseValor, valorCabe } from "./money";
import { numerosDaPergunta, parseMessage, type Intent } from "./parser";
import { fold } from "./text";

export type Falta = "dia" | "valor";
/** Os pedidos que esperam a resposta, o que se perguntou e quantas respostas já não serviram. */
export interface Refaz { pedidos: Intent[]; falta: Falta; vezes: number }

/** O que já aconteceu: a pergunta é "Foi quando?", e o dia não pode ser depois de hoje. */
const JA_FOI = new Set<Intent["kind"]>(["gasto", "pagar", "recebimento", "guardar", "mudarDia"]);
/** O que se grava num dia. */
const TEM_DIA = new Set<Intent["kind"]>([...JA_FOI, "gastoPrevisto", "contaAvulsa", "compromisso", "emprestimo", "remarcar"]);

type Solto = Record<string, unknown>;
const DATA = /^\d{4}-\d{2}(-\d{2})?$/;
const campo = (it: Intent, serve: (v: unknown) => boolean) => Object.keys(it).find((k) => serve((it as Solto)[k]));
/** O campo com um dia (ou mês), e o com um dia que não existe. */
const comDia = (it: Intent) => campo(it, (v) => typeof v === "string" && DATA.test(v));
const diaRuim = (it: Intent) => campo(it, (v) => typeof v === "string" && DATA.test(v) && !diaExiste(v));
/** O dia do pedido, o errado antes ("": não tem). */
const diaDe = (it: Intent): string => String((it as Solto)[diaRuim(it) ?? comDia(it) ?? ""] ?? "");
const valorRuim = (it: Intent) => campo(it, (v) => typeof v === "number" && !valorCabe(v));
/** Quantas respostas dela a este pedido já não serviram. */
export const tentativas = (it: Intent): number => Number((it as Solto).tentativas ?? 0);

const QUANDO = "hoje|hj|ontem|anteontem|amanha|(?:semana|mes) que vem|daqui a|segunda|terca|quarta|quinta|sexta|sabado|domingo", MES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
/** O dia certo que também está na frase: "não era 31/02, era 28/11", "venceu 31/11 mas paguei hoje". */
const OUTRO_DIA = new RegExp(`\\b(?:${QUANDO}|(?:dia )?\\d{1,2}(?:/\\d{1,2}(?:/\\d{2,6})?|[ºo°]? de (?:${MES}))|dia \\d{1,2})\\b`, "g");
/** "dia 30 de dezembro", "dia 18, sexta", "dia 30 desse mês": não é só o dia. */
const MAIS_QUE_O_DIA = new RegExp(`/|\\b(?:${QUANDO}|${MES}|\\w*mes|ano|semana)\\b`);

/** O pedido se grava num dia, e a frase tem um que não existe. */
const errou = (i: Intent, f: string, hoje: string) => TEM_DIA.has(i.kind) && Boolean(diaImpossivel(f, hoje, !JA_FOI.has(i.kind)));
/**
 * O que falta em cada pedido (null: nada). Além do que cada um traz, vale o dia impossível que está na frase: quem lê pode devolver
 * "hoje" (ou 28/02) no lugar do 31/02 que ela disse, e isso entrava calado. Com outro dia certo na frase, só espera o pedido em que
 * a leitura do próprio app também pôs o dia errado.
 */
export function quaisFaltam(itens: Intent[], frase: string, hoje: string): (Falta | null)[] {
  const faltas = itens.map((i): Falta | null => (diaRuim(i) ? "dia" : valorRuim(i) ? "valor" : null)), f = fold(frase);
  if (faltas.includes("dia") || !diaImpossivel(f, hoje)) return faltas;
  if (![...f.matchAll(OUTRO_DIA)].some((m) => !diaImpossivel(m[0], hoje, true))) return itens.map((i, n) => faltas[n] ?? (errou(i, f, hoje) ? "dia" : null));
  const lidos = parseMessage(frase, hoje), leu = lidos.some(comDia);
  const dele = (i: Intent) => {
    const v = (i as Solto).valor, d = diaDe(i);
    // o que não trouxe dia nenhum ficou sem o que ela disse
    if (i.kind === "compromisso" && !d) return true;
    if (!leu) return (!d || d === hoje) && !/\b(?:hoje|hj)\b/.test(f);
    return lidos.some((x) => diaRuim(x) && (x as Solto).valor === v) && !(v == null && lidos.some((x) => !diaRuim(x) && d && diaDe(x) === d));
  };
  return itens.map((i, n) => faltas[n] ?? (errou(i, f, hoje) && dele(i) ? "dia" : null));
}

const nomeDe = (it: Intent): string => { const s = it as Solto; return String(s.descricao || s.conta || s.de || s.titulo || s.pessoa || "").slice(0, 40); };

/**
 * A pergunta. `junto`: outras coisas da mesma mensagem foram anotadas, e ela diz de qual está falando. A mesma pergunta só sai duas
 * vezes: na segunda resposta que não serve, o app desiste e mostra como mandar de novo. `frase` e `hoje`: quem leu pode ter posto
 * hoje, ou 1º de maio, no lugar do "31 de abril"; o pedido guarda o dia como ela disse, e a resposta "dia 30" acha o mês.
 */
export function perguntaDoQueFaltou(pedidos: Intent[], faltas: Falta[], junto: boolean, frase: string, hoje: string): { texto: string; nome: string; refaz?: Refaz; botoes?: { titulo: string; texto: string }[] } {
  const falta = faltas[0], deles = pedidos.filter((_, n) => faltas[n] === falta), foi = deles.every((i) => JA_FOI.has(i.kind)), vezes = Math.max(...pedidos.map(tentativas)), nome = nomeDe(deles[0]);
  if (vezes > 1) {
    const v = (deles[0] as Solto).valor, valor = typeof v === "number" && valorCabe(v) ? ` ${money(v).replace(/^R\$\s*|,00$/g, "")}` : falta === "valor" ? " 50" : "";
    return { nome, texto: `Então não anotei. Mande de novo com o ${falta}, por exemplo: *${(nome || "mercado").toLowerCase()}${valor}${falta === "dia" ? " dia 12" : ""}*.` };
  }
  const nomes = junto || deles.length > 1 ? deles.map(nomeDe).filter(Boolean).map((n) => `*${n}*`).join(", ") : "";
  const texto = `${nomes ? `${nomes}: não` : "Não"} entendi o ${falta}. ${falta === "valor" ? "Quanto foi?" : foi ? "Foi quando?" : "Para quando?"}`;
  // (o valor sem fim não cabe no arquivo da pessoa: quem responde põe o certo no lugar)
  const guardar = pedidos.map((i, n) => {
    const k = valorRuim(i);
    if (k) return { ...i, [k]: 1e15 } as Intent;
    // dois dias errados na frase: o do mesmo mês, ou o da mesma ordem
    const ditos = diaRuim(i) ? [] : [...fold(frase).matchAll(OUTRO_DIA)].flatMap((m) => diaImpossivel(m[0], hoje, !JA_FOI.has(i.kind)) ?? []);
    const dito = ditos.find((x) => x.slice(5, 7) === diaDe(i).slice(5, 7)) ?? ditos[n] ?? ditos.at(-1);
    return dito ? comODia(i, dito, hoje) : i;
  });
  return { nome, texto, refaz: { pedidos: guardar, falta, vezes }, ...(falta === "dia" && foi ? { botoes: [{ titulo: "Hoje", texto: "hoje" }, { titulo: "Ontem", texto: "ontem" }] } : {}) };
}

/** O que vem depois do dia e não muda o dia: ", 10h", " às 9 da manhã", " cedo", "?" (sem acento). */
const HORA = /^(?:[,?! ]+(?:(?:as |la pelas |umas )?\d{1,2}(?:h(?:\d\d)?|:\d\d| horas?)|as \d{1,2}|(?:de |da |a |pela |bem )?(?:manha|tarde|noite|cedo)|(?:ao )?meio[- ]dia|mesmo))*[?! ]*$/;
/**
 * "ontem", "dia 12", "foi 12/11", "sexta": o dia, lido do mesmo jeito que na frase inteira. Null: a mensagem é outra coisa.
 * `era`: o dia errado do pedido. "31 de abril" respondido só com "dia 30" (ou "dia 30, 10h") é 30 de abril: o último que já passou, no
 * que já aconteceu, e o próximo, no que ainda vem. Só o mês de agora, com o dia do lado errado, vai para o mês vizinho.
 */
function diaDito(texto: string, hoje: string, foi: boolean, era: string): string | null {
  const escrito = texto.replace(/\s+/g, " ").replace(/[.!]+$/, "").trim().replace(/^(?:(?:foi|era|é|e|ah|no|na|em|para|pra|pro),? )+/i, "").replace(/^\d{1,2}(?=[?! ]*$)/, "dia $&");
  if (!escrito || escrito.length > 40) return null;
  const so = fold(escrito).match(/^dia (\d{1,2})\b(.*)$/), t = so && HORA.test(so[2]) ? `dia ${so[1]}` : escrito;
  // "45", "10/13": aqui só pode ser o dia, e a leitura do app poria hoje, calada. Vai um que não existe, e o app pergunta de novo
  const n = t.match(/^(?:dia )?(\d{1,2})(?:\/(\d{1,2}))?$/i)?.slice(1).map((x) => Number(x ?? 1));
  if (n && (n[0] < 1 || n[0] > 31 || n[1] < 1 || n[1] > 12)) return `${(era || hoje).slice(0, 7)}-00`;
  let lido: string | null = null;
  if (foi) {
    const g = parseMessage(`gastei 10 no xis ${t}`, hoje), i = g.length === 1 && (g[0].kind === "gasto" || g[0].kind === "gastoPrevisto") ? g[0] : null;
    // sobrou alguma coisa no nome: não era só o dia. "hoje" precisa estar escrito, para o que não se entendeu não virar hoje
    if (i && fold(i.descricao) === "xis" && i.data && (i.data !== hoje || new RegExp(`\\b(?:hoje|hj|agora|0?${Number(hoje.slice(8))}|segunda|terca|quarta|quinta|sexta|sabado|domingo)\\b`).test(fold(t)))) lido = i.data;
  } else {
    const g = parseMessage(`me lembra de xis ${t}`, hoje)[0];
    if (g?.kind === "compromisso" && fold(g.titulo) === "xis") lido = g.data ?? (g.mes ? `${g.mes}-01` : null);
  }
  const mes = era.slice(5, 7);
  if (!lido || !so || MAIS_QUE_O_DIA.test(so[2]) || !diaExiste(`2028-${mes}`)) return lido;
  // só o dia: o mês é o que ela disse
  const em = (y: number) => `${y}-${mes}-${so[1].padStart(2, "0")}`, serve = (y: number) => (foi ? em(y) <= hoje : em(y) >= hoje), este = Number(hoje.slice(0, 4)), dela = Number(era.slice(0, 4));
  if (dela !== este && mesNoAlcance(era.slice(0, 7), hoje) && serve(dela)) return em(dela);
  return serve(este) ? em(este) : mes === hoje.slice(5, 7) ? lido : em(foi ? este - 1 : este + 1);
}

function comODia(it: Intent, dia: string, hoje: string): Intent {
  const k = diaRuim(it) ?? comDia(it) ?? (it.kind === "emprestimo" ? "vence" : "data"), mes = monthKeyOf(dia);
  if (it.kind === "ganhoFixo") { const { aPartirDe: _a, ...resto } = it; return { ...resto, dia: Number(dia.slice(8)), ...(!diaExiste(dia) || mes > monthKeyOf(hoje) ? { aPartirDe: diaExiste(dia) ? mes : dia } : {}) }; }
  // "todo ano dia 31/11", respondido com "30/11": a repetição também passa a ser no dia certo
  const r = it.kind === "compromisso" && diaExiste(dia) ? it.repete : undefined, d = Number(dia.slice(8));
  const repete = r?.a === "ano" ? { ...r, mes: Number(dia.slice(5, 7)), dia: d } : r?.a === "mes" ? { ...r, dia: d } : r;
  return { ...it, [k]: String((it as Solto)[k] ?? "").length === 7 ? mes : dia, ...(repete ? { repete } : {}), ...(it.kind === "gasto" || it.kind === "pagar" ? { diaDito: true } : {}) } as Intent;
}

/** A resposta de "Foi quando?" e de "Quanto foi?": os pedidos completos. Null: a mensagem é outra coisa. */
export function respostaDoQueFaltou(texto: string, r: Refaz, hoje: string): Intent[] | null {
  const deNovo = (i: Intent) => ({ ...i, tentativas: r.vezes + 1 }) as unknown as Intent;
  if (r.falta === "valor") {
    const m = fold(numerosDaPergunta(texto)).replace(/\s+/g, " ").replace(/[.!?]+$/, "").trim().match(/^(?:(?:foi|foram|era|eram|e|eh|deu|sao|uns|umas|r\$),? ?)*(\d[\d.,]*(?: ?(?:mil|k)\b)?)(?: reais| conto| contos)?$/), v = m ? parseValor(m[1].replace(/[.,]$/, "")) : null;
    return v ? r.pedidos.map((i) => { const k = valorRuim(i); return deNovo(k ? ({ ...i, [k]: Number((i as Solto)[k]) < 0 ? -v : v } as Intent) : i); }) : null;
  }
  const dias = r.pedidos.map((i) => {
    if (valorRuim(i) && !diaRuim(i)) return "";
    const foi = JA_FOI.has(i.kind), dia = diaDito(texto, hoje, foi, diaDe(i));
    return foi && dia && dia > hoje && diaExiste(dia) ? null : dia;
  });
  return dias.includes(null) ? null : r.pedidos.map((i, n) => deNovo(dias[n] ? comODia(i, dias[n]!, hoje) : i));
}
