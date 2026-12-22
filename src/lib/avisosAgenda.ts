// Avisos da agenda: roda junto com os lembretes (de hora em hora ou de 2 em 2 horas) para cada pessoa.
// Manda no celular (notificação, sem custo), deixa a mensagem na conversa do app e, com a janela grátis do
// WhatsApp aberta (a pessoa falou lá nas últimas 24 horas), manda também por lá.
import { avisosDevidos, comAvisoPerto } from "./compromissos";
import { hourIn, TIMEZONE, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { pushAll } from "./push";
import { mutate, readDoc, trimTail, comEnviado } from "./store";
import { avisoNoZap } from "./zapAvisos";
import { avisoPng } from "./cartaoZap";

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));

export async function rodarAvisosAgenda(opts: { hoje?: string; agoraMin?: number; simular?: boolean } = {}): Promise<string[]> {
  const hoje = opts.hoje ?? todayISO();
  const agoraMin = opts.agoraMin ?? hourIn() * 60 + minutoIn();
  const doc = await readDoc();
  const avisos = comAvisoPerto(doc.compromissos ?? [], hoje).flatMap((c) => avisosDevidos(c, hoje, agoraMin, doc.sent));
  if (!avisos.length || opts.simular) return avisos.map((a) => a.titulo);
  // marca antes de mandar: duas rodadas ao mesmo tempo (a da Vercel e a reserva) não mandam o mesmo aviso duas vezes
  const agora = new Date().toISOString();
  const daVez = await mutate((d) => {
    // a primeira chave é a do próprio aviso (as outras só calam avisos que ele substitui)
    const novos = avisos.filter((a) => !d.sent.includes(a.chaves[0]));
    if (!novos.length) return [];
    d.sent = comEnviado(d.sent, ...novos.flatMap((a) => a.chaves));
    d.conversa = trimTail([...d.conversa, ...novos.map((a) => ({ de: "banqueiro" as const, texto: `${a.titulo}. ${a.corpo}`, at: agora, via: "app" as const }))], 120);
    return novos;
  });
  for (const a of daVez) {
    await pushAll({ title: a.titulo, body: a.corpo, url: "/agenda", tag: `agenda-${a.chaves[0]}` }).catch((e) => registrarErro("agenda: aviso no celular", e));
    // já está na conversa do app; aqui só o WhatsApp (que não manda fora da janela nem acima da trava)
    await avisoNoZap(a.titulo, [], { naConversa: false, imagem: () => avisoPng({ tag: "LEMBRETE", titulo: a.titulo, corpo: a.corpo }), semImagem: `*${a.titulo}*\n${a.corpo}` });
  }
  return avisos.map((a) => a.titulo);
}
