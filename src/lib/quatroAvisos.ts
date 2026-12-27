// Quem está nos 4 avisos por dia (8h, 12h, 18h e 22h) recebe 4, e não 4 mais um por conta: as contas entram no resumo da
// manhã, e o que mais o app tem a dizer entra no texto de um dos quatro ou espera o dia seguinte. Função pura.
import { contasAbertasDoMes, contasDoProximoMes, foraDaFatura, vencidasDoMesPassado, type ContaAberta } from "./contasAbertas";
import { addDays, addMonths, monthKeyOf } from "./dates";
import type { Computed, Dataset, MonthView } from "./finance";
import { money } from "./money";
import type { PushPayload } from "./push";
import type { Doc } from "./store";

export const quatroPorDia = (d: Pick<Doc, "lembretes">): boolean => d.lembretes.modo === "3x";

export const BOTOES_DA_CONTA = [{ acao: "paguei", titulo: "Paguei" }, { acao: "amanha", titulo: "Amanhã" }];

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const juntar = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** A marca de "esta conta vencida já foi avisada" (a do mês passado usa a daquele mês: o que já saiu lá não se repete). */
export const chaveDaVencida = (a: ContaAberta, mes: string, doPassado: ContaAberta[]): string =>
  doPassado.includes(a) ? `vencida:${addMonths(mes, -1)}:${a.id.split(":")[0]}` : `vencida:${mes}:${a.id}`;

export interface ContasDaManha {
  /** "Para pagar hoje: … Ainda em aberto: … Amanhã: … Daqui a 3 dias: …" (vazio sem contas) */
  texto: string;
  /** o destaque do título: a que vence hoje ou a que acabou de passar do dia */
  titulo: string | null;
  /** exatamente uma para hoje ou vencida: a notificação leva os botões dela */
  uma: Pick<PushPayload, "acoes" | "ref" | "url"> | null;
  /** o que marcar depois de mandar (elas não voltam ao meio-dia nem às 18h) */
  chaves: string[];
}

const MAX_NA_LISTA = 4;
/**
 * "Luz (R$ 180,00), Internet (R$ 100,00, dia 15) e mais 2" (com uma a mais que o limite, cabe o nome dela).
 * `todas`: a que vence hoje é sempre dita pelo nome (não há outro aviso dela no dia).
 */
function lista(l: ContaAberta[], detalhe: (a: ContaAberta) => string = () => "", todas = false): string {
  const quantas = todas || l.length <= MAX_NA_LISTA + 1 ? l.length : MAX_NA_LISTA;
  const xs = l.slice(0, quantas).map((a) => `${a.nome} (${money(a.valor)}${detalhe(a)})`);
  return juntar(l.length > quantas ? [...xs, `mais ${l.length - quantas}`] : xs);
}

/**
 * As contas num texto só. `soNovas` (quem pausou o resumo da manhã): a vencida entra uma vez, e não todo dia.
 * A conta em que a pessoa tocou "Amanhã" fica de fora: ela tem o aviso próprio, que foi pedido.
 */
export function contasDaManha(c: Computed, m: MonthView, ds: Dataset | null | undefined, sent: string[], hoje: string, soNovas = false): ContasDaManha {
  const adiada = (ref: string) => sent.some((k) => k.startsWith(`adiado:${ref}:`) && k.slice(-10) >= hoje);
  const doPassado = vencidasDoMesPassado(c, hoje);
  const abertas = [...doPassado, ...contasAbertasDoMes(m), ...contasDoProximoMes(c, ds, hoje, addDays(hoje, 3))].filter((a) => a.data != null && !adiada(a.ref));
  const deHoje = abertas.filter((a) => a.data === hoje);
  const amanha = abertas.filter((a) => a.data === addDays(hoje, 1));
  const em3 = abertas.filter((a) => a.data === addDays(hoje, 3));
  // o gasto previsto que não aconteceu não é conta vencida: vai à parte, uma vez (notify.ts)
  // (a que venceu por último vem primeiro: se a lista não couber inteira, somem as que ela já leu nos outros dias)
  const passou = abertas.filter((a) => (a.data as string) < hoje && !a.previsto).sort((a, b) => b.data!.localeCompare(a.data!));
  const nova = (a: ContaAberta) => !sent.includes(chaveDaVencida(a, m.key, doPassado));
  const vencidas = soNovas ? passou.filter(nova) : passou;
  const contas = [...deHoje, ...vencidas];
  const umaSo = contas.length === 1 ? contas[0] : null;
  const pagar = deHoje.filter((a) => !a.previsto), previstas = deHoje.filter((a) => a.previsto && !a.noCartao), doCartao = deHoje.filter((a) => a.previsto && a.noCartao);
  const dia = (a: ContaAberta) => `, dia ${a.data!.slice(0, 7) === monthKeyOf(hoje) ? Number(a.data!.slice(8, 10)) : ddmm(a.data!)}`;
  const seraPrevista = (a: ContaAberta) => (a.previsto ? ", previsto" : "");
  const boleto = umaSo?.codigo && umaSo.ref.startsWith("bill:") ? `/boleto/${umaSo.ref.slice(5)}` : undefined;
  const devidas = [...pagar, ...vencidas];
  const partes = [
    pagar.length ? `Para pagar hoje: ${lista(pagar, undefined, true)}.${foraDaFatura(pagar)}` : "",
    previstas.length ? `Previsto para hoje (já separado): ${lista(previstas, undefined, true)}.` : "",
    doCartao.length ? `Previsto para hoje, no cartão: ${lista(doCartao, undefined, true)}.` : "",
    vencidas.length ? `Ainda em aberto: ${lista(vencidas, dia)}.${foraDaFatura(vencidas)}` : "",
    umaSo
      ? `${boleto ? "Toque para copiar o código do boleto. " : ""}${umaSo.previsto ? "Gastou?" : "Já pagou?"} Toque em "Paguei" ou mande "paguei ${umaSo.nome.toLowerCase()}".`
      : devidas.length ? `Já pagou alguma? Mande "paguei ${devidas[0].nome.toLowerCase()}".` : "",
    amanha.length ? `Amanhã: ${lista(amanha, seraPrevista)}.${foraDaFatura(amanha)}` : "",
    em3.length ? `Daqui a 3 dias: ${lista(em3, seraPrevista)}.${foraDaFatura(em3)}` : "",
  ].filter(Boolean);
  const chegaram = vencidas.filter(nova);
  const titulo = pagar.length
    ? pagar.length === 1 ? `${pagar[0].nome} vence hoje` : `${pagar.length} contas vencem hoje`
    : chegaram.length
      ? chegaram.length === 1 ? `${chegaram[0].nome} venceu dia ${ddmm(chegaram[0].data!)}` : `${chegaram.length} contas em aberto`
      : null;
  return {
    texto: partes.join(" "),
    titulo,
    uma: umaSo ? { acoes: BOTOES_DA_CONTA, ref: umaSo.ref, ...(boleto ? { url: boleto } : {}) } : null,
    chaves: [...[...contas, ...amanha].map((a) => `lembconta:${hoje}:${a.ref}`), ...vencidas.map((a) => chaveDaVencida(a, m.key, doPassado))],
  };
}

// ── o que mais o app tem a dizer, por ordem de importância ──

export interface Recado {
  chave: string;
  /** o que mais marcar quando ele sair (a conta de que ele fala) */
  junto?: string[];
  texto: string;
  ordem: number;
  /** amanhã já não faz sentido ("hoje cai o salário"): sai até o fechamento */
  soHoje: boolean;
}

/** Do mais importante ao que pode esperar, pelo começo da marca de cada aviso. */
const ORDEM: [RegExp, number, boolean][] = [
  [/^acesso:/, 0, false],
  [/^(?:emprestimo|dia-fixo|dia-comissao):/, 1, true],
  [/^(?:fim-mes-contas|guardar):/, 2, true],
  [/^anual:.*:7$/, 2, false],
  [/^(?:vermelho|negativo|limite):/, 3, false],
  [/^emprestimo-atrasado:/, 4, true],
  [/^vencida:/, 4, false],
  [/^anual:/, 5, false],
  [/^(?:mes-fechou|mes-novo|saldo-anterior|semanazap):/, 6, true],
];

/** Título e corpo de uma notificação numa frase só: "IPVA chega em 15/01: R$ 900,00. Separando…". */
export const numaFrase = (title: string, body: string): string =>
  /[.!?]$/.test(title) ? `${title} ${body}` : `${title}: ${/^[A-ZÀ-Ú][a-zà-ú]/.test(body) ? body.charAt(0).toLowerCase() + body.slice(1) : body}`;

export function recado(chave: string, texto: string, junto?: string[]): Recado {
  const [, ordem, soHoje] = ORDEM.find(([re]) => re.test(chave)) ?? [null, 5, false];
  return { chave, texto, ordem, soHoje, ...(junto ? { junto } : {}) };
}

/** Até onde o texto cresce: o segundo recado só entra se couber aqui. */
export const TEXTO_MAX = 420;

/**
 * O que entra neste aviso. Na abertura cabem dois recados; nos outros, um. No fechamento sai tudo o que só vale hoje.
 * O que o próprio aviso já disse ("as contas passam do que entra") conta como dito. O resto espera o próximo.
 */
export function escolherRecados(todos: Recado[], corpo: string, tipo: string): { texto: string; chaves: string[] } {
  const jaDisse = (r: Recado) => (/^vermelho:/.test(r.chave) && /passam do que entra|no vermelho/.test(corpo)) || (tipo === "guardar" && /^guardar:/.test(r.chave));
  const ditos = todos.filter(jaDisse).map((r) => r.chave);
  const vao: Recado[] = [];
  let tamanho = corpo.length;
  for (const r of todos.filter((x) => !jaDisse(x)).sort((a, b) => a.ordem - b.ordem)) {
    if (!(tipo === "fechamento" && r.soHoje)) {
      if (vao.length >= (tipo === "abertura" ? 2 : 1)) continue;
      if (vao.length && tamanho + r.texto.length > TEXTO_MAX) continue;
    }
    vao.push(r);
    tamanho += r.texto.length + 1;
  }
  return { texto: vao.map((r) => r.texto).join(" "), chaves: [...ditos, ...vao.flatMap((r) => [r.chave, ...(r.junto ?? [])])] };
}
