// O fechamento da semana no WhatsApp: toda sexta às 22h30, um cartão em imagem com os gastos de sábado a sexta,
// a comparação com a semana anterior, onde mais saiu e o livre do mês. Vai só com a janela de 24 horas aberta (aí
// é grátis); com a janela fechada (ou para quem não usa o WhatsApp), chega como notificação no celular.
// Os outros avisos (contas, lembretes, agenda, limites) ficam só nas notificações do celular.
import { semanaPng } from "./cartaoZap";
import { economiaDoMes, linhaDoAchado } from "./economia";
import { addDays, addMonths, hourIn, TIMEZONE, todayISO, weekday } from "./dates";
import { contaNova } from "./lembretes";
import { pushAll } from "./push";
import { quatroPorDia } from "./quatroAvisos";
import { getComputed } from "./repo";
import { apertoDeHoje } from "./projecao";
import { dadosSemana, legendaSemana, linhaSemana, pushSemana, textoSemana, type SemanaDados } from "./semana";
import { mutate, readDoc, comEnviado } from "./store";
import { avisoNoZap, janelaAberta } from "./zapAvisos";
import { BOTAO_SEM_VALORES } from "./zapUi";

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));

/** Quando vai o fechamento (Recife): sexta (5) às 22h30. */
export const HORA_FECHAMENTO = { dia: 5, h: 22, m: 30 };

/** É hora do fechamento: na sexta, da hora dele até 1h30 depois (rodadas às 22h35 e às 23h05: se uma falhar, a outra pega). */
export function ehHoraDoFechamento(dia: string, hora: number, minuto: number): boolean {
  if (weekday(dia) !== HORA_FECHAMENTO.dia) return false;
  const agora = hora * 60 + minuto;
  const ini = HORA_FECHAMENTO.h * 60 + HORA_FECHAMENTO.m;
  return agora >= ini && agora < ini + 90;
}

/**
 * A semana de quem está usando, com o mesmo "por dia" da conversa e da tela do Mês: até o dinheiro cair, o que está na
 * conta (o aperto), não o livre do mês repartido até o fim.
 */
export async function semanaDeHoje(hoje: string = todayISO()): Promise<SemanaDados | null> {
  const { c, ds, doc } = await getComputed(hoje);
  const s = dadosSemana(c, hoje, ds, apertoDeHoje(c, doc, hoje));
  // na primeira semana do mês, a economia achada no mês que passou entra no mesmo fechamento
  if (s && Number(hoje.slice(8, 10)) <= 7) {
    const e = economiaDoMes(c, addMonths(hoje.slice(0, 7), -1));
    if (e) s.economia = linhaDoAchado(e);
  }
  return s;
}

/** A legenda e o texto do fechamento de quem está usando (a prévia em Ajustes; não manda nada). */
export async function previaFechamento(hoje: string = todayISO()): Promise<{ legenda: string; texto: string } | null> {
  const s = await semanaDeHoje(hoje);
  return s ? { legenda: legendaSemana(s), texto: textoSemana(s) } : null;
}

/**
 * Para quem recebe 4 avisos por dia: a semana numa frase, no fechamento da sexta. Com o WhatsApp aberto ela vai lá, em
 * cartão; se não foi por nenhum dos dois, entra num dos quatro do sábado.
 */
export async function linhaDaSemana(hoje: string, fechamento: boolean): Promise<{ chave: string; texto: string } | null> {
  const dia = weekday(hoje);
  const sexta = dia === HORA_FECHAMENTO.dia ? hoje : dia === HORA_FECHAMENTO.dia + 1 ? addDays(hoje, -1) : null;
  if (!sexta) return null;
  const doc = await readDoc();
  const chave = `semanazap:${sexta}`;
  if (doc.sent.includes(chave) || contaNova(doc) || !doc.months.some((m) => m.key === sexta.slice(0, 7))) return null;
  if (sexta === hoje && (!fechamento || (Boolean(doc.whatsapp?.waId) && janelaAberta(doc)))) return null;
  const s = await semanaDeHoje(sexta);
  const texto = s && linhaSemana(s);
  return texto ? { chave, texto } : null;
}

export interface ResultadoResumo {
  enviado: boolean;
  /** por onde foi: o cartão no WhatsApp ou a notificação do celular */
  via?: "whatsapp" | "notificacao";
  motivo: string;
  texto?: string;
}

/**
 * Roda junto com os lembretes, para cada pessoa: na sexta às 22h30 manda o fechamento da semana (um por semana).
 * `forcar` manda agora, fora do horário, e só pelo WhatsApp (o botão em Ajustes).
 */
export async function rodarResumoZap(opts: { hoje?: string; hora?: number; minuto?: number; simular?: boolean; forcar?: boolean } = {}): Promise<ResultadoResumo> {
  const hoje = opts.hoje ?? todayISO();
  // com a hora dada (teste ou rodada simulada) e sem minuto, conta a partir da meia hora
  const minuto = opts.minuto ?? (opts.hora != null ? 30 : minutoIn());
  if (!opts.forcar && !ehHoraDoFechamento(hoje, opts.hora ?? hourIn(), minuto)) return { enviado: false, motivo: "não é hora do fechamento" };
  const doc = await readDoc();
  const chave = `semanazap:${hoje}`;
  if (!opts.forcar && doc.sent.includes(chave)) return { enviado: false, motivo: "já mandado" };
  if (contaNova(doc)) return { enviado: false, motivo: "conta nova" };
  const zap = Boolean(doc.whatsapp?.waId) && janelaAberta(doc);
  if (opts.forcar && !zap) return { enviado: false, motivo: "janela do WhatsApp fechada" };
  const s = await semanaDeHoje(hoje);
  if (!s) return { enviado: false, motivo: "sem o mês" };
  const texto = textoSemana(s);
  if (opts.simular) return { enviado: false, motivo: `simulação (nada enviado; iria ${zap ? "no WhatsApp" : "na notificação"})`, texto };
  // nos 4 por dia, sem o WhatsApp aberto, a semana vai dentro do fechamento do dia (linhaDaSemana), não num quinto aviso
  const quatro = quatroPorDia(doc);
  if (!opts.forcar && quatro && !zap) return { enviado: false, motivo: "4 avisos por dia: vai no fechamento do dia" };
  // marca antes de mandar: duas rodadas ao mesmo tempo (a das 22h35 e a reserva das 23h05) não mandam duas vezes
  if (!opts.forcar) {
    const daVez = await mutate((d) => {
      if (d.sent.includes(chave)) return false;
      d.sent = comEnviado(d.sent, chave);
      return true;
    });
    if (!daVez) return { enviado: false, motivo: "já mandado" };
  }
  let via: ResultadoResumo["via"];
  if (zap && (await avisoNoZap(legendaSemana(s), s.n ? [BOTAO_SEM_VALORES] : [], { imagem: () => semanaPng(s), semImagem: texto }))) via = "whatsapp";
  else if (!opts.forcar && !quatro && (await pushAll(pushSemana(s)).catch(() => 0)) > 0) via = "notificacao";
  // não foi por nenhum dos dois: solta a marca, para a rodada seguinte tentar de novo
  if (!via && !opts.forcar)
    await mutate((d) => {
      d.sent = d.sent.filter((k) => k !== chave);
    });
  return {
    enviado: via === "whatsapp",
    via,
    motivo: via === "whatsapp" ? "enviado" : via === "notificacao" ? "janela fechada: foi na notificação" : opts.forcar ? "não foi (trava do mês ou WhatsApp fora do ar)" : "não foi (nem WhatsApp nem notificação)",
  };
}
