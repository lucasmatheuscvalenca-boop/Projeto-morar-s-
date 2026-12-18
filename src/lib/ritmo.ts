// Avisos de ritmo: o "puxão de orelha" quando os gastos de hoje passam do valor do dia (uma vez por dia, na hora em
// que passa) e o elogio no fechamento do dia quando ficou dentro. Vão na notificação e, com a janela de 24 horas
// aberta, no WhatsApp. A conta é a mesma do "por dia" do painel: até o próximo dinheiro cair, só o que está na conta.
import { addDays, daysInMonth, monthKeyOf, parseISO } from "./dates";
import { hojeDoMes, livreDoMes } from "./diaADia";
import { computeAll, type MonthView } from "./finance";
import { money, r2 } from "./money";
import { apertoDoMes, type Aperto } from "./projecao";
import { pushAll } from "./push";
import { datasetOf } from "./repo";
import { mutate, readDoc, trimTail } from "./store";
import { avisoNoZap } from "./zapAvisos";

export interface Ritmo {
  tipo: "acima" | "dentro";
  titulo: string;
  /** a mensagem inteira (notificação do puxão, WhatsApp e conversa) */
  texto: string;
  /** só o elogio, para somar ao fechamento do dia */
  curto: string;
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** null quando não há o que dizer: nada gasto hoje e nada para comparar, ou mês sem ganho anotado. */
export function ritmoDoDia(m: MonthView, hoje: string, aperto: Aperto | null, anotouHoje = true): Ritmo | null {
  if (m.key !== monthKeyOf(hoje) || m.ganhos <= 0.004) return null;
  const h = hojeDoMes(m, hoje, undefined, aperto);
  const { livre } = livreDoMes(m);
  const { y, m: mo, d } = parseISO(hoje);
  const ultimo = daysInMonth(y, mo);
  // até quando o dinheiro tem de durar, e quanto sobra para os dias depois de hoje
  const usaAperto = aperto != null && h.entra != null;
  const resto = usaAperto ? aperto.disponivel : livre;
  const faltam = (usaAperto ? aperto.dias : ultimo - d + 1) - 1;
  const alvo = usaAperto ? `o próximo dinheiro cair (dia ${aperto.entra}${aperto.proximoMes ? " do mês que vem" : ""})` : "o fim do mês";

  if (h.gasto > h.limite + 0.004) {
    const passou = r2(h.gasto - h.limite);
    const abre = h.limite > 0.004 ? `Hoje já saíram ${money(h.gasto)}: ${money(passou)} acima do valor do dia (${money(h.limite)}).` : `Hoje saíram ${money(h.gasto)}, e não havia folga para hoje.`;
    let segue: string;
    if (faltam <= 0) segue = usaAperto ? "Amanhã o dinheiro cai e a conta recomeça." : "O mês fecha hoje.";
    else if (resto <= 0.004) segue = `Com isso não sobra nada para gastar até ${alvo}: são ${dias(faltam)}.`;
    else {
      const dura = Math.floor(resto / h.gasto);
      segue =
        dura < faltam
          ? `Se continuar nesse ritmo, você fica sem ter o que gastar ${dura === 0 ? "já amanhã" : `em ${dias(dura)} (dia ${ddmm(addDays(hoje, dura + 1))})`}, ${dias(faltam - dura)} antes de ${alvo}. Segurando, ainda dá ${money(resto / faltam)} por dia até lá.`
          : `Ainda dá para chegar até ${alvo}: ficam ${money(resto / faltam)} por dia.`;
    }
    return { tipo: "acima", titulo: "Atenção ao ritmo de hoje", texto: `${abre} ${segue}`, curto: "" };
  }

  if (!anotouHoje || h.limite <= 0.004) return null;
  // depois que o dinheiro cai, o valor do dia volta a ser o livre do mês repartido pelos dias que sobram
  const depois = usaAperto && !aperto.proximoMes && ultimo > aperto.ate ? r2(Math.max(0, livre - Math.max(0, aperto.disponivel)) / (ultimo - aperto.ate)) : 0;
  const sobe = depois > h.porDia + 0.5 ? `, e aí o seu valor por dia sobe para ${money(depois)}` : "";
  const quando =
    faltam <= 0
      ? usaAperto ? "Amanhã o próximo dinheiro cai" + sobe : "O mês fecha hoje"
      : usaAperto
        ? `${faltam === 1 ? "Falta" : "Faltam"} ${dias(faltam)} para ${alvo}${sobe}`
        : `${faltam === 1 ? "Falta" : "Faltam"} ${dias(faltam)} para o mês fechar e ainda dá ${money(Math.max(0, resto) / faltam)} por dia`;
  const curto = `Você está dentro do esperado. ${quando}. Mantenha o ritmo.`;
  const abre = h.gasto > 0.004 ? `Hoje saíram ${money(h.gasto)} de ${money(h.limite)} do dia.` : `Hoje você não gastou nada dos ${money(h.limite)} do dia.`;
  return { tipo: "dentro", titulo: "Você está no ritmo certo", texto: `${abre} ${curto}`, curto };
}

async function ritmoDeAgora(hoje: string, anotouHoje = true): Promise<Ritmo | null> {
  const d = await readDoc();
  const c = computeAll(datasetOf(d), hoje);
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  return m ? ritmoDoDia(m, hoje, apertoDoMes(c, m, d, hoje), anotouHoje) : null;
}

/**
 * Depois de um lançamento: se os gastos de hoje passaram do valor do dia, avisa uma vez no dia. Devolve o texto para
 * entrar na resposta (quem anotou pelo WhatsApp ou pela conversa já lê ali); a notificação vai sempre e, anotando
 * por fora do WhatsApp, a mensagem vai por lá quando a janela está aberta.
 */
export async function avisarRitmo(hoje: string, origem: string): Promise<string | null> {
  const chave = `ritmo:acima:${hoje}`;
  if ((await readDoc()).sent.includes(chave)) return null;
  const r = await ritmoDeAgora(hoje);
  if (!r || r.tipo !== "acima") return null;
  const daVez = await mutate((d) => {
    if (d.sent.includes(chave)) return false;
    d.sent = trimTail([...d.sent, chave], 500);
    return true;
  });
  if (!daVez) return null;
  await pushAll({ title: r.titulo, body: r.texto, url: "/", tag: "ritmo" }).catch(() => 0);
  if (origem !== "whatsapp") await avisoNoZap(`⚠️ *${r.titulo}*\n${r.texto}`, [], { naConversa: false });
  return r.texto;
}

/** De quantos em quantos dias o elogio vai também no WhatsApp (na notificação do fechamento, vai todo dia que couber). */
export const ELOGIO_ZAP_A_CADA = 3;

/**
 * No fechamento do dia: o elogio de quem ficou dentro do valor do dia. Devolve a frase para a notificação e manda
 * no WhatsApp (janela aberta) no máximo uma vez a cada 3 dias. Quem levou o puxão de orelha hoje não recebe.
 */
export async function elogioDoDia(hoje: string, anotouHoje: boolean, mandar = true): Promise<string | null> {
  const d = await readDoc();
  if (d.sent.includes(`ritmo:acima:${hoje}`)) return null;
  const r = await ritmoDeAgora(hoje, anotouHoje);
  if (!r || r.tipo !== "dentro") return null;
  const recente = Array.from({ length: ELOGIO_ZAP_A_CADA }, (_, i) => `ritmo:elogio:${addDays(hoje, -i)}`).some((k) => d.sent.includes(k));
  if (mandar && !recente) {
    const foi = await avisoNoZap(`👏 *${r.titulo}*\n${r.texto}`);
    if (foi) await mutate((x) => { x.sent = trimTail([...x.sent, `ritmo:elogio:${hoje}`], 500); });
  }
  return r.curto;
}
