// O resumo do mês, organizado do mesmo jeito da tela do Mês: o livre em destaque (e quanto dá por dia),
// depois três linhas — o que entra, as contas e gastos, o guardar. Serve para o texto (app e WhatsApp)
// e para o cartão em imagem do WhatsApp. Sem nada de servidor: dá para testar direto.
import { monthKeyOf, monthName } from "./dates";
import { livreDoMes, diasAteFim } from "./diaADia";
import type { MonthView } from "./finance";
import { money, pct } from "./money";
import type { Aperto } from "./projecao";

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
  /** "Livre no mês", "Previsto para janeiro" ou "Sobrou em novembro" */
  rotulo: string;
  valor: number;
  /** "R$ 99,86 por dia até o fim" (só no mês de hoje) */
  porDia: string | null;
  /** quanto do livre do começo do mês ainda está livre (0 a 1), para a barra */
  barra: number | null;
  linhas: LinhaResumo[];
}

/**
 * Quanto dá por dia no mês de hoje: o número do resumo (o texto e o cartão da conversa do app usam este mesmo).
 * Com aperto, é o que cabe na conta até o dinheiro cair (`entra` é o dia). null fora do mês de hoje.
 */
export function porDiaDoResumo(m: MonthView, hoje: string, aperto: Aperto | null = null): { valor: number; entra: number | null } | "sem folga" | null {
  const atual = monthKeyOf(hoje);
  const passado = m.key < atual || m.status === "finalizado";
  const futuro = !passado && m.key > atual;
  const { livre } = livreDoMes(m);
  const dias = diasAteFim(m, hoje);
  if (passado || futuro || dias <= 0) return null;
  if (livre < -0.004) return "sem folga";
  return aperto && aperto.porDia < livre / dias ? { valor: aperto.porDia, entra: aperto.entra } : { valor: livre / dias, entra: null };
}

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
  const linhas: LinhaResumo[] = passado
    ? [
        { rotulo: "Entrou", valor: m.ganhos, sub: m.aReceber > 0.004 ? `a receber ${money(m.aReceber)}` : "tudo recebido" },
        { rotulo: "Contas e gastos", valor: m.contas, sub: m.aPagar > 0.004 ? `a pagar ${money(m.aPagar)}` : "tudo pago" },
        { rotulo: "Guardou", valor: guardado, sub: m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : "" },
      ]
    : [
        { rotulo: "Entra", valor: m.ganhos, sub: futuro ? "previsto" : m.aReceber > 0.004 ? `a receber ${money(m.aReceber)}` : "tudo recebido" },
        { rotulo: "Contas e gastos", valor: m.contas, sub: futuro ? "previsto" : m.aPagar > 0.004 ? `a pagar ${money(m.aPagar)}` : "tudo pago" },
        m.comeco
          ? { rotulo: "Guardado", valor: guardado, sub: "primeiro mês no app" }
          : { rotulo: `Guardar ${pct(metaGuardar)}`, valor: m.guardadoPrevisto, sub: futuro ? "do que entra" : `guardado ${money(guardado)}${m.guardadoPrevisto > 0.004 ? ` (${pct(guardado / m.guardadoPrevisto)})` : ""}` },
      ];
  return {
    mes: m.label,
    quando,
    rotulo: passado ? `Sobrou em ${nome}` : futuro ? `Previsto para ${nome}` : "Livre no mês",
    valor: passado ? m.gasteComoQuiser : livre,
    porDia: pd == null
      ? null
      : pd === "sem folga"
        ? "Sem folga até o fim do mês"
        : pd.entra != null
          ? `${money(pd.valor)} por dia até o dinheiro cair (dia ${pd.entra})`
          : `${money(pd.valor)} por dia até o fim`,
    barra: !passado && !futuro && inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : null,
    linhas,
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
