/**
 * A conversa no iPad (tela de toque larga): a folha abre parada no meio da tela.
 * O teclado só sobe quando a pessoa toca na caixa de texto; aí a folha se encaixa no pedaço da tela
 * que sobrou acima do teclado (em vez de o aparelho empurrar a tela inteira para cima e depois voltar).
 */

/** Tela de toque larga e alta: iPad em pé ou deitado (o celular deitado tem menos de 521 px de altura). */
export const TABLET_TOQUE = "(min-width: 640px) and (min-height: 521px) and (pointer: coarse)";

/** O teclado da tela come pelo menos isto da altura (uma barra de atalhos de teclado físico é bem menor). */
const TECLADO_MINIMO = 120;
const MARGEM = 8;

export type Encaixe = { topo: number; altura: number };

/**
 * Com o teclado na tela, onde a folha deve ficar (dentro da parte visível). Sem teclado: null (fica no meio, pelo CSS).
 * `alturaTela` é a altura da janela; `alturaVisivel` e `deslocamento` vêm do visualViewport; `zoom` é a ampliação com os dedos.
 */
export function encaixeNoTeclado(v: { alturaTela: number; alturaVisivel: number; deslocamento: number; zoom: number }): Encaixe | null {
  if (!(v.alturaTela > 0) || !(v.alturaVisivel > 0)) return null;
  // tela ampliada com os dedos: a parte visível encolhe sem teclado nenhum
  if (Math.abs(v.zoom - 1) > 0.01) return null;
  if (v.alturaTela - v.alturaVisivel < TECLADO_MINIMO) return null;
  return { topo: Math.max(0, Math.round(v.deslocamento)) + MARGEM, altura: Math.max(200, Math.round(v.alturaVisivel) - MARGEM * 2) };
}
