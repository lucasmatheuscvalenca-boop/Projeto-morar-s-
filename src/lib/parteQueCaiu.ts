// A parte que já estava como recebida, quando ela diz que o dinheiro não caiu ("feito: não", no plano do cérebro; por enquanto só no modo
// teste). O texto quase nunca diz se nem essa parte caiu: na dúvida o app pergunta, e aqui estão a pergunta, os botões e a leitura do que
// ela responde. Enquanto ela não responde, o app pergunta de novo, e nunca supõe. Funções puras (sem servidor).
import { deQuem } from "./coordenador";
import { numerosFalados } from "./falado";
import { monthName } from "./dates";
import { acharItem, ganhoDaParte, nomeLimpo, type ItemDela } from "./itens";
import { money, parseValor, r2 } from "./money";
import type { OndeEstava, Mudanca, PedidoDePlano, Plano } from "./mudancas";
import type { Intent } from "./parser";
import type { Doc, MensagemConversa } from "./store";
import { bestMatch, cortar, fold, tokens } from "./text";

/** "Não recebi mais nada", "não caiu nada do que faltava", "o resto ainda não caiu": a parte que caiu, caiu. */
const RESTO = /\b(?:rest(?:o|ante|inho)|mais nada|nada d(?:o que (?:ainda )?falt\w+|a outra (?:parte|metade)))\b/;
const ENGANO = /\b(?:engan\w*|errad[oa]s?|errei|confundi|equivo\w*|sem querer)\b|\b(?:foi|foram|era|por) (?:um )?erro\b/;
const NADA = /\b(?:nada|nenhum (?:real|centavo)|nem (?:um (?:real|centavo)|(?:(?:a|uma|essa) )?(?:metade|parte)))\b/;
/** "Caiu e voltou", "entrou, mas depois estornaram": o dinheiro não ficou com ela, e falta de novo. ("Voltou a cair" é outra coisa.) */
const CAIU_E_VOLTOU = /\b(?:caiu|cairam|entrou|entraram|veio|vieram|pagou|chegou|depositou|recebi)(?: sim| na conta)*(?: ?,)? ?(?:\b(?:e|mas|so que|porem|dai|ai)\b|,)[ ,]*(?:(?:ai|dai|depois|logo|ja|tudo|o (?:pix|dinheiro|valor|banco)|foi|foram|eu|ele|ela|tive que) )*(?:volt(?:ou|aram)(?! a )(?: (?:pr[oa]s?|para [oa]s?) \w+(?: del[ea]s?)?)?|estorn(?:ou|aram|ad[oa]s?|ei|ar)|devolv(?:eu|eram|id[oa]s?|i|er))(?: (?:tudo|de volta|(?:pra|para) (?:tras|ele|ela|la)))*(?=\s*(?:[.,;!?\n]|$|(?:e|mas) ))/;
/** O item de que ela disse isso: o último citado antes; sem nome na frase, o único que há. */
export function caiuEVoltou(texto: string, itens: ItemDela[]): ItemDela[] {
  const f = fold(texto).replace(/\s+/g, " "), todas = [...f.matchAll(new RegExp(CAIU_E_VOLTOU, "g"))], deles = itens.filter((i) => i.tipo === "G");
  return todas.flatMap((m, k) => {
    const antes = f.slice(k ? todas[k - 1].index! + todas[k - 1][0].length : 0, m.index), fim = (i: ItemDela) => Math.max(-1, ...tokens(i.nome).map((n) => tokens(antes).findLastIndex((q) => mesma(q, n)))), ultimo = Math.max(-1, ...deles.map(fim));
    return ultimo >= 0 ? deles.filter((i) => fim(i) === ultimo) : itens.length === 1 ? deles : [];
  });
}
/** "Pagou mais 150": é além do que já tinha caído. */
const A_MAIS = /\b(?:mais|outr[oa]s?|alem|tambem|de novo)\b/;

const mesma = (a: string, b: string) => a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5));
/** Do que ela escreveu, só o que fala deste: "a aula ainda não caiu, e a comissão eu marquei errado". Sem outro no meio, é tudo. */
export function pedacoDele(texto: string, x: ItemDela, itens: ItemDela[]): string {
  const f = fold(texto), partes = f.split(/[,;.!?\n]+|\b(?:e|mas|porem|so que)\b/).filter((p) => tokens(p).length);
  const cita = (p: string, i: ItemDela) => tokens(i.nome).filter((t) => tokens(p).some((q) => mesma(q, t))).length;
  const donos = partes.map((p) => { const mais = Math.max(0, ...itens.map((i) => cita(p, i))); return mais ? itens.filter((i) => cita(p, i) === mais) : []; });
  if (donos.every((d) => !d.length || d.includes(x))) return f;
  // sem o nome dele ("ninguém pagou nada, e o bônus agora é 350"), é dele o que não fala de nenhum
  if (!donos.some((d) => d.includes(x))) return partes.filter((_, k) => !donos[k].length).join(" , ");
  // o nome sozinho ("a comissão e a aula não caíram") é do pedaço seguinte, ou do de antes, se é o último
  const soNome = partes.map((p, k) => donos[k].length > 0 && tokens(p).every((q) => donos[k].some((i) => tokens(i.nome).some((t) => mesma(q, t))))), dele: string[] = [];
  let atual: ItemDela[] = donos.find((d) => d.length) ?? [], soltos: ItemDela[] = [], ultima = "";
  partes.forEach((p, k) => {
    if (soNome[k]) { soltos.push(...donos[k]); return; }
    if (donos[k].length || soltos.length) atual = [...soltos, ...donos[k]];
    soltos = [];
    ultima = p;
    if (atual.includes(x)) dele.push(p);
  });
  return [...dele, ...(soltos.includes(x) ? [ultima] : [])].join(" , ");
}
/** O que ela disse da parte que já estava como recebida. "pergunta": não dá para saber pelo texto, e o app não adivinha. */
export type SeCaiu = "caiu" | "nao" | "pergunta";
export const pelaMetade = (x: ItemDela) => x.falta > 0 && x.falta < x.total - 0.004;
/** Já caiu uma parte e ainda falta a outra: no próprio ganho, ou no que entrou noutro mês (`resto`, em itens.ts). */
export const temParte = (x: ItemDela) => pelaMetade(x) || Boolean(x.resto);
export const faltaDe = (x: ItemDela) => x.resto?.falta ?? x.falta;
const recebida = (x: ItemDela) => r2(x.total - x.falta);
const palavras = (t: string): string[] => t.match(/\d+(?:,\d+)?|[a-z]+/g) ?? [], conjunto = (t: string) => new Set(t.split(" "));
/** O valor da parte e o que ela escreveu, do mesmo jeito: "duzentos", "R$ 200,00" e "200". */
const emNumero = (v: number) => String(r2(v)).replace(/\.(\d)$/, ".$10").replace(".", ","), comNumeros = (t: string) => fold(numerosFalados(t)).replace(/(\d)\.(?=\d{3}\b)/g, "$1").replace(/(\d),00\b/g, "$1").replace(/\s+/g, " ");
const LIGA = conjunto("o a os as de da do das dos r real reais eu que esse essa esses essas dinheiro parte valor"), MARQUEI = conjunto("marquei anotei coloquei lancei foi foram por engano errado");
/**
 * Dele já tinha caído uma parte, e o plano diz que não caiu. "A aula ainda não caiu" e "o resto não caiu" são do que falta. "Nada" e "foi
 * engano" podem ser da parte também ("a lara não pagou nada", "errei, só caiu 200"): aí o app pergunta. Só vai direto quando ela diz a
 * parte, que foi engano, e mais nada: "os 200 da aula eu marquei errado".
 */
export function aParteCaiu(p: Pick<PedidoDePlano, "texto" | "parte">, x: ItemDela, itens: ItemDela[]): SeCaiu {
  const dito = p.parte?.[x.codigo];
  if (dito) return dito;
  const t = pedacoDele(comNumeros(p.texto), x, itens), valor = emNumero(recebida(x)), ditas = palavras(t), nome = palavras(fold(x.nome));
  if (RESTO.test(t)) return "caiu";
  if (x.tipo === "G" && CAIU_E_VOLTOU.test(t.replace(/ , /g, ", "))) return "nao";
  if (ENGANO.test(t) && ditas.includes(valor) && ditas.every((q) => q === valor || LIGA.has(q) || MARQUEI.has(q) || nome.includes(q))) return "nao";
  const negaEla = new RegExp(String.raw`\b(?:os|esses) (?:r\$ ?)?${valor}(?: \w+){0,5}? nao\b|\bnao \w+ (?:nem )?(?:os|esses) (?:r\$ ?)?${valor}\b`);
  return !t || ENGANO.test(t) || NADA.test(t) || negaEla.test(t) ? "pergunta" : "caiu";
}

// ───────── a pergunta ─────────

/** Uma parte em dúvida, como fica em `esperando.plano.parte`. `botoes`: o que cada um manda, o sim e o não. */
export interface EmDuvida { codigo: string; nome: string; valor: number; total: number; botoes: string[]; /** entrou noutro mês, neste dia: o ganho de onde saiu */ de?: { codigo: string; em: string } }
const deleEmNegrito = (nome: string) => { const de = deQuem(nome); return `${de.slice(0, de.length - nome.length)}*${nome}*`; };
/**
 * O botão diz de qual dinheiro é, com o valor, o nome e o dia: a pergunta de um pode ficar na tela depois da de outro, e o toque nela
 * nunca responde pelo outro.
 */
const botoesDe = (x: ItemDela, valor = recebida(x)): [string, string] => {
  const v = x.tipo === "E" ? "voltaram" : "caíram", ele = `os ${money(valor)} ${deQuem(x.nome.slice(0, 80))}${x.mes && x.dia ? ` (${x.dia}/${x.mes.slice(5)})` : ""}`.replace(/\u00a0/g, " ");
  return [`${ele} ${v}, sim`, `${ele} não ${v}`];
};
const noDia = (x: Pick<ItemDela, "mes" | "dia">) => `${x.mes}-${String(x.dia ?? 1).padStart(2, "0")}`;
export const parteDe = (x: ItemDela): EmDuvida => ({ codigo: x.codigo, nome: x.nome, valor: recebida(x), total: r2(x.total + (x.resto?.falta ?? 0)), botoes: botoesDe(x), ...(x.resto ? { de: { codigo: x.resto.codigo, em: noDia(x) } } : {}) });
/** "Da *Aula da Lara*, *R$ 200,00* já estavam como recebidos. Esse dinheiro caiu mesmo?" */
export function perguntaDaParte(x: ItemDela): { texto: string; botoes: { titulo: string; texto: string }[] } {
  const voltou = x.tipo === "E", v = voltou ? "voltou" : "caiu", [sim, nao] = botoesDe(x);
  // (duas partes do mesmo ganho, em meses diferentes: a pergunta diz de qual fala)
  const quando = x.resto?.outras ? ` em ${x.dia ? `${x.dia} de ` : ""}${monthName(x.mes!).toLowerCase()}` : "";
  return { texto: `D${deleEmNegrito(x.nome).slice(1)}, *${money(recebida(x))}* já estavam como ${voltou ? "devolvidos" : "recebidos"}${quando}. Esse dinheiro ${v} mesmo?`, botoes: [{ titulo: voltou ? "Voltou, sim" : "Caiu, sim", texto: sim }, { titulo: `Não ${v}`, texto: nao }] };
}
/** Ela disse que a parte caiu, sim. */
export const aParteFica = (nome: string, valor: number, falta: number, maisQue = false): string => `Certo: os *${money(valor)}* ficam. D${deleEmNegrito(nome).slice(1)} ainda faltam *${money(falta)}*.${maisQue ? " Se caiu mais, me diz quanto foi ao todo." : ""}`;
/** "Não foram só os 120": os 120 caíram, e veio mais, que ela ainda não disse quanto. */
export const NAO_FOI_SO = /\bnao (?:foi|foram|era|eram|caiu|cairam|entrou|entraram|recebi|veio|vieram) (?:so|apenas|somente)\b/;
/** "Não era engano": caiu mesmo. ("Não foi engano" também pode ser "não, foi engano": o app pergunta de novo.) */
const NAO_ERA_ENGANO = /\bnao (?:era|eram|tava|estava|errei)(?: (?:um|nenhum|por))?(?: (?:engan\w*|erros?|errad[oa]s?))?(?: nao)?$/;
/** "Então da *Aula da Lara* caíram *R$ 150,00*, e não *R$ 200,00*?" */
export function perguntaDaTroca(x: ItemDela, valor: number): { texto: string; botoes: { titulo: string; texto: string }[] } {
  const v = x.tipo === "E" ? "voltaram" : "caíram", ele = `${deQuem(x.nome.slice(0, 80))} ${v} ${money(valor)}`.replace(/\u00a0/g, " ");
  return { texto: `Então ${deleEmNegrito(x.nome)} ${v} *${money(valor)}*, e não *${money(recebida(x))}*?`, botoes: [{ titulo: "Sim, só isso", texto: `${ele}, só isso` }, { titulo: "Não, é a mais", texto: `${ele} a mais` }] };
}

// ───────── o que ela responde ─────────

const SIM = conjunto("sim s ss isso aham uhum claro certo exato"), CAIU = conjunto("foi foram era eram caiu cairam entrou entraram voltou voltaram recebi recebeu pagou devolveu veio vieram"), NAO = conjunto("nao n nada nem nenhum nunca engano errado errei querer");
const SOLTAS = conjunto("ele eles ela elas ja me mesmo tambem ainda so apenas somente um uma sem por meu na verdade marquei anotei coloquei lancei desculpa desculpe ah opa"), TALVEZ = conjunto("acho parece uns umas tipo cerca quase");
const NENHUM = /^(?:nao )?(?:nenhum|nenhuma|ninguem)(?: d(?:os|as|eles|elas)(?: (?:dois|duas|tres|[23]))?)?(?: (?:me )?(?:caiu|pagou|voltou|devolveu)(?: nada)?)?$|^(?:os|as) (?:dois|duas|tres|[23])(?: tambem)? nao(?: (?:cairam|pagaram|voltaram))?$|^nem um nem (?:o )?outro$/, TODOS = /^(?:os|as) (?:dois|duas|tres|[23]) (?:sim|(?:cairam|pagaram|voltaram)(?: sim)?)$/;
const QUANDO = /\bdia \d{1,2}(?: de [a-z]+)?\b|\b(?:ontem|anteontem|semana passada|mes passado)\b/g;
/** Quem entregou o dinheiro, ou se ele entrou: depois do "não", sem dizer de quem, ainda pode ser desta parte. */
const ENTROU = /\b(?:caiu|cairam|pagou|pagaram|entrou|entraram|veio|vieram|voltou|voltaram|devolveu|depositou|mandou|recebi|foi|foram|era|eram)\b/;
const citaEle = (f: string, nome: string) => { const ditas = palavras(f); return palavras(fold(nome)).some((q) => q.length > 2 && ditas.includes(q)); };
type Lida = { quem: EmDuvida[]; r: "caiu" | "nao" | number; certo: boolean };
/** Um pedaço da resposta. "outra": tem coisa que não é só a resposta, ou não ficou claro ("não foi engano", sem a vírgula). */
function lerPedaco(p: string, atual: EmDuvida, todas: EmDuvida[], jaDisse: boolean): Lida | "nada" | "outra" {
  // ("nenhum dos dois", com três na pergunta: de quais?)
  if (NENHUM.test(p) || TODOS.test(p)) return (/\b(?:dois|duas|2|outro)\b/.test(p) ? 2 : /\b(?:tres|3)\b/.test(p) ? 3 : todas.length) !== todas.length ? "outra" : { quem: todas, r: TODOS.test(p) ? "caiu" : "nao", certo: true };
  const inteiras = palavras(p), nega = inteiras.some((q) => NAO.has(q)), ditas = nega ? inteiras : palavras(p.replace(QUANDO, " "));
  const cita = todas.map((t) => palavras(fold(t.nome)).filter((q) => q.length > 2 && ditas.includes(q)).length), mais = Math.max(...cita), citados = mais ? todas.filter((_, k) => cita[k] === mais) : [];
  // (duas partes do mesmo ganho: a que tem o valor que ela disse, ou a da pergunta)
  const iguais = citados.length > 1 && citados.every((t) => t.nome === citados[0].nome), daVez = iguais && citados.includes(atual) ? [atual, ...citados] : citados;
  if (citados.length > 1 && !iguais) return "outra";
  const [x] = iguais ? [daVez.find((t) => ditas.includes(emNumero(t.valor))) ?? daVez[0]] : citados.length ? citados : [atual], valor = emNumero(x.valor), nome = citados.length ? palavras(fold(x.nome)) : [], tem = (c: Set<string>) => ditas.some((q) => c.has(q));
  const outras = ditas.filter((q) => q !== valor && ![LIGA, SIM, CAIU, NAO, SOLTAS].some((c) => c.has(q)) && !nome.includes(q)), numeros = outras.filter((q) => /^\d/.test(q)), falas = outras.filter((q) => !/^\d/.test(q));
  // ("recebi 300", com 120 na pergunta, pode ser de outra pessoa: o app confere antes)
  if (numeros.length === 1 && falas.every((q) => TALVEZ.has(q)) && !ditas.includes(valor)) {
    const n = Number(numeros[0].replace(",", "."));
    if (jaDisse && nega && !tem(CAIU)) return "nada";
    return n > 0 ? { quem: [x], r: n, certo: n >= 10 && n < x.total + 0.004 && !falas.length && !nega && (/\b(?:so|apenas|somente|foi|foram|era|eram)\b/.test(p) || (tem(CAIU) && !citados.length && !(n > x.valor && /\brecebi\b/.test(p)))) } : "outra";
  }
  if (!ditas.length) return inteiras.length ? "outra" : "nada"; // só o dia: pode ser quando ela vai pagar
  // "a lara sim, o rui não" responde. "A lara não pagou" pode ser do que falta
  if (outras.length || (citados.length && tem(CAIU) && !ditas.some((q) => q === valor || /^(?:ess[ea]s?|dinheiro|parte|valor)$/.test(q)))) return "outra";
  if (nega && (NAO_FOI_SO.test(p) || (ENGANO.test(p) && NAO_ERA_ENGANO.test(p)))) return { quem: [x], r: "caiu", certo: true };
  if (nega) return tem(SIM) && !/\bclaro que nao\b|\bisso (?:tambem )?nao\b/.test(p) || /\bnao (?:foi |foram |eu )?(?:um |por )?(?:engano|err|marquei|anotei|coloquei|lancei)/.test(p) ? "outra" : { quem: [x], r: "nao", certo: true };
  return tem(SIM) || tem(CAIU) ? { quem: [x], r: "caiu", certo: true } : "nada";
}
export interface Resposta { /** por código: caiu, não caiu, ou o valor que caiu */ partes: Record<string, "caiu" | "nao" | number>; /** o valor está claro, e não é palpite */ certo: boolean; /** só a resposta, e o que ela pediu junto */ dita: string; resto?: string }
/** O que ela respondeu a "Esse dinheiro caiu mesmo?", da parte `atual` ou de outra que ela cite. Null: não ficou claro, e o app pergunta de novo. */
export function lerResposta(texto: string, atual: EmDuvida, todas: EmDuvida[] = [atual]): Resposta | null {
  const volta = atual.codigo[0] === "G" ? texto.length === fold(texto).length && fold(texto).match(new RegExp(String.raw`^\s*(?:(?:sim|nao|e|ate|na verdade|o (?:pix|dinheiro|valor)|os (?:r\$ ?)?[\d.,]*\d)[ ,]+)*${CAIU_E_VOLTOU.source}`)) : null;
  const partes: Resposta["partes"] = {}, SEPARA = /\s*(?:,(?!\d)|\.(?!\d)|[;!\n]+)\s*(?:(?:e|mas)\s+)?|\s+(?:e|mas)\s+/gi;
  let certo = true, inicio = 0, entre = "", fim = texto.length, resto: string | undefined;
  if (volta) { partes[atual.codigo] = "nao"; inicio = SEPARA.lastIndex = volta[0].length; }
  for (;;) {
    const m = SEPARA.exec(texto), p = comNumeros(texto.slice(inicio, m?.index ?? texto.length)).trim(), jaDisse = Object.keys(partes).length > 0;
    const l = p ? lerPedaco(p, atual, todas, jaDisse) : "nada";
    if (l === "outra") {
      const f = comNumeros(texto.slice(inicio)).trim(), disse = Object.values(partes);
      // "sim, o resto é que não": é da pergunta também
      if (jaDisse && disse.every((r) => r === "caiu") && /^(?:so )?(?:falta )?o rest\w+(?: (?:ainda|e|que))*(?: nao(?: (?:caiu|veio|entrou|pagou|voltou))?)?[ .!]*$/.test(f)) break;
      if (!jaDisse || !separado(f, entre, todas)) return null;
      resto = texto.slice(inicio).trim(); fim = inicio - entre.length;
      break;
    }
    if (l !== "nada") for (const x of l.quem) {
      const antes = partes[x.codigo];
      if (typeof l.r === "number") certo &&= l.certo;
      // "não, foram 150": o valor diz mais. "Não, caiu sim": não ficou claro
      if (antes === undefined || typeof l.r === "number") partes[x.codigo] = l.r;
      else if (typeof antes !== "number" && antes !== l.r) return null;
    }
    if (!m) break;
    entre = m[0]; inicio = m.index + m[0].length;
  }
  const dita = texto.slice(0, fim);
  return !Object.keys(partes).length || dita.includes("?") ? null : { partes, certo, dita: dita.trim(), ...(resto ? { resto } : {}) };
}
/** O que vem depois da resposta é outro pedido ("não, e gastei 30 no mercado")? Se ainda pode ser desta parte ("não, ela só pagou metade"), não. */
function separado(f: string, entre: string, todas: EmDuvida[]): boolean {
  const dele = /\bel[ea]s?\b/.test(f) || todas.some((t) => citaEle(f, t.nome));
  const data = f.replace(QUANDO, "") !== f; // "não, dia 5"
  if ((tokens(f).length < 2 && !data) || (/\bmas\b/i.test(entre) && (dele || ENTROU.test(f))) || /\bmetade\b/.test(f) || RESTO.test(f) || (dele && ENTROU.test(f))) return false;
  return /\be\b|[.;!\n]/i.test(entre) || !ENTROU.test(f);
}

// ───────── o que já foi perguntado ─────────

type Conversa = Pick<MensagemConversa, "de" | "texto" | "at" | "cartoes">[];
const HORA = 3600_000, igual = (a: string, b: string) => fold(a).replace(/\s+/g, " ").trim() === fold(b).replace(/\s+/g, " ").trim();
const valorDo = (botao: string) => parseValor(botao.match(/R\$\s?([\d.,]*\d)/i)?.[1] ?? "") ?? 0;
/** "Desfazer" e a resposta ao "Entendi certo?", no meio, ainda são da mesma conversa. */
const DESFAZ = /^(?:desfa[zc]|pode mudar$|deixa como esta$)/;
const respondeA = (texto: string, p: EmDuvida): boolean => p.botoes.some((b) => igual(b, texto)) || /^os r\$.*(?:sim|nao (?:cairam|voltaram))$/.test(fold(texto)) || Boolean(lerResposta(texto, p) && !lerResposta(texto, p)!.resto);
type Registro = Pick<Doc, "conversa" | "actions">;
const doGanho = (x: ItemDela) => x.resto?.codigo ?? x.codigo;
/** O "sim" da pergunta de uma parte, na mensagem. */
const simDa = (m: Conversa[number]) => (m.de === "banqueiro" ? m.cartoes?.botoes?.find((b) => /^os r\$.*, sim$/.test(fold(b.texto)))?.texto : undefined);
/**
 * A última vez que o app perguntou da parte deste, nos últimos três dias (mesmo se o valor já é outro: "foram 90"). `seguida`: de lá para
 * cá ela só falou disso. `disse`: já respondeu. `ultima`: depois dela o app não perguntou de outra.
 */
function jaPerguntei({ conversa, actions }: Registro, x: ItemDela, itens: ItemDela[], agora: Date): { em: number; seguida: boolean; disse: boolean; ultima: boolean } | null {
  const { texto } = perguntaDaParte(x), p = parteDe(x), dele = (sim: string) => { const a = acharParte(sim, itens, actions); return a !== null && "y" in a && a.y.codigo === x.codigo; };
  const em = conversa.map((m) => { const sim = simDa(m); return sim ? dele(sim) : m.de === "banqueiro" && !m.cartoes?.botoes?.length && m.texto.includes(texto); }).lastIndexOf(true);
  const horas = em < 0 ? Infinity : (agora.getTime() - Date.parse(conversa[em].at)) / HORA;
  if (horas > 72) return null;
  const respondeu = conversa.slice(em + 1).filter((m) => m.de === "voce" && !DESFAZ.test(fold(m.texto).trim())).map((m) => respondeA(m.texto, p));
  return { em, seguida: horas <= 24 && respondeu.every(Boolean), disse: respondeu.some(Boolean), ultima: !conversa.slice(em + 1).some(simDa) };
}
/**
 * O plano novo do cérebro fala de um que o app já perguntou. Se ela só falou disso desde então, vale o que ela diz agora ("na verdade não
 * caiu"); senão, ou se não ficou claro, o app pergunta de novo. O que é claramente do que falta ("o resto", "os 400") não tem dúvida.
 */
export function parteDaConversa(texto: string, plano: Plano, d: Registro & Pick<Doc, "esperando">, itens: ItemDela[], agora: Date): Record<string, SeCaiu> {
  // (dos que estão no pedido que espera, o app pergunta um de cada vez: os outros também ainda não foram respondidos)
  const noAr = d.esperando?.plano, um = noAr?.parte && itens.find((x) => x.codigo === noAr.parte!.codigo), doPedido = um ? jaPerguntei(d, um, itens, agora) : null;
  const f = comNumeros(texto), deles = itens.filter((x) => temParte(x) && plano.mudancas.some((m) => negaEste(m, x))).flatMap((x) => { const ja = jaPerguntei(d, x, itens, agora) ?? (noAr?.partes?.some((k) => k.codigo === x.codigo) ? doPedido : null); return ja ? [{ x, ja }] : []; }).sort((a, b) => b.ja.em - a.ja.em);
  if (!deles.length) return {};
  const lida = lerResposta(texto, parteDe(deles[0].x), deles.map((k) => parteDe(k.x)));
  // a resposta é da última pergunta, ou do que ela cita pelo nome. As outras partes do mesmo ganho ficam como estão
  const dela = ({ x, ja }: (typeof deles)[number]) => { const r = ja.seguida && (ja.ultima || (citaEle(f, x.nome) && !deles.some((k) => k.x !== x && k.x.nome === x.nome) && !fold(d.conversa.map(simDa).filter(Boolean).pop() ?? "").includes(fold(x.nome)))) ? lida?.partes[x.codigo] : undefined; return r === "caiu" || r === "nao" ? r : undefined; };
  const daVez = deles.filter((k) => k.ja.ultima && dela(k)).map((k) => doGanho(k.x));
  return Object.fromEntries(deles.flatMap((k) => {
    const { x, ja } = k;
    const t = pedacoDele(f, x, itens), doResto = RESTO.test(t) || (Math.abs(faltaDe(x) - recebida(x)) > 0.004 && new RegExp(String.raw`\b(?:os|dos|esses) (?:outros )?(?:r\$ ?)?${emNumero(faltaDe(x))}\b`).test(t));
    if (doResto && !(ja.seguida && /^(?:nao|n)\b/.test(f))) return [];
    return [[x.codigo, dela(k) ?? (daVez.includes(doGanho(x)) ? "caiu" : "pergunta")] as const];
  }));
}
/** É deste que a linha fala? Da parte que entrou noutro mês, também quando ela cita o ganho de onde a parte saiu. */
const citaEste = (dito: string, x: ItemDela) => Boolean(acharItem(dito, [x]) || (x.resto && acharItem(dito, [{ codigo: x.resto.codigo, nome: x.nome }])));
const doItem = (m: Mudanca, x: ItemDela) => m.itens.some((i) => citaEste(i, x));
const negaEste = (m: Mudanca, x: ItemDela): boolean => m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() === "nao" && doItem(m, x);
/** Este não caiu; ou caiu `valor` ao todo, no lugar do que estava (às vezes tudo, ou mais do que se esperava), e no mês em que estava. */
const linhasDo = (x: EmDuvida, valor?: number | string): Mudanca[] => {
  const linha = { itens: [`${x.codigo} ${x.nome}`], vale: "" as const, desde: "" }, feito = (para: string) => ({ ...linha, faz: "mudar" as const, campo: "feito" as const, para });
  if (typeof valor === "number" && valor > x.total - 0.004) {
    // tudo: o que faltava caiu junto com ela
    const dele = { itens: [`${x.de?.codigo ?? x.codigo} ${x.nome}`], lugar: x.de ? { em: x.de.em } : {} };
    return [...(valor > x.total + 0.004 ? [{ ...linha, ...dele, faz: "mudar" as const, campo: "valor" as const, para: String(r2(valor - (x.de ? x.valor : 0))), vale: "so_este" as const }] : []), { ...feito("sim"), ...dele }];
  }
  return [feito("nao"), ...(valor == null ? [] : [{ ...linha, faz: "dividir" as const, campo: "" as const, para: typeof valor === "number" ? `${valor} caiu; resto` : valor }])];
};
/** O pedido que esperava, com o que ela respondeu. O valor entra no lugar do que estava; se não ficou claro, o app confere antes. */
export function comResposta(pedido: PedidoDePlano, { partes, certo, dita }: Omit<Resposta, "resto">, todas: EmDuvida[]): PedidoDePlano {
  let { plano, texto } = pedido, troca: PedidoDePlano["troca"];
  const parte = { ...pedido.parte };
  for (const [codigo, r] of Object.entries(partes)) {
    const x = todas.find((k) => k.codigo === codigo), dele = (i: string) => Boolean(x && acharItem(i, [x]));
    if (typeof r !== "number" || !x) { if (typeof r !== "number") parte[codigo] = r; if (r === "caiu" && NAO_FOI_SO.test(comNumeros(dita))) texto = `${pedido.texto}\n${dita}`; continue; }
    const sem = plano.mudancas.map((m) => (m.campo === "feito" || m.faz === "dividir" ? { ...m, itens: m.itens.filter((i) => !dele(i)) } : m)).filter((m) => m.itens.length);
    plano = { ...plano, mudancas: [...linhasDo(x, r), ...sem] };
    parte[codigo] = certo ? "nao" : "pergunta";
    texto = `${pedido.texto}\n${dita}`; // o valor saiu dela
    if (!certo) troca ??= { codigo, para: r };
  }
  return { ...pedido, plano, texto, parte, ...(troca ? { troca } : {}) };
}
/**
 * "Foram 150", com a parte de 200 ainda em dúvida: 150 é o que caiu ao todo, e não mais 150, mesmo que o cérebro mande como dividir, como
 * valor ou como recebimento. Se ela não disse com todas as letras, o app confere antes. Null: não é disso que ela fala.
 */
export function trocaDaParte(texto: string, lido: { acoes: Intent[]; plano?: Plano }, d: Registro, itens: ItemDela[], agora: Date): { acoes: Intent[]; plano: Plano; extra: Pick<PedidoDePlano, "parte" | "troca"> } | null {
  const vez = (x: ItemDela) => jaPerguntei(d, x, itens, agora)?.em ?? -1;
  for (const x of itens.filter((i) => (i.tipo === "G" || i.tipo === "E") && temParte(i)).sort((a, b) => vez(b) - vez(a))) {
    const linha = lido.plano?.mudancas.find((m) => doItem(m, x) && (m.faz === "dividir" || (m.faz === "mudar" && m.campo === "valor"))), acao = lido.acoes.find((a) => (a.kind === "recebimento" ? bestMatch(a.de, [x], (i) => i.nome) : a.kind === "devolucao" && !a.vai && x.tipo === "E" && bestMatch(a.pessoa, [x], (i) => i.nome)));
    const caidas = linha?.faz === "dividir" ? linha.para.split(";").filter((p) => /\s(?:caiu|hoje)\s*$/.test(p)) : [];
    const v = linha ? parseValor(linha.faz === "dividir" ? (caidas.length === 1 ? caidas[0].replace(/\s(?:caiu|hoje)\s*$/, "") : "") : linha.para) : acao && "valor" in acao ? acao.valor : null;
    if (v == null || !(v > 0) || (linha?.campo === "valor" && v >= recebida(x))) continue;
    const ja = jaPerguntei(d, x, itens, agora), t = pedacoDele(comNumeros(texto), x, itens);
    if (A_MAIS.test(t) || !((ja && (ja.seguida || !ja.disse)) || ENGANO.test(t))) continue;
    const lida = ja?.seguida ? lerResposta(texto, parteDe(x)) : null, mesmo = Math.abs(v - recebida(x)) < 0.005;
    const outras = (lido.plano?.mudancas ?? []).flatMap((m) => (m !== linha && !negaEste(m, x) ? [m] : [{ ...m, itens: m.itens.filter((i) => !citaEste(i, x)) }])).filter((m) => m.itens.length);
    return {
      acoes: lido.acoes.filter((a) => a !== acao),
      plano: { naoDeu: lido.plano?.naoDeu ?? "", mudancas: [...linhasDo(parteDe(x), mesmo ? undefined : linha?.faz === "dividir" ? linha.para : v), ...outras] },
      extra: mesmo ? { parte: { [x.codigo]: "pergunta" } } : !ja?.disse && lida?.certo && lida.partes[x.codigo] === v ? { parte: { [x.codigo]: "nao" } } : { parte: { [x.codigo]: "pergunta" }, troca: { codigo: x.codigo, para: v } },
    };
  }
  // "foram 35", depois de "não caiu" e de um gasto no meio: 35 é o que caiu, e não o que ele vale agora
  const foi = aQueNaoCaiu(d, itens, agora), t = foi ? pedacoDele(comNumeros(texto), foi.x, itens) : "";
  if (!foi || !(ENTROU.test(t) || FORAM.test(t)) || E_O_VALOR.test(t)) return null;
  const { x, lugar } = foi, linha = lido.plano?.mudancas.find((m) => doItem(m, x) && m.faz === "mudar" && m.campo === "valor"), acao = lido.acoes.find((a) => a.kind === "corrigir" && a.valorNovo != null && bestMatch(a.descricao ?? "", [x], (i) => i.nome)), v = linha ? parseValor(linha.para) : acao?.kind === "corrigir" ? acao.valorNovo : null;
  if (v == null || !(v > 0 && v < x.falta)) return null;
  const outras = (lido.plano?.mudancas ?? []).map((m) => (m === linha || (m.faz === "mudar" && m.campo === "feito") ? { ...m, itens: m.itens.filter((i) => !citaEste(i, x)) } : m)).filter((m) => m.itens.length);
  return { acoes: lido.acoes.filter((a) => a !== acao), plano: { naoDeu: lido.plano?.naoDeu ?? "", mudancas: [...deVolta(x, lugar, v), ...outras] }, extra: {} };
}
/**
 * Ela começou com "não" ou "sim", não deu para separar do resto, e o cérebro só mandou a outra coisa: a pergunta volta junto com ela, e o
 * que ela respondeu não se perde calado.
 */
export function comAPergunta(texto: string, lido: Plano | undefined, d: Pick<Doc, "esperando" | "conversa">, itens: ItemDela[], agora: Date): { plano: Plano; parte: Record<string, SeCaiu> } | null {
  const e = d.esperando, p = e?.plano, x = p?.parte && itens.find((i) => i.codigo === p.parte!.codigo && temParte(i)), novas = lido?.mudancas ?? [];
  if (!e || !p || !x || !/^(?:nao|sim|n|s)\b/.test(fold(texto).trim()) || agora.getTime() - Date.parse(e.em) > 24 * HORA || d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000)) return null;
  if (novas.some((m) => doItem(m, x) && (m.faz !== "mudar" || m.campo === "feito" || m.campo === "valor"))) return null;
  const antes = p.opcoes[0].pedido, velhas = antes.plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((i) => !novas.some((n) => n.faz === m.faz && n.campo === m.campo && n.itens.includes(i))) })).filter((m) => m.itens.length);
  return { plano: { naoDeu: lido?.naoDeu ?? "", mudancas: [...velhas, ...novas] }, parte: { ...antes.parte, [x.codigo]: "pergunta" } };
}
/**
 * Sem o cérebro. Ela volta atrás no que acabou de responder ("na verdade não caiu", "foram 150"); ou, com a pergunta no ar, diz só que o
 * dinheiro não entrou, e não dá para saber de qual das partes: pergunta de novo. Null: é outro assunto.
 */
export function semOCerebro(texto: string, d: Registro & Pick<Doc, "esperando">, itens: ItemDela[], agora: Date): Pick<PedidoDePlano, "plano" | "parte" | "troca"> | null {
  const f = fold(texto).trim(), p = d.esperando?.plano, voltou = p ? [] : caiuEVoltou(texto, itens).filter((x) => recebida(x) > 0.004);
  // ("o plantão caiu e voltou": com dois de mesmo nome, o app pergunta qual)
  if (voltou.length && new Set(voltou.map((x) => fold(x.nome))).size === 1) return { plano: { naoDeu: "", mudancas: linhasDo(parteDe(voltou[0])) }, parte: { [voltou[0].codigo]: "nao" } };
  for (const x of itens.filter(temParte)) {
    const ja = jaPerguntei(d, x, itens, agora), noAr = p?.parte?.codigo === x.codigo, r = lerResposta(texto, parteDe(x))?.partes[x.codigo], pedido = { ...pedidoVazio, plano: { naoDeu: "" as const, mudancas: linhasDo(parteDe(x)) }, parte: { [x.codigo]: "pergunta" as const } };
    if (!ja) continue;
    if (noAr && !r && /\b(?:nao|nunca|nada)\b/.test(f) && ENTROU.test(f) && !RESTO.test(f) && !/[\d,;.\n]| e /.test(f) && (citaEle(f, x.nome) || !itens.some((i) => citaEle(f, i.nome)))) return { ...pedido, plano: p!.opcoes[0].pedido.plano, parte: { ...p!.opcoes[0].pedido.parte, ...pedido.parte } };
    if (!p && ja.seguida && ja.ultima && ja.disse && (r === "nao" || typeof r === "number")) return comResposta(pedido, { partes: { [x.codigo]: r }, certo: r === "nao", dita: texto }, [parteDe(x)]);
  }
  return null;
}
const pedidoVazio: PedidoDePlano = { plano: { naoDeu: "", mudancas: [] }, vistos: {}, texto: "", conversa: [] };
const BOTAO = /^(?:os r\$ ?[\d.,]+ d.+ (?:(?:cairam|voltaram), sim|nao (?:cairam|voltaram))|d.+ (?:cairam|voltaram) r\$ ?[\d.,]+(?:, so isso| a mais))$/;
/**
 * A parte que a pergunta mostrou (pelo botão: o valor, o nome e o dia), como está agora: ainda recebida (`y`), ou devolvida ao que falta
 * por uma resposta dela (`x` é o ganho, e `lugar` é onde ela estava). O registro do que foi feito diz como ela era: assim ela volta igual,
 * no mesmo dia e no mesmo mês, e nunca vira outra. Null: sumiu por outro caminho (apagada, desfeita, mudada na tela).
 */
function acharParte(botao: string, itens: ItemDela[], acoes: Doc["actions"]): { y: ItemDela } | { x: ItemDela; lugar: OndeEstava } | null {
  const valor = valorDo(botao), certa = (i: ItemDela) => botoesDe(i, valor).some((b) => igual(b, botao)), vale = (n: number | null | undefined) => Math.abs((n ?? 0) - valor) < 0.005;
  const la = itens.filter((i) => (i.tipo === "G" || i.tipo === "E") && certa(i)), y = la.find((i) => vale(recebida(i)));
  if (y) return { y };
  for (const { undo } of [...acoes].reverse().filter((a) => !a.undone && a.undo)) {
    const eram = undo!.flatMap((u) => (u.op === "restoreIncome" ? [u.row] : []));
    const x = la.find((i) => (i.tipo === "G" ? eram.some((r) => r.id === i.id && r.status === "Parcial" && vale(r.valorRecebido)) : undo!.some((u) => u.op === "setEmprestimos" && u.value?.some((e) => e.id === i.id && vale(e.devolvido)))));
    if (x) return recebida(x) > 0.004 ? { y: x } : { x, lugar: {} };
    // a que tinha entrado noutro mês: ainda é ela, com outro valor, ou voltou para o ganho de onde saiu, na mesma vez
    const era = eram.find((r) => r.status === "Recebido" && r.movidoDe && vale(r.ganhoManual) && certa({ tipo: "G", nome: nomeLimpo(r.descricao), mes: r.month, dia: r.dia ?? null } as ItemDela)), agora = era && itens.find((i) => i.codigo === `G${era.id}`);
    if (agora) { if (certa(agora)) return { y: agora }; continue; }
    // (dois de mesmo nome na mesma vez: é o de onde ela saiu)
    if (!era) continue;
    const donos = itens.filter((i) => i.tipo === "G" && i.falta > 0 && eram.some((r) => r.id === i.id && r.month === era.movidoDe && r.id !== era.id && fold(r.descricao) === fold(era.descricao))), dono = donos.length > 1 ? donos.find((i) => i.id === ganhoDaParte(acoes, era)) : donos[0];
    if (dono) return { x: dono, lugar: { id: era.id, em: noDia({ mes: era.month, dia: era.dia ?? null }) } };
  }
  return la.length === 1 && recebida(la[0]) > 0.004 ? { y: la[0] } : null;
}
/** Quanto a parte valia da última vez em que esteve como recebida. */
function quantoEra(x: ItemDela, lugar: OndeEstava, acoes: Doc["actions"]): number {
  const id = lugar.id ?? x.id;
  for (const { undo } of [...acoes].reverse().filter((a) => !a.undone && a.undo)) for (const u of undo!) {
    const v = u.op === "restoreIncome" && x.tipo === "G" && u.row.id === id ? (u.row.status === "Parcial" ? u.row.valorRecebido : lugar.id != null && u.row.status === "Recebido" ? u.row.ganhoManual : 0) : u.op === "setEmprestimos" && x.tipo === "E" ? u.value?.find((e) => e.id === id)?.devolvido : 0;
    if (v && v > 0.004) return v;
  }
  return 0;
}
/** A parte volta a estar como recebida, onde estava antes de ela dizer que não caiu. */
const deVolta = (x: ItemDela, lugar: OndeEstava, valor: number): Mudanca[] => linhasDo({ ...parteDe(x), valor: 0, ...(lugar.em ? { de: { codigo: x.codigo, em: lugar.em } } : {}) }, valor).filter((m) => m.para !== "nao").map((m) => ({ ...m, lugar }));
/**
 * O toque num botão de uma pergunta que já saiu do ar: mexe só no dinheiro que o botão diz, e o último toque vale. Depois de um dia, ou se
 * o valor mudou no meio, pergunta de novo. O que já não dá para saber não muda nada, e nunca vira gasto nem ganho novo. Null: não é um
 * botão desses (`tocou`: no WhatsApp, o aviso diz que foi toque, e a pergunta pode ser antiga demais para estar na conversa).
 */
export function toqueDaParte(texto: string, { conversa, actions }: Registro, itens: ItemDela[], agora: Date, tocou = false): { reply: string } | { mudancas: Mudanca[]; parte: Record<string, SeCaiu> } | null {
  if (!BOTAO.test(fold(texto).trim())) return null;
  const m = [...conversa].reverse().find((k) => k.de === "banqueiro" && k.cartoes?.botoes?.some((b) => igual(b.texto, texto)));
  if (!m && !tocou) return null;
  const valor = valorDo(texto), velho = !m || agora.getTime() - Date.parse(m.at) > 24 * HORA, foi = m ? acharParte(texto, itens, actions) : null, sim = /, sim$/.test(fold(texto).trim());
  // (já não é aquela: pelo nome, para dizer como está)
  const [, dia, mes] = texto.match(/\((\d{1,2})\/(\d\d)\)/) ?? [], doNome = itens.filter((i) => (i.tipo === "G" || i.tipo === "E") && [...(m && mes ? botoesDe({ ...i, mes: `2000-${mes}`, dia: Number(dia) }, valor) : m ? botoesDe(i, valor) : []), ...perguntaDaTroca(i, valor).botoes.map((b) => b.texto)].some((b) => igual(b, texto)));
  const y = foi ? ("y" in foi ? foi.y : foi.x) : doNome.find((i) => temParte(i) && Math.abs(recebida(i) - valor) < 0.005) ?? doNome.find(temParte) ?? doNome[0];
  if (!y) return { reply: "Isso mudou depois que eu perguntei, e não mexi em nada. Se não está certo, é só me contar." };
  if (foi && "y" in foi && temParte(y)) return { mudancas: linhasDo(parteDe(y)), parte: { [y.codigo]: velho || Math.abs(recebida(y) - valor) > 0.004 ? "pergunta" : sim ? "caiu" : "nao" } };
  if (foi && "x" in foi && sim && !velho && valor < y.falta) return { mudancas: deVolta(y, foi.lugar, valor), parte: {} };
  // (de um ganho só, as partes de todos os meses)
  const E = y.tipo === "E", dele = y.resto?.codigo ?? y.codigo, ja = r2(itens.filter((i) => i.codigo === dele || i.resto?.codigo === dele).reduce((s, i) => s + recebida(i), 0)), sumiu = sim && !foi && !velho;
  if (ja > 0.004 || sumiu) return { reply: `${sumiu ? "Isso mudou depois que eu perguntei, e não mexi em nada. " : ""}Agora está assim: ${deleEmNegrito(y.nome)} ${[...(ja > 0.004 ? [`já ${E ? "voltaram" : "caíram"} *${money(ja)}*`] : []), ...(faltaDe(y) > 0.004 ? [`faltam *${money(faltaDe(y))}*`] : [])].join(" e ")}. Se não foi assim, é só me dizer quanto foi.` };
  return { reply: `Já está anotado que não ${E ? "voltou" : "caiu"}: ${deleEmNegrito(y.nome)} ainda faltam *${money(y.falta)}*. Se ${E ? "voltou" : "caiu"}, é só me dizer quanto foi.` };
}
/** A pergunta no ar é de uma parte que já não está como recebida, e ela responde: o botão que diz o mesmo, para `toqueDaParte`. */
export function seSumiu(texto: string, d: Pick<Doc, "esperando">, itens: ItemDela[]): string | null {
  const p = d.esperando?.plano, x = p?.parte;
  if (!x?.botoes || (p!.partes ?? [x]).some((k) => itens.some((i) => i.codigo === k.codigo && temParte(i)))) return null;
  const r = x.botoes.some((b) => igual(b, texto)) ? texto : lerResposta(texto, x)?.partes[x.codigo];
  return r === undefined ? null : r === texto ? texto : x.botoes[r === "nao" ? 1 : 0];
}
/** A parte da última pergunta, que ela respondeu que não caiu: o ganho, e onde ela estava. */
function aQueNaoCaiu(d: Registro, itens: ItemDela[], agora: Date): { x: ItemDela; lugar: OndeEstava; em: number } | null {
  const em = d.conversa.map((m) => Boolean(simDa(m))).lastIndexOf(true), foi = em < 0 || agora.getTime() - Date.parse(d.conversa[em].at) > 24 * HORA ? null : acharParte(simDa(d.conversa[em])!, itens, d.actions);
  return foi && "x" in foi && !temParte(foi.x) ? { ...foi, em } : null;
}
/** "A partir de agora vale 35": é o preço, e não o que caiu. */
const E_O_VALOR = /\b(?:val(?:e|or|endo)|agora|virou|passou|passa|fica|ficou|sempre|vai ser|todo mes)\b/;
/**
 * Sem o cérebro, e com outra coisa anotada no meio: "foram 35" pode ser o que caiu da parte, ou o valor da última coisa que ela anotou
 * (`ou`), e o app pergunta. Sem nada anotado no meio, só pode ser a parte.
 */
export function foramDaParte(texto: string, d: Registro & Pick<Doc, "esperando" | "bills">, itens: ItemDela[], agora: Date): { mudancas: Mudanca[]; ou?: PedidoDePlano["ou"] } | null {
  const foi = d.esperando?.plano ? null : aQueNaoCaiu(d, itens, agora), f = comNumeros(texto).trim();
  if (!foi || !FORAM.test(f)) return null;
  const { x, lugar, em } = foi, r = lerResposta(texto, { ...parteDe(x), valor: quantoEra(x, lugar, d.actions) }), v = r?.partes[x.codigo];
  if (!r || r.resto || typeof v !== "number" || !(v > 0 && v < x.falta) || citaEle(f, x.nome)) return null;
  const depois = [...d.actions].reverse().find((a) => !a.undone && a.createdAt > d.conversa[em].at && a.undo?.some((u) => u.op === "deleteBill")), id = depois?.undo!.flatMap((u) => (u.op === "deleteBill" ? [u.id] : []))[0], outra = d.bills.find((b) => b.id === id);
  return { mudancas: deVolta(x, lugar, v), ...(outra ? { ou: { nome: outra.conta, valor: v } } : {}) };
}
/** "Os *R$ 35,00* são o que caiu do *Plantão*, ou o valor de *Mercado*?" */
export function perguntaDeQuem(x: string, { nome, valor }: NonNullable<PedidoDePlano["ou"]>): { texto: string; botoes: [{ titulo: string; texto: string }, { titulo: string; texto: string }] } {
  const v = money(valor).replace(/\u00a0/g, " ");
  return { texto: `Os *${money(valor)}* são o que caiu ${deleEmNegrito(x)}, ou o valor certo de *${nome}*?`, botoes: [{ titulo: "É o que caiu", texto: `caíram ${v} ${deQuem(x)}` }, { titulo: cortar(`É ${deQuem(nome)}`, 20), texto: `corrige ${nome} para ${v}` }] };
}
/** Ela volta atrás com as palavras dela, e não conta um dinheiro novo ("caiu!", depois de "quando cair, é só me contar"). */
const RETOMA = /\bna verdade\b|\bsim\b|\bengan|\berr(?:ei|ad)|\bdesculp|\bmesmo\b/, FORAM = /\b(?:foi|foram|era|eram)\b/;
/**
 * "Caiu, sim", "na verdade caiu os 120" ou "foram 90", escrito logo depois de ela responder que não caiu (ou que caiu): é a mesma parte, e
 * volta para onde estava. Null: ela fala de outra coisa, e quem lê é o cérebro.
 */
export function retomaAParte(texto: string, d: Registro & Pick<Doc, "esperando">, itens: ItemDela[], agora: Date): { mudancas: Mudanca[]; parte: Record<string, SeCaiu> } | null {
  const em = d.conversa.map((m) => Boolean(simDa(m))).lastIndexOf(true), f = comNumeros(texto).trim();
  if (d.esperando?.plano || em < 0 || agora.getTime() - Date.parse(d.conversa[em].at) > 24 * HORA) return null;
  const foi = acharParte(simDa(d.conversa[em])!, itens, d.actions), x = foi && ("y" in foi ? foi.y : foi.x);
  if (!x || ("y" in foi && !temParte(x))) return null;
  const p = "y" in foi ? parteDe(x) : { ...parteDe(x), valor: quantoEra(x, foi.lugar, d.actions) }, r = lerResposta(texto, p), dela = d.conversa.slice(em + 1).filter((m) => m.de === "voce");
  if (!r || r.resto || !dela.length || !dela.every((m) => DESFAZ.test(fold(m.texto).trim()) || respondeA(m.texto, p))) return null;
  const v = r.partes[x.codigo];
  if (v === "caiu" && ENTROU.test(f) && (RETOMA.test(f) || palavras(f).includes(emNumero(p.valor)))) return "y" in foi ? { mudancas: linhasDo(p), parte: { [x.codigo]: "caiu" } } : p.valor > 0 && p.valor < x.falta ? { mudancas: deVolta(x, foi.lugar, p.valor), parte: {} } : null;
  return typeof v === "number" && "x" in foi && (RETOMA.test(f) || FORAM.test(f)) ? { mudancas: deVolta(x, foi.lugar, v), parte: {} } : null;
}
