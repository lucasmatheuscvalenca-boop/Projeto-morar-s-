// Mensagens que o app manda sozinho no WhatsApp (o fechamento da semana, na sexta, e a confirmação do pagamento por
// aproximação): só quando a janela de 24 horas da Meta está aberta (a pessoa mandou mensagem para o Banqueiro nas
// últimas 24 horas). Aí entram no atendimento, grátis até 1.000 por mês no número do Banqueiro (um número só para
// todo mundo). Os outros avisos ficam só nas notificações do celular, que não custam nada.
// Trava: o app conta cada mensagem que manda no mês; a partir de 900, nada sai sozinho pelo WhatsApp e as
// respostas seguem normais.
import { waConfig } from "./config";
import { adiarPorRef, pagarPorRef } from "./contaPorRef";
import { monthKeyOf, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { money } from "./money";
import { ADMIN, mutate, readDoc, readDocDe, trimTail, usuarioAtual, type Doc } from "./store";
import { usaWhatsapp } from "./usuarios";
import { LIMITE_AVISOS_MES, sameNumber, sendButtons, sendImage, sendText, uploadMedia, type Botao } from "./whatsapp";

export { COTA_GRATIS, LIMITE_AVISOS_MES } from "./whatsapp";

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
 * Com `imagem`, vai a imagem com o texto de legenda; se a imagem falhar, vai `semImagem` (ou o texto) no lugar.
 * Na conversa do app fica `semImagem` (o texto completo), quando houver.
 */
export async function avisoNoZap(
  texto: string,
  botoes: Botao[] = [],
  o: { naConversa?: boolean; imagem?: () => Promise<Buffer>; semImagem?: string } = {},
): Promise<boolean> {
  try {
    const uid = await usuarioAtual();
    const d = await readDoc();
    const to = d.whatsapp?.waId;
    if (!to || !janelaAberta(d) || !(await usaWhatsapp(uid))) return false;
    const admin = uid === ADMIN ? d : await readDocDe(ADMIN);
    if (enviadasNoMes(admin) >= LIMITE_AVISOS_MES) return false;
    const cfg = waConfig(admin);
    // só para o número que é da pessoa hoje: se o número foi trocado, o antigo (que pode já ser de outra pessoa)
    // não recebe mais nada, mesmo com a janela ainda aberta
    const cadastrado = uid === ADMIN ? cfg.allowedNumber : (admin.usuarios ?? []).find((u) => u.id === uid)?.whatsapp;
    if (cadastrado && !sameNumber(to, cadastrado)) return false;
    if (!cfg.token || !cfg.phoneNumberId) return false;
    let ok = false;
    if (o.imagem) {
      try {
        const id = await uploadMedia(cfg, await o.imagem(), "image/png", "cartao.png");
        // com botões: a imagem vai no topo da própria mensagem de botões (uma mensagem só)
        ok = botoes.length ? await sendButtons(cfg, to, texto, botoes.slice(0, 3), { cabecalho: { tipo: "image", id } }) : await sendImage(cfg, to, id, texto);
      } catch (e) {
        await registrarErro("aviso no WhatsApp: imagem", e);
      }
    }
    const textoSo = o.imagem ? (o.semImagem ?? texto) : texto;
    if (!ok) ok = botoes.length ? await sendButtons(cfg, to, textoSo, botoes.slice(0, 3)) : await sendText(cfg, to, textoSo);
    // na conversa do app também (e o Claude vê o aviso se a pessoa responder sobre ele)
    if (ok && o.naConversa !== false) {
      const at = new Date().toISOString();
      const naConversa = o.semImagem ?? texto;
      await mutate((x) => {
        x.conversa = trimTail([...x.conversa, { de: "banqueiro" as const, texto: naConversa.slice(0, 3000), at, via: "whatsapp" as const }], 120);
      });
    }
    return ok;
  } catch (e) {
    await registrarErro("aviso no WhatsApp", e);
    return false;
  }
}

const BOTAO_CONTA = /^\s*conta (paguei|amanha) ((?:rec|bill|fatura):\S+)\s*$/i;

/** Como o toque no botão aparece na conversa ("conta paguei rec:3:2026-12" → "✅ Paguei"). */
export function rotuloDoAviso(text: string): string | null {
  const m = BOTAO_CONTA.exec(text);
  return m ? (m[1].toLowerCase() === "paguei" ? "✅ Paguei" : "⏰ Amanhã") : null;
}

/**
 * Os botões "Paguei" e "Amanhã" de avisos de conta que foram pelo WhatsApp (hoje os avisos vão só na notificação;
 * fica para os que já chegaram). Devolve null quando a mensagem não é um deles.
 */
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
