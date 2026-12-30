// O fechamento da semana: os gastos dos últimos 7 dias (na sexta, de sábado a sexta: assim nenhum dia fica de
// fora de um fechamento), comparados com os 7 dias antes, onde mais saiu, o livre do mês e as contas dos próximos
// dias. Daqui saem o cartão em imagem do WhatsApp (cartaoZap), a legenda dele, o texto (quando a imagem falha) e a
// notificação do celular (quando a janela do WhatsApp está fechada).
import { contasAbertasDoMes, contasDoProximoMes, foraDaFatura, type ContaAberta } from "./contasAbertas";
import { addDays, addMonths, monthKeyOf, weekday } from "./dates";
import { FALTA_GANHO, hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import { diaDoGasto } from "./diaDoGasto";
import type { Computed, Dataset } from "./finance";
import { money } from "./money";
import { diaDeCair, type Aperto } from "./projecao";

export interface SemanaDados {
  /** o primeiro e o último dia (o último é hoje) */
  ini: string;
  fim: string;
  total: number;
  n: number;
  /** quanto saiu em cada um dos 7 dias, do primeiro ao último */
  dias: number[];
  /** o total dos 7 dias antes (null quando não teve nada anotado) */
  antes: number | null;
  /** onde mais saiu (até 4 linhas) e o resto junto em "outras" */
  cats: { cat: string; valor: number }[];
  outras: number;
  /** o livre do mês; sem nenhum ganho anotado (faltaGanho), o que saiu no mês */
  livre: number;
  faltaGanho?: true;
  /** quanto dá por dia até o fim do mês (null sem folga) */
  porDia: number | null;
  /** com aperto: o dia em que o próximo dinheiro cai (até lá, o valor do dia vem do que está na conta) */
  entra: number | string | null;
  /** as contas em aberto de hoje até 3 dias depois */
  contas: ({ nome: string; valor: number; data: string } & Pick<ContaAberta, "aConfirmar" | "soAConfirmar">)[];
  /** na primeira sexta do mês: a economia achada no mês que passou (uma linha, sem mensagem nova) */
  economia?: string | null;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export const periodoSemana = (s: Pick<SemanaDados, "ini" | "fim">) => `${dm(s.ini)} a ${dm(s.fim)}`;
/** "de sábado a sexta" no fechamento de sexta; "dos últimos 7 dias" quando pedido em outro dia. */
export const rotuloSemana = (s: Pick<SemanaDados, "fim">) => (weekday(s.fim) === 5 ? "Gastos de sábado a sexta" : "Gastos dos últimos 7 dias");

/**
 * Os gastos do dia a dia (avulsos pagos e compras no cartão) entre duas datas, inclusive. Sem cartão cadastrado,
 * "paguei 650 da fatura" é uma conta paga: com as compras no cartão anotadas, ela contaria as compras de novo.
 */
export function gastosEntre(c: Computed, ini: string, fim: string) {
  // todos os meses do período ("os últimos 40 dias" passam por três), não só o primeiro e o último
  const meses = new Set<string>();
  for (let k = monthKeyOf(ini); k <= monthKeyOf(fim); k = addMonths(k, 1)) meses.add(k);
  const vs = c.months.filter((v) => meses.has(v.key));
  const anotaCartao = c.months.some((v) => (meses.has(v.key) || v.key === addMonths(monthKeyOf(ini), -1)) && v.comprasCartao.length);
  return vs
    .flatMap((v) => [...v.avulsas.filter((b) => !b.fatura && b.pago && b.origem !== "planilha" && !(anotaCartao && b.cat === "Fatura do cartão")), ...v.comprasCartao.filter((b) => !b.ajusteFatura)])
    .filter((b) => {
      const dia = diaDoGasto(b);
      return dia >= ini && dia <= fim;
    });
}

/** Os números do fechamento dos 7 dias que terminam em `dia` (com `ds`, as contas do mês que vem saem mesmo se ele não foi aberto). */
export function dadosSemana(c: Computed, dia: string, ds?: Dataset | null, aperto: Aperto | null = null): SemanaDados | null {
  const m = c.months.find((v) => v.key === monthKeyOf(dia));
  if (!m) return null;
  const ini = addDays(dia, -6);
  const gastos = gastosEntre(c, ini, dia);
  const antesLista = gastosEntre(c, addDays(ini, -7), addDays(dia, -7));
  const porCat = new Map<string, number>();
  for (const b of gastos) porCat.set(b.cat, (porCat.get(b.cat) ?? 0) + b.valor);
  const ordem = [...porCat.entries()].sort((p, q) => q[1] - p[1]).map(([cat, valor]) => ({ cat, valor: r2(valor) }));
  // até 4 linhas: com mais de 4 categorias, as 3 maiores e "outras"
  const cats = ordem.length > 4 ? ordem.slice(0, 3) : ordem;
  const dias = Array.from({ length: 7 }, (_, i) => r2(gastos.filter((b) => diaDoGasto(b) === addDays(ini, i)).reduce((t, b) => t + b.valor, 0)));
  const { livre } = livreDoMes(m);
  // as contas em aberto de hoje até 3 dias depois (no fim do mês, as do mês seguinte também)
  const ate = addDays(dia, 3);
  const contas = [...contasAbertasDoMes(m), ...contasDoProximoMes(c, ds, dia, ate)]
    .filter((a): a is typeof a & { data: string } => a.data != null && a.data >= dia && a.data <= ate)
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((a) => ({ nome: a.nome, valor: a.valor, data: a.data, ...(a.aConfirmar ? { aConfirmar: a.aConfirmar, soAConfirmar: a.soAConfirmar } : {}) }));
  return {
    ini,
    fim: dia,
    total: r2(gastos.reduce((s, b) => s + b.valor, 0)),
    n: gastos.length,
    dias,
    antes: antesLista.length ? r2(antesLista.reduce((s, b) => s + b.valor, 0)) : null,
    cats,
    outras: r2(ordem.slice(cats.length).reduce((s, x) => s + x.valor, 0)),
    livre: semGanhoNoMes(m, dia) ? m.contas : livre,
    ...(semGanhoNoMes(m, dia) ? { faltaGanho: true as const } : {}),
    porDia: livre > 0.004 ? hojeDoMes(m, dia, undefined, aperto).porDia : null,
    entra: livre > 0.004 && hojeDoMes(m, dia, undefined, aperto).entra != null ? diaDeCair(aperto, dia) : null,
    contas,
  };
}

/** "R$ 120,00 a menos que a semana anterior" (null sem nada na semana anterior). */
export function comparacaoSemana(s: SemanaDados): { texto: string; menos: boolean } | null {
  if (s.antes == null) return null;
  const dif = r2(s.total - s.antes);
  if (Math.abs(dif) < 0.005) return { texto: "igual à semana anterior", menos: true };
  return dif > 0 ? { texto: `${money(dif)} a mais que a semana anterior`, menos: false } : { texto: `${money(-dif)} a menos que a semana anterior`, menos: true };
}

const quando = (data: string, hoje: string) => (data === hoje ? "hoje" : data === addDays(hoje, 1) ? "amanhã" : `${DIA_CURTO[weekday(data)]} ${dm(data)}`);

/** "*Próximos dias*: Luz amanhã R$ 180,00 · Internet seg 07/12 R$ 99,90" (vazio sem contas). */
export function contasSemana(s: SemanaDados): string {
  if (!s.contas.length) return "";
  const fora = foraDaFatura(s.contas);
  return `*Próximos dias*: ${s.contas.map((a) => `${a.nome} ${quando(a.data, s.fim)} ${money(a.valor)}`).join(" · ")}${fora && `.${fora}`}`;
}

const livreLinha = (s: SemanaDados) => s.faltaGanho ? `Contas e gastos do mês: ${money(s.livre)}\n${FALTA_GANHO}` : `Livre no mês: ${money(s.livre)}${s.porDia ? ` · ${money(s.porDia)} por dia ${s.entra ? `até o dinheiro cair (dia ${s.entra})` : "até o fim"}` : ""}`;

/** A legenda do cartão: uma linha com o total e a comparação, e as contas dos próximos dias. */
export function legendaSemana(s: SemanaDados): string {
  const comp = comparacaoSemana(s);
  const topo = s.n
    ? `Sua semana: *${money(s.total)}* em ${s.n} ${s.n === 1 ? "gasto" : "gastos"}${comp ? ` (${comp.texto})` : ""}.`
    : "Sua semana: nenhum gasto anotado. Faltou algo? Mande agora.";
  return [topo, contasSemana(s), s.economia].filter(Boolean).join("\n");
}

/** O fechamento em texto (quando a imagem não vai, e na conversa do app). */
export function textoSemana(s: SemanaDados): string {
  const comp = comparacaoSemana(s);
  const linhas = [`📅 *Sua semana* · ${periodoSemana(s)}`];
  if (!s.n) linhas.push("Nenhum gasto anotado nesses 7 dias. Faltou algo? Mande agora.");
  else {
    linhas.push(`${s.n} ${s.n === 1 ? "gasto" : "gastos"}: *${money(s.total)}*`);
    linhas.push(`Mais em: ${s.cats.slice(0, 3).map((x) => `${x.cat} ${money(x.valor)}`).join(" · ")}`);
    if (comp) linhas.push(`${comp.texto[0].toUpperCase()}${comp.texto.slice(1)}.`);
  }
  return [linhas.join("\n"), livreLinha(s), contasSemana(s), s.economia].filter(Boolean).join("\n\n");
}

/** A notificação do celular, quando o cartão não pode ir pelo WhatsApp. */
export function pushSemana(s: SemanaDados) {
  const doMes = s.faltaGanho ? "" : ` Livre no mês: ${money(s.livre)}.`;
  const comp = comparacaoSemana(s);
  const body = s.n
    ? `${money(s.total)} em ${s.n} ${s.n === 1 ? "gasto" : "gastos"}${comp ? ` (${comp.texto})` : ""}.${s.cats[0] ? ` Mais em ${s.cats[0].cat}.` : ""}${doMes}`
    : `Nenhum gasto anotado nesses 7 dias.${doMes}`;
  return { title: `Sua semana · ${periodoSemana(s)}`, body, url: s.n ? "/semana" : "/resumo", tag: "semana" };
}

/** A semana numa frase, para quem recebe 4 avisos por dia (entra no fechamento da sexta). Null sem nenhum gasto. */
export function linhaSemana(s: SemanaDados): string | null {
  if (!s.n) return null;
  const comp = comparacaoSemana(s);
  return `Na semana, de ${periodoSemana(s)}: ${money(s.total)} em ${s.n} ${s.n === 1 ? "gasto" : "gastos"}${comp ? ` (${comp.texto})` : ""}.${s.cats[0] ? ` Mais em ${s.cats[0].cat}.` : ""}`;
}

// ───────── a semana para compartilhar: as mesmas contas, sem nenhum valor em reais ─────────

/** O fim da semana que se mostra para compartilhar: a que fechou na sexta (até segunda); depois, os últimos 7 dias. */
export function fimDaSemana(hoje: string): string {
  const passou = (weekday(hoje) - 5 + 7) % 7;
  return passou <= 3 ? addDays(hoje, -passou) : hoje;
}

export interface SemanaSemValores {
  periodo: string;
  /** o número grande e a frase embaixo dele */
  grande: string;
  frase: string;
  /** a altura de cada dia, de 0 a 1 (o dia em que mais saiu é 1), com o nome curto do dia */
  dias: { nome: string; parte: number; maior: boolean }[];
  /** para onde foi, em % (somam 100) */
  cats: { cat: string; pct: number; resto?: true }[];
}

/** Os pedaços em %, somando 100 certinho (a sobra do arredondamento vai para quem ficou mais perto de subir). */
function emPorcento(valores: number[]): number[] {
  const total = valores.reduce((t, v) => t + v, 0);
  if (total <= 0) return valores.map(() => 0);
  const exatos = valores.map((v) => (v / total) * 100);
  const pcts = exatos.map(Math.floor);
  const falta = 100 - pcts.reduce((t, v) => t + v, 0);
  exatos.map((v, i) => ({ i, resto: v - Math.floor(v) })).sort((a, b) => b.resto - a.resto).slice(0, falta).forEach(({ i }) => pcts[i]++);
  return pcts;
}

/** A semana sem valores (null sem nenhum gasto: não há o que mostrar). */
export function semanaSemValores(s: SemanaDados): SemanaSemValores | null {
  if (!s.n || s.total <= 0) return null;
  const maior = Math.max(...s.dias);
  const queda = s.antes ? Math.round(((s.antes - s.total) / s.antes) * 100) : 0;
  const comGasto = s.dias.filter((v) => v > 0).length;
  const linhas: { cat: string; valor: number; resto?: true }[] = [...s.cats, ...(s.outras > 0 ? [{ cat: "Outras", valor: s.outras, resto: true as const }] : [])];
  const pcts = emPorcento(linhas.map((l) => l.valor));
  return {
    periodo: periodoSemana(s),
    // gastou menos: é o que vale mostrar; se não, quantos gastos ela anotou (nunca "gastei mais" num cartão para os outros)
    grande: queda >= 1 ? `${queda}%` : String(s.n),
    frase: queda >= 1 ? "menos gastos que na semana anterior" : `${s.n === 1 ? "gasto anotado" : "gastos anotados"} em ${comGasto} ${comGasto === 1 ? "dia" : "dias"}`,
    dias: s.dias.map((v, i) => ({ nome: DIA_CURTO[weekday(addDays(s.ini, i))], parte: maior > 0 ? v / maior : 0, maior: v > 0 && v === maior })),
    cats: linhas.map((l, i) => ({ cat: l.cat, pct: pcts[i], ...(l.resto ? { resto: true as const } : {}) })),
  };
}

export const LEGENDA_SEM_VALORES = "Pode encaminhar: aqui não aparece nenhum valor em reais.";

/** A mesma semana sem valores, em texto (na conversa do app, ou quando a imagem falha). */
export function textoSemValores(v: SemanaSemValores): string {
  return [
    `📅 *Minha semana* · ${v.periodo}`,
    `*${v.grande}* ${v.frase}`,
    `Para onde foi: ${v.cats.map((c) => `${c.cat} ${c.pct}%`).join(" · ")}`,
  ].join("\n");
}
