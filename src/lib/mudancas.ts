// Mudar, dividir e apagar o que já existe, dito de qualquer jeito. O cérebro só diz O QUÊ (item, campo, valor); aqui o app faz numa
// cópia, confere, grava tudo ou nada e escreve a resposta com o que ficou gravado. Não há lista de frases: uma tabela (PODE) diz o
// que cada tipo de coisa aceita, e as conferências são as mesmas para todos. Por enquanto só no modo teste.
// Falhou uma conferência, nada muda e a resposta diz por quê; na dúvida, pergunta com botões (d.esperando.plano).
import { z } from "zod";
import { datasSemNumero, lerAdiamento } from "./adiado";
import { addDays, addMonths, daysInMonth, monthKeyOf, monthName, parseISO, todayISO, weekday } from "./dates";
import { faltaComDono, type ComDono } from "./dinheiroComDono";
import { devolver, emAberto, mesmaSaida, perdoar, proximoEmprestimo, type Emprestimo } from "./emprestimos";
import { semChamar } from "./compraNaDuvida";
import { numerosFalados } from "./falado";
import { contradiz, foiUmaParte, numeroDeOutra, numeroTrocado, type DeQuem, type Rumo } from "./contradiz";
import { computeAll, fixoDeTodoMes, type Computed, type Income, type IncomeView } from "./finance";
import { refDoGanho } from "./ganhosDeAntes";
import { contaEm, contasDela, conferirContas, dividaAcabou, gravarConta, linhasDasContas, saemComElas, semRastro, tabelasDasContas, type LinhaDeConta } from "./contasPlano";
import { acharItem, ehConta, itensDela, nomeLimpo, numero, Recusa, type ItemDela, type Tipo } from "./itens";
import { money, parseValor, r2, valorCabe } from "./money";
import { contaQueVaria, EH_PARCELA, jaFoiEsseValor, oQueFoi, quantasSemanas, soUmaParte } from "./parteDaConta";
import { parseMessage, type Intent } from "./parser";
import { guardarPrevisto } from "./previsto";
import { numerosDitos } from "./quadro";
import { datasetOf, ops, postoNaMeta } from "./repo";
import { ficouNoLugar, numaLinhaSo, numGanhoSo, type DeFora, type PartesDeFora } from "./parteNoutroMes";
import { aParteCaiu, aParteFica, caiuEVoltou, comResposta, faltaDe, lerResposta, NAO_FOI_SO, parteDe, pelaMetade, perguntaDaParte, perguntaDaTroca, perguntaDeQuem, temParte, type EmDuvida, type SeCaiu } from "./parteQueCaiu";
import { mesmoAssunto } from "./sobreMim";
import type { Doc, UndoOp } from "./store";
import { cortar, fold, tokens } from "./text";

// ───────── o que o cérebro devolve ─────────

export const NAO_DEU = ["", "condicao", "juntar", "fora_da_lista", "pagar_por_ela", "outro"] as const;
/** Os dois campos a mais da resposta. Nenhum pode ser null: as ações já usam os 16 que a API aceita. */
export const CamposDoPlano = {
  mudancas: z.array(z.object({
    faz: z.enum(["mudar", "dividir", "apagar"]),
    itens: z.array(z.string()),
    campo: z.enum(["valor", "nome", "dia", "mes", "grupo", "forma", "feito", ""]),
    para: z.string(),
    vale: z.enum(["so_este", "daqui_em_diante", ""]),
    desde: z.string(),
  })),
  naoDeu: z.enum(NAO_DEU),
};
/** Onde fica o que caiu, quando é a resposta à pergunta da parte: no próprio ganho, ou no que entrou noutro mês (`em`), com o número que já tinha. */
export interface OndeEstava { id?: number; em?: string }
/** `lugar`: quem põe é o app (parteQueCaiu.ts), nunca o cérebro. */
export type Mudanca = z.infer<(typeof CamposDoPlano)["mudancas"]>[number] & { lugar?: OndeEstava; /** "até março": o último mês em que vale ("nao": ela já respondeu que não tem fim) */ ate?: string; /** esta linha vem depois do "até": volta ao que era, ou passa a outra coisa */ volta?: boolean; /** ela já respondeu: este é o valor da conta inteira, com o que já tinha pago */ inteira?: true };
export interface Plano { mudancas: Mudanca[]; naoDeu: (typeof NAO_DEU)[number] }

export const COMO_MUDAR = `MUDAR O QUE ELA JÁ TEM
Em ITENS está o que ela tem a receber (G), a renda que varia (R), quem deve a ela (E), o que ela paga: contas (C, A; V ficou para trás) e fatura do cartão (F), o que já gastou (P) e as dívidas (D). Para mexer num deles, use "mudancas": nunca "corrigir", "apagar", "ganho_fixo", "conta_fixa" ou "pagar_conta" em "acoes", nem frase em "comando", para o mesmo item. Caiu ou foi pago: "feito"; só uma parte, e falta o resto: dividir. Um G ou E que caiu com outro valor e não falta nada, coisa nova, estorno, reembolso e perguntas continuam como sempre.
Cada linha leva os itens dela, copiados com código e nome ("G12 Comissão"). Dois campos do mesmo item são duas linhas. O que já está como ela pediu fica fora.
- mudar "valor": o número que ela disse ou a conta: "-30", "+50", "-10%", "metade" (do de antes), "512/2" (do novo), "2x60". Nunca o resultado de uma conta sua.
- mudar "dia": "20", ou "+7". mudar "mes" (outro mês, ou item sem data): "2027-01-10"; "2027-01" se ela não disse o dia; "+3": quantos meses cada um anda, no mesmo dia (quem começa a pagar depois: todas). "Quando cair o salário": a data dele.
- mudar "nome": o nome novo inteiro. mudar "feito": "nao" (foi engano), "sim", ou a data.
- dividir: campo "", e em "para" as partes, separadas por ";": "300 caiu; resto 2026-12-18", "1/2 2026-12-20; 1/2 2027-01-20". Só o mês: "resto 2027-01". Nem isso ("semana que vem"): só "resto".
- conta (C, A, V, F) paga em parte: dividir, "400 pago; resto" (e o dia dele; ela disse quanto falta: "resto 10"). Com multa, desconto ou a mais: "feito" e "valor" com o que saiu. Outra pessoa pagou: apagar, "so_este". Várias num valor só: uma linha, "180 ao todo" em "valor". Parcelas renegociadas: "valor" dali em diante, e apagar com "desde" no mês depois da última. F não tem "nome", e "valor" só com "feito": a que veio com outro valor segue como sempre.
- P: "valor" é o total ("10x130": 10 de 130); "forma": "credito Nubank", "credito 3x", "pix"; "grupo" ("é sempre do trabalho": "separa"). Dividir: "metade com Rui; resto" (a parte é de outra pessoa), "80 Pão; resto" (dois na mesma nota). Juntar: "25+18" no "valor" de um, apagar o outro. Em dobro, não comprou ou outro pagou: apagar. Todos do dia: uma linha com cada P dele.
- D: "valor" é quanto falta; "9x" (faltam 9) ou "parcela 310". Pagou: dividir, "parcela pago" ou "700 a mais pago". Quitou: "feito", e "valor" se ela disse ("-900": desconto). Nunca existiu: apagar.
- apagar: campo e "para" vazios. Só se ela disse que não vem mais, desistiu ou pediu para tirar.
"vale", no item de todo mês e na parcela: "so_este"; "daqui_em_diante" ("agora é", "não é mais", "cancelei", "troquei", ou a conta deste mês já paga); "" se ela não disse ("veio", "subiu"). "desde": o mês em que começa ("2027-01"), se ela disse, ou o da conta de que falou; senão "". Foi uma vez só ("esse mês veio 85", "paguei com desconto"): "so_este".
"Errei, 10 é a escola": "cancela" em "comando", e a escola em "mudancas".
"Tudo", "tudo menos X": uma linha com todos os outros a receber, G e E, de todo mês ou não. Os de outro mês, só se ela falou dele ou do nome ("as comissões todas"). "Paguei tudo": C, A, V e F em aberto, sem G nem E. Em R só dá para mudar "mes" (não vem agora) e apagar.
"Quem me deve": só E e a parte que alguém divide com ela.
"naoDeu": a parte do pedido que não cabe em "mudancas", "acoes" nem "comando" (o resto vai neles): "condicao" (só com "se"; essa parte não vai em "mudancas"), "juntar" (duas contas virarem uma), "fora_da_lista", "pagar_por_ela" (pagar, transferir ou cobrar de verdade, mesmo com "se"), "outro". Pode ir com "retorno". Coube tudo, ou é só conversa: "".
Quem diz o que mudou é o app: com "mudancas", "resposta" é uma frase de gente ou "", sem dizer que fez ou vai fazer, e outra se ela perguntou algo. Só "naoDeu": o que não dá e a coisa perto que o app faz. Pergunta sua diz de qual conta é.`;

// ───────── ler o plano ─────────

interface Parte { valor: number; caiu: boolean; mes?: string; dia?: number | null }
/** Tudo que muda num item, já lido e em valores certos. */
export interface Novo { item: ItemDela; valor?: number; nome?: string; mes?: string; dia?: number | null; semDia?: true; feito?: "caiu" | "voltou"; /** e em que dia */ disseQuando?: true; /** veio do botão ("todo mês", "só em dezembro"): o mês que não muda é dito com o que ele tem */ doBotao?: true; /** o resto vem "semana que vem", "quando cair a aposentadoria": sem dia certo */ vago?: true; partes?: Parte[]; /** uma parte já caiu, e daqui em diante é assim todo mês: as partes dos outros meses */ sempre?: Parte[]; apaga?: true; /** é de todo mês, e ela não disse se é só neste: estas linhas esperam a resposta */ semVale?: Mudanca[]; /** o valor ou o dia novo, que ela não disse até quando vale: fica só neste mês, e o app oferece todo mês (só o que ficou sem dizer) */ soAgora?: Oque[]; /** o mês de antes de começar a valer, que fica como estava */ fica?: string; /** o mesmo de todo mês, em qualquer mês, tem a mesma */ serie?: string; /** "até março": o último mês em que vale */ ate?: string; /** depois do "até março": volta ao que era, ou passa a outra coisa */ volta?: boolean; /** foi anotado errado: o dinheiro nunca saiu */ engano?: true; /** a parte volta (ou fica) onde estava, e não entra agora */ lugar?: OndeEstava; /** as partes dele que tinham entrado noutro mês */ fora?: PartesDeFora; /** a linha que muda: a do item, ou a do mês em que começa a valer */ alvo?: number | string; /** as linhas que a gravação mexeu */ linhas?: (number | string)[]; /** da conta: a compra de onde saiu o que passou para outro mês */ mexeu?: string[]; /** da conta: o dia em que ela pagou */ pagoEm?: string; /** da conta: o valor é o dela inteira, e não o que saiu agora */ inteiro?: true; /** da conta: as linhas que disseram o valor e o pagamento */ ditas?: Mudanca[]; /** a fatura seguinte, com o que passou desta: ela não citou */ sobrou?: true; /** as contas do valor, como vieram */ contas?: string[]; /** o dia novo, como veio ("30", "+2"): os que mudaram para o mesmo dia, de uma vez */ quando?: string; vale: Mudanca["vale"]; desde: string }
/** O que ela escreveu: é com isto que se confere se o número, a data e o nome saíram dela. */
export interface Dito { f: string; perto: string; numeros: number[]; /** os das mensagens de antes, com o que cada uma dizia */ antes: { f: string; numeros: number[] }[]; datas: string[] }
export interface Opcao { titulo: string; texto: string; plano: Plano; /** responde tudo: ela já leu o que vai ficar */ certa?: boolean }
export interface Duvida { texto: string; opcoes?: Opcao[]; /** pergunta de novo, ainda que ela já tenha lido: a frase de agora não disse que sim */ insiste?: true; /** o que o botão de deixar diz, e a resposta dele */ deixa?: { titulo: string; reply: string }; /** o que quem leu entendeu ao contrário ("ainda não paguei", lido como paga): não se mostra como entendido */ avesso?: { m: Mudanca; x: ItemDela }[] }
export interface Leitura { /** o plano que está sendo lido */ plano?: Plano; /** a deste mês já está paga, e o app já perguntou se muda da próxima em diante */ daProxima?: string[]; hoje: string; itens: ItemDela[]; dito: Dito; duvidas: Duvida[]; /** os de outro mês já foram confirmados */ todos?: boolean; /** "tudo pro dia 30": os que são de outro mês esperam a resposta dela */ outroMes?: Novo[]; /** o mesmo de todo mês, citado em dois meses para a mesma mudança: vale o primeiro */ juntos?: { m: Mudanca; codigo: string }[]; /** o que já está como ela disse: não é mudança nem erro */ jaAssim: { item: ItemDela; como: "" | "já caiu" | "ainda falta receber" | "já está paga" | "ainda está em aberto" }[]; /** as contas, mês a mês (sem elas, só se confere a forma) */ contas?: LinhaDeConta[]; /** a conta foi para outro mês, "no começo dele": falta o dia */ semDia?: Novo[]; /** ela falou de quem deve a ela, e veio junto o que é dela (o salário, o trabalho): fica como está */ naoDeve: ItemDela[]; /** como este item era antes das últimas mudanças: voltar a isso não precisa ter sido dito */ eram?: (x: ItemDela) => ItemDela[]; /** o que ela precisa saber, além do que mudou */ notas?: string[]; /** o que ela escreveu, e o que já respondeu da parte que tinha caído */ pedido?: Pick<PedidoDePlano, "texto" | "parte" | "juntou"> & Partial<Pick<PedidoDePlano, "conversa">>; /** os que esperam essa resposta */ naDuvida?: ItemDela[]; /** o valor desta conta muda de um mês para o outro (a luz, a água), ou é sempre o mesmo? E ela já foi paga por este valor num dos últimos meses? */ preco?: (x: ItemDela, v: number) => { varia: boolean; fixa: boolean; jaFoi: boolean } }

const CONTAGEM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30 };
/** "Cinquentão", "vintinho", "quinhentinhos": o número por trás do jeito de falar. */
const DO_JEITO = /\b(vint|trint|quarent|cinquent|sessent|setent|oitent|novent|duzent|trezent|quatrocent|quinhent|seiscent|setecent|oitocent|novecent)(?:inh[oa]s?|ao|oes|ona)\b/g;
const semOJeito = (t: string) => fold(t).replace(/\b(?:cenzinho|centao|cemzao)\b/g, "cem").replace(DO_JEITO, (_, n: string) => `${n}${n === "vint" ? "e" : n.endsWith("cent") || /^(?:duzent|trezent|quinhent)$/.test(n) ? "os" : "a"}`);
/** "89 e 90", "228 reais e 50 centavos", "59 90": o valor com os centavos, dito em dois números. */
const CENTAVOS = /(?<![\d.,])(?=((?:\d{1,3}(?:\.\d{3})+|\d+)))\1(?: reais| real| conto)?(?: e| com|,)? (\d{2})(?![\d.,]*\d)/g;
export function oQueDisse(texto: string, conversa: string[], hoje: string): Dito {
  const falado = numerosFalados(semOJeito(texto)), f = fold(falado).replace(/\s+/g, " ").trim(), perto = conversa.map((x) => fold(numerosFalados(semOJeito(x)))).join(" \n ");
  const datas = datasSemNumero(texto, hoje);
  if (/\bontem\b/.test(f)) datas.push(addDays(hoje, /\bantes? de ontem\b|\banteontem\b/.test(f) ? -2 : -1));
  // ("18 mil e 200" é um número só)
  const numeros = (t: string, fala: string) => [...numerosDitos([t, fala]), ...[...fala.matchAll(/(\d+) mil(?: e)? (\d{1,3})\b/g)].map((m) => Number(m[1]) * 1000 + Number(m[2])), ...fala.split(/[^a-z]+/).flatMap((p) => CONTAGEM[p] ?? []), ...[...fala.matchAll(/\d+/g)].map((m) => Number(m[0])), ...[...fala.matchAll(CENTAVOS)].map((m) => r2(Number(m[1].replace(/\./g, "")) + Number(m[2]) / 100))];
  return { f, perto, datas, numeros: [...numerosDitos([falado]), ...numeros(texto, f)], antes: conversa.map((x) => { const fala = fold(numerosFalados(semOJeito(x))); return { f: fala, numeros: numeros(x, fala) }; }) };
}
const igual = (n: number) => (x: number) => Math.abs(x - n) < 0.005;
/** O número está no que ela disse agora, ou numa mensagem de antes que falava disto ("gastei 123 no mercado" não é o valor da comissão). */
export const foiDito = (n: number, d: Dito, x?: ItemDela) => d.numeros.some(igual(n)) || d.antes.some((a) => {
  const ditas = tokens(a.f).filter((p) => !/^\d/.test(p));
  return x && a.numeros.some(igual(n)) && (!ditas.length || tokens(x.nome).some((p) => ditas.some((q) => casa(q, p))));
});
export const mesDele = (k: string) => monthName(k).toLowerCase();
const iso = (mes: string, dia: number) => `${mes}-${String(dia).padStart(2, "0")}`;
const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
/** "Segunda", "ontem", "mês que vem", "janeiro", "dia 20": a data que o cérebro escreveu saiu do que ela disse? */
function dataDita(mes: string, dia: number | null, x: ItemDela, l: Leitura): boolean {
  const { f, perto, datas } = l.dito, tudo = `${f} ${perto}`, atual = monthKeyOf(l.hoje), oMesmoDia = dia === x.dia || (dia != null && x.dia != null && mes !== x.mes && dia === noMesCurto(x.dia, mes));
  if (dia != null && datas.includes(iso(mes, dia))) return true;
  // "uma semana a mais", "atrasou três dias", "empurra um mês": o passo, a partir da data que já estava
  if (dia != null && x.mes && x.dia != null) {
    const dias = Math.round(Math.abs(Date.parse(iso(mes, dia)) - Date.parse(iso(x.mes, x.dia))) / 86400_000), meses = Math.abs(distancia(x.mes, mes)), quantos = (n: number, um: RegExp, mais: RegExp) => (n === 1 ? um.test(f) : mais.test(f) && foiDito(n, l.dito, x));
    // "cai no Natal, passa pra segunda depois": o dia da semana que ela disse, logo depois do dia que estava
    if (ehConta(x) && dias && dias <= 7 && iso(mes, dia) > iso(x.mes, x.dia) && new RegExp(`\\b${SEMANA[weekday(iso(mes, dia))]}\\b`).test(f)) return true;
    if (dias && ((/\bdias?\b/.test(f) && foiDito(dias, l.dito, x)) || (dias % 7 === 0 && quantos(dias / 7, /\bsemana\b/, /\bsemanas\b/)) || (/\bquinzena\b/.test(f) && dias === 15) || (oMesmoDia && quantos(meses, /\bmes\b/, /\bmeses\b/)))) return true;
  }
  // "junto com a da internet": o dia é o de outra coisa dela, que ela citou
  const deOutro = l.itens.some((o) => o !== x && o.dia === dia && o.mes === mes && tokens(o.nome).some((t) => tokens(tudo).includes(t)));
  if (dia != null && !oMesmoDia && !foiDito(dia, l.dito, x) && !deOutro) return false;
  const proximo = dia != null && mes === (dia >= parseISO(l.hoje).d ? atual : addMonths(atual, 1));
  return mes === x.mes || deOutro || proximo || falouDoMes(mes, tudo, atual);
}
/** "Entrou antes", "pagaram adiantado": o de um mês que ainda não chegou já caiu mesmo. */
const ADIANTOU = /\b(?:entrou|entraram|caiu|cairam|recebi|pagou|pagaram|mandou|mandaram|depositou|depositaram|veio|vieram)(?: \w+){0,2} (?:antes|mais cedo|adiantad[oa]s?|antecipad[oa]s?)\b|\b(?:adiantou|adiantaram|antecipou|anteciparam)\b/;
/** "Paguei adiantado 3 meses do carro", e são três: ela já disse que os da frente estão pagos. */
const adiantou = (x: ItemDela, novos: Novo[], l: Leitura) => { const dela = novos.filter((n) => ehConta(n.item) && n.item.id === x.id && n.feito === "caiu").length; return dela > 1 && /\b(?:adiant\w+|antecip\w+)\b/.test(l.dito.f) && /\b(?:meses|parcelas|prestacoes|vezes)\b/.test(l.dito.f) && foiDito(dela, l.dito); };
/** "Luz de dezembro", a que foi para janeiro: o nome já diz de qual é. */
const DE_UM_MES = / de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/;
/** "Janeiro", "9/1", "mês que vem", "virada do ano", "mês passado". */
function falouDoMes(mes: string, f: string, atual: string): boolean {
  const nome = fold(monthName(mes));
  return new RegExp(`\\b(?:${nome}|${nome.slice(0, 3)}|\\d{1,2}/0?${Number(mes.slice(5))})\\b`).test(f)
    || (mes === addMonths(atual, 1) && /\b(?:mes|ano) que vem\b|\b(?:proximo|outro) (?:mes|ano)\b|\bmes seguinte\b|\bvira\w* (?:o|do) (?:mes|ano)\b|\bano novo\b/.test(f)) || (mes === addMonths(atual, -1) && /\bmes passado\b/.test(f));
}

/** "2800", "-30", "-10%", "metade", "2x60", "180+200", "1/3": quem faz a conta é o app, com os números que ela disse. */
export function fazerConta(para: string, base: number, x: ItemDela, l: Leitura): number {
  const t = fold(para).replace(/r\$|reais|\s/g, "").replace(/−/g, "-"), citados: number[] = [];
  const cita = (y: string) => { const v = parseValor(y); if (v == null) throw new Recusa(`"${nomeLimpo(para)}" não é um valor que eu entenda`, true); citados.push(v); return v; };
  let v: number, m: RegExpMatchArray | null;
  if (t === "metade") v = base / 2;
  else if (t === "dobro") v = base * 2;
  else if (t === "triplo") v = base * 3;
  else if ((m = t.match(/^([+-])([\d.,]+)%$/))) v = base * (1 + ((m[1] === "-" ? -1 : 1) * cita(m[2])) / 100);
  else if ((m = t.match(/^([+-])([\d.,]+)$/))) v = base + (m[1] === "-" ? -1 : 1) * cita(m[2]);
  else if ((m = t.match(/^1\/(\d{1,2})$/)) && Number(m[1]) > 1) v = base / cita(m[1]);
  else if ((m = t.match(/^([\d.,]+)[x*]([\d.,]+)$/))) v = cita(m[1]) * cita(m[2]);
  // ("metade de 512")
  else if ((m = t.match(/^([\d.,]+)\/(\d{1,2})$/)) && Number(m[2]) > 1) v = cita(m[1]) / (m[2] === "2" && /\b(?:metade|mei[oa]|rach\w*|divid\w*)\b/.test(l.dito.f) ? 2 : cita(m[2]));
  else if (/^[\d.,]+(?:\+[\d.,]+)+$/.test(t)) v = t.split("+").reduce((s, y) => s + cita(y), 0);
  else v = cita(t);
  // (o valor que já é o dele não muda nada, e não precisa ter sido dito)
  if (Math.abs(v - base) > 0.004 && citados.some((y) => !foiDito(y, l.dito, x) && !(/\bdobro\b/.test(l.dito.f) && Math.abs(y - base * 2) < 0.011)) && !l.eram?.(x).some((o) => Math.abs(o.total - v) < 0.005)) l.duvidas.push({ texto: "O valor está certo?" });
  if (!(r2(v) > 0) || !valorCabe(v)) throw new Recusa("esse valor não dá");
  return r2(v);
}
const DATA = /^(20\d\d-(?:0[1-9]|1[0-2]))(?:-(\d{2}))?$/;
function porData(n: Novo, mes: string | undefined, dia: number | null | undefined) {
  if ((mes != null && n.mes != null && n.mes !== mes) || (dia != null && n.dia != null && n.dia !== dia)) throw new Recusa("são duas datas para a mesma coisa", true);
  if (mes != null) n.mes = mes;
  if (dia !== undefined && !(dia === null && n.dia != null)) n.dia = dia;
}
type Ler = (para: string, n: Novo, l: Leitura) => void;
/**
 * Quem deve sai da lista, ou passa a dever menos: o dinheiro saiu dela de verdade, e não volta para o saldo ("não vai pagar", "só vai
 * pagar 60", "deixa pra lá", ou só "tira"). Volta em um caso: ela diz que não emprestou, ou que anotou errado, e não diz que ele não paga.
 */
const NAO_EMPRESTOU = /\b(?:nao|nunca|so) (?:\w+ )?emprestei\b|\b(?:anot|lanc|coloqu|digit|registr|escrev)\w* (?:\w+ ){0,3}?(?:errad[oa]s?|engano|a mais|sem querer|duas vezes)\b|\bfoi (?:um )?engano\b|\b(?:repetid|duplicad)[oa]s?\b/, NAO_PAGA = /\bnao (?:\w+ ){0,3}?(?:pag|devolv)\w*\b/;
/** "Foram 60 que ele pegou", "emprestei 60": ela diz quanto emprestou, e é o valor novo. "Pegou 100 e só paga 60" não é isso. */
const EMPRESTOU = /\b(?:emprestei|pegou|levou|pediu) (?:\w+ ){0,3}?(?:r\$ ?)?(\d[\d.,]*)|(\d[\d.,]*)(?: reais| conto)? que (?:\w+ ){0,4}?(?:emprestei|pegou|levou|pediu)\b/g;
const nuncaSaiu = (l: Leitura, valor?: number) => !NAO_PAGA.test(l.dito.f) && (NAO_EMPRESTOU.test(l.dito.f) || (valor != null && [...l.dito.f.matchAll(EMPRESTOU)].some((m) => Math.abs((parseValor((m[1] ?? m[2]).replace(/[.,]+$/, "")) ?? 0) - valor) < 0.005)));
/** "+50", "-10%", "metade": parte do valor que já estava. */
const A_PARTIR_DE = /^\s*(?:[+−-]|(?:metade|dobro|triplo)\s*$|1\s*\/)/i;
/** A conta de quanto falta, na resposta à pergunta da parte, é do app: não precisa ter sido dita. */
const daConta = (n: Novo, l: Leitura): Leitura => (n.lugar ? { ...l, duvidas: [] } : l);
/** Duas linhas de valor são feitas na ordem ("agora é 900, mas descontam 50"). A mesma conta duas vezes, ou dois valores, pode ser só um dito duas vezes: pergunta. */
const lerValor: Ler = (para, n, l) => {
  const era = n.valor, conta = para.trim(), v = fazerConta(para, era ?? n.item.total, n.item, daConta(n, l)), relativo = A_PARTIR_DE.test(conta);
  if (era != null && Math.abs(v - era) > 0.004 && (!relativo || n.contas?.includes(conta))) l.duvidas.push({ texto: "O valor está certo?" });
  n.contas = [...(n.contas ?? []), conta];
  n.valor = v;
  if (nuncaSaiu(l, v)) n.engano = true;
};
const lerNome: Ler = (para, n, l) => {
  const nome = nomeLimpo(para).replace(/^\p{Ll}/u, (x) => x.toUpperCase());
  if (nome.length < 2) throw new Recusa("faltou o nome novo", true);
  const ditos = tokens(`${l.dito.f} ${l.dito.perto} ${n.item.nome}`);
  if (tokens(nome).some((t) => !ditos.includes(t))) l.duvidas.push({ texto: "O nome novo é esse?" });
  if (l.itens.some((o) => o.codigo !== n.item.codigo && o.mes === n.item.mes && fold(o.nome) === fold(nome))) l.duvidas.push({ texto: "Você já tem outro com esse nome no mesmo mês." });
  n.nome = nome;
};
const lerData: Ler = (para, n) => {
  const t = para.trim(), x = n.item, passo = t.match(/^[+-]\d{1,3}$/), data = t.match(DATA);
  if (passo) {
    if (!x.mes || x.dia == null) throw new Recusa(`*${x.nome}* não tem dia para eu contar a partir dele`);
    const d = addDays(iso(x.mes, x.dia), Number(t));
    porData(n, d.slice(0, 7), Number(d.slice(8)));
  } else if (data) porData(n, data[1], data[2] ? Number(data[2]) : undefined);
  else if (/^\d{1,2}$/.test(t)) porData(n, undefined, Number(t));
  else throw new Recusa(`"${nomeLimpo(para)}" não é uma data que eu entenda`, true);
};
const lerMes: Ler = (para, n, l) => {
  const t = para.trim(), x = n.item;
  if (!/^[+-]\d{1,2}$/.test(t)) return lerData(para, n, l);
  if (!x.mes) throw new Recusa(`*${x.nome}* não tem data para eu contar a partir dela`);
  const mes = addMonths(x.mes, Number(t));
  porData(n, mes, x.dia == null ? null : noMesCurto(x.dia, mes));
};
const lerFeito: Ler = (para, n, l) => {
  const t = fold(para).trim(), data = t.match(DATA);
  if (t === "nao") {
    // (de quem já tinha recebido uma parte: "o resto ainda não caiu" não desfaz o que caiu)
    const parte = temParte(n.item) ? aParteCaiu(l.pedido ?? { texto: l.dito.f }, n.item, l.itens) : null;
    if (n.item.total - n.item.falta <= 0.004 || parte === "caiu") { l.jaAssim.push({ item: n.item, como: "ainda falta receber" }); return; }
    n.feito = "voltou";
    if (parte === "pergunta") (l.naDuvida ??= []).push(n.item);
  } else if (t === "sim" || data?.[2]) {
    if (!n.item.falta) { l.jaAssim.push({ item: n.item, como: "já caiu" }); return; }
    n.feito = "caiu";
    if (data) { if (t > l.hoje) throw new Recusa("esse dia ainda não chegou"); porData(n, data[1], Number(data[2])); n.disseQuando = true; }
  } else throw new Recusa(`"${nomeLimpo(para)}" não diz se caiu`, true);
};
/** "Paguei", "paguei ontem", "não paguei não". */
const lerPago: Ler = (para, n, l) => {
  const t = fold(para).trim(), data = t.match(DATA);
  if (t === "nao") {
    if (n.item.total - n.item.falta <= 0.004) l.jaAssim.push({ item: n.item, como: "ainda está em aberto" });
    else n.feito = "voltou";
  } else if (t === "sim" || data?.[2]) {
    if (!n.item.falta) { l.jaAssim.push({ item: n.item, como: "já está paga" }); return; }
    n.feito = "caiu";
    if (!data) return;
    if (t > l.hoje) throw new Recusa("esse dia ainda não chegou");
    if (t !== l.hoje && !l.dito.datas.includes(t) && !foiDito(Number(data[2]), l.dito, n.item)) l.duvidas.push({ texto: "O dia é esse?" });
    n.pagoEm = t;
  } else throw new Recusa(`"${nomeLimpo(para)}" não diz se foi paga`, true);
};
/** "300 caiu; resto 2026-12-18": as partes, que somam `falta`. */
function partesDe(para: string, falta: number, x: ItemDela, l: Leitura): Parte[] {
  const lidas = para.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^(.+?)(?:\s+(caiu|hoje|20\d\d-\d{2}(?:-\d{2})?))?$/)!, d = m[2]?.match(DATA), caiu = m[2] === "caiu" || m[2] === "hoje";
    return { valor: /^(?:o )?resto$/.test(fold(m[1])) ? null : fazerConta(m[1].replace(/^(?:o )?resto\s+(?=\d)/i, ""), falta, x, l), caiu, ...(d ? { mes: d[1], dia: d[2] ? Number(d[2]) : null } : {}) };
  });
  if (!lidas.length || lidas.filter((p) => p.valor == null).length > 1) throw new Recusa("não entendi as partes", true);
  const soma = r2(lidas.reduce((s, p) => s + (p.valor ?? 0), 0));
  if (!lidas.some((p) => p.valor == null)) {
    // "me deu 300": o resto continua como estava. A sobra do arredondamento (100 em 3) fica na última
    if (lidas.every((p) => p.caiu) && soma < falta - 0.004) lidas.push({ valor: null, caiu: false });
    else if (Math.abs(soma - falta) <= 0.01 * lidas.length) { const u = lidas[lidas.length - 1]; u.valor = r2(u.valor! + falta - soma); }
  }
  const partes = lidas.map((p): Parte => ({ ...p, valor: p.valor ?? r2(falta - soma) }));
  if (Math.abs(r2(partes.reduce((s, p) => s + p.valor, 0)) - falta) > 0.004 || partes.some((p) => p.valor <= 0.004)) throw new Recusa(`de *${x.nome}* faltam ${money(falta)}, e as partes não dão esse valor`);
  if (partes.length < 2) throw new Recusa("faltou dizer as partes", true);
  return partes;
}
/** Uma parte já caiu, ou "1/3 dia 20, 1/3 dia 20 de janeiro…": é uma vez só, espalhada pelos meses. */
const JA_CAIU_PARTE = /\b(?:caiu|hoje)\s*(?:;|$)/, partesDeUmaVez = (para: string) => { const dias = [...para.matchAll(/20\d\d-\d{2}-(\d{2})/g)].map((m) => m[1]); return JA_CAIU_PARTE.test(para) || new Set(dias).size < dias.length; };
const lerPartes: Ler = (dito, n, l) => {
  // ("200 pago", do que ela tem a receber: é o que caiu)
  const para = dito.replace(/\bpag[oa]s?\b/gi, "caiu");
  const x = n.item, inteiro = n.valor ?? x.total, falta = n.feito === "voltou" ? inteiro : r2(inteiro - (x.total - x.falta)), caiu = JA_CAIU_PARTE.test(para), semDia = /\bresto\s*(?:;|$)/.test(fold(para));
  if (n.feito === "caiu") throw new Recusa(`*${x.nome}* caiu inteiro, ou só uma parte?`, true);
  if (x.fixo && caiu && semDia) n.vale = "so_este";
  if (adiante(n) && !caiu) { n.partes = partesDe(para, inteiro, x, l); return; }
  if (falta <= 0.004) throw new Recusa(`*${x.nome}* já ${ehConta(x) ? "está paga" : "caiu inteiro"}`);
  n.partes = partesDe(para, falta, x, daConta(n, l));
  if (semDia && caiu && !adiante(n) && semDiaCerto(l)) { n.vago = true; if (x.tipo === "G" && x.mes) n.partes = n.partes.map((p) => (p.caiu || p.mes ? p : { ...p, mes: x.mes!, dia: null })); }
  // "100 hoje e o resto dia 28, todo mês": este mês fica com o que caiu, e os outros com as mesmas partes, nos mesmos dias
  if (adiante(n)) { n.sempre = partesDe(para, inteiro, x, l).map((p) => ({ ...p, caiu: false, ...(p.caiu ? { dia: parseISO(l.hoje).d } : {}) })); n.vale = "so_este"; }
};
/** "O resto só semana que vem", "quando ela receber": ela disse que é depois, e não disse o dia. */
const semDiaCerto = (l: Leitura) => /\b(?:semana que vem|(?:proxima|outra) semana|mais (?:pra|para) frente|depois|quando|assim que|sem (?:data|dia|previsao)|nao sei (?:quando|o dia|que dia)|qualquer (?:dia|hora)|um dia desses|outro dia|(?:no |pro |para o )?(?:fim|final|comeco) do mes)\b/.test(l.dito.f) && !/\bdia \d/.test(l.dito.f);
const CORRIGE = /\b(?:nao|err\w+|engan\w+|confund\w+|na verdade|falt\w+|so foi|foi so)\b/;
/** Da conta, a parte é "400 pago; resto". Sem dizer que é todo mês, é só deste. */
const lerPartesDaConta: Ler = (para, n, l) => {
  if (n.item.semana) throw new Recusa(`*${n.item.nome}* é de toda semana, e isso eu ainda não mudo nela`);
  if (adiante(n)) throw new Recusa(`dividir *${n.item.nome}* em partes todo mês eu ainda não faço. Só neste mês, dá`);
  if (n.item.fixo) n.vale = "so_este";
  const x = n.item, assim = para.replace(/\bpag[oa]s?\b/gi, "caiu");
  // "300 não, 200. Faltam 10": ela já estava como paga, e foi só uma parte
  if (!x.falta && !n.feito && JA_CAIU_PARTE.test(assim)) { n.feito = "voltou"; if (!CORRIGE.test(l.dito.f)) l.duvidas.push({ texto: `*${x.nome}* já estava paga.` }); }
  // ("200 pago; resto 10": o valor dela é a soma)
  const [, pagou, resta] = assim.match(/^\s*([\d.,]+)\s+caiu\s*;\s*(?:o )?resto\s+([\d.,]+)(?=\s|;|$)/i) ?? [];
  if (pagou && n.feito !== "caiu") { const v = r2((n.feito === "voltou" ? 0 : x.total - x.falta) + fazerConta(pagou, 0, x, l) + fazerConta(resta, 0, x, l)); if (n.valor == null || Math.abs(n.valor - v) > 0.004) { if (n.valor != null) l.duvidas.push({ texto: "O valor está certo?" }); n.valor = v; } }
  const [, tudo] = assim.match(/^\s*(.+?)\s+caiu\s*;\s*(?:o )?resto\s*;?\s*$/i) ?? [], falta = n.feito === "voltou" ? n.valor ?? x.total : r2((n.valor ?? x.total) - (x.total - x.falta));
  // a parte que era tudo que faltava fecha a conta
  if (tudo && x.falta && n.feito !== "caiu" && Math.abs(fazerConta(tudo, falta, x, l) - falta) < 0.005) { n.feito = "caiu"; return; }
  lerPartes(assim, n, l);
};
/** Ela disse que é para sair, ou que não vem mais? Sem isso o app pergunta antes de tirar. */
const TIROU = /\b(?:apag|tir[aeoi]|can[cs]el|devolv|vend[ei]|troqu|troc|desist|esquec|exclu|remov|delet|sumi|perd|acab|encerr|zer|risc|descart|quebr|falh|morr|larg|dispens|demit|cort[aeo])|\bpar(?:ei|ou|amos)\b|\bsa(?:i|iu|io|imos) d|\b(?:nao|ninguem|nunca) (?:\w+ ){0,5}mais\b|\bsome\b|\bja era\b|\bdeixa (?:pra|para) la\b|\bdeu (?:errado|ruim|pra tras|para tras)\b|\bnao (?:vai|vou|vem|quer|recebo|ganho|tenho|existe|tem|rolou|deu|vao|consegu\w+|fechou|precis[ao]|conta)\b/;
const CANCELOU = /\b(?:can[cs]el\w+|desist\w+|parei|sai d[aeo]|encerr\w+|tranquei|nao (?:\w+ ){1,3}mais)\b/;
const lerApagar: Ler = (_para, n, l) => {
  if (!TIROU.test(l.dito.f) && !(ehConta(n.item) && outroPagou(l.dito.f, l.itens, n.item))) l.duvidas.push({ texto: "É para tirar mesmo?" });
  n.apaga = true;
  if (nuncaSaiu(l)) n.engano = true;
};

// ───────── a tabela: o que cada tipo aceita, e quem grava ─────────

type Oque = Mudanca["campo"] | "dividir" | "apagar";
/** Marca que caiu (tudo, ou uma parte). `em`: era de um mês que passou, e entra neste dia (`era`: o número que esta parte já tinha). `id`: a linha em que entrou, quando não é a mesma. */
export type Receber = (d: Doc, i: IncomeView, valor: number | null, em?: string, era?: number) => { undo: UndoOp[]; id?: number };
/** O dinheiro que caiu: quem chama confere se o saldo que ela mandou já estava com ele, e para onde ela disse que vai. */
export interface CaiuAgora { id: number; valor: number; jaTinha: number; /** o dia que ela disse */ em?: string; era: Pick<IncomeView, "dia" | "tipo" | "month"> }
/** Marca a conta `ref` como paga: quem chama confere se o saldo que ela mandou já estava sem esse dinheiro. `dia`: o que ela disse. */
export type Marcar = (d: Doc, ref: string, dia: string | null, marca: () => UndoOp[]) => UndoOp[];
export interface Grava { hoje: string; receber: Receber; marcar: Marcar; caiu: CaiuAgora[] }
interface QuemGrava { aceita: Partial<Record<Oque, Ler>>; grava: (d: Doc, n: Novo, g: Grava) => UndoOp[] }
interface NaTabela extends QuemGrava {
  /** as linhas guardadas deste tipo */
  linhas: (d: Doc) => { id: number | string }[];
  /** o que pode ficar diferente na linha, conforme o que ela pediu */
  mexe: (n: Novo) => string[];
}
const mesmoNome = (a: string, b: string) => fold(a).trim() === fold(b).trim();
const adiante = (n: Novo) => n.item.fixo && n.vale === "daqui_em_diante";
/** Já caiu uma parte, e falta a outra. */
function comVista(d: Doc, i: Income): IncomeView {
  const ganho = i.ganhoManual ?? (i.tipo === "Comissão" && i.valorSistema != null ? r2(i.valorSistema * d.settings.taxaComissao) : 0), recebido = i.status === "Recebido" ? ganho : i.status === "Parcial" ? i.valorRecebido ?? 0 : 0;
  return { ...i, ganho, recebido, falta: r2(ganho - recebido) };
}

/** Entre os de um mês, o que é o mesmo: com dois do mesmo nome (o salário do dia 5 e o do dia 20), é o do mesmo dia. `so`: aqui só há um com esse nome. */
function oMesmo<T>(la: T[], x: { dia: number | null; valor: number }, de: (o: T) => { dia: number | null; valor: number }, so: boolean): T | undefined {
  const dia = (o: T) => de(o).dia === x.dia, valor = (o: T) => Math.abs(de(o).valor - x.valor) < 0.005;
  return la.find((o) => dia(o) && valor(o)) ?? la.find(dia) ?? la.find(valor) ?? (la.length === 1 && so ? la[0] : undefined);
}
/** O mesmo ganho de todo mês, em cada mês que já está montado (o que ela tirou dali em diante ainda é o mesmo nos meses que ficam). */
function daSerie(d: Doc, i: Income): Income[] {
  const la = d.incomes.filter((x) => x.id === i.id || (fixoDeTodoMes(i.acabou ? { ...x, acabou: undefined } : x) && mesmoNome(x.descricao, i.descricao))), de = (x: Income) => ({ dia: x.dia ?? null, valor: x.ganhoManual ?? 0 }), so = la.filter((x) => x.month === i.month).length === 1;
  return [...new Set(la.map((x) => x.month))].sort().flatMap((k) => (k === i.month ? i : oMesmo(la.filter((x) => x.month === k), de(i), de, so) ?? []));
}
/** Nos meses seguintes, o que ainda não caiu. */
const nosOutrosMeses = (d: Doc, i: Income, caidos = false): Income[] => daSerie(d, i).filter((x) => x.month > i.month && (caidos || x.status === "Pendente"));
/** A linha que muda: a dele, ou a do mês em que começa a valer. */
function alvoDe(d: Doc, n: Novo): number | string {
  if (ehConta(n.item)) return adiante(n) ? `rec:${n.item.id}:${n.desde}` : n.item.ref!;
  const i = n.item.tipo === "G" ? d.incomes.find((x) => x.id === n.item.id) : undefined, mes = adiante(n) ? n.desde : n.item.mes ?? "";
  if (!i || !n.item.fixo || mes <= i.month) return n.item.id;
  const la = nosOutrosMeses(d, i, true).find((x) => x.month === mes);
  if (!la) throw new Recusa(`não achei *${n.item.nome}* em ${mesDele(mes)}`);
  return la.id;
}
/** As mesmas partes, no mês em que o valor inteiro é outro. O que sobra do arredondamento fica na última. */
function naProporcao(partes: number[], inteiro: number): number[] {
  const soma = r2(partes.reduce((s, v) => s + v, 0)), v = partes.map((p) => r2((p / soma) * inteiro));
  return [...v.slice(0, -1), r2(inteiro - v.slice(0, -1).reduce((s, x) => s + x, 0))];
}
/** Dividir não muda para onde o dinheiro vai: o que era da viagem (e ainda não caiu) continua da viagem, em cada parte. */
function donoDasPartes(i: IncomeView, valores: number[]): (ComDono | undefined)[] {
  let resta = faltaComDono(i);
  return valores.map((v) => {
    const so = r2(Math.min(v, resta));
    resta = r2(resta - so);
    return so > 0.004 ? { para: i.dono!.para, separa: true as const, ...(so < v - 0.004 ? { so } : {}), ...(i.dono!.meta != null ? { meta: i.dono!.meta } : {}), ...(i.dono!.guardado != null ? { guardado: 0 } : {}) } : undefined;
  });
}

/** O dia dele já chegou? Antes disso, não ter caído é o esperado. */
const eraParaTerCaido = (i: Pick<Income, "month" | "dia">, hoje: string) => i.dia != null && iso(i.month, i.dia) <= hoje;
function gravarGanho(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const undo: UndoOp[] = [], linha = (id: number) => d.incomes.find((x) => x.id === id)!, vista = (id: number) => comVista(d, linha(id));
  const caiu = (valor: number | null, lugar = n.lugar) => {
    // o que caiu de um mês que passou entra neste. O que ela corrige de uma parte já recebida fica onde a parte estava
    const x = n.item, i = vista(id), em = valor == null ? undefined : lugar ? lugar.em : x.entraAgora && n.mes == null && n.feito !== "voltou" ? g.hoje : undefined, r = g.receber(d, i, valor, em, lugar?.id), outra = r.id != null && r.id !== id;
    undo.push(...r.undo);
    // de um mês que já acabou: marcar agora não diz que ela costuma marcar, em qualquer mês em que ele entre (receberDeAntes.ts)
    if (x.mes! < monthKeyOf(g.hoje) && i.marcou == null && linha(r.id ?? id).marcou) undo.push(...ops.updateIncome(d, r.id ?? id, { marcou: false }));
    g.caiu.push({ id: r.id ?? id, valor: valor ?? i.falta, jaTinha: outra ? 0 : i.recebido, era: { dia: x.dia, tipo: x.fixo ? "Fixo" : "Outro", month: x.mes! }, ...(n.disseQuando ? { em: iso(n.mes!, n.dia!) } : {}) });
  };
  let id = n.alvo as number;
  const noMes = linha(id)?.month, noDia = linha(id)?.dia ?? null, marca = d.aindaDevo?.[refDoGanho(id)];
  if (n.apaga) {
    if (adiante(n)) {
      // o que já caiu fica, o que faltava sai, e os meses que ainda vão nascer não copiam nenhum destes
      for (const x of daSerie(d, linha(id)).map((x) => comVista(d, x))) {
        const sai = x.month >= n.desde && x.falta > 0.004;
        undo.push(...(sai && x.recebido <= 0.004 ? ops.deleteIncome(d, x.id) : ops.updateIncome(d, x.id, { acabou: true, marcou: x.marcou, ...(sai ? { status: "Recebido", valorRecebido: null, ganhoManual: x.recebido } : {}) })));
      }
      return undo;
    }
    // o que já caiu fica: só o que faltava sai
    return pelaMetade(n.item) ? ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null, ganhoManual: vista(id).recebido }) : ops.deleteIncome(d, id);
  }
  const muda = (patch: Partial<Income>, segue: boolean) => {
    const iguais = segue ? nosOutrosMeses(d, linha(id)) : [];
    for (const x of [linha(id), ...iguais]) undo.push(...ops.updateIncome(d, x.id, patch));
  };
  const mudarData = (mes: string, dia: number | null) => {
    if (mes !== linha(id).month) {
      const era = linha(id), origem = era.movidoDe ?? era.month, moveu = ops.moverGanho(d, id, mes);
      undo.push(...moveu);
      id = moveu.find((u): u is { op: "deleteIncome"; id: number } => u.op === "deleteIncome")?.id ?? id;
      // com outro de mesmo nome lá, este leva o mês dele no nome
      if (d.incomes.some((x) => x.id !== id && x.month === mes && !x.auto && mesmoNome(x.descricao, linha(id).descricao))) muda({ descricao: `${linha(id).descricao} de ${mesDele(origem)}` }, false);
    }
    if ((linha(id).dia ?? null) !== dia) muda({ dia }, adiante(n));
  };
  // a parte que tinha entrado noutro mês volta para o ganho dela, e o resto é como se ela tivesse caído nele
  for (const f of n.fora?.partes ?? []) undo.push(...ops.deleteIncome(d, f.id), ...ops.updateIncome(d, id, { ganhoManual: r2(vista(id).ganho + f.era) }));
  if (n.feito === "voltou" && n.fora?.mudouPropria !== false) {
    // não caiu: o que ele tinha posto na meta (ou na reserva) sai de lá, e volta a esperar pelo dia em que cair
    const { dono } = linha(id), posto = postoNaMeta(d, dono), espera = dono?.separa ? { para: dono.para, separa: true as const, ...(dono.so != null ? { so: dono.so } : {}), ...(dono.meta != null ? { meta: dono.meta } : {}), ...(dono.guardado != null ? { guardado: 0 } : {}) } : undefined;
    muda({ status: "Pendente", valorRecebido: null, ...(dono ? { dono: espera } : {}) }, false);
    if (posto) undo.push(...ops.somarNaMeta(d, dono!.meta!, -posto));
  }
  if (n.feito === "voltou" && linha(id).status === "Pendente") {
    // era para ter caído e não caiu: não conta até cair, como quando ela diz "ainda não caiu" (receberDeAntes.ts). A data nova encerra isso
    if (eraParaTerCaido(linha(id), g.hoje)) { undo.push({ op: "setAindaDevo", value: d.aindaDevo }); d.aindaDevo = { ...d.aindaDevo, [refDoGanho(id)]: "" }; }
  }
  // (o plano já dividiu este mês em partes, com o que vale desde antes: para dividir de outro jeito, elas voltam a ser uma; e o nome
  // novo é o de todas)
  const parteDeAntes = () => (linha(id).descricao !== n.item.nome ? umaParte(linha(id).descricao) : null), junta = n.partes && parteDeAntes();
  // (só este mês é dividido de outro jeito: o nome novo vai também para as partes dos outros)
  if (junta && n.nome && !adiante(n)) for (const x of d.incomes.filter((y) => y.month === linha(id).month && !y.auto && umaParte(y.descricao)?.de === junta.de)) for (const y of nosOutrosMeses(d, x)) undo.push(...ops.updateIncome(d, y.id, { descricao: `${n.nome}${umaParte(y.descricao)?.qual ?? ""}` }));
  if (junta) for (const { month } of [linha(id), ...(adiante(n) ? nosOutrosMeses(d, linha(id)) : [])]) {
    const [a, ...outras] = d.incomes.filter((y) => y.month === month && !y.auto && umaParte(y.descricao)?.de === junta.de).sort((x, y) => Number(y.id === id) - Number(x.id === id));
    undo.push(...ops.updateIncome(d, a.id, { ganhoManual: r2([a, ...outras].reduce((v, y) => v + (y.ganhoManual ?? 0), 0)), descricao: junta.de }), ...outras.flatMap((y) => ops.deleteIncome(d, y.id)));
  }
  if (n.valor != null) muda({ ganhoManual: n.valor }, adiante(n));
  const parte = parteDeAntes();
  if (n.nome && parte) for (const x of d.incomes.filter((y) => y.month === linha(id).month && !y.auto && umaParte(y.descricao)?.de === parte.de)) for (const y of [x, ...nosOutrosMeses(d, x)]) undo.push(...ops.updateIncome(d, y.id, { descricao: `${n.nome}${umaParte(y.descricao)?.qual ?? ""}` }));
  else if (n.nome) muda({ descricao: n.nome }, n.item.fixo);
  if (n.mes != null || n.dia !== undefined) mudarData(n.mes ?? linha(id).month, n.dia === undefined ? linha(id).dia ?? null : n.dia);
  if (n.feito === "caiu") caiu(null);
  if (n.partes && adiante(n)) {
    // todo mês em partes: cada parte é um ganho de todo mês, em cada mês que já está montado (os que nascerem copiam)
    for (const i of [linha(id), ...nosOutrosMeses(d, linha(id))].map((x) => comVista(d, x))) {
      const valores = naProporcao(n.partes.map((p) => p.valor), i.ganho), donos = donoDasPartes(i, valores), { id: _id, ordem: _o, ganho: _g, recebido: _r, falta: _f, ...igual } = i;
      n.partes.forEach((p, k) => {
        const parte = { ganhoManual: valores[k], descricao: `${i.descricao} (${k + 1} de ${valores.length})`, dia: p.dia ?? null, ...(i.dono?.separa ? { dono: donos[k] } : {}) };
        undo.push(...(k ? ops.addIncome(d, { ...igual, ...parte }) : ops.updateIncome(d, i.id, parte)));
      });
    }
  } else if (n.partes) {
    const ja = r2(n.partes.filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), vem = n.partes.filter((p) => !p.caiu);
    if (n.fora) {
      if (n.fora.mudouPropria && n.fora.propria > 0.004) caiu(n.fora.propria);
      for (const f of n.fora.partes) if (f.valor > 0.004) caiu(f.valor, { id: f.id, em: f.em });
    } else if (ja) caiu(ja);
    const era = { ...linha(id) }, quando = (p: Parte) => ({ mes: p.mes ?? era.month, dia: p.mes ? p.dia ?? null : era.dia ?? null });
    if (vem.length === 1) mudarData(quando(vem[0]).mes, quando(vem[0]).dia);
    else if (vem.length > 1) {
      const eraVista = comVista(d, era), { recebido } = eraVista, donos = donoDasPartes(eraVista, vem.map((p) => p.valor)), nome = (k: number) => `${era.descricao} (${k + 1} de ${vem.length})`;
      // o que já caiu fica na linha dele; sem nada recebido, a linha é a da primeira parte
      if (recebido > 0.004) muda({ status: "Recebido", valorRecebido: null, ganhoManual: recebido }, false);
      vem.forEach((p, k) => {
        const q = quando(p);
        if (k === 0 && recebido <= 0.004) { muda({ ganhoManual: p.valor, descricao: nome(0), ...(era.dono?.separa ? { dono: donos[0] } : {}) }, false); mudarData(q.mes, q.dia); }
        else undo.push(...ops.addIncome(d, { month: q.mes, descricao: nome(k), tipo: era.tipo, valorSistema: null, ganhoManual: p.valor, status: "Pendente", valorRecebido: null, obs: null, dia: q.dia, movidoDe: era.month, ...(era.repasse ? { repasse: true } : {}), ...(donos[k] ? { dono: donos[k] } : {}) }));
      });
    }
    // o resto já estava anotado como "ainda não caiu": trocar o valor da parte não muda isso (a data nova, sim)
    const y = linha(id);
    if (marca != null && n.feito === "voltou" && id === n.alvo && y.status === "Parcial" && y.month === noMes && (y.dia ?? null) === noDia) { undo.push({ op: "setAindaDevo", value: d.aindaDevo }); d.aindaDevo = { ...d.aindaDevo, [refDoGanho(id)]: marca }; }
  }
  return undo;
}
function gravarDeve(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const antes = (d.emprestimos ?? []).map((x) => ({ ...x })), e = d.emprestimos!.find((x) => x.id === n.item.id)!;
  // não vai voltar: sai do que devem a ela, e o saldo continua sem esse dinheiro. Anotado por engano: nunca saiu
  if (n.apaga && !n.engano) perdoar(e, g.hoje);
  else if (n.apaga && pelaMetade(n.item)) { e.valor = e.devolvido; e.quitadoEm = g.hoje; }
  else if (n.apaga) d.emprestimos = d.emprestimos!.filter((x) => x !== e);
  if (n.feito === "voltou") { e.devolvido = 0; delete e.quitadoEm; }
  if (n.valor != null && !n.engano && n.valor < n.item.total) perdoar(e, g.hoje, n.valor);
  else if (n.valor != null) e.valor = n.valor;
  if (n.nome) e.pessoa = n.nome.slice(0, 40);
  const data = (x: Emprestimo, mes: string, dia: number | null | undefined) => { if (!dia) throw new Recusa(`que dia de ${mesDele(mes)} é o de *${n.item.nome}*?`); x.vence = iso(mes, dia); };
  if (n.mes != null || n.dia != null) data(e, n.mes ?? n.item.mes!, n.dia ?? n.item.dia);
  if (n.feito === "caiu") devolver(e, null, g.hoje);
  if (n.partes) {
    for (const p of n.partes.filter((x) => x.caiu)) devolver(e, p.valor, g.hoje);
    n.partes.filter((x) => !x.caiu).forEach((p, k, vem) => {
      let x = e;
      if (vem.length > 1 && k === 0) e.valor = r2(e.devolvido + p.valor);
      if (k > 0) { x = { id: proximoEmprestimo(d), pessoa: e.pessoa, valor: p.valor, data: e.data, devolvido: 0, ...mesmaSaida(d, e) }; d.emprestimos!.push(x); }
      if (p.mes) data(x, p.mes, p.dia);
      else if (k > 0) throw new Recusa(`que dia *${n.item.nome}* paga cada parte?`);
    });
  }
  return [{ op: "setEmprestimos", value: antes }];
}
/** A renda que varia não tem valor anotado: ou deixa de ser esperada por uns meses, ou acaba. O app nunca inventa quanto vem. */
function gravarFonte(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const undo: UndoOp[] = [{ op: "setFontes", value: [...d.fontes!] }], atual = monthKeyOf(g.hoje), f = d.fontes!.find((x) => x.id === n.item.id)!;
  if (n.apaga && n.vale !== "so_este") { d.fontes = d.fontes!.filter((x) => x.id !== f.id); return undo; }
  const pula: string[] = [];
  for (let k = atual; k < (n.mes ?? addMonths(atual, 1)); k = addMonths(k, 1)) pula.push(k);
  if (n.mes && f.previsto?.mes === atual) d.fontes = guardarPrevisto(d, { nome: f.nome, troca: f.id, valor: f.previsto.valor, mes: n.mes, dia: n.dia ?? null }, new Date().toISOString(), g.hoje).fontes;
  d.fontes = d.fontes!.map((x) => (x.id === f.id && !x.so ? { ...x, pula: [...new Set([...(x.pula ?? []), ...pula])] } : x));
  return undo;
}
const DATAS_DO_GANHO = ["month", "dia", "ordem", "movidoDe", "descricao"], PARTIDO = [...DATAS_DO_GANHO, "status", "valorRecebido", "ganhoManual", "obs", "dono"];
/** O que o app anota sozinho num ganho que mudou: se ela marca o que cai, se o dia foi adiado, e quando ela disse que caiu (repo.ts). */
const DO_APP = ["marcou", "adiou", "caiuEm"];
const DA_CONTA: QuemGrava = { aceita: { valor: lerValor, nome: lerNome, dia: lerData, mes: lerMes, feito: lerPago, dividir: lerPartesDaConta, apagar: lerApagar }, grava: gravarConta };
/** O gasto (P) e a dívida (D) entram aqui como linhas novas: as conferências, a pergunta e a resposta são as mesmas. */
const PODE: Record<Exclude<Tipo, "G" | "E" | "R">, QuemGrava> & Record<"G" | "E" | "R", NaTabela> = {
  // (o que ela já gastou muda em gastosPlano.ts, e nunca chega aqui)
  D: { aceita: {}, grava: () => [] },
  P: { aceita: {}, grava: () => [] },
  C: DA_CONTA, V: DA_CONTA, A: DA_CONTA,
  F: { aceita: { valor: lerValor, dia: lerData, mes: lerMes, feito: lerPago, dividir: lerPartesDaConta }, grava: gravarConta },
  G: {
    aceita: { valor: lerValor, nome: lerNome, dia: lerData, mes: lerMes, feito: lerFeito, dividir: lerPartes, apagar: lerApagar },
    grava: gravarGanho, linhas: (d) => d.incomes,
    mexe: (n) => [...(n.valor != null ? ["ganhoManual"] : []), ...(n.nome ? ["descricao"] : []), ...(n.mes != null || n.dia !== undefined ? (pelaMetade(n.item) ? PARTIDO : DATAS_DO_GANHO) : []), ...(n.feito ? ["status", "valorRecebido"] : []), ...(n.feito === "voltou" ? ["dono"] : []), ...(n.partes ? PARTIDO : []), ...(n.apaga ? ["acabou", ...(pelaMetade(n.item) ? ["status", "valorRecebido", "ganhoManual"] : [])] : []), ...DO_APP],
  },
  E: {
    aceita: { valor: lerValor, nome: lerNome, dia: lerData, mes: lerMes, feito: lerFeito, dividir: lerPartes, apagar: lerApagar },
    grava: gravarDeve, linhas: (d) => d.emprestimos ?? [],
    mexe: (n) => [...(n.valor != null || n.partes || n.apaga ? ["valor", "perdido", "quitadoEm"] : []), ...(n.nome ? ["pessoa"] : []), ...(n.mes != null || n.dia != null || n.partes ? ["vence"] : []), ...(n.feito || n.partes ? ["devolvido", "quitadoEm"] : [])],
  },
  R: { aceita: { mes: lerMes, apagar: lerApagar }, grava: gravarFonte, linhas: (d) => d.fontes ?? [], mexe: () => ["pula", "previsto", "em"] },
};

// ───────── onde cada linha do plano vale ─────────

/**
 * Uma linha do plano num item. O de todo mês tem um lugar para cada linha: só numa vez (a do mês `mes`), ou de `mes` em diante (`sempre`).
 * "Caiu hoje, e a partir de janeiro é 500" são duas mudanças, cada uma no mês dela.
 */
interface Pedido { m: Mudanca; oque: Oque; item: ItemDela; serie: string; mes: string; sempre: boolean; semVale?: true; soAgora?: true; /** "deu 180 as duas": o valor é o da soma */ aoTodo?: string; /** o valor que ela tem todo mês, e não o que saiu agora */ inteiro?: true }
interface Lugar { item: ItemDela; serie: string; mes: string; sempre: boolean; linhas: Pedido[] }
/** O mesmo de todo mês, na lista, em outro mês. */
const irmaEm = (x: ItemDela, mes: string, l: Leitura): ItemDela | undefined => {
  const la = l.itens.filter((o) => o.tipo === x.tipo && o.fixo && mesmoNome(o.nome, x.nome)), de = (o: ItemDela) => ({ dia: o.dia, valor: o.total });
  return oMesmo(la.filter((o) => o.mes === mes), de(x), de, la.filter((o) => o.mes === x.mes).length <= 1);
};
const primeiraDaSerie = (x: ItemDela, l: Leitura): string => (!x.fixo ? x : l.itens.filter((o) => o.fixo && o.tipo === x.tipo && o.mes! < x.mes!).sort((a, b) => a.mes!.localeCompare(b.mes!)).find((o) => irmaEm(o, x.mes!, l) === x) ?? x).codigo;
function pedidoEm(m: Mudanca, oque: Oque, item: ItemDela, l: Leitura): Pedido {
  const atual = monthKeyOf(l.hoje), serie = primeiraDaSerie(item, l), base = { m, oque, item, serie, mes: item.mes ?? "", sempre: false };
  if (!item.fixo) {
    // "a partir de janeiro", e isto só está anotado em dezembro: mudar o de dezembro seria outra coisa
    const la = item.tipo === "G" && DATA.test(m.desde) && m.desde.slice(0, 7) > (item.mes ?? "9") ? m.desde.slice(0, 7) : "";
    if (la && oque === "dia" && /^\d{1,2}$/.test(m.para.trim())) return { ...base, oque: "mes", m: { ...m, campo: "mes", para: iso(la, Number(m.para)) } };
    if (la && oque !== "mes" && oque !== "feito") throw new Recusa(`*${item.nome}* está anotado só em ${mesDele(item.mes!)}, e não todo mês: não tem o de ${mesDele(la)} para mudar`);
    return base;
  }
  // o que já caiu e o que muda de mês são de uma vez só: o de todo mês continua no dia dele
  const conta = ehConta(item), deUmaVez = oque === "feito" || oque === "mes" || (oque === "dividir" && (partesDeUmaVez(m.para) || (conta && /\bpag[oa]s?\b/i.test(m.para)))), para = m.para.trim().match(DATA)?.[1], dito = DATA.test(m.desde) ? m.desde.slice(0, 7) : "";
  // a conta que já foi paga: tirar é só deste mês, a não ser que ela tenha cancelado, que vale da próxima em diante. Não há o que perguntar
  const paga = conta && oque === "apagar" && !m.vale && !doMes(item, dito > base.mes ? dito : base.mes, l).falta, sempre = !deUmaVez && (m.vale === "daqui_em_diante" || (paga && CANCELOU.test(l.dito.f)));
  // ("a de janeiro só vem em fevereiro": a de janeiro. Quando `desde` é o mês para onde ela vai, quem muda é a que ela citou)
  const desde = oque !== "mes" || (para && dito < para) ? dito : "";
  const mes = [base.mes, desde, sempre ? atual : ""].sort().pop()!;
  return { ...base, mes, sempre, ...(!deUmaVez && !m.vale && oque !== "nome" && !(conta && oque === "dividir") && !paga ? { semVale: true as const } : {}) };
}
/** O dia novo ainda não passou neste mês? ("dia 5", dito no dia 12, é outra conversa: o app pergunta) */
function aindaVem(p: Pedido, l: Leitura): boolean {
  const t = p.m.para.trim(), x = doMes(p.item, p.mes, l), dia = Number(t.match(/^(?:20\d\d-\d\d-)?(\d{1,2})$/)?.[1]);
  return (dia ? iso(p.mes, dia) : /^[+-]\d/.test(t) && x.dia ? addDays(iso(p.mes, x.dia), Number(t)) : "") >= l.hoje;
}
export const TODO_MES = "todo mês";
/** Ela disse que é sempre assim: sem o cérebro dizer o mesmo, o app pergunta em vez de mudar só neste mês. */
const DITO_SEMPRE = /\btodo(?:s os)? mes(?:es)?\b|\bcada mes\b|\bmensa(?:l|is|lmente)\b|\bsempre\b|\bem diante\b|\ba ?partir d[aeo]s?\b|\b(?:daqui|de agora) (?:pra|para) (?:a )?frente\b/;
/** As linhas do plano, cada uma no lugar dela, sem dois lugares no mesmo mês. */
function lugares(pedidos: Pedido[], plano: Plano, l: Leitura): Lugar[] {
  const out: Lugar[] = [], soDias = (t: string) => fold(t).replace(/20\d\d-\d\d-/g, "").trim();
  for (const serie of new Set(pedidos.map((p) => p.serie))) {
    const todas = pedidos.filter((p) => p.serie === serie), novo = (item: ItemDela, mes: string, sempre: boolean, linhas: Pedido[]): Lugar => { const x = { item, serie, mes, sempre, linhas }; out.push(x); return x; };
    if (!todas[0].item.fixo) { novo(todas[0].item, todas[0].mes, false, todas); continue; }
    // a mesma mudança, citada na linha de dezembro e na de janeiro, é uma só
    const seguem = (p: Pedido) => p.sempre || p.semVale || p.oque === "nome", antesDe = (p: Pedido) => todas.filter((q) => q !== p && seguem(q) && q.oque === p.oque && q.sempre === p.sempre && q.mes < p.mes).sort((a, b) => a.mes.localeCompare(b.mes)).pop(), repete = (p: Pedido) => { const q = seguem(p) && p.mes === p.item.mes ? antesDe(p) : undefined; return q !== undefined && soDias(q.m.para) === soDias(p.m.para); };
    (l.juntos ??= []).push(...todas.filter(repete).map((p) => ({ m: p.m, codigo: p.item.codigo })));
    const deles = todas.filter((p) => !repete(p)), relativo = (p: Pedido) => p.oque === "valor" && A_PARTIR_DE.test(p.m.para), vaziaDe = (p: Pedido) => { const x = doMes(p.item, p.mes, l), nada = x.total - x.falta <= 0.004; return p.oque === "feito" && (/^nao$/i.test(fold(p.m.para).trim()) ? nada : !x.falta); };
    // "paguei a luz, veio 180": o valor é o do que ela pagou
    for (const p of deles) if (p.semVale && p.oque === "valor" && ehConta(p.item) && deles.some((q) => q.oque === "feito" && q.mes === p.mes)) delete p.semVale;
    // "a luz veio 214", "a faxina passa pro dia 20", sem dizer até quando: é só o deste mês, na hora, e o app oferece todo mês. Pergunta se
    // ela falou de todos, se o deste mês já foi pago ou já caiu, ou se vem junto outra coisa que depende da mesma resposta (outro mês, dividir)
    // ("a partir de fevereiro", e o cérebro só escreveu fevereiro: é dali em diante)
    for (const p of deles) if (p.semVale && p.m.desde && comecosDitos(l.dito.f, monthKeyOf(l.hoje)).includes(p.m.desde.slice(0, 7)) && p.mes === p.m.desde.slice(0, 7)) { delete p.semVale; p.sempre = true; }
    const aberta = (p: Pedido) => doMes(p.item, p.mes, l).falta > 0, esperam = deles.filter((p) => p.semVale);
    if (!DITO_SEMPRE.test(l.dito.f) && deles.every((q) => q.semVale || q.oque === "nome" || (!q.sempre && q.mes === esperam[0]?.mes && ["feito", "valor", "dia"].includes(q.oque))) && esperam.every((p) => (p.oque === "valor" && pedidos.every((q) => q.m !== p.m || aberta(q))) || (p.oque === "dia" && aberta(p) && aindaVem(p, l)))) for (const p of esperam) { delete p.semVale; p.soAgora = true; }
    // o dia novo da conta que já foi paga só pode ser o das próximas, e o app confirma
    // ("dia 28 só em dezembro", com a de dezembro paga: também, e o valor dito junto espera a mesma resposta)
    for (const p of deles) if ((p.semVale || (p.m.vale === "so_este" && !p.sempre)) && p.oque === "dia" && ehConta(p.item) && !aberta(p) && !deles.some((q) => q.oque === "feito" && q.mes === p.mes)) {
      const juntas = deles.filter((q) => q === p || (!p.semVale && q.oque === "valor" && q.m.vale === "so_este" && q.mes === p.mes));
      delete p.semVale;
      // (no meio de outras que ainda faltam pagar, ela fica como está)
      if (pedidos.some((q) => q.m === p.m && q.item !== p.item && doMes(q.item, q.mes, l).falta)) continue;
      // (a data inteira era a deste mês: dali em diante vale o dia)
      const proxima = trocar(plano, (m) => (juntas.some((q) => q.m === m) ? { ...m, vale: "daqui_em_diante", para: m.campo === "dia" ? m.para.trim().match(DATA)?.[2]?.replace(/^0/, "") ?? m.para : m.para } : m));
      for (const q of juntas) { q.m = proxima.mudancas[plano.mudancas.indexOf(q.m)]; q.sempre = true; }
      (l.daProxima ??= []).push(p.serie);
      l.duvidas.push({ texto: `A de ${mesDele(p.mes)} já está paga. Mudo de ${mesDele(addMonths(p.mes, 1))} em diante?`, opcoes: [{ titulo: cortar(`Sim, de ${mesDele(addMonths(p.mes, 1))}`, 20), texto: TODO_MES, plano: proxima }] });
    }
    for (const p of deles.filter((x) => x.semVale)) {
      // "veio 350, e a partir de janeiro é 500": se um é dali em diante, o outro é só deste mês
      const outro = deles.find((q) => q !== p && q.oque === p.oque && !q.semVale);
      if (outro) { if (relativo(p)) Object.assign(p, { sempre: outro.sempre, mes: outro.mes }); delete p.semVale; }
      // dividir o que já caiu inteiro é do que vem em diante
      else if (p.oque === "dividir" && !doMes(p.item, p.mes, l).falta) { l.duvidas.push({ texto: "É assim todo mês?" }); p.sempre = true; delete p.semVale; }
    }
    const vezes = new Map<string, Lugar>(), sempres = new Map<string, Lugar>(), poe = (onde: Map<string, Lugar>, p: Pedido, mes: string, sempre: boolean) => { const x = onde.get(mes) ?? novo(p.item, mes, sempre, []); onde.set(mes, x); return x; };
    for (const p of deles) if (p.oque !== "nome") { if (vaziaDe(p)) novo(p.item, p.mes, false, [p]); else poe(p.sempre ? sempres : vezes, p, p.mes, p.sempre).linhas.push(p); }
    // de dezembro em diante, com uma mudança só do de dezembro (ou com ele já recebido): o de dezembro leva o que é dele, e o resto começa em janeiro
    for (let mes = [...sempres.keys()].sort()[0]; mes; mes = [...sempres.keys()].filter((k) => k > mes).sort()[0]) {
      const s = sempres.get(mes)!, v = vezes.get(mes), tem = (...q: Oque[]) => Boolean(v?.linhas.some((p) => q.includes(p.oque))), aqui = doMes(s.item, mes, l), agora = Boolean(v?.linhas.some((p) => p.oque === "feito" && !/^nao$/i.test(fold(p.m.para).trim()))), caiu = (aqui.total > 0.004 && !aqui.falta) || agora;
      if (!v && !caiu) continue;
      const depois = addMonths(mes, 1), la = sempres.get(depois), outroLa = Boolean(la?.linhas.some((p) => p.oque === "apagar" || (p.oque === "valor" && !relativo(p))));
      // (a conta deste mês que já estava paga fica como foi paga: o valor novo é da próxima em diante)
      const valor = (ehConta(s.item) && caiu && !agora) || tem("apagar") || v?.linhas.some((p) => p.oque === "valor" && !relativo(p)) ? [] : s.linhas.filter((p) => p.oque === "valor");
      // ("agora é 350, e a partir de janeiro 500": os 350 são os deste mês, e não há o que perguntar)
      if (caiu && valor.length && !outroLa) comQuantoCaiu(aqui, mes, valor.map((p) => p.m), plano, l);
      // ("paguei 90 da luz, e agora ela é todo dia 18": o que falta deste mês também)
      const comData = Boolean(v?.linhas.some((p) => p.oque === "dividir" && (!ehConta(p.item) || /20\d\d-\d\d/.test(p.m.para))));
      const leva = [...(!caiu || outroLa || valor.some((p) => DATA.test(p.m.desde) && p.m.desde.slice(0, 7) <= mes) ? valor : []), ...(caiu || tem("apagar", "mes", "dia") || comData ? [] : s.linhas.filter((p) => p.oque === "dia" || p.oque === "dividir"))];
      // (as partes de todo mês, escritas com as datas de janeiro, são neste os mesmos dias)
      const doMesMesmo = (p: Pedido) => (p.oque !== "dividir" ? p.m.para : p.m.para.replace(/20\d\d-\d\d-(\d\d)/g, (_, dia: string) => iso(mes, noMesCurto(Number(dia), mes))));
      if (leva.length) { const x = v ?? poe(vezes, leva[0], mes, false); x.linhas = [...leva.map((p) => ({ ...p, sempre: false, inteiro: true as const, m: { ...p.m, vale: "so_este" as const, para: doMesMesmo(p) } })), ...x.linhas].sort((a, b) => Number(a.oque === "dividir") - Number(b.oque === "dividir")); }
      if (!caiu && !tem("mes", "apagar") && s.linhas.some((p) => p.oque === "apagar")) l.duvidas.push({ texto: `O que falta de ${mesDele(mes)} ainda vem?` });
      sempres.delete(mes);
      if (la) {
        // o que já foi para o deste mês, e a partir do outro é diferente, não segue
        const data = (p: Pedido) => p.oque === "dia" || p.oque === "dividir", troca = (p: Pedido) => la.linhas.some((q) => q.oque === "apagar" || (q.oque === p.oque && !relativo(q)) || (data(q) && data(p)));
        la.linhas = [...s.linhas.filter((p) => !leva.includes(p) || !troca(p)), ...la.linhas]; out.splice(out.indexOf(s), 1);
      } else if (ehConta(s.item) && l.contas && !l.contas.some((o) => o.rec === s.item.id && o.mes === depois)) {
        // era a última parcela: o que ela disse já ficou nesta
        const perde = tem("apagar") ? [] : s.linhas.filter((p) => p.mes === mes && !leva.includes(p) && !v?.linhas.some((q) => q.oque === p.oque || (p.oque === "dia" && ["mes", "dividir"].includes(q.oque)))).filter((p) => p.oque !== "apagar");
        if (perde.length && l.contas.some((o) => o.rec === s.item.id && o.como === "todo ano")) throw new Recusa(`*${s.item.nome}* é uma vez por ano, e a deste ano já está paga. A do ano que vem eu ainda não mudo por aqui`);
        if (perde.length) throw new Recusa(`a de ${mesDele(mes)} é a última de *${s.item.nome}*, e depois dela não tem outra para mudar`);
        out.splice(out.indexOf(s), 1);
      } else { s.mes = depois; sempres.set(depois, s); }
    }
    // o nome é o mesmo em todos os meses, a partir do primeiro que ela citou; com dois nomes, em cada mês vale o último
    for (const p of deles.filter((x) => x.oque === "nome").reverse().sort((a, b) => b.mes.localeCompare(a.mes))) {
      const x = [...vezes.values(), ...sempres.values()].filter((y) => y.mes === p.mes)[0] ?? poe(vezes, p, p.mes, false);
      for (const y of new Set([x, ...[...sempres.values()].filter((z) => z.mes > p.mes && z.linhas.some((q) => q.oque === "dividir"))])) y.linhas = [p, ...y.linhas];
    }
  }
  return out;
}

/** As conferências 1 a 3: o item é o da lista, o tipo aceita, e o número, a data e o nome saíram do que ela disse. */
function lerPlano(plano: Plano, l: Leitura): Novo[] {
  const pedidos: Pedido[] = [], pediu = new Map<string, string[]>(), atual = monthKeyOf(l.hoje);
  l.plano = plano;
  // o valor antes das partes: "agora são 600, metade hoje"
  for (const m of [...plano.mudancas].sort((a, b) => Number(a.faz === "dividir") - Number(b.faz === "dividir"))) {
    if (!m.itens.length) throw new Recusa("faltou dizer em qual mexer", true);
    const naLinha = new Set<string>(), aoTodo = m.campo === "valor" && m.itens.length > 1 ? m.para.match(/^(.+?) (?:ao todo|no total)$/i)?.[1] : undefined;
    for (const dito of m.itens) {
      const item = acharItem(dito, l.itens);
      if (!item) throw new Recusa(`não achei "${nomeLimpo(dito.replace(/^\s*[A-Z]\s?\d+\s*/, "")) || "isso"}" ${/^\s*[CVAF]/.test(dito) ? "nas suas contas" : "no que você tem a receber"}`, true);
      const oque: Oque = m.faz === "mudar" ? m.campo : m.faz;
      if (oque === "") throw new Recusa("faltou dizer o que muda", true);
      if (naLinha.has(item.codigo)) continue;
      naLinha.add(item.codigo);
      if (item.tipo === "F" && oque === "apagar") throw new Recusa(`a *${item.nome}* é feita das suas compras, e tirar ela do mês eu ainda não sei`);
      if (!PODE[item.tipo].aceita[oque]) throw new Recusa(item.tipo === "R" ? `*${item.nome}* varia e não tem valor nem dia certo anotado, então isso eu não mudo` : `isso eu ainda não mudo em *${item.nome}*`);
      // ("dia 20" e "mes 2026-12-20" são o mesmo pedido, escrito de dois jeitos)
      pediu.set(item.codigo, [...(pediu.get(item.codigo) ?? []), oque === "dia" || oque === "mes" ? `data ${(m.para.trim().match(DATA)?.[2] ?? m.para.trim()).replace(/^0/, "")}` : `${oque} ${m.para.trim()}`]);
      // "deu 180 as duas": a primeira leva a diferença
      if (!aoTodo || naLinha.size === 1) pedidos.push({ ...pedidoEm(m, oque, item, l), ...(aoTodo ? { aoTodo } : {}) });
    }
  }
  let novos: Novo[] = [];
  // primeiro o que vale dali em diante: é sobre ele que se conta o que muda só numa vez
  for (const x of lugares(pedidos, plano, l).sort((a, b) => Number(b.sempre) - Number(a.sempre) || (a.sempre ? a.mes.localeCompare(b.mes) : 0))) {
    const doJeito = x.sempre || x.item.fixo ? doMes(x.item, x.mes, l) : x.item, daqui = novos.filter((n) => n.serie === x.serie && adiante(n) && n.desde <= x.mes), base = daqui.filter((n) => n.valor != null).pop(), outroDia = daqui.filter((n) => n.dia != null).pop();
    const la = outroDia && doJeito.mes ? { ...doJeito, dia: noMesCurto(outroDia.dia!, doJeito.mes) } : doJeito, caiu = r2(la.total - la.falta);
    const vales = [...new Set(x.linhas.map((p) => p.m.vale).filter(Boolean))], n: Novo = { item: base ? { ...la, total: base.valor!, falta: r2(Math.max(0, base.valor! - caiu)) } : la, vale: x.sempre ? "daqui_em_diante" : x.item.fixo ? (vales.includes("so_este") || x.linhas.some((p) => !p.semVale && !["feito", "mes", "nome", "dividir"].includes(p.oque)) ? "so_este" : "") : vales[0] ?? "", desde: x.mes, serie: x.serie };
    if (!x.item.fixo && vales.length > 1) throw new Recusa("é só neste mês ou em todos?", true);
    const semVale = x.linhas.filter((p) => p.semVale).map((p) => p.m);
    if (semVale.length) { n.semVale = semVale; n.vale = ""; }
    if (x.linhas.some((p) => p.soAgora)) n.soAgora = x.linhas.filter((p) => p.soAgora).map((p) => p.oque);
    for (const { m, oque, aoTodo, inteiro } of x.linhas) {
      if ((inteiro || m.inteira) && oque === "valor") n.inteiro = true;
      if (m.inteira) l.dito.numeros.push(Number(m.para.replace(",", ".")));
      if (oque === "valor" || oque === "feito") (n.ditas ??= []).push(m);
      // "100 hoje e o resto dia 28, todo mês": quem lê as partes sabe que os outros meses são assim também
      if (oque === "dividir" && x.item.fixo && !ehConta(x.item) && !x.sempre && JA_CAIU_PARTE.test(m.para)) n.vale = m.vale;
      if (m.lugar) n.lugar = m.lugar;
      if (m.ate && m.ate !== "nao") n.ate = m.ate;
      if (m.volta != null) { n.volta = m.volta; if (m.volta) l.dito.numeros.push(Number(m.para)); }
      if (aoTodo) valorAoTodo(aoTodo, m.itens, n, l); else PODE[x.item.tipo].aceita[oque]!(m.para, n, l);
      const dia = oque === "dia" ? m.para.trim() : oque === "mes" ? m.para.trim().match(DATA)?.[2] : undefined;
      if (dia) n.quando = dia.replace(/^0/, "");
    }
    novos.push(n);
  }
  novos = soQuemDeve(novos, pediu, l);
  if (!l.todos) { const fora = deOutroMes(novos, l); l.outroMes = fora; novos = novos.filter((n) => !fora.includes(n)); }
  for (const n of [...novos]) if (ehConta(n.item)) { const outra = prepararConta(n, l); if (outra) novos.push(outra); }
  for (const n of novos) {
    // "não, é todo mês", depois de "só em janeiro": o de janeiro já está assim, e os que vêm ainda não
    if (adiante(n) && semMudanca(n)) comecaNoDiferente(n, l);
    const x = n.item, conta = ehConta(x), mesDaLinha = x.mes ?? atual, jaCaiu = n.feito === "voltou" && conta ? 0 : r2(x.total - x.falta);
    // já está como ela disse (e o dia ainda não passou): não é mudança, e não derruba as outras nem faz perguntar
    if (semMudanca(n) && (!x.falta || !x.mes || x.dia == null || iso(x.mes, x.dia) >= l.hoje)) continue;
    // o que já caiu veio junto de um dia que ainda não chegou ("tudo pro dia 30"): os outros mudam, e este fica
    if (novos.length > 1 && !x.falta && !n.feito && !n.apaga && n.mes == null && n.dia != null && n.valor == null && !n.nome && x.mes === atual && ((conta && x.fixo) || iso(atual, n.dia) > l.hoje)) { l.jaAssim.push({ item: x, como: conta ? "já está paga" : "já caiu" }); n.dia = undefined; continue; }
    // de um mês que ainda não chegou, nunca fica como recebido sem ela confirmar
    if (x.mes && x.mes > atual && !n.sobrou && (n.feito === "caiu" || n.partes?.some((p) => p.caiu)) && !(conta ? falouDoMes(x.mes, l.dito.f, atual) || DE_UM_MES.test(fold(x.nome)) || adiantou(x, novos, l) : ADIANTOU.test(l.dito.f))) l.duvidas.push({ texto: `*${x.nome}* é de ${mesDele(x.mes)}, que ainda não chegou. ${conta ? "Já pagou" : "Já caiu"} mesmo?` });
    // o que era de um mês que ainda vem, ou que varia e ficou de um que passou (ganhosDeAntes.ts), caiu agora: conta neste
    if (!conta && n.feito === "caiu" && n.mes == null && n.dia == null && x.mes && (x.mes > atual || x.entraAgora)) {
      const em = n.lugar && x.mes <= atual ? n.lugar.em : l.hoje;
      if (em) { n.mes = em.slice(0, 7); n.dia = parseISO(em).d; }
    }
    if (n.apaga && [n.valor, n.nome, n.mes, n.dia, n.feito, n.partes].some((v) => v !== undefined)) throw new Recusa(`é para tirar *${x.nome}* ou para mudar?`, true);
    if (!x.fixo) n.vale = n.vale === "so_este" && x.tipo === "R" ? n.vale : "";
    // trocar de mês é sempre uma vez só
    else if (n.mes != null && n.mes !== mesDaLinha) n.vale = "so_este";
    // o dia novo de todo mês já passou neste, e o deste mês ainda não caiu: vale a partir do que vem
    if (adiante(n) && n.dia != null && n.desde === mesDaLinha && x.falta && iso(mesDaLinha, n.dia) < l.hoje) comecaEm(n, addMonths(n.desde, 1), l);
    if (jaCaiu > 0.004 && x.falta && n.valor != null && n.valor <= jaCaiu + 0.004) throw new Recusa(`de *${x.nome}* já ${FALA[lado(x)].ficam} ${money(jaCaiu)}, então o valor não pode ser ${money(n.valor)}`);
    if (n.valor != null && !n.nome && !n.partes && x.tipo === "G" && (!x.fixo || adiante(n))) n.nome = contaNoNome(x, n.valor, l.dito);
    conferirData(n, l);
    if (n.partes && adiante(n)) partesDeTodoMes(n, l);
    else if (conta) partesNoDia(n, l);
    // a data de cada parte segue a mesma regra das outras: o dia 5 que já passou é o do mês que vem
    else for (const p of n.partes ?? []) if (p.mes) { const parte: Novo = { item: x, mes: p.mes, dia: p.dia, vale: "", desde: "" }; conferirData(parte, l); p.mes = parte.mes; p.dia = parte.dia; }
  }
  // "100 hoje e o resto dia 28, todo mês": os outros meses são outra mudança, do mesmo item
  for (const n of [...novos]) if (n.sempre) {
    const mes = addMonths(n.item.mes ?? atual, 1), la = novos.find((k) => k.serie === n.serie && adiante(k) && k.desde === mes), outros: Novo = la ?? { item: doMes(n.item, mes, l), vale: "daqui_em_diante", desde: mes, serie: n.serie };
    outros.partes = n.sempre;
    partesDeTodoMes(outros, l);
    if (!la) novos.push(outros);
  }
  const mudam = novos.filter((n) => !semMudanca(n)), iguais = novos.filter((n) => !mudam.includes(n));
  l.jaAssim = iguais.map((n) => l.jaAssim.find((x) => x.item === n.item) ?? { item: n.item, como: "" });
  // "de janeiro em diante. O de dezembro fica como estava": só se ninguém mexeu nele
  for (const n of mudam) if (adiante(n)) { const citado = l.itens.find((i) => i.codigo === n.item.codigo)?.mes ?? ""; if (citado && citado < n.desde && citado >= addMonths(atual, -1) && !mudam.some((k) => k !== n && k.serie === n.serie && k.item.mes === citado)) n.fica = citado; }
  // na ordem dos meses, cada um perto do outro
  return mudam.map((n, k) => ({ n, k: mudam.findIndex((y) => y.serie === n.serie), mes: adiante(n) ? n.desde : n.item.mes ?? "", o: k })).sort((a, b) => a.k - b.k || a.mes.localeCompare(b.mes) || a.o - b.o).map((x) => x.n);
}
/** Passa a valer de outro mês: a conta que se compara é a de lá. */
function comecaEm(n: Novo, mes: string, l: Leitura) { n.desde = mes; n.item = doMes(n.item, mes, l); }
/**
 * O mês em que ela pediu para começar já está assim: vale do primeiro que não está. Se só um mês no meio é diferente, e depois dele já é
 * como ela disse, ele pode ser assim de propósito ("em março vem 900, só em março"): o app pergunta. Nenhum diferente: já é todo mês.
 */
function comecaNoDiferente(n: Novo, l: Leitura) {
  const meses = [...new Set(ehConta(n.item) && l.contas ? l.contas.filter((o) => o.rec === n.item.id).map((o) => o.mes) : l.itens.map((o) => o.mes ?? ""))].filter((k) => k > n.desde).sort(), muda = (mes: string) => !semMudanca({ ...n, item: doMes(n.item, mes, l) }), mes = meses.find(muda);
  if (!mes) return;
  if (!muda(meses[meses.length - 1])) l.duvidas.push({ texto: "Posso mudar?" });
  comecaEm(n, mes, l);
}
/** "Caiu hoje, daqui pra frente é 500": o que caiu já veio com o valor novo? Só ela sabe, e é dinheiro do mês. */
function comQuantoCaiu(era: ItemDela, mes: string, linhas: Mudanca[], plano: Plano, l: Leitura) {
  const n: Novo = { item: era, vale: "", desde: "" };
  for (const m of linhas) lerValor(m.para, n, { ...l, duvidas: [] });
  if (Math.abs(n.valor! - era.total) < 0.005) return;
  // ("a partir de janeiro vem 800": ela disse de quando é este valor, e é depois do que caiu)
  const ditos = mesesDoNumero(l.dito.f, linhas, era, monthKeyOf(l.hoje));
  if (ditos.length && ditos.every((k) => k > mes)) return;
  const com = (desde: string) => trocar(plano, (m) => (linhas.includes(m) ? { ...m, desde } : m)), foram = (v: number) => `foram ${money(v)}`.replace(/\s/g, " ");
  l.duvidas.push({ texto: `${ehConta(era) ? `A de ${mesDele(mes)} você pagou` : `O de ${mesDele(mes)} caiu`} com ${money(era.total)}, ou já com ${money(n.valor!)}?`, opcoes: [{ titulo: cortar(money(n.valor!), 20), texto: foram(n.valor!), plano: com(mes) }, { titulo: cortar(money(era.total), 20), texto: foram(era.total), plano: com(addMonths(mes, 1)) }] });
}
/** "Deu 180 as duas": a diferença para o que elas valem (a multa) entra na primeira. */
function valorAoTodo(dito: string, itens: string[], n: Novo, l: Leitura) {
  const deles = itens.map((i) => acharItem(i, l.itens)).filter((i) => i != null), soma = r2(deles.reduce((s, i) => s + i.falta, 0)), v = fazerConta(dito, soma, n.item, l), novo = r2(n.item.total + v - soma);
  if (novo <= 0.004) throw new Recusa(`as ${deles.length} somam ${money(soma)}, e ${money(v)} não dá para elas`);
  n.valor = novo;
}
/** O que ela paga: o valor dito junto de "paguei" é o do pagamento, e só vale para o mês dele. O que passou da fatura adianta a próxima. */
function prepararConta(n: Novo, l: Leitura): Novo | undefined {
  const x = n.item, ja = n.feito === "voltou" ? 0 : r2(x.total - x.falta);
  if (n.feito === "caiu" && n.valor != null) {
    // (com uma parte já paga, "paguei, deu 170" é o que saiu agora; "veio 10 a mais", ou o valor de todo mês, é o dela inteira)
    const agora = ja > 0.004 && !n.inteiro && !A_PARTIR_DE.test(n.contas?.[n.contas.length - 1] ?? "") && Math.abs(n.valor - x.total) > 0.004, pagou = agora ? n.valor : r2(n.valor - ja);
    if (agora && x.tipo !== "F" && pagou > x.falta + 0.004 && !/\brest\w+\b/.test(l.dito.f)) {
      const v = n.valor, dela = (i: string) => acharItem(i, [x]) != null, com = (total: number): Plano => ({ ...l.plano!, mudancas: l.plano!.mudancas.flatMap((m) => (m.campo !== "valor" || !n.ditas?.includes(m) ? [m] : [{ ...m, itens: m.itens.filter(dela), para: numero(total), inteira: true as const }, { ...m, itens: m.itens.filter((i) => !dela(i)) }].filter((y) => y.itens.length))) });
      if (v > ja) l.duvidas.push({ texto: `De *${x.nome}* você já tinha pago ${money(ja)}. Os ${money(v)} são fora eles, ou já com eles?`, opcoes: [{ titulo: "Fora eles", texto: "são fora eles", plano: com(r2(ja + v)) }, { titulo: "Já com eles", texto: "já com eles", plano: com(v) }] });
    }
    if (x.fixo && !n.vale) n.vale = "so_este";
    if (Math.abs(pagou - x.falta) < 0.005) delete n.valor;
    else if (x.tipo !== "F") n.valor = r2(ja + pagou);
    else if (pagou < x.falta) { delete n.feito; delete n.valor; n.partes = [{ valor: pagou, caiu: true }, { valor: r2(x.falta - pagou), caiu: false }]; }
    else if (x.aberta) n.valor = r2(ja + pagou);
    else {
      const sobra = r2(pagou - x.falta), outra = l.itens.find((o) => o.tipo === "F" && o.mes === addMonths(x.mes!, 1) && o.falta > sobra + 0.004 && o.codigo.slice(0, -2) === x.codigo.slice(0, -2));
      delete n.valor;
      if (!outra) { (l.notas ??= []).push(`Os ${money(sobra)} a mais eu ainda não guardo como crédito.`); return; }
      (l.notas ??= []).push(`Os ${money(sobra)} a mais entraram na de ${mesDele(outra.mes!)}.`);
      return { item: outra, partes: [{ valor: sobra, caiu: true }, { valor: r2(outra.falta - sobra), caiu: false }], vale: "", desde: "", sobrou: true };
    }
  } else if (x.tipo === "F" && n.valor != null) throw new Recusa(`o total da *${x.nome}* é o que o banco cobrou: me manda *a fatura veio* e o valor`);
  else if (x.tipo === "F" && x.aberta && n.feito === "caiu") throw new Recusa(`a *${x.nome}* de ${mesDele(x.mes!)} ainda não fechou. Me diz quanto você já pagou dela`);
}
/** As datas das partes de uma conta: o dia dito sem mês, ou que ainda vem, com a mesma conferência das outras datas. */
function partesNoDia(n: Novo, l: Leitura) {
  for (const p of n.partes ?? []) if (p.mes) { const parte: Novo = { item: { ...n.item, falta: n.item.falta || n.item.total }, mes: p.mes, dia: p.dia ?? undefined, vale: "", desde: "" }; conferirData(parte, l); p.mes = parte.mes; p.dia = parte.dia; }
}
/** "O salário de janeiro vai ser 3.500", e na lista só tem o de dezembro: o que muda é o de janeiro, que nasce igual. */
function doMes(x: ItemDela, mes: string, l: Leitura): ItemDela {
  if (ehConta(x)) return contaEm(x, mes, l.contas);
  if (!x.fixo || !x.mes || mes <= x.mes) return x;
  // (o mês que ainda não nasceu copia o último)
  const ate = [...new Set(l.itens.map((o) => o.mes ?? ""))].filter((k) => k > x.mes! && k <= mes).sort().flatMap((k) => irmaEm(x, k, l) ?? []).pop() ?? x;
  return { ...x, mes, dia: ate.dia, total: ate.total, falta: ate.mes === mes ? ate.falta : ate.total };
}
/** "Metade dia 5 e metade dia 20", todo mês: o que vale são os dias, a partir do primeiro mês em que dá para ser assim. */
function partesDeTodoMes(n: Novo, l: Leitura) {
  const x = n.item, atual = monthKeyOf(l.hoje), primeiro = n.partes!.map((p) => p.mes).filter(Boolean).sort()[0] ?? "";
  for (const p of n.partes!) {
    if (p.dia == null) p.dia = x.dia;
    if (p.dia != null && p.dia !== x.dia && p.dia !== parseISO(l.hoje).d && !foiDito(p.dia, l.dito, x)) l.duvidas.push({ texto: "O dia é esse?" });
    delete p.mes;
  }
  const passou = n.partes!.some((p) => p.dia != null && iso(atual, p.dia) < l.hoje);
  comecaEm(n, [n.desde, primeiro, atual].sort().pop()!, l);
  // já caiu (tudo ou uma parte), ou um dos dias já passou: este mês fica como está
  if (n.item.falta < n.item.total - 0.004 || (n.desde === atual && passou)) comecaEm(n, addMonths(n.desde, 1), l);
}
/** "Todo mundo que me deve", "o que me devem": quem deve a ela, e não o que ela tem a receber do trabalho. ("Deve cair dia 28" é outra coisa.) */
const QUEM_DEVE = /\b(?:quem|que|todo mundo|tod[oa]s|povo|pessoal|galera|gente|turma)\b(?: \w+){0,3}? dev(?:e|em|endo|ia|iam)\b(?!(?: (?:me|ja|so|tudo|ate|mesmo|nem|nao))* (?!quer\b)\w*[aei]r\b)|\bdevedor(?:es|as?)?\b/;
/** O que alguém deve a ela: o empréstimo, e a parte de uma conta que alguém divide com ela ("Parte do Tiago na luz"). */
const ehDivida = (x: ItemDela) => x.tipo === "E" || (x.tipo === "G" && /^(?:a )?(?:parte|metade|rateio|racha\w*|reembolso|devolucao|emprestimo)\b/.test(fold(x.nome)));
/**
 * Ela falou de quem deve a ela, e o cérebro levou junto, para a mesma coisa, o salário ou o freela que ela nem citou: saem da mudança, e
 * o app pergunta só do resto, dizendo o que ficou. Se não veio ninguém que deve, pode ser do cliente que ela fala: pergunta de todos.
 */
function soQuemDeve(novos: Novo[], pediu: Map<string, string[]>, l: Leitura): Novo[] {
  if (l.todos || !QUEM_DEVE.test(l.dito.f)) return novos;
  const fala = tokens(l.dito.f), doMes = (t: string) => /\d/.test(t) || l.itens.some((o) => o.mes && fold(monthName(o.mes)) === t), citou = (x: ItemDela) => tokens(x.nome).some((t) => !doMes(t) && fala.some((p) => casa(p, t)));
  const todos = novos.map((n) => n.item), devem = todos.filter(ehDivida), dela = todos.filter((x) => !ehConta(x) && !ehDivida(x) && !citou(x));
  if (dela.length && !devem.length) l.duvidas.push({ texto: "Posso mudar?" });
  // (só o que veio na mesma mudança dos que devem: "quem me deve paga dia 20, e o resto fica pro dia 30" são duas)
  const junto = dela.filter((x) => devem.some((y) => pediu.get(y.codigo)!.some((p) => pediu.get(x.codigo)!.includes(p))));
  if (!junto.length) return novos;
  l.naoDeve = junto;
  l.duvidas.push({ texto: "Peguei só quem te deve." });
  return novos.filter((n) => !junto.includes(n.item));
}
/**
 * "Tudo pro dia 30", e um deles é de janeiro: ela falou do mês de agora. O de outro mês espera a resposta dela, a não ser que ela tenha
 * dito o mês dele, o nome inteiro dele, ou o mês para onde todos vão (e ele não anda para trás).
 */
function deOutroMes(novos: Novo[], l: Leitura): Novo[] {
  const f = l.dito.f, atual = monthKeyOf(l.hoje), fala = tokens(f);
  return novos.filter((n) => {
    if (adiante(n)) return false;
    const x = n.item, grupo = n.quando && x.mes ? novos.filter((k) => k.quando === n.quando && k.item.mes) : [];
    if (grupo.length < 2) return false;
    const meses = grupo.map((k) => k.item.mes!).sort(), base = meses.includes(atual) ? atual : meses.find((m) => m > atual) ?? meses[meses.length - 1];
    if (x.mes === base || falouDoMes(x.mes!, f, atual) || (x.mes! < atual && /\batrasad[oa]s?\b/.test(f))) return false;
    if (n.mes && n.mes > x.mes! && falouDoMes(n.mes, f, atual)) return false;
    const nome = tokens(x.nome);
    return !nome.length || !nome.every((t) => fala.some((p) => casa(p, t))) || grupo.some((k) => k !== n && mesmoNome(k.item.nome, x.nome));
  });
}
/** "Aula da Lara (3 aulas de 60,00)" que passou a 120: são 2 aulas. O nome acompanha a conta que está escrita nele; se não der para saber qual número mudou, fica como ela escreveu. */
function contaNoNome(x: ItemDela, valor: number, dito: Dito): string | undefined {
  const m = x.nome.match(/(?<![\d.,])(\d{1,3}) (\p{L}+) de (r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)/iu), preco = m && parseValor(m[4]), n = m ? Number(m[1]) : 0;
  if (!m || !preco || !n || Math.abs(n * preco - x.total) > 0.01) return undefined;
  const novoPreco = r2(valor / n), quantas = valor / preco;
  if (Math.abs(novoPreco - preco) > 0.004 && foiDito(novoPreco, dito, x)) return x.nome.replace(m[0], `${m[1]} ${m[2]} de ${m[3] ?? ""}${/,/.test(m[4]) || !Number.isInteger(novoPreco) ? novoPreco.toFixed(2).replace(".", ",") : novoPreco}`);
  if (Math.abs(quantas - Math.round(quantas)) > 0.001 || Math.round(quantas) === n) return undefined;
  const q = Math.round(quantas), um = m[2].replace(/ões$/, "ão").replace(/ais$/, "al").replace(/s$/, ""), coisa = q === 1 ? um : n === 1 && !/s$/.test(m[2]) ? m[2].replace(/ão$/, "õe").replace(/al$/, "ai") + "s" : m[2];
  return x.nome.replace(m[0], `${q} ${coisa} de ${m[3] ?? ""}${m[4]}`);
}
const semMudanca = (n: Novo) => !n.apaga && !n.partes && !n.feito && (n.valor == null || Math.abs(n.valor - n.item.total) < 0.005) && (!n.nome || n.nome === n.item.nome) && (n.mes == null || n.mes === n.item.mes) && (n.dia === undefined || n.dia === n.item.dia);
const noMesCurto = (dia: number, mes: string) => { const { y, m } = parseISO(`${mes}-01`); return Math.min(dia, daysInMonth(y, m)); };
function conferirData(n: Novo, l: Leitura) {
  const x = n.item, atual = monthKeyOf(l.hoje);
  if ((n.mes == null && n.dia === undefined) || (n.lugar && n.feito === "caiu")) return;
  // sem data, ou de um mês que passou e ainda não caiu: o dia que ela disse é deste mês, ou do que vem
  let mes = n.mes ?? (x.mes && x.mes < atual && x.falta && !adiante(n) ? null : x.mes);
  const passou = (dia: number, qual: string) => l.duvidas.push({ texto: `O dia ${dia} de ${mesDele(atual)} já passou, então entendi o de ${mesDele(qual)}.` });
  if (!mes) {
    n.mes = mes = n.dia! >= parseISO(l.hoje).d ? atual : addMonths(atual, 1);
    if (x.fixo) n.vale = "so_este";
    if (x.mes && mes !== atual) passou(n.dia!, mes);
  }
  const mudouMes = mes !== x.mes, conta = ehConta(x), caiu = conta ? !x.falta && !n.feito && !adiante(n) : n.feito === "caiu" || (!x.falta && n.feito !== "voltou" && x.tipo !== "R");
  // ela não disse o dia: quem deve guarda o dia combinado; o ganho fica sem dia, e o app pergunta
  if (mudouMes && n.dia == null && x.tipo !== "R") {
    // a conta guarda o dia dela, a não ser que ela tenha dito "no começo do mês": aí só ela sabe qual
    if (conta && /\b(?:comec\w*|inicio|fi(?:m|ns|nal|nalzinho)|mei(?:o|ados)|quinzena)\b/.test(l.dito.f)) (l.semDia ??= []).push(n);
    // (o dia 31, em fevereiro, é o último do mês)
    if (x.tipo === "E" || caiu || conta) n.dia = x.dia && noMesCurto(x.dia, mes); else { n.dia = null; n.semDia = true; }
  }
  const dia = n.dia === undefined ? x.dia : n.dia, { y, m } = parseISO(`${mes}-01`);
  if (dia != null && (dia < 1 || dia > daysInMonth(y, m))) throw new Recusa(`${mesDele(mes)} não tem dia ${dia}`);
  const longe = addMonths(atual, 11);
  if (mes > longe || mes < addMonths(atual, -12)) throw new Recusa(`essa data está longe demais: eu mudo até ${mesDele(longe)} de ${longe.slice(0, 4)}`);
  if (caiu) { if (mes > atual || (dia != null && iso(mes, dia) > l.hoje)) throw new Recusa(`*${x.nome}* ${conta ? "já está paga" : "está como recebido"}, e esse dia ainda não chegou`); }
  else if (!adiante(n) && (mes < atual || (dia != null && iso(mes, dia) < l.hoje))) {
    // "a faxina passa para o dia 5", dito no dia 12: é o do mês que vem, e o app confirma
    if (mes !== atual || mudouMes) throw new Recusa("essa data já passou");
    n.mes = addMonths(atual, 1);
    if (x.fixo) n.vale = "so_este";
    passou(dia!, n.mes);
    return;
  }
  if (caiu && !n.disseQuando && mes === atual && dia === parseISO(l.hoje).d) return;
  if (!dataDita(mes, n.semDia ? null : dia ?? null, x, l) && !l.eram?.(x).some((o) => o.mes === mes && o.dia === dia)) l.duvidas.push({ texto: "A data é essa?" });
}

// ───────── quando perguntar antes ─────────

/** ("todo mês" e "todos os dias" são o costume, e não todos os itens) */
export const TUDO = /\btud(?:o|inho)\b|\btod[oa]s?\b(?!(?: santo)?(?: [oa]s?)? (?:mes|meses|dias?|semanas?|anos?)\b)|\bo resto\b|\b[oa]s outr[oa]s\b/, FICA_FORA = /\b(?:menos|so|exceto|tirando|fora|nao|igual|fica|ficam|continua\w*)\b/;
/** "Se a comissão não cair até quinta…": ainda não aconteceu. "Se puder", "vê se" e "se atrapalhou" não são condição. */
export const CONDICAO = /(?<!\b(?:ve|veja|ver|sei|saber|sabe|pergunta|olha) )\b(?:se|caso)\b(?! (?:puder|der|possivel|quiser|for possivel|tiver como|preferir|nao for|cham\w+|lembr\w+|\w+(?:ou|iu|eu|ava|aram|eram|iram)\b))(?= \w+ \w+)/;
const EM_DUVIDA = /\?[\s)*_.]*$|\b(?:acho|talvez|sera|parece|nao tenho certeza|pode ser que)\b/;
/** "Pode trocar o nome…?", "tem como passar pro dia 20?": é pedido, e não dúvida. */
const PEDIU_COM_JEITO = /^(?:[^?]*[,.!] )?(?:(?:oi|ola|bom dia|boa tarde|boa noite|por favor|voce|vc|ce|tu)\W+)*(?:pode|poderia|podia|consegue|conseguiria|tem como|da (?:pra|para|pro)|(?:me )?faz(?:ia)? (?:o|um) favor de)\b(?: \w+){0,4} \w*[aeio]r\b/;
/** "Hein?", "viu?", "tá?": ela chama a atenção, e não pergunta. */
const SO_CHAMA = /[\s,]+(?:hein|hem|viu|ta|ok|okay|beleza|blz|pfv|pf|por favor|por gentileza)\?+[\s)*_.]*$/;
/** "A luz pro dia 20?", "bota o aluguel no dia 15?": o "para", ou o verbo, já é o pedido. "A luz vence dia 20?" é pergunta. */
const MANDA_PARA = /\b(?:pr[oa]|para|ate) (?:[oa] )?(?:dia \d|\d{1,2}\b|segunda|terca|quarta|quinta|sexta|sabado|domingo|mes|janeiro|proxim)|\b(?:bota|poe|muda|passa|troca|joga|deixa|empurra|adia)\b/, JA_FOI = /\b(?:ficou|passou|mudou|esta|ta|era|foi)\b/;
/** "A comissão é 900. Quanto sobra?": o "?" é de outra pergunta, e não do que ela pediu para mudar. */
const OUTRA_PERGUNTA = /[.,;!]\s*(?:(?:e|ai|agora|entao) )*(?:quant[oa]s?|qual|quais|quando|onde|como (?:fica|ficou|vai|esta|ta)|da (?:pra|para)|sobra)\b[^.,;!?]*\?[\s)*_.]*$/;
export const emDuvida = (f: string, novos: Novo[]) => {
  // (o dia novo da conta, claro e com volta)
  const soDia = novos.length > 0 && novos.every((n) => ehConta(n.item) && (n.dia != null || n.mes != null) && [n.valor, n.nome, n.feito, n.partes, n.apaga].every((v) => v === undefined));
  return EM_DUVIDA.test(PEDIU_COM_JEITO.test(f) || SO_CHAMA.test(f) || (soDia && MANDA_PARA.test(f) && !JA_FOI.test(f)) ? f.replace(/\?+[\s)*_.]*$/, "") : f.replace(OUTRA_PERGUNTA, ""));
};
const E_RECEBER = /\b(?:receb\w*|ganh\w*|entra\w*|cai|cair|caem|me dev\w*|me pag\w*|vao? pagar|devem|vem|vir)\b/;
const E_PAGAR = /\b(?:pag\w*|cont(?:a|as|inhas?)|boletos?|venc\w*|vense\w*|dev(?:o|emos)|dividas?|fatura\w*|quit\w*|acert\w*)\b/;
/** A mesma palavra, no plural, ou com uma letra trocada de lugar, a mais ou a menos ("priaa"). */
/** "Facul", "a net": o começo do nome, ou o fim dele, como ela chama a conta. */
export const apelido = (dito: string, nome: string) => nome.length > dito.length + 1 && ((dito.length > 3 && nome.startsWith(dito)) || (dito.length > 2 && nome.endsWith(dito) && nome.length < dito.length + 7));
export function casa(a: string, b: string): boolean {
  if (a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) > 2 && a.replace(/s$/, "") === b.replace(/s$/, ""))) return true;
  if (Math.min(a.length, b.length) < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  if (a.length === b.length && [...a].sort().join("") === [...b].sort().join("")) return true;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

const RECEBEU = /\b(?:receb(?:i|emos)|me (?:pagou|pagaram)|(?:entrou|caiu) (?:pra|para) mim)\b/;
/** Tem outro que serve tão bem quanto o escolhido no que ela disse? ("a comissão atrasou", de quem tem três; "a luz", que é a conta e a parte do irmão) */
function parecidos(n: Novo, novos: Novo[], l: Leitura, contas: string[]): { nome: string; item?: ItemDela }[] | "sem nome" {
  const x = n.item, fala = tokens(l.dito.f), chama = (p: string, t: string) => casa(p, t) || (ehConta(x) && apelido(p, t)), achadas = (nome: string, ditas: string[]) => tokens(nome).filter((t) => ditas.some((p) => chama(p, t)));
  const ditas = achadas(x.nome, fala).length ? fala : tokens(`${l.dito.f} ${l.dito.perto}`), minhas = new Set(achadas(x.nome, ditas));
  const pelo = (o: { total: number; falta: number }) => [l.dito, ...l.dito.antes].flatMap((d) => d.numeros).some((v) => v > 31 && (Math.abs(v - o.total) < 0.005 || Math.abs(v - o.falta) < 0.005));
  const serve = (nome: string, o?: ItemDela) => {
    const delas = new Set(achadas(nome, ditas));
    if (![...minhas].every((t) => delas.has(t)) || (pelo(x) && !(o && pelo(o)))) return false;
    return delas.size === minhas.size || !FICA_FORA.test(l.dito.f);
  };
  // ela não disse o nome, nem o valor: não há com qual comparar, e o app confirma só esta ("estrimin" é o Streaming, escrito como se fala)
  if (ehConta(x) && !minhas.size && !pelo(x)) return temOSom(x, fala) && !l.itens.some((o) => !mesmoNome(o.nome, x.nome) && temOSom(o, fala)) ? [] : "sem nome";
  // ("recebi o aluguel" é o do inquilino, e não a conta Aluguel; "paguei a luz" não é a parte do irmão na luz)
  const recebeu = RECEBEU.test(l.dito.f), pagou = /\bpaguei\b/.test(l.dito.f), doOutroLado = n.feito === "caiu" && recebeu !== pagou && recebeu === !ehConta(x);
  if (doOutroLado) contas = ehConta(x) ? contas : [];
  const inteiro = (o: ItemDela) => { const ts = tokens(o.nome); return ts.length > 0 && ts.every((t) => ditas.some((p) => casa(p, t))); }, mesmoTipo = (a: ItemDela, b: ItemDela) => a.tipo === b.tipo || ("CV".includes(a.tipo) && "CV".includes(b.tipo));
  const outros = l.itens.filter((o) => {
    if (doOutroLado && ehConta(o) !== ehConta(x)) return false;
    // "a república" é a conta República, e não a "Internet da república": lá é só o complemento do nome
    if (ehConta(o) && ehConta(x) && minhas.has(tokens(x.nome)[0]) && !achadas(o.nome, ditas).some((p) => !new RegExp(`\\b(?:d|n)[aeo]s? ${p}\\b`).test(fold(o.nome)))) return false;
    // "a luz", com o nome inteiro dela dito, é a conta, e não a parte do irmão na luz
    if (ehConta(o) !== ehConta(x) && ehConta(x) && inteiro(x) && !inteiro(o)) return false;
    if (novos.some((k) => k.item.codigo === o.codigo) || l.naoDeve.includes(o) || [...novos, ...l.jaAssim].some((k) => k.item !== x && mesmoTipo(k.item, o) && mesmoNome(k.item.nome, o.nome)) || (x.falta && !o.falta && o.tipo !== "R") || (o.tipo === "E" && x.tipo === "E" && mesmoNome(o.nome, x.nome))) return false;
    // o mesmo ganho em outro mês: vale o mais próximo, a não ser que ela diga o mês
    // (duas contas com o mesmo nome: vale a do valor, ou a do dia, que ela disse)
    if (outraIgual(o, x)) { const dela = l.itens.filter((k) => k.tipo === "C" && k.id === o.id); return o === (dela.find((k) => k.mes === x.mes) ?? dela[0]) && !(pelo(x) && !pelo(o)) && !(noDiaDela(x, l.dito.f) && !noDiaDela(o, l.dito.f)); }
    // (o de todo mês, mudado daqui em diante: é o mesmo, e a dúvida é só de que mês começa)
    if (mesmoNome(o.nome, x.nome) && o.tipo === "G" && o.fixo && x.fixo && adiante(n)) return false;
    if (mesmoNome(o.nome, x.nome) && mesmoTipo(o, x)) return (o.mes ?? "9") < (x.mes ?? "9") && !new RegExp(`\\b${fold(monthName(x.mes!))}\\b`).test(l.dito.f);
    return serve(o.nome, o);
  });
  return [...outros.map((o) => ({ nome: o.nome, item: o })), ...contas.filter((c) => serve(c)).map((nome) => ({ nome }))];
}
/** As consoantes, como soam: "estrimin" e "Streaming", "espotifai" e "Spotify". */
const som = (p: string) => p.replace(/^e(?=s[^aeiou])/, "").replace(/ph/g, "f").replace(/x/g, "ks").replace(/[ckq]+/g, "k").replace(/z/g, "s").replace(/ng$/, "n").replace(/m$/, "n").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
const temOSom = (x: ItemDela, fala: string[]) => tokens(x.nome).some((t) => som(t).length > 3 && fala.some((p) => som(p) === som(t)));
/** "Dudu" e "Duda": uma letra trocada. */
const quaseIgual = (a: string, b: string) => a !== b && a.length === b.length && a.length > 3 && a.slice(0, 2) === b.slice(0, 2) && [...a].filter((c, k) => c !== b[k]).length === 1;
/** O nome que ela disse agora, quase igual ao deste, e que não é de mais ninguém da lista. */
function nomeQuaseIgual(x: ItemDela, l: Leitura): string | undefined {
  const outro = tokens(l.dito.f).find((p) => /^[a-z]+$/.test(p) && tokens(x.nome).some((t) => quaseIgual(p, t)) && !l.itens.some((o) => tokens(o.nome).includes(p)));
  return outro?.replace(/^./, (c) => c.toUpperCase());
}
const distancia = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const citar = (x: ItemDela) => `${x.codigo} ${x.nome}`;
/** Ela falou de mais de um: "as aulas", "as duas", "nenhum dos plantões". */
const MAIS_DE_UM = /\b(?:duas|dois|tres|amb[oa]s|tod[oa]s|tudo|nenhum\w*|cada)\b/;
/** Dois de mesmo nome no mesmo mês ("Aula" de 480 e "Aula" de 300), e a frase não diz de qual ela fala. */
export interface Iguais { nome: string; mes: string; /** os que servem para o que ela pediu, com o que cada um tem de diferente */ quais: { item: ItemDela; valor: number; dia: number | null; pedido: PedidoDePlano }[]; /** o mesmo pedido, em todos eles; `citou`: o plano já veio assim */ todas: PedidoDePlano; citou: boolean }
/**
 * "A aula não caiu", "a aula vai ser 500": com duas, o app não adivinha qual, nem mexe nas duas porque o cérebro citou as duas. O valor, o
 * dia ou "as duas" respondem na própria frase. Null: só há uma que serve, ou ela já disse.
 */
export function deQualFala(p: PedidoDePlano, itens: ItemDela[], hoje: string): Iguais | null {
  if (p.sei) return null;
  const dito = oQueDisse(p.texto, p.conversa, hoje), { f } = dito, { mudancas } = p.plano, nega = (m: Mudanca) => m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() === "nao", sim = (m: Mudanca) => (m.faz === "mudar" && m.campo === "feito" && !nega(m)) || (m.faz === "dividir" && JA_CAIU_PARTE.test(m.para));
  const recebeu = (o: ItemDela) => r2(o.total - o.falta), foiEngano = /\b(?:engan\w*|errei|errad[oa]|confundi|nada|voltou|estorn\w*)\b/.test(f), venceu = (o: ItemDela) => o.falta > 0.004 && (o.dia == null || iso(o.mes!, o.dia) <= hoje);
  for (const m of mudancas) for (const i of m.itens) {
    const x = acharItem(i, itens);
    if (!x?.mes || !"GC".includes(x.tipo) || m.lugar || p.parte?.[x.codigo] || (nega(m) && temParte(x) && aParteCaiu(p, x, itens) !== "nao")) continue;
    const familia = (o: ItemDela) => o.resto?.codigo ?? o.codigo, eles = [x, ...itens.filter((o) => o !== x && o.tipo === x.tipo && o.id !== x.id && mesmoNome(o.nome, x.nome) && familia(o) !== familia(x) && (o.mes === x.mes || (!o.fixo && !x.fixo && Boolean(o.resto ?? x.resto))))];
    const citada = (o: ItemDela) => mudancas.some((k) => k.faz === m.faz && k.campo === m.campo && k.para === m.para && k.itens.some((y) => acharItem(y, [o]))), citadas = eles.filter(citada);
    // (a conta citada sozinha já tem a pergunta dela: `parecidos`)
    if (eles.length < 2 || (x.tipo === "C" && citadas.length < 2)) continue;
    // o que não caiu é o que estava como recebido, ou, se ela não disse que foi engano, o que já era para ter caído; o que caiu é o do dia que chegou
    const abertos = eles.filter((o) => o.falta > 0.004), devidos = abertos.filter(venceu), voltam = eles.filter((o) => recebeu(o) > 0.004);
    const servem = nega(m) ? (foiEngano && voltam.length ? voltam : eles.filter((o) => recebeu(o) > 0.004 || venceu(o))) : sim(m) && devidos.length ? devidos : sim(m) || x.falta > 0.004 ? abertos : eles;
    if (!servem.length || (servem.length === 1 && citadas.includes(servem[0]))) continue;
    const plural = MAIS_DE_UM.test(f) || tokens(x.nome).some((n) => !n.endsWith("s") && tokens(f).some((q) => q !== n && q.endsWith("s") && casa(q, n)));
    if (plural && (citadas.length > 1 || servem.length < 2)) continue;
    // (o valor ou o dia que ela disse, e só este tem)
    const peloValor = (o: ItemDela, ds: { numeros: number[] }[]) => [o.total, o.falta, recebeu(o)].some((v) => v > 0.004 && ds.some((d) => d.numeros.some(igual(v)))), agora = (o: ItemDela) => peloValor(o, [dito]), pelo = (o: ItemDela) => peloValor(o, [dito, ...dito.antes]), noDia = (o: ItemDela) => o.dia != null && (noDiaDela(o, f) || dito.datas.includes(iso(o.mes!, o.dia))), ditas = [agora, noDia, pelo].map((q) => eles.filter(q)).find((l) => l.length > 0 && l.length < eles.length) ?? (citadas.length === eles.length && eles.every(pelo) ? eles : []);
    if (ditas.includes(x) && (ditas.length === 1 || citadas.length === eles.length)) continue;
    const com = (...os: ItemDela[]): PedidoDePlano => ({ ...p, sei: true, vistos: { ...p.vistos, ...Object.fromEntries(os.map((o) => [o.codigo, o.marca])) }, ...(nega(m) && os.some(temParte) ? { parte: { ...p.parte, ...Object.fromEntries(os.filter(temParte).map((o) => [o.codigo, "nao" as const])) } } : {}), plano: trocar(p.plano, (k) => (k.itens.some((y) => acharItem(y, eles)) ? { ...k, itens: [...new Set(k.itens.flatMap((y) => (acharItem(y, eles) ? os.map(citar) : [y])))] } : k)) });
    return { nome: x.nome, mes: x.mes, quais: servem.map((item) => ({ item, valor: nega(m) && recebeu(item) > 0.004 ? recebeu(item) : item.total, dia: item.dia, pedido: com(item) })), todas: com(...servem), citou: citadas.length > 1 };
  }
  return null;
}
/** O nome, com o mês quando há outra com o mesmo nome ("Internet de dezembro"). */
const qual = (x: ItemDela, perto: ItemDela[]) => {
  const outra = perto.find((o) => outraIgual(o, x)), mais = !outra ? "" : Math.abs(outra.total - x.total) > 0.004 ? `de ${money(x.total)}` : x.dia && outra.dia !== x.dia ? `do dia ${x.dia}` : "";
  return mais ? `${x.nome} ${mais}` : ehConta(x) && x.mes && perto.some((o) => o !== x && mesmoNome(o.nome, x.nome)) ? `${x.nome} de ${mesDele(x.mes)}` : x.nome;
};
/** Duas contas dela com o mesmo nome ("Escola" de 500 e "Escola" de 350). A mesma conta em dois meses não é isso. */
const outraIgual = (o: ItemDela, x: ItemDela) => o !== x && o.tipo === "C" && x.tipo === "C" && o.id !== x.id && mesmoNome(o.nome, x.nome), noDiaDela = (x: ItemDela, f: string) => Boolean(x.dia) && new RegExp(`\\bdia ${x.dia}\\b`).test(f);
/** No botão cabem 20 letras: sem lugar para o nome, vai só o que é diferente. */
const noBotao = (x: ItemDela, perto: ItemDela[]) => { const nome = qual(x, perto); return cortar(nome.length > 20 && nome !== x.nome ? `A ${nome.slice(x.nome.length + 1)}` : nome, 20); };
const trocar = (p: Plano, f: (m: Mudanca) => Mudanca): Plano => ({ ...p, mudancas: p.mudancas.map(f) });

/** "Paguei 500 do aluguel" de 1.200: a mesma regra da frase que o app lê sozinho (parteDaConta.ts). Com uma parte já paga, vale a de baixo. */
function menosQueAConta(n: Novo, l: Leitura): boolean {
  const x = n.item, v = n.valor!, inteira = x.falta > x.total - 0.004;
  if (!inteira || n.inteiro) return v < x.total * 0.7;
  const [i] = soUmaParte([{ kind: "pagar", descricao: x.nome, valor: v, data: l.hoje }], l.pedido?.texto ?? l.dito.f), preco = l.preco?.(x, v);
  if (i.kind !== "pagar") return true;
  // ("esse mês foi 85": é o valor dela, se não for menos da metade)
  const foi = oQueFoi({ ...i, parte: i.parte !== "valor" ? i.parte : v >= x.total * 0.5 - 0.004 ? false : undefined }, v, x.total, [], Boolean(preco?.varia), preco?.fixa);
  return !("paga" in foi) && !("pergunta" in foi && foi.pergunta === "parte" && preco?.jaFoi);
}
/** O que o app sabe do preço desta conta: a parcela, a dívida e a fatura não entram (pagar menos, nelas, não é o preço do mês). */
function precoDela(d: Doc, x: ItemDela, v: number): { varia: boolean; fixa: boolean; jaFoi: boolean } {
  const r = x.tipo === "C" || x.tipo === "V" ? d.recurring.find((y) => y.id === x.id) : undefined, varia = !x.divida && x.tipo !== "F" && contaQueVaria(x.nome, x.mes!, r, d.bills);
  return { varia, fixa: !varia && !x.divida && x.tipo !== "F" && r?.parcelas == null && !EH_PARCELA.test(fold(x.nome)), jaFoi: Boolean(r) && jaFoiEsseValor(d, r!, x.mes!, v) };
}
/** "Recebi", "me pagou": o dinheiro veio para ela. "Caiu" também pode ser a conta que saiu no débito. ("Recebi a conta de luz" é o papel.) */
const VEIO_PRA_ELA = /\b(?:receb(?:i|emos)|me (?:pag(?:ou|aram)|deu|deram|mand(?:ou|aram)|pass(?:ou|aram)|devolve(?:u|ram)|transferi(?:u|ram)|deposit(?:ou|aram)|reembols(?:ou|aram)))\b(?! (?:a |o |uma |um )?(?:conta|boleto|fatura|cobranca|aviso|mensagem)\b)/, CAIU_PRA_ELA = /\b(?:ca(?:iu|iram)|entr(?:ou|aram)|ping(?:ou|aram))\b/, SAIU_DELA = /\b(?:pag(?:uei|amos)|quit(?:ei|amos))\b/, NO_DEBITO = /\b(?:debito|debitou|cartao|automatic\w*|cobr\w*|descont\w*)\b/;
const NO_LUGAR_DELA = /\b(?:pra|para|por) mim\b|\bno meu lugar\b|\bde presente\b/, INQUILINO = /\b(?:inquilin[oa]s?|locatari[oa]s?)\b/;
/** O que a mudança faz com a coisa, para conferir com a frase (contradiz.ts), e os números que ela traz, do jeito que ela pode ter escrito. */
const rumoDe = (m: Mudanca): Rumo => (m.faz === "apagar" ? "tirar" : m.faz === "dividir" ? (/\b(?:caiu|pag[oa]s?|hoje)\b/i.test(m.para) ? "parte" : "mudar") : m.campo === "feito" ? (fold(m.para).trim() === "nao" ? "desfeito" : "feito") : "mudar");
export function ditosDe(m: Mudanca): string[] {
  const t = m.para.trim(), data = t.match(DATA);
  if (m.faz !== "mudar" || m.campo === "feito") return [];
  if (data) return [data[2] ? String(Number(data[2])) : mesDele(data[1])].map(fold);
  if (m.campo === "nome") return [fold(t)];
  const v = parseValor(t.replace(/^[+-]\s*/, ""));
  return v == null ? [] : [...new Set([String(v), String(v).replace(".", ","), v.toFixed(2).replace(".", ","), money(v).replace(/^R\$\s*/, ""), money(v).replace(/^R\$\s*/, "").replace(/,00$/, "")])];
}
const asOutras = (x: ItemDela, itens: ItemDela[]): DeQuem[] => itens.filter((o) => !mesmoNome(o.nome, x.nome)).map((o) => ({ nome: o.nome, conta: ehConta(o) }));
/** A frase diz o contrário desta mudança, neste item? ("ainda não paguei a luz", lido como paga) */
const aoContrario = (m: Mudanca, x: ItemDela, texto: string, itens: ItemDela[], conversa: string[] = [], soDito = false): boolean => contradiz(texto, { nome: x.nome, conta: ehConta(x) }, asOutras(x, itens), // (a conta que outra pessoa pagou sai deste mês: o que se confere é se já foi paga)
  m.faz === "apagar" && ehConta(x) && outroPagou(fold(texto), itens, x) ? "porOutro" : rumoDe(m), ditosDe(m), conversa, soDito);
/** "Paguei a água de janeiro", e o plano marca a de dezembro, que ficou para trás: pergunta de qual. */
function deQualMes(plano: Plano, l: Leitura): Duvida | null {
  const [m] = plano.mudancas, x = plano.mudancas.length === 1 && m.itens.length === 1 ? acharItem(m.itens[0], l.itens) : undefined, f = l.dito.f, diz = (mes: string) => (mes === monthKeyOf(l.hoje) && /\b[dn]?es[st]e mes\b/.test(f)) || new RegExp(`\\b(?:d[eo]|em|n?est[ea]) (?:mes de )?${fold(monthName(mes))}\\b`).test(f);
  if (!x?.mes || !ehConta(x) || rumoDe(m) !== "feito" || diz(x.mes)) return null;
  const outra = l.itens.find((o) => o !== x && ehConta(o) && o.mes && o.mes !== x.mes && o.falta > 0.004 && mesmoNome(o.nome, x.nome) && diz(o.mes));
  return outra ? { texto: `É a de ${mesDele(outra.mes!)} ou a de ${mesDele(x.mes)}?`, opcoes: [outra, x].map((o): Opcao => ({ titulo: cortar(`A de ${mesDele(o.mes!)}`, 20), texto: `a de ${mesDele(o.mes!)}`, plano: trocar(plano, (k) => ({ ...k, itens: [citar(o)] })), certa: true })) } : null;
}
/** "Paguei 100 do dentista, falta 150", e o plano marca tudo como pago: pergunta se foi tudo. */
function soMetade(plano: Plano, l: Leitura): Duvida | null {
  const m = plano.mudancas.find((k) => rumoDe(k) === "feito" && k.itens.length === 1), x = m && acharItem(m.itens[0], l.itens);
  if (!m || !x || x.falta <= 0.004 || x.tipo === "R" || l.pedido?.parte?.[x.codigo] || plano.mudancas.some((k) => k !== m && k.itens.some((i) => acharItem(i, [x]))) || !foiUmaParte(l.pedido!.texto, { nome: x.nome, conta: ehConta(x), total: x.falta }, asOutras(x, l.itens))) return null;
  const conta = ehConta(x), sim = conta ? "Paguei tudo" : x.tipo === "E" ? "Pagou tudo" : "Caiu tudo";
  return { texto: conta ? `Você pagou *${x.nome}* inteiro, *${money(x.falta)}*?` : x.tipo === "E" ? `*${x.nome}* pagou tudo, *${money(x.falta)}*?` : `*${x.nome}* caiu inteiro, *${money(x.falta)}*?`, opcoes: [{ titulo: sim, texto: sim.toLowerCase(), plano, certa: true }], deixa: { titulo: "Só uma parte", reply: `Certo, ainda não marquei. Me diz com o valor, assim: *${conta ? `paguei 100 de ${x.nome.toLowerCase()}` : x.tipo === "E" ? `${x.nome} me pagou 50` : `recebi 100 de ${x.nome.toLowerCase()}`}*.` } };
}
/**
 * O que o app gravaria sem perguntar nada, conferido na conta: o mês que ela disse é outro, foi só uma parte, ou o número é de outra coisa
 * ("a escola subiu 50", com 50 no valor). Só pergunta quando nenhuma outra pergunta já ia sair.
 */
function naoBate(plano: Plano, l: Leitura): Duvida | null {
  if (!l.pedido?.texto.trim()) return null;
  const pago = (x: ItemDela) => plano.mudancas.some((k) => (k.faz === "dividir" || (k.campo === "feito" && fold(k.para).trim() !== "nao")) && k.itens.some((i) => acharItem(i, [x])));
  const valorDeOutra = (m: Mudanca, x: ItemDela) => m.faz === "mudar" && m.campo === "dia" ? numeroDeOutra(l.pedido!.texto, { nome: x.nome, conta: ehConta(x) }, asOutras(x, l.itens), ditosDe(m), true) : m.faz === "mudar" && m.campo === "valor" && numeroTrocado(l.pedido!.texto, { nome: x.nome, conta: ehConta(x), total: x.total }, asOutras(x, l.itens), m.para, parseValor(m.para.trim().replace(/^[+-]\s*/, "")) ?? 0, ditosDe(m), pago(x));
  const outra = deQualMes(plano, l) ?? soMetade(plano, l);
  if (outra) return outra;
  for (const m of plano.mudancas) for (const x of m.lugar || m.volta ? [] : m.itens.map((i) => acharItem(i, l.itens))) if (x && x.tipo !== "R" && !l.pedido!.parte?.[x.codigo] && valorDeOutra(m, x)) {
    const v = parseValor(m.para);
    return { texto: m.campo === "dia" ? `*${x.nome}* é *${m.para.match(DATA) ? `dia ${Number(m.para.match(DATA)![2] ?? m.para)}` : `dia ${m.para.trim()}`}* mesmo?` : /^\s*[+-]/.test(m.para) || !v ? mudarMesmo([x]) : x.tipo === "E" ? `*${x.nome}* te deve *${money(v)}* mesmo?` : `*${x.nome}* é *${money(v)}* mesmo?`, opcoes: [{ titulo: "Pode mudar", texto: PODE_MUDAR, plano, certa: true }] };
  }
  return null;
}
/** "É para mudar *Luz* mesmo?", e de quem deve a ela: "É para mudar o que *Rui* te deve?". */
const mudarMesmo = (quais: ItemDela[]): string => { const nomes = [...new Set(quais.map((y) => `*${y.nome}*`))]; return quais.every((y) => y.tipo === "E") ? `É para mudar o que ${eLista(nomes)} te ${nomes.length > 1 ? "devem" : "deve"}?` : `É para mudar ${eLista(nomes)} mesmo?`; };
/** Ela disse com todas as letras que ainda não foi ("o gás eu ainda não paguei"), sem dúvida nem pergunta, e só destas? */
function naoFoiAinda(texto: string, quais: ItemDela[], itens: ItemDela[]): boolean {
  const f = fold(texto).replace(/\s+/g, " ");
  if (/\?|\b(?:sera|acho|talvez|nao sei|nao lembro|parece|mentira|minto|alias|quer dizer|ops|se|ou|ja)\b/.test(f)) return false;
  const pedacos = f.split(/[,;.!\n]+| e | mas /), tem = (x: ItemDela, p: string) => tokens(x.nome).some((t) => tokens(p).some((q) => casa(q, t))), NEGA = /\b(?:nao|nem|num) (?:(?:me|foi|ta|esta|eu|ela?) )*(?:paguei|pagamos|pagou|pagaram|devolveu|pag[ao]s?|caiu|cairam|recebi|entrou|entraram|veio|quitei)\b|\b(?:falta|esqueci de) pagar\b/;
  return quais.every((x) => { const p = pedacos.filter((k) => tem(x, k)); return p.length === 1 && NEGA.test(p[0]) && !itens.some((o) => o.nome !== x.nome && o.tipo !== "R" && !quais.includes(o) && tem(o, p[0])); });
}
/** Quem leu se enganou? Se a frase nega o que o plano faz, ou fala do que ela ainda vai fazer, o app pergunta, e não grava o contrário. */
function seEnganou(plano: Plano, l: Leitura): Duvida | null {
  const p = l.pedido!, erradas = !p.texto.trim() ? [] : plano.mudancas.filter((m) => !m.lugar && !m.volta && !(p.juntou != null && rumoDe(m) === "mudar")).flatMap((m) => m.itens.map((i) => acharItem(i, l.itens)).filter((x): x is ItemDela => x != null && !p.parte?.[x.codigo] && x.tipo !== "R" && !l.jaAssim.some((j) => j.item === x) && aoContrario(m, x, p.texto, l.itens, p.conversa)).map((x) => ({ m, x })));
  if (!erradas.length) return null;
  // ("será que muda pra 750?": a pergunta de sempre, "quer que eu mude mesmo?", já resolve)
  if (erradas.every(({ m }) => ["mudar", "tirar"].includes(rumoDe(m))) && emDuvida(l.dito.f, l.itens.map((item) => ({ item })) as Novo[])) return null;
  const [{ m, x }] = erradas, rumo = rumoDe(m), quais = [...new Set(erradas.map((k) => k.x))], nomes = eLista([...new Set(quais.map((y) => `*${y.nome}*`))]), varias = nomes.includes(" e "), conta = ehConta(x), resta = plano.mudancas.map((k) => ({ ...k, itens: k.itens.filter((i) => !acharItem(i, quais)) })).filter((k) => k.itens.length);
  const caiu = varias ? "caíram" : "caiu", sem: Opcao[] = resta.length ? [{ titulo: varias ? "Menos essas" : cortar(`Menos ${x.nome}`, 20), texto: `menos ${eLista(quais.map((y) => y.nome))}`, plano: { ...plano, mudancas: resta }, certa: true }] : [], sim = (titulo: string, texto: string): Opcao => ({ titulo, texto, plano, certa: true });
  if (rumo === "feito" || rumo === "parte" || rumo === "desfeito") {
    const ja = conta ? sim("Já paguei", "já paguei") : x.tipo === "E" ? sim("Já pagou", "já pagou") : sim("Já caiu", "já caiu"), ainda = conta ? sim("Ainda não paguei", "ainda não paguei") : sim(ja.titulo.replace("Já", "Ainda não"), ja.texto.replace("já", "ainda não"));
    // "ainda não paguei a luz, veio 210": o "ainda não" muda o valor, e só não marca como paga
    const outras = plano.mudancas.map((k) => ({ ...k, itens: k.itens.filter((i) => !erradas.some((e) => e.m === k && acharItem(i, [e.x]))) })).filter((k) => k.itens.length), nega = (rumo === "desfeito" ? ja : ainda).titulo.replace("Ainda não paguei", "Ainda não");
    if (outras.some((k) => k.itens.some((i) => acharItem(i, quais)))) sem.splice(0, sem.length, { titulo: nega, texto: nega.toLowerCase(), plano: { ...plano, mudancas: outras }, certa: true });
    return { texto: conta ? `Você já pagou ${nomes}, ou ainda não?` : `${nomes} ${x.tipo === "E" ? "já pagou" : `já ${caiu}`}, ou ainda não?`, opcoes: [rumo === "desfeito" ? ainda : ja, ...sem], avesso: erradas, ...(sem.length ? {} : { deixa: { titulo: rumo !== "desfeito" ? "Ainda não" : ja.titulo, reply: rumo !== "desfeito" ? `Certo, ${nomes} ${varias ? "continuam" : "continua"} ${conta ? "em aberto" : "no que falta receber"}.` : `Certo, ${nomes} ${varias ? "ficam" : "fica"} como já ${conta ? (varias ? "pagas" : "paga") : varias ? "recebidos" : "recebido"}.` } }) };
  }
  return rumo === "tirar" ? { texto: `É para tirar ${nomes} mesmo?`, opcoes: [sim("Pode tirar", "pode tirar"), ...sem], ...(sem.length ? {} : { deixa: { titulo: "Deixa como está", reply: `Certo, ${nomes} ${varias ? "ficam" : "fica"}.` } }) }
    : { texto: m.campo === "valor" && !varias && parseValor(m.para) ? `${nomes} ${x.tipo === "E" ? "te deve" : "é"} *${money(parseValor(m.para)!)}* mesmo?` : mudarMesmo(quais), opcoes: [sim("Pode mudar", PODE_MUDAR), ...sem] };
}
/** Nada a mudar, mas a frase diz o contrário do que o plano leu: "ainda não paguei a luz", e ela está como paga; "veio 480 em vez de 450", e o plano só leu o 450. */
function jaEraOContrario(plano: Plano, l: Leitura): { texto: string; plano?: Plano } | null {
  const p = l.pedido!;
  for (const m of p.texto.trim() ? plano.mudancas.filter((k) => !k.lugar && !k.volta) : []) for (const x of m.itens.map((i) => acharItem(i, l.itens))) {
    if (!x || x.tipo === "R" || p.parte?.[x.codigo] || !aoContrario(m, x, p.texto, l.itens, p.conversa, true)) continue;
    if (rumoDe(m) === "feito" && x.falta <= 0.004) return { texto: `Ainda não mudei nada. Aqui, *${x.nome}* está como ${ehConta(x) ? "paga. Você já pagou" : x.tipo === "E" ? "devolvido. Já pagou" : "recebido. Já caiu"}, ou ainda não?`, plano: { ...plano, mudancas: [{ ...m, itens: [citar(x)], para: "nao" }] } };
    if (m.faz === "mudar" && (m.campo === "valor" || (m.campo === "dia" && x.dia))) return { texto: m.campo === "valor" ? `*${x.nome}* está em *${money(x.total)}*. Qual é o valor certo?` : `*${x.nome}* está no *dia ${x.dia}*. Qual é o dia certo?` };
  }
  return null;
}
/**
 * O mesmo, no que veio fora do plano ("ainda não paguei a luz", lido como a ação de pagar, ou como a frase "paguei a luz"): a ação sai, e
 * vira a linha do plano que pergunta. Na conta de toda semana, que o plano não paga por semana, só diz que não marcou.
 */
export function contraAFrase(acoes: Intent[], plano: Plano | undefined, texto: string, itens: ItemDela[]): { acoes: Intent[]; linhas: Mudanca[]; tira: Mudanca[]; diz: string[] } {
  // "a luz eu coloquei no cartão", "luz 200 no crédito": já aconteceu, mesmo sem ela dizer "paguei"
  const f = fold(texto), foiNoCartao = !/\b(?:nao|vou|vai|quero|se|amanha)\b/.test(f) && /(?:\b(?:coloquei|botei|pus|joguei|passei|foi)\b[^.;!?\n]{0,40}|\d (?:reais )?(?:no|pelo) )\b(?:cartao|credito)\b/.test(f);
  const linhas: Mudanca[] = [], diz = new Set<string>(), tira: Mudanca[] = [], daSemana = (x: ItemDela) => `Você já pagou *${x.nome}*, ou ainda não? Não marquei nada. Se já pagou, mande *paguei ${x.nome.toLowerCase()}*.`;
  const ficam = acoes.filter((a) => {
    if (foiNoCartao && (a.kind === "pagar" || a.kind === "gasto") && a.noCartao) return true;
    const [nome, conta, m]: [string, boolean | null, Partial<Mudanca>] = a.kind === "pagar" || a.kind === "gasto" ? [a.descricao, true, { campo: "feito", para: "sim" }] : a.kind === "recebimento" ? [a.de, false, { campo: "feito", para: "sim" }] : a.kind === "devolucao" && !a.vai ? [a.pessoa, false, { campo: "feito", para: "sim" }]
      : a.kind === "apagar" && a.descricao ? [a.descricao, a.alvo === "conta_fixa" ? true : a.alvo === "ganho" ? false : null, { faz: "apagar" }] : a.kind === "corrigir" && a.descricao && a.valorNovo != null ? [a.descricao, a.alvo === "conta_fixa" ? true : a.alvo === "ganho" ? false : null, { campo: "valor", para: String(a.valorNovo) }] : ["", null, {}];
    const servem = !nome ? [] : itens.filter((i) => i.tipo !== "R" && (conta == null || ehConta(i) === conta) && mesmoAssunto(nome, i.nome)), x = servem.find((i) => i.falta > 0) ?? servem[0], linha: Mudanca | null = x ? { faz: "mudar", itens: [citar(x)], campo: "", para: "", vale: "", desde: "", ...m } : null;
    // ("era 600", com 500 do aluguel já pagos: o que ela corrige é a parte paga, e não o valor da conta)
    if (x && a.kind === "corrigir" && a.alvo === "gasto" && x.falta > 0.004 && x.total - x.falta > 0.004 && (a.valor == null || Math.abs(a.valor - x.total) > 0.004)) return true;
    // ("não paguei a luz toda, foi 100": o valor é menor que o que falta, e é uma parte. "Foi só uma parte de internet, 90" também, na que já está paga: "fiquei devendo um tantinho")
    const soUma = a.kind === "gasto" && /^parte d[aeo] /i.test(a.descricao), pago = soUma || a.kind === "pagar" || a.kind === "recebimento" || a.kind === "devolucao" ? a.valor : null, umaParte = x && pago != null && pago > 0 && (soUma || pago < x.falta - 0.004) ? { faz: "dividir" as const, para: `${pago} ${ehConta(x) ? "pago" : "caiu"}; resto` } : {};
    if (!x || !linha || !aoContrario({ ...linha, ...umaParte }, x, texto, itens)) return true;
    if (x.semana && rumoDe(linha) === "feito") diz.add(daSemana(x)); else if (!plano?.mudancas.some((k) => k.faz === linha.faz && k.campo === linha.campo && k.itens.some((i) => acharItem(i, [x])))) linhas.push(linha);
    return false;
  });
  for (const m of plano?.mudancas ?? []) if (rumoDe(m) === "feito") for (const i of m.itens) { const x = acharItem(i, itens); if (x?.semana && aoContrario(m, x, texto, itens)) { tira.push(m); diz.add(daSemana(x)); } }
  return { acoes: ficam, linhas, tira, diz: [...diz] };
}
/** Ela disse que recebeu, e o plano dá baixa numa conta a pagar (ou o contrário)? O verbo é o do pedaço da frase que fala desta. */
function ladoTrocado(novos: Novo[], plano: Plano, l: Leitura): Duvida | null {
  const verbos = new RegExp(`${VEIO_PRA_ELA.source}|${CAIU_PRA_ELA.source}|${SAIU_DELA.source}`), pedacos = l.dito.f.split(/[.;!?,\n]| e (?=(?:[ao]s?|d[ao]s?|minh[ao]s?|meus?|ja|eu|receb\w+|pag\w+|ca(?:iu|iram)|me|quit\w+)\b)/), cita = (x: ItemDela) => pedacos.filter((p) => tokens(x.nome).some((t) => tokens(p).some((q) => casa(q, t))));
  for (const n of novos) {
    const x = n.item, conta = ehConta(x), feita = n.feito === "caiu" || Boolean(n.partes?.some((p) => p.caiu));
    // ("minha filha me deu de presente as contas do mês, já pagou tudo": saem deste mês, e nada entrou para ela)
    if (l.pedido?.parte?.[x.codigo] || n.lugar || x.tipo === "R" || (conta && n.apaga && NO_LUGAR_DELA.test(l.dito.f))) continue;
    // (o pedaço dela não tem verbo: vale o que ficou solto. "Recebi o salário, o aluguel agora é 1.250" fala de outra coisa)
    const dela = cita(x), doOutro = l.itens.filter((o) => o.codigo !== x.codigo && !mesmoNome(o.nome, x.nome)).flatMap(cita), f = (dela.some((p) => verbos.test(p)) ? dela : dela.length ? pedacos.filter((p) => dela.includes(p) || !doOutro.includes(p)) : pedacos).join(" , "), saiu = SAIU_DELA.test(f), veio = VEIO_PRA_ELA.test(f) || (feita && CAIU_PRA_ELA.test(f) && !NO_DEBITO.test(f));
    // (de outra pessoa pagar uma parte da conta, o que ela paga desce: "me pagou 90 da luz" não é isso)
    // "o inquilino pagou 300 do aluguel", e ela também tem um aluguel a receber: os dois lados servem
    const deQuemPaga = conta && !saiu && !veio && outroPagou(l.dito.f, l.itens, x) && (INQUILINO.test(l.dito.f) || (!NO_LUGAR_DELA.test(l.dito.f) && l.itens.some((o) => {
      const nome = tokens(o.nome), delas = tokens(x.nome);
      return !ehConta(o) && o.falta > 0 && nome.some((t) => delas.includes(t)) && (delas.includes(nome[0]) || nome.some((t) => !delas.includes(t) && tokens(l.dito.f).some((p) => casa(p, t))));
    })));
    if (!deQuemPaga && (saiu === veio || !(conta ? veio && (feita || n.apaga || (n.valor != null && VEIO_PRA_ELA.test(f))) : saiu && feita))) continue;
    const fala = tokens(l.dito.f), outros = l.itens.filter((o) => ehConta(o) !== conta && o.tipo !== "R" && o.falta > 0 && tokens(o.nome).some((t) => fala.some((p) => casa(p, t)))), v = l.dito.numeros.find((k) => outros.length === 1 && k > 0 && k < outros[0].falta - 0.004 && /\d/.test(l.dito.f));
    const outro = outros.length === 1 ? { ...plano, mudancas: [v ? { faz: "dividir" as const, itens: [citar(outros[0])], campo: "" as const, para: `${numero(v)} ${conta ? "caiu" : "pago"}; resto`, vale: "" as const, desde: "" } : { faz: "mudar" as const, itens: [citar(outros[0])], campo: "feito" as const, para: "sim", vale: "" as const, desde: "" }] } : null;
    const entrou = { titulo: "Entrou para mim", texto: "entrou para mim" }, paguei = feita ? { titulo: "Eu que paguei", texto: "eu que paguei" } : { titulo: "Pagaram a conta", texto: "pagaram a conta" };
    const opcoes: Opcao[] = novos.length > 1 ? [] : [...(conta ? outro ? [{ ...entrou, plano: outro, certa: true }] : [] : [{ ...entrou, plano, certa: true }]), ...(conta ? [{ ...paguei, plano, certa: true }] : outro ? [{ ...paguei, plano: outro, certa: true }] : [])];
    return { texto: `*${x.nome}* ${conta ? "é uma conta que você paga" : "é um dinheiro que você recebe"}. ${outro ? "" : conta ? "Se entrou para você, mande *recebi*, com o valor e de quem foi. " : "Se você pagou, mande *paguei*, com o nome da conta. "}${feita ? "Você pagou, ou esse dinheiro entrou para você?" : "Pagaram um pedaço dela, ou esse dinheiro entrou para você?"}`, ...(opcoes.length ? { opcoes } : {}) };
  }
  return null;
}
/** "A luz agora é 230 todo mês", e o plano cita a de dezembro, que ficou para trás: sozinha, só ela mudaria. */
function sohAVelha(novos: Novo[], plano: Plano, l: Leitura): Duvida | null {
  const f = l.dito.f, atual = monthKeyOf(l.hoje), [n] = novos;
  if (novos.length !== 1 || n.item.tipo !== "V" || n.feito || n.partes || !(n.valor != null || n.dia !== undefined || n.apaga)) return null;
  const dele = (m: Mudanca) => m.itens.some((i) => acharItem(i, [n.item])), linhas = plano.mudancas.filter(dele), comeco = comecosDitos(f, atual)[0], outro = comeco ? undefined : mesesDoNumero(f, linhas, n.item, atual).find((m) => m >= atual) ?? (new RegExp(`\\b${fold(monthName(atual))}\\b|\\b[dn]?es[st]e mes\\b`).test(f) ? atual : undefined);
  const sempre = Boolean(comeco) || DITO_SEMPRE.test(f) || linhas.some((m) => m.vale === "daqui_em_diante" || (m.desde && m.desde.slice(0, 7) > n.item.mes!)), nova = l.itens.find((i) => i.tipo === "C" && i.id === n.item.id), velho = mesDele(n.item.mes!);
  if (!sempre && !outro) return null;
  const desde = comeco ?? outro ?? [nova?.mes ?? atual, ...linhas.map((m) => m.desde.slice(0, 7))].sort().pop()!;
  const daNova = nova && trocar(plano, (m) => (dele(m) ? { ...m, itens: [citar(nova)], vale: sempre ? "daqui_em_diante" : "so_este", desde } : m)), soDela = trocar(plano, (m) => (dele(m) ? { ...m, vale: "so_este", desde: "" } : m));
  return { texto: `*${n.item.nome}* de ${velho} é a que ficou para trás. ${daNova ? `É só ela, ou a de ${mesDele(desde)}${sempre ? " em diante" : ""}?` : "É só ela?"}`, opcoes: [...(daNova ? [{ titulo: cortar(`${sempre ? "Desde" : "A de"} ${mesDele(desde)}`, 20), texto: `${sempre ? "a partir de" : "a de"} ${mesDele(desde)}`, plano: daNova, certa: true }] : []), { titulo: cortar(`Só a de ${velho}`, 20), texto: `só a de ${velho}`, plano: soDela, certa: true }] };
}
/** "A internet de novembro foi 120", em dezembro, e o plano é na de dezembro: a de um mês que passou não é a de agora. */
function doMesQuePassou(novos: Novo[], plano: Plano, l: Leitura): Duvida | null {
  const [n] = novos, atual = monthKeyOf(l.hoje), f = l.dito.f;
  if (novos.length !== 1 || !n.item.fixo || !n.item.mes || n.item.mes < atual || n.feito || n.partes || n.apaga || !(n.valor != null || n.dia != null) || QUANDO_AGORA.test(f)) return null;
  const nomes = [1, 2, 3].map((k) => addMonths(atual, -k)), passou = nomes.find((k, i) => tokens(n.item.nome).some((p) => new RegExp(`\\b${p}\\w* d[eo] (?:${fold(mesDele(k))}${i ? "" : "|mes passado"})\\b`).test(f)));
  if (!passou || [atual, addMonths(atual, 1)].some((k) => new RegExp(`\\b${fold(mesDele(k))}\\b`).test(f))) return null;
  const velha = l.itens.find((i) => i.tipo === "V" && i.id === n.item.id && i.mes === passou), a = (k: string) => cortar(`A de ${mesDele(k)}`, 20);
  return { texto: `${velha ? `É a de ${mesDele(passou)}, que ficou para trás, ou a de ${mesDele(n.item.mes)}?` : `*${n.item.nome}* de ${mesDele(passou)} já passou, e por aqui eu ainda não mudo. É a de ${mesDele(n.item.mes)}?`}`, opcoes: [...(velha ? [{ titulo: a(passou), texto: `a de ${mesDele(passou)}`, plano: trocar(plano, (m) => ({ ...m, itens: [citar(velha)], vale: "so_este", desde: "" })), certa: true }] : []), { titulo: a(n.item.mes), texto: `a de ${mesDele(n.item.mes)}`, plano, certa: true }] };
}
const QUANDO_AGORA = /\b(?:agora|daqui|todo mes|[dn]?es[st]e mes)\b/;
function porquePerguntar(novos: Novo[], plano: Plano, l: Leitura, c: Computed, leve: boolean): Duvida[] {
  const out: Duvida[] = [], quantos = new Set(novos.map((n) => n.item.codigo)).size, f = l.dito.f, tudo = falouDeTudo(f, novos), atual = monthKeyOf(l.hoje), cur = c.months.find((m) => m.key === atual);
  const deTras = l.itens.filter(ehConta), contas = cur ? [...cur.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta), ...cur.avulsas.filter((b) => !b.pago && !b.fatura).map((b) => b.conta)].filter((nome) => !deTras.some((o) => mesmoNome(o.nome, nomeLimpo(nome)))) : [];
  // qual deles
  for (const n of tudo ? [] : novos) {
    // (nem do que o app acabou de perguntar)
    if (l.pedido?.parte?.[n.item.codigo] === "nao" || n.lugar || l.pedido?.juntou != null) continue;
    const p = parecidos(n, novos, l, contas);
    if (p === "sem nome") { out.push({ texto: `É *${n.item.nome}* mesmo?` }); break; }
    const itens = p.flatMap((x) => (x.item ? [x.item] : []));
    if (!p.length) continue;
    const opcoes = quantos === 1 && !l.outroMes?.length && itens.length === p.length && p.length === 1 ? [n.item, ...itens].map((x): Opcao => ({ titulo: noBotao(x, [n.item, ...itens]), texto: `é ${qual(x, [n.item, ...itens])}`, plano: trocar(plano, (m) => ({ ...m, itens: [citar(x)] })) })) : undefined;
    // ("agora é 350", sem dizer de quem: uma pergunta curta, com até três)
    if (p.length > 1 && quantos === 1 && !l.outroMes?.length && !l.naoDeve.length) {
      const novo = n.valor, perto = (o: ItemDela) => (novo == null ? 0 : Math.abs(o.total - novo)), tres = [n.item, ...itens.filter((o) => !mesmoNome(o.nome, n.item.nome)).sort((a, b) => Number(ehConta(a) !== ehConta(n.item)) - Number(ehConta(b) !== ehConta(n.item)) || perto(a) - perto(b))].slice(0, 3), titulos = tres.map((x) => noBotao(x, tres));
      if (tres.length > 1 && new Set(titulos.map(fold)).size === tres.length) {
        const ditos = tres.map((x) => `${ehConta(x) && !ehConta(n.item) ? "a conta " : ""}*${qual(x, tres)}*`);
        out.push({ texto: `É ${ditos.slice(0, -1).join(", ")} ou ${ditos[ditos.length - 1]}?${p.length > tres.length - 1 ? " Se for outra coisa, me diz o nome." : ""}`, opcoes: tres.map((x, k): Opcao => ({ titulo: titulos[k], texto: `é ${qual(x, tres)}`, plano: trocar(plano, (m) => ({ ...m, itens: [citar(x)] })) })) });
        break;
      }
    }
    const nomes = p.slice(0, 5).map((x) => (x.item ? `${ehConta(x.item) && !ehConta(n.item) ? "a conta " : ""}*${qual(x.item, [n.item])}*${x.item.falta ? ` (${money(x.item.falta)}${x.item.dia ? `, dia ${x.item.dia}` : ""})` : ""}` : `a conta *${x.nome}*`));
    out.push({ texto: `Você também tem ${nomes.join(", ")}. ${opcoes ? "Qual delas é?" : `É ${qual(n.item, itens)} mesmo?`}`, ...(opcoes && mesmoNome(opcoes[0].titulo, opcoes[1].titulo) === false ? { opcoes } : {}) });
    break;
  }
  // "a luz de 200 fica pro dia 20", e o plano põe 20 no valor: o número que ela só disse como dia não vira o preço sem ela confirmar
  for (const n of novos) if (n.valor != null && Number.isInteger(n.valor) && n.valor > 0 && n.valor <= 31 && n.valor < n.item.total * 0.5 && n.feito !== "caiu" && !n.partes) {
    const v = n.valor, noDia = new RegExp(`\\b(?:n?os? )?dias? ${v}\\b`, "g"), linhas = plano.mudancas.filter((m) => m.faz === "mudar" && m.campo === "valor" && m.itens.some((i) => acharItem(i, [n.item])));
    if (!noDia.test(f) || oQueDisse(f.replace(noDia, " "), [], l.hoje).numeros.some(igual(v)) || !linhas.length) continue;
    const semValor = plano.mudancas.flatMap((m) => (!linhas.includes(m) ? [m] : n.dia != null ? [] : [{ ...m, campo: "dia" as const, para: String(v) }]));
    out.push({ texto: `O ${v} é o dia, ou o valor de *${n.item.nome}*?`, opcoes: [...(semValor.length ? [{ titulo: `É o dia ${v}`, texto: `é o dia ${v}`, plano: { ...plano, mudancas: semValor } }] : []), { titulo: cortar(`O valor é ${money(v)}`, 20), texto: `o valor é ${numero(v)}`, plano, certa: true }] });
    break;
  }
  // "paguei 180 do oculista", e ele já está pago: é a mesma mensagem outra vez, ou o valor é que era outro? Sem ela dizer, o total não encolhe
  for (const n of novos) if (ehConta(n.item) && n.valor != null && !n.item.falta && !n.partes && plano.mudancas.some((m) => m.faz === "mudar" && m.campo === "feito" && m.para.trim() !== "nao" && m.itens.some((i) => acharItem(i, [n.item])))) out.push({ texto: `*${n.item.nome}* já está paga, com ${money(n.item.total)}. O valor certo é ${money(n.valor)}?` });
  // "paguei 60 da luz" de 210: foi uma parte, ou a luz veio 60?
  for (const n of novos) if (ehConta(n.item) && n.feito === "caiu" && n.valor != null && n.item.falta && (menosQueAConta(n, l) || (!n.inteiro && n.valor < n.item.total && n.item.falta < n.item.total && !A_PARTIR_DE.test(n.contas?.[n.contas.length - 1] ?? "")))) {
    const pagou = r2(n.valor - (n.item.total - n.item.falta)), dele = (m: Mudanca) => m.itens.some((i) => acharItem(i, [n.item])), sem = plano.mudancas.map((m) => (dele(m) && n.ditas?.includes(m) ? { ...m, itens: m.itens.filter((i) => !acharItem(i, [n.item])) } : m)).filter((m) => m.itens.length);
    out.push({ texto: `*${n.item.nome}* é de ${money(n.item.total)}. Os ${money(pagou)} foram uma parte, ou a conta toda?`, opcoes: [
      { titulo: "Foi uma parte", texto: "foi uma parte", plano: { ...plano, mudancas: [...sem, { faz: "dividir", itens: [citar(n.item)], campo: "", para: `${numero(pagou)} pago; resto`, vale: "", desde: "" }] } },
      { titulo: "Foi a conta toda", texto: "foi a conta toda", plano },
    ] });
    break;
  }
  // "dudu não, duda": o nome estava escrito errado, ou foi outra pessoa?
  const [unico] = novos, outroNome = novos.length === 1 && !ehConta(unico.item) && unico.feito === "voltou" && !unico.partes ? nomeQuaseIgual(unico.item, l) : undefined;
  if (outroNome) out.push({ texto: `*${unico.item.nome}* é *${outroNome}* com o nome errado, ou foi outra pessoa que pagou?`, opcoes: [
    { titulo: cortar(`O nome é ${outroNome}`, 20), texto: `o nome é ${outroNome}`, plano: { ...plano, mudancas: [{ faz: "mudar", itens: [citar(unico.item)], campo: "nome", para: unico.item.nome.split(" ").map((p) => (quaseIgual(fold(p), fold(outroNome)) ? outroNome : p)).join(" "), vale: "", desde: "" }] } },
    { titulo: "Foi outra pessoa", texto: "foi outra pessoa", plano },
  ] });
  // só este mês, ou todos: a resposta vale para as linhas que não diziam
  const comeca = comecoQueNaoBate(novos, plano, l), semVale = novos.filter((n) => n.semVale && !comeca?.de.includes(n));
  if (comeca) out.push(comeca.duvida);
  if (semVale.length) {
    const mes = mesDele(semVale[0].item.mes ?? atual), linhas = new Set(semVale.flatMap((n) => n.semVale!)), caiuAssim = semVale.filter((n) => n.feito === "caiu" && n.valor != null);
    // ("já caiu, e é 420", todo mês: o que caiu também é 420, como ela leu)
    const com = (vale: Mudanca["vale"]): Plano => ({ ...plano, mudancas: plano.mudancas.map((m) => (linhas.has(m) || l.juntos?.some((x) => x.m === m && !m.vale) ? { ...m, vale, ...(vale === "daqui_em_diante" && !m.desde && caiuAssim.some((n) => n.semVale!.includes(m)) ? { desde: caiuAssim[0].item.mes! } : {}), itens: m.itens.filter((i) => vale !== "so_este" || !l.juntos?.some((x) => x.m === m && acharItem(i, l.itens)?.codigo === x.codigo)) } : m)).filter((m) => m.itens.length) });
    out.push({ texto: `É só em ${mes} ou todo mês?`, opcoes: [{ titulo: `Só em ${mes}`, texto: `só em ${mes}`, plano: com("so_este") }, { titulo: "Todo mês", texto: "todo mês", plano: com("daqui_em_diante"), certa: caiuAssim.length === semVale.length }] });
  }
  // as parcelas da mesma pessoa: uma só muda, ou andam todas?
  for (const n of novos.filter((k) => k.item.tipo === "E" && k.mes != null && k.item.mes && !k.partes)) {
    const dela = l.itens.filter((o) => o.tipo === "E" && o.mes && mesmoNome(o.nome, n.item.nome)).sort((a, b) => a.mes!.localeCompare(b.mes!)), vai = (o: ItemDela) => novos.find((k) => k.item === o)?.mes ?? o.mes;
    if (!dela.some((o) => o !== n.item && o.mes !== n.item.mes && vai(o) === n.mes)) continue;
    const primeira = dela.find((o) => novos.some((k) => k.item === o))!;
    // ("tudo que o Igor me deve para fevereiro, menos a primeira": é o que ela disse, e nenhuma ficou de fora)
    if (tudo && falouDoMes(n.mes!, f, atual) && dela.every((o) => vai(o) === n.mes || (o.mes! < primeira.mes! && FICA_FORA.test(f)))) continue;
    const passo = distancia(primeira.mes!, n.mes!), andam = dela.slice(dela.indexOf(primeira)), tira = (m: Mudanca) => ({ ...m, itens: m.itens.filter((i) => !dela.some((o) => acharItem(i, [o]))) });
    out.push({ texto: `${n.item.nome} tem mais de uma parcela, e assim mais de uma fica em ${mesDele(n.mes!)}.`, opcoes: [
      ...(passo > 0 ? [{ titulo: "Andam todas", texto: "as parcelas andam todas", plano: { ...plano, mudancas: [...plano.mudancas.map(tira).filter((m) => m.itens.length), { faz: "mudar" as const, itens: andam.map(citar), campo: "mes" as const, para: `+${passo}`, vale: "" as const, desde: "" }] } }] : []),
      { titulo: cortar(`Juntas em ${mesDele(n.mes!)}`, 20), texto: `ficam juntas em ${mesDele(n.mes!)}`, plano },
    ] });
    break;
  }
  if (CONDICAO.test(f)) out.push({ texto: "Isso já vale, ou só se acontecer? Eu ainda não guardo pedido com “se”." });
  else if (emDuvida(f, novos)) out.push({ texto: "Quer que eu mude mesmo?" });
  const entram = novos.some((n) => !ehConta(n.item)), saem = novos.some((n) => ehConta(n.item));
  if (tudo && saem && !entram && !E_PAGAR.test(f) && l.itens.some((i) => !ehConta(i) && i.falta && i.tipo !== "R") && !deTras.some((i) => tokens(i.nome).some((t) => tokens(f).some((p) => casa(p, t))))) out.push({ texto: "Entendi só as contas: o que você tem a receber fica como está." });
  if (tudo && !saem && (contas.length || deTras.some((i) => i.falta)) && !E_RECEBER.test(f) && !l.itens.some((i) => !ehConta(i) && tokens(i.nome).some((t) => tokens(f).some((p) => casa(p, t))))) out.push({ texto: "Entendi só o que você tem a receber: as contas a pagar ficam como estão." });
  const mexido = new Map<string, number>(), mexidoNasContas = new Map<string, number>();
  // (de um mês que ainda não nasceu, a conta é com o de agora)
  const noApp = (k: string) => (c.months.some((m) => m.key === k) ? k : atual);
  for (const { item: x, ...n } of novos) if ((x.tipo === "G" || ehConta(x)) && x.mes && n.feito !== "caiu") { const m = ehConta(x) ? mexidoNasContas : mexido; m.set(noApp(x.mes), (m.get(noApp(x.mes)) ?? 0) + (n.apaga ? x.falta || x.total : n.mes != null && n.mes !== x.mes ? (x.mes < atual ? 0 : x.falta) : n.valor != null ? Math.abs(n.valor - x.total) : 0)); }
  const sai = (k: string) => c.months.find((m) => m.key === k)?.contas ?? 0;
  const entra = (k: string) => c.months.find((m) => m.key === k)?.incomes.filter((i) => !i.auto).reduce((s, i) => s + i.ganho, 0) ?? 0;
  // ("a venda da casa da praia não deu certo, pode tirar": ela mandou, disse qual, e tem volta)
  const mandouTirar = novos.length === 1 && unico.apaga && !adiante(unico) && MANDOU_TIRAR.test(f) && tokens(unico.item.nome).some((t) => tokens(f).some((p) => casa(p, t)));
  if (new Set(novos.filter((n) => n.apaga).map((n) => n.item.codigo)).size > 1) out.push({ texto: "Tiro todos?" });
  else if (quantos >= 5) out.push({ texto: `São ${quantos} de uma vez.` });
  else if (mandouTirar) { /* não há o que confirmar */ }
  else if ([...mexido].some(([k, v]) => v > entra(k) * PARTE_GRANDE + 0.004)) out.push({ texto: "É uma parte grande do que entra no mês." });
  else if ([...mexidoNasContas].some(([k, v]) => sai(k) > 0 && v > sai(k) * PARTE_GRANDE + 0.004)) out.push({ texto: "É uma parte grande do que você paga no mês." });
  // juntar ele não faz: o que sobra do pedido é outra coisa, e só vale se ela quiser assim
  if (plano.naoDeu === "juntar") out.push({ texto: "Faço só isso?" });
  if (leve && !out.length) out.push({ texto: "Entendi certo?" });
  return out;
}
/** O que feito duas vezes soma: mais uma parte paga, "+50", "+7" dias, "metade". ("Não caiu" ou "agora é 200", de novo, dá no mesmo.) */
const SOMA_DE_NOVO = (m: Mudanca) => (m.faz === "dividir" ? /* (o gasto dividido duas vezes fica em um quarto) */ m.itens.some((i) => /^\s*P\s?\d/.test(i)) ? /./ : /\b(?:caiu|pag[oa]s?|hoje)\b/ : /^\s*(?:[+-]|metade|dobro)/i).test(m.para);
/** A mesma frase, mandada outra vez depois de já ter mudado alguma coisa: "paguei 400 do aluguel" de novo somaria mais 400. */
export function jaDisseIsso(d: Doc, p: PedidoDePlano): Duvida | null {
  // (a resposta de "Esse dinheiro caiu mesmo?" põe a parte no lugar dela, e não soma: pode ser tocada de novo)
  if (Object.keys(p.parte ?? {}).length || !p.plano.mudancas.some((m) => !m.lugar && SOMA_DE_NOVO(m))) return null;
  if (p.resto) return null;
  // (a que ela já mandou voltar não está anotada)
  if (/^a volta d/i.test(d.actions.findLast((a) => !a.undone && a.undo?.length)?.summary ?? "")) return null;
  const f = fold(p.texto).replace(/\s+/g, " ").trim(), mudou = (em: string) => d.actions.some((a) => !a.undone && a.undo?.length && Date.parse(a.createdAt) > Date.parse(em) - 30_000);
  const antes = f.length > 6 && d.conversa.filter((m) => m.de === "voce" && Date.now() - Date.parse(m.at) < 24 * 3600_000).slice(-4).some((m) => [m.texto, /* (o pedido chega com "mil" já em 1000) */ numerosFalados(semChamar(m.texto))].some((t) => fold(t).replace(/\s+/g, " ").trim() === f) && mudou(m.at));
  return antes ? { texto: "Isso você já me disse agora há pouco, e eu já anotei. Faço de novo?", opcoes: [{ titulo: "Faz de novo", texto: "faz de novo", plano: p.plano, certa: true }] } : null;
}
const PARTE_GRANDE = 0.3, MANDOU_TIRAR = /\b(?:tir(?:a|e|ar)|apag(?:a|ar)|apague|remov(?:e|a|er)|exclu(?:i|a|ir)|risc(?:a|ar)|cancel(?:a|e|ar)|esquece)\b/;

/** "Mês que vem", "na próxima", "no outro mês"; e "ano que vem", "no ano novo", que é janeiro. */
const MES_QUE_VEM = /\b(?:mes que vem|mes seguinte|(?:proximo|outro) mes|(?:n?[ao]|d[ao]) proxim[ao](?! (?:semana|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia|ano|mes)\b)(?= |$))/, ANO_QUE_VEM = /\b(?:ano que vem|(?:proximo|outro) ano|ano novo|virada d[eo] ano)\b/, janeiroQueVem = (atual: string) => `${Number(atual.slice(0, 4)) + 1}-01`;
/** "A partir de fevereiro", "de março em diante", "a partir do mês que vem": os meses em que ela disse que começa. ("De agora em diante" não diz qual.) */
function comecosDitos(f: string, atual: string): string[] {
  // (com o ano dito, pode ser um mês mais longe: vale o que quem leu escreveu)
  if (/\b20(?:2\d|3\d)\b/.test(f)) return [];
  // ("dez" é mês em "a partir de dez" e em "de dez em diante"; em "a partir de hoje é dez reais" não é)
  const meses = Array.from({ length: 12 }, (_, k) => addMonths(atual, k)), quais = (t: string) => {
    const nomes = meses.flatMap((k) => { const nome = fold(mesDele(k)), tres = nome.slice(0, 3), i = t.search(new RegExp(`\\b${nome}\\b|^ ?${tres}\\b(?! rea)|\\b${tres} $`)); return i < 0 ? [] : [{ i, k }]; });
    const jeitos: [RegExp, string][] = [[MES_QUE_VEM, addMonths(atual, 1)], [ANO_QUE_VEM, janeiroQueVem(atual)], [/\b[dn]?es[st]e mes\b/, atual]];
    return [...nomes, ...jeitos.flatMap(([re, k]) => { const i = t.search(re); return i < 0 ? [] : [{ i, k }]; })].sort((a, b) => a.i - b.i).map((x) => x.k);
  };
  return [...new Set([...f.matchAll(/\ba ?partir d[aeo]s?((?: [\w/]+){1,5})/g)].flatMap((m) => quais(m[1])[0] ?? []).concat([...f.matchAll(/((?:[\w/]+ ){1,4})(?:em diante|(?:pra|para) (?:a )?frente)\b/g)].flatMap((m) => quais(m[1]).pop() ?? [])))];
}
/** "Só em janeiro", "só nesse mês". */
const SO_EM = /\b(?:so|somente|apenas) (?:(?:em|para|pra|n[oa]|d[eo]) (?:mes de )?([a-z]{4,9})\b|(?:pra |para )?(?:[nd]?es[st]e) mes\b)/;
function soEmDito(f: string, atual: string): string | null {
  const m = f.match(SO_EM);
  return !m ? null : !m[1] ? atual : Array.from({ length: 12 }, (_, k) => addMonths(atual, k)).find((k) => fold(mesDele(k)) === m[1]) ?? null;
}
/** Os pedaços da frase com o número novo (ou o nome, se não há número). */
function pedacosDoNumero(f: string, linhas: Mudanca[], x: ItemDela): string[] {
  const numeros = linhas.flatMap((m) => (m.para.match(/\d+(?:[.,]\d+)?/g) ?? []).map((t) => Number(t.replace(",", ".")))), pedacos: string[] = [];
  // ("em fevereiro, a mesada é 450": o começo solto é da frase seguinte)
  for (const p of f.split(/[.;!?,](?!\d)/).map((t) => t.trim())) { const antes = pedacos[pedacos.length - 1]; if (antes && !/\d/.test(antes) && antes.split(" ").length < 5) pedacos[pedacos.length - 1] = `${antes} ${p}`; else pedacos.push(p); }
  return pedacos.filter((p) => (numeros.length ? numerosDitos([p]).some((n) => numeros.some(igual(n))) : tokens(x.nome).some((t) => tokens(p).some((q) => casa(q, t)))));
}
/** "A mesada vai ser 450 em fevereiro", "mês que vem a luz é 230": os meses ditos junto do número novo (ou do que ela tirou). Data inteira ("dia 5 de janeiro") e "até março" não são isso. */
function mesesDoNumero(f: string, linhas: Mudanca[], x: ItemDela, atual: string): string[] {
  const meses = Array.from({ length: 7 }, (_, k) => addMonths(atual, k));
  return pedacosDoNumero(f, linhas, x).flatMap((p) => {
    const t = p.replace(/\b(?:dia )?\d{1,2} de [a-z]+|\b(?:ate|desde|igual|como) (?:o (?:mes|ano) que vem|(?:em |a de |o de )?[a-z]+)/g, " ");
    return meses.filter((k, n) => new RegExp(`\\b${fold(monthName(k))}\\b`).test(t) || (n === 0 && /\b(?:[dn]?es[st]e mes|agora|hoje)\b/.test(t)) || (n === 1 && MES_QUE_VEM.test(t))).concat(ANO_QUE_VEM.test(t) ? [janeiroQueVem(atual)] : []);
  });
}
/** "Até março", "até o fim do ano", "por três meses": quando para de valer. ("Até dia 10 de março" é um dia, e não isto.) */
const ATE_MES = /\bate (?:(?:o |a )?(?:mes|fim|final|metade) d[eo] (?:mes d[eo] )?|em |a de |o de |o )?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|\bate (?:o |a )?(?:fim|final) d[oe](?:st[ea]|ss[ea])? ano\b|\bate (?:o )?(?:mes que vem|proximo mes)\b|\b(?:por|durante|(?:nos|pelos|n?os) proximos) (\d{1,2}|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze) meses\b|\bate (?:o )?ano que vem\b/, ATE_DIA = /\bate (?:o )?(?:dia )?\d{1,2}(?: de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|\/\d{1,2}\b)|\bate (?:o )?dia \d{1,2}\b/;
/** o último mês em que vale; "" se ela disse até quando, e daqui não dá para saber o mês */
function ultimoMes(f: string, comeca: string, atual: string): string | null {
  const m = f.match(ATE_MES);
  if (!m) return null;
  if (m[1]) return Array.from({ length: 12 }, (_, k) => addMonths(atual, k)).find((k) => fold(mesDele(k)) === m[1])!;
  if (m[2]) return addMonths(comeca, (CONTAGEM[m[2]] ?? (Number(m[2]) || 1)) - 1);
  return /ano que vem/.test(m[0]) ? "" : /ano$/.test(m[0]) ? `${atual.slice(0, 4)}-12` : addMonths(atual, 1);
}
/**
 * "A mesada é 450 até março": o cérebro diz o valor, e o fim sai da frase dela. O plano ganha a volta ao que era, no mês seguinte. Se não
 * der para saber o que volta, ou quando, a pergunta diz isso: nunca fica valendo sem fim calado.
 */
function comFim(p: PedidoDePlano, itens: ItemDela[], contas: LinhaDeConta[], hoje: string): { plano: Plano; semFim?: Duvida } {
  const f = oQueDisse(p.texto, [], hoje).f, atual = monthKeyOf(hoje), { plano } = p, l = { itens, contas } as Leitura, fim = f.match(ATE_MES), dia = fim ? null : f.match(ATE_DIA);
  if ((!fim && !dia) || plano.mudancas.some((m) => m.ate || m.volta != null)) return { plano };
  const muda = (m: Mudanca) => m.faz === "apagar" || (m.faz === "mudar" && (m.campo === "valor" || (m.campo === "dia" && /^\d{1,2}$/.test(m.para.trim())))), dele = (m: Mudanca) => m.itens.map((i) => acharItem(i, itens)).filter((x) => x?.fixo) as ItemDela[], comeca = (m: Mudanca, x: ItemDela) => (DATA.test(m.desde) ? m.desde.slice(0, 7) : [!x.falta && x.mes ? addMonths(x.mes, 1) : x.mes ?? atual, atual].sort()[1]);
  // de qual delas ela disse o fim: a do mesmo pedaço da frase
  const linhas = plano.mudancas.filter((m) => muda(m) && dele(m).length), pedacos = (m: Mudanca) => pedacosDoNumero(f, m.faz === "apagar" ? [] : [m], dele(m)[0]).filter((q) => ATE_MES.test(q) || ATE_DIA.test(q));
  const daFrase = linhas.filter((m) => pedacos(m).length), coladas = daFrase.filter((m) => pedacos(m).some((q) => q.split(/ e (?=(?:[ao]s?|d[ao]s?|minh[ao]s?|meus?) )/).some((c) => ATE_MES.test(c) && pedacosDoNumero(c, m.faz === "apagar" ? [] : [m], dele(m)[0]).length))), delas = coladas.length ? coladas : daFrase.length ? daFrase : linhas;
  if (!delas.length || (dia && (dia[1] ? fold(mesDele(atual)) === dia[1] : !delas.some((m) => m.vale === "daqui_em_diante")))) return { plano };
  const some = delas.some((m) => m.faz === "apagar"), ateQuando = !fim ? `até ${dia![0].slice(4).replace("marco", "março")}` : fim[1] ? `até ${mesDele(ultimoMes(f, atual, atual)!)}` : fim[2] ? `por ${fim[2]} meses` : `até o ${/que vem|proximo/.test(fim[0]) ? `${/ano/.test(fim[0]) ? "ano" : "mês"} que vem` : "fim do ano"}`;
  const nega: Duvida = { texto: `Você disse *${ateQuando}*, e ${some ? "tirar só por um tempo eu ainda não sei" : "disso eu não sei o fim"}.`, opcoes: ([["só em", "so_este"], ["", "daqui_em_diante"]] as const).map(([so, vale]) => ({ titulo: so ? cortar(`Só em ${mesDele(atual)}`, 20) : some ? "Tira de vez" : "Vale sempre", texto: so ? `só em ${mesDele(atual)}` : some ? "tira de vez" : "vale sempre", plano: trocar(plano, (m) => (delas.includes(m) ? { ...m, vale, ate: "nao" } : m)), certa: true })) };
  // tirar por um tempo ainda não dá; "vai subir para 500 até março" pode ser quando muda; e de duas mudanças, só uma pode ter fim
  if (!fim || some || /\b(?:sob(?:e|em|ir)|sub(?:ir?|iu|indo)|aument\w+|cheg\w+|reajust\w+)\b/.test(f) || (!daFrase.length && linhas.length > 1)) return { plano, semFim: nega };
  /** o plano com o fim nestas linhas; null se não der para saber o que volta, ou quando */
  const comOFim = (delas: Mudanca[]): Plano | null => {
    const novas: Mudanca[] = [];
    for (const m of plano.mudancas) {
      if (!delas.includes(m) && !(muda(m) && delas.some((k) => k.campo === m.campo && dele(k).some((x) => dele(m).includes(x))))) { novas.push(m); continue; }
      for (const i of m.itens) {
        const x = acharItem(i, itens);
        if (!x?.fixo) { novas.push({ ...m, itens: [i] }); continue; }
        const outra = plano.mudancas.find((k) => k !== m && k.campo === m.campo && k.faz === "mudar" && k.itens.some((y) => acharItem(y, itens) === x)), segunda = outra && (!delas.includes(m) || (delas.includes(outra) && plano.mudancas.indexOf(outra) < plano.mudancas.indexOf(m)));
        const de = comeca(segunda ? outra : m, x), ate = ultimoMes(f, de, atual), depois = ate && addMonths(ate, 1), um = { ...m, itens: [i], vale: "daqui_em_diante" as const };
        if (!ate || !depois || ate < de) return null;
        // (o cérebro já disse o que vem depois: "até março, depois 500")
        const era = doMes(x, depois, l), v = m.campo === "dia" ? era.dia : era.total;
        if (segunda) { novas.push({ ...um, desde: depois, volta: Number(m.para) === v }); continue; }
        if (outra) { novas.push({ ...um, desde: de, ate }); continue; }
        if (ate === de) { novas.push({ ...um, vale: "so_este", ate }); continue; }
        if (!v) return null;
        novas.push({ ...um, desde: de, ate }, { ...um, para: String(v), desde: depois, volta: true });
      }
    }
    return { ...plano, mudancas: novas };
  };
  const pronto = comOFim(delas), solta = daFrase.filter((m) => !delas.includes(m) && m.vale === "daqui_em_diante" && !delas.some((k) => dele(k).some((x) => dele(m).includes(x)))), todas = solta.length ? comOFim([...delas, ...solta]) : null;
  if (!pronto) return { plano, semFim: nega };
  // "a escola é 300 e a luz 200 até março": o fim é das duas, ou só da última?
  return !todas ? { plano: pronto } : { plano: pronto, semFim: { texto: `*${maiuscula(ateQuando)}* vale para ${solta.length + delas.length > 2 ? "todas" : "as duas"}?`, opcoes: [{ titulo: solta.length + delas.length > 2 ? "Vale para todas" : "Vale para as duas", texto: "vale para todas", plano: todas, certa: true }, { titulo: cortar(`Só ${dele(delas[0])[0].nome}`, 20), texto: `só ${dele(delas[0])[0].nome}`, plano: pronto, certa: true }] } };
}
const QUANDO = /\b(?:agora|ja|hoje|[dn]?es[st]e mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/;
/** "Janero", "feverero", "marso": o nome do mês, com uma ou duas letras trocadas. */
const mesMalEscrito = (mes: string, f: string) => { const nome = fold(mesDele(mes)); return f.split(/[^a-z]+/).some((q) => q.length > 3 && q.slice(0, 2) === nome.slice(0, 2) && Math.abs(q.length - nome.length) < 2 && [...nome].filter((c) => q.includes(c)).length >= nome.length - 1 && q.slice(-1) === nome.slice(-1)); };
const LOGO_DEPOIS = /\b(?:[dn]?es[st]e mes|proxim\w+|seguinte|depois|que vem|vir(?:a|ar|ada|ou)|ano novo|daqui a|em diante|pra frente|para frente)\b/;
/** O mês em que o plano começa é o que ela disse? Se o cérebro esqueceu ou trocou o mês, nada muda antes de ela dizer qual é. */
function comecoQueNaoBate(novos: Novo[], plano: Plano, l: Leitura): { de: Novo[]; duvida: Duvida } | null {
  const f = l.dito.f, atual = monthKeyOf(l.hoje), deTodoMes = novos.filter((n) => n.item.fixo && !l.daProxima?.includes(n.serie ?? "")), varios = new Set(novos.map((n) => n.serie)).size > 1, pedacos = f.split(/[.;!?,]| e (?=(?:[ao]s?|d[ao]s?|minh[ao]s?|meus?) )/);
  const linhasDe = (n: Novo) => plano.mudancas.filter((m) => m.faz !== "mudar" || ["valor", "dia"].includes(m.campo)).filter((m) => m.itens.some((i) => { const x = acharItem(i, l.itens); return x != null && primeiraDaSerie(x, l) === n.serie; }));
  // com mais de uma coisa no pedido, vale o pedaço da frase que fala desta, se ele diz quando ("e a luz agora é 230"); senão, a frase toda
  const falaDe = (n: Novo) => { const dela = (!varios ? [] : pedacos.filter((p) => tokens(n.item.nome).some((t) => tokens(p).some((q) => casa(q, t))))).join(" , "); return comecosDitos(dela, atual).length || QUANDO.test(dela) || MES_QUE_VEM.test(dela) || ANO_QUE_VEM.test(dela) ? dela : f; };
  type Errado = { n: Novo; dito: string; jeito: "desde" | "so" | "em" };
  const errados = deTodoMes.flatMap((n): Errado[] => {
    if (!(n.valor != null || n.dia != null || n.partes || n.apaga) || n.feito || n.mes != null || !linhasDe(n).length) return [];
    const ditos = comecosDitos(falaDe(n), atual), so = soEmDito(falaDe(n), atual), irmas = deTodoMes.filter((k) => k !== n && k.serie === n.serie), todas = plano.mudancas.filter((m) => (m.vale !== "so_este" || m.campo === "nome") && m.itens.some((i) => { const x = acharItem(i, l.itens); return x != null && primeiraDaSerie(x, l) === n.serie; })), base = l.itens.filter((i) => primeiraDaSerie(i, l) === n.serie).map((i) => i.mes!).sort()[0] ?? atual, maior = (...k: string[]) => k.sort().pop()!, comeca = (m: Mudanca) => maior(base, atual, m.desde.slice(0, 7), ...m.itens.flatMap((i) => { const x = acharItem(i, l.itens); return x && primeiraDaSerie(x, l) === n.serie ? [x.mes!] : []; }).sort().slice(0, 1));
    // (o app pode ter passado para o mês seguinte: o deste já foi pago, ou o dia já passou. Aí o que conta é o que o cérebro escreveu)
    const certo = [n, ...irmas].some((k) => adiante(k) && ditos.includes(k.desde)) || todas.some((x) => ditos.some((m) => comeca(x) === maior(base, m)));
    if (ditos.length) return certo ? [] : [{ n, dito: ditos[0], jeito: "desde" }];
    if (so && !irmas.length && !n.apaga && !n.partes) return adiante(n) || n.item.mes !== so ? [{ n, dito: so, jeito: "so" }] : [];
    // "a mesada agora é 450", e o plano só começa em março: o mês que ela não disse, o cérebro não escolhe
    // (sem mês nenhum, começa no de agora; se o de agora já foi pago, ou o dia já passou, no que vem)
    const deAgora = l.itens.find((i) => i.mes === atual && primeiraDaSerie(i, l) === n.serie), semMes = maior(base, deAgora?.falta && ![deAgora.dia, n.dia].some((dia) => dia != null && iso(atual, dia) < l.hoje) ? atual : addMonths(atual, 1)), alem = adiante(n) && !irmas.length && n.desde > semMes && linhasDe(n).some((m) => m.desde.slice(0, 7) === n.desde);
    // ("é pra sempre, só a de dezembro ainda vem dia 15": o mês que fica de fora diz de quando é)
    const menosEste = n.desde === addMonths(atual, 1) && new RegExp(`\\b(?:so|menos|exceto|tirando|fora|mas)\\b(?: \\w+){0,3} (?:${fold(monthName(atual))}|(?:d?n?ess?[ea]|d?n?est[ea]) mes)\\b`).test(f);
    if (alem && !menosEste && !falouDoMes(n.desde, `${f} \n ${l.dito.perto}`, atual) && !mesMalEscrito(n.desde, f) && !(n.desde === addMonths(atual, 1) && LOGO_DEPOIS.test(f))) return [{ n, dito: semMes, jeito: "desde" }];
    // "vai ser 450 em fevereiro": ela não disse se é só nele, mas não é em dezembro
    const outros = varios ? pedacos.filter((p) => tokens(n.item.nome).some((t) => tokens(p).some((q) => casa(q, t)))).join(" , ") : "", no = mesesDoNumero(/\d/.test(outros) ? outros : f, linhasDe(n), n.item, atual), la = no.find((m) => m > atual);
    // ("a desse mês já paguei", "esse mês ainda cobra": o mês de agora nunca é o que falta conferir)
    // ("paguei 400, o resto fica pra janeiro": o de janeiro é o resto, e já está nas partes)
    return !la || n.partes?.some((p) => p.mes === la) || no.some((m) => [n, ...irmas].some((k) => (adiante(k) ? k.desde : k.item.mes) === m) || linhasDe(n).some((x) => comeca(x) === maior(base, m))) ? [] : [{ n, dito: la, jeito: adiante(n) ? "desde" : "em" }];
  });
  if (!errados.length) return null;
  const [{ n, dito, jeito }] = errados, iguais = errados.every((x) => x.dito === dito && x.jeito === jeito && adiante(x.n) === adiante(n) && x.n.desde === n.desde), linhas = new Set(errados.flatMap((x) => linhasDe(x.n))), nomes = eLista([...new Set(errados.map((x) => `*${x.n.item.nome}*`))]);
  const com = (vale: Mudanca["vale"] | null, desde: string): Plano => trocar(plano, (m) => (linhas.has(m) ? { ...m, vale: vale ?? m.vale, desde } : m)), muda = `${nomes} ${errados.length > 1 && nomes.includes(" e ") ? (n.apaga ? "saem" : "mudam") : n.apaga ? "sai" : "muda"}`, dela = n.item.mes ?? atual;
  const opcao = (titulo: string, mes: string, plano: Plano): Opcao => ({ titulo: cortar(`${titulo} ${mesDele(mes)}`, 20), texto: `${titulo === "Desde" ? "a partir de" : titulo.toLowerCase()} ${mesDele(mes)}`, plano }), desde = (k: string) => opcao("Desde", k, com("daqui_em_diante", k)), soEm = (k: string) => opcao("Só em", k, com("so_este", k)), em = (k: string) => opcao("Em", k, com(null, k));
  const [texto, opcoes]: [string, Opcao[]] = jeito === "em" ? [`É em ${mesDele(dito)} ou em ${mesDele(dela)}?`, [em(dito), em(dela)]]
    : jeito === "desde" ? (adiante(n) ? [`${muda} a partir de ${mesDele(dito)} ou de ${mesDele(n.desde)}?`, [desde(dito), desde(n.desde)]] : [`${muda} a partir de ${mesDele(dito)}, ou só em ${mesDele(dela)}?`, [desde(dito), soEm(dela)]])
    : adiante(n) ? [`É só em ${mesDele(dito)} ou todo mês?`, [soEm(dito), { titulo: "Todo mês", texto: TODO_MES, plano }]] : [`É só em ${mesDele(dito)} ou só em ${mesDele(dela)}?`, [soEm(dito), soEm(dela)]];
  return { de: errados.map((x) => x.n), duvida: { texto, ...(iguais ? { opcoes } : {}) } };
}
/** Ela falou de tudo? "Paguei 400, o resto depois" é o resto desta conta, e não o resto das coisas dela. */
const falouDeTudo = (f: string, novos: Novo[]) => TUDO.test(novos.some((n) => n.partes) ? f.replace(/\bo resto\b|\b(?:[ao]s? )?outr[ao]s? (?:metade|parte)s?\b/g, " ") : f);

// ───────── fazer numa cópia e conferir ─────────

const TABELAS = ["incomes", "emprestimos", "fontes"] as const, SEM_CONTAR = new Set<string>(["seq", "rev", "esperando", ...TABELAS]);
const txt = (x: unknown) => JSON.stringify(x);
/** De que lado ela está: o que recebe, quem deve a ela, ou o que paga. É daqui que saem as palavras da resposta. */
const lado = (x: ItemDela): "G" | "E" | "conta" => (ehConta(x) ? "conta" : x.tipo === "E" ? "E" : "G");
const FALA = {
  G: { ficam: "caíram", pagou: "já caíram", inteiro: "já caiu", voltou: "voltou para o que falta receber", fora: "saiu do que falta receber", foraPago: "saiu do que você recebeu", soEste: "não vem em", nunca: "não vem mais", o: "O" },
  E: { ficam: "voltaram", pagou: "já voltaram", inteiro: "já caiu", voltou: "voltou para o que te devem", fora: "saiu do que te devem", foraPago: "saiu do que te devem", soEste: "não vem em", nunca: "não vem mais", o: "O" },
  conta: { ficam: "foram pagos", pagou: "pagos", inteiro: "paga", voltou: "voltou para o que falta pagar", fora: "saiu das suas contas", foraPago: "saiu das suas contas", soEste: "saiu das contas de", nunca: "saiu das suas contas", o: "A" },
};
/** O que ela disse que ainda não caiu ou não pagou: a ordem em que está guardado não quer dizer nada, e vazio é o mesmo que nenhum. */
const semOrdem = (x: Record<string, string> = {}) => { const l = Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)); return l.length ? l : undefined; };
const resto = (d: Doc, menos: string[] = []) => txt(Object.entries({ ...d, aindaDevo: semOrdem(d.aindaDevo) }).filter(([k, v]) => v !== undefined && !SEM_CONTAR.has(k) && !menos.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
const inteiro = (d: Doc) => resto(semRastro(d)) + TABELAS.map((k) => txt([...((d[k] ?? []) as { id: number | string }[])].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1)))).join("");
/** O que vale cada linha: inteiro, e já recebido. */
function valores(d: Doc, hoje: string): Map<string, [number, number]> {
  const v = new Map<string, [number, number]>();
  for (const m of computeAll(datasetOf(d), hoje).months) for (const i of m.incomes) if (!i.auto) v.set(`G${i.id}`, [i.ganho, i.recebido]);
  for (const e of d.emprestimos ?? []) v.set(`E${e.id}`, [e.valor, e.devolvido]);
  return v;
}
/** Os meses de que a mudança precisa: o de chegada, o de começo, e o seguinte ao que muda só uma vez (ele nasce copiando este). */
function prepararMeses(d: Doc, novos: Novo[], hoje: string) {
  const ultimo = () => d.months.map((m) => m.key).sort().pop() ?? "";
  for (const n of novos) if (n.item.tipo === "G") {
    for (const k of [n.mes, ...(n.partes ?? []).map((p) => p.mes), ...(adiante(n) ? [n.desde] : [n.item.mes])]) if (k && !d.months.some((m) => m.key === k)) {
      if (k < ultimo()) throw new Recusa(`${mesDele(k)} é de antes de você começar aqui`);
      ops.ensureMonth(d, k);
    }
    // (o que muda deste mês em diante também: com o seguinte já montado, desfazer devolve os dois, mesmo que ela aperte "Só em dezembro" antes)
    if (n.item.fixo && n.item.mes === ultimo() && (!adiante(n) || (n.desde === n.item.mes && n.desde === monthKeyOf(hoje) && (n.valor != null || n.dia != null)))) ops.ensureMonth(d, addMonths(n.item.mes!, 1));
  } else if (ehConta(n.item)) for (const k of [n.mes, ...(n.partes ?? []).map((p) => p.mes), ...(n.feito === "caiu" || n.partes ? [n.item.mes!] : [])]) if (k && k > ultimo()) ops.ensureMonth(d, k);
}
/** Só o nome muda, e o nome vale em todos os meses. */
const soONome = (n: Novo) => Boolean(n.nome) && !adiante(n) && semMudanca({ ...n, nome: undefined });
/** "Mesada (1 de 2)": a parte de quem, e qual. */
const umaParte = (descricao: string) => { const m = descricao.match(/^(.+)( \(\d+ de \d+\))$/); return m ? { de: m[1], qual: m[2] } : null; };
/** "Metade dia 14 e metade dia 28 todo mês, e a partir de fevereiro chama X": a de fevereiro só muda de nome, e no dinheiro segue a de todo mês. */
const seguePorNome = (n: Novo, novos: Novo[]) => soONome(n) && novos.some((k) => k !== n && adiante(k) && k.serie === n.serie && k.desde < (n.item.mes ?? ""));
/** Primeiro o que vale dali em diante; o que é só de uma vez vem por cima. */
const naOrdem = (novos: Novo[]) => [...novos].sort((a, b) => Number(adiante(b)) - Number(adiante(a)) || (adiante(a) ? a.desde.localeCompare(b.desde) : 0));
/** Quais mudanças valem em cada linha dela, na ordem em que são feitas, vistas de fora de quem grava. `soNome`: a de uma vez só muda o nome em todos os meses. */
function valemEm(base: Doc, novos: Novo[], contas: LinhaDeConta[] = []): Map<number | string, { n: Novo; soNome?: true }[]> {
  const out = new Map<number | string, { n: Novo; soNome?: true }[]>(), poe = (id: number | string, x: { n: Novo; soNome?: true }) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const n of naOrdem(novos)) {
    poe(n.alvo!, { n });
    const i = n.item.tipo === "G" && n.item.fixo && (adiante(n) || n.nome) ? base.incomes.find((x) => x.id === n.alvo) : undefined;
    // ("já caiu, agora chama X, e a partir de janeiro chama Y": de janeiro em diante o nome é Y, e X não chega lá)
    const outroNome = (mes: string) => !adiante(n) && novos.some((k) => k !== n && adiante(k) && k.serie === n.serie && k.nome && k.nome !== n.nome && k.desde > n.item.mes! && k.desde <= mes);
    if (i) for (const x of nosOutrosMeses(base, i)) if (!outroNome(x.month)) poe(x.id, adiante(n) ? { n } : { n, soNome: true });
    if (ehConta(n.item) && adiante(n)) for (const y of contas) if (y.rec === n.item.id && y.mes > n.desde) poe(y.id, { n });
  }
  return out;
}
/** As datas por que ele passa enquanto a mudança é feita (`inicio`: onde ele estava quando voltou a faltar), vistas de fora de quem grava. */
function datasDele(x: Income, dela: Novo[]): { datas: { mes: string; dia: number | null }[]; inicio: number } {
  const datas = [{ mes: x.month, dia: x.dia ?? null }];
  let inicio = 0;
  for (const n of dela) {
    if (n.feito === "voltou") inicio = datas.length - 1;
    const { mes, dia } = datas[datas.length - 1], p = n.partes?.some((k) => k.caiu) ? undefined : n.partes?.[0];
    if (n.mes != null || n.dia !== undefined) datas.push({ mes: n.mes ?? mes, dia: n.dia === undefined ? dia : n.dia });
    if (p && (p.mes || adiante(n))) datas.push({ mes: p.mes ?? mes, dia: p.dia ?? null });
  }
  return { datas, inicio };
}
/** O que o app anota sozinho num ganho que mudou (`marcou` e `adiou`): a regra é a de repo.ts, e aqui ela confere o que foi gravado. */
function marcasCertas(x: Income, y: Income, dela: Novo[], hoje: string): { marcou?: boolean; adiou: boolean } {
  const tem = (f: Novo["feito"]) => dela.some((n) => n.feito === f), atual = monthKeyOf([hoje, todayISO()].sort()[1]), era = tem("voltou") ? { status: "Pendente" as const, marcou: undefined } : x, { datas, inicio } = datasDele(x, dela);
  // parar o de todo mês não é marcar
  const fica = (y.acabou && dela.every((n) => n.apaga && adiante(n))) || era.status === "Recebido" || (era.status === "Parcial" && era.marcou != null);
  return {
    marcou: y.status === "Pendente" ? undefined : fica ? era.marcou : !(x.month < atual || (tem("caiu") && y.month < atual)),
    adiou: Boolean(x.adiou) || (era.status === "Pendente" && datas.slice(inicio).some(({ dia }, k, l) => k > 0 && l[k - 1].dia != null && (dia ?? 0) > l[k - 1].dia!)),
  };
}
/** O "ainda não caiu" depois da mudança: acaba com a data nova, com a marca de que caiu ou sem o ganho, e nasce no que volta a faltar. O resto fica igual. */
function aindaDevoCerto(base: Doc, feita: Doc, valem: ReturnType<typeof valemEm>, hoje: string): Doc["aindaDevo"] {
  const out = { ...base.aindaDevo };
  for (const x of base.incomes) {
    const y = feita.incomes.find((k) => k.id === x.id), ref = refDoGanho(x.id), dela = (valem.get(x.id) ?? []).filter((k) => k.n.item.tipo === "G" && !k.soNome).map((k) => k.n), { datas, inicio } = datasDele(x, dela);
    if (y) datas.push({ mes: y.month, dia: y.dia ?? null });
    const mudou = (l: typeof datas) => l.some((k) => k.mes !== l[0].mes || k.dia !== l[0].dia), { mes, dia } = datas[inicio];
    if (!y || mudou(datas) || (y.status !== "Pendente" && y.status !== x.status)) delete out[ref];
    if (y?.status === "Pendente" && dela.some((n) => n.feito === "voltou") && eraParaTerCaido({ month: mes, dia }, hoje) && !mudou(datas.slice(inicio))) out[ref] = "";
  }
  return out;
}
/** Grava, e deixa em cada mudança as linhas em que ela mexeu: é delas que sai o texto. */
function aplicar(d: Doc, novos: Novo[], g: Grava): UndoOp[] {
  prepararMeses(d, novos, g.hoje);
  for (const n of novos) n.alvo = alvoDe(d, n);
  return naOrdem(novos).flatMap((n) => {
    if (ehConta(n.item)) return gravarConta(d, n, g);
    const { grava, linhas } = PODE[n.item.tipo as "G" | "E" | "R"], antes = new Map(linhas(d).map((x) => [x.id, txt(x)])), undo = grava(d, n, g);
    // (de uma vez só: a parte de outro mês, que já estava lá e só leva o nome novo, não é desta mudança)
    const dele = n.item.tipo === "G" && !adiante(n) ? d.incomes.find((x) => x.id === n.alvo)?.month : undefined;
    n.linhas = linhas(d).filter((x) => antes.get(x.id) !== txt(x) && !(dele && antes.has(x.id) && (x as Income).month !== dele)).map((x) => x.id);
    return undo;
  });
}
export const NAO_BATEU = "me manda de novo, uma coisa de cada vez, com o nome e o valor ou o dia";
const falhou = (qual: string): never => { console.warn(`[mudancas] conferência: ${qual}`); throw new Recusa(NAO_BATEU); };
/** As conferências 4 a 6, na cópia: a soma, só o que ela pediu mudou, e o desfazer devolve tudo. */
function simular(d: Doc, novos: Novo[], g: Grava): { base: Doc; feita: Doc } {
  const eraAssim = structuredClone(d);
  prepararMeses(eraAssim, novos, g.hoje);
  const ficouAssim = structuredClone(eraAssim), undo = aplicar(ficouAssim, novos, { ...g, caiu: [], marcar: (_d, _ref, _dia, marca) => marca() });
  // a parte que entrou noutro mês é conferida no lugar dela, e o resto como se tivesse caído no próprio ganho
  const deFora = novos.flatMap((n): DeFora[] => (n.fora || n.lugar?.id != null ? [{ de: n.alvo as number, fora: n.fora, ...(n.lugar && n.partes ? { volta: { lugar: n.lugar, valor: n.partes.reduce((s, p) => s + (p.caiu ? p.valor : 0), 0) } } : {}) }] : []));
  if (!deFora.every((x) => ficouNoLugar(eraAssim, ficouAssim, x))) falhou("a parte saiu do mês em que estava");
  const [base, feita] = deFora.length ? [numaLinhaSo(eraAssim, deFora), numaLinhaSo(ficouAssim, deFora)] : [eraAssim, ficouAssim];
  if (novos.some((n) => adiante(n) && n.feito)) falhou("de todo mês, nenhum fica como recebido");
  // (a parte que nasceu leva o último nome que vale no mês dela)
  const novas = feita.incomes.filter((y) => !base.incomes.some((x) => x.id === y.id)), nomes = novos.filter((n) => n.item.tipo === "G" && n.item.fixo && n.nome && n.nome !== n.item.nome && adiante(n)).sort((a, b) => b.desde.localeCompare(a.desde));
  if (novas.some((y) => { const de = umaParte(y.descricao)?.de, dela = de && nomes.find((n) => n.item.nome === de || n.nome === de), vale = dela && nomes.find((n) => n.serie === dela.serie && n.desde <= y.month); return vale && vale.nome !== de; })) falhou("uma parte ficou com o nome de antes");
  const antes = valores(base, g.hoje), esperado = [0, 0], ficou = [0, 0], valem = valemEm(base, novos);
  for (const [t, regra] of (["G", "E", "R"] as const).map((x) => [x, PODE[x]] as const)) {
    const deste = novos.filter((n) => n.item.tipo === t), eram = regra.linhas(base), sao = regra.linhas(feita);
    for (const x of eram) {
      const y = sao.find((k) => k.id === x.id), aqui = (valem.get(x.id) ?? []).filter((k) => k.n.item.tipo === t), dela = aqui.filter((k) => !k.soNome).map((k) => k.n), [vale, caiu] = antes.get(`${t}${x.id}`) ?? [0, 0], valor = dela.filter((n) => n.valor != null).pop()?.valor;
      if (!y) { if (!dela.some((n) => n.apaga)) falhou("sumiu uma linha que ela não pediu"); continue; }
      const [a, b] = [x, y] as unknown as Record<string, unknown>[], campos = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => txt(a[k]) !== txt(b[k]));
      const nome = aqui.map((k) => k.n.nome).filter(Boolean).pop();
      if (nome && t === "G" && !fold((y as Income).descricao).startsWith(fold(nome))) falhou("o nome novo não ficou em todos os meses");
      if (campos.some((k) => !dela.some((n) => regra.mexe(n).includes(k)) && !(k === "descricao" && aqui.length) && !(k === "acabou" && deste.some((n) => n.apaga && adiante(n) && mesmoNome((x as Income).descricao, base.incomes.find((i) => i.id === n.alvo)!.descricao))))) falhou(`mudou o que ela não pediu: ${campos.join(", ")}`);
      // no próprio item também: o que o app anota sozinho é o que ele anotaria, e não qualquer valor
      if (t === "G" && campos.length) { const certo = marcasCertas(x as Income, y as Income, dela, g.hoje), { marcou, adiou } = y as Income; if (marcou !== certo.marcou || Boolean(adiou) !== certo.adiou) falhou("a marca do app não é a que ele poria"); }
      const ele = dela.find((n) => n.alvo === x.id && !adiante(n)) ?? dela.find((n) => n.alvo === x.id), meio = dela.some((n) => n.apaga), partes = (ele?.partes ?? []).reduce((s, p) => s + (p.caiu ? p.valor : 0), 0);
      // quanto esta linha tem de valer agora: o que ela disse, ou o mesmo de antes
      const novo = meio ? caiu : valor ?? vale, inteira = vale > 0.004 && caiu >= vale - 0.004;
      esperado[0] += novo;
      esperado[1] += ele?.feito === "caiu" ? novo : ele?.feito === "voltou" ? partes : (inteira ? novo : caiu) + partes;
      // de um mês que ainda não chegou, só fica recebido o que ela disse que foi
      if (t === "G" && (y as Income).month > monthKeyOf(g.hoje) && comVista(feita, y as Income).recebido > caiu + 0.004 && !partes && !inteira) falhou("ficou recebido um que ainda não chegou");
    }
    const novas = sao.filter((y) => !eram.some((x) => x.id === y.id)).length;
    if (novas > deste.reduce((s, n) => s + (n.partes?.length ?? (n.mes != null && pelaMetade(n.item) ? 1 : 0)) * [...valem.values()].filter((l) => l.some((k) => k.n === n && !k.soNome)).length, 0)) falhou("nasceu uma linha a mais");
  }
  for (const [v, r] of valores(feita, g.hoje).values()) { ficou[0] += v; ficou[1] += r; }
  if (esperado.some((v, k) => Math.abs(v - ficou[k]) > 0.009)) falhou("a soma não bate");
  // o que tinha ido deste ganho para uma meta sai dela junto (repo.ts)
  const metas = novos.some((n) => (n.apaga || n.feito === "voltou") && base.incomes.some((i) => i.id === n.alvo && i.dono)) ? ["metas"] : [];
  const contas = novos.filter((n) => ehConta(n.item)), delas = tabelasDasContas(novos, (n) => ehConta(n.item)), errou = conferirContas(base, feita, contas, g.hoje);
  if (errou) falhou(errou);
  const doGanho = (x: Doc["aindaDevo"]) => txt(semOrdem(Object.fromEntries(Object.entries(x ?? {}).filter(([k]) => k.startsWith(refDoGanho(0).slice(0, -1)))))), certas = aindaDevoCerto(eraAssim, ficouAssim, valem, g.hoje);
  if (resto({ ...eraAssim, aindaDevo: certas }, [...metas, ...delas]) !== resto(ficouAssim, [...metas, ...delas]) || doGanho(certas) !== doGanho(ficouAssim.aindaDevo)) falhou("mudou outra coisa dela");
  if (inteiro(eraAssim) === inteiro(ficouAssim)) falhou("nada mudou");
  const volta = structuredClone(ficouAssim);
  for (const op of structuredClone(undo).reverse()) ops.applyUndo(volta, op);
  if (inteiro(volta) !== inteiro(eraAssim)) falhou("o desfazer não devolve tudo");
  return { base, feita };
}

// ───────── a resposta, com o que ficou gravado ─────────

const emData = (mes: string | null, dia: number | null) => (!mes ? "sem data" : dia ? `${dia} de ${mesDele(mes)}` : `${mesDele(mes)}, sem dia`);
/** Uma linha do dinheiro dela, como está gravada. */
interface NaConta { id: number | string; mes: string | null; dia: number | null; total: number; caiu: number; falta: number }
/** As contas da cópia pronta, que ninguém mais muda: a mesma leitura serve a todas as linhas da resposta. */
const lidas = new WeakMap<Doc, LinhaDeConta[]>();
function naConta(d: Doc, tipo: Tipo, hoje: string): NaConta[] {
  if (ehConta({ tipo })) { const l = lidas.get(d) ?? linhasDasContas(d, hoje); lidas.set(d, l); return l; }
  if (tipo === "E") return (d.emprestimos ?? []).map((e) => ({ id: e.id, mes: e.vence?.slice(0, 7) ?? null, dia: e.vence ? Number(e.vence.slice(8, 10)) : null, total: e.valor, caiu: e.devolvido, falta: emAberto(e) }));
  return d.incomes.filter((i) => !i.auto).map((i) => { const v = comVista(d, i); return { id: i.id, mes: i.month, dia: i.dia ?? null, total: v.ganho, caiu: v.recebido, falta: v.falta }; });
}
/** "A de dezembro fica como estava"; se ela já tinha mudado a de dezembro, e agora são as outras: "continua em R$ 220,00". Com mais de um mês até lá: "até janeiro". */
function oDeAgora(n: Novo & { desde: string }, antes: NaConta[], qualMes: (k: string) => string): string {
  const fala = FALA[lado(n.item)], la = !ehConta(n.item) ? undefined : (antes as LinhaDeConta[]).find((y) => y.rec === n.item.id && y.mes === n.fica), dele = la ?? (n.item.mes === n.fica ? n.item : undefined), assim = [n.valor != null && dele && Math.abs(dele.total - n.valor) < 0.005 ? `em ${money(n.valor)}` : "", n.dia != null && dele?.dia === n.dia ? `no dia ${n.dia}` : ""].filter(Boolean);
  if (n.doBotao && dele && !assim.length) assim.push(...(n.valor != null ? [`em ${money(dele.total)}`] : []), ...(n.dia != null && dele.dia ? [`no dia ${dele.dia}`] : []));
  if (assim.length === Number(n.valor != null) + Number(n.dia != null) && assim.length) return `. ${fala.o} de ${qualMes(n.fica!)} continua ${assim.join(", ")}`;
  return distancia(n.fica!, n.desde) > 1 && qualMes(n.fica!) === mesDele(n.fica!) ? `. Até ${mesDele(addMonths(n.desde, -1))}, fica como estava` : `. ${fala.o} de ${qualMes(n.fica!)} fica como estava`;
}
/** O que mudou num item. `era` e `ficou`: a linha de antes e as de depois, de onde saem os números e as datas da frase. */
interface Contado { nome: string; mudou: string; era?: NaConta; ficou: NaConta[] }
/** De quanto para quanto, de quando para quando, e até onde vale. Nada aqui sai do plano: é a conta de antes e a de depois. */
function contar(n: Novo, base: Doc, feita: Doc, hoje: string, novos: Novo[]): Contado {
  const x = n.item, atual = monthKeyOf(hoje), fala = FALA[lado(x)];
  if (x.tipo === "R") return { nome: `*${x.nome}*`, mudou: n.apaga && n.vale !== "so_este" ? "saiu do que você recebe" : `eu não espero mais em ${mesDele(atual)}. Quando cair, me diz quanto veio`, ficou: [] };
  const antes = naConta(base, x.tipo, hoje), era = antes.find((y) => y.id === n.alvo)!, quanto = ` (${money(era.falta > 0.004 ? era.falta : era.total)})`;
  // as linhas dele: a que muda e as que nasceram dela. (O de todo mês muda igual nos meses seguintes: quem confere é contaTudo)
  const ficou = naConta(feita, x.tipo, hoje).filter((y) => (y.id === n.alvo || (n.linhas!.includes(y.id) && !antes.some((k) => k.id === y.id))) && (!adiante(n) || y.mes === n.desde)).sort((a, b) => iso(a.mes ?? "9999-99", a.dia ?? 0).localeCompare(iso(b.mes ?? "9999-99", b.dia ?? 0)));
  if (seguePorNome(n, novos)) return { nome: `*${x.nome}*`, mudou: `agora é *${n.nome}*, de ${mesDele(era.mes!)} em diante`, era, ficou };
  // o que deixou de ser devido: ela fica sabendo o que houve com o saldo
  const deixou = x.tipo !== "E" || !base.saldos.length ? 0 : n.apaga ? era.falta : Math.max(0, r2(era.total - (n.valor ?? era.total))), saldo = deixou <= 0.004 ? "" : n.engano ? (mesmaSaida(base, base.emprestimos!.find((e) => e.id === n.alvo)!).saiuEm ? ". O seu saldo não muda: ele é o que você viu no banco" : `. Os ${money(deixou)} voltam para o seu saldo, porque não saíram`) : `. O seu saldo não muda, porque ${n.apaga && !pelaMetade(x) ? "esse dinheiro saiu" : `os ${money(deixou)} saíram`} de verdade`;
  if (n.apaga) {
    const fica = pelaMetade(x) ? `. Os ${money(era.caiu)} que já ${fala.ficam} ficam` : "";
    return { nome: `*${x.nome}*${quanto}`, mudou: `${!x.fixo || !n.vale ? (era.falta > 0.004 ? fala.fora : fala.foraPago) : n.vale === "so_este" ? `${fala.soEste} ${mesDele(era.mes!)}. Nos outros meses continua` : `${fala.nunca}, de ${mesDele(n.desde)} em diante${ehConta(x) && n.fica ? `. A de ${mesDele(n.fica)} fica como estava` : ""}`}${fica}${saldo}`, era, ficou };
  }
  const soma = (k: "total" | "caiu") => r2(ficou.reduce((s, y) => s + y[k], 0)), total = soma("total"), abertas = ficou.filter((y) => y.falta > 0.004), uma = abertas.length === 1 ? abertas[0] : ficou.length === 1 ? ficou[0] : undefined;
  // (o que já tinha caído inteiro, e só mudou de valor, não caiu nem voltou)
  const entrou = era.falta > 0.004 || abertas.length ? r2(soma("caiu") - era.caiu) : 0;
  const mudouTotal = Math.abs(total - era.total) > 0.004, mudouData = Boolean(uma && (uma.mes !== era.mes || uma.dia !== era.dia)), dito: string[] = [];
  const quando = (y: NaConta) => (n.vago && !(y.dia && iso(y.mes ?? atual, y.dia) >= hoje) ? "sem dia certo" : !y.mes ? "sem data" : y.mes < atual ? `de ${mesDele(y.mes)}` : `para ${emData(y.mes, y.dia)}`), /* (o dia que já passou não é de quando o resto vem) */ jaFoi = (y: NaConta) => !n.vago && y.mes === era.mes && y.dia === era.dia && y.mes === atual && y.dia != null && iso(y.mes, y.dia) < hoje, faltam = () => dito.push(`faltam *${money(uma!.falta)}*${jaFoi(uma!) ? "" : `, ${quando(uma!)}`}`);
  if (n.nome && n.nome !== x.nome) dito.push(`agora é *${n.nome}*`);
  if (mudouTotal) dito.push(`de ${money(era.total)} para *${money(total)}*`);
  const foiParte = n.feito === "voltou" && Boolean(n.partes?.some((p) => p.caiu));
  if (foiParte) dito.push(`${fala.pagou} *${money(soma("caiu"))}*`);
  else if (entrou < -0.004) dito.push(fala.voltou);
  else if (entrou > 0.004 && abertas.length) dito.push(`${fala.pagou} *${money(mudouTotal ? soma("caiu") : entrou)}*`);
  const de = uma && era.mes === uma.mes && era.dia && uma.dia ? `do dia ${era.dia} para` : era.mes ? `de ${emData(era.mes, era.dia)} para` : "para";
  if (abertas.length > 1) dito.push(abertas.map((y) => `*${money(y.falta)}* ${quando(y)}`).join(", "));
  else if (entrou > 0.004 && !abertas.length) dito.push(ehConta(x) ? fala.inteiro : mudouData || n.disseQuando ? `caiu em *${emData(ficou[ficou.length - 1].mes, ficou[ficou.length - 1].dia)}*` : "já caiu");
  // o que falta não é o que o título diz: vai com o valor
  else if (uma && uma.falta > 0.004 && (entrou > 0.004 || foiParte || (era.caiu > 0.004 && Math.abs(uma.falta - era.falta) > 0.004 && (mudouData || (era.falta > 0.004 && entrou < -0.004))))) faltam();
  else if (mudouData) dito.push(`${de} *${emData(uma!.mes, uma!.dia)}*`);
  // (o mês com valor próprio, no meio dos que mudam: ela respondeu que ele não muda)
  if (!dito.length && n.valor != null && novos.some((k) => k !== n && k.serie === n.serie && adiante(k) && k.desde < (n.item.mes ?? ""))) dito.push("continua assim");
  const repete = x.fixo && n.vale && (mudouTotal || (!entrou && mudouData) || (!entrou && abertas.length > 1)) && (adiante(n) || ficou.every((y) => y.mes === era.mes));
  // o mês seguinte tinha outro valor inteiro, e as partes dele são outras (a não ser que ela tenha dito outra coisa dele, que tem a linha dela)
  const seguinte = !adiante(n) || !n.partes || novos.some((k) => k !== n && k.serie === n.serie && (adiante(k) ? k.desde : k.item.mes) === addMonths(n.desde, 1)) ? [] : naConta(feita, x.tipo, hoje).filter((y) => y.mes === addMonths(n.desde, 1) && n.linhas!.includes(y.id)), outras = seguinte.some((y) => !ficou.some((z) => z.dia === y.dia && Math.abs(z.total - y.total) < 0.005)) ? `. Nos outros meses, ${eLista(seguinte.map((y) => `*${money(y.total)}* dia ${y.dia ?? "?"}`))}` : "";
  if (n.volta != null) return { nome: `*${n.nome ?? x.nome}*`, mudou: `em ${mesDele(n.desde)} ${n.volta ? "volta" : "passa"} ${n.valor != null ? `a *${money(total)}*` : ""}${n.valor != null && n.dia != null ? " e " : ""}${n.dia != null ? `para o *dia ${uma?.dia ?? n.dia}*` : ""}`, era, ficou };
  // (a de uma vez por ano muda no ano que vem: "de dezembro de 2027 em diante")
  const comAno = Boolean(n.fica) && n.fica!.slice(5) === n.desde.slice(5), qualMes = (k: string) => `${mesDele(k)}${comAno ? ` de ${k.slice(0, 4)}` : ""}`;
  const ate = !repete ? "" : adiante(n) ? `, de ${qualMes(n.desde)} ${n.ate ? `a ${mesDele(n.ate)}` : "em diante"}${outras}${n.fica ? oDeAgora(n, antes, qualMes) : ""}` : `, só em ${mesDele(era.mes!)}`;
  const naFatura = x.tipo !== "F" || !abertas.some((y) => y.mes !== era.mes) ? "" : `. No banco ela continua vencendo dia ${era.dia ?? "de sempre"}, e o que ficar sem pagar lá tem juros`, outroMes = ehConta(x) && x.fixo && !naFatura && abertas.some((y) => y.mes !== era.mes) ? ". Nos outros meses não muda" : "";
  // o de um mês que ainda vem (e a conta que ficou para trás) diz de qual é, se o resto da frase não disser
  const acabou = dividaAcabou(base, feita, n) ? ". Era a última: essa dívida acabou, e a parcela sai das contas daqui para a frente" : "";
  const mudou = `${dito.join(", ")}${ate}${outroMes}${naFatura}${saldo}${acabou}`, deQual = !adiante(n) && era.mes && (ehConta(x) ? era.mes !== atual && !DE_UM_MES.test(fold(x.nome)) : x.fixo && era.mes > atual) && (n.sobrou || !mudou.includes(mesDele(era.mes))) ? ` de ${mesDele(era.mes)}` : "";
  // (a conta que já tinha uma parte paga: o número do título é o que faltava, e não o valor dela)
  const valor = ehConta(x) && era.falta > 0.004 && era.caiu > 0.004 ? ` (${entrou > 0.004 ? "faltavam" : "faltam"} ${money(era.falta)})` : quanto;
  return { nome: `*${x.nome}*${deQual}${mudouTotal ? "" : valor}`, mudou, era, ficou };
}
/**
 * A conferência 7, uma só, para a resposta e para a pergunta: o texto conta tudo que mudou no que falta receber? Cada valor e cada data
 * que ficou gravado está escrito, e a soma de cada mês (o seguinte ao último também, que nasce copiando) muda só o que está escrito.
 */
function contaTudo(novos: Novo[], linhas: Contado[], base: Doc, feita: Doc, hoje: string) {
  const [a, b] = [base, feita].map((d) => { const x = structuredClone(d), ultimo = x.months.map((m) => m.key).sort().pop(); if (ultimo && novos.some((n) => n.item.fixo)) ops.ensureMonth(x, addMonths(ultimo, 1)); return x; });
  const mudou = new Map<string, number>(), soma = (k: string, v: number) => mudou.set(k, (mudou.get(k) ?? 0) + v), onde = (t: Tipo, y: NaConta) => `${ehConta({ tipo: t }) ? "C" : t}${y.mes ?? ""}`;
  for (const t of ["G", "E", ...(novos.some((n) => ehConta(n.item)) ? ["C" as const] : [])] as const) { for (const y of naConta(b, t, hoje)) soma(onde(t, y), y.falta); for (const y of naConta(a, t, hoje)) soma(onde(t, y), -y.falta); }
  novos.forEach((n, k) => {
    const { nome, mudou, era, ficou } = linhas[k], t = n.item.tipo, texto = `${nome}: ${mudou}`, total = r2(ficou.reduce((s, y) => s + y.total, 0));
    if (!mudou.trim()) falhou("o texto não diz o que mudou");
    if (!era || seguePorNome(n, novos)) return;
    soma(onde(t, era), era.falta);
    for (const y of ficou) {
      soma(onde(t, y), -y.falta);
      if (n.apaga || y.falta <= 0.004) continue;
      if (Math.abs(y.falta - era.falta) > 0.004 && ![y.falta, total].some((v) => texto.includes(money(v)))) falhou("o texto não diz quanto falta");
      if ((y.mes !== era.mes || y.dia !== era.dia) && !(n.vago && texto.includes("sem dia certo")) && !texto.includes(y.mes && y.mes < monthKeyOf(hoje) ? mesDele(y.mes) : emData(y.mes, y.dia))) falhou("o texto não diz para quando");
    }
  });
  // daqui em diante: os outros meses mudam igual ao primeiro, até a mudança seguinte
  const daqui = novos.some((n) => ehConta(n.item)) ? (naConta(a, "C", hoje) as LinhaDeConta[]) : [];
  for (const [id, l] of valemEm(a, novos, daqui)) {
    const y = novos.some((n) => n.alvo === id) ? undefined : daqui.find((x) => x.id === id), delas = l.map((k) => k.n);
    if (y && y.falta > 0.004) soma(`C${y.mes}`, delas.some((n) => n.apaga) ? y.falta : y.total - (delas.filter((n) => n.valor != null).pop()?.valor ?? y.total));
    const i = novos.some((n) => n.alvo === id && !seguePorNome(n, novos)) ? undefined : a.incomes.find((x) => x.id === id), dela = l.filter((k) => !k.soNome).map((k) => k.n);
    if (!i || !dela.some(adiante)) continue;
    const { falta } = comVista(a, i);
    soma(`G${i.month}`, dela.some((n) => n.apaga) ? falta : falta - (dela.filter((n) => n.valor != null).pop()?.valor ?? falta));
  }
  for (const y of saemComElas(a, b, novos, hoje)) soma(`C${y.mes}`, y.falta);
  const errado = [...mudou].find(([, v]) => Math.abs(v) > 0.009);
  if (errado) falhou(`o que falta receber mudou em ${errado[0]}, e o texto não conta`);
}
export const FALTOU: Record<Exclude<Plano["naoDeu"], "">, string> = {
  condicao: "eu ainda não guardo pedido com “se”. Quando acontecer, me avisa aqui que eu mudo na hora",
  juntar: "juntar duas coisas numa só eu ainda não faço. Dá para tirar uma e mudar o valor da outra",
  fora_da_lista: "não achei isso no que você tem anotado. Me diz o nome ou o valor?",
  pagar_por_ela: "pagar, transferir e cobrar é com você. Quando fizer, me avisa que eu marco",
  outro: "isso eu ainda não faço por aqui",
};
/** O que não deu, e a coisa perto que ele oferece ("dá para tirar só o mês em que não vem"). Uma frase que diz que fez, ou que vai fazer, não passa. */
export function coisaPerto(fala: string | undefined, p: PedidoDePlano): string | null {
  const f = fold(fala ?? "");
  if (!p.plano.naoDeu || p.plano.mudancas.length || p.comOutras) return null;
  return /\bda (?:pra|para)\b|\bposso\b|\bconsigo\b|\bme (?:diz|fala|avisa|conta|manda)\b|\bquer que\b|\bprefere\b|\?\s*$/.test(f) && !/\b(?:combinado|pronto|feito|vou|ja (?:mudei|fiz)|(?:mud|pass|junt|tir|troqu|coloqu|bot|deix|marqu|anot|apagu)ei|fiz|pus|eu (?:passo|mudo|junto|tiro|troco|deixo|boto|coloco))\b/.test(f) ? fala!.trim() : null;
}
/** "Trocar o nome dessa dívida eu não consigo": a frase de quem leu já diz o que não foi feito. ("Não dá para gastar tanto" é conselho.) */
const DIZ_O_QUE_NAO_DA = /\bnao (?:da(?! (?:pra|para) (?:gastar|comprar|sair|ir|fazer milagre))|faco|consigo|guardo|mexo|posso|troco|mudo|junto|tenho como)\b/;
/** A frase de quem leu já diz o que não dá ("de dois em dois meses eu não faço")? Então o "isso eu ainda não faço" do app é repetido. */
export const comOQueNaoDa = (reply: string, perto: string, p: PedidoDePlano) => { const f = fold(perto), dele = recusa(p); return reply.includes(dele) && (DIZ_O_QUE_NAO_DA.test(f) || (p.plano.naoDeu === "outro" && /\bnao sei\b/.test(f)) || (p.plano.naoDeu === "pagar_por_ela" && /\b(?:pag|transf|cobr)\w*\b.*\bcom voce\b/.test(f))) ? reply.replace(dele, perto) : reply; };
/** O mesmo, com outra coisa feita: a frase de quem leu vai junto, e o "Uma parte eu não fiz" do app seria dizer duas vezes. */
export function semORepetido(reply: string, fala: string | undefined): string {
  if (!DIZ_O_QUE_NAO_DA.test(fold(fala ?? ""))) return reply;
  const sai = ["Uma parte eu não fiz", "O resto eu não fiz"].flatMap((q) => [FALTOU.outro, FALTOU.fora_da_lista, FALTOU.juntar].map((x) => comPonto(`${q}: ${x}`))).find((x) => reply.includes(x));
  return sai ? reply.split(/\n\n/).map((x) => x.replace(sai, "").trim()).filter(Boolean).join("\n\n") : reply;
}
/** O que ele faz de parecido, sem oferecer o que ela acabou de pedir ("a faxina passa pra quinta": o dia, não). */
function daParaFazer(texto: string): string {
  const f = fold(texto), pediu = (re: RegExp) => re.test(f), sabe = [...(pediu(/\b(?:valor|preco|custa|reais|r\$)\b/) ? [] : ["o valor"]), ...(pediu(/\b(?:dias?|data|segunda|terca|quarta|quinta|sexta|sabado|domingo|semanas?|quinzen\w*|vence\w*|vencimento)\b/) ? [] : ["o dia"]), ...(pediu(/\b(?:mes|meses|bimestr\w*|trimestr\w*)\b/) ? [] : ["o mês"]), ...(pediu(/\b(?:nome|chama\w*|renome\w*)\b/) ? [] : ["o nome"])];
  return sabe.length ? `Dá para mudar ${sabe.length > 1 ? `${sabe.slice(0, -1).join(", ")} ou ${sabe[sabe.length - 1]}` : sabe[0]}, e tirar.` : "Dá para tirar.";
}
/** O "não" de um pedido que ele ainda não faz: uma frase, com o que dá para fazer no lugar. */
function naoFaco(texto: string): string {
  const f = fold(texto);
  if (/\b(?:dois em dois|duas em duas|2 em 2|tres em tres|3 em 3|quatro em quatro|seis em seis) (?:meses|mes)\b|\bbimestr\w*|\btrimestr\w*|\bsemestr\w*|\bmes sim\b.*\bmes nao\b/.test(f)) return "Conta que não vem todo mês eu ainda não faço. Dá para tirar só o mês em que ela não vem.";
  if (/\bmetade\b.*\b(?:cartao|credito|debito|pix|dinheiro)\b.*\b(?:metade|resto|outra)\b.*\b(?:cartao|credito|debito|pix|dinheiro)\b/.test(f)) return "Dividir o mesmo gasto entre cartão e Pix eu ainda não faço. Dá para tirar e mandar os dois, cada um com o seu valor.";
  if (/\b(?:pass|pod|jog|bot|coloc|vai|foi|lanc|muda)\w*\b.*\b(?:cartao|credito|fatura)\b/.test(f)) return "Passar para o cartão eu ainda não faço. Dá para tirar daqui e mandar de novo, com *no cartão* no fim.";
  if (/\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)s?\b/.test(f)) return "Mudar o dia da semana eu ainda não faço. Dá para tirar e mandar de novo, assim: *faxina 100 toda quinta*.";
  return `${comPonto(maiuscula(FALTOU.outro))} ${daParaFazer(texto)}`;
}
/** A resposta inteira, quando nada do pedido dá: a frase de quem leu, se ela já diz o que não dá e o que dá; senão, a do app. */
function recusa(p: PedidoDePlano): string {
  return p.plano.naoDeu === "outro" ? naoFaco(p.texto) : comPonto(maiuscula(FALTOU[p.plano.naoDeu as Exclude<Plano["naoDeu"], "">]));
}
export const maiuscula = (t: string) => t.replace(/^\p{Ll}/u, (l) => l.toUpperCase()), comPonto = (t: string) => (/[?.]$/.test(t) ? t : `${t}.`);

// ───────── a porta de entrada ─────────

/** O plano, como cada item estava na lista que o cérebro leu, e o que ela escreveu. */
export interface PedidoDePlano { /** o pagamento de que se pergunta "Foi em qual cartão?": o botão vale para ele, mesmo com outra anotação depois */ gasto?: number; /** o gasto novo do mesmo assunto, que veio como ação: o "mais 40" da frase é ele */ aParte?: { valor: number; data: string }[]; /** o que ela pediu junto e é do mesmo assunto da pergunta: só é feito com a resposta */ juntas?: Intent[]; /** a parte de quem divide a conta já foi oferecida: não oferece outra vez */ jaOfereci?: true; /** a mesma mensagem ainda vai perguntar outra coisa: não oferece nada */ semOferta?: true; /** os dias ("20") que ela disse para outra coisa da mesma mensagem */ diasDeOutra?: string[]; plano: Plano; vistos: Record<string, string>; texto: string; conversa: string[]; /** quem leu foi o modelo leve */ leve?: true; /** a mesma mensagem fez outra coisa: "não mudei nada" não seria verdade */ comOutras?: true; /** de dois com o mesmo nome, ela já disse qual */ sei?: true; /** ela já confirmou que é isso mesmo, ainda que a frase dissesse o contrário */ certeza?: true; /** a pergunta de antes, do mesmo item, ela não respondeu: o que estava nela veio junto, e isto é o que ela tinha escrito */ juntou?: string; /** o valor pode ser desta outra coisa, que ela acabou de anotar: pergunta antes */ ou?: { nome: string; valor: number }; /** ela disse sim ao que está escrito aqui */ viu?: string; /** e aos que são de outro mês */ todos?: true; /** da parte que já estava como recebida, por código: caiu mesmo? */ parte?: Record<string, SeCaiu>; /** o plano põe este valor no lugar do que já tinha caído: ela confirma antes */ troca?: { codigo: string; para: number }; /** o que dizer antes do que mudou */ diz?: string; /** a outra parte da mesma mensagem já foi feita: esta não é a mesma frase de novo */ resto?: true; /** as linhas dessa outra parte: o número que é delas não é desta */ feitas?: Mudanca[]; /** "não, foram 250": acerta o pagamento que ela acabou de contar (corrigeUltimo.ts) */ corrige?: true }
/** Fica em `esperando.plano` até o "sim" dela (24 h). `dia`: só falta o dia do que já mudou de mês. `nao`: o que dizer quando ela deixa como está. */
export interface PlanoEsperando { pergunta: string; opcoes: { texto: string; pedido: PedidoDePlano }[]; dia?: PedidoDePlano; /** um número sozinho também responde: ele entra no "{v}" destas linhas */ quanto?: PedidoDePlano; /** os números da dívida nova, juntos ou um só: entram no "{r}" destas linhas */ nova?: PedidoDePlano; nao?: string; /** a pergunta é se a parte deste caiu mesmo: a primeira opção é o sim, a segunda é o não */ parte?: EmDuvida; /** e as dos outros do mesmo pedido, já respondidas ou não */ partes?: EmDuvida[]; /** a frase dela já negava: "não, ainda não paguei" é o não */ negou?: true; /** ela já disse que não sabe */ naoSabe?: true; /** a pergunta é se é mesmo a primeira opção: "sim", "foi isso mesmo" e "foi tudo" são ela */ sim?: true; /** a pergunta é de qual dos de mesmo nome ela fala: o que cada um tem de diferente, na ordem das opções */ qual?: { valor: number; dia: number | null; pedido: PedidoDePlano }[]; todas?: PedidoDePlano; /** a pergunta é se o valor é no lugar do que estava (a primeira opção) ou a mais */ troca?: true; /** já mudou, e isto oferece o contrário: o de só um mês em todos ("todos"), ou o de todos só neste ("este"). "Ok" e "não" soltos não mudam mais nada */ oferta?: "todos" | "este"; /** o que os botões desta dizem depois do "·" */ de?: string; /** o que ela pediu já foi feito, e isto é só o que falta saber */ jaFez?: true }
/** Uma pergunta com botões, guardada por 24 h: o botão de uma que ficou para trás responde a ela, e nunca à última. `foi`: já respondida. */
export interface PerguntaDoPlano { de: string; em: string; plano: PlanoEsperando; foi?: true }
export interface RespostaDoPlano { texto: string; /** mexeu numa coisa só: qual */ item?: { id: string; nome: string }; /** o fim de `texto`, quando ela precisa responder: com outra coisa na mensagem, vai por último */ pergunta?: string; undo: UndoOp[]; feito?: string; /** mexeu no dinheiro do mês (e não só em quem deve a ela) */ noMes?: boolean; /** o dinheiro que caiu com isto */ caiu?: CaiuAgora[]; /** o que entra junto, na frase que ela escreveria: "emprestei 148 para minha mãe" */ anota?: string[]; botoes?: { titulo: string; texto: string }[] }

const vistosDe = (itens: ItemDela[]) => Object.fromEntries(itens.map((i) => [i.codigo, i.marca]));
/** O que o cérebro escreveu errado (código, forma): é só isso que uma segunda volta conserta. */
export function problemaDoPlano(plano: Plano, itens: ItemDela[], hoje: string): string | null {
  try { lerPlano(plano, { hoje, itens, dito: oQueDisse("", [], hoje), duvidas: [], jaAssim: [], naoDeve: [] }); return null; } catch (e) { return e instanceof Recusa && e.formato ? e.message : null; }
}
export const pedidoDoPlano = (plano: Plano, itens: ItemDela[], texto: string, conversa: string[]): PedidoDePlano => ({ plano, vistos: vistosDe(itens.filter((i) => plano.mudancas.some((m) => m.itens.some((x) => acharItem(x, [i, ...itens.filter((y) => y.resto?.codigo === i.codigo)]))))), texto: texto.slice(0, 1_500), conversa: conversa.slice(-3).map((x) => x.slice(0, 500)) });

/** O que o cérebro mandou junto com o plano. `sobrou`: a frase que não está na lista do app (comandos.ts). */
export interface JuntoDoPlano { acoes: Intent[]; comando?: string; sobrou?: string; /** o que o app perguntou a ela, e as contas de toda semana: na resposta ao "já pagou?", é o mês da conta, e não uma semana */ dela?: Pick<Doc, "esperando" | "recurring">; agora?: Date }
/**
 * A conta de toda semana é paga uma semana de cada vez, e o preço dela é o de cada vez: isso o app já faz (parteDaConta.ts), e o plano, que só
 * conhece a conta do mês, daria o mês inteiro por pago. Sai dele e vira o pedido de sempre. O que o app não faz fica no plano, que diz que não faz.
 */
function deTodaSemana(plano: Plano, itens: ItemDela[], junto: JuntoDoPlano, texto: string, hoje: string): { plano: Plano; junto: JuntoDoPlano } {
  const atual = monthKeyOf(hoje), pedidos: Intent[] = [], reais = (t: string) => (/^\s*(?:r\$\s*)?\d[\d.,]*\s*$/i.test(t) ? parseValor(t) : null);
  let { mudancas } = plano, { acoes, comando, sobrou } = junto;
  for (const x of itens.filter((i) => i.semana)) {
    const ela = (i: string) => acharItem(i, itens)?.codigo === x.codigo, linhas = mudancas.filter((m) => m.itens.some(ela)), [m] = linhas, campo = (c: Mudanca["campo"]) => linhas.find((y) => y.faz === "mudar" && y.campo === c);
    if (!linhas.length) continue;
    const feito = campo("feito")?.para.trim(), preco = campo("valor"), v = preco ? reais(preco.para) : null, parte = linhas.length === 1 && m.faz === "dividir" ? parseValor(m.para.match(/^\s*(\d[\d.,]*) (?:pag[oa]|caiu)\s*;\s*(?:o )?resto\s*$/i)?.[1] ?? "") : null;
    const mesmaConta = (i: Intent) => ["pagar", "gasto", "corrigir", "contaFixa", "contaStatus"].includes(i.kind) && mesmoAssunto("descricao" in i ? i.descricao ?? "" : "conta" in i ? i.conta ?? "" : "", x.nome), dela = acoes.filter(mesmaConta);
    const pagar = (valor: number | null, mais: object = {}): Intent => ({ kind: "pagar", descricao: x.nome, valor, data: feito && DATA.test(feito) && feito <= hoje ? feito : hoje, ...(x.mes && (x.mes < atual || (x.mes > atual && falouDoMes(x.mes, fold(texto), atual))) ? { mesCerto: x.mes } : {}), ...mais });
    const dito = v ?? dela.reduce<number | null>((a, i) => a ?? ("valor" in i && typeof i.valor === "number" ? i.valor : null), null), pagou = feito && feito !== "nao" && linhas.length === 1 + Number(Boolean(preco)) && (!preco || v != null) ? pagar(dito) : null;
    // "paguei tudo", "a faxina do mês": o mês inteiro, e isso o plano faz
    if (pagou && dito == null && !quantasSemanas([pagou], texto, junto.dela ?? { recurring: [] }, junto.agora).some((i) => i.kind === "pagar" && i.semanas)) continue;
    const pedido = parte ? pagar(parte, { parte: true }) : pagou ?? (linhas.length === 1 && v != null && preco!.vale === "daqui_em_diante" && preco!.desde.slice(0, 7) <= atual ? { kind: "corrigir" as const, alvo: "conta_fixa" as const, descricao: x.nome, valor: null, mes: null, dia: null, valorNovo: v, descricaoNova: null } : null);
    if (!pedido) continue;
    pedidos.push(pedido); acoes = acoes.filter((i) => !dela.includes(i));
    const outras = (frases?: string) => frases?.split(/\s*;\s*/).filter((f) => { const [i, ...mais] = parseMessage(f, hoje); return !i || mais.length > 0 || !mesmaConta(i); }).join("; ") || undefined;
    comando = outras(comando); sobrou = outras(sobrou);
    mudancas = mudancas.map((y) => ({ ...y, itens: y.itens.filter((i) => !ela(i)) })).filter((y) => y.itens.length);
  }
  return pedidos.length ? { plano: { ...plano, mudancas }, junto: { ...junto, acoes: [...pedidos, ...acoes], comando, sobrou } } : { plano, junto };
}
/** O que o app sabe fazer com uma frase que não está na lista, se a entendeu inteira ("emprestei 100 para o Wesley, devolve dia 30"). */
const SEI_FAZER = new Set<Intent["kind"]>(["emprestimo", "devolucao", "recebimento", "ganhoFixo", "gasto", "compromisso", "pagar"]);
/** O pedaço da mensagem dela que pede isto: a frase do app ("cancela", "tira o 2") é de dentro, e ela não lê. Vazio: não dá para saber qual é. */
function comoElaDisse(frase: string, texto: string): string {
  const quais = tokens(frase), pedacos = texto.split(/\n+|[.;!?](?!\d)|,(?!\d)|\s+e\s+(?=\S+ \S)/).map((p) => ({ p: p.trim(), n: quais.filter((q) => tokens(p).some((t) => t === q || casa(q, t))).length }));
  const [melhor] = [...pedacos].sort((x, y) => y.n - x.n);
  return melhor?.n && quais.length > 1 ? nomeLimpo(melhor.p).replace(/[?.!]+$/, "") : "";
}
/**
 * O que veio junto do plano. O mesmo dinheiro não entra nem muda duas vezes: o que o plano já faz sai; o que é do mesmo item, e o plano
 * não faz, entra nele ("a comissão agora é 900 e chama bônus"). O resto roda: `antes` ou `depois` dele, e o que não dá é dito. Nada some.
 */
export function juntarAoPlano(veio: JuntoDoPlano, lido: Plano, itens: ItemDela[], texto: string, hoje: string): { plano: Plano; antes: Intent[]; depois: Intent[]; comando?: string } {
  const { plano, junto } = deTodaSemana(lido, itens, veio, texto, hoje);
  const l: Leitura = { hoje, itens, dito: oQueDisse(texto, [], hoje), duvidas: [], jaAssim: [], naoDeve: [], todos: true }, extra: Mudanca[] = [], antes: Intent[] = [], depois: Intent[] = [], naoFiz: string[] = [];
  let novos: Novo[] = [];
  try { novos = lerPlano(plano, l); } catch (e) { if (!(e instanceof Recusa)) throw e; }
  const perto = (a: number, b: number | undefined) => b != null && Math.abs(a - b) < 0.005, tem = (nome: string, t: string) => tokens(nome).some((x) => casa(x, t));
  /** o item do plano de que se fala: o nome inteiro dele está no que foi dito. `quase`: só uma parte do nome.
   * O mesmo item pode estar em duas linhas ("caiu hoje, e a partir de janeiro é 3500"): `esse` diz qual delas é a que interessa. */
  const doPlano = (dito: string, esse: (n: Novo) => boolean = () => true, lado: (n: Novo) => boolean = () => true) => {
    const deles = novos.filter(lado), um = (l: Novo[]) => l.find(esse) ?? l[0], n = um(deles.filter((k) => tokens(k.item.nome).length > 0 && tokens(k.item.nome).every((t) => tem(dito, t)))), quase = n ?? um(deles.filter((k) => mesmoAssunto(dito, k.item.nome)));
    return quase && { n: quase, certo: Boolean(n) };
  };
  const poe = (n: Novo, m: Partial<Mudanca>) => { extra.push({ faz: "mudar", itens: [citar(n.item)], campo: "", para: "", vale: n.vale, desde: adiante(n) ? n.desde ?? "" : "", ...m }); };
  const caiu = (n: Novo) => n.feito === "caiu" || Boolean(n.partes?.some((p) => p.caiu));
  /** o mesmo, do que ela paga: a conta paga pelo plano não é paga de novo, nem vira um gasto */
  const verConta = (i: Intent): "feito" | "nada" | "depois" => {
    const nome = i.kind === "pagar" || i.kind === "gasto" ? i.descricao : i.kind === "contaStatus" || i.kind === "valorDaConta" || i.kind === "contaFixa" ? i.conta : i.kind === "corrigir" || i.kind === "apagar" ? i.descricao ?? "" : i.kind === "mudarDia" && i.nomes.length === 1 ? i.nomes[0] : "";
    const mes = i.kind === "pagar" ? i.mesCerto ?? i.mesDito : undefined, alvo = nome ? doPlano(nome, (k) => (mes ? k.item.mes === mes : i.kind === "pagar" || i.kind === "gasto" ? caiu(k) : i.kind === "apagar" ? Boolean(k.apaga) : i.kind === "contaStatus" && i.tipo === "naoPaguei" ? k.feito === "voltou" : k.valor != null), (k) => ehConta(k.item)) : undefined, n = alvo?.n;
    if (!n || (mes && n.item.mes !== mes)) return "nada";
    const pagos = [n.item.falta, n.item.total, n.valor, ...(n.partes ?? []).filter((p) => p.caiu).map((p) => p.valor)], mudaData = n.mes != null || n.dia != null || Boolean(n.partes?.some((p) => p.mes));
    if (i.kind === "gasto") return caiu(n) && alvo!.certo && !i.noCartao && pagos.some((v) => perto(i.valor, v)) ? "feito" : "nada";
    if (i.kind === "pagar") {
      if (caiu(n) && (i.valor == null || pagos.some((v) => perto(i.valor!, v)))) return "feito";
      if (!alvo!.certo || n.apaga || n.feito === "voltou") return "depois";
      if (caiu(n)) { naoFiz.push(`${money(i.valor!)} de ${n.item.nome}, porque essa eu já marquei como paga. Se é outro pagamento, me manda só ele`); return "feito"; }
      if (i.valor != null && n.valor != null && !perto(i.valor, n.valor)) return "depois";
      if (i.valor != null && n.valor == null && !perto(i.valor, n.item.falta)) poe(n, { campo: "valor", para: String(i.valor) });
      poe(n, { campo: "feito", para: "sim", vale: "", desde: "" });
      return "feito";
    }
    if (i.kind === "contaStatus") {
      if (i.tipo === "naoPaguei") { if (n.feito === "voltou") return "feito"; if (caiu(n) || !alvo!.certo) return "depois"; poe(n, { campo: "feito", para: "nao", vale: "", desde: "" }); return "feito"; }
      return (i.tipo === "adiar" && mudaData) || (i.tipo === "parte" && n.partes) ? "feito" : i.tipo === "pergunta" ? "nada" : "depois";
    }
    if (i.kind === "mudarDia") return mudaData ? "feito" : "depois";
    if (i.kind === "valorDaConta" || i.kind === "contaFixa") {
      if (i.kind === "contaFixa" && (i.parcelas || i.semana != null || i.anual || !n.item.fixo)) return "depois";
      const dia = i.kind === "contaFixa" ? i.dia : null;
      if (!perto(i.valor, n.valor ?? n.item.total)) { if (n.valor != null || !alvo!.certo) return "depois"; poe(n, { campo: "valor", para: String(i.valor) }); }
      if (dia != null && dia !== (n.dia ?? n.item.dia)) { if (mudaData || !alvo!.certo) return "depois"; poe(n, { campo: "dia", para: String(dia) }); }
      return "feito";
    }
    if (i.kind === "apagar") { if (n.apaga) return "feito"; if (!alvo!.certo) return "depois"; poe(n, { faz: "apagar" }); return "feito"; }
    if (i.kind !== "corrigir") return "nada";
    if ((i.valorNovo != null && n.valor != null && !perto(i.valorNovo, n.valor)) || (i.descricaoNova && n.nome && !mesmoNome(i.descricaoNova, n.nome))) return "depois";
    const muda: Partial<Mudanca>[] = [...(i.valorNovo != null && n.valor == null && !n.partes ? [{ campo: "valor" as const, para: String(i.valorNovo) }] : []), ...(i.descricaoNova && !n.nome ? [{ campo: "nome" as const, para: i.descricaoNova }] : [])];
    if (muda.length && !alvo!.certo) return "depois";
    for (const m of muda) poe(n, m);
    return "feito";
  };
  /** já está no plano? `nada`: não é dele, e segue o caminho de sempre */
  const ver = (i: Intent, frase: string): "feito" | "nada" | "depois" => {
    // (o que é anotado como gasto ou ganho não é a conta de mesmo nome)
    if (["pagar", "gasto", "contaStatus", "valorDaConta", "contaFixa", "mudarDia"].includes(i.kind) || ((i.kind === "corrigir" || i.kind === "apagar") && (i.alvo === "conta_fixa" || (!i.alvo && !doPlano(i.descricao ?? "", undefined, (k) => !ehConta(k.item)))))) return verConta(i);
    const nome = i.kind === "recebimento" ? i.de : i.kind === "devolucao" ? i.pessoa : i.kind === "corrigir" || i.kind === "apagar" || i.kind === "ganhoFixo" ? i.descricao ?? "" : "";
    const alvo = nome && !((i.kind === "corrigir" || i.kind === "apagar") && !frase && i.alvo && i.alvo !== "ganho") ? doPlano(nome, (k) => i.kind === "recebimento" || i.kind === "devolucao" ? caiu(k) : i.kind === "apagar" ? Boolean(k.apaga) : i.kind === "ganhoFixo" ? k.valor != null && perto(i.valor, k.valor) : i.kind === "corrigir" && i.valorNovo != null && k.valor != null && perto(i.valorNovo, k.valor), (k) => !ehConta(k.item)) : undefined, n = alvo?.n;
    if (!n) return "nada";
    if (i.kind === "recebimento" || i.kind === "devolucao") {
      if (!caiu(n)) return "depois";
      const partes = (n.partes ?? []).filter((p) => p.caiu).map((p) => p.valor);
      if (i.valor == null || [n.item.falta, n.item.total, n.valor, ...partes].some((v) => perto(i.valor!, v))) return "feito";
      // outro valor, com o mesmo nome: anotar de novo contaria duas vezes
      if (!alvo!.certo) return "depois";
      naoFiz.push(`${money(i.valor)} de ${n.item.nome}, porque esse eu já marquei como recebido. Se é outro dinheiro, me manda só ele`);
      return "feito";
    }
    if (i.kind === "ganhoFixo") {
      // "vai me dar mais 200 dia 20" é dinheiro novo; o de todo mês, com o valor do plano, é o mesmo
      if (i.parcelas || !n.item.fixo) return "depois";
      if (!perto(i.valor, n.valor ?? n.item.total)) { if (n.valor != null || !alvo!.certo) return "depois"; poe(n, { campo: "valor", para: String(i.valor) }); }
      if (i.dia != null && i.dia !== (n.dia ?? n.item.dia)) { if (n.dia != null || !alvo!.certo) return "depois"; poe(n, { campo: "dia", para: String(i.dia) }); }
      return "feito";
    }
    if (i.kind === "apagar") { if (n.apaga) return "feito"; if (!alvo!.certo) return "depois"; poe(n, { faz: "apagar" }); return "feito"; }
    if (i.kind !== "corrigir") return "nada";
    const muda: Partial<Mudanca>[] = [];
    if (i.valorNovo != null && !perto(i.valorNovo, n.valor) && !n.partes) { if (n.valor != null) return "depois"; muda.push({ campo: "valor", para: String(i.valorNovo) }); }
    if (i.descricaoNova && !mesmoNome(i.descricaoNova, n.nome ?? "")) { if (n.nome) return "depois"; muda.push({ campo: "nome", para: i.descricaoNova }); }
    if (muda.length && !alvo!.certo) return "depois";
    for (const m of muda) poe(n, m);
    return "feito";
  };
  for (const i of junto.acoes) {
    if (i.kind === "retorno" || i.kind === "conversa") { depois.push(i.kind === "retorno" ? { ...i, noTeste: true } : i); continue; }
    const r = ver(i, "");
    if (r === "nada") antes.push(i); else if (r === "depois") depois.push(i);
  }
  const frases = (junto.comando ?? "").split("; ").filter(Boolean).filter((x) => {
    const a = lerAdiamento(x, hoje), alvo = a?.quem ? doPlano(a.quem) : undefined;
    if (a) {
      const mudaData = (n: Novo) => Boolean(n.apaga || n.mes != null || n.dia != null || n.partes?.some((p) => p.mes));
      if (a.quem ? alvo && mudaData(alvo.n) : novos.some(mudaData)) return false;
      if (!alvo?.certo) return true;
      poe(alvo.n, { campo: "mes", para: a.dia ? iso(a.mes, a.dia) : a.mes });
      return false;
    }
    const [i, ...mais] = parseMessage(x, hoje);
    return !i || mais.length > 0 || ver(i, x) !== "feito";
  });
  for (const x of (junto.sobrou ?? "").split(/\s*;\s*/).filter(Boolean)) {
    const [i, ...mais] = parseMessage(x, hoje), ditos = oQueDisse(texto, [], hoje);
    // só o que o app leu inteiro, com os números que ela disse
    if (i && !mais.length && SEI_FAZER.has(i.kind) && numerosDitos([x]).every((v) => foiDito(v, ditos))) { const r = ver(i, x); if (r !== "feito") depois.push(i); } else { const dela = comoElaDisse(x, texto); naoFiz.push(dela ? `*${dela}*. Me manda só isso, com outras palavras?` : "não entendi tudo o que você pediu. Me manda só o que faltou, com outras palavras?"); }
  }
  if (naoFiz.length) depois.push({ kind: "conversa", texto: naoFiz.map((x) => comPonto(`Uma parte eu não fiz: ${x}`)).join("\n") });
  return { plano: extra.length ? { ...plano, mudancas: [...plano.mudancas, ...extra] } : plano, antes, depois, ...(frases.length ? { comando: frases.join("; ") } : {}) };
}

export const DEIXA = "deixa como está", PODE_MUDAR = "pode mudar";
const DE_TODOS = "de todos", MUDA_TAMBEM = "muda também";
/** "C12 Luz": só o nome */
export const semCodigo = (i: string) => i.replace(/^\s*[A-Z]\s?\d+\s*/, "");
export const eLista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0] ?? "");
/** "Tudo", e algo não mudou: ela fica sabendo o quê, com quem deve a ela junto. Se ela falou só dos bolos, a lista é só dos bolos. */
function oQueFica(novos: Novo[], l: Leitura, titulo: [string, string], itens: ItemDela[]): string[] {
  const f = l.dito.f, tem = (nome: string, t: string) => tokens(nome).some((x) => casa(x, t)), atual = monthKeyOf(l.hoje);
  const assim = l.jaAssim.filter(({ item: x }) => !parteFica(l, x)), jaEstao = [...l.jaAssim.filter((x) => !assim.includes(x)).map(({ item: x }) => aParteFica(x.nome, r2(x.total - x.falta), faltaDe(x), NAO_FOI_SO.test(l.dito.f))), ...(assim.length ? [`Já ${/está|estão/.test(titulo[0] + titulo[1]) ? (assim.length > 1 ? "estão" : "está") : assim.length > 1 ? "estavam" : "estava"} assim: ${assim.slice(0, 6).map(({ item: x, como }) => `${x.nome} (${como || comoEsta(x)})`).join(", ")}${assim.length > 6 ? ` e mais ${assim.length - 6}` : ""}.`] : [])];
  // (o nome dito depois de "menos" é de quem fica, e não do assunto)
  const comum = /\bresto\b/.test(f) ? [] : tokens(f.split(/\b(?:menos|so|exceto|tirando|fora)\b/)[0]).filter((t) => novos.every((n) => tem(n.item.nome, t)));
  // ("a luz passa pro dia 28, e o resto deixa": o resto é o que ela nem citou, e não precisa de lista)
  const outros = !falouDeTudo(f, novos) || !TUDO.test(f.replace(/\bo resto\b/g, " ")) || !novos.some((n) => n.item.tipo !== "R") ? [] : itens.filter((o) => o.falta && novos.some((n) => ehConta(n.item) === ehConta(o)) && !novos.some((n) => n.item.codigo === o.codigo || (n.item.tipo === o.tipo && mesmoNome(o.nome, n.item.nome))) && !l.jaAssim.some((x) => x.item.codigo === o.codigo) && !l.outroMes?.some((n) => n.item.codigo === o.codigo) && (!l.naoDeve.length || ehDivida(o)) && (!comum.length || comum.some((t) => tem(o.nome, t))))
    .sort((a, b) => Number((a.mes ?? atual) !== atual) - Number((b.mes ?? atual) !== atual)).filter((o, k, todos) => todos.findIndex((x) => x.tipo === o.tipo && mesmoNome(x.nome, o.nome)) === k);
  const fora = [...l.naoDeve, ...outros];
  return [...jaEstao, ...(fora.length ? [`${titulo[fora.length > 1 ? 1 : 0]}: ${fora.slice(0, 6).map((o) => `${o.nome}${o.falta ? ` (${money(o.falta)}${o.mes && o.mes !== atual ? `, ${mesDele(o.mes)}` : ""})` : ""}`).join(", ")}${fora.length > 6 ? ` e mais ${fora.length - 6}` : ""}.`] : [])];
}
const comoEsta = (x: ItemDela) => [x.total ? money(x.total) : "", x.mes && x.tipo !== "R" ? (x.dia ? emData(x.mes, x.dia) : mesDele(x.mes)) : ""].filter(Boolean).join(", ") || "varia";
/** Tudo já está como ela disse: responde como está, sem "não mudei nada". */
const comoJaEsta = (l: Leitura): string => l.jaAssim.map(({ item: x, como }) => (parteFica(l, x) ? aParteFica(x.nome, r2(x.total - x.falta), faltaDe(x), NAO_FOI_SO.test(l.dito.f)) : `*${x.nome}* ${como === "já está paga" || como === "ainda está em aberto" ? como : como === "já caiu" ? "já está como recebido" : como ? "já está no que falta receber" : `já está assim: ${comoEsta(x)}`}.`)).join("\n");
/** Ela acabou de responder que a parte deste caiu, sim. */
const parteFica = (l: Leitura, x: ItemDela) => l.pedido?.parte?.[x.codigo] === "caiu" && temParte(x);
/** O que ela recebe e o que ela paga, na mesma lista. */
export const itensDoPlano = (d: Doc, c: Computed, hoje: string, contas?: LinhaDeConta[]): ItemDela[] => [...itensDela(d, c, hoje), ...contasDela(d, c, hoje, contas)];
/** "A minha filha pagou", "o telefone a minha filha vai pagar": quem, e que não é a conta ("a luz pagou") nem ela mesma. */
const QUEM_PAGOU = /(?=\b(?:(?:minh[ao]s?|meus?|noss[ao]s?|dona|seu|[oa]s?) (\w+)|el[ea]s?|alguem|mae|pai|mainha|painho)(?:,? \w+){0,6}?,? (?:pag(?:ou|aram)|(?:vai|vao) pagar|quit(?:ou|aram)|de presente)\b)/g;
const EU_PAGUEI = /\b(?:paguei|quitei|acertei|pagamos|quitamos|a gente|(?:com|do|no|da|na) (?:o |a )?(?:meu|minha) (?:dinheiro|cartao|pix|conta))\b/, NAO_E_GENTE = /^(?:contas?|faturas?|cart(?:ao|oes)|boletos?|parcelas?|dividas?|resto|mes|valor|dinheiro|banco|gente|dia|d[eoa]s?|que|qual|primeir[oa]|segund[oa]|terceir[oa]|ultim[oa]|outr[oa]|mesm[oa]|metade|parte|minh[ao]s?|meus?)$/;
/** Quem pagou `x` foi outra pessoa? Se ela também pagou alguma ("paguei a luz, e a minha filha pagou a água"), vale o pedaço que fala desta. */
function outroPagou(f: string, itens: ItemDela[], x: ItemDela): boolean {
  const chama = (quem: string, i: ItemDela) => tokens(i.nome).some((t) => casa(quem, t) || apelido(quem, t));
  return (EU_PAGUEI.test(f) ? f.split(/[.,;!?]| e (?=(?:[ao]s?|minh[ao]s?|meus?|eu|ja) )/).filter((y) => !EU_PAGUEI.test(y) && tokens(y).some((p) => chama(p, x))) : [f])
    .some((y) => [...y.matchAll(QUEM_PAGOU)].some(([, quem]) => !quem || (!NAO_E_GENTE.test(quem) && !itens.some((i) => ehConta(i) && chama(quem, i)))));
}
/** "Paguei 400 no cartão": o valor que saiu, logo depois do verbo. */
const PAGUEI_TANTO = /\b(?:paguei|mandei|transferi|depositei) (?:so |uns |logo )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?![\d.,]| ?(?:x|vezes|contas?|dias?|parcelas?|boletos?|meses|faturas?)\b)/;
/**
 * O plano, antes de ler. A conta que outra pessoa pagou sai deste mês, e nunca fica como paga: o dinheiro dela não mudou. E a fatura
 * paga com outro valor leva o valor que ela disse, que é de onde sai o que passou.
 */
function arrumar(p: PedidoDePlano, itens: ItemDela[], hoje: string): Plano {
  const { f } = oQueDisse(p.texto, [], hoje), foi = (m: Mudanca) => m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() !== "nao", deles = (m: Mudanca) => m.itens.map((i) => acharItem(i, itens));
  // "o plantão caiu, mas voltou": o dinheiro não ficou com ela, e falta de novo
  const voltaram = caiuEVoltou(p.texto, [...new Set(p.plano.mudancas.filter(foi).flatMap(deles).filter((x) => x != null))]), dele = (i: string) => voltaram.some((x) => acharItem(i, [x]));
  const plano = !voltaram.length ? p.plano : { ...p.plano, mudancas: p.plano.mudancas.flatMap((m) => (!foi(m) ? [m] : [{ ...m, itens: m.itens.filter((i) => !dele(i)) }, { ...m, itens: m.itens.filter(dele), para: "nao" }].filter((y) => y.itens.length))) };
  const pagas = plano.mudancas.filter((m) => foi(m) || (m.faz === "dividir" && /\bpag[oa]s?\b/i.test(m.para))), contas = pagas.flatMap(deles), outro = new Set(contas.every((x) => x && ehConta(x)) || EU_PAGUEI.test(f) ? contas.filter((x) => x && ehConta(x) && outroPagou(f, itens, x)) : []);
  if (outro.size) {
    const sai = new Set(plano.mudancas.filter(foi).flatMap(deles).filter((x) => outro.has(x)));
    return { ...plano, mudancas: plano.mudancas.flatMap((m): Mudanca[] => {
      const parte = m.faz === "dividir" ? m.para.match(/^\s*([\d.,]+|metade) pag[oa]\s*;\s*(?:o )?resto\s*$/i)?.[1] : undefined, muda = foi(m) || parte || m.campo === "valor", dele = m.itens.filter((_, k) => muda && (foi(m) || parte ? outro : sai).has(deles(m)[k])), dela = m.itens.filter((i) => !dele.includes(i));
      const novo: Mudanca[] = !dele.length || (!foi(m) && !parte) ? [] : foi(m) ? [{ ...m, itens: dele, faz: "apagar", campo: "", para: "", vale: "so_este" }] : [{ ...m, itens: dele, faz: "mudar", campo: "valor", para: /^m/i.test(parte!) ? "metade" : `-${parte}`, vale: "so_este" }];
      return [...(dela.length ? [{ ...m, itens: dela }] : []), ...novo];
    }) };
  }
  const todos = plano.mudancas.flatMap(deles), x = todos[0], paga = plano.mudancas.find(foi), valor = plano.mudancas.find((m) => m.campo === "valor"), tanto = x?.tipo === "F" && paga && todos.every((y) => y === x) ? parseValor(valor?.para ?? f.match(PAGUEI_TANTO)?.[1] ?? "") : null;
  if (!x || !tanto || !x.falta || Math.abs(tanto - x.falta) < 0.005) return plano;
  // (o que passou é o app que diz onde foi parar)
  return { mudancas: valor ? plano.mudancas : [...plano.mudancas, { ...paga!, campo: "valor", para: String(tanto) }], naoDeu: tanto > x.falta && plano.naoDeu === "outro" ? "" : plano.naoDeu };
}
/** "Luz, R$ 230,00", "Luz e Internet, dia 27", "Luz, Internet e mais 3": de que pergunta é o botão. */
function deQue(p: PlanoEsperando): string {
  const ms = p.opcoes[0]?.pedido.plano.mudancas ?? [], nomes = [...new Set(ms.flatMap((m) => m.itens.map((i) => cortar(semCodigo(i), 40))))], [m] = p.oferta === "este" ? [] : ms, conta = m && ms.length === 1 && m.campo === "valor" ? m.para.match(/^\s*([+-]?)\s*(.+)$/) : null, v = conta && parseValor(conta[2]);
  return [nomes.length > 3 ? `${nomes.slice(0, 2).join(", ")} e mais ${nomes.length - 2}` : eLista(nomes), v ? `${money(v)}${conta![1] ? (conta![1] === "+" ? " a mais" : " a menos") : ""}` : m && ms.length === 1 && m.campo === "dia" && /^\d{1,2}$/.test(m.para) ? `dia ${m.para}` : ""].filter(Boolean).join(", ").replace(/\u00a0/g, " ");
}
/** O plano, com a volta. */
export const executarPlano = (...x: Parameters<typeof fazerPlano>): RespostaDoPlano => comONome(x[0], fazerPlano(...x));
/** Cada botão da pergunta leva de que ela é ("todo mês · Luz, R$ 230,00"): tocado depois de outra, vale só para a dele. */
export function comONome(d: Doc, r: RespostaDoPlano): RespostaDoPlano {
  const e = d.esperando, p = e?.plano;
  // (os do dinheiro que caiu já dizem de quem são, com o valor: parteQueCaiu.ts)
  if (!r.botoes?.length || !p || p.parte) return r;
  const jaTem = new Set([...(d.perguntas ?? []).map((k) => k.de), ...d.conversa.flatMap((m) => (m.cartoes?.botoes ?? []).flatMap((b) => b.texto.match(BOTAO)?.[2] ?? []))]), nome = deQue(p);
  let de = nome;
  for (let n = 2; jaTem.has(de); n++) de = `${nome} (${n})`;
  p.de = de;
  d.perguntas = [...(d.perguntas ?? []).filter((k) => Date.now() - Date.parse(k.em) < 24 * 3600_000), { de, em: e.em, plano: p }].slice(-6);
  return { ...r, botoes: r.botoes.map((b) => ((p.troca && b.texto !== DEIXA) || (b.texto !== DEIXA && !p.opcoes.some((o) => o.texto === b.texto)) ? b : { ...b, texto: `${b.texto} · ${de}` })) };
}
const BOTAO = /^(.+?) · (.+)$/;
/** A pergunta "Posso mudar?" no ar, de uma coisa só, sem resposta: o pedido dela, e o item. */
function semResponder(d: Pick<Doc, "esperando">, itens: ItemDela[]): { p: PlanoEsperando; x: ItemDela; antes: PedidoDePlano } | null {
  const e = d.esperando, p = e?.plano, antes = p?.opcoes[0]?.pedido;
  if (!e || !p || !antes || p.parte || p.oferta || p.troca || p.qual || p.dia || p.negou || Date.now() - Date.parse(e.em) > 24 * 3600_000) return null;
  const deles = [...new Set(antes.plano.mudancas.flatMap((m) => m.itens.map((i) => acharItem(i, itens))))], [x] = deles;
  return deles.length === 1 && x && antes.vistos[x.codigo] === x.marca ? { p, x, antes } : null;
}
/**
 * "O inquilino vai descontar 80", com a pergunta no ar, e em vez de responder ela diz "ele pagou": o que ela pagou são os 570. O que estava
 * na pergunta vem junto, e o app confirma os dois. Se a pergunta tinha mais de uma resposta, não dá para saber qual: fica de fora, e o app diz.
 */
function comAAberta(d: Doc, p: PedidoDePlano, itens: ItemDela[]): { pedido: PedidoDePlano; deFora?: string } {
  const no = p.viu != null || p.diz || p.sei || p.certeza || p.troca || p.juntou != null || Object.keys(p.parte ?? {}).length ? null : semResponder(d, itens), dele = (m: Mudanca) => Boolean(no && m.itens.some((i) => acharItem(i, [no.x])));
  if (!no || !p.plano.mudancas.some(dele) || p.vistos[no.x.codigo] !== no.x.marca) return { pedido: p };
  const grupo = (m: Mudanca) => (m.faz !== "mudar" ? m.faz : m.campo === "mes" ? "dia" : m.campo), novas = p.plano.mudancas.filter(dele), tem = (g: string) => novas.some((m) => grupo(m) === g), feita = novas.some((m) => m.campo === "feito" && fold(m.para).trim() !== "nao");
  const ficam = tem("apagar") ? [] : no.antes.plano.mudancas.filter((m) => m.faz === "mudar" && m.campo !== "feito" && !tem(grupo(m)) && !(grupo(m) === "dia" && (feita || tem("dividir"))));
  if (!ficam.length) return { pedido: p };
  if (no.p.opcoes.length > 1) return { pedido: p, deFora: `O que eu tinha perguntado antes, de *${no.x.nome}*${no.p.de?.startsWith(`${no.x.nome}, `) ? ` (${no.p.de.slice(no.x.nome.length + 2)})` : ""}, eu ainda não mudei. Se é para mudar, me diz de novo.` };
  return { pedido: { ...p, plano: { ...p.plano, mudancas: [...ficam, ...p.plano.mudancas] }, juntou: no.antes.texto } };
}
/** Com a pergunta no ar, "ele pagou" é da mesma coisa: vira o plano dela, para o que estava na pergunta não se perder. */
export function feitoDaAberta(acoes: Intent[], texto: string, d: Pick<Doc, "esperando">, itens: ItemDela[], hoje: string): Plano | null {
  const no = semResponder(d, itens), [i, ...mais] = acoes.filter((a) => !["conversa", "retorno", "desconhecido"].includes(a.kind));
  if (!no || mais.length || !["G", "E", "C", "A"].includes(no.x.tipo) || !no.x.falta) return null;
  const { x } = no, conta = ehConta(x), semNome = fold(texto).replace(/[.!\s]+$/, "").split(/\s+/).filter((q) => !/^(?:[oa]|d[oa]|me)$/.test(q) && !tokens(x.nome).some((n) => casa(q, n))).join(" "), solta = !i && (conta ? /^(?:(?:ja|eu|hoje) )*(?:paguei|pago|paga)(?: (?:ja|hoje|ela|ele|isso|sim))*$/ : /^(?:(?:ja|el[ea]|hoje) )*(?:pagou|caiu|entrou|recebi|devolveu)(?: (?:ja|hoje|sim|tudo))*$/).test(semNome);
  const dela = i && "valor" in i && i.valor == null && (conta ? i.kind === "pagar" && mesmoAssunto(i.descricao, x.nome) : (i.kind === "recebimento" && (/^el[ea]s?$/.test(fold(i.de)) || mesmoAssunto(i.de, x.nome))) || (i.kind === "devolucao" && !i.vai && mesmoAssunto(i.pessoa, x.nome)));
  if (!solta && !dela) return null;
  const em = i && "data" in i && typeof i.data === "string" && i.data < hoje ? i.data : "sim";
  return { naoDeu: "", mudancas: [{ faz: "mudar", itens: [citar(x)], campo: "feito", para: em, vale: "", desde: "" }] };
}
/** "A luz agora é 210 todo mês", e fevereiro já estava combinado em 310: o app diz, e pergunta se troca também. Se ela falou dele, não precisa. */
function mesComValorProprio(d: Doc, plano: Plano, novos: Novo[], l: Leitura): Duvida | null {
  const deles = novos.filter((n) => adiante(n) && n.valor != null && !n.partes).flatMap((n) => {
    const conta = ehConta(n.item) ? d.recurring.find((r) => r.id === n.item.id) : undefined, i = conta ? undefined : d.incomes.find((x) => x.id === n.alvo), outro = (k: string) => novos.some((o) => o !== n && o.serie === n.serie && (o.item.mes === k || (adiante(o) && o.desde <= k)));
    const fechado = (k: string) => Boolean(conta && (d.recurringPaid.some((p) => p.recurringId === conta.id && p.month === k && p.pago) || d.bills.some((b) => b.pago && b.month === k && (b.parteDe ? b.parteDe === `rec:${conta.id}:${k}` : b.previsto && b.tipo === "Fixa" && mesmoNome(b.conta, conta.conta))))), mesesDela = conta ? Object.entries(conta.valoresMes ?? {}).map(([mes, valor]) => ({ mes, valor })) : i ? [i, ...nosOutrosMeses(d, i)].map((x) => ({ mes: x.month, valor: comVista(d, x).ganho })).sort((a, b) => a.mes.localeCompare(b.mes)) : [];
    const sempre = conta ? [] : [mesesDela[0]?.valor, mesesDela[mesesDela.length - 1]?.valor];
    return mesesDela.filter(({ mes, valor }) => mes > n.desde && !fechado(mes) && !outro(mes) && valor > 0.004 && ![n.valor, ...sempre].some((v) => v != null && Math.abs(v - valor) < 0.005) && !(falouDoMes(mes, l.dito.f, monthKeyOf(l.hoje)) && /\b(?:inclusive|tambem|ate|junto)\b/.test(l.dito.f))).map((m) => ({ n, ...m }));
  });
  if (!deles.length) return null;
  const varios = deles.length > 1, meses = eLista([...new Set(deles.map((x) => mesDele(x.mes)))]), nome = new Set(novos.map((n) => n.serie)).size > 1 ? `, em *${deles[0].n.item.nome}*,` : "";
  const ficam: Plano = { ...plano, mudancas: [...plano.mudancas, ...deles.map(({ n, mes, valor }): Mudanca => ({ faz: "mudar", itens: [citar(n.item)], campo: "valor", para: numero(valor), vale: "so_este", desde: mes }))] };
  const naoDisseSim = /\b(?:nao|menos|exceto|continua|fica|deixa|so)\b/.test(l.dito.f) || deles.some((x) => falouDoMes(x.mes, l.dito.f, monthKeyOf(l.hoje)));
  return { ...(naoDisseSim ? { insiste: true as const } : {}), texto: `${maiuscula(meses)}${nome} já ${varios ? "tinham" : "tinha"} valor próprio: ${eLista(deles.map((x) => `*${money(x.valor)}*`))}. Troco também?`, opcoes: [{ titulo: "Troca também", texto: "troca também", plano, certa: true }, { titulo: varios ? "Esses não" : cortar(`${maiuscula(mesDele(deles[0].mes))} não`, 20), texto: `${meses} não`, plano: ficam, certa: true }] };
}
/** Faz o que o plano pede, tudo ou nada. Na dúvida deixa a pergunta em `d.esperando` e não muda mais nada. */
function fazerPlano(d: Doc, pedido: PedidoDePlano, hoje: string, receber: Receber, marcar: Marcar = (_d, _ref, _dia, marca) => marca()): RespostaDoPlano {
  const c = computeAll(datasetOf(d), hoje), contas = linhasDasContas(d, hoje), itens = itensDoPlano(d, c, hoje, contas), { pedido: junto, deFora } = comAAberta(d, pedido, itens), p: PedidoDePlano = { ...junto, plano: arrumar(junto, itens, hoje) }, fim = comFim(p, itens, contas, hoje);
  p.plano = fim.plano;
  const g: Grava = { hoje, receber, marcar, caiu: [] }, faltou = p.plano.naoDeu ? FALTOU[p.plano.naoDeu] : "";
  if (!p.plano.mudancas.length) return { texto: p.comOutras ? comPonto(`Uma parte eu não fiz: ${faltou}`) : recusa(p), undo: [] };
  const doComeco = itens, itensDeAgora = () => itensDoPlano(d, computeAll(datasetOf(d), hoje), hoje);
  /** "O aluguel tava certo", logo depois de mudar: como cada item era antes das últimas mudanças dela */
  let eles: ItemDela[] | undefined;
  const eram = (x: ItemDela) => {
    const ultimas = eles ? [] : [...d.actions].reverse().filter((a) => !a.undone && a.undo?.length && Date.now() - Date.parse(a.createdAt) < 3600_000).slice(0, 3), volta = ultimas.length ? structuredClone(d) : undefined;
    eles ??= ultimas.flatMap((a) => { for (const op of structuredClone(a.undo!).reverse()) ops.applyUndo(volta!, op); return itensDoPlano(volta!, computeAll(datasetOf(volta!), hoje), hoje); });
    return eles.filter((o) => o.codigo === x.codigo);
  };
  /** lê, simula e confere. Um plano só vira gravação passando por aqui */
  const preparar = (plano: Plano, vistos: Record<string, string>, itens: ItemDela[], todos = Boolean(p.todos), doBotao = Boolean(p.diz)) => {
    const so = numGanhoSo(plano, itens, { ...p, vistos }), l: Leitura = { hoje, itens: so.itens, dito: oQueDisse(p.texto, p.conversa, hoje), duvidas: [], todos, jaAssim: [], naoDeve: [], /* (depois de gravar, as contas já são outras) */ contas: itens === doComeco ? contas : linhasDasContas(d, hoje), eram, preco: (x, v) => precoDela(d, x, v), pedido: so.p, ...(so.naDuvida.length ? { naDuvida: so.naDuvida } : {}) };
    l.dito.numeros.push(...so.somas);
    if (p.juntou) { const antes = oQueDisse(p.juntou, [], hoje); l.dito.numeros.push(...antes.numeros); l.dito.datas.push(...antes.datas); }
    const novos = lerPlano(so.plano, l);
    for (const n of novos) if (so.fora[n.item.codigo]) n.fora = so.fora[n.item.codigo];
    // a tela pode ter mudado o item no meio
    if (novos.some((n) => so.p.vistos[n.item.codigo] !== n.item.marca && !n.sobrou) || itens.some((y) => y.resto && so.fora[y.resto.codigo]?.partes.some((f) => f.id === y.id) && vistos[y.codigo] !== y.marca)) throw new Recusa("isso mudou enquanto a gente conversava. Me manda de novo?");
    if (!novos.length) return { l, novos, linhas: [], viu: "" };
    if (doBotao) for (const n of novos) n.doBotao = true;
    const { base, feita } = simular(d, novos, g), linhas = novos.map((n) => contar(n, base, feita, hoje, novos));
    contaTudo(novos, linhas, base, feita, hoje);
    const especial = mesComValorProprio(d, plano, novos, l);
    if (especial) l.duvidas.push(especial);
    return { l, novos, linhas, viu: linhas.map((x) => `${x.nome}: ${x.mudou}.`).join("\n") };
  };
  const tentar = (...x: Parameters<typeof preparar>) => { try { const r = preparar(...x); return r.viu ? r : null; } catch (e) { if (e instanceof Recusa) return null; throw e; } };
  /** "Tudo pro dia 30", com o bolo de janeiro no meio: os deste mês já mudaram, e este é perguntado pelo nome. */
  const deOutro = (l: Leitura): { texto: string; plano: PlanoEsperando } | null => {
    if (!l.outroMes?.length) return null;
    const agora = itensDeAgora(), marcas = vistosDe(agora), so = (deles: ItemDela[]): Plano => ({ naoDeu: "", mudancas: p.plano.mudancas.flatMap((m) => { const itens = m.itens.filter((x) => acharItem(x, deles)); return itens.length ? [{ ...m, itens, vale: m.vale || "so_este" }] : []; }) });
    const eles = agora.filter((i) => l.outroMes!.some((n) => n.item.codigo === i.codigo)), dao = eles.filter((i) => tentar(so([i]), marcas, agora, true)), r = dao.length ? tentar(so(dao), marcas, agora, true) : null;
    // o que nem daria para mudar (30 de fevereiro) ou já está assim entra na lista do que ficou
    l.outroMes = l.outroMes.filter((n) => dao.some((i) => i.codigo === n.item.codigo));
    if (!r) return null;
    const texto = `${r.novos.map((n, k) => `${r.novos.length > 1 ? "• " : ""}*${n.item.nome}* é de ${mesDele(n.item.mes!)}: ${r.linhas[k].mudou}.`).join("\n")}${r.novos.length > 1 ? "\n" : " "}Mudo também?`;
    return { texto, plano: { pergunta: texto.replace(/\*/g, ""), nao: r.novos.length > 1 ? "Certo, esses ficam como estavam." : "Certo, esse fica como estava.", opcoes: [{ texto: MUDA_TAMBEM, pedido: { ...p, plano: so(dao), vistos: marcas, viu: r.viu, todos: true, comOutras: undefined } }] } };
  };
  /** O que já foi feito, de outro jeito, a uma palavra dela: um plano pronto, que só aparece se ainda mudar alguma coisa. */
  const oferece = (mudancas: Mudanca[], qual: "todos" | "este", o: { texto: (t: string) => string; pergunta: string; nao: string; diz?: string }): { texto: string; plano: PlanoEsperando; botoes: { titulo: string; texto: string }[] } | null => {
    const agora = itensDeAgora(), marcas = vistosDe(agora), plano: Plano = { naoDeu: "", mudancas }, r = mudancas.length ? tentar(plano, marcas, agora, true, Boolean(o.diz)) : null, mes = mesDele(atual), palavra = qual === "todos" ? TODO_MES : `só em ${mes}`;
    if (!r) return null;
    return { texto: o.texto(palavra), botoes: [{ titulo: cortar(maiuscula(palavra), 20), texto: palavra }], plano: { pergunta: o.pergunta, oferta: qual, nao: o.nao, opcoes: [{ texto: palavra, pedido: { ...p, plano, vistos: marcas, viu: r.viu, todos: true, comOutras: undefined, diz: o.diz } }] } };
  };
  const atual = monthKeyOf(hoje), noMesDele = (n: Novo) => n.item.fixo && (n.dia != null || n.valor != null) && (n.mes == null || n.mes === n.item.mes) && !d.recurring.find((r) => ehConta(n.item) && r.id === n.item.id)?.anual;
  // (o nome pode ter mudado agora, na mesma mensagem)
  const linhaDe = (n: Novo, campo: "valor" | "dia", para: string, desde: string): Mudanca => ({ faz: "mudar", itens: [citar({ ...n.item, nome: n.nome ?? n.item.nome })], campo, para, vale: "daqui_em_diante", desde });
  const como = (n: Novo, campos: Oque[] = ["valor", "dia"]) => [n.valor != null && campos.includes("valor") ? money(n.valor) : "", n.dia != null && campos.includes("dia") ? `dia ${n.dia}` : ""].filter(Boolean).join(", ");
  /** "A luz veio 214", "passa a faxina pro dia 20" valeram só neste mês. Com uma palavra dela, valem para os outros também ("+10" é a mais em cada um). */
  const ofereceTodoMes = (novos: Novo[]) => {
    const deles = novos.filter((n) => n.soAgora && noMesDele(n)), quando = (n: Novo) => [addMonths(n.item.mes!, 1), atual].sort()[1];
    return oferece(deles.flatMap((n) => [...(n.valor != null && n.soAgora!.includes("valor") ? [linhaDe(n, "valor", n.contas?.length === 1 && A_PARTIR_DE.test(n.contas[0]) ? n.contas[0] : numero(n.valor), quando(n))] : []), ...(n.dia != null && n.soAgora!.includes("dia") ? [linhaDe(n, "dia", String(n.dia), quando(n))] : [])]), "todos",
      { texto: (t) => `Se for todo mês, mande *${t}*.`, pergunta: eLista(deles.map((n) => `${n.nome ?? n.item.nome}, ${como(n, n.soAgora)}, só em ${mesDele(n.item.mes!)}`)), nao: `Certo, fica só em ${mesDele(deles[0]?.item.mes ?? atual)}.` });
  };
  /** "O gás subiu, agora tá 125" mudou este mês e os outros, sem ela falar dos outros. Com uma palavra, os outros voltam ao que eram (se eram todos iguais: senão, só o "desfazer" devolve). */
  const ofereceSoEste = (novos: Novo[], l: Leitura) => {
    if (p.viu != null || DITO_SEMPRE.test(l.dito.f)) return null;
    const depois = (n: Novo) => (ehConta(n.item) ? contas.filter((o) => o.rec === n.item.id).map((o) => o.mes) : itens.map((o) => o.mes ?? "")).filter((k) => k > atual), iguais = (n: Novo) => [...new Set(depois(n))].every((k) => { const la = doMes(n.item, k, l); return Math.abs(la.total - n.item.total) < 0.005 && la.dia === n.item.dia; });
    const deles = novos.filter((n) => adiante(n) && n.desde === atual && n.item.falta > 0 && !n.partes && noMesDele(n) && iguais(n) && !novos.some((k) => k !== n && k.serie === n.serie)), volta = addMonths(atual, 1);
    return oferece(deles.flatMap((n) => [...(n.valor != null ? [linhaDe(n, "valor", numero(n.item.total), volta)] : []), ...(n.dia != null && n.item.dia != null ? [linhaDe(n, "dia", String(n.item.dia), volta)] : [])]), "este",
      { texto: (t) => `Se for só este mês, mande *${t}*.`, pergunta: eLista(deles.map((n) => `${n.nome ?? n.item.nome}, ${como(n)}, de ${mesDele(atual)} em diante`)), nao: "Certo, fica assim todo mês.", diz: `Certo, só em ${mesDele(atual)}.` });
  };
  /** "Agora é 850 sempre", e o deste mês já está em 850: os outros ainda não estão, e ela fica sabendo. */
  const ofereceOResto = (l: Leitura) => {
    const assim = l.jaAssim.filter(({ item: x, como }) => !como && x.fixo), dela = (m: Mudanca, x: ItemDela) => m.faz === "mudar" && (m.campo === "valor" || m.campo === "dia") && !m.vale && m.itens.some((i) => acharItem(i, itens)?.codigo === x.codigo), deles = assim.filter(({ item: x }) => p.plano.mudancas.some((m) => dela(m, x)));
    return oferece(deles.flatMap(({ item: x }) => p.plano.mudancas.filter((m) => dela(m, x)).map((m): Mudanca => ({ ...m, itens: [citar(x)], vale: "daqui_em_diante", desde: [addMonths(x.mes!, 1), atual].sort()[1] }))), "todos",
      { texto: (t) => `Isso vale só para ${mesDele(deles[0].item.mes!)}. Se for todo mês, mande *${t}*.`, pergunta: eLista(deles.map(({ item: x }) => `${x.nome}, ${comoEsta(x)}, só em ${mesDele(x.mes!)}`)), nao: `Certo, fica só em ${mesDele(deles[0]?.item.mes ?? atual)}.` });
  };
  const espera = (plano: PlanoEsperando) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano }; };
  const doOutro = [{ titulo: "Muda também", texto: MUDA_TAMBEM }, { titulo: "Deixa como está", texto: DEIXA }];
  try {
    const { troca, ...certo } = p, xis = troca && itens.find((i) => i.codigo === troca.codigo);
    if (troca && xis) {
      // "foram 150", com 200 já anotados: no lugar, ou a mais? Os outros do pedido esperam junto
      const { texto, botoes: [so, mais] } = perguntaDaTroca(xis, troca.para), soValor = p.plano.mudancas.every((m) => m.itens.every((i) => acharItem(i, [xis])) && !/\d{4}-\d\d/.test(m.para)) && tentar(p.plano, p.vistos, itens), sim: PedidoDePlano = { ...certo, parte: { ...p.parte, [xis.codigo]: "nao" }, ...(soValor ? { viu: soValor.viu } : {}) }, outras = p.plano.mudancas.filter((m) => m.campo !== "feito" || !m.itens.some((i) => acharItem(i, [xis]))).map((m) => (xis.resto ? { ...m, itens: m.itens.map((i) => (acharItem(i, [xis]) ? `${xis.resto!.codigo} ${xis.nome}` : i)) } : m));
      const { [xis.codigo]: _dela, ...dosOutros } = p.parte ?? {}, aMais = tentar({ ...p.plano, mudancas: outras }, p.vistos, itens), soma = aMais ? { ...certo, plano: { ...p.plano, mudancas: outras }, parte: dosOutros, ...(soValor ? { viu: aMais.viu } : {}) } : null, pergunta = `${p.comOutras ? "" : "Ainda não mudei nada. "}${texto}`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [{ texto: so.texto, pedido: sim }, ...(soma ? [{ texto: mais.texto, pedido: soma }] : [])], troca: true });
      return { texto: pergunta, pergunta, undo: [], botoes: [so, soma ? mais : { titulo: "Deixa como está", texto: DEIXA }] };
    }
    if (p.ou) {
      const { ou, ...dela } = p, x = p.plano.mudancas.flatMap((m) => m.itens)[0], { texto, botoes } = perguntaDeQuem(semCodigo(x), ou);
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [{ texto: botoes[0].texto, pedido: dela }] });
      return { texto, pergunta: texto, undo: [], botoes };
    }
    const deles = deQualFala(p, itens, hoje);
    if (deles) {
      const { nome, quais, todas, citou } = deles, porDia = quais.some((x) => quais.some((o) => o !== x && Math.abs(o.valor - x.valor) < 0.005)), como = (x: (typeof quais)[number]) => [`*${money(x.valor)}*`, x.dia ? `dia ${x.dia}` : ""].filter(Boolean).join(", ");
      const cada = quais.slice(0, 3).map((x) => ({ titulo: quais.length === 1 ? "Sim" : cortar(porDia && x.dia ? `O do dia ${x.dia}` : money(x.valor), 20), texto: como(x).replace(/\*/g, "").replace(/\u00a0/g, " "), pedido: x.pedido })), opcoes = [...cada, ...(citou && cada.length < 3 ? [{ titulo: "De todos", texto: DE_TODOS, pedido: todas }] : [])];
      const texto = `${p.comOutras ? "Isto eu ainda não mudei." : "Ainda não mudei nada."} ${quais.length === 1 ? `Você fala de *${nome}* de ${como(quais[0])}?` : `Aqui tem *${nome}* ${quais.length === 2 ? "duas" : quais.length} vezes: ${eLista(quais.slice(0, 5).map(como))}. De qual você fala?`}`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: opcoes.map(({ texto, pedido }) => ({ texto, pedido })), qual: quais.map((x) => ({ valor: x.valor, dia: x.dia, pedido: x.pedido })), todas });
      return { texto, pergunta: texto, undo: [], botoes: [...opcoes.map(({ titulo, texto }) => ({ titulo, texto })), ...(opcoes.length < 3 ? [{ titulo: "Deixa como está", texto: DEIXA }] : [])] };
    }
    const { l, novos, linhas, viu } = preparar(p.plano, p.vistos, itens), emLista = novos.length > 1 ? viu.replace(/^/gm, "• ") : viu;
    const [x] = l.naDuvida ?? [];
    if (x) {
      const { texto, botoes } = perguntaDaParte(x), com = (caiu: SeCaiu): PedidoDePlano => ({ ...p, parte: { ...p.parte, [x.codigo]: caiu } });
      const dele = [x, ...itens.filter((i) => i.codigo === x.resto?.codigo)], maisAlgum = p.plano.mudancas.some((m) => m.campo !== "feito" || m.itens.some((i) => !acharItem(i, dele))), pergunta = `${!maisAlgum ? "" : p.comOutras ? "Isto eu ainda não mudei. " : "Ainda não mudei nada. "}${texto}`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [{ texto: botoes[0].texto, pedido: com("caiu") }, { texto: botoes[1].texto, pedido: com("nao") }], parte: parteDe(x), partes: itens.filter((i) => temParte(i) && (p.parte?.[i.codigo] || l.naDuvida!.some((n) => n.codigo === i.codigo))).map(parteDe) });
      return { texto: pergunta, pergunta, undo: [], botoes };
    }
    if (!novos.length) {
      const avesso = p.certeza || p.diz ? null : jaEraOContrario(p.plano, l);
      if (avesso) {
        if (avesso.plano) espera({ pergunta: avesso.texto.replace(/\*/g, ""), nao: "Certo, fica como está.", opcoes: [{ texto: "ainda não", pedido: { ...p, plano: avesso.plano, certeza: true, viu: undefined, vistos: vistosDe(itens) } }] });
        return { texto: avesso.texto, pergunta: avesso.texto, undo: [], ...(avesso.plano ? { botoes: [{ titulo: "Ainda não", texto: "ainda não" }, { titulo: "Deixa como está", texto: DEIXA }] } : {}) };
      }
      const outro = deOutro(l);
      const oferta = outro ? null : ofereceOResto(l), fica = `${comoJaEsta(l) || "Já está assim."}${oferta ? ` ${oferta.texto}` : ""}${faltou ? ` ${comPonto(`O resto eu não fiz: ${faltou}`)}` : ""}`;
      if (outro ?? oferta) espera((outro ?? oferta)!.plano);
      return outro ? { texto: `O que é deste mês já está assim.${faltou ? ` ${comPonto(`O resto eu não faço: ${faltou}`)}` : ""}\n\n${outro.texto}`, pergunta: outro.texto, undo: [], botoes: doOutro } : { texto: fica, undo: [], ...(oferta ? { botoes: oferta.botoes } : {}) };
    }
    if (l.semDia?.length) {
      const falta = l.semDia, texto = `Ainda não mudei nada. Em que dia de ${mesDele(falta[0].mes!)} você paga ${eLista(falta.map((n) => `*${n.item.nome}* (${money(n.item.falta || n.item.total)})`))}? Mande só o dia, por exemplo: *dia 5*.`;
      espera({ pergunta: texto.replace(/\*/g, ""), opcoes: [], dia: { ...p, vistos: vistosDe(itens), conversa: [...p.conversa, p.texto].slice(-3), viu: undefined } });
      return { texto, pergunta: texto, undo: [] };
    }
    // ela já leu exatamente isto na pergunta (ou isto e mais), e pediu de novo com as palavras dela
    const lido = (v?: string) => v != null && viu.split("\n").every((x) => v.split("\n").includes(x));
    const jaLeu = d.esperando?.plano && !CONDICAO.test(l.dito.f) && !emDuvida(l.dito.f, novos) && Date.now() - Date.parse(d.esperando.em) < 3600_000 && d.esperando.plano.opcoes.some((o) => lido(o.pedido.viu) && !soRepetiu(p.texto, o.pedido.texto));
    // (o "sim" vale para o que estava escrito. Se a conta de agora dá outra coisa, pergunta de novo)
    // (e o que ela acabou de responder, item por item, não se pergunta de novo)
    const respondeu = p.plano.mudancas.every((m) => m.campo === "feito") && novos.every((n) => l.pedido?.parte?.[n.item.codigo] === "nao");
    const repetiu = p.viu == null && !p.diz ? jaDisseIsso(d, p) : null;
    // de que lado é, e de que mês: só o que ela diz agora (ou o botão) resolve, mesmo que o cérebro leia igual outra vez
    let contra = respondeu || p.certeza || p.diz ? null : seEnganou(p.plano, l);
    // "O gás eu ainda não paguei", lido como pago: ela já disse. Fica em aberto, e o resto da mensagem é feito
    if (contra?.avesso && p.viu == null && p.juntou == null && contra.avesso.every(({ m, x }) => rumoDe(m) === "feito" && x.falta > 0.004) && naoFoiAinda(p.texto, contra.avesso.map(({ x }) => x), itens)) {
      const delas = contra.avesso, certas = p.plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((i) => !delas.some((k) => k.m === m && acharItem(i, [k.x]))) })).filter((m) => m.itens.length);
      const r = certas.length ? fazerPlano(d, { ...pedido, plano: { ...p.plano, mudancas: certas }, comOutras: true }, hoje, receber, marcar) : null, agora = itensDeAgora(), quais = [...new Set(delas.map(({ x }) => x))].map((x) => agora.find((y) => y.codigo === x.codigo) ?? x);
      const fica = `Certo, ${quais.map((x, k) => `*${x.nome}* ${k && ehConta(x) === ehConta(quais[k - 1]) && (x.tipo === "E") === (quais[k - 1].tipo === "E") ? "também" : `continua ${ehConta(x) ? "em aberto" : x.tipo === "E" ? "te devendo" : "no que falta receber"}`}: *${money(x.falta)}*${x.dia && x.tipo !== "E" ? `, dia ${x.dia}${x.mes && x.mes !== monthKeyOf(hoje) ? ` de ${mesDele(x.mes)}` : ""}` : ""}`).join(". ")}.`;
      return r ? { ...r, texto: `${fica}\n\n${r.texto}` } : { texto: `${fica}${faltou ? ` ${comPonto(maiuscula(faltou))}` : ""}`, undo: [] };
    }
    const antesDeTudo = respondeu ? null : contra ?? ladoTrocado(novos, p.plano, l) ?? sohAVelha(novos, p.plano, l) ?? doMesQuePassou(novos, p.plano, l) ?? (fim.semFim || null);
    let duvidas = repetiu ? [repetiu] : p.viu === viu ? [] : antesDeTudo ? [antesDeTudo] : jaLeu || respondeu ? l.duvidas.filter((x) => x.insiste) : [...(p.viu != null ? [{ texto: "Mudou desde que eu perguntei." }] : p.juntou != null ? [{ texto: "Juntei com o que você tinha pedido antes." }] : []), ...l.duvidas, ...porquePerguntar(novos, p.plano, l, c, Boolean(p.leve))].filter((x, k, todas) => todas.findIndex((y) => y.texto === x.texto) === k);
    if (!duvidas.length && !respondeu && !p.certeza && !p.diz && !p.leve && p.viu == null && p.juntou == null && !jaLeu) { contra = naoBate(p.plano, l); if (contra) duvidas = [contra]; }
    if (duvidas.length) {
      const opcoes = (duvidas.find((x) => x.opcoes)?.opcoes ?? []).flatMap((o) => { const r = tentar(o.plano, vistosDe(itens), itens); 
        // a resposta pode abrir outra dúvida, que ela ainda não leu: aí pergunta
        const abre = contra ? Boolean(r && [...r.l.duvidas, ...porquePerguntar(r.novos, o.plano, r.l, c, false)].some((x) => x.opcoes)) : !o.certa && r?.l.duvidas.some((x) => x.opcoes && !duvidas.some((y) => y.texto === x.texto));
        return r ? [{ ...o, pedido: { ...p, ...(contra ? { certeza: true as const } : {}), plano: o.plano, viu: abre ? undefined : r.viu, vistos: vistosDe(r.novos.map((n) => n.item)) } }] : []; });
      const todas = opcoes.length ? opcoes : [{ titulo: "Pode mudar", texto: PODE_MUDAR, pedido: { ...p, viu } }], deixa = contra?.deixa;
      const razoes = [...duvidas].sort((a, b) => Number(Boolean(a.opcoes)) - Number(Boolean(b.opcoes))).map((x) => x.texto).join(" "), pergunta = `${razoes}${/\?$|\? Se for outra coisa, me diz o nome\.$/.test(razoes) ? "" : opcoes.length > 1 ? " Como fica?" : " Posso mudar?"}`;
      // "ainda não paguei a luz", lido como paga: só a pergunta, sem dizer antes que entendeu "paga"
      const avesso = contra?.avesso, certas = avesso ? p.plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((i) => !avesso.some((k) => k.m === m && acharItem(i, [k.x]))) })).filter((m) => m.itens.length) : [], semEla = !avesso ? null : certas.length ? tentar({ ...p.plano, mudancas: certas }, p.vistos, itens) : null, viuCerto = avesso ? semEla?.viu ?? "" : viu, eUma = avesso ? (semEla?.novos.length ?? 0) < 2 : novos.length < 2;
      espera({ pergunta: `${viuCerto} ${pergunta}`.trim().replace(/\*/g, ""), opcoes: todas.map((o) => ({ texto: o.texto, pedido: o.pedido })), ...(deixa ? { nao: deixa.reply } : {}), ...(contra ? { negou: true as const } : {}) });
      const depois = l.outroMes?.length ? [`Depois eu pergunto de ${eLista(l.outroMes.map((n) => `*${n.item.nome}*, que é de ${mesDele(n.item.mes!)}`))}.`] : [];
      const texto = [`${p.comOutras ? "Isto eu ainda não mudei." : "Ainda não mudei nada."}${!viuCerto ? ` ${pergunta}` : ` ${eUma ? "Entendi" : "Entendi assim"}:\n${eUma ? viuCerto : viuCerto.replace(/^/gm, "• ")}`}`, ...(l.notas ?? []).map((x) => x.replace("entraram na", "entram na")), ...oQueFica(novos, l, ["Fica como está", "Ficam como estão"], itens), ...depois, ...(faltou ? [comPonto(`O resto eu não faço: ${faltou}`)] : []), ...(viuCerto ? [pergunta] : [])].join("\n\n");
      return { texto, pergunta: texto, undo: [], botoes: [...todas.map(({ titulo, texto }) => ({ titulo, texto })), ...(todas.length > 2 && !deixa ? [] : [{ titulo: deixa?.titulo ?? "Deixa como está", texto: DEIXA }])] };
    }
    // (a pergunta de outra conta, "foi só uma parte?", feita nesta mesma mensagem ou antes, continua no ar)
    if (!d.esperando?.pagou || novos.some((n) => mesmoNome(n.item.nome, d.esperando!.pagou!.conta))) delete d.esperando;
    const undo = aplicar(d, novos, g), outro = deOutro(l);
    const soPagou = (n: Novo) => ehConta(n.item) && (n.feito === "caiu" || Boolean(n.partes?.some((x) => x.caiu)));
    const saida = [`${p.diz ? `${p.diz} ` : ""}${novos.every((n) => n.apaga) ? "Tirei" : novos.every(soPagou) ? "Anotei" : "Mudei"}:${novos.length > 1 ? "\n" : " "}${emLista}`, ...oQueFica(novos, l, ["Ficou como estava", "Ficaram como estavam"], itens)];
    if (faltou) saida.push(comPonto(`O resto eu não fiz: ${faltou}`));
    // mudou de mês sem o dia: a resposta dela é a mesma mudança, agora com ele
    const semDia = itensDeAgora().filter((i) => i.falta && i.dia == null && novos.some((n) => n.semDia && n.item.tipo === i.tipo && n.linhas!.includes(i.id))), pedeDia = semDia.length > 0 && !faltou;
    if (l.notas) saida.push(...l.notas);
    if (deFora) saida.push(deFora);
    if (pedeDia) saida.push("Ficou sem dia. Se souber, mande só o dia: *dia 10*.");
    if (outro) saida.push(outro.texto);
    const daOutra = outro || pedeDia || faltou || p.jaOfereci || p.semOferta ? null : metadeDeQuem(p.texto, novos, linhas, hoje);
    // (com a oferta da irmã na tela, "todo mês" escrito continua valendo para a conta)
    const mensal = daOutra ? ofereceTodoMes(novos) : null;
    const oferta = outro || pedeDia || daOutra || p.semOferta ? null : ofereceTodoMes(novos) ?? ofereceSoEste(novos, l);
    if (oferta) { saida.push(oferta.texto); espera(oferta.plano); }
    if (daOutra) { saida.push(daOutra.texto); d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: daOutra.frase, ...(daOutra.conta ? { daConta: daOutra.conta } : {}), ...(mensal ? { plano: { ...mensal.plano, nao: "Certo, fica como está." } } : {}) }; }
    if (outro || pedeDia) espera({
      ...(outro?.plano ?? { pergunta: `Em que dia cai: ${semDia.map((i) => i.nome).join(", ")}`, opcoes: [] }),
      ...(pedeDia ? { dia: { plano: { mudancas: [{ faz: "mudar", itens: semDia.map(citar), campo: "dia", para: "", vale: "", desde: "" }], naoDeu: "" }, vistos: vistosDe(semDia), texto: "", conversa: semDia.map((i) => i.nome), todos: true } } : {}),
    });
    const [um] = novos, sohUm = novos.every((n) => n.serie === um.serie && n.item.tipo === um.item.tipo && (!ehConta(n.item) || n.item.id === um.item.id));
    return { texto: saida.join("\n\n"), undo, ...(sohUm ? { item: { id: `${um.item.codigo[0]}${um.item.id}`, nome: novos.findLast((n) => n.nome)?.nome ?? um.item.nome } } : {}), feito: linhas.map((x) => `${x.nome}: ${x.mudou}`.replace(/\*/g, "")).join("; "), noMes: novos.some((n) => n.item.tipo === "G" || ehConta(n.item)), ...(g.caiu.length ? { caiu: g.caiu } : {}), ...(outro ? { botoes: doOutro, pergunta: outro.texto } : oferta ? { botoes: oferta.botoes, pergunta: oferta.texto } : daOutra ? { botoes: [{ titulo: "Pode anotar", texto: daOutra.frase }, { titulo: "Não precisa", texto: DEIXA }], pergunta: daOutra.texto } : {}) };
  } catch (e) {
    if (!(e instanceof Recusa)) throw e;
    if (e.message === NAO_BATEU) return { texto: `${p.comOutras ? "Uma parte eu não consegui fazer" : "Não consegui mudar isso"}. ${maiuscula(NAO_BATEU)}?`, undo: [] };
    return { texto: `${p.comOutras ? "Uma parte eu não fiz" : "Não mudei nada"}: ${comPonto(e.message)}${faltou ? ` ${comPonto(maiuscula(faltou))}` : ""}`, undo: [] };
  }
}

const NAO_SEI = /^(?:(?:eu|ai|hm+|ih|vish|putz|poxa|entao|olha),? )*(?:(?:nao|num|nem) (?:sei|lembro|me lembro|tenho certeza|faco ideia|to lembrad[oa]|recordo)|sei la|sei nao|acho que nao|nem ideia|to na duvida|tanto faz)(?: (?:te|dizer|agora|direito|nao|mesmo|ainda|certo|bem|viu))*$/;
/** "Não sei", com a pergunta no ar: na primeira, o app explica que pode deixar; na segunda, deixa como está e para de perguntar. Null: não é isso. */
export function naoSabe(texto: string, d: Pick<Doc, "esperando" | "conversa">, agora: Date): { texto: string; botoes?: { titulo: string; texto: string }[]; para: boolean } | null {
  const e = d.esperando, p = e?.plano;
  if (!e || !p || !(p.opcoes.length || p.nova) || !NAO_SEI.test(fold(texto).replace(/[.!\s]+$/, "").replace(/\s+/g, " ")) || agora.getTime() - Date.parse(e.em) > 24 * 3600_000 || d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000 && !NAO_SEI.test(fold(m.texto).replace(/[.!\s]+$/, "")))) return null;
  if (p.naoSabe || p.oferta) return { texto: p.oferta && p.nao ? p.nao : "Tudo bem, fica como está.", para: true };
  const botoes = d.conversa.findLast((m) => m.de === "banqueiro")?.cartoes?.botoes, pergunta = p.pergunta.replace(/\s+/g, " ").match(/[^.?!:]*\?(?=[^?]*$)/)?.[0].trim();
  return { texto: `Sem problema${p.parte ? "" : ", ainda não mudei nada"}. ${pergunta ? `${pergunta} ` : ""}Se não souber, eu deixo como está.`, ...(botoes?.length ? { botoes } : {}), para: false };
}
/**
 * "Divide o aluguel com a minha irmã": a conta ficou pela metade, e a outra metade é o que a irmã deve a ela. Não é ganho: a conta já desceu, e
 * o dinheiro dela contaria duas vezes. O app só oferece: quem diz se é para anotar é ela, e a frase do botão é a que ela escreveria.
 */
function metadeDeQuem(texto: string, novos: Novo[], linhas: Contado[], hoje: string): { texto: string; frase: string; conta?: string } | null {
  const [n] = novos, era = linhas[0]?.era, m = texto.match(/(?:divid|rach|metade|mei[oa] a mei[oa]|separ)[\p{L}]*\s(?:.*\s)?com\s+(?:([ao])\s+)?(?:(minha|meu|nossa|nosso)\s+)?(\p{L}{2,}(?:\s\p{Lu}\p{L}+)?)/iu);
  if (novos.length !== 1 || !ehConta(n.item) || n.item.tipo === "F" || n.valor == null || n.partes || !era || !m || Math.abs(n.valor * 2 - era.total) > 0.011) return null;
  const [, artigo, meu, quem] = m, q = fold(quem);
  if (/^(?:cartao|credito|debito|desconto|juros|dinheiro|pix|isso|isto|tudo|todo\w*|el[ea]s?|voce\w*|mais|menos|um|uma|dois|duas|dia|calma|a|o|as|os|minha|meu)$/.test(q)) return null;
  if (adiante(n) && n.desde !== monthKeyOf(hoje)) return null;
  const mulher = artigo ? artigo.toLowerCase() === "a" : /^(?:minha|nossa)$/i.test(meu ?? ""), de = artigo || meu ? (mulher ? "da" : "do") : "de", resto = r2(era.total - n.valor);
  return { texto: `Quer que eu anote os *${money(resto)}*${adiante(n) ? ` de ${mesDele(n.desde)},` : ""} ${de} ${meu ? (mulher ? "sua " : "seu ") : ""}${quem}${adiante(n) ? "," : ""} no que te devem?`, frase: `emprestei ${numero(resto)} para ${meu ? `${meu.toLowerCase()} ` : ""}${quem}`, ...(n.item.ref ? { conta: n.item.ref } : {}) };
}
/** Ela só mandou a mesma frase outra vez (ou um pedaço dela)? Não disse nada de novo, e isso não responde à pergunta. */
const DO_PAGAR = /^(?:ja|eu|so|foi|foram|paguei|pago|paga|pagar|acabei|acertei|hoje|agora|reais|r|rs)$/;
function soRepetiu(agora: string, antes: string): boolean {
  const palavras = (x: string) => fold(x).split(/[^a-z0-9]+/).filter(Boolean), tinha = palavras(antes);
  return palavras(agora).every((x) => tinha.includes(x) || DO_PAGAR.test(x));
}
/** "Sim", escrito logo depois de uma pergunta que tem a frase pronta (a oferta da parte da irmã, "É a luz que volta ao que era?"): a frase que ele roda. Vale 24 horas, como o botão. */
export const simEscrito = (texto: string, d: Pick<Doc, "esperando" | "conversa">, agora: Date): string | null => { const e = d.esperando; return e?.sim && SIM.test(fold(texto).replace(/[.!\s]+$/, "").replace(/\s+/g, " ").trim()) && agora.getTime() - Date.parse(e.em) < 24 * 3600_000 && !d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000) ? e.sim : null; };
export const simDaOferta = (texto: string, d: Pick<Doc, "esperando" | "conversa">, agora: Date): string | null => (d.esperando?.plano?.oferta || d.esperando?.daConta || / de estorno d/.test(d.esperando?.sim ?? "") ? simEscrito(texto, d, agora) : null);
const SIM = /^(?:sim|s|ss|isso|isso mesmo|isso ai|pode|pode sim|pode ser|pode mudar|pode tirar|quero|quero sim|claro|ok|certo|aham|uhum|manda|manda ver|faz isso|confirmo|confirma|por favor|sim por favor)$/;
const NAO = /^(?:nao|n|nao precisa|nao quero|nao,? deixa(?: assim)?|deixa(?: como (?:esta|ta)| assim| quieto| pra la| para la)?|cancela|agora nao|depois)$/;
/** A resposta à oferta: "é todo mês", "todos os meses", "sempre"; ou "não, só esse mês", "só em dezembro". */
const E_TODO_MES = /^(?:(?:sim|isso|e|eh|pode ser|quero|vale|fica|muda|para|pra),? )*(?:todo(?:s os)? mes(?:es)?|sempre|todos eles|(?:daqui|de agora) (?:pra|para a?|em) (?:frente|diante))(?: (?:mesmo|agora|por favor|pfv))?$/;
const SO_ESTE = /^(?:nao(?: precisa)?|(?:nao,? )?(?:e |eh )?(?:so|apenas)(?: (?:em|n?esse|n?este|desse|deste|isso))?(?: (mes|[a-z]{4,9}))?)(?: mesmo)?$/;
const MENOS = /^(?:sim|pode(?: mudar| tirar)?|isso|claro|ok|certo|beleza|blz|tudo|todos)?[\s,]*(?:tudo |todos )?(?:menos|exceto|tirando|fora|so nao|mas nao) (?:[oa]s? |d[oa]s? )?(.+)$/;
/** "Sim, menos o bônus": o mesmo pedido, sem o que ela tirou, já lido e confirmado. Null: ela falou de outra coisa. */
function menosEsses(p: PedidoDePlano, quais: string): PedidoDePlano | null {
  const nomeDe = semCodigo, itens = [...new Set(p.plano.mudancas.flatMap((m) => m.itens))], ditas = tokens(quais);
  const fora = itens.filter((i) => tokens(nomeDe(i)).some((t) => ditas.some((q) => casa(q, t))));
  if (!fora.length || fora.length === itens.length || ditas.some((q) => !fora.some((i) => tokens(nomeDe(i)).some((t) => casa(q, t))))) return null;
  const viu = p.viu?.split("\n").filter((x) => !fora.some((i) => x.startsWith(`*${nomeDe(i)}*`))).join("\n");
  return { ...p, ...(viu != null ? { viu } : {}), plano: { ...p.plano, mudancas: p.plano.mudancas.map((m) => ({ ...m, itens: m.itens.filter((i) => !fora.includes(i)) })).filter((m) => m.itens.length) } };
}
/** "A de 300", "300", "a do dia 18", "a primeira", "as duas": de qual dos de mesmo nome ela fala. */
function lerQual(f: string, { qual = [], todas, de = "" }: PlanoEsperando): PedidoDePlano | undefined {
  const nome = tokens(de), ditas = f.split(/[^a-z0-9.,$]+/).filter((q) => q && !/^(?:[ao]s?|d?[eao]s?|e|eh|foi|foram|era|sim|r\$?|reais|real|valor|falo|mesm[oa])$/.test(q) && !nome.some((n) => casa(q, n))).join(" ");
  if (/^(?:duas|dois|tres|todas?|todos|amb[oa]s)(?: vezes)?$/.test(ditas)) return todas;
  const [, dia] = ditas.match(/^dia (\d{1,2})$/) ?? [], v = /^(?:r\$)?[\d.,]+$/.test(ditas) ? parseValor(ditas) : null, ordem = /^primeir[oa]$/.test(ditas) ? 0 : /^segund[oa]$/.test(ditas) ? 1 : /^ultim[oa]$/.test(ditas) ? qual.length - 1 : -1, porValor = /^(?:mais car[oa]|maior)$/.test(ditas) ? Math.max : /^(?:mais barat[oa]|menor)$/.test(ditas) ? Math.min : null;
  const deles = dia ? qual.filter((x) => x.dia === Number(dia)) : v ? qual.filter((x) => Math.abs(x.valor - v) < 0.005) : ordem >= 0 ? qual.slice(ordem, ordem + 1) : porValor ? qual.filter((x) => x.valor === porValor(...qual.map((y) => y.valor))) : [];
  return deles.length === 1 ? deles[0].pedido : undefined;
}
/** "Deixa como está": o que foi anotado na mesma mensagem da pergunta continua, e a resposta diz isso (no botão também). */
const deixou = (p: PlanoEsperando) => ([...p.opcoes.map((o) => o.pedido), p.quanto, p.dia, p.nova].some((x) => x?.resto) ? "Certo, isso ficou como estava. O que eu já tinha anotado continua." : "Certo, ficou tudo como estava.");
/**
 * O que ela respondeu à pergunta do plano. O botão vale 24 h; o "sim" solto, só na mensagem seguinte. `resto`: o que ela pediu junto com a
 * resposta. Null: é outro assunto, e quem lê é o cérebro.
 */
export function respostaDoPlano(texto: string, d: Pick<Doc, "esperando" | "conversa" | "perguntas"> & Partial<Pick<Doc, "actions">>, agora: Date, temQuemLer = false, botao = false): ({ pedido: PedidoDePlano; resto?: { dita: string; pede: string } } | { reply: string; botoes?: { titulo: string; texto: string }[]; /** o que fica no ar com essa resposta */ espera?: PlanoEsperando }) & { /** tocou no botão desta pergunta, que pode não ser a última */ de?: string } | null {
  const [, palavra, de] = texto.trim().match(BOTAO) ?? [], era = de ? d.perguntas?.find((k) => k.de === de && agora.getTime() - Date.parse(k.em) < 24 * 3600_000) : undefined, escolha = era?.plano.opcoes.find((o) => o.texto === palavra);
  if (escolha) return { pedido: escolha.pedido, de };
  if (era && palavra === DEIXA) return { reply: era.foi ? "Não mudei nada agora: isso você já tinha respondido." : era.plano.nao ?? deixou(era.plano), de };
  if (de && (botao || d.conversa.some((m) => m.cartoes?.botoes?.some((b) => b.texto === texto.trim())))) return { reply: "Não mudei nada: esse botão é de antes e já não vale. Me diga de novo o que mudar, com o nome e o valor ou o dia.", de };
  const e = d.esperando, p = e?.plano, horas = e ? (agora.getTime() - Date.parse(e.em)) / 3600_000 : 0, velha = horas > 24;
  if (!e || !p || horas > (p.parte ? 72 : 24)) return null;
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim(), toque = velha ? undefined : p.opcoes.find((o) => fold(o.texto) === f);
  if (toque) return { pedido: toque.pedido };
  // "não, fevereiro não", quando um dos botões é "Fevereiro não"
  const semONao = velha ? undefined : p.opcoes.find((o) => / nao$/.test(fold(o.texto)) && [f, f.replace(/^nao,? (?=.)/, "")].some((k) => k === fold(o.texto) || k === `${fold(o.texto).replace(/ nao$/, "")} fica` || `nao ${k}` === `nao em ${fold(o.texto).replace(/ nao$/, "")}` || k === `menos ${fold(o.texto).replace(/ nao$/, "")}`));
  if (semONao) return { pedido: semONao.pedido };
  const deixa = { reply: p.nao ?? deixou(p) };
  if (f === fold(DEIXA) && p.opcoes.length && !velha && !p.oferta) return deixa;
  const outroAssunto = d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000);
  // "1" e "2" são os botões, na ordem deles (o app já aceita assim nas outras perguntas): sem isto, viravam um gasto de R$ 1,00
  const n = !velha && !outroAssunto && !p.oferta && !p.dia && p.opcoes.length ? Number(f.match(/^(?:opcao |a |o )?([1-4])$/)?.[1] ?? 0) : 0;
  if (n && !p.opcoes.some((o) => new RegExp(`\\b${n}\\b`).test(o.texto))) { if (p.opcoes[n - 1]) return { pedido: p.opcoes[n - 1].pedido }; if (n === p.opcoes.length + 1) return deixa; }
  if (p.parte) {
    const { [p.parte.codigo]: _desta, ...parte } = p.opcoes[0].pedido.parte ?? {}, pedido: PedidoDePlano = { ...p.opcoes[0].pedido, parte }, todas = p.partes ?? [p.parte];
    // o botão de outro do mesmo pedido, já respondido: troca só a resposta dele, e a pergunta deste continua
    const outro = velha ? undefined : todas.find((x) => x.botoes?.some((b) => fold(b) === f));
    if (outro) return { pedido: comResposta(pedido, { partes: { [outro.codigo]: fold(outro.botoes[0]) === f ? "caiu" : "nao" }, certo: true, dita: "" }, todas) };
    const r = lerResposta(texto, p.parte, todas), ultima = d.conversa[d.conversa.length - 1];
    if (!r) return !velha && !outroAssunto && NAO.test(f) ? deixa : null;
    // "foram 95", depois de "mercado 90": o valor pode ser do que ela anotou no meio, e quem lê é o cérebro (sem ele, o app pergunta de novo)
    if (temQuemLer && outroAssunto && typeof r.partes[p.parte.codigo] === "number" && d.actions?.some((a) => !a.undone && a.createdAt > e.em)) return null;
    const resto = r.resto ? { resto: { dita: r.dita, pede: r.resto } } : {};
    // passou tempo ou outro assunto, ou a mesma mensagem chegou duas vezes: não dá para saber se é desta. Pergunta de novo
    const repetida = [...d.conversa].reverse().find((m) => m.de === "voce"), dobrada = Object.keys(parte).length > 0 && fold(repetida?.texto ?? "") === fold(texto) && agora.getTime() - Date.parse(e.em) < 4_000;
    if (velha || outroAssunto || dobrada) return outroAssunto && ultima?.de === "banqueiro" && (ultima.cartoes?.botoes?.length || /\?\s*$/.test(ultima.texto)) && !ultima.texto.replace(/\*/g, "").includes(p.pergunta) ? null : { pedido, ...resto };
    return { pedido: comResposta(pedido, r, todas), ...resto };
  }
  // "Quanto saiu para quitar?", ela anotou um café no meio, e agora manda só "1300": é daquilo ou é outro gasto? (virava "Gasto R$ 1.300,00")
  const solto = outroAssunto && !velha && !temQuemLer && p.quanto && /^D\s?\d/.test(p.quanto.plano.mudancas.at(-1)?.itens[0]?.trim() ?? "") ? SO_NUMERO(f) : undefined, vale = solto ? parseValor(solto) : null;
  if (vale) {
    const nome = p.quanto!.plano.mudancas.at(-1)!.itens[0].replace(/^\s*D\s?\d+\s*/, ""), foi = `foi do ${nome}`, pergunta = `Esses *${money(vale)}* são do *${nome}*?`;
    return { reply: pergunta, botoes: [{ titulo: "Sim, são", texto: foi }, { titulo: "É outro gasto", texto: `gasto ${numero(vale)}` }], espera: { ...p, pergunta: pergunta.replace(/\*/g, ""), nao: `Certo, não é do *${nome}*. Ainda não anotei os *${money(vale)}*: se foi um gasto, me diz no quê. Por exemplo: *mercado ${numero(vale)}*.`, opcoes: [{ texto: foi, pedido: { ...p.quanto!, texto: `${p.quanto!.texto}. ${numero(vale)}`, plano: { ...p.quanto!.plano, mudancas: p.quanto!.plano.mudancas.map((m) => ({ ...m, para: m.para.replace("{v}", numero(vale)) })) } } }] } };
  }
  if (outroAssunto) return null;
  // "Quanto saiu para quitar?", e ela manda "2.200", "foram 2200", "paguei 2.200 reais"
  const quanto = velha || !p.quanto ? undefined : SO_NUMERO(f), v = quanto ? parseValor(quanto) : null;
  // ("inter", "no inter", "foi no cartão inter", depois de "Foi em qual cartão?")
  const cartao = velha || !p.opcoes[0]?.pedido.corrige ? [] : p.opcoes.filter((o) => { const q = fold(o.texto).match(/^foi no cartao (.+?)(?: \d.*| dia \d+)?$/)?.[1]; return q && f.replace(/^(?:(?:foi|e|era|passei|paguei|no|na|do|o|meu|cartao|credito|d[eoa]) )+/, "") === q; });
  if (cartao.length === 1) return { pedido: cartao[0].pedido };
  // (o título do botão, escrito por ela, é o botão)
  const doBolso = !velha && /^(?:nada|nao) (?:\w+ )?(?:saiu|foi|veio|sai) (?:nada )?do (?:meu )?bolso$/.test(f) ? p.opcoes.find((o) => /bolso$/.test(fold(o.texto))) : undefined;
  if (doBolso) return { pedido: doBolso.pedido };
  // "6 de 290", "1.500 em 6 vezes de 290", "290": o que faltava da dívida que entrou no lugar da outra
  if (!velha && p.nova && /\d/.test(f) && /^(?:(?:e|em|foi|foram|sao|ficou|ficaram|deu|de|por|com|cada|uma|um|uns|umas|a|o|as|os|x|vezes|parcelas?|prestac\w+|valor|total|ao todo|no total|mes|reais|r\$|todo|dia|\d[\d.,]*x?),? ?)+$/.test(f)) return { pedido: { ...p.nova, texto: `${p.nova.texto}. ${texto}`, plano: { ...p.nova.plano, mudancas: p.nova.plano.mudancas.map((m) => ({ ...m, para: m.para.replace("{r}", f.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1").replace(/;/g, " ")) })) } } };
  if (v) return { pedido: { ...p.quanto!, texto: `${p.quanto!.texto}. ${numero(v)}`, plano: { ...p.quanto!.plano, mudancas: p.quanto!.plano.mudancas.map((m) => ({ ...m, para: m.para.replace("{v}", numero(v)) })) } } };
  const qualDeles = velha || !p.qual ? undefined : lerQual(f, p);
  if (qualDeles) return { pedido: qualDeles };
  if (p.troca && (SIM.test(f) || /^(?:sim,? )?(?:foi |e )?so isso(?: mesmo)?$/.test(f))) return { pedido: p.opcoes[0].pedido };
  if (p.troca && p.opcoes[1] && /^(?:nao, )?(?:e |foi |sao |foram )?a mais$/.test(f)) return { pedido: p.opcoes[1].pedido };
  if (p.oferta) {
    const m = f.match(SO_ESTE), nega = /^nao(?: precisa)?$/.test(f), so = Boolean(m && (!m[1] || m[1] === "mes" || fold(`${p.pergunta} ${p.nao}`).includes(m[1]))), todos = E_TODO_MES.test(f);
    if (p.oferta === "todos" ? todos : so && !nega) return { pedido: p.opcoes[0].pedido };
    return (p.oferta === "todos" ? so : todos || nega) ? deixa : null;
  }
  // "fevereiro", quando a pergunta é "a partir de fevereiro ou de dezembro?"
  const mes = f.match(/^(?:e )?(?:(?:a partir de|desde|de|em|so em) )?([a-z]{4,9})(?: mesmo)?$/)?.[1], doMesDito = mes && p.opcoes.length > 1 && QUANDO.test(mes) ? p.opcoes.filter((o) => fold(o.texto).endsWith(` ${mes}`)) : [];
  if (doMesDito.length === 1) return { pedido: doMesDito[0].pedido };
  const dia = p.dia && f.match(/^(?:(?:e |vence |cai |pode ser |sempre )*(?:(?:no |pro |para o |ate |todo )?dia ))?(\d{1,2})$/);
  if (dia) return { pedido: { ...p.dia!, texto, plano: { ...p.dia!.plano, mudancas: p.dia!.plano.mudancas.map((m) => ({ ...m, para: /^20\d\d-\d\d$/.test(m.para.trim()) ? `${m.para.trim()}-${dia[1].padStart(2, "0")}` : m.para || String(Number(dia[1])) })) } } };
  // "Você já pagou, ou ainda não?": o "sim" e o "já" dizem que foi, e o "não" que não, de que lado estiver o que se grava
  if (p.opcoes.length === 1 && /^(?:ja|ainda nao)\b/.test(fold(p.opcoes[0].texto))) {
    const ainda = /^ainda/.test(fold(p.opcoes[0].texto)), diz = SIM.test(f) || DISSE_JA.test(f) ? "ja" : /^(?:nao|n)$/.test(f) || AINDA_NAO.test(f) ? "nao" : null;
    if (diz) return (diz === "nao") === ainda ? { pedido: p.opcoes[0].pedido } : deixa;
  }
  if (p.sim && !velha && p.opcoes[0] && (SIM.test(f) || FOI_ISSO.test(f))) return { pedido: p.opcoes[0].pedido };
  if (p.opcoes.length === 1 && SIM.test(f)) return { pedido: p.opcoes[0].pedido };
  const menos = p.opcoes.length === 1 && f.match(MENOS), sem = menos ? menosEsses(p.opcoes[0].pedido, menos[1]) : null;
  if (sem) return { pedido: sem };
  return (p.opcoes.length || p.nova) && (NAO.test(f) || (p.negou && AINDA_NAO.test(f) && !p.opcoes.some((o) => /nao/.test(fold(o.texto))))) ? deixa : null;
}
const SO_NUMERO = (f: string) => f.match(/^(?:(?:foi|foram|paguei|saiu|sairam|dei|deu|so|uns|umas|cada(?: uma)?|e|de|sao|eh) )*(?:r\$ ?)?(\d[\d.,]*(?: ?mil)?)(?: reais| conto| pau| cada(?: uma)?)?$/)?.[1];
const FOI_ISSO = /^(?:(?:sim|foi|foram|e|isso|sairam|saiu|paguei|exato|aham),? )*(?:isso|tudo|esses?|todos?|todinho|inteiros?|exat\w+|cert\w*|o total|sim|foi|foram|sairam|saiu|paguei|o que faltava)(?: (?:mesmo|ai|sim|tudo|isso))*$/;
const DISSE_JA = /^(?:sim,? )?(?:el[ea] )?(?:eu )?(?:ja|(?:ja )?(?:paguei|pagou|caiu|recebi|entrou))(?: (?:sim|ja|mesmo|tudo|hoje|agora))*$/, AINDA_NAO = /^(?:nao,? )?(?:el[ea] )?(?:eu )?(?:ainda nao|nao)(?: (?:ainda|mesmo|paguei|pagou|caiu|cairam|recebi|entrou|veio|tir[ae]|mex[ae]|mud[ae]|e (?:pra|para) (?:tirar|mudar)|precisa|quero))*(?: nao)?$/;
