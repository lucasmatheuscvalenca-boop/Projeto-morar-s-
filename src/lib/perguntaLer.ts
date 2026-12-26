// O leitor da pergunta livre: "quanto gastei com Uber desde outubro?", "quantas vezes pedi iFood esse ano?",
// "se eu cortar metade do iFood, quanto economizo?". Aqui só se entende a pergunta (vira um pedido de conta);
// quem faz a conta é o perguntaLivre.ts, com o que está anotado. Só responde quando entendeu tudo: na dúvida devolve
// null, e a pergunta segue o caminho de sempre.
import { fold } from "./text";
import { addDays, addMonths, daysInMonth, easter, isoDate, monthFirst, monthKeyOf, monthLast, monthName, parseISO } from "./dates";

export const MEDIDAS = ["total", "vezes", "media", "ultima", "maiores", "dias", "dia_maior", "lugares", "categorias", "meses", "comparar", "cortar"] as const;
export type Medida = (typeof MEDIDAS)[number];
export const FONTES = ["gastos", "ganhos", "guardado"] as const;
export type Fonte = (typeof FONTES)[number];
export interface Periodo {
  de: string;
  ate: string;
  /** como a pessoa disse: "desde outubro", "neste ano", "no Natal" */
  rotulo: string;
}

/** O pedido de conta: o que somar, de quando a quando. */
export interface PlanoPergunta {
  fonte: Fonte;
  medida: Medida;
  /** com o quê: categoria, lugar, pessoa ou forma de pagar (vazio = tudo) */
  filtro?: string;
  /** a segunda coisa da comparação ("uber ou ifood?") */
  filtroB?: string;
  /** sem período, cada pergunta usa o dela (e diz qual) */
  periodo?: Periodo;
  /** o que não conta ("mercado, sem o Atacadão") */
  menos?: string;
  /** o segundo período da comparação */
  periodoB?: Periodo;
  /** média de quê */
  por?: "mes" | "semana" | "dia" | "vez";
  /** quantos, nos maiores e nos lugares */
  n?: number;
  /** cortar: a parte cortada, de 0 a 1 (sem isso, tudo) */
  parte?: number;
  /** só sábados e domingos */
  fimDeSemana?: true;
}

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES = `(${MESES.join("|")})`;
const ANO = `(?:\\s+(?:de |do )?(20\\d\\d|ano passado))?`;
const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
const NUMERO = `(\\d{1,2}|${Object.keys(NUM).join("|")})`;
const numero = (s: string) => NUM[s] ?? Number(s);

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const chave = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/** "outubro": o último outubro que já começou (ou o do ano dito). */
function mesDito(nome: string, ano: string | undefined, today: string, ateMes?: string): string {
  const t = parseISO(today);
  const n = MESES.indexOf(nome) + 1;
  if (ano) return chave(ano === "ano passado" ? t.y - 1 : Number(ano), n);
  const lim = ateMes ?? monthKeyOf(today);
  const [ly, lm] = lim.split("-").map(Number);
  return chave(n > lm ? ly - 1 : ly, n);
}
const nomeDo = (k: string, today: string) => `${monthName(k).toLowerCase()}${k.slice(0, 4) === today.slice(0, 4) || k > addMonths(monthKeyOf(today), -11) ? "" : ` de ${k.slice(0, 4)}`}`;
const min = (a: string, b: string) => (a < b ? a : b);

interface Lido extends Periodo {
  /** período que só a pergunta livre entende (mais de um mês, um ano, um pedaço do mês) */
  forte: boolean;
  resto: string;
}

/** Acha o período da pergunta e tira ele do texto. */
function lerPeriodo(t: string, today: string): Lido | "impossivel" | null {
  const hoje = parseISO(today);
  const mesHoje = monthKeyOf(today);
  const tira = (m: RegExpMatchArray) => `${t.slice(0, m.index)} ${t.slice(m.index! + m[0].length)}`.replace(/\s+/g, " ").trim();
  const ok = (m: RegExpMatchArray, de: string, ate: string, rotulo: string, forte = true): Lido | "impossivel" =>
    de > today || de > ate ? "impossivel" : { de, ate: min(ate, today), rotulo, forte, resto: tira(m) };
  let m: RegExpMatchArray | null;
  // "desde sexta", "desde ontem", "desde o Natal"
  if ((m = t.match(/\b(?:desde|a partir de|a partir do|a partir da) (?:o |a )?(anteontem|ontem|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?(?: passad[oa])?\b/))) {
    const nome = m[1];
    const NOMES = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
    const volta = nome === "ontem" ? 1 : nome === "anteontem" ? 2 : (new Date(`${today}T12:00:00Z`).getUTCDay() - NOMES.indexOf(nome) + 7) % 7 || 7;
    const de = addDays(today, -volta);
    return ok(m, de, today, `desde ${nome === "terca" ? "terça" : nome === "sabado" ? "sábado" : nome} (${dm(de)})`);
  }
  if ((m = t.match(/\bdesde (?:o |a )?(natal|ano novo|reveillon|carnaval|pascoa)\b/))) {
    const dataDe = (y: number) => (m![1] === "natal" ? `${y}-12-25` : m![1] === "carnaval" ? addDays(easter(y), -47) : m![1] === "pascoa" ? easter(y) : `${y}-01-01`);
    const de = dataDe(hoje.y) > today ? dataDe(hoje.y - 1) : dataDe(hoje.y);
    const nome: Record<string, string> = { natal: "o Natal", carnaval: "o Carnaval", pascoa: "a Páscoa" };
    return ok(m, de, today, `desde ${nome[m[1]] ?? "o ano novo"} (${dm(de)})`);
  }
  // "no Natal", "no Carnaval", "na Páscoa": o último que já passou
  if ((m = t.match(/\b(?:(?:n?o|n?a|do|da|durante o|durante a) )?(?:feriado (?:de |do |da )?)?(natal|reveillon|virada do ano|virada de ano|ano novo|carnaval|pascoa|semana santa)(?: (?:passad[oa]|de (20\d\d)|do ano passado))?\b/))) {
    const y0 = m[2] ? Number(m[2]) : /ano passado/.test(m[0]) ? hoje.y - 1 : hoje.y;
    const datas = (y: number): [string, string] =>
      m![1] === "natal" ? [`${y}-12-24`, `${y}-12-25`]
      : /reveillon|virada|ano novo/.test(m![1]) ? [`${y - 1}-12-31`, `${y}-01-01`]
      : m![1] === "carnaval" ? [addDays(easter(y), -50), addDays(easter(y), -47)]
      : [addDays(easter(y), -2), easter(y)];
    const y = datas(y0)[0] > today && !m[2] ? y0 - 1 : y0;
    const [de, ate] = datas(y);
    const nome: Record<string, string> = { natal: "no Natal", carnaval: "no Carnaval", pascoa: "na Páscoa", "semana santa": "na Semana Santa" };
    return ok(m, de, ate, `${nome[m[1]] ?? "na virada do ano"}${y === hoje.y || !nome[m[1]] ? "" : ` de ${y}`} (${dm(de)} a ${dm(ate)})`);
  }
  // "entre 5 e 12 de novembro", "do dia 5 ao dia 12", "de 05/11 a 12/11"
  m = t.match(new RegExp(`\\b(entre|de|do|dos|desde)\\s+(?:os |o )?(dias? )?(\\d{1,2})(?:\\/(\\d{1,2})| de ${MES})?\\s+(?:e|a|ao|ate)\\s+(?:o )?(dia )?(\\d{1,2})(?:\\/(\\d{1,2})| de ${MES}| (do mes passado))?\\b(?! ?(?:reais|real|conto|vezes|meses|dias|%))`));
  if (m) {
    const [, abre, dias, d1, mm1, nm1, dias2, d2, mm2, nm2, passado] = m;
    const temMes = Boolean(mm1 || nm1 || mm2 || nm2 || passado);
    if (temMes || dias || dias2 || abre === "entre") {
      const a = Number(d1);
      const b = Number(d2);
      const doTexto = (mm?: string, nm?: string, ate?: string) => (nm ? mesDito(nm, undefined, today, ate) : mm && Number(mm) >= 1 && Number(mm) <= 12 ? mesDito(MESES[Number(mm) - 1], undefined, today, ate) : null);
      const k2 = passado ? addMonths(mesHoje, -1) : (doTexto(mm2, nm2) ?? doTexto(mm1, nm1) ?? (a <= hoje.d ? mesHoje : addMonths(mesHoje, -1)));
      const k1 = doTexto(mm1, nm1, k2) ?? k2;
      const dia = (k: string, d: number) => {
        const [y, mo] = k.split("-").map(Number);
        return isoDate(y, mo, Math.min(Math.max(1, d), daysInMonth(y, mo)));
      };
      if (a >= 1 && a <= 31 && b >= 1 && b <= 31) return ok(m, dia(k1, a), dia(k2, b), `de ${dm(dia(k1, a))} a ${dm(dia(k2, b))}`);
    }
  }
  // "desde 5 de outubro", "desde o dia 10", "desde 05/10"
  m = t.match(new RegExp(`\\b(?:desde|a partir de|a partir do)\\s+(?:o |do )?(?:dia )?(\\d{1,2})(?:\\/(\\d{1,2})| de ${MES})?\\b(?! ?(?:reais|real|conto|vezes|meses|dias))`));
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) {
    const d = Number(m[1]);
    const nome = m[3] ?? (m[2] && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? MESES[Number(m[2]) - 1] : undefined);
    const k = nome ? mesDito(nome, undefined, today) : d <= hoje.d ? mesHoje : addMonths(mesHoje, -1);
    const [y, mo] = k.split("-").map(Number);
    const de = isoDate(y, mo, Math.min(d, daysInMonth(y, mo)));
    return ok(m, de, today, `desde ${dm(de)}`);
  }
  // "desde o começo do ano", "desde o mês passado", "desde que comecei"
  if ((m = t.match(/\b(?:desde|a partir de|a partir do) (?:o )?(?:comeco|inicio) (?:do |de |desse |deste )?ano\b/))) return ok(m, `${hoje.y}-01-01`, today, "neste ano");
  if ((m = t.match(/\bdesde (?:o )?mes passado\b/))) return ok(m, monthFirst(addMonths(mesHoje, -1)), today, "desde o mês passado");
  if ((m = t.match(/\bdesde (?:a )?semana passada\b/))) return ok(m, addDays(today, -13), today, "nas duas últimas semanas");
  if ((m = t.match(/\bdesde (?:o )?ano passado\b/))) return ok(m, `${hoje.y - 1}-01-01`, today, "desde o ano passado");
  if ((m = t.match(/\bdesde (?:que (?:eu )?(?:comecei|entrei|uso|instalei|baixei)(?: (?:aqui|a usar|o app|no app|a anotar))*|sempre|o (?:comeco|inicio))\b/))) return ok(m, "2000-01-01", today, "desde o começo");
  // "de outubro a dezembro", "entre setembro e novembro", "de outubro até agora", "desde outubro", "de outubro pra cá"
  if ((m = t.match(new RegExp(`\\b(?:de|do|desde|entre)\\s+(?:o mes de )?${MES}${ANO}\\s+(?:a|ate|ao|e)\\s+(?:o mes de )?${MES}${ANO}\\b`)))) {
    const k2 = mesDito(m[3], m[4], today);
    const k1 = mesDito(m[1], m[2] ?? (m[4] && MESES.indexOf(m[1]) <= MESES.indexOf(m[3]) ? m[4] : undefined), today, k2);
    return ok(m, monthFirst(k1), monthLast(k2), `de ${nomeDo(k1, today)} a ${nomeDo(k2, today)}`);
  }
  if ((m = t.match(new RegExp(`\\b(?:desde|a partir de)\\s+(?:o (?:mes|comeco|inicio) (?:de )?)?${MES}${ANO}(?:\\s+(?:ate (?:agora|hoje|aqui)|pra ca|para ca))?\\b`))) || (m = t.match(new RegExp(`\\bde\\s+${MES}${ANO}\\s+(?:ate (?:agora|hoje|aqui)|pra ca|para ca)\\b`)))) {
    const k = mesDito(m[1], m[2], today);
    return ok(m, monthFirst(k), today, `desde ${nomeDo(k, today)}`);
  }
  // "em outubro, novembro e dezembro" (seguidos; as vírgulas já saíram)
  if ((m = t.match(new RegExp(`\\b(?:em|de|no mes de)\\s+(${MESES.join("|")})(?:\\s+(?:e\\s+)?(?:em |de )?(?:${MESES.join("|")})){2,}\\b`)))) {
    const ks = [...m[0].matchAll(new RegExp(MESES.join("|"), "g"))].map((x) => x[0]);
    let k2 = mesDito(ks[ks.length - 1], undefined, today);
    const chaves = [k2];
    for (const nome of ks.slice(0, -1).reverse()) chaves.unshift((k2 = mesDito(nome, undefined, today, k2)));
    if (chaves.some((k, n) => n > 0 && addMonths(chaves[n - 1], 1) !== k)) return "impossivel";
    return ok(m, monthFirst(chaves[0]), monthLast(chaves[chaves.length - 1]), `de ${nomeDo(chaves[0], today)} a ${nomeDo(chaves[chaves.length - 1], today)}`);
  }
  // "em outubro e novembro" (seguidos)
  if ((m = t.match(new RegExp(`\\b(?:em|de|no mes de)\\s+${MES}\\s+e\\s+(?:em |de )?${MES}\\b`)))) {
    const k2 = mesDito(m[2], undefined, today);
    const k1 = mesDito(m[1], undefined, today, k2);
    if (addMonths(k1, 1) !== k2) return "impossivel";
    return ok(m, monthFirst(k1), monthLast(k2), `em ${nomeDo(k1, today)} e ${nomeDo(k2, today)}`);
  }
  // o ano
  if (!new RegExp(`\\b${MES} (?:de |do )?ano passado\\b`).test(t) && (m = t.match(/\b(?:(?:em|de|no|do) )?(?:o )?ano passado\b/))) return ok(m, `${hoje.y - 1}-01-01`, `${hoje.y - 1}-12-31`, `em ${hoje.y - 1}`);
  if ((m = t.match(/\b(?:esse|este|nesse|neste|desse|deste|no|do) ano(?! passado)(?: (?:todo|inteiro))?\b/))) return ok(m, `${hoje.y}-01-01`, today, "neste ano");
  if (!new RegExp(`\\b${MES} (?:de|do) 20\\d\\d\\b`).test(t) && (m = t.match(/\b(?:em|de|no ano de|ano de) (20\d\d)\b/))) {
    const y = m[1];
    return ok(m, `${y}-01-01`, `${y}-12-31`, Number(y) === hoje.y ? "neste ano" : `em ${y}`);
  }
  // "nos últimos 3 meses", "no último trimestre"
  if ((m = t.match(new RegExp(`\\b(?:(?:nos|dos|esses|nesses|os) )?ultimos ${NUMERO} (meses|anos)\\b`)))) {
    const n = Math.min(120, numero(m[1]) * (m[2] === "anos" ? 12 : 1));
    if (n >= 1) return ok(m, monthFirst(addMonths(mesHoje, -(n - 1))), today, `nos últimos ${m[2] === "anos" ? `${numero(m[1])} anos` : `${n} meses`}`);
  }
  if ((m = t.match(/\b(?:(?:no|do|nesse|neste) )?(?:ultimo )?(trimestre|semestre)\b/))) {
    const n = m[1] === "trimestre" ? 3 : 6;
    return ok(m, monthFirst(addMonths(mesHoje, -(n - 1))), today, `nos últimos ${n} meses`);
  }
  if ((m = t.match(new RegExp(`\\b(?:(?:nos|dos|nas|das|esses|essas|nesses|nessas|os|as) )?ultim[oa]s ${NUMERO} (dias|semanas)\\b`)))) {
    const n = Math.min(400, numero(m[1]) * (m[2] === "semanas" ? 7 : 1));
    if (n >= 1) return ok(m, addDays(today, -(n - 1)), today, m[2] === "semanas" ? `nas últimas ${numero(m[1])} semanas` : `nos últimos ${n} dias`);
  }
  // "no fim de semana" (um só): o último sábado e domingo; "nos fins de semana" é outra pergunta
  if ((m = t.match(UM_FDS))) {
    const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
    const sab = addDays(today, -((dow + 1) % 7) - (/passad/.test(m[0]) && (dow === 6 || dow === 0) ? 7 : 0));
    return ok(m, sab, addDays(sab, 1), `no fim de semana (${dm(sab)} e ${dm(addDays(sab, 1))})`);
  }
  // um mês, uma semana, um dia: só ajudam quando a pergunta já é das livres
  if ((m = t.match(/\b(?:(?:no|do|o) )?(?:mes passado|ultimo mes|mes anterior)\b/))) {
    const k = addMonths(mesHoje, -1);
    return ok(m, monthFirst(k), monthLast(k), `em ${nomeDo(k, today)}`, false);
  }
  if ((m = t.match(/\b(?:esse|este|nesse|neste|desse|deste|no|do) mes\b/))) return ok(m, monthFirst(mesHoje), today, "neste mês", false);
  if ((m = t.match(/\b(?:(?:na|da|a) )?semana passada\b/))) return ok(m, addDays(today, -13), addDays(today, -7), "na semana passada", false);
  if ((m = t.match(/\b(?:essa|esta|nessa|nesta|dessa|desta|na) semana\b/))) return ok(m, addDays(today, -6), today, "nos últimos 7 dias", false);
  if ((m = t.match(new RegExp(`\\b(?:(?:em|de|no mes de) )?${MES}${ANO}\\b`)))) {
    const k = mesDito(m[1], m[2], today);
    return ok(m, monthFirst(k), monthLast(k), `em ${nomeDo(k, today)}`, Boolean(m[2]));
  }
  if ((m = t.match(/\bhoje\b/))) return ok(m, today, today, "hoje", false);
  if ((m = t.match(/\bontem\b/))) return ok(m, addDays(today, -1), addDays(today, -1), "ontem", false);
  return null;
}

/** "em outubro ou novembro?", "esse mês ou no passado?": os dois períodos. */
function doisPeriodos(t: string, today: string): { a: Periodo; b: Periodo; resto: string } | null {
  const mesHoje = monthKeyOf(today);
  const doMes = (k: string, rotulo?: string): Periodo => ({ de: monthFirst(k), ate: min(monthLast(k), today), rotulo: rotulo ?? `em ${nomeDo(k, today)}` });
  const corta = (m: RegExpMatchArray) => `${t.slice(0, m.index)} ${t.slice(m.index! + m[0].length)}`.replace(/\s+/g, " ").trim();
  let m = t.match(new RegExp(`\\b(?:(?:em|de|no mes de) )?${MES}\\s+(?:ou|que|do que|x|contra|vs)\\s+(?:em |de |no mes de )?${MES}\\b`));
  if (m) return { a: doMes(mesDito(m[1], undefined, today)), b: doMes(mesDito(m[2], undefined, today)), resto: corta(m) };
  m = t.match(/\b(?:esse|este|nesse|neste|no) mes\s+(?:ou|que|do que)\s+(?:no |o )?(?:mes )?passado\b/) ?? t.match(/\b(?:no |o )?mes passado\s+(?:ou|que|do que)\s+(?:nesse|neste|esse|este)(?: mes)?\b/);
  if (m) return { a: doMes(mesHoje, "neste mês"), b: doMes(addMonths(mesHoje, -1)), resto: corta(m) };
  m = t.match(/\b(?:esse|este|nesse|neste) ano\s+(?:ou|que|do que)\s+(?:no |o )?(?:ano )?passado\b/);
  if (m) {
    const y = Number(today.slice(0, 4));
    return { a: { de: `${y}-01-01`, ate: today, rotulo: "neste ano" }, b: { de: `${y - 1}-01-01`, ate: `${y - 1}-12-31`, rotulo: `em ${y - 1}` }, resto: corta(m) };
  }
  return null;
}

const GASTEI = "gast(?:ei|o|os|amos|ando|ou)|pag(?:uei|amos|ando)|compr(?:ei|amos)|saiu|sairam|custou|custaram|ped(?:i|imos|iu)|fui|fomos|us(?:ei|amos)|andei|andamos|peguei|pegamos|tomei|torr(?:ei|amos)|deu(?= (?:de|o|a|com) )";
const RECEBI = "receb(?:i|emos)|ganh(?:ei|amos)|entrou|entraram|caiu|cairam|fatur(?:ei|amos)|me pag(?:ou|aram)";
const GUARDEI = "guard(?:ei|amos)|poup(?:ei|amos)";
/** Fala do que vem ou do que pode: não é conta do que já foi. */
const FUTURO = /\b(vou|vai|vamos|irei|posso|pode|podemos|consigo|da pra|da para|falta|faltam|sobra|sobrou|resta|devo|preciso|precisa|tenho|tem que|planejo|pretendo|proxim[oa]s?|que vem)\b/;
const ABRE = /^(?:(?:e|ai|entao|oi|ola|opa|mas|agora|me (?:diz|diga|fala|fale|mostra|conta|responde)|sabe(?: me dizer)?|consegue (?:ver|dizer|me dizer)|queria saber|quero saber|voce sabe|pode me dizer|por favor|bom dia|boa tarde|boa noite)[ ,:!]+)*(quanto|quantos|quantas|qual|quais|quando|onde|em que|em qual|em quais|no que|com o que|com que|de quem|quem|que|(?:eu )?gast(?:o|ei) mais|faz quanto|ha quanto|se eu|ja gastei quanto|media|meu gasto medio)\b/;

/** Palavras da pergunta que não são o nome do gasto. */
const SOLTAS = new Set(
  ("quanto quantos quantas qual quais quando onde quem que se eu ja nos a o as os ao aos um uma uns umas de do da dos das em no na nos nas com pra pro para por pelo pela e foi foram era deu dei tudo total geral todo toda ate agora aqui la ai dinheiro valor mais menos muito vez vezes ultima ultimo minha meu minhas meus gente isso com mesmo ne so apenas somente " +
    "diz diga fala fale mostra conta responde sabe dizer saber quero queria consegue ver oi ola opa entao mas voce pode me favor " +
    "gastei gasto gastos gastamos gastando gastou paguei pagamos pagando comprei compramos saiu sairam custou custaram pedi pedimos pediu fui fomos usei usamos andei andamos peguei pegamos tomei pagou pagaram torrei torramos recebi recebemos ganhei ganhamos entrou entraram caiu cairam faturei faturamos guardei guardamos poupei poupamos").split(" "),
);
/** Se sobrou uma dessas no nome, a pergunta tem uma condição que este leitor não sabe: não arrisca. */
const DUVIDA = /\b(sem|tirando|fora|exceto|menos|mais|que|quando|entre|desde|ate|antes|depois|ou|nao|natal|reveillon|ano novo|carnaval|pascoa|feriad\w*|trimestre|semestre|quinzena|metade|dobro|acima|abaixo|primeir\w+|segund\w+|cada|todos?|todas?|durante|sozinh\w+|junto|juntos|somando|porque|por que|dias?|semanas?|mes|meses|anos?|ontem|hoje|manha|madrugada|domingos?|sabados?|\d+)\b/;

/** Tira as palavras da pergunta das pontas; o que sobra no meio é o nome ("com o uber" → "uber"). null = não dá para confiar. */
function nomeDoGasto(s: string): string | null {
  const ps = s.replace(/[^a-z0-9&'. -]+/g, " ").split(/\s+/).map((p) => p.replace(/^[.'-]+|[.'-]+$/g, "")).filter(Boolean);
  while (ps.length && SOLTAS.has(ps[0])) ps.shift();
  while (ps.length && SOLTAS.has(ps[ps.length - 1])) ps.pop();
  const nome = ps.join(" ");
  if (!nome) return "";
  if (ps.length > 5 || DUVIDA.test(nome)) return null;
  // um verbo no meio: não era só o nome
  if (new RegExp(`\\b(${GASTEI}|${RECEBI}|${GUARDEI})\\b`).test(nome)) return null;
  return nome;
}

const UM_FDS = /\b(?:no|nesse|neste|esse|este|no ultimo|do) (?:ultimo )?(?:fim|final) de semana(?: passado)?\b/;
const FDS = /\b(?:(?:n?os|n?o|de|em|aos|so) )*(?:fim|fins|final|finais) de semana\b|\b(?:aos |nos )?sabados? e domingos?\b/;

/** A pergunta livre que dá para responder sem gastar com o Claude. `f` já vem sem acento e em minúsculas. */
export function lerPerguntaLivre(f: string, today: string): PlanoPergunta | null {
  const t = f.replace(/[?!]+/g, " ").replace(/[.,;:]+(?=\s|$)/g, " ").replace(/r\$/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:oi|ola|opa|bom dia|boa tarde|boa noite|e ai|por favor)\b[ ,!]*)+/, "");
  if (!t || t.length > 160) return null;
  const cortar = lerCortar(t);
  if (cortar) return cortar;
  // "gastei mais que mês passado?": os dois meses lado a lado é outra resposta (ver lerPergunta)
  if (/^(?:eu |ja )*(?:gastei|to gastando|estou gastando) (?:mais|menos) (?:do )?(?:que|q) (?:o |no )?mes passado$/.test(t)) return null;
  if (!ABRE.test(t) && !new RegExp(`\\b(?:quanto|quantas vezes) (?:eu |ja |que |foi que |a gente )*(?:${GASTEI}|${RECEBI}|${GUARDEI})\\b`).test(t)) return null;
  const temGanho = new RegExp(`\\b(${RECEBI})\\b`).test(t);
  const temGasto = new RegExp(`\\b(${GASTEI})\\b`).test(t);
  const temGuardado = new RegExp(`\\b(${GUARDEI})\\b`).test(t);
  if (Number(temGanho) + Number(temGasto) + Number(temGuardado) !== 1 || FUTURO.test(t)) return null;
  const fonte: Fonte = temGanho ? "ganhos" : temGuardado ? "guardado" : "gastos";

  // comparar: dois meses ("em outubro ou novembro?") ou duas coisas ("mais com uber ou com ifood?")
  if (/\b(mais|menos)\b/.test(t)) {
    const dois = doisPeriodos(t, today);
    if (dois) {
      const nome = nomeDoGasto(dois.resto);
      return nome == null || fonte === "guardado" ? null : { fonte, medida: "comparar", ...(nome ? { filtro: nome } : {}), periodo: dois.a, periodoB: dois.b };
    }
    const p = lerPeriodo(t, today);
    if (p === "impossivel") return null;
    const duas = (p ? p.resto : t).match(new RegExp(`\\b(?:${GASTEI}|${RECEBI})\\s+(?:mais\\s+)?(?:dinheiro )?(?:com|em|no|na|de|do|da)\\s+(?:o |a )?(.+?)\\s+(?:ou|do que|que)\\s+(?:com |em |no |na |de |do |da )?(?:o |a )?(.+)$`));
    if (duas) {
      const a = nomeDoGasto(duas[1]);
      const b = nomeDoGasto(duas[2]);
      return a && b && fonte !== "guardado" ? { fonte, medida: "comparar", filtro: a, filtroB: b, ...(p ? { periodo: { de: p.de, ate: p.ate, rotulo: p.rotulo } } : {}) } : null;
    }
  }

  // "quanto gastei no fim de semana?": o último; com média, "todo" ou outro período, todos os fins de semana
  const umFds = UM_FDS.test(t) && !/\b(media|costumo|sempre|mes|ano|desde|semanas|quantas vezes)\b/.test(t.replace(UM_FDS, " ")) && !new RegExp(`\\b${MES}\\b`).test(t);
  const fds = !umFds && FDS.test(t);
  let s = fds ? t.replace(FDS, " ").replace(/\s+/g, " ").trim() : t;
  // a pergunta sobre um dia, um lugar, um mês ou uma categoria: a palavra sai antes de procurar o período e o nome
  let medida = "total" as Medida;
  let por: PlanoPergunta["por"];
  let n: number | undefined;
  const pega = (re: RegExp, m: Medida) => {
    if (medida !== "total" || !re.test(s)) return;
    medida = m;
    s = s.replace(re, " ").replace(/\s+/g, " ").trim();
  };
  pega(/\bquantas vezes\b/, "vezes");
  // "quantos uber eu peguei esse mês?"
  if (fonte === "gastos" && /^quant[oa]s (?!reais\b|gastos?\b|contas?\b|dias?\b|mes(?:es)?\b)[a-z]/.test(s)) pega(/^quant[oa]s\b/, "vezes");
  if (fonte === "ganhos") pega(/^(?:de )?quem\b/, "lugares");
  pega(/\b(?:quando foi |qual foi |ha quanto tempo (?:foi )?|faz quanto tempo (?:foi )?)?(?:a )?(?:minha )?ultima (?:vez|compra|ida)\b(?: que)?|\b(?:faz|ha) quanto tempo\b(?: que)?(?: eu)?(?: nao)?|^quando (?:foi que |eu )*(?=(?:gastei|paguei|comprei|pedi|fui|recebi)\b)/, "ultima");
  pega(/\b(?:em |n?o )?(?:que|qual) dias? da semana\b(?: que)?|\bquais dias da semana\b/, "dias");
  pega(/\b(?:em |n?o )?(?:que|qual)(?: foi)?(?: o)? dia(?: do mes)?\b(?: (?:em )?que)?(?= (?:eu |a gente )?(?:mais |gast))/, "dia_maior");
  pega(/\b(?:em |no )?(?:que|quais|qual)(?: foi| foram| os| o| sao| e)* (?:lugar|lugares|loja|lojas|estabelecimentos?)\b(?: (?:em |onde )?(?:que )?)?/, "lugares");
  pega(/\b(?:em |com |no )?(?:que|quais|qual)(?: foi| foram| as| a| sao| e)* categorias?\b(?: que)?/, "categorias");
  pega(/\b(?:em |no )?(?:que|quais|qual)(?: foi| foram| os| o| sao| e)* (?:mes|meses)\b(?: (?:em )?que)?/, "meses");
  const mm = s.match(/\b(?:os |as |meus |minhas )?(\d{1,2} )?(?:maiores|maior) (?:gastos?|compras?|despesas?)\b/);
  if (medida === "total" && mm) {
    medida = "maiores";
    n = mm[1] ? Math.min(10, Math.max(1, Number(mm[1]))) : /maior /.test(mm[0]) ? 1 : 5;
    s = s.replace(mm[0], " ").replace(/\s+/g, " ").trim();
  }
  const media = s.match(/\b(?:em media|na media|a media|media|gasto medio)\b/);
  const cada = s.match(/\b(?:por|a cada|cada|ao|de cada) (mes|semana|dia|vez|corrida|compra|pedido|ida)\b(?! \d)/);
  if (medida === "total" && (media || (cada && cada[1] !== "mes"))) {
    medida = "media";
    por = !cada || cada[1] === "mes" ? "mes" : cada[1] === "semana" ? "semana" : cada[1] === "dia" ? "dia" : "vez";
  }
  if (media) s = s.replace(media[0], " ");
  if (cada) s = s.replace(cada[0], " ");
  s = s.replace(/\s+/g, " ").trim();
  // "com o que gastei mais esse ano?", "onde eu mais gastei desde outubro?"
  const soltaMaior = medida === "total" && /\bmais\b/.test(s) && /^(?:.*\b)?(onde|com o que|com que|em que|no que)\b/.exec(s);

  const p = lerPeriodo(s, today);
  if (p === "impossivel") return null;
  if (soltaMaior) {
    medida = soltaMaior[1] === "onde" ? "lugares" : "categorias";
    // só do mês ("onde mais gastei esse mês?"): a pergunta pronta já responde
    if (!p?.forte) return null;
  }
  // "com mercado, sem contar o Atacadão"
  let resto = p ? p.resto : s;
  const fora = resto.match(/\b(?:sem contar|sem ser|tirando|fora|exceto|sem)\s+(.+)$/);
  const menos = fora ? nomeDoGasto(fora[1]) : undefined;
  if (fora) {
    if (!menos) return null;
    resto = resto.slice(0, fora.index).trim();
  }
  const nome = nomeDoGasto(resto);
  if (nome == null) return null;
  // o que as perguntas prontas já respondem fica com elas
  const pagoOuRecebido = fonte !== "gastos" || /\b(paguei|pagamos|custou|custaram|deu)\b/.test(t) || Boolean(menos);
  if (medida === "total") {
    if (!p && !(fonte === "guardado" ? false : pagoOuRecebido && /\bquanto\b/.test(t) && nome !== "") && !fds) return null;
    if (p && !p.forte && !pagoOuRecebido && !fds) return null;
    if (p?.rotulo.startsWith("nos últimos") && fonte === "gastos" && !fds && (/dias$/.test(p.rotulo) || nome)) return null;
    if (fonte === "guardado" && !p?.forte) return null;
  }
  if (fonte === "guardado" && medida !== "total") return null;
  if (fonte === "ganhos" && !["total", "ultima", "maiores", "meses", "media", "vezes", "lugares"].includes(medida)) return null;
  if (medida === "vezes" && !nome) return null;
  if (medida === "maiores" && !p?.forte) return null;
  return {
    fonte,
    medida,
    ...(nome ? { filtro: nome } : {}),
    ...(p ? { periodo: { de: p.de, ate: p.ate, rotulo: p.rotulo } } : {}),
    ...(menos ? { menos } : {}),
    ...(por ? { por } : {}),
    ...(n ? { n } : {}),
    ...(fds ? { fimDeSemana: true as const } : {}),
  };
}

/** "se eu cortar metade do ifood, quanto economizo?", "quanto economizo se parar de pedir ifood?" */
function lerCortar(t: string): PlanoPergunta | null {
  const m = t.match(/\bse (?:eu )?(?:cortar|cortasse|parar|parasse|deixar|deixasse|tirar|tirasse|reduzir|reduzisse|diminuir|diminuisse|gastar menos|gastasse menos|economizar)\b\s*(.*)$/);
  if (!m) return null;
  let r = m[1];
  let parte: number | undefined;
  const pc = r.match(/\b(\d{1,3}) ?%/);
  if (pc) parte = Math.min(100, Math.max(1, Number(pc[1]))) / 100;
  else if (/\b(metade|meio)\b/.test(r)) parte = 0.5;
  else if (/\b(um terco|1\/3)\b/.test(r)) parte = 1 / 3;
  r = r
    .replace(/\b\d{1,3} ?%/g, " ")
    .replace(/\b(pela metade|a metade|metade|um terco|1\/3|em)\b/g, " ")
    // "…, dava quanto?", "… sobraria muito?": é a pergunta, não o nome
    .replace(/\s(?:quanto|(?:dava|daria|sobrava|sobraria|economizava|economizaria|juntava|juntaria|guardava|guardaria|ficava|ficaria|ia sobrar|ia dar)\b).*$/, " ")
    .replace(/^quanto\b.*$/, " ")
    .replace(/\b(por mes|no mes|todo mes|quanto (?:eu )?(?:economizo|economizaria|sobra|guardo|junto).*)$/g, " ")
    .replace(/\b(de|do|da|com|no|na|o|a|os|as|pedir|usar|comprar|gastar|comer|tomar|andar|ir|pagar|meu|minha|gasto|gastos)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const nome = nomeDoGasto(r);
  return nome ? { fonte: "gastos", medida: "cortar", filtro: nome, ...(parte && parte < 1 ? { parte } : {}) } : null;
}

/**
 * Uma pergunta sobre o que já foi gasto ou recebido que o leitor não entendeu por inteiro ("quanto gastei no Natal?",
 * "quanto foi a viagem de outubro?"): é a que vale mandar para o Claude traduzir. Nunca é um lançamento.
 */
export function perguntaDoPassado(f: string): boolean {
  const t = f.replace(/\s+/g, " ").trim();
  if (t.length < 8 || t.length > 300 || /\n/.test(f.trim())) return false;
  if (/^\s*se (?:eu )?(?:cortar|parar|deixar|tirar|reduzir|diminuir)\b/.test(t)) return true;
  if (FUTURO.test(t) && !/\bsobrou\b/.test(t)) return false;
  return ABRE.test(t) && new RegExp(`\\b(${GASTEI}|${RECEBI}|${GUARDEI}|economizo)\\b`).test(t);
}

/** O leitor de sempre leu a pergunta com uma condição perdida no nome do gasto ("mercado antes do feriado"). */
export const nomeComDuvida = (filtro: string | undefined | null): boolean => Boolean(filtro) && (DUVIDA.test(fold(filtro!)) || filtro!.trim().split(/\s+/).length > 4);

/** É mesmo uma pergunta, não um lançamento ("quanto gastei…", "qual foi…"): nunca vira gasto, conta paga nem ganho. */
export const nuncaLancamento = (f: string): boolean => /^\s*(quanto|quantos|quantas|qual|quais|quando)\b/.test(f) && perguntaDoPassado(f);
