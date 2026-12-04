// Avisos também no WhatsApp, sem custo: só quando a janela de 24 horas da Meta está aberta (a pessoa mandou
// mensagem para o Banqueiro nas últimas 24 horas). Aí a mensagem entra no atendimento, que é grátis até
// 1.000 por mês no número do Banqueiro (um número só para todo mundo). Fora da janela, só a notificação do
// celular, que também não custa nada.
// Trava: o app conta cada mensagem que manda no mês; perto de 900, os avisos param de ir pelo WhatsApp e as
// respostas seguem normais. Assim nunca passa da cota grátis.
import { waConfig } from "./config";
import { adiarPorRef, pagarPorRef } from "./contaPorRef";
import { monthKeyOf, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { money } from "./money";
import { pushAll, type PushPayload } from "./push";
import { ADMIN, mutate, readDoc, readDocDe, trimTail, usuarioAtual, type Doc } from "./store";
import { usaWhatsapp } from "./usuarios";
import { sendButtons, sendText, type Botao } from "./whatsapp";

/** A Meta dá 1.000 mensagens de atendimento grátis por mês no número. */
export const COTA_GRATIS = 1000;
/** Daqui para cima, os avisos param de ir pelo WhatsApp (as respostas seguem). */
export const LIMITE_AVISOS_MES = 900;

/** A Meta deixa o app responder por 24 horas depois da última mensagem da pessoa (aqui, com 30 minutos de folga). */
export function janelaAberta(d: Pick<Doc, "whatsapp">, agora = Date.now()): boolean {
  const u = d.whatsapp?.ultimaEntrada;
  const t = u ? Date.parse(u) : NaN;
  return Number.isFinite(t) && agora - t >= 0 && agora - t < 23.5 * 3600_000;
}

/** Quantas mensagens o app mandou no WhatsApp neste mês (fica no documento do administrador). */
export function enviadasNoMes(admin: Pick<Doc, "zapMes">, hoje: string = todayISO()): number {
  return admin.zapMes?.mes === monthKeyOf(hoje) ? admin.zapMes.n : 0;
}

/**
 * Manda um aviso no WhatsApp de quem está usando, se não custar nada: janela aberta, pessoa que usa o WhatsApp,
 * número configurado e o mês abaixo da trava. Devolve true se a Meta aceitou.
 */
export async function avisoNoZap(texto: string, botoes: Botao[] = [], o: { naConversa?: boolean } = {}): Promise<boolean> {
  try {
    const uid = await usuarioAtual();
    const d = await readDoc();
    const to = d.whatsapp?.waId;
    if (!to || !janelaAberta(d) || !(await usaWhatsapp(uid))) return false;
    const admin = uid === ADMIN ? d : await readDocDe(ADMIN);
    if (enviadasNoMes(admin) >= LIMITE_AVISOS_MES) return false;
    const cfg = waConfig(admin);
    if (!cfg.token || !cfg.phoneNumberId) return false;
    const ok = botoes.length ? await sendButtons(cfg, to, texto, botoes.slice(0, 3)) : await sendText(cfg, to, texto);
    // na conversa do app também (e o Claude vê o aviso se a pessoa responder sobre ele)
    if (ok && o.naConversa !== false) {
      const at = new Date().toISOString();
      await mutate((x) => {
        x.conversa = trimTail([...x.conversa, { de: "banqueiro" as const, texto: texto.slice(0, 3000), at, via: "whatsapp" as const }], 120);
      });
    }
    return ok;
  } catch (e) {
    await registrarErro("aviso no WhatsApp", e);
    return false;
  }
}

/** A notificação fala de tocar nela; no WhatsApp, o jeito é mandar a mensagem (ou tocar no botão embaixo). */
export function textoParaZap(body: string, comBotao: boolean): string {
  return body
    .replace(/ Toque em "Paguei" aqui ou mande "([^"]+)"\./, comBotao ? ' Toque em "Paguei" aqui embaixo ou mande "$1".' : ' Mande "$1".')
    .replace(/ ou toque para (anotar|marcar)/g, "")
    .replace(/ Toque para anotar\./, ' Mande, por exemplo, "guardei 500".')
    .replace(/ Toque para marcar o que caiu\./, ' Quando cair, mande "recebi" e o nome do cliente.')
    .replace(/([Tt])oque em "Paguei"(?! aqui)/g, (_m, t: string) => (comBotao ? `${t}oque em "Paguei" aqui embaixo` : `${t === "T" ? "M" : "m"}ande "paguei" e o nome`))
    .replace(/ no WhatsApp ou aqui no app| na conversa do app/g, " aqui");
}

/** Os botões da notificação ("Paguei", "Amanhã") viram botões no WhatsApp: "cmd:conta paguei rec:3:2026-12". */
export function botoesDoAviso(p: PushPayload): Botao[] {
  if (!p.ref || !p.acoes?.length) return [];
  return p.acoes
    .filter((a) => a.acao === "paguei" || a.acao === "amanha")
    .map((a) => ({ id: `cmd:conta ${a.acao} ${p.ref}`, titulo: a.acao === "paguei" ? "✅ Paguei" : "⏰ Amanhã" }));
}

/**
 * Um aviso: a notificação no celular (sempre) e, com a janela aberta, a mesma mensagem no WhatsApp.
 * `zap` troca o texto do WhatsApp; `semZap` manda só a notificação.
 */
export async function avisar(payload: PushPayload, o: { zap?: string; semZap?: boolean; naConversa?: boolean } = {}): Promise<{ aparelhos: number; zap: boolean }> {
  const aparelhos = await pushAll(payload).catch(async (e) => {
    await registrarErro("aviso no celular", e);
    return 0;
  });
  if (o.semZap) return { aparelhos, zap: false };
  const botoes = botoesDoAviso(payload);
  const corpo = o.zap ?? textoParaZap(payload.body, botoes.length > 0);
  const zap = await avisoNoZap(`*${payload.title}*${corpo ? `\n${corpo}` : ""}`, botoes, { naConversa: o.naConversa });
  return { aparelhos, zap };
}

const BOTAO_CONTA = /^\s*conta (paguei|amanha) ((?:rec|bill|fatura):\S+)\s*$/i;

/** Como o toque no botão aparece na conversa ("conta paguei rec:3:2026-12" → "✅ Paguei"). */
export function rotuloDoAviso(text: string): string | null {
  const m = BOTAO_CONTA.exec(text);
  return m ? (m[1].toLowerCase() === "paguei" ? "✅ Paguei" : "⏰ Amanhã") : null;
}

/** Os botões "Paguei" e "Amanhã" dos avisos no WhatsApp. Devolve null quando a mensagem não é um deles. */
export async function responderBotaoConta(text: string, source: string): Promise<{ reply: string; changed: boolean; headline: string } | null> {
  const m = BOTAO_CONTA.exec(text);
  if (!m) return null;
  const ref = m[2];
  if (m[1].toLowerCase() === "amanha") {
    await adiarPorRef(ref);
    return { reply: "Certo ⏰ Eu lembro de novo amanhã.", changed: false, headline: "" };
  }
  const r = await pagarPorRef(ref, source);
  if (!r.ok) return { reply: "Não achei essa conta. Ela pode ter sido apagada ou mudada no app.", changed: false, headline: "" };
  const desfazer = ref.startsWith("fatura:") ? "" : " Se foi engano, mande *desfazer*.";
  return { reply: `Pronto ✅ *${r.nome}*${r.valor != null ? ` (${money(r.valor)})` : ""} marcada como paga.${desfazer}`, changed: true, headline: `Pagou ${r.nome}` };
}
