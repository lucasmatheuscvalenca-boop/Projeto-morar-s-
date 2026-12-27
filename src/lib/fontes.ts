// Como a pessoa recebe: o dinheiro que entra em datas certas mas com valor que muda (comissão, participação, reembolso
// de combustível, plantão…), contado do jeito dela ("dia 20 cai a comissão, varia de 800 a 1.500").
//
// Regras:
// - o que varia NUNCA entra no livre antes de cair (o livre é dinheiro certo): serve para prever, aconselhar e para
//   dar o nome certo ao que aparece no extrato;
// - a previsão usa o que já caiu de verdade (os meses anotados e os dos extratos) e, sem isso, o que a pessoa disse;
// - na conta do conselho vale um valor cauteloso, não o melhor mês.
// Função pura (sem servidor), testada em tests/fontes.test.ts.
import { addMonths, daysBetween, daysInMonth, isoDate, monthKeyOf, monthName, parseISO, weekday } from "./dates";
import type { Income } from "./finance";
import { lancamentosDoHistorico, type HistoricoGuardado } from "./historico";
import { money, parseValor, r2 } from "./money";
import { capitalize, cortar, fold } from "./text";

export interface FonteRenda {
  id: string;
  nome: string;
  /** os dias do mês em que cai; vazio: sem dia certo */
  dias: number[];
  /** toda semana, neste dia (0 = domingo … 6 = sábado) */
  semana?: number;
  /** os meses do ano em que cai (1 a 12); sem isto: todo mês */
  meses?: number[];
  /** quanto a pessoa disse que costuma vir (os dois iguais quando é um valor só) */
  de?: number;
  ate?: number;
  /** como o banco escreve quem paga ("Empresa Boa Vista"): o Pix desse nome é desta fonte */
  tambem?: string[];
  /** os meses (AAAA-MM) em que a pessoa avisou que não vem */
  pula?: string[];
  /** o que ela acha que vem num mês só ("acho que vem uns 1.100"), com o dia, se disse. `ja`: quantas vezes já tinha caído nele */
  previsto?: { mes: string; valor: number; dia?: number; ja?: number };
  /** ela só falou deste dinheiro para aquele mês: não é costume, e some quando o mês passa */
  so?: true;
  em: string;
}
/** O que ela achava que vinha num mês que já passou não vale mais. */
export const aindaVale = (f: FonteRenda, hoje: string): boolean => !f.so || (f.previsto?.mes ?? "") >= monthKeyOf(hoje);
/** O que saiu da frase, antes de guardar. `fixo`: o valor não muda (vira ganho de todo mês, como sempre foi). */
export interface FonteDita extends Omit<FonteRenda, "id" | "em"> {
  /** a pessoa não disse o que é ("recebo 300 dia 10"): "Salário" é só o palpite */
  semNome?: true;
  fixo: boolean;
  /** "não recebo mais participação": tira */
  acabou?: true;
}

export const MAX_FONTES = 15;

// ───────── os nomes ─────────

/** Os jeitos de receber que a frase diz pelo nome. O primeiro que casar vale (do mais específico ao mais geral). */
export const NOMES_DE_FONTE: [RegExp, string][] = [
  [/\b(?:decimo terceiro|13 salario|decimo)\b|\b13\s?(?:o\b|º|°)/, "13º salário"],
  [/\b(?:participac\w+(?: nos (?:lucros|resultados))?|plr|ppr|lucros e resultados)\b/, "Participação"],
  [/\b(?:reembols\w+|ajuda de custo|auxilio)\b[a-z ]{0,14}\b(?:combustivel|gasolina|km|quilometragem)\b|\bvale[- ]combustivel\b|\b(?:combustivel|gasolina)\b/, "Reembolso de combustível"],
  [/\bajuda de custo\b/, "Ajuda de custo"],
  [/\breembols\w+\b/, "Reembolso"],
  [/\bcomiss(?:ao|oes)\b/, "Comissão"],
  [/\b(?:bonus|bonificac\w+)\b/, "Bônus"],
  [/\bpremi(?:o|os|acao|acoes)\b/, "Premiação"],
  [/\bhoras?[- ]extras?\b/, "Hora extra"],
  [/\bplant(?:ao|oes)\b/, "Plantão"],
  [/\bgorjetas?\b/, "Gorjeta"],
  [/\bdiarias?\b/, "Diárias"],
  [/\b(?:pro[- ]?labore)\b/, "Pró-labore"],
  [/\b(?:aposentadoria|inss)\b/, "Aposentadoria"],
  [/\bpensao\b/, "Pensão"],
  [/\b(?:bolsa)\b/, "Bolsa"],
  [/\b(?:rendimentos?|dividendos?)\b/, "Rendimentos"],
  [/\bseguro[- ]desemprego\b/, "Seguro-desemprego"],
  [/\brecebo (?:o |um |uns |os )?alugue(?:l|is)\b|\balugue(?:l|is) q(?:ue)? (?:eu )?recebo\b|\balugue(?:l|is) de (?:duas|tres|dois|\d) (?:casas|apartamentos|aptos|kitnets|lojas|imoveis)\b|\baluguel que (?:eu )?recebo\b|\balugue(?:l|is) (?:da|do|de) (?:casa|apartamento|ape|imovel|imoveis|loja|kitnet)\b/, "Aluguel que recebo"],
  [/\bfree?la\w*\b|\bfrila\w*\b|\bbicos?\b/, "Freela"],
  [/\bvendas?\b/, "Vendas"],
  [/\b(?:corridas?|motorista de app\w*|uber|99)\b/, "Corridas"],
  [/\b(?:vale[- ]refeicao|vr)\b/, "VR (vale-refeição)"],
  [/\b(?:vale[- ]alimentacao|va)\b/, "VA (vale-alimentação)"],
  [/\b(?:salario|ordenado|fixo|holerite|contracheque)\b/, "Salário"],
  [/\badiantamento\b/, "Adiantamento"],
  [/\bvales?\b(?! a pena)/, "Vale"],
];
/** O 13º não é o salário de todo mês, mesmo com a palavra "salário" no nome. */
const EH_13 = /(?<!\bdia )\b13\s*(?:o|º|°)?(?![\d.,])|\bdecimo\b/;
/** Cortadas em 6 letras, como em `raizes`: sozinhas não dizem de quem é o dinheiro. */
const GENERICAS = new Set(["salari", "ganho", "recebi", "pagame", "valor", "dinhei", "mensal", "vale", "extra"]);
/** As palavras que dizem de quem é o dinheiro ("reembolso combustível" → "reembo", "combus"). */
function raizes(nome: string): string[] {
  return fold(nome).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((p) => p.length >= 4 && !/^(?:que|para|pela|pelo|dos|das|nos|nas|com|recebo|refeicao|alimentacao|resultados|lucros)$/.test(p)).map((p) => (p.startsWith("comiss") ? "comiss" : p.slice(0, 6)));
}
/** Outros nomes que o banco e a pessoa usam para a mesma coisa. */
const PARENTES: string[][] = [["partic", "plr", "ppr"], ["combus", "gasoli", "quilom"], ["premia", "premio", "premi"], ["bonus", "bonifi"], ["planta"], ["freela", "frila", "bico"]];
function chaves(nome: string): Set<string> {
  const s = new Set(raizes(nome));
  for (const p of fold(nome).split(/[^a-z0-9]+/)) if (p === "plr" || p === "ppr" || p === "km") s.add(p === "km" ? "combus" : "partic");
  for (const g of PARENTES) if (g.some((x) => s.has(x))) for (const x of g) s.add(x);
  return s;
}

/** Este ganho é daquela fonte? "PLR 2026" é a "Participação"; "Reemb combustível" é o "Reembolso de combustível". */
export function mesmaFonte(a: string, b: string): boolean {
  if (fold(a).trim() === fold(b).trim()) return true;
  if (EH_13.test(fold(a)) !== EH_13.test(fold(b))) return false;
  if (EH_13.test(fold(a))) return true;
  if (/\bsalario\b/.test(fold(a)) && /\bsalario\b/.test(fold(b))) return true;
  const x = [...chaves(a)].filter((k) => !GENERICAS.has(k));
  const y = chaves(b);
  if (!x.length) return false;
  const iguais = x.filter((k) => y.has(k));
  // "Reembolso" sozinho não é o de combustível quando o outro diz de quê ("Reembolso da farmácia")
  if (iguais.length === 1 && iguais[0].startsWith("reembo")) return x.length === 1 && y.size === 1;
  return iguais.length > 0;
}
/** O dinheiro com este nome é desta fonte (pelo nome dela ou pelo nome de quem paga no banco)? */
export function ehDaFonte(nome: string, f: { nome: string; tambem?: string[] }): boolean {
  const n = fold(nome).trim();
  return mesmaFonte(nome, f.nome) || (f.tambem ?? []).some((t) => { const x = fold(t).trim(); return x.length >= 3 && (n === x || (x.length >= 4 && ` ${n} `.includes(` ${x} `)) || (n.length >= 5 && ` ${x} `.includes(` ${n} `))); });
}
/**
 * O nome curto que a pessoa usa para o que já está guardado: "reembolso" é o "Reembolso de combustível", se só houver um.
 * Devolve o nome guardado, ou null.
 */
export function nomeGuardado(dito: string, guardados: string[]): string | null {
  // o 13º não é o salário de todo mês
  const d13 = EH_13.test(fold(dito));
  guardados = guardados.filter((x) => EH_13.test(fold(x)) === d13);
  const certo = guardados.find((x) => mesmaFonte(x, dito));
  if (certo) return certo;
  const ps = fold(dito).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !/^(?:meus?|minhas?|esse|essa|agora|para|pelo|pela|valor|dinheiro)$/.test(p)).map((p) => p.slice(0, 6));
  if (!ps.length) return null;
  const tem = [...new Set(guardados)].filter((g) => { const gs = fold(g).split(/[^a-z0-9]+/).map((p) => p.slice(0, 6)); return ps.every((p) => gs.includes(p)); });
  return tem.length === 1 ? tem[0] : null;
}

export interface MudancaDeRenda { nome: string; dia?: number; de?: number; ate?: number; /** quanto mudou (e não quanto ficou): "aumentou 200", "caiu 10%" */ mais?: number; pct?: number }
/** "aumentou 200", "subiu 10%", "baixou em 300 reais", "ganhei um aumento de 300": o número é a diferença. */
const MUDOU_QUANTO = new RegExp(String.raw`^(?:(?:o|a|os|as|meu|minha|meus|minhas|agora|oi|olha),? )*([a-z][a-z -]{2,38}?)(?: que (?:eu )?recebo)? (aumentou|subiu|cresceu|baixou|abaixou|diminuiu|caiu|reduziu)(?: (?:em|uns|umas|cerca de|so|mais))* (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)( ?mil| ?k)?( ?%| por cento)?(?: reais)?(?: (?:por mes|a mais|a menos))*$`);
const GANHOU_AUMENTO = /^(?:(?:oi|olha|eu|hoje),? )*(?:ganhei|tive|recebi|me deram|vou ter) (?:um )?(?:aumento|reajuste)(?: no (?:meu )?salario)? (?:de )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)( ?mil| ?k)?( ?%| por cento)?(?: reais)?(?: (?:por mes|no (?:meu )?salario))*$/;
/** "o reembolso agora é 500", "meu benefício mudou pro dia 10": o que mudou num dinheiro que ela já contou. */
export function lerMudancaDeRenda(texto: string, guardados: string[]): MudancaDeRenda | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (f.length > 90 || /\?|\n/.test(f) || !guardados.length) return null;
  const quanto = f.match(MUDOU_QUANTO), aumento = quanto ? null : f.match(GANHOU_AUMENTO);
  if (quanto || aumento) {
    const nome = nomeGuardado(quanto ? quanto[1] : "salario", guardados);
    const [n, mil, pct] = quanto ? [quanto[3], quanto[4], quanto[5]] : [aumento![1], aumento![2], aumento![3]];
    const v = valorDe(n, mil);
    if (!nome || !v) return null;
    const sinal = quanto && /^(?:baixou|abaixou|diminuiu|caiu|reduziu)$/.test(quanto[2]) ? -1 : 1;
    return pct ? (v <= 100 ? { nome, pct: sinal * v } : null) : { nome, mais: sinal * v };
  }
  const m = f.match(/^(?:(?:o|a|os|as|meu|minha|meus|minhas|agora) )*([a-z][a-z -]{2,38}?)(?: que (?:eu )?recebo)?,? (?:(?:agora|mudou|passou|aumentou|subiu|baixou|diminuiu|caiu|foi)\b[ ,]*)+(?:(?:agora|e|eh|vai|ser|sera|vem|cai|vir|cair|a|de|pra|pro|para|o|no|todo|em|uns|umas|cerca|entre|r\$)\b[ ,]*|r\$ ?)*((?:(?:dia|ate) )?(?:r\$ ?)?\d.*)$/);
  if (!m) return null;
  const nome = nomeGuardado(m[1], guardados);
  if (!nome) return null;
  const dia = m[2].match(/^dia (\d{1,2})$/);
  if (dia) return Number(dia[1]) >= 1 && Number(dia[1]) <= 31 ? { nome, dia: Number(dia[1]) } : null;
  // "agora vai até 600": só o maior mudou
  const teto = m[2].match(new RegExp(String.raw`^ate ${N}(?:\s*reais)?$`)), novoTeto = teto ? valorDe(teto[1], teto[2]) : null;
  if (teto) return novoTeto && novoTeto >= 10 ? { nome, ate: novoTeto } : null;
  const v = m[2].match(new RegExp(String.raw`^${N}(?:\s*reais)?(?:\s*(?:a|ate|e)\s*${N}(?:\s*reais)?)?(?: (?:por|todo|ao) mes)?$`));
  if (!v || /\bfoi\b/.test(f)) return null;
  const a = valorDe(v[1], v[2] ?? (v[4] && Number(v[1].replace(",", ".")) < 100 ? v[4] : undefined)), b = v[3] ? valorDe(v[3], v[4]) : null;
  if (a == null || a < 10) return null;
  return { nome, de: Math.min(a, b ?? a), ate: Math.max(a, b ?? a) };
}

/**
 * "a comissão caiu, 1.150", "o reembolso já entrou: 380", "a comissão caiu hoje": o dinheiro chegou. "Caiu para 900" e
 * "caiu 20%" são outra coisa (diminuiu) e ficam com lerMudancaDeRenda. Sem o valor, `valor` vem nulo.
 */
export function lerChegouNaConta(texto: string, guardados: string[]): { nome: string; valor: number | null; ontem?: true; dia?: number; diminuiu?: true } | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (f.length > 90 || /[?\n%]/.test(f) || !guardados.length) return null;
  const QUANDO = String.raw`(?: (?:ja|hoje|ontem|agora|aqui|finalmente|enfim|certinho|tudo|na (?:minha )?conta|(?:n?esse|n?este) mes|(?:no )?dia \d{1,2}))*`;
  const m = f.match(new RegExp(String.raw`^(?:(?:o|a|os|as|meu|minha|meus|minhas|oi|olha|opa|ja),? )*([a-z][a-z -]{2,38}?)(?: (?:ja|finalmente|enfim))?,? (caiu|cairam|entrou|entraram|veio|vieram|chegou|chegaram|pingou)${QUANDO}(?:[,:.;]? ?(?:e )?(?:foi|foram|deu|deram|veio|uns|umas|de|so)?)? ?(?:(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)( ?mil| ?k)?(?: reais)?${QUANDO})?$`));
  if (!m || /\b(?:nao|ainda|nem|nunca|quase|se|quando|acho|talvez|quanto|que)\b/.test(m[1])) return null;
  const nome = nomeGuardado(m[1], guardados), valor = m[3] ? valorDe(m[3], m[4]) : null;
  if (!nome || (m[3] && (!valor || valor < 1))) return null;
  // "a comissão caiu 200", sem vírgula nem "hoje": tanto pode ter chegado quanto diminuído
  const duvida = valor != null && new RegExp(String.raw`caiu (?:uns |umas |so )?(?:r\$ ?)?\d[\d.,]*(?: ?mil| ?k)?(?: reais)?$`).test(f);
  const dia = Number(f.match(/\bdia (\d{1,2})\b/)?.[1] ?? 0);
  return { nome, valor, ...(dia ? { dia } : {}), ...(/\bontem\b/.test(f) ? { ontem: true as const } : {}), ...(duvida ? { diminuiu: true as const } : {}) };
}

export const acharFonte = <T extends { nome: string; tambem?: string[] }>(fontes: T[] | undefined, nome: string): T | undefined => (fontes ?? []).find((f) => ehDaFonte(nome, f));

// ───────── a frase ─────────

const MES_NOMES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA: [RegExp, number][] = [[/\bdomingos?\b/, 0], [/\bsegundas?(?:[- ]feiras?)?\b/, 1], [/\btercas?(?:[- ]feiras?)?\b/, 2], [/\bquartas?(?:[- ]feiras?)?\b/, 3], [/\bquintas?(?:[- ]feiras?)?\b/, 4], [/\bsextas?(?:[- ]feiras?)?\b/, 5], [/\bsabados?\b/, 6]];
const N = String.raw`(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?`;
const valorDe = (n: string, mil?: string) => {
  const v = parseValor(n);
  return v == null ? null : r2(mil ? v * 1000 : v);
};
const VARIA = /\bde (?:r\$ ?)?\d[\d.,]*(?: mil)? (?:a|ate) (?:r\$ ?)?\d|\bvari(?:a|am|avel|aveis|ado|ando)\b|\bmuda(?:m|ndo)?\b|\bdepende\b|\bnunca e igual\b|\bas vezes\b|\bcada mes (?:e|vem) (?:um|diferente)\b|\bvalor(?:es)? diferentes?\b|\bum valor\b|\bmais ou menos\b|\baproximad\w+\b|\buns\b|\bumas\b|\bcerca de\b|\bem media\b|\bentre\b|\bate\b|\bnem sempre\b/;
export const JEITO_DE_RECEBER = /\b(?:receb(?:o|e|emos|ia|endo)|ganho|cai|caem|entra|entram|tenho|tiro|vem|pagam|paga|me (?:passam?|passar|dao|da|dar|mandam?|mandar|ajudam?|ajudar|pagam?|pagar|depositam?)|deposita(?:m)?|devolvem?|sou pag[oa])\b/;
/** Só estes dizem, sozinhos, que o dinheiro entra para a pessoa: "a escola cai dia 10" e "tenho aluguel dia 10" são contas. */
const RECEBE_MESMO = /\b(?:receb(?:o|emos|endo)|ganho|tiro|sou pag[oa]|me (?:passam?|passar|dao|da|dar|mandam?|mandar|ajudam?|ajudar|pagam?|pagar|depositam?|devolvem?|reembolsam?))\b/;
/** Nomes que tanto podem ser dinheiro que entra quanto uma conta: precisam de um verbo de receber na frase. */
const AMBIGUO = /^(?:Pensão|Vale|Corridas|Bolsa|Rendimentos|Aluguel)/;
/** O pedaço só tem valor, dia e palavras de ligação ("toda sexta uns 600"): nenhum nome de outra coisa. */
const soDiaEValor = (p: string) => !p.replace(/\b(?:e|a|o|de|do|da|no|na|em|uns|umas|cerca|mais|ou|menos|entre|ate|r|reais|mil|k|dias?|todo|toda|todos|todas|cada|por|mes|meses|semana|quinzena|mensal|fixo|cai|caem|vem|entra|varia|variam|as|vezes|media|domingo|segunda|terca|quarta|quinta|sexta|sabado|feira|util|outros|outro)\b/g, " ").match(/[a-z]{2,}/);
/** "a comissão passou para o dia 25": o dia mudou. */
const MUDOU_DE_DIA = /\b(?:passou|mudou|foi) (?:pro|para o|pra o|pra|a cair (?:no|todo)|a ser (?:no|todo)) dia \d|\bagora (?:e|cai|vem|entra|sera|vai ser|vai cair|passa a cair) (?:(?:no|todo|so) )?dia \d/;
/** Já caiu, vai cair uma vez, é gasto ou é pergunta: não é a pessoa contando como recebe. */
const NAO_E = /\?|\b(?:tenho (?:que|de)|preciso|devolver|devolvo|emprest\w*|parcelas?|prestac\w*|faturas?|boletos?|mensalidades?|debito automatico|poupanca|guardad[oa]|(?:para|pra) guardar|juros|consulta|dentista|descont\w+|cobr(?:a|am|ou|aram)|quero|queria|gostaria|amanha|hoje|ontem|emprestad[oa]|recebi|caiu|cairam|entrou|entraram|ganhei|gast(?:ei|o|amos|ar)|(?<!sou )pago|paguei|pagamos|comprei|vou receber|quando|quanto|devo|vou pagar|(?<!me )pagar|desfaz|apaga)\b/;
const HABITO = /\b(?:to|tou|estou|venho) recebendo\b|\b(?:ganho|recebo) (?:so |apenas |uns |umas |mais ou menos |em media |cerca de )*(?:r\$ ?)?\d|\b(?:todo|toda|todos|todas|cada|por) (?:o |os |as )?(?:mes|meses|dias?|semanas?|ano|anos|quinzena|domingo|segunda|terca|quarta|quinta|sexta|sabado)s?\b|\bdias? \d{1,2}\b|\bpor (?:mes|semana|ano|dia|quinzena)\b|\bmensa(?:l|is|lmente)\b|\b(?:uma|duas|tres|2|3|4) vezes (?:por|no|ao) ano\b|\bquinzenal\b|\bsemanal\b/;

/** Os dias ditos no pedaço: "dia 5", "dias 5 e 20", "todo dia 10", "no quinto dia útil" (perto do dia 7). */
function diasDe(f: string): number[] {
  const out: number[] = [];
  for (const m of f.matchAll(/\bdias?\s+(\d{1,2}(?![\d]|[.,]\d)(?:\s*(?:,|e|ou)\s*(?:(?:no |todo )?dia\s+)?\d{1,2}(?![\d]|[.,]\d|\s*(?:mil|k|reais)\b))*)/g))
    for (const n of m[1].match(/\d{1,2}/g) ?? []) if (Number(n) >= 1 && Number(n) <= 31) out.push(Number(n));
  if (!out.length && /\b(?:quinto|5o|5º) dia util\b/.test(f)) out.push(7);
  if (!out.length && /\b(?:fim|final) d[eo] mes\b/.test(f)) out.push(30);
  if (!out.length && /\b(?:comeco|inicio) d[eo] mes\b/.test(f)) out.push(5);
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 4);
}
function mesesDe(f: string): number[] {
  return MES_NOMES.map((m, i) => (new RegExp(`\\b${m}\\b`).test(f) ? i + 1 : 0)).filter(Boolean);
}
/** Os valores do pedaço, sem os dias nem os "duas vezes": o menor e o maior. */
function valoresDe(f: string): number[] {
  const limpo = f
    .replace(/\bdias?\s+\d{1,2}(?![\d]|[.,]\d)(?:\s*(?:,|e|ou)\s*(?:(?:no |todo )?dia\s+)?\d{1,2}(?![\d]|[.,]\d|\s*(?:mil|k|reais)\b))*/g, " ")
    .replace(/\b\d{1,2}\s*(?:vezes|x|o dia|º dia|meses|anos?|%)/g, " ")
    .replace(/\b13\s*(?:o\b|º|°|salario\b)/g, " ");
  // "de 800 a 1.500", "entre 2 e 3 mil": o "mil" do fim vale para os dois
  const dupla = limpo.match(new RegExp(String.raw`${N}\s*(?:a|ate|e|ou)\s*${N}`));
  if (dupla) {
    const a = valorDe(dupla[1], dupla[2] ?? (dupla[4] && Number(dupla[1].replace(",", ".")) < 100 ? dupla[4] : undefined));
    const b = valorDe(dupla[3], dupla[4]);
    if (a != null && b != null && b >= 10) return [Math.min(a, b), Math.max(a, b)];
  }
  return [...limpo.matchAll(new RegExp(N, "g"))].map((m) => valorDe(m[1], m[2])).filter((v): v is number => v != null && v >= 10);
}

/** De quem vem, quando não é um nome da lista: "meu marido me passa 600 todo dia 10" → "Marido". */
function quemPaga(f: string, orig: string): string | null {
  const m = f.match(/\b(?:meus|minhas|meu|minha|o|a|os|as|do|da|dos|das|de)\s+(marido|esposa|esposo|mulher|namorad[oa]|noiv[oa]|pais|pai|mae|irmaos|irmao|irma|filh[oa]|avo|tia|tio|ex|patrao|patroa|chefe|socio|socia|cliente|inquilin[oa])\b/);
  if (!m) return null;
  const i = f.indexOf(m[1]);
  const comAcento: Record<string, string> = { mae: "Mãe", irmao: "Irmão", irma: "Irmã", irmaos: "Irmãos" };
  return comAcento[m[1]] ?? capitalize(f.length === orig.length ? orig.slice(i, i + m[1].length) : m[1]);
}

/**
 * "Eu ganho 2.800 fixo dia 5, comissão dia 20 que muda todo mês, reembolso de combustível dia 10 e participação em abril
 * e outubro": uma fonte para cada coisa. Null: a mensagem é outra coisa. Só responde com certeza; a dúvida vai adiante.
 */
export const lerFontes = (texto: string): FonteDita[] | null => lerFontesInteiro(texto)?.fontes ?? null;

/** "…, e no banco aparece como Loja Azul": o nome que o extrato mostra, dentro da explicação. */
const NO_BANCO = /(?:\s*[,;.]\s*|\s+)(?:e\s+)?(?:(?:no|pelo)\s+(?:meu\s+)?(?:extrato|banco)\s+)?(?:(?:ela|ele|isso|que)\s+)?(?:aparece|vem|cai|entra|chega)\s+(?:(?:no|pelo)\s+(?:meu\s+)?(?:extrato|banco)\s+)?(?:como|com o nome(?: de)?|em nome d[aeo]|no nome d[aeo])\s+["“]?([^,.;\n"”]{3,40}?)["”]?(?=\s*(?:[,.;\n]|$|\se\s))/gi;
/** "tudo que é gasolina vai pro trabalho", "o que for uber é do trabalho": é como ela separa os gastos, e não um dinheiro que entra. */
const SEPARA_ASSIM = /\b(?:tudo(?: o)? que|o que|as coisas que|os gastos que) (?:e|eh|for|forem|seja|sejam|sao) [^\d]{2,40}? (?:e|eh|sao|vai|vao|fica|ficam|entra|entram|conta|contam|pertence|pertencem) (?:d[aeo]s?|pr[ao]s?|para|n[ao]s?|em|como|junto|tudo|sempre|coisa|gasto|despesa) /;
/** "tudo que é uber entra como renda": aí é dinheiro que entra mesmo. */
export const VIRA_RENDA = /\b(?:e|eh|sao|entra|entram|vira|viram|conta|contam) (?:como |na |no )?(?:a |o )?(?:minha |meu )?(?:renda|salario|ganhos?|receita|faturamento|lucro)\b/;
/** "tô sem dinheiro até o salário cair": é aperto, e não o jeito de receber. */
const SEM_ATE = /\b(?:sem (?:dinheiro|grana|um (?:real|tostao|puto)|nada)|apertad[oa]|lis[oa]|dur[oa]|quebrad[oa]|zerad[oa]|no (?:aperto|sufoco|vermelho))\b.{0,20}\bate\b/;
export function lerFontesInteiro(texto: string): Leitura | null {
  if (SEM_ATE.test(fold(texto ?? ""))) return null;
  // "muda a comissão para 400": é para acertar o ganho anotado, e não um jeito novo de receber (parser.ts)
  if (/^\s*(?:pode )?(?:muda|mude|mudar|corrige|corrija|corrigir|altera|altere|alterar)\s[^\d\n]{3,60}(?:de (?:r\$ ?)?[\d.,]+ )?(?:pra|para|por) (?:r\$ ?)?\d[\d.,]*(?: reais)?[.! ]*$/.test(fold(texto ?? ""))) return null;
  // o nome do banco sai da frase antes de ler o resto, e vai para a fonte de que se falava ali
  if (SEPARA_ASSIM.test(fold(texto ?? "").replace(/\s+/g, " ")) && !RECEBE_MESMO.test(fold(texto ?? "")) && !VIRA_RENDA.test(fold(texto ?? ""))) return null;
  const nomes: { de: string | null; tambem: string }[] = [];
  const resto = (texto ?? "").replace(NO_BANCO, (tudo, nome: string, i: number) => {
    if (NOMES_DE_FONTE.some(([re]) => re.test(fold(nome)))) return tudo;
    const antes = fold(texto.slice(0, i));
    const ult = NOMES_DE_FONTE.map(([re, n]) => ({ n, i: Math.max(-1, ...[...antes.matchAll(new RegExp(re.source, "g"))].map((m) => m.index ?? -1)) })).sort((a, b) => b.i - a.i)[0];
    nomes.push({ de: ult && ult.i >= 0 ? ult.n : null, tambem: nome.trim() });
    return " ";
  });
  const r = lerAsFontes(resto.trim());
  if (!r || !nomes.length) return r;
  for (const x of nomes) {
    const f = r.fontes.find((y) => y.nome === x.de) ?? (r.fontes.length === 1 ? r.fontes[0] : null);
    if (f) f.tambem = [...(f.tambem ?? []), x.tambem];
  }
  return r;
}
export interface Leitura {
  fontes: FonteDita[];
  /** um pedaço da explicação não foi entendido aqui (quem lê melhor confere) */
  sobrou: boolean;
  /** todo valor e todo dia da frase foram parar em alguma fonte: mesmo com sobra, o que foi lido está certo */
  completo: boolean;
  /** o pedaço que fala de outro dinheiro e não deu para entender ("faço bolo pra vender"), para perguntar dele */
  faltou?: string;
}
/** Quem recebe por dia, corrida ou serviço: o valor é de cada um, não do mês. */
const POR_SERVICO = /\d[\d.,]* (?:reais |conto )?(?:por|cada|ao|a) (?:dia|corrida|hora|entrega|cliente|viagem|diaria|faxina|casa|servico|aula|plantao|peca|unidade|visita)\b/;
/** "3 casas por semana", "2 faxinas na semana": quantas ela faz, e não quanto ela recebe. */
const QUANTAS = /(?<!\bdias? )(?<!\be )\b(?:(\d{1,2})|(uma|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez))\s+(?!mil\b|reais\b|contos?\b|vezes\b|que\b|todo\b|toda\b|por\b|com\b|mais\b|muda\b|varia\b|cada\b)([a-z]{3,})(?:\s+[a-z]+)?\s+(?:por|na|no|toda|todo|cada|ao)\s+(mes|semana)\b/;
const POR_EXTENSO: Record<string, number> = { uma: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
/** "recebo por plantão, 220 cada, faço uns 6 por mês": o do mês é o de cada um vezes quantos ela faz. */
function porServico(f: string): FonteDita | null {
  const NOMES: Record<string, string> = { plantao: "Plantão", plantoes: "Plantão", diaria: "Diárias", diarias: "Diárias", faxina: "Faxinas", faxinas: "Faxinas", aula: "Aulas", aulas: "Aulas", corrida: "Corridas", corridas: "Corridas", entrega: "Entregas", entregas: "Entregas", casa: "Faxinas", casas: "Faxinas", cliente: "Atendimentos", clientes: "Atendimentos", visitas: "Visitas" };
  // "faço 3 casas por semana a 180 cada": quantas vezes quanto, sem precisar dizer "recebo"
  const q = /\b(?:faco|dou|pego|atendo|limpo|tenho|sao)\b/.test(f) && !/\b(?:pago|gasto|compro|guardo)\b/.test(f) ? f.match(QUANTAS) : null;
  if (q && NOMES[q[3]]) {
    const vs = [...f.replace(q[0], " ").replace(/\bdias?\s+\d{1,2}\b/g, " ").matchAll(new RegExp(N, "g"))].map((m) => valorDe(m[1], m[2])).filter((v): v is number => v != null && v >= 10);
    if (vs.length !== 1) return null;
    const mes = r2(vs[0] * (q[1] ? Number(q[1]) : POR_EXTENSO[q[2]]) * (q[4] === "semana" ? 4 : 1));
    return { nome: NOMES[q[3]], dias: diasDe(f), de: mes, ate: mes, fixo: false };
  }
  const coisa = f.match(new RegExp(String.raw`\b(${Object.keys(NOMES).join("|")})\b`));
  if (!coisa || !/\b(?:recebo|ganho|tiro|me pagam?|pagam|sao|cobro)\b|\b(?:faco|dou|pego)\b.*\d.*\d.*\bcada\b/.test(f)) return null;
  const n = f.match(/\b(?:faco|dou|pego|trabalho|tenho|sao)\s+(?:(?:uns|umas|em media|mais ou menos|cerca de|quase)\s+)*(\d{1,2})\s*(?:[a-z]+\s+)?(?:por|no|ao|todo|cada)\s+(mes|semana)\b/) ?? f.match(/\b(\d{1,2})\s+(?:por|na|no|ao)\s+(mes|semana)\b/);
  if (!n) return null;
  const vs = [...f.replace(n[0], " ").matchAll(new RegExp(N, "g"))].map((m) => valorDe(m[1], m[2])).filter((v): v is number => v != null && v >= 10);
  if (vs.length !== 1) return null;
  const mes = r2(vs[0] * Number(n[1]) * (n[2] === "semana" ? 4 : 1));
  return { nome: NOMES[coisa[1]], dias: diasDe(f), de: mes, ate: mes, fixo: false };
}
/** "recebo 350 por semana", "tiro uns 700 por quinzena", sem o dia: o do mês é 4 vezes a semana ou 2 vezes a quinzena. */
function porSemana(f: string): FonteDita | null {
  const m = f.match(/\b(?:por|toda|cada|na|a) (semana|quinzena)\b|\b(semanal|quinzenal)(?:mente)?\b/);
  if (!m || f.split(" ").length > 12 || !/\b(?:recebo|ganho|tiro|faturo|faco|me pagam?|cai|entra|vendo)\b/.test(f) || /\b(?:gasto|pago|guardo|quero|posso)\b|\?/.test(f)) return null;
  const cai = SEMANA.filter(([re]) => re.test(f));
  // "3 cortes por semana a 40 cada": o valor é de cada um; aqui não dá para saber quanto faz no mês
  if (QUANTAS.test(f) || /\bcada\b(?! (?:semana|quinzena|mes))/.test(f)) return null;
  if (diasDe(f).length || mesesDe(f).length || cai.length > 1) return null;
  const vs = valoresDe(f), quinzena = /quinzena/.test(m[0]);
  if (cai.length && quinzena) return null;
  if (!vs.length || vs.length > 2 || (vs.length === 2 && !/\d(?: mil)? (?:a|ate|e|ou) (?:r\$ ?)?\d/.test(f))) return null;
  const nome = NOMES_DE_FONTE.find(([re, n]) => n !== "Salário" && re.test(f))?.[1] ?? (quinzena ? "Pagamento da quinzena" : "Pagamento da semana");
  // "uns 450 por semana, toda sexta cai": o valor é de cada sexta
  if (cai.length) return { nome, dias: [], semana: cai[0][1], de: Math.min(...vs), ate: Math.max(...vs), fixo: false };
  const vezes = quinzena ? 2 : 4;
  return { nome, dias: [], de: r2(Math.min(...vs) * vezes), ate: r2(Math.max(...vs) * vezes), fixo: false };
}
export interface PartesDoSalario {
  /** uma ou duas partes (a que falta tem o dia vazio) */
  partes: { pct: number; dia: number | null }[];
  total: number | null;
}
/** "recebo 60% dia 5 e 40% dia 20", "o vale é dia 20, 40% do salário", "metade dia 5, metade dia 20". Null: fala de outra coisa. */
export function lerPartes(texto: string): PartesDoSalario | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim().replace(/ ?por cento\b/g, "%").replace(/\bmetade\b/g, "50%");
  if (f.length > 160 || /\?/.test(f) || !/\d ?%/.test(f)) return null;
  if (!/\b(?:recebo|ganho|salario|vale|adiantamento|me pagam?|pagam|cai|caem|empresa)\b/.test(f)) return null;
  if (/\b(?:comiss\w+|vendas?|juros|descont\w*|aument\w*|reajust\w*|guard\w*|invest\w*|poup\w*|gast\w*|imposto|inss|recebi|caiu|quero|posso|cartao|loja)\b/.test(f)) return null;
  // na ordem em que aparecem: P é a porcentagem, D é o dia
  const marcas = [...f.matchAll(/\b(\d{1,2}) ?%|\bdia (\d{1,2})\b/g)].map((m) => (m[1] ? { p: Number(m[1]) } : { d: Number(m[2]) }));
  const ordem = marcas.map((x) => ("p" in x ? "P" : "D")).join("");
  const ps = marcas.flatMap((x) => ("p" in x ? [x.p!] : [])), ds = marcas.flatMap((x) => ("d" in x ? [x.d!] : []));
  if (ds.some((x) => x < 1 || x > 31) || ps.some((x) => x < 5 || x > 95) || new Set(ds).size !== ds.length) return null;
  const partes = ordem === "PDPD" || ordem === "DPDP" ? [{ pct: ps[0], dia: ds[0] }, { pct: ps[1], dia: ds[1] }]
    : ordem === "PDD" || ordem === "DPD" ? [{ pct: ps[0], dia: ds[0] }, { pct: 100 - ps[0], dia: ds[1] }]
    : ordem === "PD" || ordem === "DP" ? [{ pct: ps[0], dia: ds[0] }, { pct: 100 - ps[0], dia: null }] : null;
  if (!partes || partes[0].pct + partes[1].pct !== 100) return null;
  const resto = f.replace(/\b\d{1,2} ?%/g, " ");
  // "adiantamento de 1.120 dia 20, 40% do salário": o valor é o da parte, não o total
  if (new RegExp(String.raw`${N}(?:\s*reais)?,?\s+(?:no |todo |cai |vem )*dia \d`).test(f)) return null;
  const vs = valoresDe(resto);
  return vs.length > 1 ? null : { partes: [...partes].sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99)), total: vs[0] ?? null };
}
/** A frase inteira, para o botão e para completar com o que faltava. */
export const fraseDasPartes = (partes: { pct: number; dia: number | string | null }[], total: string): string =>
  `recebo ${partes.map((x) => `${x.pct}% dia ${x.dia}`).join(" e ")}, total ${total}`;

/** "2.800 em duas vezes, dia 5 e 20", "40% dia 20 e 60% dia 5, total 2.800": o salário inteiro, partido nos dois dias. */
function emDuasPartes(f: string): FonteDita[] | null {
  if (!/\b(?:recebo|ganho|salario|me pagam?|pagam)\b/.test(f) || /\?/.test(f) || NOMES_DE_FONTE.some(([re, n]) => n !== "Salário" && re.test(f))) return null;
  const pct = lerPartes(f);
  const vs = valoresDe(f.replace(/\d{1,2} ?%/g, " "));
  if (vs.length !== 1) return null;
  const parte = (dia: number, v: number): FonteDita => ({ nome: "Salário", dias: [dia], de: r2(v), ate: r2(v), fixo: true });
  if (pct) {
    if (pct.total == null || pct.partes.some((x) => x.dia == null)) return null;
    return pct.partes.map((x, i) => ({ ...parte(x.dia!, (pct.total! * x.pct) / 100), nome: i ? `Salário (dia ${x.dia})` : "Salário" }));
  }
  const dias = diasDe(f);
  if (dias.length !== 2 || !/\b(?:em (?:duas|2) (?:vezes|partes|parcelas)|em dois pagamentos|dividido em (?:dois|duas|2)|metade .*\bmetade)\b/.test(f)) return null;
  return [{ nome: "Salário", dias, de: r2(vs[0] / 2), ate: r2(vs[0] / 2), fixo: false }];
}
/**
 * "recebo 1.200 dia 5 e 1.200 dia 20": é um salário certo, pago em dois dias. Vira um ganho de todo mês para cada dia, e
 * entra nas contas do mês (como dinheiro que varia, só contava quando caísse).
 */
export function fixoEmDias(f: FonteDita): FonteDita[] {
  if (f.fixo || f.acabou || f.dias.length < 2 || f.dias.length > 4 || f.semana != null || f.meses?.length || f.de == null || f.de !== f.ate || !FIXO_PELO_NOME.test(f.nome)) return [f];
  const { semNome: _s, ...x } = f;
  return [...f.dias].sort((a, b) => a - b).map((dia, i) => ({ ...x, nome: i ? `${f.nome} (dia ${dia})` : f.nome, dias: [dia], fixo: true }));
}
/** "todo dia 20", "todo mês": sem mês nenhum de fora. */
const TODO_MES = /\btodo (?:santo )?(?:dia \d{1,2}|mes)\b|\btodos os meses\b/;
/** Nomes que costumam ter um valor só. */
const FIXO_PELO_NOME = /^(?:Salário|Aposentadoria|Pensão|Pró-labore|Bolsa|VR|VA|Vale|Adiantamento|Aluguel|Seguro)/;
const GENTE = "marido|esposa|esposo|mulher|namorad[oa]|noiv[oa]|pais|pai|mae|irmaos|irmao|irma|filh[oa]|avo|tia|tio|ex|patrao|patroa";
/** Onde começa outra fonte depois de um "e", "mais", "além de" ou "também". */
const ABRE_OUTRA = new RegExp(
  String.raw`\b(?:e|mais|alem d[aoe]s?|tambem)\s+(?=(?:tambem\s+|ainda\s+|tenho\s+|recebo\s+|faco\s+|tiro\s+|(?:a|o|as|os|um|uma|minha|meu|minhas|meus|de|do|da)\s+)*(?:decimo|13|participac|plr|ppr|reembols|ajuda de custo|combustivel|gasolina|vale|comiss|bonus|bonific|premi|horas? extra|plant|gorjeta|diaria|pro ?labore|aposentad|pensao|bolsa|rendiment|dividend|free?la|frila|bico|venda|corrida|salario|adiantamento|aluguel|seguro|fixo|vr\b|va\b|(?:${GENTE})\b|dia\s+\d+\s+(?:cai|recebo|entra|vem|as?|os?)\b|(?:r\$ ?)?(?:\d{1,3}(?:\.\d{3})+|\d{3,}|\d+(?:[.,]\d)? mil)\b)|eu\s)`,
  "g",
);

/** "trabalho com vendas", "sou motorista de app", "sou da área comercial": o que a pessoa faz, e não um dinheiro que entra. */
const PROFISSAO = /\b(?:eu )?(?:(?:trabalho|atuo|trampo)(?: ha \w+ (?:anos?|meses))? (?:com|como|n[oa]s?|num|numa|em|de|pra|pro|para)|sou(?! (?:pag[oa]|aposentad[oa]|pensionista|bolsista)\b)|estou n[oa]|to n[oa])\b[^,.;|\n\d]*?(?:\s*[,.;]\s*(?:e |mas )?|\s+(?:e|mas|onde|ganhando|recebendo)\s+(?=[a-z])|$)/g;
/** A profissão só dá nome ao dinheiro de quem vive dela e não disse outra coisa: "sou motorista de uber e tiro de 2 a 3 mil". */
function semProfissao(f: string): string {
  const resto = f.replace(PROFISSAO, " ").replace(/\s+/g, " ").trim();
  if (resto === f || !resto) return f;
  return NOMES_DE_FONTE.some(([re]) => re.test(resto)) || !VARIA.test(resto) ? resto : f;
}
/** "por semana", "toda quinzena", "trimestral", sem dizer o dia nem o mês: aqui não dá para saber quando cai. */
const DE_QUANDO_EM_QUANDO = /\b(?:por|cada|toda|na) (?:semana|quinzena)\b|\b(?:semanal|quinzenal)(?:mente)?\b/;
const POR_PERIODO = /\b(?:bimestral|trimestral|quadrimestral|semestral|anual)(?:mente)?\b|\b(?:por|cada|todo) (?:bimestre|trimestre|semestre|ano)\b|\ba cada (?:\d|dois|duas|tres|quatro|seis) (?:meses|semanas)\b/;

/** Palavras que só ligam a explicação: não falam de outro dinheiro. */
const LIGACAO = /\b(?:recebo|recebemos|recebe|recebendo|recebida|ganho|ganhando|tiro|tirando|tenho|pagam|paga|pago por|cai|caem|caindo|vem|vindo|entra|entram|deposita|depositam|passa|passam|manda|mandam|costuma|costumam|vir|cair|entrar|ser|sao|esta|estou|tambem|ainda|sempre|geralmente|normalmente|quase|muito|muita|bastante|pouco|menos|mais|media|cerca|entre|varia|variam|variando|variado|variavel|variaveis|muda|mudam|mudando|depende|dependendo|diferente|diferentes|igual|valor|valores|vezes|nunca|certo|certa|certinho|fixo|fixa|fixos|mensal|mensais|mensalmente|semanal|quinzenal|liquido|liquidos|bruto|carteira|assinada|registrado|registrada|empresa|firma|trabalho|emprego|servico|loja|patrao|chefe|banco|conta|dinheiro|pagamento|pagamentos|renda|parte|partes|resto|total|tudo|todo|toda|todos|todas|cada|dia|dias|util|uteis|quinto|primeiro|primeira|segunda|segundo|terceiro|ultimo|ultima|mes|meses|semana|semanas|quinzena|quinzenas|ano|anos|trimestre|semestre|comeco|inicio|meio|fim|final|perto|volta|torno|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|domingo|terca|quarta|quinta|sexta|sabado|feira|reais|mil|conto|contos|para|pela|pelo|pelos|pelas|como|onde|quando|porque|alem|alguns|algumas|outro|outra|outros|outras|isso|esse|essa|este|esta|aquele|aquela|minha|minhas|meus|dele|dela|deles|agora|hoje|entao|bom|oi|olha|assim|tipo|acho|creio|mim|mesmo|mesma|so|vou|vai|das|dos|nos|nas|uns|umas|com|por|que|datas?|fontes?|ganhos?|varias|varios|alem|eles|elas|ele|ela|voce|junto|separado|separada|dividido|dividida|duas|dois|tres|quatro|metade|vendo|vendas|batida|meta|metas|bato|bater|conforme|adiantado|atrasado|recebimento|recebimentos)\b/g;
/** Bico, extra, trocado: um dinheiro a mais, que ficou sem nome certo. */
const POR_FORA = /\b(?:bicos?|extras?|trocad(?:o|os|inho|inhos)|por fora|faco (?!uns? \d|\d)[a-z]+|dou aulas?|vendo [a-z]+|conserto [a-z]+)\b/;
/** "comissão dia 20 e uns bicos": duas fontes no mesmo pedaço; devolve a que ficou de fora. */
function outraNoMesmo(p: string, quem: string): string | null {
  for (const [re, nome] of NOMES_DE_FONTE) {
    if (nome === quem || (nome === "Reembolso" && quem.startsWith("Reembolso")) || (nome === "Salário" && quem !== "Comissão")) continue;
    const m = p.match(new RegExp(String.raw`(?:\be|,|\bmais|\balem d[eoa]s?|\btambem)\s+((?:[a-z]+\s+){0,2}(?:${re.source}))`));
    if (m) return m[1].trim();
  }
  return p.match(/(?:\be|,|\bmais)\s+((?:uns |umas |alguns )?(?:extras|trocad(?:o|os|inho|inhos)))\b/)?.[1] ?? null;
}
/** O pedaço conta mais alguma coisa além do dinheiro que foi entendido nele ("… e faço bolo pra vender")? */
function falaDeOutra(p: string, achado: RegExp | undefined): boolean {
  const resto = achado ? p.replace(achado, " ") : p;
  if (POR_FORA.test(resto) && !(achado && POR_FORA.test(p.match(achado)?.[0] ?? ""))) return true;
  return !achado && (resto.replace(LIGACAO, " ").match(/[a-z]{4,}/g) ?? []).length >= 2;
}

/** "comissão dia 20, reembolso do combustível dia 10, salário 3200 dia 5": sem verbo nenhum, mas tudo é ganho com dia. */
function soGanhosComDia(f: string): boolean {
  const ps = f.split(/\s*[,;\n]\s*|\s+e\s+(?=[a-z])/).filter(Boolean);
  return ps.length >= 2 && ps.every((p) => {
    const n = p.match(/^(?:(?:e|o|a|meu|minha) )*(.+?)(?: (?:de )?(?:uns )?(?:r\$ ?)?\d[\d.,]*(?: mil)?(?: reais)?)?(?: (?:cai |vem |entra )?(?:no |todo )?dia \d{1,2})(?: (?:de )?(?:uns )?(?:r\$ ?)?\d[\d.,]*(?: mil)?(?: reais)?)?[.!]?$/)?.[1];
    const nome = n && n.split(" ").length <= 5 ? NOMES_DE_FONTE.find(([re]) => re.test(n))?.[1] : null;
    return nome != null && !AMBIGUO.test(nome) && !(nome === "Reembolso de combustível" && !/\b(?:reembols|ajuda|auxilio)/.test(n!));
  });
}

function lerAsFontes(texto: string): Leitura | null {
  const orig = (texto ?? "").trim();
  if (orig.length < 12 || orig.length > 900) return null;
  const tudo = semProfissao(fold(orig).replace(/\s+/g, " "))
    // "cai dia 15 e não mais dia 20", "em vez do dia 20": o dia que deixou de valer sai da conta
    // "meu salário é 2.500 dia 5": o "é", sem acento, não é o "e" que abre outra coisa
    .replace(/\b(salario|ordenado|fixo|renda|aposentadoria|pensao|comissao|reembolso|adiantamento|vale|participacao) (?:e|eh) (?=(?:de |uns |cerca de )?(?:r\$ ?)?\d)/g, "$1 ")
    // "recebo 13 em duas vezes", "o 13 cai em novembro": é o 13º, não um valor de R$ 13
    .replace(/\b13(?= (?:em (?:duas|2|uma|1) (?:vez|parte|parcela)|salario\b|(?:cai |vem |entra )?(?:em |no fim d))|$)/g, "13º salario")
    // "a comissão mudou, agora é dia 25": uma coisa só
    .replace(/\bmudou,? (?:e )?(?=agora )/g, "")
    .replace(/(?:\s*,)?\s*(?:e\s+)?(?:nao (?:e )?mais|em vez d[eo]|no lugar d[eo]|antes era)\s+(?:(?:no|o|todo)\s+)?dia \d{1,2}\b/g, " ");
  const acaba = tudo.match(/^(?:eu )?(?:nao|parei de) (?:recebo|recebe|ganho|receber|ganhar|tenho) mais (?:a |o |as |os |de )?([a-z0-9º° ]{3,40}?)[.!]?$/);
  if (acaba) {
    const nome = NOMES_DE_FONTE.find(([re]) => re.test(acaba[1]))?.[1];
    return nome ? { fontes: [{ nome, dias: [], fixo: false, acabou: true }], sobrou: false, completo: true } : null;
  }
  if (NAO_E.test(tudo)) return null;
  // "a comissão deste mês deve vir uns 1.500": é só desta vez, não o jeito de receber
  if (/\b(?:d|n)?(?:esse|este) mes\b|\bmes que vem\b|\bproximo mes\b/.test(tudo) && !/\btod[oa]s?\b/.test(tudo)) return null;
  const servico = porServico(tudo);
  if (servico) return { fontes: [servico], sobrou: false, completo: true };
  const partes = emDuasPartes(tudo);
  if (partes) return { fontes: partes, sobrou: false, completo: true };
  // "o vale é 40% dia 20", sem o total: quem recebe a mensagem pergunta (lerPartes)
  if (lerPartes(tudo)) return null;
  const daSemana = porSemana(tudo);
  if (daSemana) return { fontes: [daSemana], sobrou: false, completo: true };
  if (POR_SERVICO.test(tudo) || QUANTAS.test(tudo)) return null;
  const comNome = NOMES_DE_FONTE.some(([re]) => re.test(tudo));
  if (!JEITO_DE_RECEBER.test(tudo) && !((VARIA.test(tudo) || MUDOU_DE_DIA.test(tudo)) && comNome) && !soGanhosComDia(tudo)) return null;
  // cada pedaço fala de uma coisa: corta nas vírgulas, no "mas" e nos "e" que abrem outra fonte (não em "dias 5 e 20" nem em
  // "entre 800 e 1.500")
  const marca = tudo
    .replace(new RegExp(String.raw`\bentre\s+${N}\s+e\s+${N}`, "g"), (_m, a: string, ma: string | undefined, b: string, mb: string | undefined) => `de ${a}${ma ?? ""} a ${b}${mb ?? ""}`)
    .replace(/\s*[;.\n]\s+/g, " | ")
    .replace(/,(?=\s*(?:e\s+)?[a-z])/g, " | ")
    .replace(/\bmas\b/g, " | ")
    .replace(ABRE_OUTRA, " | ");
  const out: FonteDita[] = [];
  const recebe = JEITO_DE_RECEBER.test(tudo);
  let variaTudo = false;
  let sobrou = false;
  let mistura = false;
  let perdida = false;
  const faltou: string[] = [];
  /** as que vieram por semana ou por quinzena: o que ficou anotado é o do mês */
  const porVez = new Set<string>();
  for (const p of marca.split("|").map((x) => x.trim()).filter(Boolean)) {
    // "mas em dezembro cai dia 18", "em julho não tem": exceção, que não cabe no cadastro
    if (/\bnao (?:tem|cai|vem|recebo|entra)\b/.test(p) || (/^(?:so )?em /.test(p) && mesesDe(p).length && diasDe(p).length && out.some((x) => x.dias.length))) { sobrou = true; continue; }
    const achado = NOMES_DE_FONTE.find(([re]) => re.test(p));
    let nome = achado?.[1] ?? null;
    let semNome = false;
    // "combustível uns 400 por mês", "uber 300 todo mês": sem um verbo de receber, é gasto
    if (nome && !RECEBE_MESMO.test(tudo) && (AMBIGUO.test(nome) || (nome === "Reembolso de combustível" && !/\b(?:reembols|ajuda|auxilio|vale|devolvem)/.test(tudo)))) return null;
    const dias = diasDe(p);
    const meses = mesesDe(p);
    const vs = valoresDe(p);
    // "participação trimestral": em que meses? "ganho por semana": em que dia? Quem lê melhor pergunta
    if (!meses.length && POR_PERIODO.test(p)) sobrou = true;
    const semana = /\b(?:toda|todas as|todo|cada|por semana|as) ?/.test(p) ? SEMANA.find(([re]) => re.test(p))?.[1] : undefined;
    if (semana == null && !dias.length && !vs.length && DE_QUANDO_EM_QUANDO.test(p)) sobrou = true;
    const varia = VARIA.test(p);
    const quem = quemPaga(p, orig);
    // "minha esposa recebe 2.200 dia 5": é o dinheiro de outra pessoa, não o que entra para ela
    if (quem && !nome && !/\bme (?:pass|da|manda|ajud|pag|deposit)|\b(?:manda|deposita|passa)m? /.test(p)) { sobrou = true; continue; }
    // "… e faço bolo pra vender, varia": é outro dinheiro. O que varia é ele, e não o salário de antes
    const antesPerdida = perdida;
    // "recebo uns 400 por mês de bolo": o nome é o que ela disse
    const deQue = !nome && RECEBE_MESMO.test(p) ? p.match(/\b(?:de|com|vendendo|fazendo)\s+(?:venda de\s+)?([a-z]{4,}(?: de [a-z]{3,})?)(?=$| (?:no |todo )?dia\b| tod[oa]\b| por\b| cada\b)/)?.[1] ?? null : null;
    const dito = deQue && deQue.replace(LIGACAO, "").replace(/\b(?:ate|uns|umas|novo|jeito|forma|verdade|casa|gente)\b/g, "").trim().length >= 4 ? deQue : null;
    perdida = !quem && !dito && falaDeOutra(p, achado?.[0]);
    // "comissão dia 20 e uns bicos": a comissão foi entendida, os bicos não
    const avulso = nome && achado ? outraNoMesmo(p, nome) : null;
    if (avulso) { sobrou = true; faltou.push(avulso); }
    if (perdida) {
      sobrou = true;
      faltou.push(...p.split(/\s+e\s+|\s*,\s*/).filter((x) => falaDeOutra(x, NOMES_DE_FONTE.find(([re]) => re.test(x))?.[0])).slice(0, 1));
      if (!nome && out.length) continue;
    } else if (antesPerdida && !nome && !quem && !dias.length) { perdida = true; continue; }
    // dois valores soltos ou dois "dia" longe um do outro no mesmo pedaço: são duas coisas misturadas
    if (vs.length >= 2 && !/\d(?: mil)? (?:a|ate|e|ou) (?:r\$ ?)?\d|\bas vezes\b.*\bas vezes\b|\boutr[oa]\b/.test(p)) mistura = true;
    if ((p.match(/\bdias? \d/g) ?? []).length > 1 && !/\bdias? \d{1,2} (?:e|ou) (?:(?:no |todo )?dia )?\d/.test(p)) mistura = true;
    if (semana != null && dias.length) mistura = true;
    if (!nome) {
      const ult = out[out.length - 1];
      // "…, varia muito", "…, uns 400", "… dia 20": completa a fonte de antes
      if (ult && !quem && (varia || vs.length || dias.length || meses.length) && !JEITO_DE_RECEBER.test(p.replace(/\b(?:cai|vem|entra)\b/, ""))) {
        // "e o resto eu me viro com umas coisas": fala de outro dinheiro, que não deu para entender aqui
        if (!vs.length && !dias.length && !meses.length && p.split(" ").length > 6 && !/\b(?:vari|mud)/.test(p)) { sobrou = true; continue; }
        // "1.200 dia 5 e 1.200 dia 20": o mesmo valor, em mais um dia
        if (vs.length === 1 && dias.length && ult.dias.length && ult.de === vs[0] && ult.ate === vs[0]) { ult.dias = [...new Set([...ult.dias, ...dias])].sort((a, b) => a - b); ult.fixo = false; continue; }
        // "recebo 300 dia 10 e 500 dia 20": dois pagamentos, cada um com o seu dia
        if (vs.length === 1 && dias.length === 1 && ult.semNome && ult.dias.length === 1 && ult.de != null && ult.de === ult.ate && soDiaEValor(p)) {
          if (ult.nome === "Salário") ult.nome = `Pagamento do dia ${ult.dias[0]}`;
          out.push({ nome: `Pagamento do dia ${dias[0]}`, dias, de: vs[0], ate: vs[0], fixo: !varia, semNome: true });
          continue;
        }
        // outro dia ou outro valor para quem já tem o seu: é outra coisa que cai ("e o que rodo de carro eles devolvem dia 10")
        if ((dias.length && ult.dias.length) || (vs.length && ult.de != null)) { sobrou = true; continue; }
        if (varia) ult.fixo = false;
        if (vs.length && ult.de == null) { ult.de = Math.min(...vs); ult.ate = Math.max(...vs); }
        if (dias.length && !ult.dias.length) ult.dias = dias;
        if (meses.length && !ult.meses) ult.meses = meses;
        continue;
      }
      if (quem) nome = quem;
      else if (recebe && (RECEBE_MESMO.test(p) || (RECEBE_MESMO.test(tudo) && soDiaEValor(p))) && HABITO.test(p) && (vs.length || varia || (semana != null && RECEBE_MESMO.test(p))) && (dias.length || semana != null || varia || /^(?:eu )?(?:ganho|recebo|me pagam?)\b/.test(p))) { 
        if (dito) { const i = fold(orig).indexOf(dito), d = i >= 0 && fold(orig).length === orig.length ? orig.slice(i, i + dito.length) : dito; nome = d[0].toUpperCase() + d.slice(1); }
        else { nome = semana != null ? "Pagamento da semana" : out.length || varia ? "Pagamentos" : "Salário"; semNome = true; }
      }
      else {
        const longo = p.split(" ").length;
        if (varia) variaTudo = true;
        if (/^(?:eu )?(?:recebo|ganho) por (?:semana|mes|quinzena)$/.test(p)) continue;
        if (varia ? longo > 6 : longo > 2) sobrou = true;
        continue;
      }
    }
    if (!JEITO_DE_RECEBER.test(p) && !out.length && !varia && !dias.length && !meses.length && !vs.length && !VARIA.test(tudo)) continue;
    const ja = out.find((x) => x.nome === nome);
    const fixoPeloNome = FIXO_PELO_NOME.test(nome) || nome === quem;
    // "tiro uns 600 por semana, e tenho pensão": o do mês é 4 vezes a semana (ou 2 vezes a quinzena)
    const vezes = vs.length && !dias.length && semana == null && !meses.length && !/\bcada\b(?! (?:semana|quinzena))/.test(p) && !QUANTAS.test(p) ? (/\b(?:por|toda|cada|na|a) semana\b/.test(p) ? 4 : /\b(?:por|toda|cada|na|a) quinzena\b/.test(p) ? 2 : 1) : 1;
    if (vezes > 1) { vs.forEach((v, i) => { vs[i] = r2(v * vezes); }); porVez.add(nome); }
    const nova: FonteDita = {
      nome, dias, ...(semNome ? { semNome: true as const } : {}), ...(semana != null ? { semana } : {}), ...(meses.length || TODO_MES.test(p) ? { meses } : {}),
      ...(vs.length ? { de: Math.min(...vs), ate: Math.max(...vs) } : {}),
      fixo: vezes === 1 && !varia && !meses.length && (vs.length === 1 || (!vs.length && fixoPeloNome)) && semana == null && (fixoPeloNome || !out.length || /\bfix[oa]\b/.test(p)) && dias.length <= 1,
    };
    if (ja) {
      // o mesmo nome com outro dia ou outro valor: são dois dinheiros, e aqui só cabe um
      if ((nova.dias.length && ja.dias.length && String(nova.dias) !== String(ja.dias)) || (nova.de != null && ja.de != null && nova.de !== ja.de)) mistura = true;
      ja.dias = ja.dias.length ? ja.dias : nova.dias;
      if (nova.de != null && ja.de == null) { ja.de = nova.de; ja.ate = nova.ate; }
      if (varia) ja.fixo = false;
      if (!ja.meses && nova.meses) ja.meses = nova.meses;
    } else out.push(nova);
  }
  if (variaTudo) for (const f of out) if (!/^(?:Salário|Aposentadoria)/.test(f.nome)) f.fixo = false;
  // sem dia, sem valor, sem jeito de variar: não há o que guardar ("tenho comissão")
  // o 13º cai no fim do ano, e não todo mês: a segunda parte em dezembro, a primeira em novembro
  for (const f of out) if (EH_13.test(fold(f.nome)) && !f.meses?.length) f.meses = /\b(?:duas|2) (?:vezes|partes|parcelas)\b/.test(tudo) ? [11, 12] : /\bprimeira (?:parte|parcela)\b/.test(tudo) ? [11] : [12];
  const boas = out.filter((f) => f.dias.length || f.semana != null || f.meses?.length || f.de != null || VARIA.test(tudo) || HABITO.test(tudo));
  if (!boas.length) return null;
  for (const f of out) if (!boas.includes(f)) { sobrou = true; faltou.push(f.nome.toLowerCase()); }
  if (!HABITO.test(tudo) && !VARIA.test(tudo) && !boas.some((f) => f.meses?.length)) return null;
  // a prova: todo valor e todo dia da frase estão em alguma fonte
  const valores = marca.split("|").flatMap((p) => valoresDe(p.trim())), dias = marca.split("|").flatMap((p) => diasDe(p));
  const completo = !mistura && valores.every((v) => boas.some((f) => (porVez.has(f.nome) ? [1, 2, 4] : [1]).some((n) => f.de === r2(v * n) || f.ate === r2(v * n)))) && dias.every((x) => boas.some((f) => f.dias.includes(x)));
  const pedaco = faltou[0], i = pedaco ? fold(orig).indexOf(pedaco) : -1;
  return { fontes: boas.slice(0, 8), sobrou: sobrou || !completo, completo, ...(pedaco ? { faltou: i >= 0 && fold(orig).length === orig.length ? orig.slice(i, i + pedaco.length) : pedaco } : {}) };
}

/**
 * "Empresa Boa Vista é o reembolso de combustível", "o pix da Lima Ltda é a participação": quem paga (como o banco
 * escreve) e o que é. O "é" com acento (ou "eh", "são"): "aluguel e participação" é outra coisa.
 */
export function lerQuemPagaAFonte(texto: string): { nome: string; tambem: string } | null {
  const t = (texto ?? "").trim().replace(/[.!]+$/, "");
  // "tudo que é uber é minha renda": o uber é o que ela recebe
  const renda = /^(?:e |mas )?(?:tudo(?: o)?|o|as coisas) que (?:e|eh|for|entra|cai|vem)(?: d[aeo])? ([a-z][a-z0-9 ]{2,28}?) (?:e|eh|sao|entra|vira|conta)(?: como| na| no)? (?:a |o )?(?:minha |meu )?(?:renda|salario|ganho|receita|faturamento)$/.exec(fold(t));
  if (renda && t.length === fold(t).length) {
    const i = fold(t).indexOf(renda[1]), dito = t.slice(i, i + renda[1].length);
    return { nome: NOMES_DE_FONTE.find(([re]) => re.test(renda[1]))?.[1] ?? capitalize(dito), tambem: dito };
  }
  // "tudo que é gasolina vai pro trabalho": é como ela separa
  if (t.length > 120 || /\n|\?/.test(t) || /^(?:e |mas )?(?:tudo|o que|as coisas que|os gastos que)\b/.test(fold(t))) return null;
  // e ao contrário: "a comissão aparece no extrato como Loja Azul"
  const v = t.match(/^(?:(?:o|a|os|as|meu|minha|meus|minhas)\s+)*(.{3,45}?)\s+(?:aparece|vem|cai|chega|entra|sai)\s+(?:l[aá]\s+)?(?:(?:no|pelo)\s+(?:meu\s+)?(?:extrato|banco)\s+)?(?:como|com o nome(?: de)?|no nome d[aeo]|em nome d[aeo])\s+["“]?(.{3,40}?)["”]?$/i);
  if (v) {
    const n = NOMES_DE_FONTE.find(([re]) => { const x = fold(v[1]).match(re); return x != null && (x.index ?? 9) <= 3; })?.[1];
    if (n && !NOMES_DE_FONTE.some(([re]) => re.test(fold(v[2])))) return { nome: n, tambem: v[2].trim() };
  }
  const m = t.match(/^(?:(?:o|a|os|as|esse|essa|esses|essas)\s+)?(?:(?:pix|dinheiro|dep[oó]sitos?|transfer[eê]ncias?|valor(?:es)?)\s+(?:d[aoe]s?|que vem d[aoe]s?)\s+)?(.{3,45}?)\s+(?:é|eh|são|sao)\s+(?:(?:o|a|os|as|meu|minha|meus|minhas|um|uma)\s+)*(.{3,60})$/i);
  if (!m) return null;
  const alvo = fold(m[2]);
  // "minha internet é 99 dia 20": é o preço, e não o aplicativo
  if (/^\d/.test(alvo)) return null;
  const nome = NOMES_DE_FONTE.find(([re]) => { const x = alvo.match(re); return x != null && (x.index ?? 9) <= 3; })?.[1];
  // "minha comissão é variável", "o salário é fixo": fala do jeito, não de quem paga
  if (!nome || NOMES_DE_FONTE.some(([re]) => re.test(fold(m[1])))) return null;
  // "meu irmão é uber", "meu marido é motorista de app": é o trabalho dele, e não quem paga a pessoa
  if (nome === "Corridas" && new RegExp(`\\b(?:${GENTE}|prim[oa]|sogr[oa]|cunhad[oa]|genro|nora|amig[oa]|vizinh[oa]|ele|ela)\\b`).test(fold(m[1]))) return null;
  return { nome, tambem: m[1].trim().slice(0, 40) };
}

/** "não vou receber a comissão esse mês", "em janeiro não tem participação": a fonte e o mês em que ela não vem. */
export function lerNaoVem(texto: string, fontes: FonteRenda[] | undefined, hoje: string): { fonte: FonteRenda; mes: string } | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim();
  if (!fontes?.length || f.length > 120 || /\?|\d{3}/.test(f)) return null;
  if (!/\bnao (?:vou (?:receber|ganhar|ter)|vai (?:cair|vir|entrar|ter)|vem|tem|cai|entra|recebo|terei)\b|\bsem (?:a |o )?(?=[a-z])/.test(f)) return null;
  const atual = monthKeyOf(hoje);
  const m = mesesDe(f)[0];
  const mes = m ? (() => { const k = `${hoje.slice(0, 4)}-${String(m).padStart(2, "0")}`; return k < atual ? addMonths(k, 12) : k; })()
    : /\b(?:mes que vem|proximo mes)\b/.test(f) ? addMonths(atual, 1)
      : /\b(?:(?:n?esse|n?este|d?esse|d?este) mes|dessa vez|desta vez)\b/.test(f) ? atual : null;
  if (!mes) return null;
  const nome = NOMES_DE_FONTE.find(([re]) => re.test(f))?.[1];
  const fonte = fontes.find((x) => x.nome === nome) ?? fontes.find((x) => fold(x.nome).split(/[^a-z0-9]+/).some((p) => p.length >= 4 && f.includes(p)));
  return fonte ? { fonte, mes } : null;
}

// ───────── guardar ─────────

/** Junta o que foi dito agora com o que já estava: a mesma fonte é atualizada (só no que a pessoa disse de novo). */
export function juntarFontes(atuais: FonteRenda[] | undefined, ditas: FonteDita[], agora: string): FonteRenda[] {
  let lista = [...(atuais ?? [])];
  for (const f of ditas) {
    const ja = acharFonte(lista, f.nome);
    if (f.acabou) {
      lista = lista.filter((x) => x !== ja);
      continue;
    }
    if (f.fixo) {
      // passou a ter dia e valor certos: agora é um ganho de todo mês, e não conta duas vezes
      if (ja && f.de != null) lista = lista.filter((x) => x !== ja);
      continue;
    }
    const { fixo: _f, acabou: _a, semNome: _s, ...lida } = f;
    const dita = EH_13.test(fold(f.nome)) && !lida.meses?.length ? { ...lida, meses: ja?.meses?.length ? ja.meses : [12] } : lida;
    const nova: FonteRenda = {
      id: ja?.id ?? `f${Date.parse(agora).toString(36)}${lista.length}`,
      nome: cortar(ja?.nome ?? dita.nome, 40),
      dias: dita.dias.length ? dita.dias : ja?.dias ?? [],
      ...(dita.semana ?? ja?.semana) != null ? { semana: dita.semana ?? ja?.semana } : {},
      // meses vazio é "todo mês", dito agora: vale mais que os meses contados antes
      ...((dita.meses ?? ja?.meses)?.length ? { meses: dita.meses ?? ja?.meses } : {}),
      ...((dita.de ?? ja?.de) != null ? { de: dita.de ?? ja?.de, ate: dita.de != null ? dita.ate ?? dita.de : ja?.ate } : {}),
      ...(ja?.pula?.length ? { pula: ja.pula } : {}),
      ...(ja?.previsto ? { previsto: ja.previsto } : {}),
      ...(dita.tambem?.length || ja?.tambem?.length ? { tambem: [...new Set([...(ja?.tambem ?? []), ...(dita.tambem ?? [])])].slice(-5) } : {}),
      em: agora,
    };
    lista = ja ? lista.map((x) => (x === ja ? nova : x)) : [...lista, nova];
  }
  return lista.slice(-MAX_FONTES);
}

// ───────── prever ─────────

export interface PrevisaoFonte {
  /** o que costuma vir: o do meio */
  provavel: number;
  /** o que vale contar na hora de aconselhar: perto dos menores */
  cauteloso: number;
  menor: number;
  maior: number;
  /** quantas vezes o app já viu cair (0: é só o que a pessoa disse) */
  vezes: number;
}

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : r2((o[k - 1] + o[k]) / 2);
};

export type DadosDaRenda = { incomes: Pick<Income, "month" | "descricao" | "auto" | "status" | "ganhoManual" | "valorSistema" | "valorRecebido" | "repasse" | "dia" | "tipo">[]; historico?: HistoricoGuardado };

/** Quanto caiu desta fonte em cada mês (o anotado no app; nos meses de antes, o dos extratos). */
export function quantoCaiu(f: { nome: string; tambem?: string[] }, d: DadosDaRenda): Map<string, number> {
  const porMes = new Map<string, number>();
  const doApp = new Set(d.incomes.filter((i) => !i.auto && i.status !== "Pendente").map((i) => i.month));
  for (const i of d.incomes) {
    if (i.auto || i.repasse || i.status === "Pendente" || !ehDaFonte(i.descricao, f)) continue;
    const v = i.valorRecebido ?? i.ganhoManual ?? i.valorSistema ?? 0;
    if (v > 0) porMes.set(i.month, r2((porMes.get(i.month) ?? 0) + v));
  }
  for (const l of lancamentosDoHistorico(d.historico)) {
    const mes = l.data.slice(0, 7);
    if (!l.entrada || doApp.has(mes) || (l.tipo !== "ganho" && l.tipo !== "voltou") || !ehDaFonte(l.nome, f)) continue;
    porMes.set(mes, r2((porMes.get(mes) ?? 0) + l.valor));
  }
  return porMes;
}

/** Quantas vezes cai num mês comum. */
export const vezesPorMes = (f: Pick<FonteRenda, "semana" | "dias">): number => (f.semana != null ? 4 : Math.max(1, f.dias.length));

/** Quanto esperar de cada mês em que ela cai. Null: ninguém disse e o app nunca viu cair. */
export function preverFonte(f: Pick<FonteRenda, "nome" | "tambem" | "de" | "ate" | "semana" | "dias">, d: DadosDaRenda, hoje: string): PrevisaoFonte | null {
  const atual = monthKeyOf(hoje);
  // o mês de agora ainda pode receber mais: fica de fora da média
  const vs = [...quantoCaiu(f, d)].filter(([m]) => m < atual).sort((a, b) => a[0].localeCompare(b[0])).slice(-12).map(([, v]) => v);
  if (vs.length >= 2) {
    const o = [...vs].sort((a, b) => a - b);
    // a média da metade de baixo: um mês ruim não manda sozinho, e o mês excelente não engana
    const baixo = o.slice(0, Math.ceil(o.length / 2));
    return { provavel: mediana(vs), cauteloso: r2(baixo.reduce((a, b) => a + b, 0) / baixo.length), menor: o[0], maior: o[o.length - 1], vezes: vs.length };
  }
  // o que a pessoa disse é de cada vez: toda semana são 4 no mês; dias 5 e 20, dois
  const vezesNoMes = vezesPorMes(f);
  if (f.de != null) {
    const de = r2(f.de * vezesNoMes), ate = r2((f.ate ?? f.de) * vezesNoMes);
    return { provavel: r2((de + ate) / 2), cauteloso: de, menor: de, maior: ate, vezes: vs.length };
  }
  if (vs.length === 1) return { provavel: vs[0], cauteloso: r2(vs[0] * 0.8), menor: vs[0], maior: vs[0], vezes: 1 };
  return null;
}

/**
 * O mesmo dinheiro já está nos ganhos de todo mês (salário 2.800 cadastrado e "meu salário varia"): vale o cadastrado, senão
 * contaria duas vezes. No mês que ainda não existe, olha o último mês com ganhos.
 */
function jaEhFixo(f: FonteRenda, d: DadosDaRenda, mes: string): boolean {
  const meses = [...new Set(d.incomes.filter((i) => !i.auto && i.month <= mes).map((i) => i.month))].sort();
  const ult = meses[meses.length - 1];
  return Boolean(ult) && d.incomes.some((i) => i.month === ult && !i.auto && i.tipo === "Fixo" && ehDaFonte(i.descricao, f));
}
/** O do dia 1 que caiu em 31 (ou o do dia 3, em 30): já veio, no mês de antes. */
function veioAntes(f: FonteRenda, d: DadosDaRenda, data: string): boolean {
  if (Number(data.slice(8, 10)) > 6) return false;
  const antes = addMonths(data.slice(0, 7), -1);
  const { y, m } = parseISO(`${antes}-01`);
  const ultimo = daysInMonth(y, m);
  return d.incomes.some((i) => {
    if (i.month !== antes || i.auto || i.status === "Pendente" || !i.dia || !ehDaFonte(i.descricao, f)) return false;
    const n = daysBetween(isoDate(y, m, Math.min(ultimo, i.dia)), data);
    return n >= 1 && n <= 6;
  });
}

export interface QuedaPrevista {
  data: string;
  fonte: FonteRenda;
  /** o cauteloso desta vez (o do mês dividido pelos dias em que cai). Null: não dá para saber quanto */
  valor: number | null;
  /** sem dia certo: a data é o fim do mês */
  semDia?: true;
  /** ela disse que acha que vem, neste mês: não é a conta do que costuma cair */
  previsto?: true;
}

/** O nome de quando ela não disse de onde vem: é o mesmo que "recebi 500" recebe. Pode haver mais de um, em dias diferentes. */
export const SEM_NOME = "Recebimento";
/** Dos palpites sem nome do mês, os que ainda faltam cair: cada dinheiro que entrou sem nome é o de valor mais parecido. */
function semNomeQueFaltam(fontes: FonteRenda[], d: DadosDaRenda, mes: string): FonteRenda[] {
  const faltam = fontes.filter((f) => f.so && f.nome === SEM_NOME && f.previsto?.mes === mes);
  if (faltam.length) d.incomes.filter((i) => i.month === mes && !i.auto && ehDaFonte(i.descricao, { nome: SEM_NOME })).forEach((i, k) => {
    const longe = (f: FonteRenda) => Math.abs(f.previsto!.valor - (i.valorRecebido ?? i.ganhoManual ?? 0));
    const dele = faltam.filter((f) => (f.previsto!.ja ?? 0) <= k).sort((a, b) => longe(a) - longe(b) || (a.previsto!.dia ?? 32) - (b.previsto!.dia ?? 32))[0];
    if (dele) faltam.splice(faltam.indexOf(dele), 1);
  });
  return faltam;
}
/** Quando cada fonte deve cair num mês (AAAA-MM). Só o que ainda não caiu e não passou, no mês de hoje. */
export function quedasDoMes(fontes: FonteRenda[] | undefined, d: DadosDaRenda, mes: string, hoje: string): QuedaPrevista[] {
  const { y, m } = parseISO(`${mes}-01`);
  const ultimo = daysInMonth(y, m);
  const agora = mes === monthKeyOf(hoje);
  const out: QuedaPrevista[] = [], semNome = semNomeQueFaltam(fontes ?? [], d, mes);
  for (const f of fontes ?? []) {
    const p0 = f.previsto?.mes === mes ? f.previsto : null;
    if (!p0 && (f.so || (f.meses?.length && !f.meses.includes(m)))) continue;
    // "não vou receber a comissão este mês": neste, não conta
    if (f.pula?.includes(mes) || jaEhFixo(f, d, mes)) continue;
    // já está no mês com o próprio nome (recebido, ou a receber com valor): não conta de novo
    const noMes = d.incomes.filter((i) => i.month === mes && !i.auto && ehDaFonte(i.descricao, f));
    // "acho que esse mês vem uns 1.100": uma vez, com o valor dela, até cair
    if (p0 && (f.so && f.nome === SEM_NOME ? semNome.includes(f) : noMes.length <= (p0.ja ?? 0) && !noMes.some((i) => i.status === "Pendente"))) {
      const dia = p0.dia ?? f.dias.find((x) => !agora || x >= parseISO(hoje).d), data = isoDate(y, m, Math.min(ultimo, dia ?? ultimo));
      if (!agora || data >= hoje) out.push({ data, fonte: f, valor: p0.valor, previsto: true, ...(dia ? {} : { semDia: true as const }) });
      continue;
    }
    if (f.so) continue;
    const datas = f.semana != null
      ? Array.from({ length: ultimo }, (_, k) => isoDate(y, m, k + 1)).filter((dt) => weekday(dt) === f.semana)
      : f.dias.length ? f.dias.map((x) => isoDate(y, m, Math.min(ultimo, x))) : [isoDate(y, m, ultimo)];
    if (noMes.some((i) => i.status === "Pendente") || noMes.length >= datas.length) continue;
    const p = preverFonte(f, d, hoje);
    // a pessoa disse quanto vem de cada vez; o que o app viu é o total do mês
    const cada = !p ? null : p.vezes < 2 && f.de != null ? f.de : r2(p.cauteloso / (f.semana != null ? 4.35 : datas.length));
    for (const data of datas.slice(noMes.length)) {
      // passou até 5 dias e ninguém disse que caiu: ainda pode ter atrasado, mas não se conta com ele
      if (agora && data < hoje) continue;
      if (veioAntes(f, d, data)) continue;
      out.push({ data, fonte: f, valor: cada, ...(f.semana == null && !f.dias.length ? { semDia: true as const } : {}) });
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

/** Quanto contar das fontes num mês (cauteloso) e se há alguma de que não se sabe o valor. */
export function rendaDasFontes(fontes: FonteRenda[] | undefined, d: DadosDaRenda, mes: string, hoje: string): number {
  return r2(quedasDoMes(fontes, d, mes, hoje).reduce((a, q) => a + (q.valor ?? 0), 0));
}

/** A próxima vez que esta fonte deve cair (até 13 meses à frente). */
export function proximaQueda(f: FonteRenda, d: DadosDaRenda, hoje: string): QuedaPrevista | null {
  for (let k = 0; k <= 13; k++) {
    const q = quedasDoMes([f], d, addMonths(monthKeyOf(hoje), k), hoje).find((x) => x.data > hoje || (x.data === hoje && k === 0));
    if (q) return q;
  }
  return null;
}

// ───────── em palavras ─────────

const DIAS_SEMANA = ["todo domingo", "toda segunda", "toda terça", "toda quarta", "toda quinta", "toda sexta", "todo sábado"];
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0] ?? "");

/** "dia 20", "dias 5 e 20", "toda sexta", "em abril e outubro". */
export function quandoCai(f: Pick<FonteRenda, "dias" | "semana" | "meses">): string {
  const dia = f.semana != null ? DIAS_SEMANA[f.semana] : f.dias.length ? `dia${f.dias.length > 1 ? "s" : ""} ${lista(f.dias.map(String))}` : "";
  const meses = f.meses?.length && f.meses.length < 12 ? `em ${lista(f.meses.map((m) => monthName(`2026-${String(m).padStart(2, "0")}`).toLowerCase()))}` : "";
  return [dia, meses].filter(Boolean).join(" ") || "sem dia certo";
}
/** "de R$ 800,00 a R$ 1.500,00", "uns R$ 400,00". */
export function quantoVem(p: Pick<PrevisaoFonte, "menor" | "maior" | "provavel"> | null): string {
  if (!p) return "o valor varia";
  return p.maior - p.menor > Math.max(5, p.maior * 0.05) ? `de ${money(p.menor)} a ${money(p.maior)}` : `uns ${money(p.provavel)}`;
}
/** O que vem de cada vez: a previsão é do mês, e quem recebe toda sexta quer ver o valor da sexta. */
export function quantoVemCadaVez(f: Pick<FonteRenda, "semana" | "dias">, p: PrevisaoFonte | null): string {
  const n = vezesPorMes(f);
  if (n === 1 || !p) return quantoVem(p);
  return `${quantoVem({ menor: r2(p.menor / n), maior: r2(p.maior / n), provavel: r2(p.provavel / n) })} ${f.semana != null ? "por semana" : "cada vez"}`;
}
export const linhaDaFonte = (f: FonteRenda, d: DadosDaRenda, hoje: string): string =>
  f.so && f.previsto ? `*${f.nome}*: ${f.previsto.dia && isoDate(Number(f.previsto.mes.slice(0, 4)), Number(f.previsto.mes.slice(5, 7)), f.previsto.dia) < hoje ? "devia entrar" : "deve entrar"} ${quandoDeve(f.previsto)}, uns ${money(f.previsto.valor)}` : `*${f.nome}*: ${quandoCai(f)}, ${quantoVemCadaVez(f, preverFonte(f, d, hoje))}`;
/** "dia 22 de dezembro", "em dezembro". */
export const quandoDeve = (p: { mes: string; dia?: number | null }): string => `${p.dia ? `dia ${Math.min(p.dia, daysInMonth(Number(p.mes.slice(0, 4)), Number(p.mes.slice(5, 7))))} de` : "em"} ${monthName(p.mes).toLowerCase()}`;

/** Para quem lê os documentos: as fontes numa linha cada, sem marcação. */
export function fontesParaLeitura(fontes: FonteRenda[] | undefined, sobre: string[] | undefined): string {
  const l = (fontes ?? []).map((f) => `${f.nome}${f.tambem?.length ? `, no banco como ${f.tambem.join(" ou ")}` : ""} (${quandoCai(f)}${f.de != null ? `, ${f.de === f.ate ? "uns" : "de"} ${f.de}${f.ate != null && f.ate !== f.de ? ` a ${f.ate}` : ""}` : ", valor que muda"})`);
  return [
    l.length ? `Como esta pessoa contou que recebe: ${l.join("; ")}. Uma entrada que combina com uma dessas fontes (pelo nome, pelo dia ou pelo valor) leva EXATAMENTE o nome da fonte, em todos os meses.` : "",
    sobre?.length ? `O que ela contou sobre as contas dela: ${sobre.join("; ")}.` : "",
  ].filter(Boolean).join(" ").slice(0, 1600);
}

/** O nome da fonte para uma entrada do extrato ("PIX RECEB PLR EMPRESA X" → "Participação"). Null: não é de nenhuma. */
export const nomePelaFonte = (nome: string, fontes: FonteRenda[] | undefined): string | null => acharFonte(fontes, nome)?.nome ?? null;

// ───────── o que o extrato mostra e a pessoa ainda não contou ─────────

export interface FonteAchada { nome: string; dia: number; menor: number; maior: number; meses: number }
/** Dinheiro do mesmo nome que cai quase todo mês, perto do mesmo dia e com valor que muda: vale perguntar o que é. */
export function fontesNoExtrato(h: HistoricoGuardado | undefined, fontes: FonteRenda[] | undefined, jaFixos: string[], hoje: string): FonteAchada[] {
  const limite = addMonths(monthKeyOf(hoje), -7);
  const porNome = new Map<string, { nome: string; dias: number[]; meses: Map<string, number> }>();
  const meses = new Set<string>();
  for (const l of lancamentosDoHistorico(h)) {
    const mes = l.data.slice(0, 7);
    if (mes < limite) continue;
    meses.add(mes);
    if (!l.entrada || l.tipo !== "ganho" || acharFonte(fontes, l.nome) || jaFixos.some((n) => mesmaFonte(l.nome, n))) continue;
    const g = porNome.get(fold(l.nome)) ?? { nome: l.nome, dias: [] as number[], meses: new Map<string, number>() };
    g.dias.push(Number(l.data.slice(8, 10)));
    g.meses.set(mes, r2((g.meses.get(mes) ?? 0) + l.valor));
    porNome.set(fold(l.nome), g);
  }
  if (meses.size < 4) return [];
  return [...porNome.values()]
    .filter((g) => g.meses.size >= Math.max(3, Math.ceil(meses.size * 0.6)) && g.dias.length <= g.meses.size * 2)
    .map((g) => {
      const vs = [...g.meses.values()];
      const dia = Math.round(mediana(g.dias));
      return { nome: g.nome, dia, menor: Math.min(...vs), maior: Math.max(...vs), meses: g.meses.size, perto: g.dias.filter((x) => Math.abs(x - dia) <= 5).length / g.dias.length };
    })
    .filter((g) => g.perto >= 0.6 && g.maior > g.menor * 1.05)
    .sort((a, b) => b.maior - a.maior)
    .slice(0, 3)
    .map(({ perto: _p, ...g }) => g);
}

/**
 * Depois de ler vários meses: como veio cada dinheiro que a pessoa contou ("caiu em 11 de 12 meses, de X a Y") e o que se
 * repete com valor que muda e ela ainda não explicou, com o jeito de contar.
 */
export function linhasDasFontes(d: DadosDaRenda & { fontes?: FonteRenda[] }, jaFixos: string[], hoje: string): string {
  const meses = new Set(lancamentosDoHistorico(d.historico).map((l) => l.data.slice(0, 7)));
  const total = meses.size;
  const vieram = (d.fontes ?? []).flatMap((f) => {
    const vs = [...quantoCaiu(f, { ...d, incomes: [] })].filter(([m]) => meses.has(m)).map(([, v]) => v);
    if (!vs.length) return [];
    const [a, b] = [Math.min(...vs), Math.max(...vs)];
    const quando = vs.length === total ? "todos os meses" : `${vs.length} de ${total} meses`;
    return [`• *${f.nome}*: caiu em ${quando}, ${b > a * 1.02 ? `de ${money(a)} a ${money(b)}` : `sempre perto de ${money(b)}`}`];
  });
  const novas = fontesNoExtrato(d.historico, d.fontes, jaFixos, hoje);
  return [
    vieram.length ? `Do que você me contou:\n${vieram.join("\n")}` : "",
    novas.length
      ? `Isto cai quase todo mês, com valor que muda:\n${novas.map((x) => `• *${x.nome}*: perto do dia ${x.dia}, de ${money(x.menor)} a ${money(x.maior)}`).join("\n")}\nMe conta o que é? Por exemplo: *${novas[0].nome} é a comissão*.`
      : "",
  ].filter(Boolean).join("\n\n");
}
