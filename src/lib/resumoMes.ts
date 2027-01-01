// O resumo do mês, organizado do mesmo jeito da tela do Mês: o livre em destaque (e quanto dá por dia),
// depois três linhas — o que entra, as contas e gastos, o guardar. Serve para o texto (app e WhatsApp)
// e para o cartão em imagem do WhatsApp. Sem nada de servidor: dá para testar direto.
import { monthKeyOf, monthName } from "./dates";
import { livreDoMes, diasAteFim, semGanhoNoMes } from "./diaADia";
import { semGuardar, type MonthView } from "./finance";
import { money, pct } from "./money";
import { diaDeCair, type Aperto } from "./projecao";

export interface LinhaResumo {
  rotulo: string;
  valor: number;
  /** o detalhe embaixo ("a receber R$ 5.420,00") */
  sub: string;
}

export interface ResumoDados {
  /** "Dezembro 2026" */
  mes: string;
  /** "faltam 29 dias", "último dia do mês", "mês fechado", "mês que vem" */
  quando: string;
  /** "Livre no mês", "Previsto para janeiro", "Sobrou em novembro" ou "Faltou em novembro" */
  rotulo: string;
  valor: number;
  /** "Faltou em novembro": o valor vai sem o menos, e o cartão segue em vermelho */
  falta?: true;
  /** "R$ 99,86 por dia até o fim" (só no mês de hoje) */
  porDia: string | null;
  /** quanto do livre do começo do mês ainda está livre (0 a 1), para a barra */
  barra: number | null;
  linhas: LinhaResumo[];
  /** ainda não anotou nenhum ganho neste mês: o número grande é o que saiu, e quem mostra pede o ganho (FALTA_GANHO) */
  faltaGanho?: true;
}

/**
 * Quanto dá por dia no mês de hoje: o número do resumo (o texto e o cartão da conversa do app usam este mesmo).
 * Com aperto, é o que cabe na conta até o dinheiro cair (`entra` é o dia). null fora do mês de hoje.
 */
export function porDiaDoResumo(m: MonthView, hoje: string, aperto: Aperto | null = null): { valor: number; entra: number | string | null } | "sem folga" | null {
  const atual = monthKeyOf(hoje);
  const passado = m.key < atual || m.status === "finalizado";
  const futuro = !passado && m.key > atual;
  const { livre } = livreDoMes(m);
  const dias = diasAteFim(m, hoje);
  if (passado || futuro || dias <= 0 || semGanhoNoMes(m, hoje)) return null;
  if (livre < -0.004) return "sem folga";
  return aperto && aperto.porDia < livre / dias ? { valor: aperto.porDia, entra: diaDeCair(aperto, hoje) } : { valor: livre / dias, entra: null };
}

/** O que sobrou de um mês que acabou. Com menos do que saiu, "Faltou em dezembro: R$ 1.500,00", e não "Sobrou: -R$ 1.500,00". */
export const sobrouOuFaltou = (nome: string, valor: number) => (valor < -0.004 ? { rotulo: `Faltou em ${nome}`, valor: -valor, falta: true as const } : { rotulo: `Sobrou em ${nome}`, valor });
export function dadosResumo(m: MonthView, metaGuardar: number, hoje: string, aperto: Aperto | null = null): ResumoDados {
  const atual = monthKeyOf(hoje);
  const passado = m.key < atual || m.status === "finalizado";
  const futuro = !passado && m.key > atual;
  const nome = monthName(m.key).toLowerCase();
  const { livre, inicial } = livreDoMes(m);
  const dias = diasAteFim(m, hoje);
  const pd = porDiaDoResumo(m, hoje, aperto);
  const guardado = m.guardado ?? 0;
  const quando = passado ? "mês fechado" : futuro ? "mês que vem" : dias <= 1 ? "último dia do mês" : `faltam ${dias} dias`;
  // sem ganho anotado, o "livre" seria só o gasto com sinal de menos (quem acabou de chegar achava que já devia)
  const semGanho = !passado && semGanhoNoMes(m, hoje), sobra = passado ? sobrouOuFaltou(nome, m.gasteComoQuiser) : null;
  const linhas: LinhaResumo[] = passado
    ? [
        { rotulo: "Entrou", valor: m.ganhos, sub: m.aReceber > 0.004 ? `a receber ${money(m.aReceber)}` : "tudo recebido" },
        { rotulo: "Contas e gastos", valor: m.contas, sub: m.aPagar > 0.004 ? `a pagar ${money(m.aPagar)}` : "tudo pago" },
        ...(semGuardar(m) ? [] : [{ rotulo: "Guardou", valor: guardado, sub: m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : "" }]),
      ]
    : [
        { rotulo: "Entra", valor: m.ganhos, sub: semGanho ? "falta anotar" : futuro ? "previsto" : m.aReceber > 0.004 ? `a receber ${money(m.aReceber)}` : "tudo recebido" },
        semGanho ? { rotulo: "A pagar", valor: m.aPagar, sub: "" } : { rotulo: "Contas e gastos", valor: m.contas, sub: futuro ? "previsto" : m.aPagar > 0.004 ? `a pagar ${money(m.aPagar)}` : "tudo pago" },
        // quem não quer guardar nada não vê a linha
        ...(semGuardar(m) ? [] : [m.comeco || m.metaGuardar === 0
          ? { rotulo: "Guardado", valor: guardado, sub: m.comeco ? "primeiro mês no app" : "neste mês" }
          : { rotulo: `Guardar ${pct(m.metaGuardar ?? metaGuardar)}`, valor: m.guardadoPrevisto, sub: futuro ? "do que entra" : `guardado ${money(guardado)}${m.guardadoPrevisto > 0.004 ? ` (${pct(guardado / m.guardadoPrevisto)})` : ""}` }]),
      ];
  return {
    mes: m.label,
    quando,
    ...(sobra?.falta ? { falta: true as const } : {}),
    rotulo: sobra ? sobra.rotulo : futuro ? `Previsto para ${nome}` : semGanho ? "Contas e gastos" : "Livre no mês",
    valor: sobra ? sobra.valor : semGanho ? m.contas : livre,
    porDia: pd == null
      ? null
      : pd === "sem folga"
        ? "Sem folga até o fim do mês"
        : pd.entra != null
          ? `${money(pd.valor)} por dia até o dinheiro cair (dia ${pd.entra})`
          : `${money(pd.valor)} por dia até o fim`,
    barra: !passado && !futuro && inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : null,
    linhas,
    ...(semGanho ? { faltaGanho: true as const } : {}),
  };
}

/** O resumo em texto. No WhatsApp, as três linhas vão num bloco em destaque (como o cartão do gasto). */
export function textoResumo(r: ResumoDados, whatsapp = false): string {
  const q = whatsapp ? "> " : "";
  const blocos = r.linhas.map((l) => `${q}*${l.rotulo}:* ${money(l.valor)}${l.sub ? `\n${q}${l.sub}` : ""}`);
  return [
    `*${r.mes}* · ${r.quando}`,
    "",
    `${r.rotulo}: *${money(r.valor)}*`,
    r.porDia,
    "",
    blocos.join(whatsapp ? `\n>\n` : "\n\n"),
  ].filter((x) => x !== null).join("\n");
}

/** A legenda curta do cartão em imagem do resumo. */
export function legendaResumo(r: ResumoDados): string {
  return `${r.rotulo}: *${money(r.valor)}*${r.porDia ? ` · ${r.porDia}` : ""}`;
}
