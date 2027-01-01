// Quem me deve: dinheiro emprestado a alguém. Não é gasto nem ganho: fica numa lista à parte, com o dia
// combinado para devolver, aviso no dia e baixa quando a pessoa devolve (tudo ou uma parte).
import { money, r2 } from "./money";
import { bestMatch, fold } from "./text";

export interface Emprestimo {
  id: number;
  pessoa: string;
  valor: number;
  /** AAAA-MM-DD em que emprestou */
  data: string;
  /** quanto já voltou */
  devolvido: number;
  /** AAAA-MM-DD combinado para devolver */
  vence?: string | null;
  quitadoEm?: string | null;
  /** o que ela deixou pra lá: já não está em `valor` (ninguém deve mais), mas o dinheiro saiu e não voltou, e o saldo continua sem ele */
  perdido?: number;
  /** é a parte de alguém numa conta que ela paga inteira ("rec:11:2026-12"): só sai do saldo quando ela pagar a conta */
  daConta?: string;
  /** é a parte de alguém num gasto que ela já tinha pago: quando esse dinheiro saiu. Não sai do saldo do banco outra vez (saldo.ts) */
  saiuEm?: string;
}

type ComEmprestimos = { emprestimos?: Emprestimo[]; saldos?: { em: string; jaEra?: { emprestimo: number } }[] };
/** O número do próximo: nunca o de um que já existia no último saldo do banco, mesmo apagado (saldo.ts sabe por ele o que é de antes). */
export const proximoEmprestimo = (d: ComEmprestimos): number => Math.max(0, d.saldos?.at(-1)?.jaEra?.emprestimo ?? 0, ...(d.emprestimos ?? []).map((e) => e.id)) + 1;

export const emAberto = (e: Emprestimo) => r2(e.valor - e.devolvido);
export const abertos = (d: ComEmprestimos) => (d.emprestimos ?? []).filter((e) => emAberto(e) > 0.004);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** O empréstimo aberto de uma pessoa (pelo nome, sem acento e sem "a"/"o" na frente). */
export function acharEmprestimo(d: ComEmprestimos, pessoa: string): Emprestimo | null {
  const nome = fold(pessoa).replace(/^(o|a|do|da|de)\s+/, "").trim();
  if (!nome) return null;
  const xs = abertos(d);
  return xs.find((e) => fold(e.pessoa) === nome) ?? bestMatch(nome, xs, (e) => e.pessoa);
}

/** O empréstimo que nasce de outro (uma parte dele, com outro dia): é o dinheiro que já tinha saído com aquele. */
export function mesmaSaida(d: ComEmprestimos, e: Emprestimo): Pick<Emprestimo, "saiuEm"> {
  const s = d.saldos?.at(-1), em = e.saiuEm ?? (s?.jaEra && e.id <= s.jaEra.emprestimo ? s.em : undefined);
  return em ? { saiuEm: em } : {};
}

export function emprestar(d: ComEmprestimos, pessoa: string, valor: number, data: string, vence: string | null): Emprestimo {
  const id = proximoEmprestimo(d);
  // "emprestei 100 pro joão": o nome aparece com letra maiúscula
  const e: Emprestimo = { id, pessoa: pessoa.slice(0, 40).replace(/^\p{Ll}/u, (l) => l.toUpperCase()), valor: r2(valor), data, devolvido: 0, ...(vence ? { vence } : {}) };
  d.emprestimos = [...(d.emprestimos ?? []), e].slice(-200);
  return e;
}

/** Dá baixa (tudo, ou só uma parte). Devolve o quanto foi abatido. */
export function devolver(e: Emprestimo, valor: number | null, hoje: string): number {
  const v = r2(Math.min(emAberto(e), valor ?? emAberto(e)));
  e.devolvido = r2(e.devolvido + v);
  if (emAberto(e) <= 0.004) e.quitadoEm = hoje;
  return v;
}

/** "Não vai pagar, deixa pra lá": o que faltava deixa de ser esperado. "Só vai pagar 60": a dívida fica em 60. */
export function perdoar(e: Emprestimo, hoje: string, fica = e.devolvido): void {
  e.perdido = r2((e.perdido ?? 0) + e.valor - fica);
  e.valor = fica;
  if (emAberto(e) <= 0.004) e.quitadoEm = hoje;
}

export function linhaEmprestimo(e: Emprestimo, hoje: string): string {
  const quando = e.vence ? (e.vence < hoje ? ` · venceu ${ddmm(e.vence)}` : ` · devolve ${ddmm(e.vence)}`) : "";
  const parte = e.devolvido > 0.004 ? ` (de ${money(e.valor)}; já voltou ${money(e.devolvido)})` : "";
  return `${e.pessoa}: *${money(emAberto(e))}*${parte}${quando}`;
}

export function quemMeDeveTexto(d: ComEmprestimos, hoje: string): string {
  const xs = abertos(d).sort((a, b) => (a.vence ?? "9").localeCompare(b.vence ?? "9"));
  if (!xs.length) return "Ninguém te deve nada agora. Para anotar: *emprestei 200 pra Ana, ela devolve dia 20*.";
  const total = r2(xs.reduce((a, e) => a + emAberto(e), 0));
  return `*Quem te deve: ${money(total)}*\n${xs.map((e) => linhaEmprestimo(e, hoje)).join("\n")}\n\nQuando voltar: *${xs[0].pessoa} me devolveu ${String(emAberto(xs[0])).replace(".", ",")}*.`;
}
