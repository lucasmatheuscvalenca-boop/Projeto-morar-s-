// "Tudo que falta receber só vem dia 10 de janeiro": o dinheiro que ela esperava muda de data. Quem entende é o cérebro, que escolhe
// a frase de comandos.ts; aqui o app lê essa frase e, sem ele, só o que não pode ser outra coisa (a frase inteira cabe na forma, ou
// não é). Quem grava é commands.ts, em "adiarGanhos". Funções puras, testadas em tests/recebimento-adiado*.test.ts.
import { addDays, addMonths, daysInMonth, monthKeyOf, monthName, parseISO, weekday } from "./dates";
import type { IncomeView } from "./finance";
import { numerosFalados } from "./falado";
import { parseValor } from "./money";
import { bestMatch, fold } from "./text";

/** `quem` null: tudo que falta receber. `oQue`: "passa tudo para janeiro", sem dizer se é o que recebe ou o que paga. `dinheiro`: "recebo", "cai", "entra". */
export interface Adiamento { quem: string | null; mes: string; dia: number | null; oQue: boolean; dinheiro: boolean; varios: boolean }

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro".split("|"), MES = `(${MESES.join("|")})`;
const FORMA = /^(.+?),? (?:eu )?(?:(?:so|somente|apenas) (?:(vou receber|recebo|(?:vai |vao )?(?:cair|entrar)|cai|caem|entram?)|(?:vai |vao )?vir|vem|veem)|(passam)|(?:passa|ficou|ficaram)(?= (?:para|pra|pro) )) (.+)$/;
// ("o dinheiro só entra dia 5" é o salário; "o dinheiro que falta entrar" é tudo)
const TUDO = /^(?:tudo|(?:todo )?(?:o )?dinheiro(?= que )|(?:todos )?(?:os )?(?:meus )?(?:recebimentos|ganhos)|o(?= que ))(?: que)?(?: eu)?(?: ainda)?(?: me)?(?: (?:tenho|falta|esta|ta))?(?: pendentes?| (?:(?:para|pra|a) )?(?:receber|entrar|cair))?$/;
const SEM_DIZER = /^(?:pode )?(?:passa|joga|coloca|bota|deixa) (tudo) (?:para|pra|pro) (.+)$/;

/** O nome sem o mês e sem "(restante)": "Comissão de dezembro" é a Comissão. */
export const semOMes = (nome: string): string => nome.replace(/ \(restante\)$/, "").replace(/ de (?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/i, "").trim();
const mesNoNome = (nome: string): number => MESES.indexOf(fold(nome).match(new RegExp(` de ${MES}\\b`))?.[1] ?? "") + 1;
/** O mês de que o ganho é: o que está no nome, ou aquele em que ele nasceu. */
const mesDo = (i: { descricao: string; month: string; movidoDe?: string }): number => mesNoNome(i.descricao) || Number((i.movidoDe ?? i.month).slice(5));

/** "Em janeiro. Coloca que eu vou receber até o dia 10 de janeiro": um mês e um dia, e mais nada. O dia que já passou é do mês que vem. */
function quando(t: string, hoje: string): { mes: string; dia: number | null; dito: boolean } | null {
  const atual = monthKeyOf(hoje), dias = new Set<number>(), meses = new Set<string>();
  const sobra = t.replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (_x, d, m) => `${d} de ${MESES[Number(m) - 1] ?? "?"}`)
    .replace(new RegExp(`\\bdia (\\d{1,2})\\b|\\b(\\d{1,2})(?= de ${MES})`, "g"), (_x, a, b) => { dias.add(Number(a ?? b)); return " "; })
    .replace(new RegExp(`\\b${MES}(?: de (20\\d\\d))?\\b`, "g"), (_x, m, ano) => { const k = `${ano ?? atual.slice(0, 4)}-${String(MESES.indexOf(m) + 1).padStart(2, "0")}`; meses.add(!ano && k < atual ? addMonths(k, 12) : k); return " "; })
    .replace(/\b(?:mes que vem|proximo mes)\b/g, () => { meses.add(addMonths(atual, 1)); return " "; })
    .replace(/\b(?:coloque|coloca|que|eu|so|vou receber|ate|em|no|o|para|pra|pro|de)\b|[.,\s]+/g, "");
  if (sobra || dias.size > 1 || meses.size > 1 || !(dias.size + meses.size)) return null;
  const [dia = null] = dias, [mes = dia! >= parseISO(hoje).d ? atual : addMonths(atual, 1)] = meses, { y, m } = parseISO(`${mes}-01`);
  return (dia != null && (dia < 1 || dia > daysInMonth(y, m))) || (mes === atual && dia == null) ? null : { mes, dia, dito: meses.size > 0 };
}

const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const POR_EXTENSO: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20 };

const NAO_E_O_DIA = /\b(?:(?:era|seria|ia ser|ia cair|(?:nao|nem) (?:e|eh|cai|vem|vai ser|vai cair)(?: mais)?|em vez de|inves de|(?:no|em) lugar de)(?: (?:n?a|n?o|pr[ao]|para))? (?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?|(?:segunda|terca|quarta|quinta|sexta) (?:parcela|via|vez|parte|metade|quinzena|prestacao|opcao|conta|cota))\b/g;
/**
 * As datas que ela disse sem dizer o número: "atrasou pra segunda", "amanhã", "daqui a três dias", "no fim do mês". O cérebro
 * escreve o dia, e o app só aceita se for um destes. "Segunda que vem" pode ser a próxima ou a outra: valem as duas. O dia que era
 * ("era segunda, ficou pra sexta"), a "segunda parcela" e "atrasa mais 2 dias"
 * (que conta do dia antigo, e não de hoje) não são data.
 */
export function datasSemNumero(mensagem: string, hoje: string): string[] {
  const t = fold(mensagem).replace(/\s+/g, " ").replace(NAO_E_O_DIA, " "), r: string[] = [], n = (v: string) => POR_EXTENSO[v] ?? Number(v);
  if (/\bamanha\b/.test(t)) r.push(addDays(hoje, /\bdepois de amanha\b/.test(t) ? 2 : 1));
  if (/\bhoje\b/.test(t)) r.push(hoje);
  for (const m of t.matchAll(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:[- ]feira)?( que vem| da (?:outra semana|semana que vem))?/g)) {
    const falta = (SEMANA.indexOf(m[1]) - weekday(hoje) + 7) % 7 || 7;
    r.push(addDays(hoje, falta), ...(m[2] ? [addDays(hoje, falta + 7)] : []));
  }
  for (const m of t.matchAll(/\b(?:daqui (?:a |ha )?|em )(\d{1,2}|[a-z]+) (dias?|semanas?)\b/g)) { const q = n(m[1]); if (q > 0 && q <= 60) r.push(addDays(hoje, m[2].startsWith("s") ? q * 7 : q)); }
  const fim = /\b(?:fim|final|ultimo dia) d[oe] (?:(proximo )?mes(?: (que vem|seguinte))?|(outro) mes)\b/.exec(t);
  if (fim) { const k = addMonths(monthKeyOf(hoje), fim[1] || fim[2] || fim[3] ? 1 : 0), { y, m } = parseISO(`${k}-01`); r.push(`${k}-${daysInMonth(y, m)}`); }
  return r;
}

/** A frase que o app entende sempre: a dos botões, a que o cérebro escolhe e a que espera o dia. */
export const fraseDeAdiar = (nomes: string[] | null, mes: string, dia: number | string | null): string =>
  `${nomes?.join(" e ") ?? "o que falta receber"} ${(nomes?.length ?? 1) > 1 ? "passam" : "passa"} para ${dia ? `${dia} de ` : ""}${monthName(mes).toLowerCase()}`;

export function lerAdiamento(texto: string, hoje: string): Adiamento | null {
  const f = fold(numerosFalados(texto)).replace(/[*"“”ºª]/g, "").replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim();
  if (f.length > 200 || /\?|\b(?:nao|nem|nunca|se|quando)\b/.test(f)) return null;
  const seco = SEM_DIZER.exec(f), m = seco ? null : FORMA.exec(f), quem = seco?.[1] ?? m?.[1], data = quem ? quando(seco?.[2] ?? m![4], hoje) : null;
  if (!quem || !data) return null;
  const tudo = TUDO.test(quem), dinheiro = Boolean(m?.[2]);
  // "os ganhos só caem dia 20" é o costume: sem dizer que é o que falta receber, precisa do mês
  if (tudo && !data.dito && /(?:tudo|recebimentos|ganhos)$/.test(quem)) return null;
  return { mes: data.mes, dia: data.dia, quem: tudo ? null : quem, dinheiro, varios: Boolean(m?.[3]), oQue: tudo && !dinheiro && !/receb|ganho|entrar|cair/.test(quem) };
}

/** "Tudo menos a comissão", "só a comissão que não": um fica. "Mais ou menos", "pelo menos", "por fora" e "lá fora" não tiram ninguém. */
export const deixaUmDeFora = (texto: string): boolean =>
  /\b(?:menos|exceto|tirando|fora|com excecao|a nao ser)\b|\bso (?:[ao]s?|d[eao]s?|meus?|minhas?) (?:\S+ ){1,5}?que nao\b/.test(fold(texto).replace(/\s+/g, " ").replace(/\b(?:mais ou|pelo|ao) menos\b|\b(?:por|la) fora\b/g, " "));

/** "O resto só cai dia 10, a comissão não": os que ela citou pelo nome no meio de um "tudo". "Mais uma aula de 300" é dinheiro novo, não uma citação. */
export function citados<T extends { descricao: string }>(texto: string, l: T[]): T[] {
  const ditas = new Set(fold(texto).replace(/\b(?:mais (?:uma?|\d+)|outr[ao]s?) [^,.]*/g, " ").split(/[^a-z0-9]+/));
  return l.filter((i) => fold(semOMes(i.descricao)).split(/[^a-z0-9]+/).some((p) => p.length > 3 && !/^(?:receb|receit|pagament|ganho|dinheiro|penden|saldo|falta|valor)/.test(p) && ditas.has(p)));
}

/**
 * De quais ela fala, entre os que tem a receber. O nome é o inteiro; com "recebo", "cai", ou na frase do cérebro (`comando`, com o
 * que ela escreveu), basta o começo dele. O valor e o mês ditos escolhem; se ainda sobra mais de um, `duvida`. Null: nenhum.
 */
export function quaisSao<T extends { descricao: string; month: string; movidoDe?: string; falta: number; ganho: number }>(a: Adiamento, l: T[], comando?: string): { lista: T[]; duvida?: true } | null {
  if (!a.quem) return l.length ? { lista: l } : null;
  const vale = (v: string) => (i: T) => [i.falta, i.ganho].some((x) => Math.abs(x - (parseValor(v) ?? -1)) < 0.005);
  const um = (dito: string): T[] => {
    const nome = dito.replace(/^(?:[ao]s?|meus?|minhas?) /, ""), igual = l.filter((i) => fold(i.descricao).replace(/[ºª]/g, "") === nome);
    const [, semValor, valor] = nome.match(/^(.+?) de (?:r\$ ?)?(\d[\d.,]*)(?: reais)?$/) ?? [, nome], mes = mesNoNome(semValor!), base = semOMes(semValor!), ditas = base.split(" ").filter((p) => !/^(?:[ao]s?|d[eao]s?)$/.test(p));
    const dele = (i: T) => { const n = fold(semOMes(i.descricao)).replace(/[ºª]/g, ""), p = n.split(/[^a-z0-9]+/); return n === base || ((a.dinheiro || comando != null) && ditas[0] === p[0] && ditas.every((x) => p.includes(x))); };
    let r = (igual.length ? igual : l.filter(dele)).filter((i) => (!mes || igual.length || mesDo(i) === mes) && (!valor || igual.length || vale(valor)(i)));
    // a frase do cérebro não disse qual: o valor ou o mês que ela escreveu
    for (const certo of comando == null || r.length < 2 ? [] : [(i: T) => (comando.match(/\d[\d.,]*\d/g) ?? []).some((v) => vale(v)(i)), (i: T) => mesDo(i) !== Number(a.mes.slice(5)) && fold(comando).includes(MESES[mesDo(i) - 1])]) { const s = r.filter(certo); if (s.length) r = s; }
    return r;
  };
  const inteiro = um(a.quem), partes = inteiro.length ? [inteiro] : a.varios || comando != null ? a.quem.split(/, | e /).map(um) : [];
  if (!partes.length || partes.some((p) => !p.length)) return null;
  const varios = partes.find((p) => new Set(p.map((i) => `${i.descricao} ${i.falta}`)).size > 1);
  return varios ? { lista: varios, duvida: true } : { lista: partes.map((p) => p[0]) };
}

/** "Recebi a comissão", com a de janeiro e a que ficou de dezembro por cair: a que ela disse, ou a que mais parece. */
export function qualDasDuas(de: string, incomes: IncomeView[], melhor: (a: IncomeView, b: IncomeView) => number): IncomeView | null {
  const abertos = incomes.filter((i) => !i.auto && i.falta > 0.004 && bestMatch(semOMes(de), [i], (x) => semOMes(x.descricao))), veio = abertos.find((i) => i.movidoDe && i.movidoDe < i.month);
  if (!veio) return null;
  const mes = mesNoNome(` ${de}`);
  if (mes) return abertos.find((i) => mesDo(i) === mes) ?? null;
  const duas = abertos.filter((i) => fold(semOMes(i.descricao)) === fold(semOMes(veio.descricao)));
  return duas.length > 1 ? [...duas].sort(melhor)[0] : null;
}
