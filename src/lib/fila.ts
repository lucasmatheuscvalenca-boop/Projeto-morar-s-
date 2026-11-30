// Anotações feitas sem internet: cada uma tem um número, e o mesmo número nunca entra duas vezes.
import { mutate } from "./store";

const GUARDAR = 300;

/**
 * Roda `fn` uma vez só para cada número. Reserva o número antes (duas abas ao mesmo tempo
 * não anotam as duas); se `fn` falhar, libera o número para a próxima tentativa.
 * Devolve false se o número já tinha entrado.
 */
export async function umaVezSo(id: string, fn: () => Promise<unknown>): Promise<boolean> {
  const nova = await mutate((d) => {
    const ja = d.processados ?? [];
    if (ja.includes(id)) return false;
    d.processados = [...ja, id].slice(-GUARDAR);
    return true;
  });
  if (!nova) return false;
  try {
    await fn();
  } catch (e) {
    await mutate((d) => {
      d.processados = (d.processados ?? []).filter((x) => x !== id);
    }).catch(() => null);
    throw e;
  }
  return true;
}
