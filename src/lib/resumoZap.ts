// Resumo no WhatsApp de 6 em 6 horas (9h, 15h e 21h; de madrugada não), só com a janela de 24 horas aberta:
// aí a mensagem é grátis. Na sexta, o resumo é o da semana (de segunda até agora) e traz o dia junto.
// Fora da janela não manda nada (a Meta cobraria). Conta na trava do mês, como os outros avisos.
import { hojeTexto } from "./commands";
import { contasAbertasDoMes } from "./contasAbertas";
import { addDays, hourIn, monthKeyOf, todayISO, weekday } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import type { Computed } from "./finance";
import { contaNova } from "./lembretes";
import { money } from "./money";
import { getComputed } from "./repo";
import { mutate, readDoc, trimTail } from "./store";
import { avisoNoZap, janelaAberta } from "./zapAvisos";

/** As horas do resumo (Recife): de 6 em 6 horas, pulando a madrugada. */
export const HORAS_RESUMO = [9, 15, 21];

/** Qual resumo cabe nesta rodada (a das 9h vale até as 10h59, se uma rodada falhar). */
export function horaDoResumo(hora: number): number | null {
  const h = [...HORAS_RESUMO].reverse().find((x) => x <= hora);
  return h != null && hora - h < 2 ? h : null;
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Os gastos do dia a dia (avulsos pagos e compras no cartão) entre duas datas, inclusive. */
function gastosEntre(c: Computed, ini: string, fim: string) {
  const meses = new Set([monthKeyOf(ini), monthKeyOf(fim)]);
  return c.months
    .filter((v) => meses.has(v.key))
    .flatMap((v) => [...v.avulsas.filter((b) => !b.fatura && b.pago && b.origem !== "planilha"), ...v.comprasCartao])
    .filter((b) => {
      const dia = diaDoGasto(b);
      return dia >= ini && dia <= fim;
    });
}

/** O texto do resumo: o do dia ou, na sexta, o da semana com o dia junto. */
export function textoResumo(c: Computed, hoje: string, hora: number): string | null {
  const m = c.overview.atual;
  if (!m) return null;
  const dia = hojeTexto(m, hoje);
  const abertas = contasAbertasDoMes(m);
  const vence = (data: string) => abertas.filter((a) => a.data === data).map((a) => `${a.nome} ${money(a.valor)}`);
  const contas = [
    vence(hoje).length ? `*Vence hoje*: ${vence(hoje).join(" · ")}` : "",
    vence(addDays(hoje, 1)).length ? `*Amanhã*: ${vence(addDays(hoje, 1)).join(" · ")}` : "",
  ].filter(Boolean);
  const fimContas = contas.length ? `\n\n${contas.join("\n")}` : "";
  if (weekday(hoje) !== 5) return `📊 *Resumo do dia* · ${hora}h\n\n${dia}${fimContas}`;

  // sexta: a semana, de segunda até agora, comparada com o mesmo pedaço da semana passada
  const seg = addDays(hoje, -4);
  const semana = gastosEntre(c, seg, hoje);
  const total = semana.reduce((s, b) => s + b.valor, 0);
  const antes = gastosEntre(c, addDays(seg, -7), addDays(hoje, -7)).reduce((s, b) => s + b.valor, 0);
  const porCat = new Map<string, number>();
  for (const b of semana) porCat.set(b.cat, (porCat.get(b.cat) ?? 0) + b.valor);
  const top = [...porCat.entries()].sort((p, q) => q[1] - p[1]).slice(0, 3);
  const linhas = [`📊 *Resumo da semana* · ${dm(seg)} a ${dm(hoje)}`, ""];
  if (!semana.length) linhas.push("Nada lançado nesta semana ainda.");
  else {
    linhas.push(`${semana.length} ${semana.length === 1 ? "lançamento" : "lançamentos"}: *${money(total)}*`);
    if (top.length) linhas.push(`Mais em: ${top.map(([cat, v]) => `${cat} ${money(v)}`).join(" · ")}`);
    if (antes > 0.004) {
      const dif = total - antes;
      linhas.push(
        Math.abs(dif) < 0.005
          ? `Igual à semana passada no mesmo período (${money(antes)}).`
          : `Semana passada, de segunda a sexta: ${money(antes)} (${dif > 0 ? `${money(dif)} a mais` : `${money(-dif)} a menos`} agora).`,
      );
    }
  }
  return `${linhas.join("\n")}\n\n${dia}${fimContas}`;
}

export interface ResultadoResumo {
  hora: number | null;
  enviado: boolean;
  motivo: string;
  texto?: string;
}

/** Roda junto com os lembretes, para cada pessoa. Manda no máximo um resumo por horário. */
export async function rodarResumoZap(opts: { hoje?: string; hora?: number; simular?: boolean } = {}): Promise<ResultadoResumo> {
  const hoje = opts.hoje ?? todayISO();
  const h = horaDoResumo(opts.hora ?? hourIn());
  if (h == null) return { hora: null, enviado: false, motivo: "não é hora do resumo" };
  const doc = await readDoc();
  const chave = `resumozap:${hoje}:${h}`;
  if (doc.sent.includes(chave)) return { hora: h, enviado: false, motivo: "já mandado neste horário" };
  if (!doc.whatsapp?.waId || !janelaAberta(doc)) return { hora: h, enviado: false, motivo: "janela do WhatsApp fechada" };
  if (contaNova(doc)) return { hora: h, enviado: false, motivo: "conta nova" };
  const { c } = await getComputed(hoje);
  const texto = textoResumo(c, hoje, h);
  if (!texto) return { hora: h, enviado: false, motivo: "sem mês aberto" };
  if (opts.simular) return { hora: h, enviado: false, motivo: "simulação (nada enviado)", texto };
  const enviado = await avisoNoZap(texto);
  if (enviado)
    await mutate((d) => {
      d.sent = trimTail([...d.sent, chave], 500);
    });
  return { hora: h, enviado, motivo: enviado ? "enviado" : "não foi (trava do mês ou WhatsApp fora do ar)" };
}
