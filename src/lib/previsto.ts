// O dinheiro que a pessoa acha que vem: "acho que esse mês vem uns 1.100", "talvez caia 400 do freela", "se der certo entra
// 600 na sexta". Fica guardado como "deve entrar" (o `previsto` da fonte, em fontes.ts) e não aumenta o livre nem o que dá
// para gastar hoje até cair. O que ela afirma com data ("vou receber 300 do João dia 18") continua sendo um ganho a receber.
// Funções puras (sem servidor), testadas em tests/previsao-em-duvida.test.ts.
import { valoresDaFrase } from "./anotacaoClara";
import { art } from "./coordenador";
import { addDays, addMonths, monthKeyOf, monthName, parseISO } from "./dates";
import type { Income } from "./finance";
import { acharFonte, aindaVale, ehDaFonte, nomeGuardado, NOMES_DE_FONTE, quandoDeve, quedasDoMes, SEM_NOME, type DadosDaRenda, type FonteRenda } from "./fontes";
import { money, parseValor } from "./money";
import { mesMaisProximo, numerosDaPergunta, parseMessage, type Intent } from "./parser";
import { capitalize, fold } from "./text";

export interface Previsto { nome: string; valor: number; dia: number | null; /** AAAA-MM */ mes: string; /** "entre 500 e 800": o `valor` é o menor, e este o maior */ ate?: number; /** "na verdade 900": o palpite que ela está acertando (o id da fonte) */ troca?: string }
export interface SabeDaRenda { fontes?: FonteRenda[]; incomes: Pick<Income, "month" | "descricao" | "auto" | "status" | "ganhoManual" | "valorSistema" | "tipo" | "dia">[]; /** as contas dela, pelo nome */ contas: string[]; /** quem deve a ela: já é o empréstimo */ devem: string[] }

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
const ENTRA = /\b(?:cai|caem|caia|caiam|cair|(?<!vou )entrar?|entram|entrem?|pinga|pingar|pingue|me (?:pag\w+|pass\w+|deposit\w+|mand\w+|dar?|dao|de)|(?:receb(?:er|a)|ganhar|ganhe|tirar|faturar)(?: (?:da|do|de|uns|umas|mais ou menos|mais|so|cerca|em torno|por volta|pelo menos|quase|r\$)| d[aeo] [a-z]+)* ?\d)/;
const VEM = /\b(?:vem|vir|venha|venham|da|dar|de|ser|sera|chega|chegar|chegue)\b/;
const SAI = /(?<!\bme )\bpag(?:ar|o|amos)\b|\b(?:gast\w+|compr\w+|custa\w*|contas?|faturas?|boletos?|cartao|parcelas?|mensalidades?|multas?|juros|tarifas?|impostos?|ipva|iptu|taxas?|luz|agua|internet|condominio|aluguel|emprest\w+|devolv\w+|guardar|limite|desconto|orcamento)\b/;
const HABITO = /\b(?:tod[oa]s?|sempre|costuma\w*|cada|por (?:mes|semana|dia)|mensal|variad?\w*|recebo|ganho|normalmente|geralmente|em media|a partir)\b/;
/** "uma parte do salário", "300 de adiantamento", "uns 500 do salário": o resto ainda vem. */
const PARTE = /\b(?:parte|pedaco|metade|adiant\w+|antecip\w+|vale|quinzena|primeira)\b/;
const SO_ISSO = /\b(?:so|somente|apenas)\b/;
/** "uns 200 a menos", "pelo menos 2.000": o número não é o que vem. */
const NAO_E_O_TOTAL = /\d(?: ?mil| ?k)?(?: reais)? (?:(?:a|de) )?(?:menos|mais|desconto)\b|\b(?:pelo menos|no minimo|mais (?:de|que)|acima de|a partir de)\b/;
/** "acho que meu salário vai para 3.000", "vai cair para 2.000": é o valor de todo mês que pode mudar, e não um dinheiro que vem. */
const MUDA = String.raw`(?:aument\w+|sobe|sub(?:ir|a|iu)|reajust\w+|baix\w+|diminu\w+|cair|caia|reduz\w+)`;
const MUDA_DE_VALOR = new RegExp(String.raw`\b(?:vai|vao|va|ir|pode|deve|iria|passa(?:r|ra)?|${MUDA})(?: [a-z]+){0,4} (?:para|pra)(?: (?:uns|r\$))* ?\d`);
const OUTRO_VERBO = /\b(?:vou|vai|vao|vem|vir|venha\w*|cai\w*|caem|entr\w+|cheg\w+|deve\w*|receb\w+|ganh\w+|pag\w+|gast\w+|compr\w+|guard\w+|tenho|preciso|quero)\b/;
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
  // "acho que vou receber 500 do João e 800 da Ana": sem outro verbo no meio, a dúvida é dos dois
  const { valores } = comValores(texto), k = valores.findIndex((y) => Math.abs(y.v - valor) < 0.005);
  if (k > 0 && valores[k].antes.length < 60 && !/[.;!]\s/.test(valores[k].antes) && !OUTRO_VERBO.test(valores[k].antes) && !JA_CAIU.test(valores[k].antes) && DUVIDA.test(doValor(texto, valores[k - 1].v)!.antes) && emDuvida(texto, valores[k - 1].v)) return true;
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
    .replace(/\b(?:cai\w*|caem|entr(?:a|ar|am|e|em)|ping\w+|(?:pag|pass|deposit|mand)\w+|receb\w+|ganh\w+|tirar|faturar|vem|vir|venham?|sera?|cheg\w+|acho|talvez|tomara|espero|certo|da|dar)\b/g, " ").replace(SOBRA, " ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!resto) return "";
  const ps = resto.split(" ");
  if (ps.length > 3) return null;
  // do jeito que ela escreveu, com o "do" do meio ("cliente do site")
  const deles = texto.split(/[^\p{L}]+/u).filter(Boolean), ini = deles.findIndex((x) => fold(x) === ps[0]), fim = deles.findLastIndex((x) => fold(x) === ps[ps.length - 1]);
  const trecho = deles.slice(ini, fim + 1), limpo = ini >= 0 && trecho.every((x) => ps.includes(fold(x)) || /^(?:d[aeo]s?|e)$/i.test(x)) ? trecho.join(" ") : ps.join(" ");
  return nomeGuardado(resto, guardados) ?? capitalize(limpo);
}

/** "entre 500 e 800", "de 500 a 800", "500 ou 600": vale o menor, para o app não contar com mais do que vem. */
function menorDaFaixa(texto: string): { texto: string; ate: number } | null {
  const m = texto.match(/(?<![\d.,/])(?<!\bdias? )(?:(entre)\s+|de\s+)?(?:(?:uns|umas|r\$)\s*)*(\d[\d.,]*)(\s?(?:mil|k)\b)?(?:\s+(e|a|at[eé]|ou)\s+|\s?-\s?)(?:(?:uns|umas|r\$)\s*)*(\d[\d.,]*\d|\d)(\s?(?:mil|k)\b)?(?!\d|\s?(?:x|vezes|horas?)\b)/i);
  // "500 e 800", sem o "entre", são dois
  if (!m || (/^e$/i.test(m[4] ?? "") && !m[1])) return null;
  const v = (n: string, mil?: string) => (parseValor(n.replace(/[.,]+$/, "")) ?? 0) * (mil ? 1000 : 1);
  // "de 1 a 2 mil": o "mil" do fim vale para os dois
  const mil = m[3] ?? (m[6] && v(m[2]) < 100 ? m[6] : undefined), de = v(m[2], mil), ate = v(m[5], m[6]);
  return de >= 1 && ate > de && ate <= de * 10 ? { texto: texto.replace(m[0], ` uns ${m[2]}${mil ?? ""}`), ate } : null;
}
/** "acho que esse mês a comissão vem uns 1.100", lido sem ninguém para ajudar. Null: pode ser outra coisa, e o app pergunta. */
export function lerPrevisto(texto: string, sabe: SabeDaRenda, hoje: string): Previsto | null {
  const faixa = texto.length > 140 ? null : menorDaFaixa(numerosDaPergunta(texto)), um = faixa ? lerUm(faixa.texto, sabe, hoje) : null;
  return um ? { ...um, ate: faixa!.ate } : lerUm(texto, sabe, hoje);
}
function lerUm(texto: string, sabe: SabeDaRenda, hoje: string): Previsto | null {
  if (texto.length > 140 || /[?\n%]/.test(texto)) return null;
  const { f: inteira, valores } = comValores(texto), f = inteira.replace(/\bna (?:minha )?conta\b/g, " ");
  if (valores.length !== 1 || valores[0].v < 1 || !emDuvida(texto, valores[0].v)) return null;
  const semDuvida = f.replace(SE_DER, " ").replace(DUVIDA, (x) => (ENTRA.test(x) || VEM.test(x) ? x : " "));
  if (MUDA_DE_VALOR.test(f) || JA_CAIU.test(semDuvida) || SAI.test(semDuvida) || HABITO.test(f) || /\bnao\b/.test(semDuvida)) return null;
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
const escrito = (v: number) => String(v).replace(".", ",");
const naoMexi = (i: SabeDaRenda["incomes"][number]) => `Aqui você recebe *${money(valorDele(i))}* (${i.descricao}), e não mexi nisso.`;
/**
 * O que ela só acha que vem: guarda como "deve entrar". O que já está contado (o salário) não cresce com um palpite nem vira
 * uma parte dele ("uns 500 do salário"). Se ela acha que vem menos, é o daquele mês que diminui, e só ele.
 */
function oIntent(p: Previsto, sabe: SabeDaRenda, hoje: string, texto: string): Intent {
  // sem nome, só é o mesmo dinheiro no mesmo dia: o que é certo para amanhã não muda com o que talvez venha na sexta
  const dela = (i: SabeDaRenda["incomes"][number]) => !i.auto && ehDaFonte(i.descricao, { nome: p.nome }) && (p.nome !== SEM_NOME || (i.dia ?? null) === p.dia), atual = monthKeyOf(hoje);
  const aberta = sabe.incomes.find((i) => i.month === p.mes && i.status === "Pendente" && dela(i));
  const meses = [...new Set(sabe.incomes.filter((i) => !i.auto && i.month <= p.mes).map((i) => i.month))].sort(), ultimo = meses[meses.length - 1];
  const fixo = aberta ?? sabe.incomes.find((i) => i.month === ultimo && i.tipo === "Fixo" && dela(i));
  if (!fixo) return { kind: "fontes", fontes: [], previsto: p };
  const f = fold(texto).replace(/\bmais ou menos\b/g, " "), era = valorDele(fixo), n = fold(fixo.descricao).trim(), menor = p.valor < era - 0.005;
  const jaConto = `Já conto com *${money(era)}* (${fixo.descricao}) em ${monthName(p.mes).toLowerCase()}`;
  // o salário deste mês já caiu: o que ainda vem é outro dinheiro, ou ela fala do de todo mês
  if (!aberta && fixo.month === p.mes && p.mes === atual && fixo.status === "Recebido")
    return p.valor < era * 0.6 || /\b(?:mais|ainda|outr[oa]|extra)\b/.test(f) ? { kind: "fontes", fontes: [], previsto: { ...p, nome: SEM_NOME } } : { kind: "conversa", texto: `${naoMexi(fixo)} Quando cair, me diga quanto veio.` };
  const parte = menor && (PARTE.test(f.replace(n, " ")) || new RegExp(`\\d(?: ?mil| ?k)?(?: reais)? d[oa]s? (?:meus? |minhas? )?${n.split(" ")[0].replace(/[^a-z0-9]/g, ".")}\\b`).test(f));
  if (parte) return { kind: "conversa", texto: `${jaConto}. Quando essa parte cair, me diga quanto veio que eu acerto.` };
  const mexe = menor && fixo.status !== "Parcial" && !NAO_E_O_TOTAL.test(f);
  if (mexe && (p.valor >= era * 0.6 || SO_ISSO.test(f))) return { kind: "ganhoFixo", descricao: fixo.descricao, valor: p.valor, dia: p.dia, parcelas: 1, vem: true, ...(p.mes > atual ? { aPartirDe: p.mes } : {}) };
  if (mexe) return { kind: "conversa", texto: `${jaConto}, e não mudei. Se for só uma parte, me avise quando cair. Se vai vir só isso, mande: *acho que ${art(fixo.descricao)} ${fixo.descricao.toLowerCase()} vem só ${escrito(p.valor)}*.` };
  return { kind: "conversa", texto: `${jaConto}. Quando cair, me diga quanto veio que eu acerto.` };
}
/** "acho que meu salário vai para 3.000", "acho que meu salário é 3.000": o de todo mês não muda com um palpite. Null: não é isso. */
function mudancaEmDuvida(intents: Intent[], texto: string, sabe: SabeDaRenda): Intent[] | null {
  const { f, valores } = comValores(texto), i = intents[0], v = valores[0]?.v;
  if (intents.length !== 1 || valores.length !== 1 || !emDuvida(texto, v)) return null;
  const lido = i.kind === "ganhoFixo" && i.parcelas !== 1, para = MUDA_DE_VALOR.test(f), tipo = NOMES_DE_FONTE.find(([re]) => re.test(f))?.[1];
  if (!lido && !para && !new RegExp(`\\b${MUDA}\\b`).test(f)) return null;
  const dela = sabe.incomes.filter((x) => x.tipo === "Fixo" && !x.auto && (` ${f} `.includes(` ${fold(x.descricao).trim()} `) || (tipo && ehDaFonte(x.descricao, { nome: tipo })))).sort((a, b) => b.month.localeCompare(a.month))[0];
  if (!dela || Math.abs(valorDele(dela) - v) < 0.005) return null;
  // "vai aumentar uns 200": o 200 não é o salário novo
  const novo = !para && new RegExp(`\\b${MUDA}\\b`).test(f) ? " Quando for certo, me diga o valor novo." : ` Quando for certo, me diga: *${art(dela.descricao) === "a" ? "minha" : "meu"} ${dela.descricao.toLowerCase()} agora é ${escrito(v)}*.`;
  return [{ kind: "conversa", texto: `${naoMexi(dela)}${novo}` }];
}

const NUMERO = String.raw`(\d[\d.,]*(?: ?mil| ?k)?)(?: reais)?`;
const NO_DIA = String.raw`(?:(?:no |em |para o |pro |cai |caindo )?dia (\d{1,2}))`;
/** O que ela diz antes do valor quando só está acertando o que acabou de dizer. */
const ACERTA = String.raw`(?:(?:nao|sim|isso|na verdade|ops|opa|errei|quer dizer|digo|melhor|alias|perai|entao|e|eh|sao|era|eram|sera?|vai ser|vao ser|vai vir|vem|caem?|cai|vai cair|acho que|talvez|uns|umas|mais ou menos|so|(?:corrig|mud|troc|ajust|arrum|atualiz)\w+|para|pra|por|r\$)[ ,:]*)*`;
const SO_ACERTA = new RegExp(`^${ACERTA}(?:${NUMERO}(?:,? ${NO_DIA})?|${NO_DIA})$`);
/** Ela está corrigindo, e não contando de outro dinheiro. */
const CORRIGE = /^(?:nao|sim|isso)\b|\b(?:na verdade|ops|errei|quer dizer|digo|alias|perai|(?:corrig|mud|troc|ajust|arrum|atualiz)\w+)\b/;
const FECHOU = new RegExp(String.raw`^(?:(?:sim|ja|agora|opa|boa|oba|entao|e|eh|ta|esta|foi|ficou)[ ,]+)*(fech(?:ou|ado|ada|ei|amos)|confirm(?:ou|ado|ada|aram|ei)|cert[oa]|garantid[oa]|vai (?:cair|vir|entrar) mesmo)\b[ ,:!.]*(?:(?:e|eh|sao|em|por|o|a|os|as|de|vem|vai|cai|cair|vir|vao|ser|mesmo|r\$)[ ,]+)*(?:${NUMERO})?(?:,? ?${NO_DIA})?$`);
type ComPalpite = DadosDaRenda & { fontes?: FonteRenda[]; conversa: { de: string; texto: string; at: string }[] };
/** Os palpites que ainda não caíram e, entre eles, os de que o app acabou de falar ("Entendi: devem entrar uns…"). */
export function palpites(d: ComPalpite, hoje: string, agora = new Date()): { todos: FonteRenda[]; agoraMesmo: FonteRenda[] } {
  const todos = (d.fontes ?? []).filter((x) => x.previsto && x.previsto.mes >= monthKeyOf(hoje) && quedasDoMes(d.fontes, d, x.previsto.mes, `${x.previsto.mes}-01`).some((q) => q.previsto && q.fonte === x)), ult = d.conversa[d.conversa.length - 1];
  if (ult?.de !== "banqueiro" || agora.getTime() - Date.parse(ult.at) >= 2 * 3600_000) return { todos, agoraMesmo: [] };
  return { todos, agoraMesmo: todos.filter((x) => ult.texto.includes(`devem entrar ${x.so ? comoDeve(x, x.previsto!) : `uns *${money(x.previsto!.valor)}* (${x.nome})`}`)) };
}
/**
 * O que vem depois de "Entendi: devem entrar uns…" e só acerta aquilo: "na verdade 900" continua palpite; "fechou, são 1.100
 * dia 20" é ela dizendo que é certo, e entra a receber. Mais tarde, só se ela disser de qual fala ("corrige a comissão para
 * 900") ou o valor que já tinha dito. "Acho que vêm uns 300 na sexta" é outro dinheiro. Null: fala de outra coisa.
 */
export function depoisDoPalpite(texto: string, d: ComPalpite, hoje: string, agora = new Date()): Intent[] | null {
  if (texto.length > 80 || /[?\n]/.test(texto)) return null;
  const { todos, agoraMesmo } = palpites(d, hoje, agora);
  if (!todos.length) return null;
  // "sexta", "amanhã": o dia do mês, como em "dia 18"
  const f = fold(numerosDaPergunta(texto)).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim().replace(new RegExp(`\\b(?:n?[ao] )?${DIA.replace("(?:dia d\\d{1,2}(?: de [a-z]+)?|", "(?:")}(?= |,|$)`), (x) => { const q = quando(x.trim(), hoje); return q.dia ? `dia ${q.dia}` : x; });
  const doNome = (x: FonteRenda) => new RegExp(`\\b(?:(?:d?[ao]|n[ao]|minha|meu) )*${fold(x.nome).trim().replace(/[^a-z0-9 ]/g, ".")}\\b,?`);
  const ditos = todos.filter((x) => x.nome !== SEM_NOME && doNome(x).test(f));
  const lido = (x?: FonteRenda) => { const s = (x ? f.replace(doNome(x), " ") : f).replace(/\s+/g, " ").replace(/ ,/g, ",").trim(), certo = s.match(FECHOU); return { s, certo, acerta: certo ? null : s.match(SO_ACERTA) }; };
  const ler = (x?: string) => (x ? (parseValor(x.replace(/ ?(?:mil|k)$/, "").replace(/[.,]+$/, "")) ?? 0) * (/(?:mil|k)$/.test(x) ? 1000 : 1) : null);
  const { s, certo, acerta } = lido(ditos[0]);
  if (!certo && !acerta) return null;
  let dito = ler((certo ? certo[2] : acerta![1]) || undefined), dia = Number((certo ? certo[3] : acerta![2] ?? acerta![3]) ?? 0) || null;
  const perto = (x: FonteRenda) => dito != null && Math.abs(dito - x.previsto!.valor) <= x.previsto!.valor * 0.25;
  const falados = ditos.length ? ditos : agoraMesmo.length ? agoraMesmo : certo ? todos.filter(perto) : [];
  if (falados.length !== 1) return null;
  const { nome, previsto, id } = falados[0], p = previsto!, desteMes = p.mes === monthKeyOf(hoje);
  // "na verdade 22", de um palpite de R$ 1.100: é o dia
  if (!dia && dito != null && dito <= 31 && Number.isInteger(dito) && p.valor >= 100) [dito, dia] = [null, dito];
  if ((dito != null && dito < 1) || (dia ?? 1) > 31) return null;
  const valor = dito ?? p.valor;
  if (certo) {
    // "fechou" e "certo", soltos, são só um "ok"
    if (dito == null && !dia && !/^(?:confirm(?:ou|aram)|garantid|vai )/.test(certo[1])) return null;
    // o dia do palpite já passou: não é ele que vale
    const cai = dia ?? (p.dia && !(desteMes && p.dia < parseISO(hoje).d) ? p.dia : null);
    return [{ kind: "ganhoFixo", descricao: nome, valor, dia: cai, parcelas: 1, ...(nome === SEM_NOME ? {} : { vem: true as const }), ...(desteMes ? {} : { aPartirDe: p.mes }) }];
  }
  if (!agoraMesmo.length && !(ditos.length && CORRIGE.test(s))) return null;
  const mes = dia && desteMes ? noMes(dia, null, hoje) : p.mes;
  // "acho que vêm uns 300 na sexta", com 500 para amanhã: são dois. Só troca no mesmo dia, com o nome, ou se ela corrige
  const outro = !ditos.length && !CORRIGE.test(s) && dito != null && dia != null && (dia !== p.dia || mes !== p.mes) && /\b(?:acho|talvez|vem|vai vir|caem?|cai|vai cair)\b/.test(s);
  return [{ kind: "fontes", fontes: [], previsto: outro ? { nome: SEM_NOME, valor, dia, mes } : { nome, valor, dia: dia ?? p.dia ?? null, mes, troca: id } }];
}
/** "mais 600 de salário", "um segundo salário": é dinheiro a mais, e não o mesmo. */
const E_OUTRO = /\b(?:a mais|mais (?:(?:uns|umas|r\$) ?)*\d+|mais uma?|outr[oa]s?|segund[oa]|extra|alem|tambem)\b/;
/**
 * "na verdade 2.600", "vem 2.600", "são 2.600 o salário", lido como um ganho novo com o nome do que ela recebe todo mês e que ainda
 * não caiu: acerta o que está em aberto, em vez de somar um segundo. Logo depois de "*Salário* de dezembro: *R$ 2.500,00*", é só
 * daquele mês, mesmo que tenha sido lido como o de todo mês.
 */
export function oMesmoGanho(intents: Intent[], texto: string, d: Pick<ComPalpite, "conversa"> & Pick<SabeDaRenda, "incomes">, hoje: string, agora = new Date()): Intent[] {
  const f = fold(numerosDaPergunta(texto)).replace(/\bmais ou menos\b/g, " ").replace(/\bo (?:certo|correto|valor)(?= (?:e|eh)\b)/g, " ").replace(/\s+/g, " ").replace(/[.!]+$/, "").trim(), nome = (x: string) => fold(x).trim();
  if (E_OUTRO.test(f) || PARTE.test(f)) return intents;
  const ult = d.conversa[d.conversa.length - 1], dito = ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 2 * 3600_000 ? ult.texto.match(/\*([^*]+)\* de ([a-zç]+): \*R\$/) : null;
  const atual = monthKeyOf(hoje), mesDele = dito && Array.from({ length: 12 }, (_, k) => addMonths(atual, k)).find((k) => monthName(k).toLowerCase() === dito[2]);
  return intents.map((i): Intent => {
    if (i.kind !== "ganhoFixo" || i.vem || (i.parcelas ?? 1) !== 1 || intents.filter((x) => x.kind === "ganhoFixo" && nome(x.descricao) === nome(i.descricao)).length > 1) return i;
    const abertos = d.incomes.filter((x) => !x.auto && x.tipo === "Fixo" && x.status === "Pendente" && nome(x.descricao) === nome(i.descricao));
    const s = f.replace(new RegExp(`\\b(?:(?:o|a|do|da|meu|minha) )*${nome(i.descricao).replace(/[^a-z0-9 ]/g, ".")}\\b`), " ").replace(/\s+/g, " ").trim();
    if (mesDele && !i.aPartirDe && nome(dito![1]) === nome(i.descricao) && abertos.some((x) => x.month === mesDele) && (SO_ACERTA.test(s) || FECHOU.test(s))) return { ...i, parcelas: 1, vem: true, ...(mesDele > atual ? { aPartirDe: mesDele } : {}) };
    return i.parcelas === 1 && abertos.length ? { ...i, vem: true } : i;
  });
}
type GanhoFixo = Extract<Intent, { kind: "ganhoFixo" }>;
/** "Agora cai dia 8", "todo dia 8": o dia de todo mês mudou, e não só o deste. */
export const DE_TODO_MES = /\b(?:agora|todo|toda|sempre|passou|mudou|a partir)\b/;
/**
 * O ganho de todo mês que ainda não caiu, só naquele mês, no dia novo e com o valor que já está cadastrado. `dito`: o mês que ela
 * disse ("dia 8 de fevereiro"). Null: não há um com esse nome, há mais de um, o dia já é esse, ou já passou com ele ainda em aberto.
 */
export function comDiaNovo(nome: string, dia: number, incomes: SabeDaRenda["incomes"], hoje: string, dito?: string | null): GanhoFixo | null {
  const atual = monthKeyOf(hoje), fixos = incomes.filter((i) => !i.auto && i.tipo === "Fixo"), dele = (x: { descricao: string }) => ehDaFonte(x.descricao, { nome });
  const nomes = [...new Set(fixos.filter((i) => i.month >= addMonths(atual, -1) && dele(i)).map((i) => i.descricao))];
  if (nomes.length !== 1 || dia < 1 || dia > 31) return null;
  const doMes = (mes: string) => fixos.find((i) => i.month === mes && i.descricao === nomes[0]), agora = doMes(atual);
  const mes = dito ?? (agora?.status === "Pendente" ? atual : addMonths(atual, 1)), la = doMes(mes);
  if (mes < atual || mes > addMonths(atual, 2) || (mes === atual && dia < parseISO(hoje).d) || (la && la.status !== "Pendente")) return null;
  const de = la ?? agora ?? doMes(addMonths(atual, -1)), valor = de?.ganhoManual ?? de?.valorSistema ?? 0;
  return valor > 0 && de?.dia !== dia ? { kind: "ganhoFixo", descricao: nomes[0], valor, dia, parcelas: 1, vem: true, ...(mes > atual ? { aPartirDe: mes } : {}) } : null;
}
const DO_MES = String.raw`(?:d[eo] )?${MES_DITO}`;
/** O mês desse dia: "dia 8 de fevereiro", "dia 8 do mês que vem". Dito antes dele ("em fevereiro, dia 8"), só um mês que ainda vem. */
export function mesDoDia(texto: string, dia: number, hoje: string): string | null {
  const f = fold(texto).replace(/\s+/g, " "), colado = f.match(new RegExp(String.raw`\bdia ${dia} (${DO_MES})\b`))?.[1], solto = mesMaisProximo(f.split(new RegExp(String.raw`\bdia ${dia}\b`))[0], hoje);
  return colado ? mesMaisProximo(colado, hoje) : solto && solto > monthKeyOf(hoje) ? solto : null;
}
/** O que sobra do pedaço em que ela disse o dia, sem o que é do próprio ganho: sobrou "aluguel" ou "me lembra", o dia é de outra coisa. */
const DO_GANHO = new RegExp(String.raw`\bdia \d{1,2}\b|\b(?:${DO_MES}|[nd]?es[st]e mes|do mes|vou receber|recebo|(?:me |vai |vao )+pagar|pagam?|deposita(?:r|m)?|cair|cai|vem|vir|entrar?|sair?|vai|vao|deve|so|somente|apenas|la|mesmo|agora|nao|caiu|veio|entrou|atras\w+|adi(?:ou|aram|ado|ada|ar)|foi|parece|infelizmente|o|a|meu|minha|me|pra|para|pro|no|em|ate|salario|ordenado|pagamento|empresa|firma|chefe|patrao|patroa|rh|ele|ela|eles|disse(?:ram)?|falou|falaram|avisou|avisaram)\b|[^a-z]`, "g");
/** "o salário só vai cair dia 8", "meu pagamento atrasou, só dia 8": ela diz só o dia. Null: a frase é outra coisa. */
export function diaNovoDoGanho(texto: string, incomes: SabeDaRenda["incomes"], hoje: string): GanhoFixo | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim(), dias = [...f.matchAll(/\bdia (\d{1,2})\b(?! ?[/,.]\d)/g)];
  if (f.length > 120 || /[?\n]/.test(texto) || dias.length !== 1 || /\d/.test(f.replace(dias[0][0], " ")) || DE_TODO_MES.test(f) || PARTE.test(f) || E_OUTRO.test(f)) return null;
  if (!(/\b(?:so|somente|apenas)\b/.test(f) && /\b(?:cai|cair|vem|vir|entra|entrar|sai|sair|pagam?|pagar|depositam?|depositar|recebo|receber)\b/.test(f)) && !/\b(?:atras\w+|adia(?:ram|do|da|r)|adiou|nao (?:caiu|veio|entrou))\b/.test(f)) return null;
  const nomeEm = (t: string) => [...new Set(incomes.filter((i) => !i.auto && i.tipo === "Fixo").map((i) => i.descricao))].find((n) => new RegExp(`\\b${fold(n).replace(/[^a-z0-9 ]/g, ".")}\\b`).test(t)) ?? (/\b(?:salario|ordenado|vou receber|recebo)\b|(?<!fazer )(?:\b(?:o|meu) )\bpagamento\b(?! d[aeo]s?\b)/.test(t) ? "Salário" : null);
  // "só vou pagar o aluguel dia 18 porque o salário atrasou": o dia é do pedaço em que ela disse, e nele só pode haver o ganho
  const sobra = (t: string, nome: string | null) => (nome ? t.replace(fold(nome), " ") : t).replace(DO_GANHO, " ").trim();
  const partes = f.replace(/\bmes que vem\b/g, "proximo mes").split(/[,;.]|\b(?:e|mas|porque|pq|pois|entao|por isso|ai|dai|que|q|porem)\b/).map((x) => x.trim()).filter(Boolean), aqui = partes.findIndex((x) => x.includes(dias[0][0]));
  const antes = partes.slice(0, aqui).reverse(), perto = (xs: string[]) => { const i = xs.findIndex((x) => nomeEm(x) || sobra(x, null)); return i < 0 ? null : nomeEm(xs[i]); };
  const nome = nomeEm(partes[aqui] ?? "") ?? perto(antes) ?? (antes.length ? null : perto(partes.slice(aqui + 1)));
  return nome && !sobra(partes[aqui], nome) ? comDiaNovo(nome, Number(dias[0][1]), incomes, hoje, mesDoDia(f, Number(dias[0][1]), hoje)) : null;
}
/**
 * O que foi lido, com o dinheiro dito em dúvida fora do livre: vale para quem conversa e para a leitura do próprio app. Null:
 * nada na frase é um palpite de dinheiro que vem.
 */
export function soPrevisto(intents: Intent[], texto: string, sabe: SabeDaRenda, hoje: string): Intent[] | null {
  const lido = lerPrevisto(texto, sabe, hoje), muda = lido ? null : mudancaEmDuvida(intents, texto, sabe);
  if (muda) return muda;
  const dentro = (v: unknown) => lido != null && typeof v === "number" && v > lido.valor - 0.005 && v < (lido.ate ?? lido.valor) + 0.005;
  if (intents.length === 1 && intents[0].kind === "desconhecido") return lido ? [oIntent(lido, sabe, hoje, texto)] : null;
  // "entre 500 e 800 de comissão", lido como um ganho de 500 e uma conta de 800
  if (lido?.ate && intents.length > 1 && intents.every((i) => "valor" in i && dentro(i.valor))) return [oIntent(lido, sabe, hoje, texto)];
  let mudou = false;
  const certos = intents.flatMap((i): Intent[] => {
    const eLido = (v: number | null | undefined) => dentro(v);
    // "esse mês vem uns 1.100", lido como conta que vem ou como gasto
    if (((i.kind === "valorDaConta" && i.vem != null) || i.kind === "gasto" || i.kind === "gastoPrevisto") && intents.length === 1 && eLido(i.valor)) { mudou = true; return [oIntent(lido!, sabe, hoje, texto)]; }
    if (i.kind === "fontes" && !i.previsto && i.fontes.length === 1 && !i.fontes[0].acabou && eLido(i.fontes[0].de) && eLido(i.fontes[0].ate ?? i.fontes[0].de)) {
      mudou = true;
      return [oIntent(lido!, sabe, hoje, texto), ...(i.sobre?.length ? [{ ...i, fontes: [] }] : [])];
    }
    if ((i.kind !== "ganhoFixo" && i.kind !== "recebimento") || i.valor == null || !(eLido(i.valor) || emDuvida(texto, i.valor))) return [i];
    // todo mês, ou em várias parcelas: só com a certeza de que ela fala de uma vez só
    if (i.kind === "ganhoFixo" && i.parcelas !== 1 && !eLido(i.valor)) return [i];
    const nome = (i.kind === "ganhoFixo" ? i.descricao : i.de).trim(), f = fold(texto);
    // "acho que o Bruno me devolve 50 sexta": o empréstimo tem o lugar dele, e ainda não voltou
    const deve = sabe.devem.find((x) => fold(x).trim() === fold(nome));
    if (deve && i.kind === "ganhoFixo") return [i];
    mudou = true;
    if (deve) return [{ kind: "devolucao", pessoa: deve, valor: i.valor, vai: "" }];
    const q = quando(doValor(texto, i.valor)?.tudo ?? comValores(texto).f, hoje);
    // sem o nome na leitura, vem "Salário": só vale se foi ela quem disse
    const semNome = !nome || /^(?:recebimento|ganho(?: a receber)?|dinheiro)$/i.test(nome) || (/^salario$/.test(fold(nome)) && !/\b(?:salario|ordenado|holerite|pagamento|pro.?labore)\b/.test(f)) || /^acho\b/i.test(nome);
    const dia = (i.kind === "ganhoFixo" ? i.dia : null) ?? q.dia ?? (eLido(i.valor) ? lido!.dia : null);
    const dele = semNome ? (eLido(i.valor) ? lido!.nome : SEM_NOME) : acharFonte(sabe.fontes, nome)?.nome ?? nome;
    return [oIntent({ nome: dele, valor: eLido(i.valor) ? lido!.valor : i.valor, dia, mes: noMes(dia, (i.kind === "ganhoFixo" ? i.aPartirDe : null) ?? q.mes, hoje) }, sabe, hoje, texto)];
  });
  return mudou ? certos : null;
}

/** Dois palpites sem nome falam do mesmo dinheiro? No mesmo dia, sim. Em dias diferentes, são dois. */
const mesmaVez = (a: { mes: string; valor: number; dia?: number | null }, b: { mes: string; valor: number; dia?: number | null }) => a.mes === b.mes && ((a.dia ?? null) === (b.dia ?? null) || ((!a.dia || !b.dia) && Math.abs(a.valor - b.valor) < 0.005));
/** "uns *R$ 1.100,00* (Comissão) dia 20 de dezembro". */
export const comoDeve = (f: { nome: string }, p: { mes: string; valor: number; dia?: number | null }) => `uns *${money(p.valor)}*${f.nome === SEM_NOME ? "" : ` (${f.nome})`} ${quandoDeve(p)}`;
/** Guarda o que deve entrar e diz, em uma linha, que ainda não conta. */
export function guardarPrevisto(d: DadosDaRenda & { fontes?: FonteRenda[] }, p: Previsto, agora: string, hoje: string): { line: string; fontes: FonteRenda[] } {
  const valem = (d.fontes ?? []).filter((f) => aindaVale(f, hoje)), ja = p.troca ? valem.find((f) => f.id === p.troca) : p.nome === SEM_NOME ? valem.find((f) => f.nome === SEM_NOME && f.previsto && mesmaVez(f.previsto, p)) : acharFonte(valem, p.nome);
  const caiu = d.incomes.filter((i) => i.month === p.mes && !i.auto && ehDaFonte(i.descricao, ja ?? { nome: p.nome })).length;
  const previsto = { mes: p.mes, valor: p.valor, ...(p.dia ? { dia: p.dia } : {}), ...(caiu ? { ja: caiu } : {}) };
  const { pula, ...velha } = ja ?? { id: `p${Date.parse(agora).toString(36)}${valem.length}`, nome: capitalize(p.nome).slice(0, 40), dias: [] as number[], so: true as const, em: agora };
  // "não vem este mês" e depois "acho que vem": vale o que ela disse por último
  const fica = (pula ?? []).filter((k) => k !== p.mes);
  const nova: FonteRenda = { ...velha, ...(fica.length ? { pula: fica } : {}), previsto };
  const q = quedasDoMes([nova], d, p.mes, hoje)[0], dia = p.dia ?? (q && !q.semDia ? Number(q.data.slice(8, 10)) : null);
  return {
    line: `Entendi: devem entrar ${comoDeve(nova, { mes: p.mes, valor: p.valor, dia })}. Só conto com esse dinheiro quando ele cair.`,
    fontes: ja ? valem.map((f) => (f === ja ? nova : f)) : [...valem, nova],
  };
}

/** "recebi 1.080", sem dizer de quê, com 1.100 para entrar neste mês: é ele. */
export function previstoQueCaiu(d: DadosDaRenda & { fontes?: FonteRenda[] }, valor: number, mes: string) {
  const perto = quedasDoMes(d.fontes, d, mes, `${mes}-01`).filter((q) => q.previsto && q.fonte.nome !== SEM_NOME && Math.abs(valor - q.valor!) <= q.valor! * 0.25);
  return perto.length === 1 ? perto[0] : null;
}
