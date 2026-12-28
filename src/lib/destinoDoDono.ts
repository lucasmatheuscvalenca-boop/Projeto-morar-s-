// Para onde vai o dinheiro que ela já disse que tem dono: contas do mês, o guardado, um valor separado ou o próprio livre.
// Funções puras, sem servidor (a agenda do dinheiro também usa, e ela vai para a tela). A conversa fica em donoConversa.ts.
// Testado em tests/dinheiro-com-dono.test.ts e tests/ensaio-da-conversa.test.ts.
import { nomeBeneficio } from "./beneficio";
import { CATEGORIAS } from "./categorias";
import { chaveDoDono, nomeDoDono, partesDoDono } from "./dinheiroComDono";
import type { Income, MonthView } from "./finance";
import { r2 } from "./money";
import { destinoDoGanho, regraDoGanho } from "./separar";
import type { Doc } from "./store";
import { bestMatch, fold } from "./text";

/** O que ela já contou, para saber o destino. */
export type DadosDoDono = Pick<Doc, "separa" | "categoriasProprias" | "dividas"> & { metas?: Doc["metas"]; incomes?: Doc["incomes"] };

/** "Reserva", "minha poupança", "guardar para a viagem": conta como guardado, do jeito que "guardei 500" já conta. */
export const GUARDAR = /^(?:(?:[ao]s?|meus?|minhas?) )*(?:contas? (?:de )?(?=(?:poupanca|investimentos?)\b))?(?:emergencias?(?= para |$)|guardar|guardado|poupar|poupanca|juntar|reserva|investimentos?|investir|cofrinho|caixinha|porquinho|futuro)\b(?: (?:de emergencia|financeira))?(?: para (.+))?/;
/** As coisas para as quais se junta dinheiro, sem o complemento ("viagem", e não "viagem do Pedro"). */
export const COISAS = "viage(?:m|ns)|passagens?|ferias|intercambio|reforma|obra|casamento|noivado|lua de mel|festas?|aniversarios?|batizado|cha de (?:bebe|panela)|formatura|presentes?|natal|reveillon|ano novo|carnaval|pascoa|cursos?|faculdade|matriculas?|pos graduacao|autoescola|habilitacao|carteira de motorista|material escolar|uniforme|mudanca|enxoval|bebe|casa (?:nova|propria)|apartamento|ape|terreno|entrada d[aeo] (?:casa|apartamento|ape|carro|moto)|moveis|carro novo|moto|bicicleta|celular novo|notebook|computador|cirurgia|ipva|iptu";
const UMA_COISA = new RegExp(`^(?:${COISAS})$`);
/** "Minha viagem", "meta da viagem": sem o que não faz parte do nome. */
const semArtigo = (nome: string): string => fold(nome).trim().replace(/^(?:(?:[ao]s?|meus?|minhas?) )*(?:metas? (?:d[aeo]s? )?)?/, "");
/** É a própria reserva ("Reserva", "minha poupança"), e não a "Reserva do carro". */
const soReserva = (nome: string): boolean => { const f = fold(nome).trim(), g = f.match(GUARDAR); return g?.[0] === f && !g[1]; };
/**
 * A meta dela que o destino é: o nome inteiro ("casa própria"), ou só a palavra principal, se é uma coisa para a qual se junta e só
 * uma meta começa com ela ("viagem", com a "Viagem da Bia"). "Casa" não é a "Casa própria", e "viagem do Pedro" não é a da Bia.
 */
export function metaDoDestino(para: string, metas: Doc["metas"] = []): Doc["metas"][number] | null {
  const g = fold(para).trim().match(GUARDAR), nome = semArtigo(g?.[1] ?? para), igual = metas.find((x) => chaveDoDono(semArtigo(x.nome)) === chaveDoDono(nome));
  if (igual) return igual;
  // "minha reserva" e "emergência" são a "Reserva de emergência" dela
  if (g && !g[1]) return soReserva(para) ? bestMatch(/emergencia/.test(g[0]) ? "reserva de emergencia" : para, metas.filter((x) => soReserva(x.nome)), (x) => x.nome) : null;
  const dela = UMA_COISA.test(nome) ? metas.filter((x) => semArtigo(x.nome).startsWith(`${nome} `)) : [];
  return dela.length === 1 ? dela[0] : null;
}
/** "Para mim", "para gastar", "para o dia a dia": é o próprio livre. */
const E_LIVRE = /^(?:mim|eu|gastar|gastos?|usar|viver|(?:gastos? (?:do|com o) )?dia a dia|besteiras?|bobeiras?|bobagens?|bobagem|tudo|resto|o que .*|sobrar?|qualquer coisa)$/;
/** "As contas", "as contas de casa"; "conta poupança" e "conta investimento" são onde ela guarda. */
const TODAS = /^(?:contas?(?! (?:de )?(?:poupanca|investimentos?)\b)(?: .*)?|boletos?|despesas(?: fixas| da casa| do mes)?)$/;
const FATURA = /^(?:cartao|cartoes|faturas?)\b/;
const DIVIDA = /^dividas?$/, E_DIVIDA = /\b(?:emprestimo|financiamento|consignado|credito pessoal|acordo|renegociacao|divida)\b/;
/** "Aluguel" → "aluguel"; "IPTU" fica */
const nomeDaConta = (n: string) => (/^.[A-ZÀ-Ý]/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1));

interface ContasDoDestino { nome: string; /** o que ainda falta pagar dela, ou delas */ falta: number; /** existe no mês, mas está paga */ paga: boolean; /** é aquela conta (o que passar é livre), e não um grupo que também tem outros gastos (o que passar fica separado) */ certa: boolean }

/** As contas deste mês que o destino é: o aluguel, a fatura, "as contas", ou as do grupo ("filha" com a escola dela). */
function contasDoDestino(para: string, m: MonthView, d: DadosDoDono): ContasDoDestino | null {
  const f = chaveDoDono(para);
  const todas = [
    ...m.recorrentes.map((r) => ({ nome: r.recurring.conta, cat: r.cat, falta: r.pago ? 0 : r.valor, fatura: r.previsaoFatura != null })),
    // o gasto previsto e a conta avulsa também já saíram do livre
    ...m.avulsas.filter((b) => !b.pago || b.fatura || b.tipo === "Fixa").map((b) => ({ nome: b.conta, cat: b.cat, falta: b.pago ? 0 : r2(b.valor - (b.pagoParcial ?? 0)), fatura: Boolean(b.fatura) })),
  ];
  const junta = (xs: typeof todas, nome: string, certa: boolean): ContasDoDestino | null => (xs.length ? { nome, falta: r2(xs.reduce((a, x) => a + x.falta, 0)), paga: xs.every((x) => x.falta < 0.005), certa } : null);
  if (TODAS.test(f)) return junta(todas, "contas", true);
  if (FATURA.test(f)) { const fs = todas.filter((x) => x.fatura), uma = fs.length > 1 ? bestMatch(para, fs, (x) => x.nome) : null; return junta(uma ? [uma] : fs, "fatura", true); }
  if (DIVIDA.test(f)) return junta(todas.filter((x) => E_DIVIDA.test(fold(x.nome)) || (d.dividas ?? []).some((y) => fold(x.nome).includes(fold(y.nome)))), "dívidas", false);
  const nome = (x: { nome: string }) => chaveDoDono(x.nome);
  // "luz" é a "Luz Enel"; "carro" não é o "Seguro do carro" inteiro
  const certas = todas.filter((x) => nome(x) === f || nome(x).startsWith(`${f} `));
  if (certas.length) return junta(certas, nomeDaConta(certas[0].nome), true);
  const grupo = [...(d.separa?.grupos ?? []), ...(d.categoriasProprias ?? []), ...CATEGORIAS].some((g) => chaveDoDono(g) === f);
  return junta(todas.filter((x) => (grupo && chaveDoDono(x.cat) === f) || ` ${nome(x)} `.includes(` ${f} `)), para, false);
}

/** Para onde o dinheiro vai: contas do mês, o guardado (a reserva ou uma meta dela), um valor separado, ou o próprio livre. */
export type Destino = { tipo: "contas"; contas: ContasDoDestino } | { tipo: "guardar"; meta?: number } | { tipo: "separa"; contas?: ContasDoDestino } | { tipo: "nada" };
export function destinoDe(para: string, m: MonthView, d: DadosDoDono): Destino {
  const f = chaveDoDono(para);
  if (E_LIVRE.test(fold(para)) || !f) return { tipo: "nada" };
  const contas = contasDoDestino(para, m, d);
  if (contas?.certa) return { tipo: "contas", contas };
  const partes = partesDoDono(para);
  if (partes.length > 1) {
    const ds = partes.map((x) => destinoDe(x, m, d));
    if (ds.some((x) => x.tipo === "nada")) return { tipo: "nada" };
    const cs = ds.flatMap((x) => (x.tipo === "contas" ? [x.contas] : []));
    if (cs.length === ds.length) return { tipo: "contas", contas: { nome: para, falta: r2(cs.reduce((a, x) => a + x.falta, 0)), paga: cs.every((x) => x.paga), certa: true } };
    // não dá para saber quanto é de cada um: fica um valor só, com o nome que ela deu
    return ds.every((x) => x.tipo === "guardar" && x.meta == null) ? ds[0] : { tipo: "separa" };
  }
  const meta = metaDoDestino(para, d.metas);
  if (meta || GUARDAR.test(fold(para))) return { tipo: "guardar", ...(meta ? { meta: meta.id } : {}) };
  return { tipo: "separa", ...(contas ? { contas } : {}) };
}

/**
 * O destino do ganho pela regra que ela ensinou. Se um dinheiro deste mesmo ganho já entrou numa meta por causa dela ("a comissão é pra
 * casa", na "Casa própria"), continua entrando: a escolha mais estrita da meta (`metaDoDestino`) é para o que ela diz de agora em diante.
 */
export function destinoDaRegra(nome: string, para: string, m: MonthView, d: DadosDoDono): Destino {
  const destino = destinoDe(para, m, d), regra = regraDoGanho(d.separa, nome), k = chaveDoDono(para), doMesmo = (i: Income) => regraDoGanho(d.separa, i.tipo === "Comissão" ? "Comissão" : i.descricao) === regra;
  const ja = regra && destino.tipo === "separa" && d.incomes?.find((i) => i.dono?.separa && (i.dono.guardado ?? 0) > 0.004 && d.metas?.some((x) => x.id === i.dono!.meta) && chaveDoDono(i.dono.para) === k && doMesmo(i))?.dono;
  return ja ? { tipo: "guardar", meta: ja.meta } : destino;
}

/** O ganho que se repete nasce com o mesmo dono no mês que vem? Só quando é regra dela. "Caiu 800 de salário, é pra viagem" é só daquele dinheiro. */
export const donoDeTodoMes = (separa: Doc["separa"], i: Pick<Income, "descricao" | "dono">): boolean => Boolean(i.dono?.separa && !i.dono.so && nomeDoDono(destinoDoGanho(separa, i.descricao) ?? "") === i.dono.para);

/**
 * O ganho que ainda não caiu e já tem dono: quanto dele não vai ficar para o dia a dia, pela mesma decisão de quando cai
 * (`paraOndeFoi`). O que é de uma conta do mês continua contando: a conta já saiu, e tirar os dois descontaria duas vezes.
 * `ja`: o que outros ganhos do mês já deram para as mesmas contas. Null: não tem dono, ou conta inteiro.
 */
export function foraDoDiaADia(d: DadosDoDono, m: MonthView | undefined, nome: string, valor: number, ja: (para: string) => number = () => 0): { para: string; fora: number; guarda?: true } | null {
  const dito = nomeBeneficio(nome) ? null : destinoDoGanho(d.separa, nome), para = dito && nomeDoDono(dito), destino = para && m ? destinoDaRegra(nome, para, m, d) : null;
  if (!para || !destino || destino.tipo === "nada" || destino.tipo === "contas") return null;
  if (destino.tipo === "guardar") return { para, fora: valor, guarda: true };
  const fora = r2(valor - Math.min(valor, Math.max(0, r2((destino.contas?.falta ?? 0) - ja(para)))));
  return fora > 0.004 || valor < 0.005 ? { para, fora } : null;
}
