// Anotações feitas sem internet: cada uma tem um número, e o mesmo número nunca entra duas vezes.
import { minhaVez, mutate, senhaDaFila, soltar, usuarioAtual } from "./store";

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

/** Quanto uma mensagem pode levar para ser lida e respondida, e quanto a seguinte espera por ela. */
const VEZ_MS = 90_000;
const ESPERA_MS = 75_000;

/**
 * Uma mensagem de cada vez para cada pessoa: quem manda "vou comprar uma tv" e, logo em seguida, "3500", tem a segunda
 * lida depois da resposta da primeira, já sabendo do que se trata, e na ordem em que chegaram. Se a primeira demorar demais, ou se a reserva falhar,
 * a segunda segue mesmo assim: esperar nunca vira mensagem sem resposta.
 */
export async function naVez<T>(fn: () => Promise<T>, espera = ESPERA_MS): Promise<T> {
  const nome = await usuarioAtual();
  const chegou = Date.now(), ate = chegou + espera, senha = senhaDaFila();
  let minha = false;
  try {
    while (!(minha = await minhaVez(nome, senha, chegou, VEZ_MS)) && Date.now() < ate) await new Promise((ok) => setTimeout(ok, 600));
  } catch { /* sem a reserva, segue */ }
  try {
    return await fn();
  } finally {
    if (minha) await soltar(nome, senha).catch(() => {});
  }
}
