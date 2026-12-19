// Vídeos curtos por assunto (uns 15 a 20 segundos cada): vão na conversa na primeira vez que a pessoa usa
// aquele assunto, ou quando ela pede ("como anoto a fatura do cartão?", "vídeos"). No máximo um por dia.
import type { Intent } from "./parser";
import { fold } from "./text";
import { diaLocal } from "./dates";

export interface VideoCurto {
  id: string;
  /** até 24 letras (cabe na lista do WhatsApp) */
  titulo: string;
  /** o que a pessoa aprende, em uma linha */
  ensina: string;
  /** como pedir este vídeo na conversa */
  pedido: string;
}

export const VIDEOS: VideoCurto[] = [
  { id: "gasto", titulo: "Anotar um gasto", ensina: "O que foi, quanto custou, outro dia e parcelado.", pedido: "vídeo de gasto" },
  { id: "contas", titulo: "Contas do mês", ensina: "Cadastrar a conta uma vez e dar baixa quando pagar.", pedido: "vídeo das contas" },
  { id: "cartao", titulo: "Cartão e fatura", ensina: "Compra no cartão e a fatura no mês certo.", pedido: "vídeo do cartão" },
  { id: "foto", titulo: "Foto, áudio e PDF", ensina: "Mandar a nota, falar o gasto ou o extrato do banco.", pedido: "vídeo de foto e áudio" },
  { id: "guardar", titulo: "Guardar dinheiro", ensina: "Anotar o que guardou e criar um plano.", pedido: "vídeo de guardar" },
];

/** Os vídeos curtos ainda não vão para ninguém: o Lucas vai regravar a narração. Ligar aqui quando ele aprovar. */
export const VIDEOS_NO_AR = false;

export const videoDe = (id: string): VideoCurto | undefined => VIDEOS.find((v) => v.id === id);
export const arquivoDoVideo = (id: string): string => `/video/curto-${id}.mp4`;

export interface EstadoVideos {
  vistos: string[];
  /** dia do último vídeo mandado sem a pessoa pedir */
  dia?: string;
}

const ASSUNTO: [string, RegExp][] = [
  ["cartao", /\b(fatura|cartao|cartoes|parcel\w*|credito)\b/],
  ["foto", /\b(foto|fotos|audio|audios|pdf|extrato|comprovante|nota fiscal|notinha)\b/],
  ["guardar", /\b(guard\w*|poup\w*|juntar|plano|planos|reserva|economi\w*)\b/],
  ["contas", /\b(conta|contas|boleto|boletos|aluguel|fixa|fixas|vencimento)\b/],
  ["gasto", /\b(gasto|gastos|compra|compras|despesa|despesas)\b/],
];

/**
 * A pessoa pediu um vídeo? "vídeos" e "ver outros assuntos" pedem a lista; "vídeo do cartão" e
 * "como anoto a fatura do cartão?" pedem o do assunto.
 */
export function pedidoDeVideo(text: string): string | "lista" | null {
  const t = fold(text).replace(/[?!.]+$/g, "").trim();
  if (!t || t.length > 80 || /\d/.test(t)) return null;
  if (/^(ver |quero ver |me mostra |mostra )?(os )?(outros )?(videos?|assuntos|tutoriais?|videos? curtos?|videos? de ajuda)$/.test(t)) return "lista";
  if (/^(ver|quero ver) outros (assuntos|videos)$/.test(t) || /^me ensina( a usar)?$/.test(t)) return "lista";
  const querVideo = /\bvideos?\b/.test(t);
  const comoFaz = /^como (eu |que eu |e que eu |faco para |faco pra )?(anoto|anotar|lanco|lancar|registro|registrar|coloco|colocar|mando|mandar|cadastro|cadastrar|pago|guardo|guardar|uso|usar)\b/.test(t);
  if (!querVideo && !comoFaz) return null;
  for (const [id, re] of ASSUNTO) if (re.test(t)) return id;
  return querVideo ? "lista" : null;
}

/** O assunto do que acabou de ser anotado (para o vídeo da primeira vez). */
export function assuntoDoUso(uso: { intents: Intent[]; texto: string; anexo: boolean; audio: boolean }): string | null {
  const tipos = uso.intents.map((i) => i.kind as string);
  if (uso.anexo || uso.audio) return "foto";
  const t = fold(uso.texto);
  if (tipos.includes("faturaMes") || /\b(fatura|no cartao|no credito)\b/.test(t)) return "cartao";
  if (tipos.includes("guardar")) return "guardar";
  if (tipos.includes("contaFixa") || tipos.includes("pagar")) return "contas";
  if (tipos.includes("gasto")) return "gasto";
  return null;
}

/**
 * O vídeo da vez, sem a pessoa pedir: o do assunto que ela usou pela primeira vez. Um por dia, cada um uma vez,
 * e nunca no dia em que ela recebeu o vídeo de apresentação nem para quem desligou as dicas.
 */
export function videoDaVez(
  estado: EstadoVideos | undefined,
  uso: { intents: Intent[]; texto: string; anexo: boolean; audio: boolean },
  hoje: string,
  trava: { semDicas?: boolean; apresentacaoEm?: string } = {},
): { id: string; estado: EstadoVideos } | null {
  if (trava.semDicas || (trava.apresentacaoEm && diaLocal(trava.apresentacaoEm) === hoje)) return null;
  const vistos = estado?.vistos ?? [];
  if (estado?.dia === hoje) return null;
  const id = assuntoDoUso(uso);
  if (!id || vistos.includes(id)) return null;
  return { id, estado: { vistos: [...vistos, id], dia: hoje } };
}

/** A legenda do vídeo mandado sem pedir. */
export function legendaDaVez(id: string): string {
  const v = videoDe(id);
  return v ? `*${v.titulo}* em menos de 20 segundos: ${v.ensina.charAt(0).toLowerCase()}${v.ensina.slice(1)}` : "";
}

/** A lista dos vídeos em texto (para o app, e para quando a lista do WhatsApp não vai). */
export function listaEmTexto(): string {
  return `Vídeos curtos, menos de 20 segundos cada. Mande o nome do que quer ver:\n\n${VIDEOS.map((v) => `• *${v.pedido}*: ${v.ensina}`).join("\n")}`;
}
