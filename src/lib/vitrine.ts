// O que o site mostra de quem cuida do app: o preço e os dias grátis (lidos no máximo a cada 5 minutos).
import { PRECO_PADRAO, DIAS_GRATIS, vendaDe } from "./acesso";
import { ADMIN, readDocDe } from "./store";

let cache: { em: number; v: { preco: number; diasGratis: number; modo: string } } | null = null;

export async function vitrine(): Promise<{ preco: number; diasGratis: number; modo: string }> {
  if (cache && Date.now() - cache.em < 5 * 60_000) return cache.v;
  try {
    const v = vendaDe(await readDocDe(ADMIN));
    cache = { em: Date.now(), v: { preco: v.preco, diasGratis: v.diasGratis, modo: v.modo } };
    return cache.v;
  } catch {
    return { preco: PRECO_PADRAO, diasGratis: DIAS_GRATIS, modo: "fila" };
  }
}

export const precoTexto = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
