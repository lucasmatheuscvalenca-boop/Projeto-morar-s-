// A lista de contas do jeito que cada um escreve: "aluguel 900 dia 5 pago", "✅ luz 190 dia 10", "900 aluguel dia 5", "luz 190 venc 10",
// "aluguel 900 05/01". O "pago" e o "✅" são só daquela linha, e a data escrita é o dia de vencer. Antes, um "pago" na primeira linha dava a
// lista inteira como paga, e o resto entrava como gasto de dezembro, ou como outra conta igual.
import { categorizar } from "./categorias";
import { CONTA_TODO_MES, deOutroMes, DO_DIA_A_DIA, pedacos, semComecos, TUDO_PAGO } from "./conferir";
import { addMonths, daysInMonth, monthKeyOf } from "./dates";
import type { Recurring } from "./finance";
import { parseValor } from "./money";
import type { Intent } from "./parser";
import { fold } from "./text";

const LISTA_COMPRIDA = 4_000;
const EMOJI = "[\\u2705\\u2714\\u2611]\\uFE0F?";
const PAGA_NO_FIM = new RegExp(`(?:[\\s,;:–-]+(?<!\\bn[aã]o )(?<!\\bn[aã]o (?:foi|est[aá]) )(?:j[aá] )?(?:pag[oa]|pg|ok|quitad[oa]|paguei)|\\s*${EMOJI})[\\s.!]*$`, "iu");
const PAGA_NO_COMECO = new RegExp(`^[\\s•*–-]*${EMOJI}\\s*`, "u");
const EM_ABERTO = /(?:[\s,;:–-]+(?:ainda )?(?:n[aã]o (?:foi |est[aá] )?(?:paguei|pag[oa])|falta(?:ndo)?(?: pagar)?|pendente|em aberto|a pagar)|\s*[\u274C\u23F3])[\s.!]*$/iu;
const VALOR = "(?:r\\$ ?)?(\\d[\\d.,]*\\d|\\d)(?: reais)?", NOME = "((?:[oa] )?(?:meu |minha )?[a-z][a-z ]{1,38}?)", VENCE = "(?:(?:com )?(?:vence|vencimento|venc|vcto|vto)[.:]?(?: (?:em|no|para|pra))? )";
const DATA = `(${VENCE})?(?:no )?(dia )?(\\d{1,2})(?:/(\\d{1,2})(?:/(?:20)?(\\d{2}))?)?`;
/** o nome, o valor e a data, nas ordens em que as pessoas escrevem; os números dizem onde está cada um */
const JEITOS: [RegExp, [nome: number, valor: number, data: number]][] = [
  [new RegExp(`^${NOME} (?:(?:e|eh|custa) )?(?:de )?${VALOR},? ${DATA}$`), [1, 2, 3]],
  [new RegExp(`^${VALOR} (?:d[aeo] )?${NOME},? ${DATA}$`), [2, 1, 3]],
  [new RegExp(`^${DATA},? ${NOME} (?:de )?${VALOR}$`), [6, 7, 1]],
  [new RegExp(`^${NOME},? ${DATA},? ${VALOR}$`), [1, 7, 2]],
];
/** "luz 190", sem o dia: só vale na lista em que ela marcou o que já pagou */
const SEM_DATA = new RegExp(`^${NOME} (?:(?:e|eh|custa) )?(?:de )?${VALOR}$`);
const NAO_E_NOME = /\b(?:pag\w+|quit\w+|gastei|comprei|receb\w+|salario|ganh\w+|cai|caiu|deu|foi|era|custou|ficou|saiu|veio|vem|venc\w*|cartao|fatura|boleto|conta|contas|nao|todo|toda|dia|dias|guard\w+|lembr\w+|emprest\w+|dev\w+|parcel\w+|total|soma|de)$/;

export interface Linha { /** a linha como ela mandou */ cru: string; nome: string; valor: number; dia: number; /** AAAA-MM, se ela escreveu a data inteira */ mes: string | null; vence: boolean; /** o "pago" ou o "✅" é desta linha */ paga: boolean; /** ela escreveu "não paguei" */ aberta: boolean; /** o valor antes do nome, ou o "venc" */ torta: boolean; /** ela não disse o dia: é o da conta dela, ou nenhum (zero) */ semData?: true; /** a que já está nas contas dela */ dela?: Recurring }

function lerLinha(cru: string, contas: Recurring[], hoje: string): Linha | null {
  if (cru.length > 110) return null;
  const solta = cru.replace(/[()]/g, " "), aberta = EM_ABERTO.test(solta), semMarca = solta.replace(EM_ABERTO, "").replace(PAGA_NO_COMECO, "").replace(PAGA_NO_FIM, ""), paga = !aberta && (PAGA_NO_COMECO.test(cru) || PAGA_NO_FIM.test(solta));
  const t = semMarca.replace(/^[\s•*–-]+/, "").replace(/\s*[:=–—]\s*|\s+-\s+|\s+/g, " ").replace(/[.! ]+$/, "").trim(), f = fold(t);
  if (f.length !== t.length) return null;
  const delas = (nome: string) => contas.filter((c) => fold(c.conta).trim() === nome && !c.fim && c.semana == null && c.parcelas == null), seca = f.match(SEM_DATA);
  if (seca) {
    const nome = seca[1].replace(/^[oa] /, "").replace(/^(?:meu|minha) /, "").trim(), valor = parseValor(seca[2]), dela = delas(nome)[0], onde = f.indexOf(nome);
    if (valor && !NAO_E_NOME.test(nome) && !/\b(?:paguei|gastei|comprei|recebi|emprestei|guardei|nao)\b/.test(nome) && !(dela && !dela.dia)) return { cru, nome: t.slice(onde, onde + nome.length), valor, dia: dela?.dia ?? 0, mes: null, vence: false, paga, aberta, torta: false, semData: true, dela };
  }
  for (const [k, [re, [n, v, d]]] of JEITOS.entries()) {
    const m = f.match(re);
    if (!m || !(m[d] || m[d + 1] || m[d + 3])) continue;
    const nome = m[n].replace(/^[oa] /, "").replace(/^(?:meu|minha) /, "").trim(), dia = Number(m[d + 2]), mm = m[d + 3] ? Number(m[d + 3]) : null, valor = parseValor(m[v]);
    if (!valor || dia < 1 || dia > 31 || (mm != null && (mm < 1 || mm > 12)) || NAO_E_NOME.test(nome) || /\b(?:paguei|gastei|comprei|recebi|emprestei|guardei|nao)\b/.test(nome)) return null;
    // "05/01" é a data mais perto: em dezembro, é a de janeiro que vem
    const atual = monthKeyOf(hoje), mes = mm == null ? null : m[d + 4] ? `20${m[d + 4]}-${String(mm).padStart(2, "0")}` : Array.from({ length: 12 }, (_, i) => addMonths(atual, i - 6)).find((x) => Number(x.slice(5)) === mm)!;
    const iguais = delas(nome), onde = f.indexOf(nome);
    return { cru, nome: t.slice(onde, onde + nome.length), valor, dia, mes, vence: Boolean(m[d]), paga, aberta, torta: k === 1 || Boolean(m[d]) || k > 1, dela: iguais.find((c) => c.dia === dia) ?? iguais[0] };
  }
  return null;
}

/** As linhas da mensagem, com as que dá para ler. Nulo quando é outra coisa: pergunta, "paguei:" em cima, tudo pago, ou lista de outro mês. */
export function linhasDaLista(texto: string, contas: Recurring[], hoje: string): { linhas: (Linha | string)[]; lidas: Linha[]; /** "minhas contas:", em cima: é o cadastro dela */ cadastro?: string } | null {
  if (texto.length > LISTA_COMPRIDA || /\?/.test(texto) || !/\d/.test(texto)) return null;
  const separa = new RegExp(`(?<=\\b(?:pag[oa]|pg|ok|quitad[oa]|paguei)|${EMOJI})\\s*[,;]\\s*(?=\\p{L})|(?<=(?:dia |/)\\d{1,2})\\s*[,;]\\s*(?=\\d[\\d.,]* \\p{L})`, "iu");
  const l = semComecos(pedacos(texto).flatMap((x) => (x.length > 1_000 ? [x] : x.split(separa)))).filter((x) => x), semMarcas = fold(texto.split(/\n/).map((x) => x.replace(PAGA_NO_FIM, "")).join("\n"));
  if (!l.length || TUDO_PAGO.test(semMarcas) || /^(?:(?:eu|ja|hoje|ontem) )*(?:paguei|pagamos|quitei|gastei|comprei|recebi|pag[ao]s?|quitad[ao]s?)\b/.test(fold(l[0]))) return null;
  // "contas de janeiro:", "obrigada": o que não tem número fica de fora. "As pagas:" e "ainda não paguei:" mudam o que vem embaixo, e aí não é aqui
  const soltas = l.filter((x) => !/\d/.test(x)).map(fold), cadastro = l.find((x) => !/\d/.test(x) && /\b(?:fix[ao]s?|todo mes|cadastr\w+)\b|^(?:as |minhas )?contas\W*$/.test(fold(x).trim()));
  if (soltas.some((x) => /\b(?:pag\w+|quit\w+|receb\w+|gast\w+|nao|falta\w*|abert\w+|total|cartao|fatura)\b/.test(x))) return null;
  const todas = l.filter((x) => /\d/.test(x)).map((x) => lerLinha(x, contas, hoje) ?? x), marcou = todas.some((x) => typeof x !== "string" && (x.paga || x.aberta)), linhas = todas.map((x) => (typeof x !== "string" && x.semData && !marcou ? x.cru : x)), lidas = linhas.filter((x): x is Linha => typeof x !== "string");
  return lidas.length && (lidas.some((x) => x.mes) || !deOutroMes(texto, hoje)) ? { linhas, lidas, ...(cadastro ? { cadastro } : {}) } : null;
}

const emData = (mes: string, dia: number) => `${mes}-${String(Math.min(dia, daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5))))).padStart(2, "0")}`;
const capital = (n: string) => n.replace(/^./, (x) => x.toUpperCase());

/** O que cada linha com a data escrita ("aluguel 900 05/01") é: o valor da conta naquele mês, uma conta de uma vez só, ou um pagamento. */
function comData(x: Linha, hoje: string, temMarca: boolean, irmas: boolean): Intent {
  if (x.semData && !x.dela) return x.aberta ? { kind: "contaStatus", conta: x.nome, tipo: "naoPaguei" } : { kind: "gasto", valor: x.valor, descricao: capital(x.nome), data: hoje, noCartao: false };
  const atual = monthKeyOf(hoje), mes = x.mes ?? atual, data = emData(mes, x.dia), nome = x.dela?.conta ?? capital(x.nome), foi = x.paga || (data <= hoje && !temMarca && !x.vence && !x.aberta);
  if (foi) return x.dela ? { kind: "pagar", descricao: nome, valor: x.valor, data: data < hoje ? data : hoje, mesCerto: mes, ...(irmas ? { daDia: x.dia } : {}) } : { kind: "gasto", valor: x.valor, descricao: nome, data: data < hoje ? data : hoje, noCartao: false };
  if (x.dela) return { kind: "valorDaConta", conta: nome, valor: x.valor, data: hoje, vem: mes === atual ? "" : mes, dia: x.dia };
  return DO_DIA_A_DIA.has(categorizar(x.nome)) ? { kind: "gastoPrevisto", valor: x.valor, descricao: nome, data } : { kind: "contaAvulsa", conta: nome, valor: x.valor, data };
}

/**
 * A mensagem do jeito que o resto do app entende. `texto`: as linhas arrumadas ("aluguel 900 dia 5"), com as pagas no fim. `itens`: quando ela
 * escreveu a data, o que é cada linha. Nulo quando não há o que arrumar.
 */
export function listaCerta(texto: string, contas: Recurring[], hoje: string): { texto?: string; /** só as linhas em aberto */ abertas?: string; itens?: { linha: Linha; intent: Intent }[]; pagas: Linha[]; lidas: Linha[] } | null {
  const r = linhasDaLista(texto, contas, hoje);
  if (!r) return null;
  const { linhas, lidas } = r, atual = monthKeyOf(hoje), pagas = lidas.filter((x) => x.paga), irmas = (x: Linha) => contas.filter((c) => !c.fim && fold(c.conta).trim() === fold(x.nome)).length > 1;
  if (lidas.some((x) => x.mes)) {
    // só com todas lidas, nenhuma de um mês que passou, e alguma que ainda vem ou tem "pago": "uber 25 03/01" segue o caminho de sempre
    if (r.cadastro || lidas.length < linhas.length || lidas.some((x) => x.mes && x.mes < atual) || !lidas.some((x) => x.paga || emData(x.mes ?? atual, x.dia) > hoje) || (lidas.length < 2 && !lidas[0].dela && !lidas[0].paga && !lidas[0].vence)) return null;
    const temMarca = pagas.length > 0;
    return { itens: lidas.map((linha) => ({ linha, intent: comData(linha, hoje, temMarca, irmas(linha)) })), pagas, lidas };
  }
  // sem a data escrita, só arruma: quem decide o que é cada conta é o caminho de sempre
  const eConta = (x: Linha) => Boolean(x.dela) || CONTA_TODO_MES.test(fold(x.nome)), alguma = lidas.some(eConta), arruma = (x: Linha) => x.paga || (x.semData && x.dela) || (x.torta && (x.vence || eConta(x) || (alguma && !DO_DIA_A_DIA.has(categorizar(x.nome))))) || x.aberta;
  if (!lidas.some(arruma) || (linhas.length < 2 && !lidas[0].torta && !lidas[0].aberta && !/[^\x00-\u024f]/.test(texto) && !/\bok\b/i.test(texto))) return null;
  // ("van 250 não paguei", de uma conta que ela ainda não tem, nunca é um gasto que saiu)
  const nova = (x: Linha) => x.aberta && !x.dela;
  const emTexto = (x: Linha | string) => (typeof x === "string" ? x : !arruma(x) ? x.cru : nova(x) && (x.semData || linhas.length > 1) ? `${x.nome} ${String(x.valor).replace(".", ",")}${x.semData ? "" : ` dia ${x.dia}`} não paguei` : `${x.nome} ${String(x.valor).replace(".", ",")} ${(x.vence && !x.paga && !(x.dela && linhas.length > 1)) || nova(x) ? "vence " : ""}${x.semData && (x.paga || !x.dia) ? "" : `dia ${x.dia}`}${x.paga && !(x.semData && !x.dela) ? " pago" : ""}`.replace(/ {2,}/g, " ").trim());
  const emAberto = linhas.filter((x) => typeof x === "string" || !x.paga);
  const certo = (r.cadastro ? `${r.cadastro}\n` : "") + (emAberto.length ? [...emAberto, ...pagas].map(emTexto).join("\n") : pagas.length > 1 ? pagas.map((x) => `paguei ${emTexto(x).replace(/ pago$/, "")}`).join("\n") : emTexto(pagas[0]));
  // (já estava arrumada)
  return certo === texto.trim() && !pagas.length ? null : { texto: certo, abertas: emAberto.map(emTexto).join("\n"), pagas, lidas };
}

/**
 * Quem leu deu a lista com um engano que a própria linha desmente: a sem "pago" como já paga, a com data como outra conta, ou a paga como um gasto solto.
 * O resto do que ele leu fica.
 */
export function acertaALista(intents: Intent[], certa: ReturnType<typeof listaCerta>, hoje: string): Intent[] {
  if (!certa) return intents;
  const nomeDe = (i: Intent) => fold(("conta" in i && typeof i.conta === "string" && i.conta) || ("descricao" in i && i.descricao) || "").trim(), bate = (i: Intent, x: Linha) => /^(?:gasto|gastoPrevisto|contaAvulsa|contaFixa|pagar)$/.test(i.kind) && fold(x.nome).trim() === nomeDe(i) && (!("valor" in i) || i.valor == null || Math.abs((i.valor as number) - x.valor) < 0.005);
  return intents.map((i): Intent => {
    const item = certa.itens?.find((y) => bate(i, y.linha));
    // (com "todo mês" ou parcelas, quem leu sabe mais; e a conta de todo mês que ela ainda não tem fica como ele disse)
    if (item) return (i.kind === "contaFixa" && (i.parcelas || !item.linha.dela)) || (i.kind === "gasto" && (i.noCartao || i.parcelas)) || i.kind === item.intent.kind || ((item.linha.paga || (item.linha.aberta && !item.linha.dela)) && i.kind !== "gasto") ? i : item.intent;
    const paga = certa.pagas.find((x) => x.dela && bate(i, x)), dela = i.kind === "contaAvulsa" ? certa.lidas.find((x) => x.dela && !x.paga && bate(i, x)) : undefined;
    // (a luz de todo mês, dada como outra conta: é o valor dela neste mês)
    if (dela && i.kind === "contaAvulsa") return { kind: "valorDaConta", conta: dela.dela!.conta, valor: i.valor ?? dela.valor, data: hoje, vem: "", dia: dela.dia };
    return paga && i.kind === "gasto" && !i.noCartao && !i.parcelas ? { kind: "pagar", descricao: paga.dela!.conta, valor: i.valor, data: i.data <= hoje ? i.data : hoje } : i;
  });
}
