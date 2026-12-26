// O que o site mostra de quem cuida do app: o preço e os dias grátis (lidos no máximo a cada 5 minutos).
import { descontoAnualDe, PRECO_PADRAO, precoAnualDe, vendaDe } from "./acesso";
import { ADMIN, readDocDe } from "./store";

type Vitrine = { preco: number; anual: number; /** o desconto do anual, em % */ desconto: number; /** o mensal pode renovar sozinho (cartão ou Pix), para quem escolhe */ renova: boolean; diasGratis: number; modo: string; contato?: string };
let cache: { em: number; v: Vitrine } | null = null;

// O e-mail de contato fica guardado fora do código (na Vercel); o que for escrito na Gestão vale mais.
function contatoGuardado(): string | undefined {
  const c = (process.env.CONTATO_EMAIL ?? "").trim().slice(0, 80);
  return c && !/[<>\s]/.test(c) ? c : undefined;
}

export async function vitrine(): Promise<Vitrine> {
  if (cache && Date.now() - cache.em < 5 * 60_000) return cache.v;
  try {
    const v = vendaDe(await readDocDe(ADMIN));
    // dias grátis só existem para quem chega com cupom ou convite: o site aberto nunca promete, em nenhum modo de entrada
    cache = { em: Date.now(), v: { preco: v.preco, anual: precoAnualDe(v), desconto: descontoAnualDe(v), renova: Boolean(v.asaas?.chave && (v.asaas.recorrente || v.asaas.pixAuto)), diasGratis: 0, modo: v.modo, contato: v.contato || contatoGuardado() } };
    return cache.v;
  } catch {
    return { preco: PRECO_PADRAO, anual: precoAnualDe({ preco: PRECO_PADRAO }), desconto: descontoAnualDe({ preco: PRECO_PADRAO }), renova: true /* sem saber, o texto não promete que nada renova */, diasGratis: 0, modo: "fila", contato: contatoGuardado() };
  }
}

export const precoTexto = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
