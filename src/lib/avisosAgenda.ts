// Avisos da agenda: roda junto com os lembretes (de hora em hora ou de 2 em 2 horas) para cada pessoa.
// Manda no celular, no WhatsApp (quando a pessoa conversa por lá) e deixa a mensagem na conversa do app.
import { avisosDevidos } from "./compromissos";
import { waConfig } from "./config";
import { hourIn, TIMEZONE, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { pushAll } from "./push";
import { ADMIN, mutate, readDoc, readDocDe, trimTail, usuarioAtual } from "./store";
import { enviarProativo } from "./whatsapp";

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));

export async function rodarAvisosAgenda(opts: { hoje?: string; agoraMin?: number; simular?: boolean } = {}): Promise<string[]> {
  const hoje = opts.hoje ?? todayISO();
  const agoraMin = opts.agoraMin ?? hourIn() * 60 + minutoIn();
  const doc = await readDoc();
  const avisos = (doc.compromissos ?? []).flatMap((c) => avisosDevidos(c, hoje, agoraMin, doc.sent));
  if (!avisos.length || opts.simular) return avisos.map((a) => a.titulo);
  const admin = (await usuarioAtual()) === ADMIN;
  const docAdmin = admin ? doc : await readDocDe(ADMIN);
  const cfg = waConfig(docAdmin);
  // WhatsApp: o do administrador, ou o de quem cadastrou o próprio número e já conversou por lá
  const zap = admin ? doc.whatsapp : doc.whatsapp?.waId ? { ...doc.whatsapp, modelo: docAdmin.whatsapp.modelo } : null;
  for (const a of avisos) {
    await pushAll({ title: a.titulo, body: a.corpo, url: "/agenda", tag: `agenda-${a.chaves[0]}` }).catch((e) => registrarErro("agenda: aviso no celular", e));
    if (zap) await enviarProativo(cfg, zap, `*${a.titulo}*\n${a.corpo}`).catch((e) => registrarErro("agenda: aviso no WhatsApp", e));
  }
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.sent = trimTail([...d.sent, ...avisos.flatMap((a) => a.chaves)], 500);
    d.conversa = trimTail([...d.conversa, ...avisos.map((a) => ({ de: "banqueiro" as const, texto: `${a.titulo}. ${a.corpo}`, at: agora, via: "app" as const }))], 120);
  });
  return avisos.map((a) => a.titulo);
}
