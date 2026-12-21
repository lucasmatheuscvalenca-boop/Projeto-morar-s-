// "Quanto já voltou para você": perto de renovar o plano, a soma do que a pessoa confirmou, ao lado do preço.
// Só entra o que ela mesma respondeu no app: a assinatura que disse ter cancelado (cada mês em que a cobrança
// não veio) e o dinheiro emprestado que marcou como devolvido. Nada é estimado.
import { chaveAssinatura } from "./assinaturas";
import { diasRestantes } from "./acesso";
import { addMonths } from "./dates";
import type { Emprestimo } from "./emprestimos";
import type { Computed } from "./finance";
import { money, r2 } from "./money";
import type { Usuario } from "./store";

export interface Voltou {
  total: number;
  linhas: { rotulo: string; detalhe: string; valor: number }[];
  /** quantas mensalidades do plano isso paga (0 quando não chega a uma) */
  mensalidades: number;
}

type Dados = { assinaturas?: Record<string, { status: "uso" | "cancelei"; em: string; valor?: number }>; emprestimos?: Emprestimo[] };

/** Null quando não chega a uma mensalidade: aí não há o que mostrar. */
export function voltouParaVoce(c: Computed, d: Dados, hoje: string, mensal: number): Voltou | null {
  const mesHoje = hoje.slice(0, 7);
  let cancelado = 0;
  let quantas = 0;
  for (const [chave, r] of Object.entries(d.assinaturas ?? {})) {
    if (!chave.startsWith("a:") || r.status !== "cancelei" || !(Number(r.valor) > 0)) continue;
    let meses = 0;
    // conta do mês seguinte ao "cancelei" até hoje; o mês em que a cobrança veio mesmo assim não conta
    for (let k = addMonths(r.em.slice(0, 7), 1); k <= mesHoje; k = addMonths(k, 1)) {
      const m = c.months.find((x) => x.key === k);
      const veio = m && [...m.comprasCartao, ...m.avulsas].some((b) => chaveAssinatura(b.conta) === chave);
      if (!veio) meses++;
    }
    if (!meses) continue;
    quantas++;
    cancelado = r2(cancelado + Number(r.valor) * meses);
  }
  const devolvidos = (d.emprestimos ?? []).filter((e) => e.devolvido > 0.004);
  const devolvido = r2(devolvidos.reduce((s, e) => s + Math.min(e.devolvido, e.valor), 0));
  const linhas = [
    ...(cancelado > 0.004 ? [{ rotulo: "Assinaturas canceladas", detalhe: `${quantas === 1 ? "1 que você cancelou" : `${quantas} que você cancelou`}, somando cada mês sem pagar`, valor: cancelado }] : []),
    ...(devolvido > 0.004 ? [{ rotulo: "Dinheiro que te deviam", detalhe: "o que você marcou como devolvido", valor: devolvido }] : []),
  ];
  const total = r2(cancelado + devolvido);
  const mensalidades = mensal > 0 ? Math.floor(total / mensal + 1e-9) : 0;
  return linhas.length && mensalidades >= 1 ? { total, linhas, mensalidades } : null;
}

/** "Isso paga 6 mensalidades do plano (R$ 29,90 cada)." */
export const fraseDasMensalidades = (v: Voltou, mensal: number) => `Isso paga ${v.mensalidades} ${v.mensalidades === 1 ? "mensalidade" : "mensalidades"} do plano (${money(mensal).replace(" ", "\u00a0")}${v.mensalidades === 1 ? "" : " cada"}).`;

/** A frase que abre o aviso de renovação de quem está usando ("Já voltaram R$ 179,40 para você. "), vazia sem nada. */
export async function jaVoltou(hoje: string, mensal: number): Promise<string> {
  try {
    const { getComputed } = await import("./repo");
    const { c, doc } = await getComputed(hoje);
    const v = voltouParaVoce(c, doc, hoje, mensal);
    return v ? `Já voltaram ${money(v.total)} para você. ` : "";
  } catch {
    return "";
  }
}

/** Perto de renovar: de 7 dias antes até o fim do prazo, para quem está no grátis, pagando ou com a renovação automática. */
export function pertoDeRenovar(u: Pick<Usuario, "acesso"> | undefined, hoje: string): boolean {
  if (!u?.acesso || !["teste", "ativa", "cancelada"].includes(u.acesso.status)) return false;
  const dias = diasRestantes(u, hoje);
  return dias != null && dias <= 7;
}
