// Avisos da agenda: roda junto com os lembretes (de hora em hora ou de 2 em 2 horas) para cada pessoa.
// Manda no celular (notificação, sem custo), deixa a mensagem na conversa do app e, com a janela grátis do
// WhatsApp aberta (a pessoa falou lá nas últimas 24 horas), manda também por lá.
import { avisosDevidos } from "./compromissos";
import { hourIn, TIMEZONE, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { pushAll } from "./push";
import { mutate, readDoc, trimTail } from "./store";
import { avisoNoZap } from "./zapAvisos";
import { avisoPng } from "./cartaoZap";

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));

export async function rodarAvisosAgenda(opts: { hoje?: string; agoraMin?: number; simular?: boolean } = {}): Promise<string[]> {
  const hoje = opts.hoje ?? todayISO();
  const agoraMin = opts.agoraMin ?? hourIn() * 60 + minutoIn();
  const doc = await readDoc();
  const avisos = (doc.compromissos ?? []).flatMap((c) => avisosDevidos(c, hoje, agoraMin, doc.sent));
  if (!avisos.length || opts.simular) return avisos.map((a) => a.titulo);
  for (const a of avisos) {
    await pushAll({ title: a.titulo, body: a.corpo, url: "/agenda", tag: `agenda-${a.chaves[0]}` }).catch((e) => registrarErro("agenda: aviso no celular", e));
    // já vai para a conversa do app logo abaixo; aqui só o WhatsApp (que não manda fora da janela nem acima da trava)
    await avisoNoZap(a.titulo, [], { naConversa: false, imagem: () => avisoPng({ tag: "LEMBRETE", titulo: a.titulo, corpo: a.corpo }), semImagem: `*${a.titulo}*\n${a.corpo}` });
  }
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.sent = trimTail([...d.sent, ...avisos.flatMap((a) => a.chaves)], 500);
    d.conversa = trimTail([...d.conversa, ...avisos.map((a) => ({ de: "banqueiro" as const, texto: `${a.titulo}. ${a.corpo}`, at: agora, via: "app" as const }))], 120);
  });
  return avisos.map((a) => a.titulo);
}
