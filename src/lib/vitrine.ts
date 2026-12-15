// O que o site mostra de quem cuida do app: o preço e os dias grátis (lidos no máximo a cada 5 minutos).
import { PRECO_PADRAO, precoAnualDe, vendaDe } from "./acesso";
import { ADMIN, readDocDe } from "./store";

type Vitrine = { preco: number; anual: number; diasGratis: number; modo: string; contato?: string };
let cache: { em: number; v: Vitrine } | null = null;

export async function vitrine(): Promise<Vitrine> {
  if (cache && Date.now() - cache.em < 5 * 60_000) return cache.v;
  try {
    const v = vendaDe(await readDocDe(ADMIN));
    cache = { em: Date.now(), // na entrada automática ninguém ganha dias grátis sem cupom: o site não promete
    v: { preco: v.preco, anual: precoAnualDe(v), diasGratis: v.modo === "automatico" ? 0 : v.diasGratis, modo: v.modo, contato: v.contato } };
    return cache.v;
  } catch {
    return { preco: PRECO_PADRAO, anual: precoAnualDe({ preco: PRECO_PADRAO }), diasGratis: 0, modo: "fila" };
  }
}

export const precoTexto = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
