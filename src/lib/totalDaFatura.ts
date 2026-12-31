// O total da fatura que ela disse ("o cartão fechou em 1.435,20"): ele troca o que estava informado, nunca soma. Aqui fica o que não
// muda nada: qual é a fatura de que ela fala e quais linhas são um total dito antes. Quem grava é o commands.ts (totalDito, faturaDoMes).
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { aindaVem, cartaoDaCompra, faturasDoCartao, listaCartoes, mesDaFatura, type Bill, type CartaoCfg } from "./finance";
import { money, parseValor, r2 } from "./money";
import { BANCOS_RE, SOMA_DO_BOTAO, type FaturaMudou, type Intent } from "./parser";
import { fold } from "./text";

/** A linha que o cadastro do cartão põe com a fatura dita ("meu cartão fecha dia 5, vence dia 12, fatura 900"). */
export const TOTAL_DO_CADASTRO = "Compras no cartão até agora";

/** Um total dito antes para a fatura deste mês: "Outras compras no cartão" ou a linha do cadastro. Compra anotada não entra. */
export const linhasDoTotal = <B extends Bill>(bills: B[], card: CartaoCfg, cartoes: CartaoCfg[], mes: string): B[] =>
  bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === card.id
    && (b.ajusteFatura === mes || (!b.faturaDoBanco && !b.ajusteFatura && b.conta === TOTAL_DO_CADASTRO && faturasDoCartao([b], card).has(mes))));

/**
 * A fatura de que a pessoa fala é a próxima a pagar: a que já fechou, se ainda não venceu; senão, a que está aberta.
 * `data` é um dia de compras dela; `mes`, o mês em que ela vence. Fecha dia 30 em fevereiro fecha no dia 28.
 */
export function faturaAPagar(cfg: Pick<CartaoCfg, "fechamento" | "vencimento">, today: string): { data: string; mes: string } {
  const { y, m, d: diaHoje } = parseISO(today), { fechamento, vencimento } = cfg;
  const ultimoFecha = diaHoje >= Math.min(fechamento, daysInMonth(y, m)) ? `${monthKeyOf(today)}-01` : `${addMonths(monthKeyOf(today), -1)}-01`;
  const { y: fy, m: fm } = parseISO(ultimoFecha);
  // o último dia de compras da fatura que fechou: a véspera do fechamento (com "fecha dia 1", o fim do mês anterior)
  const dataFechada = addDays(isoDate(fy, fm, Math.min(fechamento, daysInMonth(fy, fm))), -1), mesFechada = mesDaFatura(dataFechada, { fechamento, vencimento });
  const { y: vy, m: vm } = parseISO(`${mesFechada}-01`);
  const data = isoDate(vy, vm, Math.min(vencimento, daysInMonth(vy, vm))) >= today ? dataFechada : today;
  return { data, mes: mesDaFatura(data, { fechamento, vencimento }) };
}

/** Quanto a fatura do mês tem hoje: o total dito antes e as compras anotadas (o que ela ainda vai comprar fica fora). */
export const valorDaFatura = (d: { bills: Bill[]; settings: Parameters<typeof listaCartoes>[0]; regrasCategoria?: Parameters<typeof faturasDoCartao>[2] }, card: CartaoCfg, mes: string): number =>
  r2((faturasDoCartao(d.bills.filter((b) => b.noCartao && !aindaVem(b) && cartaoDaCompra(b, listaCartoes(d.settings)) === card.id), card, d.regrasCategoria).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));

// ── o total, a diferença ou nenhum dos dois ──
// O total que já existe só é trocado quando a frase diz que é o total ("fechou em", "tá", "foi pra"). "Aumentou 100", "cobraram 100 de
// juros" e "tira 100" somam ou tiram. O que sobra e é menor que a metade do que há pergunta: na dúvida, nunca apaga (30/12).

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const SOBE = "aument(?:ou|aram|ar|a)|subi(?:u|ram|r)|cresceu|engordou|encareceu", DESCE = "diminui(?:u|ram|r)?|a?baix(?:ou|aram|ar)|reduziu|caiu|desceu|encolheu";
/** O verbo (ou o "pra 1.360") que não faz parte do nome do cartão em "a fatura do cartão subiu 80". */
export const FATURA_MUDOU = new RegExp(`\\b(?:${SOBE}|${DESCE}|pra|para)\\b`);
const NUM = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?(?: ?mil\b)?)(?!\d|[.,]\d)(?: ?(?:reais|real|contos?|pilas?)\b)?`, UNS = "(?:(?:em|uns|umas|quase|so|cerca de) )*";
const NELA = "(?:na|no|nessa|nesta|a|pra|pro) (?:minha |meu )?(?:proxima )?(?:fatura|cartao)\\b", ENCARGO = "juros|multa|iof|anuidade|encargos?|taxas?|tarifas?|acrescimos?|seguro|mora", CARTAO = `fatura|cartao|credito|total|${MESES}`;
const MAIS = [
  `(?:${SOBE}) (?:mais )?${UNS}${NUM}`, `${NUM} (?:(?:a|de) mais|extras?|mais (?:car[ao]|alt[ao]))\\b`, `(?<!\\d )\\bmais ${UNS}${NUM}`, `(?:^| )\\+ ?${NUM}`,
  `\\b(?:aumento|subida|alta|${ENCARGO})(?: (?:de|do|da|no|na|em|por|foi|eh|mais|atraso|fatura|cartao))* ${UNS}${NUM}`, `${NUM} (?:de|em|com|por) (?:${ENCARGO})\\b`,
  `\\b(?:acresc[a-z]+|adicion[a-z]+|som(?:a|e|ar|aram)|aumenta|aumente) (?:(?:mais|ai|na|no|a|o|minha|meu|fatura|cartao|em|uns|de|do|da) )*${NUM}`,
  `\\b(?:esquec[a-z]+|falt(?:ou|aram|ava))(?: (?:de|eu|contar|por|anotar|somar|lancar|incluir|colocar|botar|uns|mais))* ${NUM}`, `\\bcompras?(?: [a-z]+){0,3} (?:de|por) ${UNS}${NUM}`,
  `\\b(?:cobr(?:aram|ou|ado)|cai(?:u|ram)|entr(?:ou|aram)|apareceu|apareceram|pass(?:ou|aram)|jog[a-z]+) ${UNS}${NUM} (?:[a-z]+ ){0,3}?${NELA}`, `${NUM} (?:de|do|da|em) (?!(?:${CARTAO})\\b)[a-z]+(?: [a-z]+){0,2} ${NELA}`,
];
/** Pôr na fatura é somar. Na de um mês dito ("põe 1.800 na fatura de janeiro"), é o valor dela. */
const PORNELA = `\\b(?:poe|ponha|bota|bote|botei|coloca|coloque|coloquei|lanca|lancei|inclui) ${UNS}${NUM} (?:[a-z]+ ){0,3}?${NELA}`;
const MENOS = [
  `(?:${DESCE}) ${UNS}${NUM}`, `${NUM} (?:(?:a|de) menos|mais (?:barat[ao]|baix[ao]))\\b`, `(?<!mais ou |pelo |ao )\\bmenos ${UNS}${NUM}`, `(?:^| )-${NUM}`, `\\b(?:queda|reducao|desconto) de ${UNS}${NUM}`,
  `\\b(?:tir(?:a|e|ar|ei|aram)|retir(?:a|e|ar|ei|aram)|descont(?:a|e|ar|aram)|abat(?:e|a|er|eram)|diminui|reduz|reduza|estorn[a-z]+|reembols[a-z]+) (?:(?!(?:pra|para|ate|fechou|ficou|deu|ta|foi|veio|eh)\\b)[a-z]+ ){0,4}?${NUM}`,
];
/** O valor é o total só se vem solto: "deu 100 de juros", "veio 50 na fatura" e "foi 100 a mais" não são. */
const SOLTO = `(?! ?(?:reais|real|contos?|pilas?|mil)\\b)(?! (?:(?:a|de) (?:mais|menos)|extras?|mais [a-z]|(?:de|em|com|por) (?!(?:${CARTAO})\\b)[a-z]|(?:na|no|da|do) (?:minha |meu )?(?:fatura|cartao)))`;
const E_O_TOTAL = [
  `\\b(?:fech(?:ou|a|ar|ando|ada|ado)|fic(?:ou|a|ar)|ta|tava|esta|estava|deu|dar|veio|vem|vir|foi|ser|sera|eh|saiu|bateu|parou|chegou|somou|totalizou|virou) (?:(?:em|de|a|pra|para|ate|com|por|no valor|no total|um total|o total|na casa|so|ja|agora|hoje|uns|quase|cerca|pelo menos|mais ou menos|exatos) )*${NUM}${SOLTO}`,
  `\\b(?:pra|para|ate) (?:uns )?${NUM}${SOLTO}`, `\\b(?:fatura|cartao|total|valor)(?: [a-z]+){0,3} e (?:de )?${NUM}${SOLTO}`, `\\b(?:total|valor)(?: (?:de|da|do|fatura|cartao))* ?:? ?${NUM}${SOLTO}`, `${NUM} (?:no|de|o) total\\b`, `${NUM} de (?:fatura|cartao)\\b`,
  `\\b(?:coloca|poe|bota|deixa|muda|corrige|ajusta|troca|atualiza)(?: [a-z]+){0,5} (?:em|por) ${NUM}${SOLTO}`,
];
/** "Fatura 1.435,20", "a fatura do Inter de dezembro: 300", "e a do Inter 300", ou só o número: a frase curta. */
const DELE = `(?:atual|aberta|fechada|mes|que vem|seguinte|esse|este|desse|deste|hoje|agora|aqui|e|eh|total|${BANCOS_RE}|${MESES}|de credito|d[aeo] cartao [a-z0-9 ]{1,30} de (?:${MESES})|d[aeo] cartao|do mes|d[oa] (?:meu |minha )?[a-z0-9]+|de (?:${BANCOS_RE}|${MESES}))`;
const CURTA = [
  `^(?:(?:oi|olha|e|ah|entao|tambem|agora|ja|so|a|o|minha|meu|valor|da|do|de|proxim[ao]) )*(?:fatura|cartao)(?: ${DELE}){0,5}(?: ?[:=])? ?${NUM}[.! ]*$`, `^(?:(?:e|tambem|agora|ja|so) )*[ao] d[oa] [a-z0-9]+(?: [a-z0-9]+)?(?: (?:e|eh))? ${NUM}[.! ]*$`, `^${NUM}[.! ]*$`,
];
/** O cadastro inteiro na frase: "fecha dia 11 e vence dia 28, 1.360", "um 650 fecha 28 vence 4". */
const CADASTRO = [`(?:fecha|vence)(?: dia)? \\d{1,2}, ${NUM}[.! ]*$`, `${NUM},? (?:(?:que|e) )?(?:fecha|vence)`];
const OUTRO_MES = new RegExp(`\\b(?:mes passado|outro mes|mes anterior|(?:fatura|que a) (?:anterior|passada)|ultim[ao] (?:fatura|mes)|que (?:(?:a|o) )?(?:(?:de|em|no) )?(?:ultim[ao]|${MESES}))\\b`);
/** Nem o total nem uma diferença dela: o mínimo, a parcela, o que passa para o outro mês. */
const NAO_E = new RegExp(`(?<!\\bno )\\bminimo\\b|\\b(?:parcel[a-z]+|rotativo|limite)\\b|\\b\\d{1,2} ?x\\b|\\b\\d{1,2} vezes\\b|\\b(?:pass|jog|empurr|mand|lev|deix)[a-z]+ .*\\b(?:pra|para) (?:a |o )?(?:de )?(?:${MESES}|mes que vem|proxim[ao]|outr[ao])\\b`);
const PAGOU = /\b(?:paguei|pagamos|pagar|quitei|adiantei|antecipei)\b/, COMPROU = /\b(?:comprei|compramos|gastei|gastamos|passei|usei)\b/, NO_MES = /\b(?:mes|ja gastei|ate agora|no total)\b/, TIROU = /\b(?:tir(?:a|e|ar|ei)|retir[a-z]+|remov[a-z]+|cancel[a-z]+|apag[a-z]+|exclu[a-z]+|estorn[a-z]+)\b/;
const palavras = (s: string) => ` ${fold(s).replace(/[^a-z0-9]+/g, " ").trim()} `;
const numero = (s: string) => parseValor(s.replace(/\.$/, ""));
/** Os pedaços da frase, para o verbo de um não valer no número do outro ("a luz subiu 80 e a fatura fechou em 900"). */
const pedacos = (f: string) => f.split(/ ?[;!?]+ ?|[.,](?!\d) ?| (?:mas|so que) | e (?=(?:a|o|as|os|ela|ele|minha|meu|fech[a-z]+|deu|ta|agora|comprei|gastei|paguei|parcelei|vence)\b)/).map((p) => p.trim()).filter(Boolean);

/** O que é o valor lido: null é o total; o resto, veja FaturaMudou. */
function oQueE(f: string, valor: number, doMes: boolean): FaturaMudou | null {
  const tem = (p: string, l: string[]) => l.some((re) => [...p.matchAll(new RegExp(re, "g"))].some((m) => m.slice(1).some((x) => x != null && numero(x) === valor)));
  const dele = pedacos(f).filter((p) => tem(p, [NUM])), mais = MAIS.concat(doMes ? [] : PORNELA);
  if (dele.some((p) => NAO_E.test(p)) || (!dele.length && NAO_E.test(f))) return "pergunta";
  const jeito = dele.some((p) => tem(p, mais)) ? "mais" : dele.some((p) => tem(p, MENOS)) ? "menos" : null, total = dele.some((p) => tem(p, E_O_TOTAL)) || (dele.length === 1 && pedacos(f).length === 1 ? tem(f, CURTA) : dele.some((p) => !new RegExp(`^${NUM}[.! ]*$`).test(p) && tem(p, CURTA))) || tem(f, CADASTRO);
  if (jeito && total) return "pergunta";
  if (jeito) return OUTRO_MES.test(f) ? "pergunta" : jeito;
  if (total) return null;
  if (COMPROU.test(f)) return NO_MES.test(f) ? "pergunta" : "soma";
  if (PAGOU.test(f) || TIROU.test(f)) return "pergunta";
  return new RegExp(`\\b(?:${SOBE})\\b`).test(f) ? "subiu" : new RegExp(`\\b(?:${DESCE})\\b`).test(f) ? "desceu" : "sobra";
}

const COMECO = "^(?:(?:oi|olha|e|ah|entao|ih|nossa)[ ,]+)*", DELA = "(?:(?:a|minha|o|meu) )*(?:fatura|cartao)(?: d[oe] (?:cartao|credito|cartao de credito))? (?:ja |agora )?", NA = "(?:na|da) (?:minha )?fatura[.! ]*$";
/** A frase inteira conta a mudança, e nada mais: só esta a leitura do próprio app entende sozinha. */
const SO_ISSO = [
  `${COMECO}${DELA}(?:${SOBE}|${DESCE}) (?:mais )?${UNS}${NUM}[.! ]*$`, `${COMECO}${DELA}(?:veio|deu|ficou) ${UNS}${NUM} (?:a|de) (?:mais|menos)(?: (?:do )?que [a-z ]+)?[.! ]*$`, `${COMECO}(?:mais |menos |\\+ ?)${NUM} ${NA}`,
  `${COMECO}(?:tira|desconta|abate|soma|acrescenta|acrescentaram|adicionei|adiciona|joga|poe|bota|coloca|lanca|cobraram|esqueci|esqueci de contar|faltou|faltou contar) ${NUM} (?:de (?:${ENCARGO}) )?${NA}`,
  `${COMECO}(?:(?:veio|teve|cobraram|a) )*(?:${ENCARGO}) de ${NUM} ${NA}`, `${COMECO}${DELA}(?:veio|fechou|ficou|deu) (?:com )?${NUM} de (?:${ENCARGO})[.! ]*$`, `${COMECO}${DELA}(?:${SOBE}|${DESCE}|foi|passou) (?:pra|para) ${NUM}[.! ]*$`,
];
const OUTRO = /\boutr[oa]s?\b(?! (?:mes|dia|vez|coisa|gasto|compra|hora|semana|parcela|valor))|\bsegund[oa] (?:cartao|fatura)\b|\b(?:dois|duas|2) (?:cartoes|faturas)\b|\btambem tenho\b/, MESMO = /\b(?:eh|e|foi) (?:o|a|no|na) mesm[oa]\b|\bmesmo cartao\b/;

/**
 * Marca, pelas palavras dela, o que é cada valor de fatura e de que cartão ele é. `atual`: o que a fatura tem hoje, quando há um cartão
 * só. Sem o cérebro (`sozinho`), lê também a frase que só conta a mudança. `nomes`: os cartões dela, porque quem lê a fatura de um mês
 * encurta "Itaú Black" para "Itaú", que pode ser o outro.
 */
export function faturaQueMudou(intents: Intent[], text: string, sozinho: boolean, atual: number | null, nomes: string[] = []): Intent[] {
  const f = fold(text.replace(SOMA_DO_BOTAO, "").replace(/(^|[\s,])é(?=[\s:])/gi, "$1eh")).replace(/\s+/g, " ").trim(); // o número falado já chega em algarismo (falado.ts)
  if (sozinho && !intents.some((i) => i.kind === "cartao" || i.kind === "faturaMes")) {
    const valor = numero(SO_ISSO.map((re) => f.match(new RegExp(re))?.[1]).find(Boolean) ?? "");
    if (valor) intents = [{ kind: "cartao", fechamento: null, vencimento: null, fatura: valor }];
  }
  type Do = Extract<Intent, { kind: "cartao" }>;
  // duas faturas na mesma mensagem: a mais perto da que já está aqui é a dela, e as outras são de outro cartão
  const valores = intents.filter((i): i is Do => i.kind === "cartao" && Boolean(i.fatura) && !i.de), longe = (i: Do) => Math.abs(i.fatura! - (atual ?? i.fatura!)), fila = atual ? [...valores].sort((a, b) => longe(a) - longe(b)) : valores;
  const duas = valores.filter((i) => !eDiferenca(oQueE(f, i.fatura!, false) ?? undefined)).length > 1;
  let n = 0;
  return intents.map((i0) => {
    if (i0.kind === "faturaMes") {
      const mudou = oQueE(f, i0.valor, true), inteiro = nomes.filter((x) => fold(x) !== "cartao" && palavras(f).includes(palavras(x)) && fold(x).startsWith(fold(i0.cartao ?? ""))).sort((a, b) => b.length - a.length)[0];
      return { ...i0, ...(mudou ? { mudou } : {}), ...(inteiro ? { cartao: inteiro } : {}) };
    }
    if (i0.kind !== "cartao" || !i0.fatura || i0.de) return i0;
    const i = fila[n++], { nome, ...resto } = i, dito = oQueE(f, i.fatura!, false);
    const de = duas ? (n > 1 ? "outro" : atual ? "varios" : null) : MESMO.test(f) ? "mesmo" : OUTRO.test(f) ? "outro" : null;
    // "é o mesmo cartão", sem o valor na frase: ela confirma o total que tinha dito antes
    const mudou = de === "mesmo" && dito === "sobra" ? null : dito;
    return { ...resto, ...(nome && !/^(?:o |a |meu )?(?:outr|segund|mesm)/.test(fold(nome)) ? { nome } : {}), ...(mudou ? { mudou } : {}), ...(de ? { de } : {}) };
  });
}

/** O total novo, a partir do que a fatura tinha. null: não dá para saber, e o app pergunta sem mudar nada. */
export function totalMudado(estava: number, valor: number, mudou: FaturaMudou): number | null {
  if (mudou === "soma") return r2(estava + valor);
  if (mudou === "mais" || mudou === "menos") return estava <= valor ? null : r2(mudou === "mais" ? estava + valor : estava - valor);
  if (mudou === "pergunta") return null;
  return estava > 0.004 && (valor < estava / 2 || (mudou === "subiu" && valor < estava) || (mudou === "desceu" && valor > estava)) ? null : valor;
}
/** O total do botão, com a fatura de agora: se ela mudou depois da pergunta, soma a diferença ao que há. Tocado de novo, não soma. */
export const totalDoBotao = (tem: number, total: number, dif: number): number => (Math.abs(tem - total) < 0.005 || tem + dif < 0.005 ? total : r2(tem + dif));
/** A diferença (e não um total de que se duvida). */
export const eDiferenca = (m: FaturaMudou | undefined): boolean => m === "mais" || m === "menos" || m === "soma" || m === "pergunta";
/** Bem diferente do que há (mais de 20%): com outro nome, pode ser outro cartão. */
export const longeDe = (valor: number, tem: number): boolean => tem > 0.004 && Math.abs(valor - tem) > tem * 0.2 + 0.004;
/** A pergunta de quando não dá para saber o total novo. `qual`: "fatura do cartão Itaú de dezembro". */
export const quantoDeuNoTotal = (qual: string, mes: string, estava: number): string =>
  `A fatura de *${mes}* está ${estava > 0.004 ? `com *${money(estava)}*` : "sem valor"} aqui. Quanto ela deu no total? Mande, por exemplo: *${qual} ${estava > 0.004 ? "1.400" : "900"}*. Ainda não mudei nada.`;
/** "55", depois de "Quanto ela deu no total?", com R$ 873,40 na fatura: pode ser o que saiu dela. Pergunta uma vez antes de trocar. */
export function confereOTotal(e: { tinha?: number; confere?: string }, completa: string): { texto: string; botoes: { titulo: string; texto: string }[] } | null {
  const valor = parseValor(completa.split(" ").at(-1)!), sim = `Sim, deu ${money(valor ?? 0)}`;
  if (!valor || e.confere || !e.tinha || valor >= e.tinha / 2) return null;
  return { texto: `A fatura toda deu *${money(valor)}*? Aqui ela está com *${money(e.tinha)}*. Ainda não mudei nada.`, botoes: [{ titulo: sim.length > 20 ? "Sim, é isso" : sim, texto: completa }, { titulo: "Não, deixa assim", texto: "deixa como está" }] };
}
