// O "cartãozinho" do que foi anotado: no chat do app ele aparece desenhado (Lancar.tsx); no WhatsApp vira um
// bloco de texto com destaque. As linhas da resposta que o cartão já mostra saem do texto, para não repetir.
// Sem nada de servidor: roda no app e no servidor.
import type { Recibo } from "./store";

const RE_LINHA = /^(Anotado|Paga|Novo ganho|Guardado|Guardado no plano .+?): |^Recebido de /;

/** Tira as linhas que o cartão já mostra (e o aviso do cartão de crédito, que o cartão também diz). */
export function semLinhasDoRecibo(t: string): string {
  return t
    .split("\n")
    .filter((l) => !RE_LINHA.test(l.replace(/[*_]/g, "")) && !/^No cartão: entra na fatura/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const ROTULO_RECIBO: Record<NonNullable<Recibo["tipo"]>, string> = {
  gasto: "Gasto anotado",
  paga: "Conta paga",
  recebido: "Recebido",
  guardado: "Guardado",
};

const brl = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const ddmmRecibo = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** A segunda linha do cartão: categoria, como pagou, parcelas e o dia. */
export function detalheRecibo(r: Recibo): string {
  const tipo = r.tipo ?? "gasto";
  const partes = [tipo === "gasto" || tipo === "paga" ? r.cat : "", r.como ?? "", r.parcelas ? `${r.parcelas}x` : "", ddmmRecibo(r.data)];
  return partes.filter(Boolean).join(" · ");
}

const valorRecibo = (r: Recibo) => (r.tipo === "recebido" ? "+" : "") + brl(r.valor);

/**
 * O cartão em texto para o WhatsApp: o título, e cada lançamento num bloco em destaque.
 * Com mais de 3 (uma lista confirmada), cada um vira uma linha só, para a mensagem não ficar enorme.
 */
export function recibosWhatsApp(recibos: Recibo[]): string {
  if (!recibos.length) return "";
  const tipos = [...new Set(recibos.map((r) => r.tipo ?? "gasto"))];
  const n = recibos.length;
  const titulo = n === 1 ? ROTULO_RECIBO[tipos[0]]
    : tipos.length === 1 && tipos[0] === "gasto" ? `${n} gastos anotados`
    : tipos.length === 1 && tipos[0] === "paga" ? `${n} contas pagas`
    : `${n} lançamentos anotados`;
  if (n > 3) return `✅ *${titulo}*\n${recibos.map((r) => `> ${r.conta} · ${valorRecibo(r)}`).join("\n")}`;
  const blocos = recibos.map((r) => `> *${r.conta}* · ${valorRecibo(r)}\n> ${detalheRecibo(r)}`);
  return `✅ *${titulo}*\n${blocos.join("\n>\n")}`;
}
