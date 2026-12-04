// Avisos da agenda: roda junto com os lembretes (de hora em hora ou de 2 em 2 horas) para cada pessoa.
// Manda no celular (notificação, sem custo), no WhatsApp quando a janela de 24 horas está aberta (grátis, até a
// trava do mês) e deixa a mensagem na conversa do app.
import { avisosDevidos } from "./compromissos";
import { hourIn, TIMEZONE, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { mutate, readDoc, trimTail } from "./store";
import { avisar } from "./zapAvisos";

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));

export async function rodarAvisosAgenda(opts: { hoje?: string; agoraMin?: number; simular?: boolean } = {}): Promise<string[]> {
  const hoje = opts.hoje ?? todayISO();
  const agoraMin = opts.agoraMin ?? hourIn() * 60 + minutoIn();
  const doc = await readDoc();
  const avisos = (doc.compromissos ?? []).flatMap((c) => avisosDevidos(c, hoje, agoraMin, doc.sent));
  if (!avisos.length || opts.simular) return avisos.map((a) => a.titulo);
  for (const a of avisos) {
    await avisar({ title: a.titulo, body: a.corpo, url: "/agenda", tag: `agenda-${a.chaves[0]}` }, { naConversa: false }).catch((e) => registrarErro("agenda: aviso", e));
  }
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.sent = trimTail([...d.sent, ...avisos.flatMap((a) => a.chaves)], 500);
    d.conversa = trimTail([...d.conversa, ...avisos.map((a) => ({ de: "banqueiro" as const, texto: `${a.titulo}. ${a.corpo}`, at: agora, via: "app" as const }))], 120);
  });
  return avisos.map((a) => a.titulo);
}
