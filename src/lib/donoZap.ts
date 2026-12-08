import { sameNumber, type IncomingMessage } from "@/lib/whatsapp";

/** Quem pode falar com o bot: o número cadastrado e o ID do WhatsApp (BSUID) que a Meta já mandou para essa pessoa. */
export type Remetente = { id: string; numero: string; userId?: string };

/**
 * De quem é a mensagem. Com nome de usuário no WhatsApp, a Meta pode mandar só o ID (BSUID), sem o número:
 * aí vale o ID guardado da última conversa da pessoa. Número que ninguém cadastrou: null (não responde).
 * O primeiro da lista é quem cuida da configuração; sem número dele configurado, fora da produção, tudo é dele.
 */
export function quemMandou(m: IncomingMessage, pessoas: Remetente[], semNumeroConfigurado = false): string | null {
  const [principal] = pessoas;
  if (semNumeroConfigurado) return principal?.id ?? null;
  const p = pessoas.find((u) => (m.from !== "" && !!u.numero && sameNumber(m.from, u.numero)) || (!!m.userId && m.userId === u.userId));
  return p?.id ?? null;
}

/** Para onde responder: o número exato que mandou; sem ele, o número cadastrado da própria pessoa (nunca o de outra). */
export function responderPara(m: IncomingMessage, numeroDaPessoa: string | undefined): string {
  return m.from || numeroDaPessoa || "";
}
