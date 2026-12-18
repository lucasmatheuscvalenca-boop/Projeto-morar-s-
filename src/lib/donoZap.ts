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

/** Uma pessoa do app, com o que basta para explicar por que a mensagem dela não foi atendida. */
export type PessoaDoZap = { nome: string; ativo: boolean; whatsapp?: string; zapPedido?: string; liberado: boolean };

/**
 * Alguém escreveu para o bot e não foi atendido: o aviso para quem cuida do app, com o motivo.
 * Sem o texto da mensagem e sem o número inteiro (só o final). A chave serve para avisar uma vez por dia por remetente.
 */
export function avisoSemAcesso(m: IncomingMessage, pessoas: PessoaDoZap[]): { chave: string; title: string; body: string } {
  const title = "Alguém escreveu e não foi atendido";
  if (!m.from) {
    return { chave: `id:${m.userId ?? "sem"}`, title, body: "Chegou uma mensagem no WhatsApp só com o nome de usuário, sem o número, e eu não reconheci de quem é. Se alguém reclamar que o Banqueiro não responde, peça para mandar uma mensagem mostrando o número uma vez: depois disso eu reconheço." };
  }
  const fim = m.from.slice(-4);
  const chave = `n:${m.from.slice(-8)}`;
  const doNumero = pessoas.find((u) => u.whatsapp && sameNumber(u.whatsapp, m.from));
  if (doNumero && !doNumero.ativo) return { chave, title, body: `${doNumero.nome} escreveu no WhatsApp, mas a conta está desativada. Não anotei a mensagem.` };
  if (doNumero) return { chave, title, body: `${doNumero.nome} escreveu no WhatsApp, mas o acesso está parado (o período acabou). Não anotei a mensagem; ela recebeu o aviso para voltar a assinar.` };
  const doPedido = pessoas.find((u) => !u.whatsapp && u.zapPedido && sameNumber(u.zapPedido, m.from));
  if (doPedido) return { chave, title, body: `${doPedido.nome} escreveu no WhatsApp, mas ainda não ligou este número à conta. Ela recebeu o passo a passo para ligar.` };
  return { chave, title, body: `Um número que não tem conta escreveu no WhatsApp (final ${fim}). Não respondi. Se for alguém que já usa o app, o número do cadastro pode estar diferente.` };
}

/** No máximo estes avisos por dia: um número estranho insistindo não vira uma enxurrada de notificações. */
export const MAX_AVISOS_SEM_ACESSO = 5;
