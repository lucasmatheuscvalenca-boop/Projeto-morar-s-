// O dinheiro que a pessoa acha que vem: "acho que esse mês vem uns 1.100", "talvez caia 400 do freela", "se der certo entra
// 600 na sexta". Fica guardado como "deve entrar" (o `previsto` da fonte, em fontes.ts) e não aumenta o livre nem o que dá
// para gastar hoje até cair. O que ela afirma com data ("vou receber 300 do João dia 18") continua sendo um ganho a receber.
// Funções puras (sem servidor), testadas em tests/previsao-em-duvida.test.ts.
import { valoresDaFrase } from "./anotacaoClara";
import { addDays, addMonths, monthKeyOf, monthName, parseISO } from "./dates";
import type { Income } from "./finance";
import { acharFonte, aindaVale, ehDaFonte, nomeGuardado, NOMES_DE_FONTE, quandoDeve, quedasDoMes, type DadosDaRenda, type FonteRenda } from "./fontes";
import { money, parseValor } from "./money";
import { numerosDaPergunta, parseMessage, type Intent } from "./parser";
import { capitalize, fold } from "./text";

export interface Previsto { nome: string; valor: number; dia: number | null; /** AAAA-MM */ mes: string }
export interface SabeDaRenda { fontes?: FonteRenda[]; incomes: Pick<Income, "month" | "descricao" | "auto" | "status" | "ganhoManual" | "valorSistema" | "tipo">[]; /** as contas dela, pelo nome */ contas: string[]; /** quem deve a ela: já é o empréstimo */ devem: string[] }

/** O nome de quando ela não disse de onde vem: é o mesmo que "recebi 500" recebe. */
const SEM_NOME = "Recebimento";
const DIA = String.raw`(?:dia d\d{1,2}(?: de [a-z]+)?|(?:n?[ao] |n?essa |proxim[ao] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: que vem)?|amanha|hoje)`;
const MES_DITO = String.raw`(?:(?:n?[ao] )?(?:mes que vem|proximo mes)|(?:(?:em|de|pra|para) )?(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))`;
/** Ela não tem certeza de que vem. "Pode anotar" é pedido, e não dúvida. */
const SE_DER = /\b(?:se|caso) (?:(?:o|a|os|as|eu|meu|minha|tudo|nada|deus|ele|ela|eles|isso|mesmo) )*(?:[a-z]+ ){0,2}?(?:der|rolar|sair|vier|cair|quiser|fechar(?:em)?|pagar(?:em)?|vender(?:mos)?|bater|conseguir|confirmar|aprovar(?:em)?|liberar(?:em)?|fizer|entrar|passar|tudo)\b(?: (?:certo|bem|mesmo|la|tudo))*/;
const DUVIDA = new RegExp(String.raw`\b(?:acho|achando|acredito|imagino|creio|calculo|estimo|chuto|talvez|quem sabe|tomara|espero|provavel(?:mente)?|parece que|capaz (?:de|que)|nao (?:sei|tenho) (?:se|certeza)|sem certeza|(?:e|eh) possivel|pode(?:m|ria)? (?:ser|vir|cair|entrar|dar|pintar|rolar|chegar))\b|${SE_DER.source}`);
/** "uns 1.100": o valor é palpite. Sozinho não diz que ainda vai cair ("gastei uns 40"). */
const APROXIMA = /\b(?:uns|umas|mais ou menos|por volta de|cerca de|em torno de|perto de|quase)(?: r\$)? ?$/;
const APROXIMA_DEPOIS = /^(?: ?(?:reais|conto|contos))?,? (?:mais ou menos|por ai|e pouco|ou menos|ou mais)\b/;
const VAI_VIR = /\b(?:vai|vao|vou|vamos|(?:n?esse|n?este|desse|deste) mes|mes que vem|proximo mes)\b/;
const DEVE = /\bdeve(?:m|ria|riam)?\b/;
const JA_CAIU = /\b(?:caiu|cairam|entrou|entraram|recebi|recebemos|ganhei|veio|vieram|chegou|chegaram|pag(?:ou|aram)|deposit(?:ou|aram)|pingou|mand(?:ou|aram)|pass(?:ou|aram)|transferi(?:u|ram)|devolve(?:u|ram)|rende(?:u|ram)|deu|deram|foi|foram|fiz|fizemos|vend(?:i|emos)|tirei|faturei|lucrei|juntei|peguei|saquei|levei)\b/;
/** O dinheiro entra, sem dúvida, e o que pode ser também uma conta ("a luz vem uns 200"). */
const ENTRA = /\b(?:cai|caia|caiam|cair|(?<!vou )entrar?|entram|entrem?|pinga|pingar|pingue|me (?:pag\w+|pass\w+|deposit\w+|mand\w+|dar?|dao|de)|(?:receb(?:er|a)|ganhar|ganhe|tirar|faturar)(?: (?:da|do|de|uns|umas|mais ou menos|mais|so|cerca|em torno|por volta|pelo menos|quase|r\$)| d[aeo] [a-z]+)* ?\d)/;
const VEM = /\b(?:vem|vir|venha|venham|da|dar|de|ser|sera|chega|chegar|chegue)\b/;
const SAI = /(?<!\bme )\bpag(?:ar|o|amos)\b|\b(?:gast\w+|compr\w+|custa\w*|contas?|faturas?|boletos?|cartao|parcelas?|mensalidades?|multas?|juros|tarifas?|impostos?|ipva|iptu|taxas?|luz|agua|internet|condominio|aluguel|emprest\w+|devolv\w+|guardar|limite|desconto|orcamento)\b/;
const HABITO = /\b(?:tod[oa]s?|sempre|costuma\w*|cada|por (?:mes|semana|dia)|mensal|variad?\w*|recebo|ganho|normalmente|geralmente|em media|a partir)\b/;
/** O que não faz parte do nome de quem paga. */
const SOBRA = /\b(?:oi|ola|olha|entao|bom dia|boa tarde|boa noite|banqueiro|eu|que|q|o|a|os|as|um|uma|uns|umas|d[aeo]s?|n[ao]s?|em|e|ou|pr[ao]|para|por|pelo|pela|mim|me|meu|minha|meus|minhas|vai|vao|vou|vamos|dev\w+|ainda|mais|menos|so|la|ai|ja|tambem|mesmo|hoje|dinheiro|grana|ganho|valor|reais|conto|contos|r|mas|la|tipo|volta|torno|cerca|quase|ali|aqui|com|certeza|(?:n?esse|n?este|desse|deste) mes|mes|semana(?: que vem)?|proxim[ao]|fim|final)\b/g;

/** A frase sem acento, com os dias fora dos valores ("dia d22"), e cada valor com o que vem antes e depois dele. */
function comValores(texto: string): { f: string; valores: { v: number; antes: string; depois: string }[] } {
  if (texto.length > 2000) return { f: "", valores: [] };
  const f = fold(numerosDaPergunta(texto)).replace(/\s+/g, " ").trim().replace(/\bdia (?=\d{1,2}\b)/g, "dia d");
  const certos = valoresDaFrase(texto), achados: { v: number; de: number; ate: number }[] = [];
  for (const m of f.matchAll(/(?<![a-z\d.,])(\d[\d.,]*)( ?mil\b| ?k\b)?/g)) {
    const n = parseValor(m[1].replace(/[.,]+$/, "")), v = n == null ? null : Math.round(n * (m[2] ? 1000 : 1) * 100) / 100;
    if (v != null && certos.some((x) => Math.abs(x - v) < 0.005)) achados.push({ v, de: m.index!, ate: m.index! + m[0].replace(/[.,]+$/, "").length });
  }
  return { f, valores: achados.map((x, k) => ({ v: x.v, antes: f.slice(k ? achados[k - 1].ate : 0, x.de), depois: f.slice(x.ate, achados[k + 1]?.de ?? f.length) })) };
}
/** Só o pedaço da frase que fala deste valor: "vou no mercado, e acho que vem" → "acho que vem". */
function oPedaco(antes: string): string {
  const ps = antes.split(/[,;.!:]\s+|\s+mas\s+|\s+e\s+(?=(?:eu |tambem )?(?:vou|vai|vao|acho|talvez|deve|recebi|gastei|paguei|o|a|meu|minha)\b)/);
  let k = ps.length - 1;
  // "se der certo, uns 400", "a comissão, acho que uns 1.080": o verbo está no pedaço de antes
  while (k > 0 && !(ENTRA.test(`${ps.slice(k).join(" ")} 1`) || VEM.test(ps.slice(k).join(" ")) || JA_CAIU.test(ps.slice(k).join(" ")))) k--;
  // "se der certo, entra 600": a condição vem antes da vírgula
  if (k > 0 && new RegExp(`(?:${SE_DER.source})$`).test(ps[k - 1].trim())) k--;
  return ps.slice(k).join(" ");
}
/** O que a frase diz deste valor, antes e depois dele. Null: ele não está na frase. */
function doValor(texto: string, valor: number): { antes: string; depois: string; tudo: string } | null {
  const x = comValores(texto).valores.find((y) => Math.abs(y.v - valor) < 0.005);
  if (!x) return null;
  const antes = oPedaco(x.antes), depois = x.depois.split(/[;.!]\s|,? (?:e|mas) (?=(?:eu |tambem )?(?:vou|vai|acho|gastei|paguei|recebi)\b)/)[0];
  return { antes, depois, tudo: `${antes} # ${depois}` };
}
/** Ela disse este valor sem certeza de que vem? */
export function emDuvida(texto: string, valor: number): boolean {
  const x = doValor(texto, valor);
  if (!x) return false;
  const { antes, depois, tudo } = x;
  if (JA_CAIU.test(antes) || JA_CAIU.test(depois.split(",")[0])) return false;
  if (DUVIDA.test(antes) || DUVIDA.test(depois)) return true;
  if ((APROXIMA.test(antes) || APROXIMA_DEPOIS.test(depois)) && (VAI_VIR.test(tudo) || DEVE.test(tudo) || SE_DER.test(tudo))) return true;
  // "deve vir 1.100", sem dizer o dia. Com o dia, ela está contando com ele
  return DEVE.test(tudo) && !new RegExp(`\\b${DIA}\\b`).test(tudo);
}
/** O dia e o mês de que a frase fala, lidos como em "vou receber 300 dia 18". */
function quando(f: string, hoje: string): { dia: number | null; mes: string | null } {
  const dito = f.match(new RegExp(`\\b(?:${DIA}(?: d?${MES_DITO})?|${MES_DITO})\\b`))?.[0];
  if (!dito) return { dia: null, mes: /\b(?:semana que vem|proxima semana)\b/.test(f) ? monthKeyOf(addDays(hoje, 7)) : null };
  const g = parseMessage(`vou receber 100 de xis ${dito.replace(/^dia d/, "dia ").replace(/^(?=janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/, "em ")}`, hoje)[0];
  return g?.kind === "ganhoFixo" ? { dia: g.dia, mes: g.aPartirDe ?? null } : { dia: null, mes: null };
}
/** O mês certo para o dia dito: "dia 5", no dia 14, é o do mês que vem. */
const noMes = (dia: number | null, mes: string | null | undefined, hoje: string): string => {
  const atual = monthKeyOf(hoje);
  return mes && mes > atual ? mes : dia && dia < parseISO(hoje).d ? addMonths(atual, 1) : atual;
};
/** O nome do dinheiro na frase: o que ela já contou, o tipo ("comissão", "freela") ou quem paga. Null: não dá para saber. */
function nomeNa(f: string, texto: string, sabe: SabeDaRenda): string | null {
  const guardados = [...(sabe.fontes ?? []).map((x) => x.nome), ...sabe.incomes.filter((i) => !i.auto).map((i) => i.descricao)];
  const tipo = NOMES_DE_FONTE.find(([re]) => re.test(f))?.[1];
  if (tipo) return acharFonte(sabe.fontes, tipo)?.nome ?? nomeGuardado(tipo, guardados) ?? tipo;
  const resto = f.replace(SE_DER, " ").replace(DUVIDA, " ").replace(new RegExp(`\\b(?:${DIA}|${MES_DITO})\\b`, "g"), " ").replace(/\d[\d.,]*(?: ?mil| ?k)?/g, " ")
    .replace(/\b(?:cai\w*|entr(?:a|ar|am|e|em)|ping\w+|(?:pag|pass|deposit|mand)\w+|receb\w+|ganh\w+|tirar|faturar|vem|vir|venham?|sera?|cheg\w+|acho|talvez|tomara|espero|certo|da|dar)\b/g, " ").replace(SOBRA, " ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!resto) return "";
  const ps = resto.split(" ");
  if (ps.length > 3) return null;
  // do jeito que ela escreveu, com o "do" do meio ("cliente do site")
  const deles = texto.split(/[^\p{L}]+/u).filter(Boolean), ini = deles.findIndex((x) => fold(x) === ps[0]), fim = deles.findLastIndex((x) => fold(x) === ps[ps.length - 1]);
  const trecho = deles.slice(ini, fim + 1), limpo = ini >= 0 && trecho.every((x) => ps.includes(fold(x)) || /^(?:d[aeo]s?|e)$/i.test(x)) ? trecho.join(" ") : ps.join(" ");
  return nomeGuardado(resto, guardados) ?? capitalize(limpo);
}

/** "acho que esse mês a comissão vem uns 1.100", lido sem ninguém para ajudar. Null: pode ser outra coisa, e o app pergunta. */
export function lerPrevisto(texto: string, sabe: SabeDaRenda, hoje: string): Previsto | null {
  if (texto.length > 140 || /[?\n%]/.test(texto)) return null;
  const { f: inteira, valores } = comValores(texto), f = inteira.replace(/\bna (?:minha )?conta\b/g, " ");
  if (valores.length !== 1 || valores[0].v < 1 || !emDuvida(texto, valores[0].v)) return null;
  const semDuvida = f.replace(SE_DER, " ").replace(DUVIDA, (x) => (ENTRA.test(x) || VEM.test(x) ? x : " "));
  if (JA_CAIU.test(semDuvida) || SAI.test(semDuvida) || HABITO.test(f) || /\bnao\b/.test(semDuvida)) return null;
  if ([...sabe.contas, ...sabe.devem].some((c) => ` ${f} `.includes(` ${fold(c).trim()} `))) return null;
  const certo = ENTRA.test(f), nome = nomeNa(f, texto, sabe);
  if (nome == null || (!certo && !VEM.test(f))) return null;
  // "acho que o conserto vai dar uns 300" é conta: sem um verbo de quem recebe, só com um dinheiro que ela tem
  if (!certo && nome && !NOMES_DE_FONTE.some(([re]) => re.test(f)) && !acharFonte(sabe.fontes, nome)) return null;
  const q = quando(f, hoje), costumam = (sabe.fontes ?? []).filter((x) => !x.so);
  // "acho que esse mês vem uns 1.100", sem dizer o quê: é o que ela recebe e varia, se for um só
  const dele = nome || (costumam.length === 1 ? costumam[0].nome : certo ? SEM_NOME : null);
  return dele ? { nome: dele, valor: valores[0].v, dia: q.dia, mes: noMes(q.dia, q.mes, hoje) } : null;
}

const valorDele = (i: SabeDaRenda["incomes"][number]) => i.ganhoManual ?? i.valorSistema ?? 0;
/** O que ela só acha que vem: guarda como "deve entrar". O que já está contado no mês não cresce com um palpite, e pode diminuir. */
function oIntent(p: Previsto, sabe: SabeDaRenda, hoje: string): Intent {
  const dela = (i: SabeDaRenda["incomes"][number]) => !i.auto && ehDaFonte(i.descricao, { nome: p.nome });
  const aberta = sabe.incomes.find((i) => i.month === p.mes && i.status === "Pendente" && dela(i));
  if (aberta && p.valor < valorDele(aberta) - 0.005) return { kind: "ganhoFixo", descricao: aberta.descricao, valor: p.valor, dia: p.dia, parcelas: 1, vem: true, ...(p.mes > monthKeyOf(hoje) ? { aPartirDe: p.mes } : {}) };
  const meses = [...new Set(sabe.incomes.filter((i) => !i.auto && i.month <= p.mes).map((i) => i.month))].sort(), ultimo = meses[meses.length - 1];
  const fixo = aberta ?? sabe.incomes.find((i) => i.month === ultimo && i.tipo === "Fixo" && dela(i));
  // o salário deste mês já caiu: o que ainda vem é outro dinheiro
  if (fixo && !aberta && fixo.month === p.mes && p.mes === monthKeyOf(hoje)) return { kind: "fontes", fontes: [], previsto: { ...p, nome: SEM_NOME } };
  if (fixo) return { kind: "conversa", texto: `Já conto com *${money(valorDele(fixo))}* (${fixo.descricao}) em ${monthName(p.mes).toLowerCase()}. Quando cair, me diga quanto veio que eu acerto.` };
  return { kind: "fontes", fontes: [], previsto: p };
}
/**
 * O que foi lido, com o dinheiro dito em dúvida fora do livre: vale para quem conversa e para a leitura do próprio app. Null:
 * nada na frase é um palpite de dinheiro que vem.
 */
export function soPrevisto(intents: Intent[], texto: string, sabe: SabeDaRenda, hoje: string): Intent[] | null {
  const lido = lerPrevisto(texto, sabe, hoje);
  if (intents.length === 1 && intents[0].kind === "desconhecido") return lido ? [oIntent(lido, sabe, hoje)] : null;
  let mudou = false;
  const certos = intents.flatMap((i): Intent[] => {
    const eLido = (v: number | null | undefined) => lido != null && v != null && Math.abs(v - lido.valor) < 0.005;
    // "esse mês vem uns 1.100", lido como conta que vem ou como gasto
    if (((i.kind === "valorDaConta" && i.vem != null) || i.kind === "gasto" || i.kind === "gastoPrevisto") && intents.length === 1 && eLido(i.valor)) { mudou = true; return [oIntent(lido!, sabe, hoje)]; }
    if (i.kind === "fontes" && !i.previsto && i.fontes.length === 1 && !i.fontes[0].acabou && eLido(i.fontes[0].de) && eLido(i.fontes[0].ate ?? i.fontes[0].de)) {
      mudou = true;
      return [oIntent(lido!, sabe, hoje), ...(i.sobre?.length ? [{ ...i, fontes: [] }] : [])];
    }
    if ((i.kind !== "ganhoFixo" && i.kind !== "recebimento") || i.valor == null || !emDuvida(texto, i.valor)) return [i];
    // todo mês, ou em várias parcelas: só com a certeza de que ela fala de uma vez só
    if (i.kind === "ganhoFixo" && i.parcelas !== 1 && !eLido(i.valor)) return [i];
    const nome = (i.kind === "ganhoFixo" ? i.descricao : i.de).trim(), f = fold(texto);
    // "acho que o Bruno me devolve 50 sexta": o empréstimo tem o lugar dele, e ainda não voltou
    const deve = sabe.devem.find((x) => fold(x).trim() === fold(nome));
    if (deve && i.kind === "ganhoFixo") return [i];
    mudou = true;
    if (deve) return [{ kind: "devolucao", pessoa: deve, valor: i.valor, vai: "" }];
    const q = quando(doValor(texto, i.valor)!.tudo, hoje);
    // sem o nome na leitura, vem "Salário": só vale se foi ela quem disse
    const semNome = !nome || /^(?:recebimento|ganho(?: a receber)?|dinheiro)$/i.test(nome) || (/^salario$/.test(fold(nome)) && !/\b(?:salario|ordenado|holerite|pagamento|pro.?labore)\b/.test(f)) || /^acho\b/i.test(nome);
    const dia = (i.kind === "ganhoFixo" ? i.dia : null) ?? q.dia ?? (eLido(i.valor) ? lido!.dia : null);
    const dele = semNome ? (eLido(i.valor) ? lido!.nome : SEM_NOME) : acharFonte(sabe.fontes, nome)?.nome ?? nome;
    return [oIntent({ nome: dele, valor: i.valor, dia, mes: noMes(dia, (i.kind === "ganhoFixo" ? i.aPartirDe : null) ?? q.mes, hoje) }, sabe, hoje)];
  });
  return mudou ? certos : null;
}

/** Guarda o que deve entrar e diz, em uma linha, que ainda não conta. */
export function guardarPrevisto(d: DadosDaRenda & { fontes?: FonteRenda[] }, p: Previsto, agora: string, hoje: string): { line: string; fontes: FonteRenda[] } {
  const valem = (d.fontes ?? []).filter((f) => aindaVale(f, hoje)), ja = acharFonte(valem, p.nome);
  const caiu = d.incomes.filter((i) => i.month === p.mes && !i.auto && ehDaFonte(i.descricao, ja ?? { nome: p.nome })).length;
  const previsto = { mes: p.mes, valor: p.valor, ...(p.dia ? { dia: p.dia } : {}), ...(caiu ? { ja: caiu } : {}) };
  const { pula, ...velha } = ja ?? { id: `p${Date.parse(agora).toString(36)}${valem.length}`, nome: capitalize(p.nome).slice(0, 40), dias: [] as number[], so: true as const, em: agora };
  // "não vem este mês" e depois "acho que vem": vale o que ela disse por último
  const fica = (pula ?? []).filter((k) => k !== p.mes);
  const nova: FonteRenda = { ...velha, ...(fica.length ? { pula: fica } : {}), previsto };
  const q = quedasDoMes([nova], d, p.mes, hoje)[0], dia = p.dia ?? (q && !q.semDia ? Number(q.data.slice(8, 10)) : null);
  return {
    line: `Entendi: devem entrar uns *${money(p.valor)}*${p.nome === SEM_NOME ? "" : ` (${nova.nome})`} ${quandoDeve({ mes: p.mes, dia })}. Só conto com esse dinheiro quando ele cair.`,
    fontes: ja ? valem.map((f) => (f === ja ? nova : f)) : [...valem, nova],
  };
}

/** "recebi 1.080", sem dizer de quê, com 1.100 para entrar neste mês: é ele. */
export function previstoQueCaiu(d: DadosDaRenda & { fontes?: FonteRenda[] }, valor: number, mes: string) {
  const perto = quedasDoMes(d.fontes, d, mes, `${mes}-01`).filter((q) => q.previsto && q.fonte.nome !== SEM_NOME && Math.abs(valor - q.valor!) <= q.valor! * 0.25);
  return perto.length === 1 ? perto[0] : null;
}
