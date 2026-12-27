// Para onde vai o dinheiro que ela já disse que tem dono: contas do mês, o guardado, um valor separado ou o próprio livre.
// Funções puras, sem servidor (a agenda do dinheiro também usa, e ela vai para a tela). A conversa fica em donoConversa.ts.
// Testado em tests/dinheiro-com-dono.test.ts e tests/ensaio-da-conversa.test.ts.
import { nomeBeneficio } from "./beneficio";
import { CATEGORIAS } from "./categorias";
import { chaveDoDono, nomeDoDono, partesDoDono } from "./dinheiroComDono";
import type { MonthView } from "./finance";
import { r2 } from "./money";
import { destinoDoGanho } from "./separar";
import type { Doc } from "./store";
import { bestMatch, fold } from "./text";

/** O que ela já contou, para saber o destino. */
export type DadosDoDono = Pick<Doc, "separa" | "categoriasProprias" | "dividas"> & { metas?: Doc["metas"] };

/** "Reserva", "poupança", "guardar para a viagem": conta como guardado, do jeito que "guardei 500" já conta. */
export const GUARDAR = /^(?:guardar|guardado|poupar|poupanca|juntar|reserva|investimentos?|investir|cofrinho|caixinha|porquinho|futuro)\b(?: (?:de emergencia|financeira))?(?: para (.+))?/;
/** "Para mim", "para gastar", "para o dia a dia": é o próprio livre. */
const E_LIVRE = /^(?:mim|eu|gastar|gastos?|usar|viver|(?:gastos? (?:do|com o) )?dia a dia|besteiras?|bobeiras?|bobagens?|bobagem|tudo|resto|o que .*|sobrar?|qualquer coisa)$/;
const TODAS = /^(?:contas?(?: .*)?|boletos?|despesas(?: fixas| da casa| do mes)?)$/;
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
  const g = fold(para).match(GUARDAR), meta = bestMatch(g ? g[1] ?? "" : para, d.metas ?? [], (x) => x.nome);
  if (g || meta) return { tipo: "guardar", ...(meta ? { meta: meta.id } : {}) };
  return { tipo: "separa", ...(contas ? { contas } : {}) };
}

/**
 * O ganho que ainda não caiu e já tem dono: quanto dele não vai ficar para o dia a dia, pela mesma decisão de quando cai
 * (`paraOndeFoi`). O que é de uma conta do mês continua contando: a conta já saiu, e tirar os dois descontaria duas vezes.
 * `ja`: o que outros ganhos do mês já deram para as mesmas contas. Null: não tem dono, ou conta inteiro.
 */
export function foraDoDiaADia(d: DadosDoDono, m: MonthView | undefined, nome: string, valor: number, ja: (para: string) => number = () => 0): { para: string; fora: number; guarda?: true } | null {
  const dito = nomeBeneficio(nome) ? null : destinoDoGanho(d.separa, nome), para = dito && nomeDoDono(dito), destino = para && m ? destinoDe(para, m, d) : null;
  if (!para || !destino || destino.tipo === "nada" || destino.tipo === "contas") return null;
  if (destino.tipo === "guardar") return { para, fora: valor, guarda: true };
  const fora = r2(valor - Math.min(valor, Math.max(0, r2((destino.contas?.falta ?? 0) - ja(para)))));
  return fora > 0.004 || valor < 0.005 ? { para, fora } : null;
}
