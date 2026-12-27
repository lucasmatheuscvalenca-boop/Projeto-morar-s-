// O Desfazer de dentro do cartão da conversa: desfaz o que aquele cartão anotou, e só se ainda for o último registro
// (senão o botão desfaria outra coisa). É a mesma regra do "desfazer" de sempre, com essa conferência a mais.
import { ops } from "./repo";
import type { Doc, MensagemConversa } from "./store";

/** O registro que o "desfazer" desfaria agora (o mesmo critério do ops.undoLast). */
export const proximoADesfazer = (d: Doc) => [...d.actions].reverse().find((x) => !x.undone && x.undo);

/** Desfaz o registro `acao` se ele ainda for o último; senão não mexe em nada (null). */
export function desfazerDoCartao(d: Doc, acao: number): string | null {
  const a = proximoADesfazer(d);
  if (!a || a.id !== acao) return null;
  let s = ops.undoLast(d);
  // a mensagem com dois pedidos tem um cartão só: o Desfazer volta os dois, como o "desfaz" escrito
  if (s && a.junto) for (let mais = ops.undoLast(d, a.junto); mais; mais = ops.undoLast(d, a.junto)) s = `${s} | ${mais}`;
  return s;
}

/** Para a conversa do app: qual cartão mostra o Desfazer agora e quais já foram desfeitos. */
export function estadoDosCartoes(d: Doc, mensagens: MensagemConversa[]): { desfazerAcao: number | null; desfeitas: number[] } {
  const acoes = new Set(mensagens.map((m) => m.cartoes?.acao).filter((a): a is number => a != null));
  const proximo = proximoADesfazer(d);
  return {
    desfazerAcao: proximo && acoes.has(proximo.id) ? proximo.id : null,
    desfeitas: d.actions.filter((a) => a.undone && acoes.has(a.id)).map((a) => a.id),
  };
}
