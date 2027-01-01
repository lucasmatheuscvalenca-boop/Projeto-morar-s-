// Mudar o que ela deve, dito de qualquer jeito: a parte D do plano (mudancas.ts). O cérebro só diz o quê; aqui o app lê, faz numa cópia, confere,
// grava tudo ou nada e escreve como era e como ficou. A parcela que está nas contas é uma conta como as outras: o dia, o valor e o pagamento dela
// passam por contasPlano.ts, e a dívida anda junto (parcelaPaga.ts). Aqui fica o que é só da dívida: quanto falta, o que foi pago a mais,
// quitar, quantas parcelas faltam, o nome e a que nunca existiu.
import { contradiz } from "./contradiz";
import { semRastro } from "./contasPlano";
import { feminino, quitar, type Divida } from "./coordenador";
import { guardarDivida, tirarDivida } from "./coordenadorConversa";
import { cartoesDaPista, rotuloCartao } from "./cartoesVisual";
import { addMonths, daysInMonth, monthDiff, monthKeyOf, parseISO } from "./dates";
import { comoFicaADivida, pagarParcela, perguntaDaParcela, porNasContas } from "./dividaNoMes";
import { computeAll, contaNoMes, faturaDaCompra, listaCartoes, valorNoMes, type Bill, type CartaoCfg, type Recurring } from "./finance";
import { numerosFalados } from "./falado";
import { acharItem, nomeLimpo, numero, Recusa, type ItemDela } from "./itens";
import { money, parseValor, r2 } from "./money";
import { apelido, casa, comONome, comPonto, CONDICAO, DEIXA, ditosDe, eLista, emDuvida, FALTOU, fazerConta, foiDito, jaDisseIsso, maiuscula, mesDele, NAO_BATEU, oQueDisse, type Leitura, type Mudanca, type PedidoDePlano, type Plano, type PlanoEsperando, type RespostaDoPlano } from "./mudancas";
import { acabou, baixarParcela, contaDaParcela, contasParecidas, mesmoNome, mesmoValor, nomeDoPagamento, parcelaPagaNo } from "./parcelaPaga";
import { BANCOS_RE, diaOuMesDito, lerMeio, type Intent } from "./parser";
import { datasetOf, mesDoComeco, ops } from "./repo";
import { mesmoAssunto } from "./sobreMim";
import type { Doc, UndoOp } from "./store";
import { cortar, fold, tokens } from "./text";

/** Uma dívida dela, com a conta que é a parcela. */
export interface ItemDivida extends ItemDela {
  tipo: "D"; id: string; x: Divida; conta: Recurring | null;
  /** o app é que pôs a parcela nas contas (a que já era dela só foi ligada) */
  criada: boolean;
  parcela: number | null;
  /** o primeiro mês em que a parcela ainda não foi paga, e quantas faltam dali em diante */
  abre: string; faltam: number | null;
}
export const ehDaDivida = (i: string): boolean => /^\s*D\s?\d/.test(i);
export const doNome = (n: string) => (feminino(n) ? "da" : "do"), mesLongo = (k: string, hoje: string) => `${mesDele(k)}${k.slice(0, 4) === hoje.slice(0, 4) ? "" : ` de ${k.slice(0, 4)}`}`;

/** O primeiro mês, deste em diante, com a parcela em aberto. */
function mesAberto(d: Doc, x: Divida, r: Recurring | null, hoje: string): string {
  let k = monthKeyOf(hoje);
  for (let n = 0; n < 24 && (parcelaPagaNo(d, x, k) || (r && !contaNoMes(r, k))); n++) k = addMonths(k, 1);
  return k;
}
const quantasFaltam = (x: Divida, r: Recurring | null, abre: string): number | null => (r?.parcelas != null ? Math.max(0, r.parcelas - monthDiff(r.inicio.slice(0, 7), abre)) : x.parcela ? quitar(x.saldo, x.juros, x.parcela)?.meses ?? null : null);
/** As dívidas dela, na ordem em que ela contou. */
export function dividasDela(d: Doc, hoje: string): ItemDivida[] {
  return (d.dividas ?? []).filter((x) => x.saldo > 0.004).map((x, n): ItemDivida => {
    const r = contaDaParcela(d, x, monthKeyOf(hoje)), abre = mesAberto(d, x, r, hoje), parcela = r ? valorNoMes(r, abre) || r.valor : x.parcela ?? null, faltam = quantasFaltam(x, r, abre);
    return {
      codigo: `D${n + 1}`, tipo: "D", id: x.id, x, conta: r, criada: r != null && x.conta === r.id && !x.suaConta, parcela, abre, faltam, nome: nomeLimpo(x.nome), mes: null, dia: r?.dia ?? null, total: x.saldo, falta: x.saldo, fixo: false,
      marca: JSON.stringify([x.nome, x.saldo, x.parcela ?? null, r ? [r.id, r.valor, r.dia, r.parcelas, r.fim ?? ""] : "", abre]),
      linha: [`faltam ${numero(x.saldo)}`, parcela ? `parcela ${numero(parcela)}${r?.dia ? `, dia ${r.dia}` : ""}${r ? ` (C${r.id})` : ""}${faltam ? `, ${faltam} para acabar` : ""}` : "sem parcela", ...(x.juros > 0 ? [`${numero(r2(x.juros * 100))}% ao mês`] : [])].join(" | "),
    };
  });
}
export const linhasDasDividas = (l: ItemDivida[]): string => l.map((i) => `${i.codigo} ${i.nome} | ${i.linha}`).join("\n");

// ───────── ler ─────────

interface Mexe {
  i: ItemDivida; saldo?: number; parcela?: number; vezes?: number; nome?: string;
  /** o que ela pagou da parcela de `mes`, e o que pagou além dela */
  pagou?: { valor: number; mes: string }; aMais?: number;
  /** acabou, e o que saiu para isso (`semBolso`: nada saiu do dinheiro dela) */
  quitou?: number; semBolso?: true; /** ela disse que era isso que faltava: o que passa disso não é desconto */ eraIsso?: boolean;
  /** pagou no cartão: vai para a fatura (`cart` vazio: ela não tem cartão aqui). `data`: o dia em que foi, ou só o mês. `antigo`: antes de ela começar aqui */
  cartao?: { cart?: CartaoCfg; vezes: number }; data?: string; antigo?: true;
  /** trocou esta por outra, que entra junto */
  nova?: Nova; /** foi trocada junto com outra: a dívida que entrou é uma só, e é dita na última delas (`varias`) */ trocada?: true; varias?: true; /** o que a dívida nova tem a mais do que as que ela acabou: pode ter caído na conta */ sobrou?: number;
  /** o dia da parcela que ainda não está nas contas: ela entra, a partir de `de` */
  dia?: { dia: number; de: string };
  /** nunca existiu. "conta": a conta que já era dela sai junto. `fica`: a que o app criou não sai, porque ela disse que a parcela continua */
  sai?: "divida" | "conta"; fica?: true;
}
interface Opcao { titulo: string; texto: string; /** vale escrita, e não tem botão */ soEscrita?: true; linhas: Mudanca[]; /** com ela não sobra dúvida: nada disto se pergunta de novo */ certa?: true }
/** Sem esta resposta não dá nem para mostrar como ficaria. `quanto`: um número sozinho também responde, e entra no "valor" destas linhas. */
class Pergunta extends Error { constructor(readonly texto: string, readonly opcoes: Opcao[], readonly quanto?: Mudanca[], readonly nao?: string, /** os números da dívida nova entram no "{r}" */ readonly nova?: Mudanca[]) { super(texto); } }
interface Leu { l: Leitura; hoje: string; dividas: ItemDivida[]; linhas: Mudanca[]; p: PedidoDePlano; naoFiz: string[]; jaAssim: ItemDivida[]; /** a dívida nova de cada "por um empréstimo" da frase: as que ela trocou pela mesma entram na mesma */ novas?: Map<number, Nova>; /** só quando é para fazer: os cartões, as contas e o mês em que ela começou */ d?: Doc }

// (quando uma acaba, as de baixo mudam de número: a pergunta que ficou no ar acha a sua pelo nome, se só uma tem esse nome)
const achar = (dito: string, dividas: ItemDivida[]): ItemDivida | null => {
  const c = dito.match(/^\s*D\s?(\d+)/)?.[1], so = (t: string) => fold(t).replace(/[^a-z0-9]+/g, ""), nome = so(dito.split("|")[0].replace(/^\s*D\s?\d+[\s:.-]*/, "")), dela = c ? dividas.filter((y) => so(y.nome) === nome) : [];
  return dela.find((y) => y.codigo === `D${c}`) ?? (dela.length === 1 ? dela[0] : null);
};
const citar = (i: ItemDela) => `${i.codigo} ${i.nome}`;
const linha = (i: ItemDela, m: Partial<Mudanca>): Mudanca => ({ faz: "mudar", itens: [citar(i)], campo: "", para: "", vale: "", desde: "", ...m });
const A_MAIS = /\ba mais\b|\bextra\b|\bpor fora\b|\badiant\w+|\bamorti[sz]\w+|\babat\w+|\balem da (?:parcela|prestacao)\b/, PAGUEI = /\b(?:paguei|dei|mandei|adiantei|amorti[sz]ei|abati|depositei|passei|transferi|pus|coloquei|joguei)\b/;
/** O que ela disse logo antes deste número: que pagou ("paguei 300", "dei 300"), que só a dívida mudou ("ele abateu 400", "tá em 720"), ou nada disso. */
const PAGOU_MESMO = /\b(?:paguei|depositei|transferi|pixei|amorti[sz]ei|abati|adiantei|quitei)\b/, PERDOARAM = /\b(?:abateu|abateram|descont\w+|perdo\w+|tir(?:ou|aram)|diminuiu|diminuiram|baixou|baixaram|caiu|desceu|cortou|cortaram|deu|deram|liberou|ganhei|consegui)\b/;
function gesto(f: string, n: number): "pagou" | "divida" | null {
  const t = f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"), k = t.search(new RegExp(`(?<![\\d.,])${numero(n).replace(",", "[.,]")}(?![\\d]|[.,]\\d)`)), antes = k < 0 ? "" : t.slice(0, k);
  const ultimo = [...antes.matchAll(new RegExp(`(${PAGOU_MESMO.source}|\\b(?:dei|mandei|passei|pus|coloquei|botei|joguei)(?= (?:[a-z$]+ ){0,2}$))|${PERDOARAM.source}|\\b(?:ta|esta|devo|devendo|falta\\w*|resta\\w*|saldo|ficou|virou|agora)\\b`, "g"))].at(-1);
  return ultimo ? (ultimo[1] ? "pagou" : "divida") : PAGOU_MESMO.test(f) && !PERDOARAM.test(f) ? "pagou" : null;
}
const PAGA = "(?:pagou|pagaram|quitou|quitaram|acertou|bancou|cobriu)", DELA_MESMA = /\b(?:paguei|quitei|acertei|zerei|dei|mandei|pagamos|quitamos|a gente (?:ja )?(?:pagou|quitou|acertou))\b/;
/** Acabou sem sair dinheiro dela: "meu irmão perdoou a dívida", "minha mãe pagou o dentista pra mim", "troquei por um empréstimo". */
function naoSaiuDela(x: Leu, i: ItemDivida, umaParte = false): boolean {
  const { f } = x.l.dito, dela = f.split(/[;!?]|[,.](?!\d)| e | mas | porem /).filter((p) => falou(i.nome, tokens(p))).join(" ; "), t = new RegExp(`${DELA_MESMA.source}|\\b${PAGA}\\b|\\bperdo`).test(dela) || TROQUEI.test(dela) ? dela : f;
  // ("peguei um empréstimo pra quitar o cheque especial", "peguei outro e quitei com ele": também é troca)
  if (!umaParte && PEGUEI.test(f) && !/\bnao\b/.test(dela) && (/\bcom (?:ele|ess[ea]|isso|o dinheiro)\b/.test(dela) || falou(i.nome, tokens(f.match(COM_ELE)?.[0] ?? "")) > 0 || (PEGUEI.test(dela) && /\bp(?:ra|ara) (?:quitar|pagar|acabar com|zerar)\b/.test(dela)) || (falou(i.nome, tokens(f.match(PRA_QUITAR)?.[1] ?? "")) > 0 && !DELA_MESMA.test(dela)))) return true;
  if (DELA_MESMA.test(t) || (!umaParte && /\b(?:metade|parte|quase|um pouco)\b/.test(t)) || new RegExp(`\\bnao (?:\\w+ ){0,2}?(?:${PAGA}|perdo\\w+|troquei|trocamos)\\b`).test(t)) return false;
  if (/\bperdo(?:ou|aram|ad[ao])\b/.test(t) || TROQUEI.test(t)) return true;
  const quem = t.match(new RegExp(`\\b([a-z]{2,}) (?:(?:ja|ate|que|tambem|tbm) )*${PAGA}\\b`))?.[1];
  return quem != null && !/^(?:me|eu|gente|que|ja|quem|nao|vc|voce|se)$/.test(quem) && (!tokens(i.nome).includes(quem) || /\bp(?:ra|or|ara) mim\b/.test(t));
}
/** "Peguei um empréstimo pra quitar a tia e o cheque especial": o verbo é um só, e vale para todas as que vêm depois dele. */
const PRA_QUITAR = /\bp(?:ra|ara) (?:quitar|pagar|acabar com|zerar) ((?:(?!\b(?:quitei|quitamos|paguei|pagamos|zerei|mandei|dei|gastei|comprei|transferi|recebi)\b)[^.;!?])*)/;
/** "Quitei o cheque especial e a tia com ele": os dois nomes, com um verbo só. */
const COM_ELE = /\b(?:quitei|quitamos|paguei|pagamos|zerei|zeramos|acabei com)\b(?:(?!\b(?:quitei|quitamos|paguei|pagamos|zerei|zeramos|mandei|gastei|comprei)\b)[^.;!?])*\bcom (?:ele|ess[ea]|isso|o dinheiro)\b/;
const TROQUEI = /\btroc(?:amos|ou)\b.*\bpor (?:um |uma |outr[oa] )?(?:\w+ )?(?:emprestimo|financiamento|consignado|credito|divida)\b|\btroquei\b.*\bpor (?:um |uma |outr[oa] )?(?:\w+ )?(?:emprestimo|financiamento|consignado|credito|divida)\b/, PEGUEI = /\b(?:peguei|pegamos|fiz|fizemos) (?:um |outro |mais um )?(?:novo )?(?:emprestimo|financiamento|consignado)\b/;
const MEXEU = "troquei|trocamos|trocou|quitei|quitamos|paguei|pagamos|zerei|zeramos|acabei|juntei|juntamos|refinanciei|refinanciamos|transformei|peguei|pegamos|fiz|fizemos|mandei|dei|gastei|comprei|parcelas?|prestac\\w+", UMA_DAS = "(emprestimo|financiamento|consignado)\\b";
/** "Quitei o cheque especial com um empréstimo", "juntei os dois num empréstimo só", "o cheque virou um empréstimo": é o mesmo que "troquei por um empréstimo". */
const comoTroca = (f: string): string => f
  .replace(new RegExp(`\\b(?:quitei|quitamos|paguei|pagamos|zerei|zeramos|acabei com|juntei|juntamos|refinanciei|refinanciamos|transformei) ((?:(?!\\b(?:${MEXEU})\\b)[^.;!?\\d]){2,90}?) (?:(?:com|em|por|pra|para) (?:um|uma|outro)|num|em) (?:so )?(?:novo )?${UMA_DAS}`), "troquei $1 por um $2")
  .replace(new RegExp(`\\b((?:[oa]s?|minha|meu) (?:(?!\\b(?:${MEXEU}|nao)\\b)[^.;!?\\d]){2,60}?) (?:virou|viraram) (?:um )?(?:so )?(?:novo )?${UMA_DAS}`), "troquei $1 por um $2");
/** "Renegociei o cheque: agora são 6 de 290", e não saiu do bolso dela: ficou uma dívida no lugar, e ela não pode sumir. */
const SAO_TANTAS = /(?<![\d.,])\d{1,3} ?(?:x|vezes|parcelas|prestacoes)? ?de (?:r\$ ?)?\d/, FICOU_OUTRA = /\b(?:emprestimo|financiamento|consignado|renegoci\w+|refinanci\w+|parcel(?:ei|amos|ou|aram)|acordo)\b/;
/** A dívida que entrou no lugar desta: as duas são gravadas juntas. `id` e o nome que vale saem quando ela é gravada. */
interface Nova { nome: string; valor: number; vezes: number; parcela: number; juros: number; dia?: number; id?: string }
/** "Por um empréstimo", "por outro financiamento": onde começa o que ela pegou. */
const POR_UMA = /\bpor (?:um |uma |outr[oa] )?(?:\w+ )?(?:emprestimo|financiamento|consignado|credito|divida)\b/g;
/** As palavras de quem conta a dívida nova. Um pedaço com outra coisa ("e paguei 1.200 do aluguel") não é dela. */
const SO_DA_NOVA = /^(?:(?:r\$ ?)?\d[\d.,]*x?(?: |$)|(?:%|[aeo]|as|os|uma?s?|uns|em|de|d[ao]s?|n[ao]|por|para|pra|com|sem|que|ja|so|ao|mais|ate|cada|vezes|x|parcel\w+|prestac\w+|reais|conto|mil|mes|meses|mensa\w+|anos?|todos?|dia|venc\w+|cai|sao|foi|foram|deu|fic\w+|vou|vai|vao|pag(?:ar|ando|o|a)|juros?|taxa|total|valor|tudo|sempre|primeira|comec\w+|termin\w+|acab\w+|peguei|pegamos|fiz|fizemos|nov[oa]|outr[oa]|emprestimo|financiamento|consignado|credito|divida|quitar|el[ae]|eu|me|gerente|banco|fez|fizeram|liber\w+|aprov\w+|oferec\w+|consegui\w*|cobr\w+|barat\w+|menor\w*|melhor\w*)(?: |$))+$/;
/** ("quitei a tia e troquei o cheque por um empréstimo" + "900": a resposta da pergunta da tia, que fica no fim da frase guardada, não é do empréstimo) */
const SO_O_NUMERO = /\. (?:(?:foi|foram|sao|deu|so|uns|paguei|pagamos|saiu|sairam|isso|sim),? )*(?:r\$ ?)?\d[\d.,]*(?: reais| conto)?(?= ?(?:\.|$))/g;
const TROCOU = "trocou ", emReais = (t: string | undefined) => (t == null ? null : parseValor(t.replace(/[.,]+$/, "")));
/** O juro por mês que faz `vezes` parcelas pagarem `valor` (0,0441), sempre para baixo: com ele, a última parcela paga tudo. */
function juroDe(valor: number, vezes: number, parcela: number): number {
  let menos = 0, mais = 1;
  if (vezes * parcela > valor + 0.004) for (let k = 0; k < 40; k++) { const j = (menos + mais) / 2; if ((parcela * (1 - (1 + j) ** -vezes)) / j > valor) menos = j; else mais = j; }
  return Math.floor(menos * 10000) / 10000;
}
/** "Por um empréstimo de 1.500 em 6 de 290": quanto, em quantas vezes e de quanto. O que ela não disse, o app pergunta antes de mexer em qualquer coisa. */
function lerNova(m: Mexe, delas: Mudanca[], x: Leu): Nova | undefined {
  const f = x.l.dito.f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"), { i } = m;
  const ficou = !TROQUEI.test(f) && !PEGUEI.test(f);
  if (ficou && !(SAO_TANTAS.test(f) && FICOU_OUTRA.test(f.replace(new RegExp(tokens(i.nome).join("|"), "g"), " ")))) return undefined;
  // (duas trocas na mesma frase: a desta é a que vem logo depois do nome dela)
  const daqui = ficou ? f.slice(Math.max(0, f.search(new RegExp(`\\b(?:${tokens(i.nome).join("|")})\\b`)))) : f.slice(Math.max(0, f.search(TROQUEI.test(f) ? /\btroc(?:amos|ou)\b|\btroquei\b/ : PEGUEI))), onde = TROQUEI.test(f) ? [...daqui.matchAll(POR_UMA)].map((k) => k.index) : [], k = Math.max(0, onde.findIndex((ate, n) => falou(i.nome, tokens(daqui.slice(onde[n - 1] ?? 0, ate))) > 0)), ja = x.novas?.get(k);
  if (ja) return ja;
  // ("a tia perdoou a dívida e troquei o cheque especial por um empréstimo": a da tia acabou, e não virou empréstimo nenhum)
  if (onde.length && /[a-z]{3}/.test(daqui.slice(0, onde[0]).replace(/^\w+/, "").replace(/\b(?:tudo|tod[oa]s?|el[ae]s?|ess[ea]s?|isso|dividas?|duas|dois|tres|por)\b/g, "")) && !falou(i.nome, tokens(daqui.replace(POR_UMA, " "))) && falou(i.nome, tokens(f.slice(0, f.length - daqui.length)))) return undefined;
  // (e só os pedaços que falam dela: o que pagou ou comprou na mesma mensagem tem os próprios números)
  const g = daqui.slice(onde[k] ?? 0, onde[k + 1]).replace(/^por /, "").replace(SO_O_NUMERO, "").split(/[;!?\n]|[,.](?!\d)| e | mas /).map((y) => y.replace(/\s+/g, " ").trim()).filter((y, n) => !n || SO_DA_NOVA.test(y)).join(" , "), qual = g.match(/\b(emprestimo|financiamento|consignado|credito|divida)\b/)?.[1] ?? "emprestimo", nome = ({ emprestimo: "empréstimo", credito: "crédito", divida: "dívida" } as Record<string, string>)[qual] ?? qual, a = feminino(nome) ? "a" : "o";
  // o que já se sabe, da frase e das respostas dela ("trocou 1500;6;;" + "290")
  const PAR = /(?<![\d.,])(\d{1,3}) ?(?:x|vezes|parcelas|prestacoes)? ?(?:de|por) (?:r\$ ?)?(\d[\d,]*)(?! ?(?:x\b|vezes|parcelas|prestacoes|%))/, VEZES = /(?<![\d.,])(\d{1,3}) ?(?:x\b|vezes|parcelas|prestacoes|meses)/, PARCELA = /\b(?:parcelas?|prestac\w+)(?: (?:fic\w+|e|sao|de|a|em|por))* (?:r\$ ?)?(\d[\d,]*)|(\d[\d,]*) (?:reais )?(?:por mes|ao mes|mensa\w+|cada)\b/;
  const semDia = (t: string) => t.replace(/\b(?:todo )?dia \d{1,2}\b|\d[\d,]* ?(?:%|por cento)/g, " "), ler = (t: string) => { const par = t.match(PAR), vezes = par?.[1] ?? t.match(VEZES)?.[1], um = t.match(PARCELA), parcela = emReais(par?.[2] ?? um?.[1] ?? um?.[2]); return { vezes: vezes ? Number(vezes) : null, parcela, soltos: [...t.replace(PAR, " ").replace(VEZES, " ").replace(PARCELA, " ").matchAll(/\d[\d,]*/g)].map((n) => emReais(n[0])).filter((n): n is number => n != null && n > 0) }; };
  const sei = delas.find((y) => y.para.startsWith(TROCOU))?.para.slice(TROCOU.length).split(";"), /* (o que a frase dizia já está guardado: lida de novo com a resposta junto, a resposta contava duas vezes) */ da = ler(sei ? "" : semDia(g));
  let valor = emReais(sei?.[0]) ?? da.soltos.find((n) => n > 31) ?? null, vezes = Number(sei?.[1]) || da.vezes, parcela = emReais(sei?.[2]) ?? da.parcela;
  if (sei?.[3]) {
    const r = ler(semDia(sei[3])), falta = () => [valor, vezes, parcela].filter((v) => v == null).length;
    vezes ??= r.vezes; parcela ??= r.parcela;
    // (o número sozinho é o que faltava: o maior é o valor, e o pequeno é quantas são)
    for (const n of r.soltos.sort((p, q) => q - p)) { if (valor == null && (falta() === 1 || n > 120)) valor = n; else if (vezes == null && Number.isInteger(n) && (falta() === 1 || n <= 120)) vezes = n; else if (parcela == null) parcela = n; }
  }
  const com = (r: string) => x.linhas.map((y) => (y === (delas.find((k) => k.campo === "feito") ?? delas[0]) ? { ...linha(i, { campo: "feito" }), itens: y.itens, para: `${TROCOU}${valor ?? ""};${vezes ?? ""};${parcela ?? ""};${r}` } : y)), novo = `${a} ${nome} nov${a}`, d_ = `d${novo}`;
  const pede = (texto: string, opcoes: Opcao[] = []) => { throw new Pergunta(texto, opcoes, undefined, `Certo, ficou tudo como estava. De *${i.nome}* ainda faltam *${money(i.total)}*.`, com("{r}")); };
  if (vezes != null && (vezes < 1 || vezes > 420)) vezes = null;
  if (valor == null && vezes != null && parcela != null) pede(`De quanto é ${novo}? Em ${vezes} de ${money(parcela)}, ao todo, saem *${money(r2(vezes * parcela))}*, com os juros.`, i.total <= vezes * parcela + 0.004 ? [{ titulo: cortar(money(i.total), 20), texto: `são ${money(i.total).replace(/\u00a0/g, " ")}`, linhas: com(numero(i.total)) }] : []);
  if (valor == null) pede(`De quanto é ${novo}, em quantas parcelas, e de quanto cada uma? Por exemplo: *1.500 em 6 de 290*.`);
  if (vezes == null && parcela == null) pede(`Em quantas parcelas é ${novo}, e de quanto cada uma? Por exemplo: *6 de 290*.`);
  if (vezes == null) pede(`Em quantas parcelas de ${money(parcela!)} é ${novo}?`);
  if (parcela == null) pede(`De quanto é cada parcela ${d_}?`);
  if (vezes! * parcela! < valor! - 0.004) { const eram = `${vezes} de ${money(parcela!)} são *${money(r2(vezes! * parcela!))}*, menos do que os *${money(valor!)}* ${d_}.`; valor = null; vezes = null; parcela = null; pede(`${eram} Me manda de novo o valor, quantas são e de quanto cada uma. Por exemplo: *1.500 em 6 de 290*.`); }
  const juros = juroDe(valor!, vezes!, parcela!), dia = Number(g.match(/\b(?:todo|vence|cai|pago|paga|sempre)(?: no| todo)? dia (\d{1,2})\b/)?.[1] ?? 0);
  if (juros > 0.2) x.l.duvidas.push({ texto: `São *${vezes} de ${money(parcela!)}* mesmo? Dá uns ${numero(Math.round(juros * 100))}% de juros por mês.` });
  const nova: Nova = { nome: `${maiuscula(nome)} nov${a}`, valor: valor!, vezes: vezes!, parcela: parcela!, juros, ...(dia >= 1 && dia <= 31 ? { dia } : {}) };
  (x.novas ??= new Map()).set(k, nova); return nova;
}
/** As que ela trocou por outra, pelo que escreveu: saem juntas, ou nenhuma sai. */
export function asTrocadas(texto: string, dividas: ItemDivida[], hoje: string): string[] {
  const dito = oQueDisse(texto, [], hoje), x = { l: { dito } } as unknown as Leu; dito.f = comoTroca(dito.f);
  return TROQUEI.test(dito.f) || PEGUEI.test(dito.f) ? dividas.filter((i) => naoSaiuDela(x, i)).map((i) => i.codigo) : [];
}
/** O nome da nova não pode ser lido como o de outra dívida, nem como o de uma conta dela ("Consignado novo", com a conta "Consignado"). */
function nomeDaNova(d: Doc, nome: string, mes: string): string {
  const usados = [...(d.dividas ?? []).map((y) => y.nome), ...d.recurring.filter((r) => !acabou(r, mes)).map((r) => r.conta)], livre = (n: string) => !usados.some((u) => mesmoNome(u, n));
  return [nome, "Empréstimo novo", ...(/^Empréstimo\b/.test(nome) ? [] : ["Dívida nova"]), ...[2, 3, 4, 5].map((k) => `Empréstimo ${k}`), "Dívida nova"].find(livre) ?? nome;
}
const NAO_PEGUEI = /\b(?:nao|nunca|nem) (?:\w+ ){0,2}?(?:peguei|fiz|fizemos|pegamos|tomei|existe|existiu|tenho|e meu|e minha|era meu|era minha|devo|contratei|assinei|aceitei|saiu|aprov\w+)\b|\b(?:engan\w+|anot\w+ errad\w*|errei|sem querer|repetid\w+|duplicad\w+|duas vezes|em dobro)\b/;
const DIZ_QUANTO_FALTA = /\b(?:devo|devendo|falta\w*|resta\w*|saldo)\b|\b(?:subiu|aumentou|pulou|passou|foi) p(?:ra|ara) (?:r\$ ?)?\d/;
/** "8x", "8x260", "8 parcelas de 260", "parcela 260": as parcelas; o resto é o quanto falta. */
function lerValor(para: string, m: Mexe, x: Leu, ate = "") {
  const t = fold(para).replace(/r\$/g, "").replace(/\s+/g, " ").trim(), { i } = m, base = i.parcela ?? 0, vezes = t.match(/^(\d{1,3}) ?(?:x|vezes|parcelas?)(?: ?(?:de )?([\d.,]+))?$/), parcela = t.match(/^(?:a )?parcelas? (?:de )?(.+)$/)?.[1] ?? vezes?.[2];
  if (vezes) { m.vezes = Number(vezes[1]); if (m.vezes < 1) throw new Recusa("o número de parcelas não dá"); if (!ate && !foiDito(m.vezes, x.l.dito, i)) x.l.duvidas.push({ texto: "O número de parcelas está certo?" }); }
  if (parcela && !(vezes && Math.abs((parseValor(parcela) ?? 0) - base) < 0.005)) { if (!base && /^[+-]|metade|dobro/.test(parcela)) throw new Recusa(`eu ainda não sei a parcela ${doNome(i.nome)} *${i.nome}*. Me diz o valor?`); m.parcela = fazerConta(parcela, base, { ...i, total: base }, x.l); }
  if (vezes || parcela) return;
  // ("=700": ela já disse que é o que falta)
  const certo = /^\s*=/.test(para), f = x.l.dito.f; m.saldo = fazerConta(para.replace(/^\s*=/, ""), i.total, i, x.l);
  if (certo || !/^[\d.,]+$/.test(t) || !PAGUEI.test(f) || !foiDito(m.saldo, x.l.dito) || DIZ_QUANTO_FALTA.test(f) || gesto(f, m.saldo) === "divida") return;
  const linhas = (y: Partial<Mudanca>) => x.linhas.map((k) => (k.para === para && k.itens.some((q) => achar(q, [i])) ? { ...k, ...y } : k));
  throw new Pergunta(`*${money(m.saldo)}* ${doNome(i.nome)} *${i.nome}* é o que você pagou, ou o que ainda falta?`, [{ titulo: "Foi o que paguei", texto: "foi o que eu paguei", linhas: linhas({ faz: "dividir", campo: "", para: `${t} pago; resto` }) }, { titulo: "É o que falta", texto: "é o que ainda falta", linhas: linhas({ para: `=${t}` }) }]);
}
const mesDaParcela = (i: ItemDivida, hoje: string) => (i.abre === monthKeyOf(hoje) ? i.abre : null);
/** "1000 a mais pago; resto", "parcela pago; resto", "100 pago; resto": o que saiu do bolso dela, e de onde ele desce. */
function lerPago(q: Mudanca, m: Mexe, x: Leu) {
  const { i } = m, { f } = x.l.dito, partes = q.para.split(";").map((t) => fold(t).trim()).filter(Boolean), pagas = partes.filter((t) => /\b(?:pag[oa]s?|hoje)\b/.test(t)), com = (para: string) => x.linhas.map((y) => (y === q ? { ...y, para } : y)), P = i.parcela ?? 0, mes = mesDaParcela(i, x.hoje);
  if (q.para === VARIAS) throw new Recusa(`${doNome(i.nome)} *${i.nome}*, no cartão, eu só anoto a parcela de ${mesDele(i.abre)}, uma de cada vez`);
  if (!pagas.length) throw new Recusa(`"${nomeLimpo(q.para)}" não diz quanto você pagou`, true);
  if (partes.some((t) => /20\d\d-\d\d/.test(t) && !pagas.includes(t))) x.naoFiz.push("O dia do resto eu não guardo na dívida. Para eu te lembrar, manda como conta, com o valor e o dia.");
  for (const t of pagas) {
    const mais = /\b(?:a mais|extra)\b/.test(t), daVez = /^(?:a )?(?:parcela|prestacao)\b(?! ?de)/.test(t), proxima = /^(?:a )?proxima\b/.test(t), quanto = t.replace(/\b(?:pag[oa]s?|hoje|a mais|extra|(?:a )?parcela(?: de)?|(?:a )?proxima|reais)\b/g, "").replace(/r\$/g, "").trim();
    if (!daVez && !proxima && !quanto) throw new Recusa(`"${nomeLimpo(q.para)}" não diz quanto você pagou`, true);
    if ((daVez || proxima) && !P && !quanto) throw new Pergunta(`Quanto você pagou ${doNome(i.nome)} *${i.nome}*? Pode mandar só o valor.`, [], com("{v} pago; resto"));
    const v = quanto ? fazerConta(quanto, i.total, i, x.l) : P;
    if ((mais || !P) && naoSaiuDela(x, i, true)) { m.saldo = r2((m.saldo ?? i.total) - v); continue; }
    if (mais || !P || (!daVez && !proxima && A_MAIS.test(f) && !/\bparcela e\b/.test(f))) m.aMais = r2((m.aMais ?? 0) + v);
    else if (proxima) m.pagou = { valor: v, mes: i.abre };
    // ("mandei 1.000 para o consignado", com a parcela de 400 em aberto: é ela, e o resto desce a dívida)
    else if (mes) { const passa = v > P && !mesmoValor(v, P); m.pagou = { valor: passa ? P : v, mes }; if (passa) m.aMais = r2((m.aMais ?? 0) + v - P); }
    else if (daVez || mesmoValor(v, P)) {
      const ja = addMonths(i.abre, -1);
      throw new Pergunta(`A parcela de ${mesDele(ja)} ${doNome(i.nome)} *${i.nome}* já está paga. Os *${money(v)}* são a de ${mesDele(i.abre)}, ou foram a mais?`, [{ titulo: cortar(`A de ${mesDele(i.abre)}`, 20), texto: `é a de ${mesDele(i.abre)}`, linhas: com(`proxima ${numero(v)} pago; resto`), certa: true }, { titulo: "Foi a mais", texto: "foi a mais", linhas: com(`${numero(v)} a mais pago; resto`), certa: true }]);
    } else m.aMais = r2((m.aMais ?? 0) + v);
  }
  // "mandei os 6.000 do consignado", com 6.000 faltando: é tudo, com a parcela deste mês dentro (e com os juros dela, até 6.120). Mais do que isso, ela
  // confirma, e o que vale é o que saiu ao todo. (o que ela pagou das outras, na mesma mensagem, continua no pedido)
  const saiu = r2((m.pagou?.valor ?? 0) + (m.aMais ?? 0)), passou = m.aMais != null || (m.pagou != null && m.pagou.valor < P * 0.95), comJuros = r2(i.total * (1 + (m.pagou && i.x.pagas?.[m.pagou.mes] == null ? i.x.juros : 0)));
  if (!passou || saiu < i.total - 0.004 || (!m.pagou && saiu <= i.total + 0.004)) return;
  if (saiu > comJuros + 0.01) throw new Pergunta(`Faltavam *${money(i.total)}* ${doNome(i.nome)} *${i.nome}*, e você pagou *${money(saiu)}*. Acabou essa dívida?`, [{ titulo: "Acabou", texto: "acabou", certa: true, linhas: [...x.linhas.filter((y) => !y.itens.some((t) => achar(t, [i]))), linha(i, { campo: "feito", para: "sim" }), linha(i, { campo: "valor", para: numero(saiu) })] }]);
  m.quitou = saiu; delete m.pagou; delete m.aMais;
}
const SEM_BOLSO = "sem dinheiro", VARIAS = "varias parcelas no cartao; pago";

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro", DIAS = "segunda|terca|quarta|quinta|sexta|sabado|domingo";
const pedacos = (f: string) => f.split(/[;!?\n]|,(?!\d)|\.(?!\d)| e | mas /).map((p) => p.trim()).filter(Boolean);
const temNumero = (p: string, n: number) => new RegExp(`(?<![\\d.,])${numero(n).replace(",", "[.,]")}(?:,0+)?(?![\\d]|[.,]\\d)`).test(p.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"));
/** "Saiu por 5.200", "foram 900 no total": só o valor, sem dizer de quê. */
const SO_O_VALOR = /^(?:(?:eu|ja|saiu|sairam|foi|foram|paguei|ficou|fechei|por|com|deu|custou|mandei|tudo|total|final|no|ao|todo|valor|r\$|reais|conto|mil|uns|umas|so|isso|de|os?|a vista|pix|\d[\d.,]*) ?)+$/;
const NO_CARTAO = /\b(?:no|pelo|com o|com|via) (?:meu )?(?:cartao|credito)\b/, DO_CARTAO = /\b(?:cartao|credito|rotativo|fatura)\b/;
/** O jeito ou o dia, solto na frase ("no cartão nubank", "ontem", "em novembro"): é do pagamento de antes; no começo, do que vem depois. */
const SOLTO = new RegExp(`^(?:(?:foi|tudo|isso|ja|la|eu) )*(?:(?:no|pelo|com o|com|via) (?:meu )?(?:cartao|credito)(?: de credito)?(?: d[eo])?(?: [a-z\\d]+)?(?: em \\d{1,2} ?(?:x|vezes))?|(?:ante|antes de )?ontem(?: (?:de|a|cedo) ?[a-z]*)?|(?:no )?dia \\d{1,2}(?: de (?:${MESES}))?|\\d{1,2}/\\d{1,2}|(?:em|no mes de) (?:${MESES})|(?:no )?mes passado|(?:n[ao] )?(?:${DIAS})(?: feira|-feira)?(?: passad[ao])?|(?:(?:parcel|divid)\\w+ )?(?:em )?\\d{1,2} ?(?:x|vezes|parcelas|prestacoes)(?: de (?:r\\$ ?)?[\\d.,]+)?(?: (?:sem|com) juros)?|(?:parcel|divid)\\w+ em \\d{1,2})$`);
/** Em quantas vezes, no cartão: "em 3x", "em 3 parcelas", "parcelei em 3". ("Paguei 3 parcelas do carro no cartão" é outra coisa) */
const emVezes = (t: string): number => Number(t.match(/\b(\d{1,2}) ?(?:x|vezes)\b/)?.[1] ?? t.match(/\bem (\d{1,2}) (?:parcelas|prestacoes)\b/)?.[1] ?? t.match(/\b(?:parcel|divid)\w+ (?:[a-z]+ ){0,3}?em (\d{1,2})\b/)?.[1] ?? 1) || 1;
/** O que a frase diz deste pagamento: "paguei 200 pra tia no cartão e 50 no mercado" são dois. */
function trecho(f: string, i: ItemDivida, valores: number[]): string {
  const p = pedacos(f), meu = p.map((q) => falou(i.nome, tokens(q)) > 0 || valores.some((v) => temNumero(q, v)));
  return p.filter((q, k) => { if (meu[k]) return true; if (!SOLTO.test(q)) return false; let a = k; while (a >= 0 && SOLTO.test(p[a])) a--; if (a < 0) { a = k; while (a < p.length && SOLTO.test(p[a])) a++; } return Boolean(meu[a]); }).join(" ");
}
/** "Rotativo do cartão", "Nubank": a dívida é a do cartão. ("Empréstimo Itaú" não é) */
const ehDeCartao = (nome: string): boolean => DO_CARTAO.test(fold(nome)) || new RegExp(`^(?:(?:divida|acordo) (?:d[oae] )?)?(?:${BANCOS_RE})$`).test(fold(nome).trim());
/** Este pagamento foi no cartão de crédito? A dívida do próprio cartão ("joguei 300 no cartão") é outra coisa. */
const foiNoCartao = (f: string, i: ItemDivida, valores: number[]): boolean => { const t = trecho(f, i, valores); return NO_CARTAO.test(t) && !/\bdebito\b/.test(t) && !ehDeCartao(i.nome); };
/** O dia (ou só o mês) em que este pagamento foi, dito por ela. "Que venceram dia 5" e "todo dia 10" são outra coisa. */
// (e "do que ela me emprestou em novembro" é de quando veio, e não de quando ela pagou)
const DE_OUTRA_COISA = new RegExp(`\\bque (?!(?:[a-z]+ ){0,6}?(?:paguei|mandei|dei|adiantei|amorti[sz]ei|abati|depositei|passei|transferi|pus|coloquei|botei|joguei|quitei|acertei|pixei|tinha|havia)\\b)(?:[a-z]+ ){1,8}?(?:(?:em|no mes de) (?:${MESES})(?: de 20\\d\\d)?|(?:no )?mes passado|(?:ante|antes de )?ontem|(?:no )?dia \\d{1,2}(?: de (?:${MESES}))?)\\b`, "g");
const quandoFoi = (t: string, hoje: string): string | undefined => diaOuMesDito(t.replace(DE_OUTRA_COISA, " ").replace(/\b(?:todo|d[oe]|pr[oa]|para o|ate o|venc\w+|cai\w*|e) (?:o |no )?(?:dia \d{1,2}|mes passado)\b/g, " "), hoje).data;
/** Como e quando o dinheiro saiu: no cartão, é compra da fatura; "em novembro", é de novembro. */
function comoSaiu(m: Mexe, delas: Mudanca[], x: Leu) {
  const { i } = m, { d } = x, valores = [m.quitou, m.aMais, m.pagou?.valor, (m.pagou?.valor ?? 0) + (m.aMais ?? 0)].filter((v): v is number => v != null && v > 0.004);
  if (!d || !valores.length) return;
  const { f } = x.l.dito, t = trecho(f, i, valores), saiu = r2((m.quitou ?? 0) + (m.aMais ?? 0) + (m.pagou?.valor ?? 0)), comecou = mesDoComeco(d), hojeMes = monthKeyOf(x.hoje);
  const data = quandoFoi(t, x.hoje), dito = delas.find((y) => y.campo === "forma")?.para;
  // ("em novembro mandei 200 e hoje mais 100": são dois meses, e um pagamento só ficaria no mês errado)
  const ditos = delas.filter((y) => y.faz === "dividir").flatMap((y) => [...y.para.matchAll(/\d[\d.,]*/g)].map((n) => parseValor(n[0].replace(/[.,]+$/, "")))).filter((v): v is number => v != null), meses = new Set(ditos.length < 2 ? [] : pedacos(f).filter((p) => ditos.some((v) => temNumero(p, v))).flatMap((p) => (quandoFoi(p, x.hoje) ?? (/\b(?:hoje|agora)\b/.test(p) ? x.hoje : ""))?.slice(0, 7) || []));
  if (meses.size > 1) throw new Recusa(`os pagamentos ${doNome(i.nome)} *${i.nome}* foram em meses diferentes. Me manda um de cada vez, com o valor e quando foi`);
  if (data?.length === 10 && Number(data.slice(8)) > daysInMonth(parseISO(`${data.slice(0, 7)}-01`).y, parseISO(`${data.slice(0, 7)}-01`).m)) throw new Recusa(`o dia ${Number(data.slice(8))} de ${mesDele(data.slice(0, 7))} não existe`);
  if (data) m.data = data;
  if (dito ? DO_CARTAO.test(fold(dito)) : foiNoCartao(f, i, valores)) {
    const cartoes = listaCartoes(d.settings), meio = lerMeio(dito ? fold(dito) : t), pista = dito ? fold(dito).replace(/^(?:credito|cartao)\b/, "").trim() : meio.cartao ?? meio.banco, quais = pista && cartoes.length ? cartoesDaPista(pista, cartoes) : cartoes;
    if (pista && cartoes.length && !quais.length) throw new Recusa(`não achei o cartão ${maiuscula(pista)}. ${cartoes.length > 1 ? "Os seus são" : "O seu é"} ${eLista(cartoes.map((c) => `*${rotuloCartao(c, cartoes)}*`))}`);
    if (quais.length > 1) throw new Pergunta(`Os *${money(saiu)}* ${doNome(i.nome)} *${i.nome}* foram em qual cartão?`, quais.slice(0, 3).map((c) => ({ titulo: cortar(rotuloCartao(c, cartoes), 20), texto: `foi no ${rotuloCartao(c, cartoes)}`, linhas: [...x.linhas, linha(i, { campo: "forma", para: `credito ${rotuloCartao(c, cartoes)}` })] })));
    if (m.pagou && i.conta && m.pagou.valor < i.parcela! * 0.95) throw new Recusa(`uma parte da parcela ${doNome(i.nome)} *${i.nome}*, no cartão, eu ainda não anoto`);
    m.cartao = { cart: quais[0], vezes: emVezes(t) };
  }
  const mes = data?.slice(0, 7) ?? hojeMes;
  if (!data) return;
  // (o que ela pagou em novembro não é a parcela de dezembro: é a de novembro, se estava em aberto, ou foi a mais)
  if (m.pagou && i.conta && !m.cartao && mes < hojeMes) { 
    const { conta } = i, P = i.parcela!, um = (y: Mudanca) => y.faz === "dividir" && y.itens.some((q) => achar(q, [i])), com = (y: Partial<Mudanca>) => x.linhas.map((k) => (um(k) ? { ...k, ...y } : k));
    if (contaNoMes(conta, mes) && !parcelaPagaNo(d, i.x, mes)) m.pagou.mes = mes;
    // (a de novembro já está paga: pode ser ela mesma, contada de novo)
    else if (contaNoMes(conta, mes)) throw new Pergunta(`A parcela de ${mesDele(mes)} ${doNome(i.nome)} *${i.nome}* (${money(P)}) já está paga aqui. Os *${money(saiu)}* ${saiu > P + 0.004 ? "são com ela dentro" : "são ela"}, ou foram a mais?`, [{ titulo: saiu > P + 0.004 ? "Com ela dentro" : "É ela", texto: saiu > P + 0.004 ? "com ela dentro" : "é ela", linhas: saiu > P + 0.004 ? com({ para: `${numero(r2(saiu - P))} a mais pago; resto` }) : com({ faz: "mudar", campo: "valor", para: `=${numero(i.total)}` }), certa: true }, { titulo: "Foi a mais", texto: "foi a mais", linhas: com({ para: `${numero(saiu)} a mais pago; resto` }), certa: true }]);
    else { m.aMais = r2((m.aMais ?? 0) + m.pagou.valor); delete m.pagou; }
  }
  // (o que falta, dito por ela depois desse dia, pode já estar sem ele)
  const disse = i.x.disseEm && new Date(i.x.disseEm).toLocaleDateString("sv-SE", { timeZone: "America/Recife" }), foi = data.length === 10 ? data : `${mes}-28`;
  if (m.quitou == null && m.saldo == null && !x.p.certeza && disse && foi < disse) {
    const um = x.linhas.find((y) => y.faz === "dividir" && y.itens.some((q) => achar(q, [i])));
    throw new Pergunta(`Os *${money(i.total)}* que faltam ${doNome(i.nome)} *${i.nome}* você me disse em ${Number(disse.slice(8))}/${disse.slice(5, 7)}, depois desse pagamento. Eles já estão sem os *${money(saiu)}*?`, [{ titulo: "Já estão sem", texto: "já estão sem", linhas: [...x.linhas.map((y) => (y === um && !i.conta ? { ...y, para: `${numero(saiu)} pago; resto` } : y)), linha(i, { campo: "valor", para: `=${numero(i.total)}` })], certa: true }, { titulo: "Ainda não", texto: "ainda não", linhas: x.linhas, certa: true }]);
  }
  if (comecou && mes < comecou && !m.cartao) {
    m.antigo = true; x.naoFiz.push(`Os *${money(saiu)}* foram antes de você começar aqui (em ${mesLongo(comecou, x.hoje)}): não entram nos seus gastos.`);
    if (m.quitou != null) m.quitou = 0; else { m.saldo ??= r2(i.total - saiu); delete m.aMais; delete m.pagou; }
  }
}
/** O cartão, o dia e a fatura, como ela lê. */
const comoFoi = (m: Mexe, hoje: string): string => `${!m.data ? "" : m.data.length === 7 ? ` em ${mesLongo(m.data, hoje)}` : ` no dia ${m.data.slice(8)}/${m.data.slice(5, 7)}`}${!m.cartao ? "" : ` no cartão${m.cartao.cart?.nome ? ` *${m.cartao.cart.nome}*` : ""}${m.cartao.vezes > 1 ? `, em ${m.cartao.vezes}x` : ""}`}`;
/** "Tava em 2.300 e eu paguei 2.300": era o que faltava mesmo, e não desconto. */
const eraTudo = (f: string, v: number) => new RegExp(`\\b(?:ta|esta|tava|estava|devia|devendo|faltava\\w*|falta\\w*) (?:em |uns |so )*(?:r\\$ ?)?${numero(v).replace(",", "[.,]")}(?![\\d]|[.,]\\d)`).test(f);
/** "Paguei o que faltava", "paguei o resto todo": são os que faltam aqui. */
const O_QUE_FALTAVA = /\b(?:paguei|pagamos|quitei|acertei|mandei|dei|passei|transferi|depositei)\b (?:\w+ ){0,5}?(?:(?:tudo )?o que (?:ainda )?(?:falt\w+|devia|restava|sobrou)|tudo que (?:ainda )?(?:falt\w+|devia)|(?:o|todo o|o restinho|os) (?:resto|restante|que faltavam?)|a divida (?:toda|inteira))\b/, NAO_SEI_QUANTO = /\b(?:metade|parte|quase|desconto|menos|acho|nao (?:lembro|sei))\b|\?/;
/** A dívida nova já foi gravada com outra da mesma mensagem: respondendo desta, ela não entra de novo. */
const jaEntrou = (x: Leu) => (x.p.feitas ?? []).some((y) => fold(y.para).trim() === SEM_BOLSO || y.para.startsWith(TROCOU) || ((y.campo === "feito" || y.faz === "apagar") && y.itens.some((q) => /^\s*D\s?\d/.test(q) && naoSaiuDela(x, { nome: q.replace(/^\s*D\s?\d+[\s:.-]*/, "") } as ItemDivida))));
/** Acabou. O que saiu para quitar é um gasto deste mês: sem o valor, o app pergunta, e não supõe. */
function lerQuitou(m: Mexe, delas: Mudanca[], x: Leu) {
  const { i } = m, { f } = x.l.dito, v = delas.find((y) => y.campo === "valor"), pago = delas.find((y) => y.faz === "dividir"), so = pago?.para.match(/^\s*([\d.,]+)/)?.[1], outras = x.linhas.filter((y) => !(delas.includes(y) && y !== pago && (y.campo === "valor" || y.campo === "feito")) && y !== pago), com = (para: string) => [...outras, linha(i, { campo: "feito", para: "sim" }), linha(i, { campo: "valor", para })];
  if (delas.some((y) => fold(y.para).trim() === SEM_BOLSO || y.para.startsWith(TROCOU)) || naoSaiuDela(x, i)) { m.quitou = 0; m.semBolso = true; m.nova = jaEntrou(x) ? undefined : lerNova(m, delas, x); return; }
  if (v || so) {
    m.quitou = v ? fazerConta(v.para, i.total, i, x.l) : fazerConta(so!, i.total, i, x.l);
    // ("com 3.000 de desconto", lido como os 3.000 que ela pagou)
    const n = parseValor((v?.para ?? so!).replace(/^[+-]/, "")), desconto = n != null && new RegExp(`\\b(?:desconto|abatimento) de (?:r\\$ ?)?${numero(n).replace(",", "[.,]")}|${numero(n).replace(",", "[.,]")} (?:reais )?(?:de |a menos de )(?:desconto|abatimento)`).test(f.replace(/(\d)\.(?=\d{3})/g, "$1"));
    if (desconto && !/^\s*-/.test(v?.para ?? "") && n! < i.total) m.quitou = r2(i.total - n!);
    else m.eraIsso = eraTudo(f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"), m.quitou!);
    return;
  }
  if (!x.p.certeza && (AINDA_VAI.test(f) || contradiz(x.p.texto, { nome: i.nome, conta: true }, x.dividas.filter((o) => o !== i).map((o) => ({ nome: o.nome, conta: true })), "feito", [], x.p.conversa, true))) throw new Pergunta(`Você já quitou *${i.nome}*, ou ainda não?`, [{ titulo: "Já quitei", texto: "já quitei", linhas: x.linhas, certa: true }], undefined, `Certo, não mudei nada. De *${i.nome}* ainda faltam *${money(i.total)}*.`);
  // ("um empréstimo de 2.300 em 10 de 280": os 280 são a parcela, e não o que saiu)
  const deParcela = (n: number) => { const v = numero(n).replace(",", "[.,]"); return new RegExp(`\\b\\d{1,3} ?(?:x|vezes|parcelas?)? ?de (?:r\\$ ?)?${v}(?![\\d.,]*\\d)|\\bparcelas? (?:de )?(?:r\\$ ?)?${v}\\b|\\b${v} (?:reais )?(?:por mes|cada|mensa)`).test(f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1")); };
  // ("luz 120 dia 20 e quitei o consignado": os 120 são da luz)
  const minhas = pedacos(f).filter((p) => falou(i.nome, tokens(p)) || SO_O_VALOR.test(p)), daqui = (n: number) => minhas.some((p) => temNumero(p, n));
  const dito = x.l.dito.numeros.filter((n) => n > 0 && n <= i.total * 1.5 && (n > 31 || !Number.isInteger(n)) && !deParcela(n) && daqui(n) && ![...x.linhas, ...(x.p.feitas ?? [])].some((y) => !delas.includes(y) && temNumero(fold(y.para), n)));
  // ("saiu por 5.200", "tá em 2.300 e eu paguei 2.300", "paguei o que faltava": ela já disse quanto foi)
  const t = minhas.join(" ; ").replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"), saiu = [...new Set(dito.filter((n) => n >= i.total * 0.5 && n <= i.total * 1.2 && new RegExp(`\\b(?:paguei|pagamos|quitei|quitamos|acertei|fechei|saiu|sairam|custou|mandei|transferi)(?: (?:tudo|ela?|a divida|por|em|com|so|os|a vista|no total))* (?:r\\$ ?)?${numero(n).replace(",", "[.,]")}(?![\\d]|[.,]\\d)(?! a mais)`).test(t)))];
  if (!x.p.certeza && !/\b(?:metade|parte|quase|acho|nao (?:lembro|sei))\b|\?/.test(f) && saiu.length === 1 && dito.every((n) => n === saiu[0])) { m.quitou = saiu[0]; m.eraIsso = eraTudo(t, saiu[0]); return; }
  if (!x.p.certeza && !NAO_SEI_QUANTO.test(f) && !dito.length && !x.l.dito.numeros.some((n) => daqui(n)) && O_QUE_FALTAVA.test(t)) { m.quitou = i.total; return; }
  throw new Pergunta(`Que bom! Saíram os *${money(i.total)}* que faltavam ${doNome(i.nome)} *${i.nome}*? Se foi outro valor, mande só o número.`, [...new Set([i.total, ...dito])].slice(0, 2).map((n) => ({ titulo: cortar(money(n), 20), texto: `saíram ${money(n).replace(/\u00a0/g, " ")}`, linhas: com(numero(n)), certa: true as const })).concat([{ titulo: "Não foi do meu bolso", texto: "não saiu do meu bolso", linhas: [...outras, linha(i, { campo: "feito", para: SEM_BOLSO })], certa: true as const }]), com("{v}"));
}
const FICA_A_PARCELA = /\b(?:parcela|prestacao|conta)\b (?:dela |dele |do mes )?(?:\w+ )?(?:continua|fica|segue|permanece)\b|\b(?:so|somente|apenas) a divida\b|\b(?:deixa|mantem|mantenha|nao (?:tir[ae]|mex[ae]|apagu?[ae])) (?:n?a )?(?:parcela|prestacao|conta)\b/;
/** "Não peguei esse empréstimo": sai. "Tira o empréstimo da lista": acabou, ou foi engano? O dinheiro é diferente. */
function lerSai(q: Mudanca, m: Mexe, x: Leu) {
  const { i } = m, { f } = x.l.dito, com = (y: Partial<Mudanca>) => x.linhas.map((k) => (k === q ? linha(i, y) : k)), dito = fold(q.para).trim(), dela = i.conta && !i.criada;
  if (!dito && !NAO_PEGUEI.test(f) && naoSaiuDela(x, i)) return lerQuitou(m, [q], x);
  // ("apaga a dívida, mas a parcela continua": já disse as duas coisas)
  if (!dito && i.conta && FICA_A_PARCELA.test(f)) { m.sai = "divida"; m.fica = true; return; }
  if (!dito && !NAO_PEGUEI.test(f)) throw new Pergunta(`*${i.nome}* acabou, ou foi anotado por engano? Faltam *${money(i.total)}*. Se pagou outro valor, mande só o número.`, [{ titulo: [`Paguei ${money(i.total)}`, "Paguei tudo"].find((t) => t.length <= 20)!, texto: `paguei ${money(i.total).replace(/\u00a0/g, " ")}`, linhas: [...com({ campo: "feito", para: "sim" }), linha(i, { campo: "valor", para: numero(i.total) })], certa: true }, { titulo: "Foi engano", texto: "foi engano", linhas: com({ faz: "apagar", para: dela ? "engano" : "so a divida" }), certa: true },
    { titulo: "Acabou", texto: "acabou", soEscrita: true, linhas: com({ campo: "feito", para: "sim" }) }, { titulo: "Não foi do meu bolso", texto: "não saiu do meu bolso", soEscrita: true, linhas: com({ campo: "feito", para: SEM_BOLSO }), certa: true }], [...com({ campo: "feito", para: "sim" }), linha(i, { campo: "valor", para: "{v}" })]);
  if (dela && (!dito || dito === "engano")) throw new Pergunta(`Tiro também a conta *${i.conta!.conta}*, de *${money(i.parcela!)}* por mês?`, [{ titulo: "Tira as duas", texto: "tira as duas", linhas: com({ faz: "apagar", para: "com a conta" }), certa: true }, { titulo: "Só a dívida", texto: "só a dívida", linhas: com({ faz: "apagar", para: "so a divida" }), certa: true }]);
  m.sai = dito === "com a conta" ? "conta" : "divida";
}
function lerNome(para: string, m: Mexe, x: Leu) {
  const nome = nomeLimpo(para).replace(/^\p{Ll}/u, (q) => q.toUpperCase());
  if (nome.length < 2) throw new Recusa("faltou o nome novo", true);
  const ditos = tokens(`${x.l.dito.f} ${x.l.dito.perto} ${m.i.nome}`);
  if (tokens(nome).some((t) => !ditos.includes(t))) x.l.duvidas.push({ texto: "O nome novo é esse?" });
  if (x.dividas.some((o) => o !== m.i && fold(o.nome) === fold(nome))) throw new Recusa(`você já tem outra dívida com o nome *${nome}*`);
  m.nome = nome;
}
/** O pagamento desta dívida que ela contou há pouco. */
const haPouco = (d: Doc | undefined, i: ItemDivida) => d?.bills.findLast((b) => b.pago && fold(b.conta).trim() === fold(nomeDoPagamento({ nome: i.x.nome })).trim() && Date.now() - Date.parse(b.createdAt) < 2 * 3600_000);
/** "Não, foram 250", "errei, foi 250": o número certo do que ela acabou de dizer, e não mais um pagamento. */
const FOI_OUTRO = /^(?:(?:nao|opa|ops|errei|me enganei|na verdade|alias|digo|perai|corrig\w+)\b[ ,.!]*(?:(?:nao|na verdade|errei|me enganei|desculpa|foi|foram|era|eram|so|paguei|mandei|dei|o valor|certo|e|os?|sao) ?[,.!]? ?)*|(?:foi|foram|era|eram) (?:so )?)(?:r\$ ?)?\d/;
const semMudanca = (m: Mexe) => (m.saldo == null || Math.abs(m.saldo - m.i.total) < 0.005) && (m.parcela == null || (m.i.x.parcela != null && Math.abs(m.parcela - m.i.x.parcela) < 0.005 && (!m.i.conta || Math.abs(m.parcela - m.i.conta.valor) < 0.005))) && (m.vezes == null || m.vezes === m.i.faltam) && (!m.nome || m.nome === m.i.nome) && !m.pagou && m.aMais == null && m.quitou == null && !m.sai && !m.dia;
function ler(x: Leu): Mexe[] {
  // ("tira 300 do que eu devo, que eu paguei": o dinheiro saiu dela)
  // (e "ele abateu 400" não é dinheiro que saiu: só o que falta diminui)
  const noOutroJeito = (y: Mudanca, v: number) => x.linhas.some((k) => k.faz === "dividir" && k.itens[0] === y.itens[0] && parseValor(k.para.match(/^\s*([\d.,]+)/)?.[1] ?? "") === v);
  x.linhas = x.linhas.filter((y) => !(y.faz === "mudar" && y.campo === "valor" && /^\s*-[\d.,\s]+$/.test(y.para) && noOutroJeito(y, parseValor(y.para.replace(/^\s*-/, "")) ?? 0)));
  x.linhas = x.linhas.map((y) => (y.faz === "mudar" && y.campo === "valor" && /^\s*-[^%]*$/.test(y.para) && gesto(x.l.dito.f, parseValor(y.para.replace(/^\s*-/, "")) ?? 0) === "pagou" && !x.linhas.some((k) => k.campo === "feito" && k.itens[0] === y.itens[0]) ? { ...y, faz: "dividir", campo: "", para: `${y.para.replace(/^\s*-/, "")} pago; resto` } : y));
  // ("mandei 700 pra tia", lido como os 700 que faltam: ela disse que pagou. E mais do que falta, com "paguei", também é o que saiu)
  const { f } = x.l.dito, pagouMesmo = (y: Mudanca) => {
    const v = y.faz === "mudar" && y.campo === "valor" && /^\s*(?:r\$ ?)?[\d.,]+\s*$/i.test(y.para) ? parseValor(y.para) : null, i = achar(y.itens[0] ?? "", x.dividas);
    if (!v || !i || !PAGUEI.test(f) || !foiDito(v, x.l.dito) || DIZ_QUANTO_FALTA.test(f) || gesto(f, v) === "divida" || x.linhas.some((k) => k !== y && k.itens[0] === y.itens[0] && (k.faz !== "mudar" || k.campo === "feito" || k.campo === "valor"))) return false;
    return v >= i.total - 0.004 || (!/\b(?:agora|ficou|ta|esta|sobrou)\b/.test(f) && new RegExp(`${PAGUEI.source} (?:(?:os|mais|uns|so|ja|r\\$|de|hoje|ontem) )*${numero(v).replace(",", "[.,]")}(?![\\d]|[.,]\\d)`).test(f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1")));
  };
  x.linhas = x.linhas.map((y) => (pagouMesmo(y) ? { ...y, faz: "dividir", campo: "", para: `${y.para.trim()} pago; resto` } : y));
  // ("paguei a parcela do consignado e mais 100", lido como paga e 100 a mais: é a parcela que está paga. A dívida de 6.000 acabava com os 100)
  const feita = (y: Mudanca) => y.faz === "mudar" && y.campo === "feito" && fold(y.para).trim() === "sim", aMais = (y: Mudanca) => y.faz === "dividir" && /\ba mais\b/.test(fold(y.para)) && !/parcela/.test(fold(y.para));
  if (!x.p.certeza && /\b(?:parcela|prestacao)\b/.test(f) && !/\b(?:quit\w+|acab\w+|termin\w+|zer(?:ei|ou|amos)|liquid\w+|ultima)\b/.test(f)) x.linhas = x.linhas.flatMap((y) => (feita(y) && x.linhas.some((k) => aMais(k) && k.itens[0] === y.itens[0]) ? [] : aMais(y) && x.linhas.some((k) => feita(k) && k.itens[0] === y.itens[0]) ? [{ ...y, para: `parcela pago; ${y.para}` }] : [y]));
  const alvos = [...new Set(x.linhas.flatMap((m) => m.itens.map((t) => { const i = achar(t, x.dividas); if (!i) throw new Recusa(`"${nomeLimpo(t)}" não está em ITENS`, true); return i; })))];
  const mexe = alvos.flatMap((i) => { try { return deUma(i); } catch (e) {
    // (o que não dá numa não segura o que ela pediu nas outras, nem a resposta que ela acabou de dar)
    if (!(e instanceof Recusa) || e.formato || alvos.length < 2) throw e;
    x.naoFiz.push(comPonto(maiuscula(e.message))); return [];
  } });
  // ("troquei o cheque especial e a tia por um empréstimo": o empréstimo é um só)
  const novas = mexe.map((m) => m.nova); novas.forEach((y, n) => { if (!y) return; if (!x.dividas.some((i) => !mexe.some((m) => m.i === i) && tokens(i.nome).some((q) => !DE_TODAS.test(q) && tokens(x.p.texto).includes(q)))) mexe[n].sobrou = r2(y.valor - novas.reduce((s, z, k) => (z === y ? s + mexe[k].i.total : s), 0)); if (novas.indexOf(y, n + 1) > 0) { mexe[n].trocada = true; mexe[n].nova = undefined; } else if (novas.indexOf(y) < n) mexe[n].varias = true; });
  return mexe;
  function deUma(i: ItemDivida): Mexe[] {
    const m: Mexe = { i }, delas = x.linhas.filter((y) => y.itens.some((t) => achar(t, [i]))), acabou = delas.some((y) => (y.campo === "feito" && fold(y.para).trim() !== "nao") || (y.campo === "valor" && y.faz === "mudar" && /^0(?:,0+)?$/.test(y.para.trim())));
    if (acabou) { lerQuitou(m, delas.filter((y) => !(y.campo === "valor" && /^0(?:,0+)?$/.test(y.para.trim()))), x); const n = delas.find((y) => y.campo === "nome"); if (n) x.naoFiz.push(`O nome de *${i.nome}* eu não mudei, porque ela acabou.`); comoSaiu(m, delas, x); return [m]; }
    const sai = delas.find((y) => y.faz === "apagar");
    if (sai) { lerSai(sai, m, x); return [m]; }
    let quando: Mudanca | undefined;
    const antes = x.p.sei ? undefined : haPouco(x.d, i);
    if (antes && ((FOI_OUTRO.test(x.l.dito.f.trim()) && !x.l.dito.numeros.some((n) => Math.abs(n - antes.valor) < 0.005)) || (/^(?:nao\b[ ,.]*)?foi (?:em|no|dia|ontem|anteontem)\b/.test(x.l.dito.f.trim()) && delas.every((y) => y.campo === "dia" || y.campo === "mes")))) throw new Recusa(`agora há pouco eu anotei *${money(antes.valor)}* ${doNome(i.nome)} *${i.nome}*. Para trocar esse pagamento, manda *desfazer* e me conta de novo, do jeito certo`);
    for (const y of delas) {
      if (y.faz === "dividir") lerPago(y, m, x);
      else if (y.campo === "valor") lerValor(y.para, m, x, y.desde);
      else if (y.campo === "nome") lerNome(y.para, m, x);
      else if (y.campo === "feito") { x.jaAssim.push(i); }
      // (o jeito, sem pagamento nesta mensagem, é de um que já está anotado: aqui ele não muda, e não "já está assim")
      else if (y.campo === "forma") { if (!delas.some((k) => k.faz === "dividir")) throw new Recusa(`o jeito de um pagamento ${doNome(i.nome)} *${i.nome}* que já está anotado eu ainda não troco. Manda *desfazer* e me conta de novo, com o jeito certo`); }
      else if (y.campo === "dia" || y.campo === "mes") { if (i.conta) throw new Recusa(`da parcela ${doNome(i.nome)} *${i.nome}* eu mudo o dia, e não o mês`); quando = y; }
      else throw new Recusa(`dívida não tem "${nomeLimpo(y.campo)}"`, true);
    }
    // ("paguei 300 e ele abateu mais 100": os dois saem do que faltava)
    const abateu = delas.find((y) => y.faz === "mudar" && y.campo === "valor" && /^\s*[-+]/.test(y.para));
    if (abateu && m.saldo != null && (m.aMais != null || m.pagou)) m.saldo = r2(m.saldo - (m.aMais ?? 0) - (m.pagou ? m.pagou.valor - (m.pagou.valor >= i.parcela! * 0.95 ? r2(i.total * i.x.juros) : 0) : 0));
    if (m.quitou != null) { comoSaiu(m, delas, x); return [m]; }
    if (m.vezes != null) lerVezes(m, x);
    comoSaiu(m, delas, x);
    if (quando) lerQuando(quando, m, x);
    if (semMudanca(m)) { if (!x.jaAssim.includes(i) && !quando) x.jaAssim.push(i); return []; }
    return [m];
  }
}
/** "Todo dia 10", e a parcela não está nas contas: ela entra. "O do meu irmão fica para janeiro" é só um recado: nada muda. */
function lerQuando(q: Mudanca, m: Mexe, x: Leu) {
  const { i } = m, dia = Number(q.para.trim().match(/^(?:20\d\d-\d\d-)?(\d{1,2})$/)?.[1] ?? 0), P = m.parcela ?? i.parcela, todoMes = m.parcela != null || P != null || q.vale === "daqui_em_diante" || /\btodo (?:dia|mes|santo mes)\b|\btodos os meses\b|\bpor mes\b|\bcada mes\b|\bmensa\w+|\bparcelas?\b/.test(x.l.dito.f);
  if (!dia || dia > 31 || !todoMes) { const vence = dia && /\b(?:e|vence|cai|venceu) (?:no |todo )?dia\b/.test(x.l.dito.f); x.naoFiz.push(`Certo, *${i.nome}* segue com *${money(i.total)}*${vence ? ". O dia eu ainda não guardo: se for uma parcela de todo mês, me diz o valor dela e o dia." : ` para depois.${dia && foiDito(dia, x.l.dito, i) ? " O dia eu ainda não guardo." : ""}`}`); return; }
  if (i.x.nasContas) throw new Recusa(`a parcela ${doNome(i.nome)} *${i.nome}* você me disse que já está nas suas contas, com outro nome. Me manda o dia com o nome da conta`);
  if (!P) throw new Pergunta(`De quanto é a parcela ${doNome(i.nome)} *${i.nome}*, por mês? Pode mandar só o valor.`, [], [...x.linhas, linha(i, { campo: "valor", para: "parcela {v}" })]);
  if (!foiDito(dia, x.l.dito, i)) x.l.duvidas.push({ texto: `É todo dia ${dia}?` });
  m.dia = { dia, de: aPartirDe(dia, x.hoje) };
}
/** Quanto é, hoje, o que ainda vai ser pago em `n` parcelas. */
const valorDe = (n: number, parcela: number, juros: number) => (juros > 0 ? r2((parcela * (1 - (1 + juros) ** -n)) / juros) : r2(n * parcela));
/** "Faltam 8 parcelas": se com elas a dívida não acaba no mesmo mês, o que falta também está errado, e ela decide. */
function lerVezes(m: Mexe, x: Leu) {
  const { i } = m, P = m.parcela ?? i.parcela;
  if (!P) throw new Pergunta(`De quanto é cada parcela ${doNome(i.nome)} *${i.nome}*? Pode mandar só o valor.`, [], x.linhas.map((y) => (y.campo === "valor" && /^\s*\d{1,3} ?(?:x|vezes|parcelas?)\s*$/i.test(y.para) && y.itens.some((t) => achar(t, [i])) ? { ...y, para: `${m.vezes}x{v}` } : y)));
  const saldo = m.saldo ?? i.total, meses = quitar(saldo, i.x.juros, P)?.meses ?? Infinity, v = valorDe(m.vezes!, P, i.x.juros);
  // (sem juros, 9 de 320 são 2.880, e não há o que perguntar por uma parcela a mais ou a menos)
  // ("faltam 15 parcelas", de 400, com 6.000 faltando: são os mesmos 6.000, com os juros que ela já contou)
  if (meses !== m.vezes && i.x.juros > 0 && Math.abs(P * m.vezes! - saldo) <= Math.max(1, saldo * 0.005)) return;
  if (Math.abs(meses - m.vezes!) <= 1) { if (m.saldo == null && !i.x.juros && (meses !== m.vezes || m.parcela != null)) m.saldo = v; return; }
  const todas = r2(P * m.vezes!), so = x.linhas.filter((y) => !(y.campo === "valor" && y.itens.some((t) => achar(t, [i])))), juros = i.x.juros > 0 && todas - v > 0.009;
  const sao = `${m.vezes === 1 ? "uma parcela" : `${m.vezes} parcelas`} de ${money(P)} ${m.vezes === 1 ? "é" : "são"} *${money(todas)}*${juros ? ` (hoje, sem os juros que ainda vêm, *${money(v)}*)` : ""}`;
  throw new Pergunta(m.saldo != null && foiDito(saldo, x.l.dito) ? `Você disse que deve *${money(saldo)}*, e ${sao}${!juros && todas > saldo ? ", com os juros" : ""}. Guardo que faltam *${money(v)}*?` : `${maiuscula(sao)}, e aqui faltam *${money(saldo)}* ${doNome(i.nome)} *${i.nome}*. Mudo o que falta para *${money(v)}*?`, [{ titulo: cortar(`Sim, ${money(v)}`, 20), texto: `sim, faltam ${money(v).replace(/\u00a0/g, " ")}`, linhas: [...so, linha(i, { campo: "valor", para: `${m.vezes}x${numero(P)}` }), linha(i, { campo: "valor", para: `=${numero(v)}` })], certa: true }]);
}

// ───────── gravar ─────────

const troca = (d: Doc, id: string, novo: Partial<Divida>) => { d.dividas = d.dividas!.map((y) => (y.id === id ? { ...y, ...novo } : y)); };
/** A conta tem o nome da dívida (ou é a que o app criou para ela)? Então as duas mudam de nome juntas. */
const mesmoNomeDela = (i: ItemDivida) => i.criada || (i.conta != null && [fold(i.nome), `parcela: ${fold(i.nome)}`, `parcela ${doNome(i.nome)} ${fold(i.nome)}`].includes(fold(i.conta.conta).trim()));
function gravar(d: Doc, m: Mexe, hoje: string): UndoOp[] {
  const { i } = m, { id } = i, mesHoje = monthKeyOf(hoje), dia = Number(hoje.slice(8)), undo: UndoOp[] = [{ op: "setDividas", value: structuredClone(d.dividas!), pagas: structuredClone(d.dividasPagas ?? []) }], x = () => d.dividas!.find((y) => y.id === id), r = () => (i.conta ? d.recurring.find((y) => y.id === i.conta!.id) : undefined), era = r();
  if (era) undo.push({ op: "restoreRecurring", row: structuredClone(era) });
  const { cart, vezes = 1 } = m.cartao ?? {}, pagamento = (valor: number, abateu: boolean) => undo.push(...ops.addBill(d, { month: m.data?.slice(0, 7) ?? mesHoje, conta: nomeDoPagamento({ nome: m.nome ?? i.x.nome }), valor, dia: m.data ? Number(m.data.slice(8)) || 1 : dia, pago: true, origem: "whatsapp", ...(m.cartao ? { noCartao: true, forma: "credito" as const, ...(vezes > 1 ? { parcelas: vezes } : {}), ...(cart && cart.id !== "principal" ? { cartaoId: cart.id } : {}) } : {}), ...(abateu ? { abateu: { divida: id, valor } } : {}) }));
  if (m.nome) {
    const de = i.x.nome, para = m.nome;
    for (const b of d.bills.filter((y) => fold(y.conta).trim() === fold(nomeDoPagamento({ nome: de })).trim())) undo.push(...ops.updateBill(d, b.id, { conta: nomeDoPagamento({ nome: para }) }));
    // (a dívida acha a parcela pelo nome: com outro, só a ligação pelo número vale)
    if (era) {
      if (mesmoNomeDela(i)) { for (const b of d.bills.filter((y) => y.previsto && y.tipo === "Fixa" && fold(y.conta).trim() === fold(era.conta).trim())) undo.push(...ops.updateBill(d, b.id, { conta: fold(era.conta).startsWith("parcela") ? `Parcela: ${para}` : para })); era.conta = fold(era.conta).startsWith("parcela") ? `Parcela: ${para}` : para; }
      if (x()!.conta !== era.id) troca(d, id, { conta: era.id, suaConta: true });
    }
    troca(d, id, { nome: para });
  }
  if (m.pagou) {
    const { valor, mes } = m.pagou, y = r(), conta = m.cartao && y ? null : pagarParcela(d, x()!, valor, hoje, "whatsapp", mes);
    // (a parcela paga no cartão sai das contas deste mês e entra na fatura)
    if (m.cartao && y) { y.pula = [...new Set([...(y.pula ?? []), mes])].sort(); pagamento(valor, false); undo.push(...baixarParcela(d, x()!, mes, valor)); }
    else if (conta) undo.push(...conta);
    // (ela já disse que a parcela está nas contas, e o app não achou qual: não desconta de novo)
    else if (valor < i.parcela! * 0.95) { pagamento(valor, true); troca(d, id, { saldo: r2(x()!.saldo - valor) }); }
    else { if (!i.x.nasContas || i.conta) pagamento(valor, false); undo.push(...baixarParcela(d, x()!, mes, valor)); }
  }
  // (a parcela que ficou em aberto num mês que passou: quitada, ou se nunca existiu, também não se deve mais)
  const semAtraso = () => {
    const y = r(), paga = y && d.recurringPaid.filter((p) => p.recurringId === y.id && p.pago).map((p) => p.month).sort().at(-1);
    if (!y || !y.fim || y.fim >= mesHoje || (paga && y.fim <= paga)) return;
    if (paga) y.fim = paga; else d.recurring = d.recurring.filter((q) => q !== y);
  };
  if (m.quitou != null) { if (m.quitou > 0.004) pagamento(m.quitou, false); undo.push(...tirarDivida(d, id, true, hoje)); semAtraso(); if (m.nova) undo.push(...porANova(d, m.nova, hoje)); return undo; }
  if (m.sai) {
    if (m.fica && i.criada) troca(d, id, { suaConta: true });
    undo.push(...tirarDivida(d, id, false, hoje));
    if (m.sai === "conta" && r()) { const ultima = d.recurringPaid.filter((p) => p.recurringId === era!.id && p.pago && p.month >= mesHoje).map((p) => p.month).sort().at(-1); undo.push(...ops.encerrarFixa(d, era!.id, mesHoje, ultima ?? addMonths(mesHoje, -1))); }
    if (m.sai === "conta" || (i.criada && !m.fica)) semAtraso();
    return undo;
  }
  if (m.aMais != null && x()) {
    const resta = r2(x()!.saldo - m.aMais);
    // (o que falta, dito depois deste pagamento, já estava sem ele)
    pagamento(m.aMais, resta > 0.004 && m.saldo !== i.total);
    if (resta <= 0.004) { undo.push(...tirarDivida(d, id, true, hoje, true)); return undo; }
    guardarDivida(d, x()!, { nome: x()!.nome, saldo: resta, juros: x()!.juros, parcela: x()!.parcela }, hoje, false);
  }
  if (m.saldo != null && x()) guardarDivida(d, x()!, { nome: x()!.nome, saldo: m.saldo, juros: x()!.juros, parcela: x()!.parcela }, hoje, true);
  if (m.parcela != null && x()) {
    // (o mês em que ela já pagou uma parte fica com o valor de antes)
    const y = r(), abre = mesAberto(d, x()!, y ?? null, hoje), de = y?.valoresMes?.[abre] != null ? addMonths(abre, 1) : abre;
    if (y) ops.mudarValorFixa(d, y.id, m.parcela, de);
    troca(d, id, { parcela: m.parcela });
  }
  if (m.dia && x()) {
    undo.push(...comODia(d, x()!, m.dia.dia, hoje));
  }
  const y = r(), fim = x(), mudouAConta = m.saldo != null || m.aMais != null || m.parcela != null || m.vezes != null;
  if (y && fim && mudouAConta && (i.criada || m.vezes != null)) {
    const abre = mesAberto(d, fim, y, hoje), ja = monthDiff(y.inicio.slice(0, 7), abre), n = m.vezes ?? (fim.parcela ? quitar(fim.saldo, fim.juros, fim.parcela)?.meses ?? null : null);
    // (a conta acaba no mês da última parcela; se os juros comem tudo, ela não tem fim)
    if (y.fim && m.vezes != null) delete y.fim;
    y.parcelas = n == null ? null : ja + n; y.tipo = n == null ? "Fixa" : "Parcela";
    if (m.vezes != null && fim.conta !== y.id) troca(d, id, { conta: y.id, suaConta: true });
  }
  return undo;
}
/** A dívida nova, com a parcela nas contas se ela disse o dia. */
function porANova(d: Doc, n: Nova, hoje: string): UndoOp[] {
  n.nome = nomeDaNova(d, n.nome, monthKeyOf(hoje));
  const y = guardarDivida(d, null, { nome: n.nome, saldo: n.valor, juros: n.juros, parcela: n.parcela }, hoje), id = y.id;
  // (o código vem do relógio: duas novas na mesma mensagem nasciam com o mesmo, e a conferência recusava as duas)
  for (let k = 2; d.dividas?.some((o) => o !== y && o.id === y.id); k++) y.id = `${id}-${k}`;
  n.id = y.id;
  return n.dia ? comODia(d, y, n.dia, hoje, n.vezes) : [];
}
/** A parcela entra nas contas, no dia que ela disse: neste mês, se ele ainda não passou. */
const aPartirDe = (dia: number, hoje: string) => (dia < Number(hoje.slice(8)) ? addMonths(monthKeyOf(hoje), 1) : monthKeyOf(hoje));
function comODia(d: Doc, x: Divida, dia: number, hoje: string, vezes?: number): UndoOp[] {
  const undo = porNasContas(d, x, dia, hoje), nova = d.recurring.find((y) => y.id === d.dividas!.find((k) => k.id === x.id)?.conta), de = aPartirDe(dia, hoje);
  if (nova && nova.inicio.slice(0, 7) < de) nova.inicio = `${de}-01`;
  if (nova && vezes) { nova.parcelas = vezes; nova.tipo = "Parcela"; }
  return undo;
}
function aplicar(d: Doc, mexe: Mexe[], hoje: string): UndoOp[] { return mexe.flatMap((m) => gravar(d, m, hoje)); }

// ───────── conferir ─────────

const falhou = (qual: string): never => { console.warn(`[dividas] conferência: ${qual}`); throw new Recusa(NAO_BATEU); };
const txt = (v: unknown) => JSON.stringify(v), semNumeros = (d: Doc) => { const { seq: _s, rev: _r, esperando: _e, ...o } = semRastro(d) as Doc & { rev?: number }; return txt(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))); };
/** O que sai em cada mês, com o que já foi pago: contas, parcelas e gastos. */
function saiNoMes(d: Doc, hoje: string): Map<string, number> {
  const c = structuredClone(d); ops.ensureMonth(c, addMonths(monthKeyOf(hoje), 13));
  return new Map(computeAll(datasetOf(c), hoje).months.map((m) => [m.key, r2(m.recorrentes.reduce((s, r) => s + r.valor, 0) + m.avulsas.reduce((s, b) => s + b.valor, 0))]));
}
/** A conta feita de novo, por fora: o que falta de cada dívida, o que sai de cada mês, o que ela não pediu igual, e o "desfazer" devolvendo tudo. */
function conferir(antes: Doc, depois: Doc, mexe: Mexe[], undo: UndoOp[], hoje: string) {
  const daNova = (m: Mexe) => depois.dividas?.find((y) => y.id === m.nova?.id), mudam = new Set(mexe.flatMap((m) => [m.i.id, m.nova?.id ?? ""])), contas = new Set(mexe.flatMap((m) => [m.i.conta?.id ?? (m.dia && depois.dividas?.find((y) => y.id === m.i.id)?.conta), daNova(m)?.conta]).filter((k) => k != null)), semAsDela = (d: Doc) => { const nomes = mexe.flatMap((m) => [m.i.x.nome, m.nome ?? m.i.x.nome, m.i.conta?.conta ?? "", m.nome ? `Parcela: ${m.nome}` : ""]).flatMap((n) => [fold(n).trim(), fold(nomeDoPagamento({ nome: n })).trim()]); return semNumeros({ ...d, dividas: (d.dividas ?? []).filter((y) => !mudam.has(y.id)), dividasPagas: [], recurring: d.recurring.filter((r) => !contas.has(r.id)), recurringPaid: d.recurringPaid.filter((p) => !contas.has(p.recurringId)), bills: d.bills.filter((b) => !nomes.includes(fold(b.conta).trim())) }); };
  if (semAsDela(antes) !== semAsDela(depois)) falhou("mudou o que ela não pediu");
  const atual = monthKeyOf(hoje), a = saiNoMes(antes, hoje), b = saiNoMes(depois, hoje), certo = new Map<string, number>(), naFatura = new Map<string, number>(), soma = (k: string, v: number) => certo.set(k, r2((certo.get(k) ?? 0) + v));
  for (const m of mexe) {
    const { i } = m, y = depois.dividas?.find((k) => k.id === i.id), juros = (mes: string) => (i.x.pagas?.[mes] != null ? 0 : 1), aberto = (d: Doc, k: string) => { const c = i.conta?.id ?? (m.dia && y?.conta), r = d.recurring.find((q) => q.id === c); return r && contaNoMes(r, k) ? valorNoMes(r, k) : 0; };
    if (m.nova) {
      const n = daNova(m), r = n && depois.recurring.find((q) => q.id === n.conta);
      if (!n || n.saldo !== m.nova.valor || n.parcela !== m.nova.parcela || n.juros !== m.nova.juros || (m.nova.dia ? r?.dia !== m.nova.dia || r?.valor !== m.nova.parcela || r?.parcelas !== m.nova.vezes : r)) falhou("a dívida nova não ficou como ela disse");
      if (r) for (const k of a.keys()) if (k >= atual && contaNoMes(r, k)) soma(k, valorNoMes(r, k));
    }
    if (!m.sai && m.quitou == null) {
      const inteira = m.pagou && m.pagou.valor >= i.parcela! * 0.95, resta = r2((m.saldo ?? r2(i.total * (inteira ? 1 + i.x.juros * juros(m.pagou!.mes) : 1) - (m.pagou?.valor ?? 0) - (m.aMais ?? 0))));
      // (com uma parte da parcela já paga antes, os juros são sobre o que era: quem faz essa conta é parcelaPaga.ts)
      const comParte = inteira && antes.bills.some((k) => k.abateu?.divida === i.id && !k.abateu.parcela && k.month === m.pagou!.mes);
      if (y ? !comParte && Math.abs(y.saldo - resta) > 0.011 : resta > (i.parcela ?? 0) * 0.5 && !comParte) falhou(`faltam ${y?.saldo ?? 0}, e era para faltar ${resta}`);
    } else if (y) falhou("a dívida ainda está lá");
    // este mês: o que saiu a mais, menos a parcela que não vai mais ser paga
    const gastou = depois.bills.filter((k) => !antes.bills.some((o) => o.id === k.id)).filter((k) => fold(k.conta).trim() === fold(nomeDoPagamento({ nome: m.nome ?? i.x.nome })).trim()).reduce((s, k) => s + k.valor, 0), dito = r2((m.quitou ?? 0) + (m.aMais ?? 0) + (m.pagou && gastou > (m.quitou ?? 0) + (m.aMais ?? 0) + 0.004 ? m.pagou.valor : 0));
    if (Math.abs(gastou - dito) > 0.009) falhou(`o gasto ficou em ${gastou}, e ela disse ${dito}`);
    const novas = depois.bills.filter((k) => !antes.bills.some((o) => o.id === k.id) && fold(k.conta).trim() === fold(nomeDoPagamento({ nome: m.nome ?? i.x.nome })).trim());
    if (novas.some((k) => k.month !== (m.data?.slice(0, 7) ?? atual) || Boolean(k.noCartao) !== Boolean(m.cartao))) falhou("o pagamento não ficou no mês e no jeito que ela disse");
    if (m.cartao) for (const k of novas) { const cartoes = listaCartoes(depois.settings), fatura = faturaDaCompra(k as Bill, cartoes); if (fatura) for (let n = 0; n < m.cartao.vezes; n++) naFatura.set(addMonths(fatura.primeira, n), (naFatura.get(addMonths(fatura.primeira, n)) ?? 0) + k.valor / m.cartao.vezes); }
    else soma(m.data?.slice(0, 7) ?? atual, dito);
    for (const k of a.keys()) if (k >= atual) soma(k, r2(aberto(depois, k) - aberto(antes, k)));
    const r = i.conta && depois.recurring.find((q) => q.id === i.conta!.id), nova = m.parcela ?? (r ? r.valor : 0);
    // a parcela dos meses da frente é a nova em todos, ou não existe mais
    if (r && (m.parcela != null || m.vezes != null) && [...a.keys()].some((k) => k > addMonths(atual, 1) && contaNoMes(r, k) && Math.abs(valorNoMes(r, k) - nova) > 0.005 && r.valoresMes?.[k] == null)) falhou("a parcela nova não ficou em todos os meses");
    if (m.vezes != null && y && r && r.parcelas! - monthDiff(r.inicio.slice(0, 7), mesAberto(depois, y, r, hoje)) !== m.vezes) falhou("não são essas parcelas");
  }
  if (mexe.some((m) => m.dia && !depois.recurring.some((r) => r.id === depois.dividas?.find((y) => y.id === m.i.id)?.conta && r.dia === m.dia!.dia && Math.abs(r.valor - (m.parcela ?? m.i.parcela!)) < 0.005))) falhou("a parcela não entrou nas contas");
  // (no cartão, os centavos que sobram da divisão vão todos para a última parcela: 200 em 12x são 11 de 16,66 e uma de 16,74)
  const folga = naFatura.size ? 0.04 + 0.01 * mexe.reduce((s, m) => s + (m.cartao?.vezes ?? 0), 0) : 0.011;
  // (a fatura que ela disse quanto é não muda com a compra)
  for (const [k, v] of b) if (k >= atual && [certo.get(k) ?? 0, (certo.get(k) ?? 0) + (naFatura.get(k) ?? 0)].every((c) => Math.abs(v - (a.get(k) ?? 0) - c) > folga)) falhou(`${k}: saem ${v}, e eram ${a.get(k)} com ${certo.get(k) ?? 0}`);
  const volta = structuredClone(depois);
  for (const op of structuredClone(undo).reverse()) ops.applyUndo(volta, op);
  if (semNumeros(volta) !== semNumeros(antes)) falhou("o desfazer não devolve tudo");
}

// ───────── dizer ─────────

/** "Com a parcela de R$ 240,00, acaba em outubro de 2028." Só quando a conta é nossa: quantas são, no banco, é ela que sabe. */
function quandoAcaba(d: Doc, m: Mexe, hoje: string): string {
  const y = d.dividas?.find((k) => k.id === m.i.id), r = y ? contaDaParcela(d, y, monthKeyOf(hoje)) : null;
  if (!y?.parcela) return "";
  const abre = mesAberto(d, y, r, hoje), n = r?.parcelas != null ? r.parcelas - monthDiff(r.inicio.slice(0, 7), abre) : quitar(y.saldo, y.juros, y.parcela)?.meses;
  if (r?.parcelas != null && m.i.conta && !m.i.criada && m.vezes == null) return "";
  return n ? ` Com a parcela de ${money(y.parcela)}, acaba em ${mesLongo(addMonths(abre, n - 1), hoje)}.` : n == null ? ` Com a parcela de ${money(y.parcela)}, os juros comem o pagamento, e a dívida não acaba.` : "";
}
function contar(m: Mexe, antes: Doc, depois: Doc, hoje: string): string {
  const { i } = m, nome = `*${i.nome}*`, y = depois.dividas?.find((k) => k.id === i.id), r = i.conta, atual = monthKeyOf(hoje), tinha = r != null && contaNoMes(r, atual) && !parcelaPagaNo(antes, i.x, atual);
  const fora = r ? `a parcela de ${money(i.parcela!)}${m.sai ? ", das contas" : tinha ? " sai das contas, já neste mês" : " sai das contas"}` : "";
  // (e a que estava atrasada, dita pelo mês)
  const r2o = r && depois.recurring.find((q) => q.id === r.id), atrasadas = !r ? [] : Array.from({ length: 12 }, (_, k) => addMonths(atual, k - 12)).filter((k) => contaNoMes(r, k) && !parcelaPagaNo(antes, i.x, k) && !(r2o && contaNoMes(r2o, k))), atraso = atrasadas.length ? ` A de ${eLista(atrasadas.map((k) => mesDele(k)))}, que estava em aberto, também sai.` : "";
  // (no cartão: em qual fatura entra)
  const compra = m.cartao && depois.bills.find((k) => k.noCartao && !antes.bills.some((o) => o.id === k.id) && fold(k.conta).trim() === fold(nomeDoPagamento({ nome: m.nome ?? i.x.nome })).trim()), fatura = compra && faturaDaCompra(compra, listaCartoes(depois.settings)), como = comoFoi(m, hoje), entra = !m.cartao ? "" : fatura ? ` Entra na fatura de ${mesLongo(fatura.primeira, hoje)}.` : " Entra nas contas quando você pagar a fatura.";
  if (m.antigo && m.quitou != null) return `${nome} acabou (faltavam ${money(i.total)}). Uma dívida a menos!${fora ? ` ${maiuscula(fora)}.` : ""}${atraso}`;
  if (m.semBolso) return `${nome} acabou (faltavam ${money(i.total)}), e nada saiu do seu dinheiro.${m.nova || m.trocada ? "" : " Uma dívida a menos!"}${fora ? ` ${maiuscula(fora)}.` : ""}${atraso}${m.nova ? ` No lugar ${m.varias ? "delas " : ""}entrou *${m.nova.nome}*: *${money(m.nova.valor)}*, em *${m.nova.vezes} de ${money(m.nova.parcela)}*${m.nova.juros > 0 ? ` (uns ${numero(r2(m.nova.juros * 100))}% de juros por mês)` : ""}.${m.sobrou! >= 1 ? ` São *${money(m.sobrou!)}* a mais do que faltava: se caíram na sua conta, mande *recebi ${numero(m.sobrou!)} do empréstimo*.` : ""}${m.nova.dia ? ` A parcela entra nas suas contas, todo dia ${m.nova.dia}, a partir de ${mesLongo(aPartirDe(m.nova.dia, hoje), hoje)}.` : ""}` : ""}`;
  if (m.quitou != null) { const menos = r2(i.total - m.quitou); return `${nome} quitad${feminino(i.nome) ? "a" : "o"} com *${money(m.quitou)}*${como}${Math.abs(menos) < 0.005 || m.eraIsso ? "" : ` (faltavam ${money(i.total)}${menos > 0.004 ? `, ${money(menos)} de desconto` : ""})`}.${entra} Uma dívida a menos!${fora ? ` ${maiuscula(fora)}.` : ""}${atraso}`; }
  if (m.sai) return `${nome} sai das suas dívidas${m.sai === "conta" || (i.criada && !m.fica) ? `, e ${fora}` : ""} (faltavam ${money(i.total)}).${r && (!i.criada || m.fica) && m.sai === "divida" ? ` A conta *${r.conta}* continua.` : ""}${atraso}`;
  const diz: string[] = [], saldo = y?.saldo ?? 0;
  if (m.nome) diz.push(`agora é *${m.nome}*${r && mesmoNomeDela(i) ? ", e a conta da parcela também" : ""}`);
  if (m.pagou) diz.push(m.pagou.valor < i.parcela! * 0.95 ? `*${money(m.pagou.valor)}* da parcela de ${mesDele(m.pagou.mes)}` : `*${money(m.pagou.valor)}* da parcela de ${mesDele(m.pagou.mes)}${m.aMais == null ? `, paga${como}` : ""}`);
  if (m.aMais != null) diz.push(m.pagou ? `*${money(m.aMais)}* a mais${como}` : `você pagou *${money(m.aMais)}*${i.parcela ? " a mais" : ""}${como}`);
  if (m.parcela != null) diz.push(`a parcela ${i.x.parcela && Math.abs(i.x.parcela - m.parcela) > 0.004 ? `vai de ${money(i.x.parcela)} para` : "é de"} *${money(m.parcela)}*${r && mesAberto(antes, i.x, r, hoje) !== atual ? `, de ${mesLongo(i.abre, hoje)} em diante` : ""}`);
  if (m.dia) diz.push(`${m.parcela != null ? "ela" : `a parcela de *${money(i.parcela!)}*`} entrou nas suas contas, todo dia ${m.dia.dia}, a partir de ${mesLongo(m.dia.de, hoje)}`);
  if (m.vezes != null) diz.push(`${m.vezes === 1 ? "falta *1 parcela*" : `faltam *${m.vezes} parcelas*`}`);
  const andou = Math.abs(saldo - i.total) > 0.004, falta = !y ? "Era o que faltava: essa dívida acabou, uma a menos!" : andou ? `${diz.length ? "F" : "f"}altavam ${money(i.total)}, agora faltam *${money(saldo)}*.` : "";
  return `${nome}: ${diz.length ? `${eLista(diz)}. ` : ""}${falta}${entra}${y && !m.nome || (y && andou) ? quandoAcaba(depois, m, hoje) : ""}`.replace(/ {2,}/g, " ").replace(/\s+$/, "");
}
/** A parcela paga pela conta (ou que voltou a ficar em aberto): a dívida andou junto, e ela fica sabendo quanto falta. Paga só uma parte, os juros ainda não entraram. */
export function comoADividaAndou(antes: Divida[], d: Doc): string {
  const deNovo = (y: Divida) => `Dívida *${y.nome}*: faltam *${money(y.saldo)}* de novo.`, voltou = (d.dividas ?? []).filter((y) => !antes.some((x) => x.id === y.id)).map(deNovo);
  // (três parcelas de uma vez: os juros são os das três)
  const deVarias = (x: Divida, y: Divida) => { const novas = Object.keys(y.pagas ?? {}).filter((k) => x.pagas?.[k] == null), r = novas.length > 1 ? d.recurring.find((k) => k.id === y.conta) : undefined, juros = r ? r2(novas.reduce((s, k) => s + valorNoMes(r, k) - y.pagas![k], 0)) : 0; return r ? `Dívida *${y.nome}*: faltam *${money(y.saldo)}*${juros >= 0.01 ? ` (${money(juros)} das ${novas.length} parcelas foram juros)` : ""}.` : ""; };
  return [...antes.flatMap((x) => { const y = d.dividas?.find((k) => k.id === x.id); return y && Math.abs(y.saldo - x.saldo) < 0.005 ? [] : [y && Object.keys(x.pagas ?? {}).some((k) => y.pagas?.[k] == null) ? deNovo(y) : y && y.saldo < x.saldo && Object.keys(y.pagas ?? {}).every((k) => x.pagas?.[k] != null) ? `Dívida *${y.nome}*: faltam *${money(y.saldo)}*.` : (y && deVarias(x, y)) || comoFicaADivida([x], d)]; }), ...voltou].join("\n");
}

// ───────── a porta ─────────

const VEIO_DELE = /\bme (?:pagou|pagaram|deu|deram|devolveu|devolveram|mandou|mandaram|passou|passaram|depositou|depositaram)\b|\breceb(?:i|emos)\b/, AINDA_VAI = /\b(?:vou|vamos|quero|queria|pretendo|preciso|penso em|sera que|da (?:pra|para)|posso|devia|tenho que) (?:\w+ ){0,2}?(?:pagar|quitar|mandar|adiantar|amortizar|dar|abater|acabar|depositar)\b|\b(?:mes|semana|ano) que vem\b|\bamanha\b/, PALAVRAS_DE_DIVIDA = /\b(?:devo|devendo|deve|divid\w*|emprest\w+|financ\w+|consorcio|parcel\w+|prestac\w+|quit\w+|consignad\w+|agiota|falt\w+)\b/;
export const falou = (nome: string, ditas: string[]) => tokens(nome).filter((t) => ditas.some((q) => casa(q, t) || apelido(q, t))).length;
/** ("empréstimo" sozinho serve para mais de uma: vale menos do que o nome de cada uma) */
const DE_TODAS = /^(?:emprest\w+|divid\w*|financ\w+|parcel\w+|banco|cartao)$/, peso = (nome: string, ditas: string[]) => tokens(nome).reduce((s, t) => s + (ditas.some((q) => casa(q, t) || apelido(q, t)) ? (DE_TODAS.test(t) ? 1 : 10) : 0), 0);
/** Duas dívidas servem para o que ela disse ("o empréstimo", com o do banco e o da Lia)? Então ela diz qual. */
function qualDelas(x: Leu, i: ItemDivida): ItemDivida[] {
  const ditas = tokens(x.p.texto), antes = tokens(x.p.conversa.join(" ")), forca = (o: ItemDivida) => Math.max(peso(o.nome, ditas), peso(o.conta?.conta ?? "", ditas)), minha = forca(i), numeros = (o: ItemDivida) => [o.total, o.parcela ?? 0].some((v) => v > 0.004 && x.l.dito.numeros.some((n) => Math.abs(n - v) < 0.005));
  // ("quitei o consignado não, só a moto": as duas foram ditas, cada uma pelo nome dela, e não há o que perguntar)
  const quais = (o: ItemDivida) => ditas.filter((q) => falou(o.nome, [q]) || falou(o.conta?.conta ?? "", [q])), minhas = quais(i);
  const outras = x.dividas.filter((o) => o !== i && forca(o) >= minha && minhas.every((q) => quais(o).includes(q)));
  return !outras.length || (minha === 0 && falou(i.nome, antes) > Math.max(...outras.map((o) => falou(o.nome, antes)))) || (numeros(i) && !outras.some(numeros)) ? [] : outras;
}
const DO_BOLSO = "Esse dinheiro saiu do seu bolso?";
function porque(mexe: Mexe[], x: Leu, leve: boolean): string[] {
  const { f } = x.l.dito, ditas = tokens(x.p.texto), out: string[] = [], todas = x.dividas.map((o) => ({ nome: o.nome, conta: true }));
  for (const m of mexe) {
    const { i } = m, citou = falou(i.nome, ditas) || falou(i.conta?.conta ?? "", ditas), foiPago = m.pagou || m.aMais != null || m.quitou != null, delas = x.linhas.filter((y) => y.itens.some((t) => achar(t, [i]))), outras = todas.filter((o) => o.nome !== i.nome), assim = { nome: i.nome, conta: true };
    // ("daquele dinheiro que ela me emprestou", com uma dívida só, pode ser esta: ela confirma)
    if (!citou && !x.p.conversa.some((t) => falou(i.nome, tokens(t)))) { if (!(PALAVRAS_DE_DIVIDA.test(f) && x.dividas.length === 1 && !desconhecido(x, i))) out.push(`É de *${i.nome}* que você fala?`); }
    if (x.p.certeza || m.semBolso) continue;
    // ("me deram 900 de desconto" não é dinheiro que ela recebeu)
    if (foiPago && VEIO_DELE.test(f.replace(/\bme (?:deu|deram) (?:(?!\b(?:mas|porem|que)\b)[^.;!?]){0,30}?\b(?:desconto|abatimento)\b/g, ""))) out.push(DO_BOLSO);
    const numeros = delas.filter((y) => y.campo === "valor" || y.campo === "nome").flatMap(ditosDe);
    if (m.fica) continue;
    if (foiPago ? AINDA_VAI.test(f) || contradiz(x.p.texto, assim, outras, m.quitou != null ? "feito" : "parte", [], x.p.conversa) : contradiz(x.p.texto, assim, outras, m.sai ? "tirar" : "mudar", numeros, x.p.conversa, m.sai != null && NAO_PEGUEI.test(f))) { if (!(m.sai && NAO_PEGUEI.test(f) && !/\bnao (?:tir|apag|e (?:pra|para) tir)/.test(f))) out.push(foiPago ? "Você já pagou, ou ainda vai pagar?" : m.sai ? `Você quer mesmo tirar *${i.nome}*?` : "Quer que eu mude mesmo?"); }
    if (m.saldo != null) {
      const P = i.parcela ?? 0;
      if (/\bparcelas?\b|\bprestac\w+\b|\bpor mes\b/.test(f) && !/\b(?:devo|devendo|falta\w*|resta\w*|total|saldo|divida)\b/.test(f) && P && Math.abs(Math.log(m.saldo / P)) < Math.abs(Math.log(m.saldo / i.total))) out.push(`Os *${money(m.saldo)}* são o que falta ao todo?`);
      else if (m.saldo / i.total >= 10 || i.total / m.saldo >= 10) out.push(`Faltam *${money(m.saldo)}* mesmo?`);
    }
    if (m.parcela != null && i.parcela && (m.parcela / i.parcela >= 5 || i.parcela / m.parcela >= 5)) out.push(`A parcela é de *${money(m.parcela)}* mesmo?`);
    if (m.quitou != null && m.quitou > i.total * 1.2 + 0.004) out.push(`Você pagou *${money(m.quitou)}*, mais do que faltava?`);
  }
  if (x.p.certeza) return out;
  if (CONDICAO.test(f)) out.push("Isso já vale, ou só se acontecer? Eu ainda não guardo pedido com “se”.");
  else if (!out.length && emDuvida(f, [])) out.push("Quer que eu mude mesmo?");
  if (leve && !out.length) out.push("Entendi certo?");
  return [...new Set(out)];
}
/** Ela disse o nome de alguém (ou de um banco) que não é o desta dívida: "dei 100 para a Socorro", e aqui é o "Empréstimo da cunhada". */
const COMUNS = /^(?:que|ela|ele|eu|me|mim|dela|dele|meu|minha|esse|essa|aquele|aquela|daquele|daquela|dinheiro|valor|real|reais|conto|cem|mil|pau|hoje|ontem|agora|ainda|mais|menos|so|tudo|nada|resto|banco|conta|mes|dia|parte|metade|desconto|acordo|total|saldo|app|voce|gente|tambem|certo|errado|verdade|nome|juros|vezes|cada|quase|depois|antes)$/;
const desconhecido = (x: Leu, i: ItemDivida): boolean => [...fold(x.p.texto).matchAll(/\b(?:pr[oa]|para|d[oae]|com|n[oa]) (?:(?:o|a|meu|minha) )?([a-z]{3,})\b/g)].some(([, q]) => !COMUNS.test(q) && !PALAVRAS_DE_DIVIDA.test(q) && !tokens(i.nome).some((t) => casa(q, t)) && !/^(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana|ano|lista|carro|casa)$/.test(q) && (x.l.dito.f.match(/\d/) == null || !/^\d/.test(q)));

/** A parcela que ela acabou de contar não está nas contas do mês: o app diz, e o dia que ela responder põe. (Se já tem uma conta desse valor, pode ser ela) */
function pedeODia(d: Doc, mexe: Mexe[], soDiz: boolean, hoje: string): { texto: string; plano?: PlanoEsperando; divida?: string; botoes?: { titulo: string; texto: string }[] } | null {
  const mes = monthKeyOf(hoje), dela = dividasDela(d, hoje), fora = mexe.flatMap((m) => { const y = m.nova ? !m.nova.dia && m.nova.id : m.parcela != null && !m.dia && m.i.id; return dela.filter((k) => k.id === y && k.parcela && !k.conta && !k.x.nasContas); }), [i, ...mais] = fora;
  if (!i) return null;
  const naoEsta = `A parcela ${doNome(i.nome)} *${i.nome}* ainda não está nas contas do mês`, ensina = (k: ItemDivida) => `*a parcela ${doNome(k.nome)} ${k.nome.toLowerCase()} é todo dia 10*`;
  if (soDiz || mais.length) return { texto: `${mais.length ? `As parcelas de ${eLista(fora.map((k) => `*${k.nome}*`))} ainda não estão nas contas do mês` : naoEsta}. Para eu pôr, me manda o dia, assim: ${ensina(i)}.` };
  if (contasParecidas(d, i.x, mes).iguais.length) { const q = perguntaDaParcela(i.x, 2); return { ...q, divida: i.id }; }
  return { texto: `${naoEsta}: me diz o dia e eu ponho.`, plano: { jaFez: true, pergunta: `Em que dia é a parcela ${doNome(i.nome)} ${i.nome}?`, opcoes: [], dia: { plano: { mudancas: [linha(i, { campo: "dia", vale: "daqui_em_diante" })], naoDeu: "" }, vistos: { [i.codigo]: i.marca }, texto: "", conversa: [i.nome] } } };
}
/** Faz o que ela pediu nas dívidas, tudo ou nada. Na dúvida deixa a pergunta em `d.esperando` e não muda mais nada. */
export function fazerDividas(d: Doc, p: PedidoDePlano, hoje: string): RespostaDoPlano {
  const dividas = dividasDela(d, hoje), faltou = p.plano.naoDeu ? FALTOU[p.plano.naoDeu] : "", ainda = p.comOutras ? "Isto eu ainda não mudei." : "Ainda não mudei nada.";
  const espera = (plano: PlanoEsperando) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano }; }, vistosDe = (l: Mudanca[]) => Object.fromEntries(l.flatMap((m) => m.itens.map((t) => achar(t, dividas))).flatMap((i) => (i ? [[i.codigo, i.marca] as const] : [])));
  try {
    const l: Leitura = { hoje, itens: dividas, dito: oQueDisse(p.texto, p.conversa, hoje), duvidas: [], jaAssim: [], naoDeve: [] }, x: Leu = { l, hoje, dividas, linhas: p.plano.mudancas, p, naoFiz: [], jaAssim: [], d };
    if (x.linhas.some((m) => m.faz === "apagar" || (m.campo === "feito" && fold(m.para).trim() !== "nao"))) l.dito.f = comoTroca(l.dito.f);
    if (x.linhas.some((m) => m.itens.some((t) => { const i = achar(t, dividas); return i && p.vistos[i.codigo] != null && p.vistos[i.codigo] !== i.marca; }))) throw new Recusa("isso mudou enquanto a gente conversava. Me manda de novo?");
    if (!p.sei && p.viu == null) for (const i of new Set(x.linhas.flatMap((m) => m.itens.flatMap((t) => achar(t, dividas) ?? [])))) {
      const outras = qualDelas(x, i).filter((o) => !x.linhas.some((m) => m.itens.some((t) => achar(t, [o]))));
      if (!outras.length) continue;
      const quais = [i, ...outras].sort((a, b) => a.codigo.localeCompare(b.codigo)).slice(0, 3);
      throw new Pergunta(`De qual dívida você fala: ${eLista(quais.map((o) => `*${o.nome}* (faltam ${money(o.total)})`)).replace(/ e (?=\*[^*]+\* \([^)]*\)$)/, " ou ")}?`, quais.map((o) => ({ titulo: cortar(o.nome, 20), texto: `é ${doNome(o.nome)} ${o.nome.toLowerCase()}`, linhas: x.linhas.map((m) => ({ ...m, itens: m.itens.map((t) => (achar(t, [i]) ? citar(o) : t)) })) })));
    }
    if (p.sei) { const saiu = x.linhas.flatMap((m) => m.itens).find((t) => !achar(t, dividas)); if (saiu) throw new Recusa(`*${nomeLimpo(saiu.split("|")[0].replace(/^\s*D\s?\d+[\s:.-]*/, ""))}* já não está nas suas dívidas`); }
    const mexe = ler(x), resto = [...x.naoFiz, ...(faltou ? [comPonto(`O resto eu não fiz: ${faltou}`)] : [])];
    if (!mexe.length) return { texto: [...(x.jaAssim.length ? [[...new Set(x.jaAssim)].map((i) => `*${i.nome}* já está assim: faltam ${money(i.total)}${i.parcela ? `, parcela de ${money(i.parcela)}` : ""}.`).join("\n")] : []), ...resto].join("\n\n") || comPonto(maiuscula(NAO_BATEU)), undo: [] };
    // (a parcela de um mês que ainda não existe aqui: ele nasce antes, como em todo o app)
    const ate = mexe.map((m) => m.pagou?.mes ?? "").sort().at(-1)!, comOMes = (y: Doc) => { if (ate && !y.months.some((k) => k.key >= ate)) ops.ensureMonth(y, ate); for (const m of mexe) if (m.data && !m.antigo) ops.ensureMonth(y, m.data.slice(0, 7)); return y; };
    const antes = comOMes(structuredClone(d)), copia = structuredClone(antes); conferir(antes, copia, mexe, aplicar(copia, mexe, hoje), hoje);
    const linhas = mexe.map((m) => contar(m, antes, copia, hoje)), viu = linhas.join("\n"), emLista = linhas.length > 1 ? viu.replace(/^/gm, "• ") : viu, foiPago = (m: Mexe) => Boolean(m.pagou || m.aMais != null || m.quitou != null);
    const repetiu = p.viu == null ? jaDisseIsso(d, p) : null, razoes = p.viu === viu ? [] : repetiu ? [repetiu.texto] : [...(p.viu != null ? ["Mudou desde que eu perguntei."] : []), ...(p.certeza ? [] : l.duvidas.map((y) => y.texto)), ...porque(mexe, x, Boolean(p.leve))].filter((y, k, a) => a.indexOf(y) === k);
    if (razoes.length) {
      // ("Esse dinheiro saiu do seu bolso?": os botões respondem isso)
      const um = mexe.length === 1 && razoes.length === 1 && razoes[0] === DO_BOLSO ? mexe[0] : null;
      if (um) {
        const so = (o: Partial<Mudanca>) => [...x.linhas.filter((y) => !y.itens.some((t) => achar(t, [um.i]))), linha(um.i, o)], saiu = r2((um.pagou?.valor ?? 0) + (um.aMais ?? 0)), texto = [`${ainda} Entendi:\n${emLista}`, ...x.naoFiz, DO_BOLSO].join("\n\n"), nao = um.quitou != null ? so({ campo: "feito", para: SEM_BOLSO }) : so({ campo: "valor", para: `=${numero(r2(um.i.total - saiu))}` });
        espera({ pergunta: `${viu} ${DO_BOLSO}`.replace(/\*/g, ""), sim: true, opcoes: [{ texto: "saiu do meu bolso", pedido: { ...p, viu, sei: true, vistos: vistosDe(p.plano.mudancas) } }, { texto: "não saiu do meu bolso", pedido: { ...p, plano: { ...p.plano, mudancas: nao }, vistos: vistosDe(nao), sei: true, certeza: true, viu: undefined } }] });
        return { texto, pergunta: texto, undo: [], botoes: [{ titulo: "Saiu do meu bolso", texto: "saiu do meu bolso" }, { titulo: "Não saiu", texto: "não saiu do meu bolso" }, { titulo: "Deixa como está", texto: DEIXA }] };
      }
      const pagou = razoes.some((y) => y.startsWith("Você já pagou, ou")), tira = mexe.every((m) => m.sai), pergunta = `${razoes.join(" ")}${/\?$/.test(razoes[razoes.length - 1]) ? "" : ` Posso ${tira ? "tirar" : "mudar"}?`}`, sim = pagou ? { titulo: "Já paguei", texto: "já paguei" } : tira ? { titulo: "Pode tirar", texto: "pode tirar" } : mexe.some(foiPago) ? { titulo: "Pode anotar", texto: "pode anotar" } : { titulo: "Pode mudar", texto: "pode mudar" }, nao = pagou ? { titulo: "Ainda não", texto: DEIXA } : { titulo: "Deixa como está", texto: DEIXA };
      const texto = pagou ? `${ainda} ${pergunta}` : [`${ainda} ${mexe.length > 1 ? "Entendi assim" : "Entendi"}:\n${emLista}`, ...x.naoFiz, ...(faltou ? [comPonto(`O resto eu não faço: ${faltou}`)] : []), pergunta].join("\n\n");
      espera({ pergunta: `${pagou ? "" : `${viu} `}${pergunta}`.replace(/\*/g, ""), opcoes: [{ texto: sim.texto, pedido: { ...p, viu, sei: true, vistos: vistosDe(p.plano.mudancas) } }], ...(pagou ? { nao: `Certo, não mudei nada. ${mexe.map((m) => `De *${m.i.nome}* ainda faltam *${money(m.i.total)}*.`).join(" ")}`, negou: true as const } : {}) });
      return { texto, pergunta: texto, undo: [], botoes: [sim, nao] };
    }
    if (d.esperando?.plano || d.esperando?.semAnotar || d.esperando?.sim) delete d.esperando;
    const undo = aplicar(comOMes(d), mexe, hoje), dia = pedeODia(d, mexe, Boolean(p.semOferta), hoje), so = mexe.length === 1 ? mexe[0] : null, saem = (y: Doc) => saiNoMes(y, hoje).get(monthKeyOf(hoje)) ?? 0;
    if (dia?.plano) espera(dia.plano); else if (dia?.divida) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), divida: dia.divida };
    return { texto: [so?.sai ? viu.replace(/^(\*[^*]+\*) sai das/, "Tirei $1 das") : `${mexe.every((m) => m.sai) ? "Tirei" : mexe.every(foiPago) ? "Anotei" : "Mudei"}:${mexe.length > 1 ? "\n" : " "}${emLista}`, ...resto, ...(dia ? [dia.texto] : [])].join("\n\n"), undo, ...(dia && !p.semOferta ? { pergunta: dia.texto, ...(dia.botoes ? { botoes: dia.botoes } : {}) } : {}), ...(so ? { item: { id: `D:${so.i.id}`, nome: so.nome ?? so.i.nome } } : {}), feito: viu.replace(/\*/g, "").replace(/\n/g, " ").replace(/\.$/, ""), noMes: Math.abs(saem(antes) - saem(d)) > 0.004 };
  } catch (e) {
    if (e instanceof Pergunta) {
      const pedido = (linhas: Mudanca[]): PedidoDePlano => ({ ...p, plano: { ...p.plano, mudancas: linhas }, vistos: vistosDe(linhas), sei: true, viu: undefined }), texto = /^Que bom/.test(e.texto) ? e.texto : `${ainda} ${e.texto}`;
      // (o que ela tocou no botão foi dito por ela)
      espera({ pergunta: e.texto.replace(/\*/g, ""), opcoes: e.opcoes.map((o) => ({ texto: o.texto, pedido: { ...pedido(o.linhas), conversa: [...p.conversa, o.texto].slice(-4), ...(o.certa ? { certeza: true as const } : {}) } })), ...(e.quanto ? { quanto: { ...pedido(e.quanto), certeza: true as const } } : {}), ...(e.nova ? { nova: pedido(e.nova) } : {}), ...(/^sairam /.test(fold(e.opcoes[0]?.texto ?? "")) ? { sim: true as const } : {}), ...(e.nao ? { nao: e.nao } : {}) });
      const botoes = e.opcoes.filter((o) => !o.soEscrita).slice(0, 3).map(({ titulo, texto: t }) => ({ titulo, texto: t }));
      return { texto, pergunta: texto, undo: [], ...(botoes.length ? { botoes: [...botoes, ...(botoes.length < 3 ? [{ titulo: "Deixa como está", texto: DEIXA }] : [])] } : {}) };
    }
    if (!(e instanceof Recusa)) throw e;
    if (e.message === NAO_BATEU) return { texto: `${p.comOutras ? "Uma parte eu não consegui fazer" : "Não consegui mudar isso"}. ${maiuscula(NAO_BATEU)}?`, undo: [] };
    return { texto: `${p.comOutras ? "Uma parte eu não fiz" : "Não mudei nada"}: ${comPonto(e.message.replace(/^"(?:D\s?\d+\s*)?(.+)" não está em ITENS$/, "não achei *$1* nas suas dívidas"))}${faltou ? ` ${comPonto(maiuscula(faltou))}` : ""}`, undo: [] };
  }
}
export const nasDividas = (d: Doc, p: PedidoDePlano, hoje: string): RespostaDoPlano => comONome(d, fazerDividas(d, p, hoje));
/** O que o cérebro escreveu errado: é só isso que uma segunda volta conserta. */
export function problemaDasDividas(linhas: Mudanca[], dividas: ItemDivida[], hoje: string): string | null {
  const l: Leitura = { hoje, itens: dividas, dito: oQueDisse("", [], hoje), duvidas: [], jaAssim: [], naoDeve: [] };
  try { ler({ l, hoje, dividas, linhas, p: { plano: { mudancas: linhas, naoDeu: "" }, vistos: {}, texto: "", conversa: [] }, naoFiz: [], jaAssim: [] }); return null; } catch (e) { if (e instanceof Recusa) return e.formato ? e.message : null; if (e instanceof Pergunta) return null; throw e; }
}

const ACABA = /\b(?:acab\w+|termin\w+|ultim[ao]|ate)\b/, ACABA_EM = new RegExp(`${ACABA.source}(?: [a-z\\d]+){0,7}? (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\\b`);
const ehPago = (m: Mudanca) => m.faz === "dividir" || (m.campo === "feito" && fold(m.para).trim() !== "nao");
const DA_DIVIDA = /\b(?:quitei|devo|divida|dividas|amortizei|parcela|emprestimo|financiamento)\b/;
const QUANTAS: Record<string, number> = { duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
/**
 * "Paguei a parcela do consignado e mais 100", "paguei duas parcelas": quanto saiu está na frase dela, e vale sobre o jeito que foi lido. "Paga"
 * na dívida e "100 pago" ao lado quitavam os 6.000 com 100, e "2 parcelas" era R$ 2,00.
 */
function daParcela(mudancas: Mudanca[], f: string, dividas: ItemDivida[], itens: ItemDela[], acoes: Intent[]): Mudanca[] {
  f = f.replace(/\bacab(?:ei|amos) de (?:pagar|mandar|dar|adiantar|transferir|depositar)\b/g, "paguei");
  if (/\b(?:quit\w+|acab\w+|termin\w+|zer(?:ei|ou|amos)|liquid\w+|ultimas?|nao|vou|vamos)\b/.test(f) || !/\b(?:paguei|pagamos|paga|pago|mandei|dei|adiantei|acertei|depositei|transferi)\b/.test(f)) return mudancas;
  const t = f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"), dela = (i: ItemDivida) => (m: Mudanca) => m.itens.length === 1 && (ehDaDivida(m.itens[0]) ? achar(m.itens[0], [i]) != null : i.conta != null && acharItem(m.itens[0], itens)?.id === i.conta.id);
  for (const i of dividas) {
    const P = i.parcela, delas = mudancas.filter(dela(i)), pagas = delas.filter((m) => (m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() === "sim") || (m.faz === "dividir" && /\bpag/.test(fold(m.para))));
    // ("e faltam 5.500": o que falta vem junto, e não é o preço de quitar)
    const comSaldo = pagas.length < delas.length && /\b(?:falt\w+|resta\w*|devo|devendo)\b/.test(t) && delas.every((m) => pagas.includes(m) || (m.faz === "mudar" && m.campo === "valor"));
    if (!P || i.total <= P * 1.5 || !pagas.length || (pagas.length !== delas.length && !comSaldo)) continue;
    const onde = pedacos(t).find((p) => (/\b(?:parcelas?|prestac\w+)\b/.test(p) || (/^as? d[aoe]s? /.test(p) && /\bparcelas?\b/.test(t))) && falou(i.nome, tokens(p)) > 0); if (!onde) continue;
    const mais = t.slice(t.indexOf(onde)).match(/\b(?:parcela|prestacao)\b[^;!?]*? (?:e|com) (mais |outros )?(?:r\$ ?)?(\d[\d,]*)(?: reais| conto)?( a mais| por fora| extra)?(?= *(?:$|[.,;!?]| (?:no|na|em|hoje|ontem|dele|dela|pr[oa]|para) ))/), somou = mais && (mais[1] || mais[3]) ? parseValor(mais[2].replace(/,$/, "")) : null;
    // ("e mais 100 pra tia", "e mais 100 no mercado": esses 100 já têm lugar, e não saem de novo por aqui)
    const para1 = mais && t.slice(t.indexOf(onde) + mais.index! + mais[0].length).match(/^ (?:hoje |ontem )?(?:pr[oa]|para(?: [oa])?) (?:meu |minha )?([a-z]+)/)?.[1], deOutro = somou != null && ((para1 != null && !pagas.some((m) => m.faz === "dividir" && fold(m.para).includes(numero(somou))) && !/^(?:abat|adiant|amortiz|diminu|reduz|baix|ajud|divida|principal|saldo|parcela|el[ea]$)/.test(para1) && falou(i.nome, [para1]) === 0) || mudancas.some((m) => !delas.includes(m) && [...fold(m.para).matchAll(/(?<![\d-])\d[\d.,]*(?![\d-])/g)].some((k) => parseValor(k[0].replace(/[.,]+$/, "")) === somou)) || acoes.some((a) => "valor" in a && a.valor === somou && falou(i.nome, tokens(String(("descricao" in a && a.descricao) || "-"))) === 0)), extra = deOutro ? null : somou;
    const n = onde.match(/\b(?:paguei|pagamos|mandei|dei|adiantei|acertei|depositei|transferi) (?:as |mais |ja |hoje )*(duas|tres|quatro|cinco|seis|[2-9]|1\d) (?:parcelas|prestacoes)\b(?! (?:atras\w+|vencid\w+|de r?\$? ?\d))/)?.[1], /* (no cartão, só uma de cada vez: o app diz) */ vezes = n && !NO_CARTAO.test(t) && !new RegExp(`\\b(?:${MESES})\\b`).test(t) ? QUANTAS[n] ?? Number(n) : null;
    const numeros = pagas.flatMap((m) => (m.faz === "dividir" ? [...fold(m.para).matchAll(/(?<![\d-])\d[\d.,]*(?![\d-])/g)].map((k) => parseValor(k[0].replace(/[.,]+$/, "")) ?? 0) : [])), sei = (...v: (number | null)[]) => numeros.every((k) => v.some((y) => y != null && Math.abs(y - k) < 0.005));
    // (ela disse "a parcela", e não que acabou: "e mais 100 hoje", "e dei mais 100" não quitam os 6.000, de qualquer jeito que se escreva)
    const soltos = [...new Set(numeros)].filter((k) => Math.abs(k - P) > 0.004);
    const para = vezes && sei(vezes, P, r2(vezes * P)) ? `${numero(r2(vezes * P))} pago; resto` : extra && sei(extra, P, r2(P + extra)) ? `parcela pago; ${numero(extra)} a mais pago; resto` : !vezes && !extra && pagas.every((m) => ehDaDivida(m.itens[0]) && (m.campo === "feito" || !soltos.length)) && pagas.some((m) => m.campo === "feito") ? "parcela pago; resto" : soltos.length === 1 && !vezes && soltos[0] < i.total * 0.95 && pagas.some((m) => ehDaDivida(m.itens[0]) && m.campo === "feito") ? `${/\b(?:mais|extra|outros|abat\w+|adiant\w+|amortiz\w+|alem|por fora)\b|\+/.test(t) ? `parcela pago; ${numero(soltos[0])} a mais` : numero(soltos[0])} pago; resto` : null;
    // ("já paguei 15 parcelas", e isso dá a dívida inteira: pode ser a história dela. Pergunta antes de quitar)
    if (para) { const k = mudancas.indexOf(pagas[0]), nova = linha(i, vezes && vezes * P >= i.total - 0.004 ? { faz: "mudar", campo: "feito", para: "sim" } : { faz: "dividir", para }); mudancas = mudancas.flatMap((m, q) => (q === k ? [nova] : pagas.includes(m) ? [] : [m])); }
  }
  return mudancas;
}
/**
 * O que é das dívidas sai do plano antes das conferências das contas. A parcela que está nas contas é uma conta: o dia, o valor e o pagamento
 * dela vão para lá, e a dívida anda junto. O que veio duas vezes (a dívida e a conta, o plano e a ação) é feito uma vez só.
 */
export function separarDividas(plano: Plano | undefined, acoes: Intent[], comando: string | undefined, dividas: ItemDivida[], itens: ItemDela[], texto: string, hoje: string): { linhas: Mudanca[]; plano: Plano | undefined; acoes: Intent[]; comando?: string } {
  const igual = { linhas: [], plano, acoes, comando }, mesDe = (m: Mudanca) => m.desde.slice(0, 7) || monthKeyOf(hoje);
  if (!plano || !dividas.length) return igual;
  plano = { ...plano, mudancas: daParcela(plano.mudancas, fold(numerosFalados(texto)).replace(/\s+/g, " ").trim(), dividas, itens, acoes) }; igual.plano = plano;
  const f = fold(texto), daConta = (t: string) => { const c = ehDaDivida(t) ? null : acharItem(t, itens), i = c?.divida ? dividas.find((o) => o.conta?.id === c.id) : undefined; return c && i ? { c, i } : null; }, contaDe = (i: ItemDivida) => itens.find((c) => c.tipo === "C" && c.id === i.conta?.id);
  const separa = (dela: (t: string) => boolean) => plano.mudancas.flatMap((m) => { const l = m.itens.filter((t) => dela(t)); return l.map((t) => ({ ...m, itens: [t] })); });
  const doD = separa((t) => ehDaDivida(t)), daC = separa((t) => !ehDaDivida(t) && daConta(t) != null), outras = plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((t) => !ehDaDivida(t) && !daConta(t)) })).filter((m, k) => m.itens.length || !plano.mudancas[k].itens.length);
  if (!doD.length && !daC.length) return igual;
  const linhas: Mudanca[] = [], contas: Mudanca[] = [], /* (faltam 300, a parcela é 400, e ela mandou 300: acabou) */ eTudo = (i: ItemDivida, v: number | null, falta: number) => v != null && v >= i.total - 0.004 && v < falta * 0.95, doItem = (i: ItemDivida) => doD.filter((m) => achar(m.itens[0], [i])), fechou = (i: ItemDivida) => doItem(i).some((m) => m.faz === "apagar" || (m.campo === "feito" && fold(m.para).trim() !== "nao")), disseOSaldo = (i: ItemDivida) => doItem(i).some((m) => m.faz === "mudar" && m.campo === "valor" && /^\s*(?:r\$ ?)?\d[\d.,]*\s*$/i.test(m.para)), pago = (m: Mudanca) => m.faz === "dividir" ? parseValor(fold(m.para).match(/^\s*(?:r\$ ?)?([\d.,]+)[^;]*\bpag/)?.[1] ?? "") : null;
  const deAntes = (i: ItemDivida, v: number | null | undefined): boolean => (quandoFoi(trecho(f, i, v != null ? [v] : []), hoje) ?? monthKeyOf(hoje)).slice(0, 7) < monthKeyOf(hoje);
  for (const m of doD) {
    const i = achar(m.itens[0], dividas), c = i && contaDe(i);
    // (a parcela paga no cartão é daqui: ela sai das contas do mês e entra na fatura. E a que ela pagou em novembro não é a de dezembro)
    if (!i || !c || (m.faz === "dividir" && (foiNoCartao(f, i, [pago(m)].filter((v) => v != null)) || deAntes(i, pago(m))))) { linhas.push(m); continue; }
    const naConta = (o: Partial<Mudanca>) => contas.push({ ...m, itens: [citar(c)], ...o }), parcela = m.campo === "valor" ? fold(m.para).match(/^(?:a )?parcelas? (?:de )?(.+)$/)?.[1] : undefined, v = pago(m), daVez = /^\s*(?:a )?(?:parcela|prestacao)\s+pag/i.test(m.para), partido = m.para.split(";").filter((t) => /\bpag/i.test(t)).length > 1;
    if (m.campo === "dia") naConta({ vale: m.vale || "daqui_em_diante" });
    else if (parcela && (!i.criada || m.vale === "so_este") && !fechou(i) && (m.vale === "so_este" || !doItem(i).some((y) => y !== m && y.campo === "valor"))) naConta({ para: parcela, vale: m.vale || "daqui_em_diante" });
    // a parcela deste mês, em aberto: quem paga é a conta. (com o saldo dito na mesma mensagem, os dois são daqui: primeiro paga, depois vale o que ela disse)
    else if (m.faz === "dividir" && !partido && c.falta > 0.004 && c.mes === monthKeyOf(hoje) && !disseOSaldo(i) && !fechou(i) && !eTudo(i, v, c.falta) && (daVez || (v != null && !A_MAIS.test(`${f} ${fold(m.para)}`) && (v < c.falta || mesmoValor(v, c.falta))))) {
      if (v != null && v < c.falta * 0.95) naConta({ campo: "", para: `${numero(v)} pago; resto` });
      else { naConta({ faz: "mudar", campo: "feito", para: "sim" }); if (v != null && Math.abs(v - c.falta) > 0.004) naConta({ faz: "mudar", campo: "valor", para: numero(v), vale: "so_este" }); }
    } else linhas.push(m);
  }
  // ("paguei 3 parcelas adiantadas no cartão": só a primeira iria para a fatura, e as outras sairiam da conta. A de novembro, atrasada, também)
  const variasNoCartao = new Set(dividas.filter((i) => { const dela = daC.filter((m) => daConta(m.itens[0])!.i === i && ehPago(m)); return (new Set(dela.map(mesDe)).size > 1 || dela.some((m) => ![i.abre, monthKeyOf(hoje)].includes(mesDe(m)))) && foiNoCartao(f, i, dela.map(pago).filter((v) => v != null)); }));
  for (const i of variasNoCartao) linhas.push(linha(i, { faz: "dividir", para: VARIAS }));
  for (const m of daC) {
    const { c, i } = daConta(m.itens[0])!, naDivida = (o: Partial<Mudanca>) => linhas.push(linha(i, o)), v = pago(m);
    if (fechou(i) || (variasNoCartao.has(i) && ehPago(m))) continue;
    if (ehPago(m) && (deAntes(i, v) || (mesDe(m) === i.abre && foiNoCartao(f, i, [v].filter((k) => k != null))))) { if (!linhas.some((y) => y.faz === "dividir" && achar(y.itens[0], [i]))) naDivida({ faz: "dividir", para: v != null ? m.para : `${i.abre === monthKeyOf(hoje) ? "parcela" : "proxima"} pago; resto` }); continue; }
    // ("acaba em março": a conta para de vir e a dívida também, com as parcelas que faltam até lá)
    const fim = m.faz === "apagar" && m.vale !== "so_este" && ACABA.test(f) ? f.match(ACABA_EM)?.[1] ?? "" : null, ultimo = fim ? Array.from({ length: 12 }, (_, k) => addMonths(i.abre, k)).find((k) => fold(mesDele(k)) === fim) : fim != null && m.desde ? addMonths(m.desde.slice(0, 7), -1) : undefined;
    if (ultimo && ultimo >= i.abre) { if (!doItem(i).some((y) => /\dx/i.test(y.para))) naDivida({ campo: "valor", para: `${monthDiff(i.abre, ultimo) + 1}x`, desde: ultimo }); continue; }
    if (m.campo === "nome" && mesmoNomeDela(i)) { if (!doItem(i).some((y) => y.campo === "nome")) naDivida({ campo: "nome", para: m.para }); }
    else if (v != null && ((v > c.falta && !mesmoValor(v, c.falta)) || eTudo(i, v, c.falta))) naDivida({ faz: "dividir", para: m.para });
    else if (disseOSaldo(i) && ((m.campo === "feito" && fold(m.para).trim() !== "nao") || v != null) && c.mes === monthKeyOf(hoje)) naDivida({ faz: "dividir", para: v != null ? m.para : "parcela pago; resto" });
    else if (m.campo === "valor" && m.faz === "mudar" && m.vale === "daqui_em_diante" && i.criada && !/[%x/]/.test(m.para)) { if (!linhas.some((y) => achar(y.itens[0], [i]) && /^parcela|x/i.test(y.para))) naDivida({ campo: "valor", para: `parcela ${m.para}` }); }
    // ("faltam 8 parcelas", nos dois jeitos: quantas são, a dívida diz)
    else if (m.faz === "apagar" && m.vale === "daqui_em_diante" && doItem(i).some((y) => /\dx/i.test(y.para))) continue;
    // (o pagamento dito dos dois lados é um só: vale o da dívida, que pode ser só uma parte)
    else if (!contas.some((y) => acharItem(y.itens[0], itens) === c && mesDe(y) === mesDe(m) && ((y.campo === m.campo && y.faz === m.faz) || (ehPago(y) && ehPago(m))))) contas.push(m);
  }
  const mexidas = dividas.filter((i) => linhas.some((m) => achar(m.itens[0], [i]))), valores = linhas.map(pago).filter((v) => v != null);
  // "mandei 640 da moto e botei 80 de gasolina na moto", "200 do empréstimo da tia e 200 no presente da tia": é outro gasto, com nome próprio e
  // com um valor que não é o da dívida (ou que ela disse duas vezes)
  const daDivida = (i: ItemDivida) => tokens(`${i.nome} ${i.conta?.conta ?? ""} dívida parcela prestação empréstimo financiamento pagamento quitação banco pix`), ditoVezes = (v: number) => (texto.match(/\d[\d.,]*/g) ?? []).filter((n) => Math.abs((parseValor(n.replace(/[.,]+$/, "")) ?? -1) - v) < 0.005).length;
  const outroGasto = (a: Intent) => a.kind === "gasto" && mexidas.every((i) => tokens(a.descricao).some((t) => !daDivida(i).some((n) => casa(t, n) || casa(n, t)))) &&
    (ditoVezes(a.valor) > 1 || (ditoVezes(a.valor) === 1 && ![...valores, ...linhas.map((m) => parseValor(m.para)), ...mexidas.flatMap((i) => [i.total, i.parcela])].some((v) => v != null && Math.abs(v - a.valor) < 0.005)));
  const repete = (a: Intent) => !outroGasto(a) && (a.kind === "gasto" || a.kind === "pagar" || a.kind === "apagar" || a.kind === "corrigir" ? mexidas.some((i) => a.descricao && [i.nome, i.conta?.conta ?? ""].some((n) => n && mesmoAssunto(a.descricao!, n))) || (a.kind === "gasto" && valores.some((v) => Math.abs(v - a.valor) < 0.005) && (DA_DIVIDA.test(fold(a.descricao)) || mexidas.some((i) => falou(i.nome, tokens(a.descricao))))) : a.kind === "emprestimo" ? valores.some((v) => Math.abs(v - (a.valor ?? 0)) < 0.005) : false);
  return { linhas, plano: outras.length || contas.length || plano.naoDeu ? { ...plano, mudancas: [...outras, ...contas] } : undefined, acoes: mexidas.length ? acoes.filter((a) => !repete(a)) : acoes, comando: mexidas.length ? (comando ?? "").split("; ").filter((t) => t && !DA_DIVIDA.test(fold(t))).join("; ") || undefined : comando };
}
/**
 * "Quitei a tia com 900", dito de novo: a dívida já acabou, e quem lê vê só um gasto de 900 com a tia. É o pagamento que já está anotado: a
 * mesma frase, ou o mesmo valor com o nome da dívida e mais nada ("presente da tia" é outra coisa).
 */
export function jaPagouADivida(d: Doc, g: { valor: number; descricao: string }, texto: string): boolean {
  const recente = (em: string) => Date.now() - Date.parse(em) < 24 * 3600_000, f = fold(texto).replace(/\s+/g, " ").trim(), mesma = f.length > 6 && d.conversa.filter((m) => m.de === "voce" && recente(m.at)).slice(-4).some((m) => fold(m.texto).replace(/\s+/g, " ").trim() === f);
  return d.bills.some((b) => /^Dívida: /.test(b.conta) && b.pago && Math.abs(b.valor - g.valor) < 0.006 && recente(b.createdAt) && (mesma || (tokens(g.descricao).length > 0 && tokens(g.descricao).every((t) => tokens(`${b.conta} dívida pagamento quitação parcela pix banco`).some((n) => casa(t, n) || casa(n, t))))));
}
export const vistosDasDividas = (linhas: Mudanca[], dividas: ItemDivida[]): Record<string, string> => Object.fromEntries(linhas.flatMap((m) => m.itens.flatMap((t) => { const i = achar(t, dividas); return i ? [[i.codigo, i.marca] as const] : []; })));
/** As dívidas como `voltarAntes` as lê: "deixa como tava" e "desfazer" dizem quanto falta de novo. */
export const dividasParaVoltar = (d: Doc) => (d.dividas ?? []).map((x) => ({ codigo: `D:${x.id}`, id: x.id, tipo: "D" as const, nome: x.nome, mes: null, dia: null, total: x.saldo, falta: x.saldo, ...(x.parcela ? { jeito: `parcela de ${money(x.parcela)}` } : {}) }));
