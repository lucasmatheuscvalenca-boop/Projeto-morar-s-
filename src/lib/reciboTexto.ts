// O "cartãozinho" do que foi anotado: no chat do app ele aparece desenhado (Lancar.tsx); no WhatsApp vira um
// bloco de texto com destaque. As linhas da resposta que o cartão já mostra saem do texto, para não repetir.
// Sem nada de servidor: roda no app e no servidor.
import type { Recibo } from "./store";

const RE_LINHA = /^(Anotado|Paga|Novo ganho|Guardado|Guardado no plano .+?): |^Recebido de /;

/** Uma linha que o cartão já mostra ("Anotado: …", "Paga: …") ou o aviso do cartão de crédito, que o cartão também diz. */
export const ehLinhaDoRecibo = (l: string) => RE_LINHA.test(l.replace(/[*_]/g, "")) || /^No cartão: entra na fatura/.test(l);

/** Tira as linhas que o cartão já mostra (e o aviso do cartão de crédito, que o cartão também diz). */
export function semLinhasDoRecibo(t: string): string {
  return t
    .split("\n")
    .filter((l) => !ehLinhaDoRecibo(l))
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

/** O título do cartão: "Gasto anotado", "3 gastos anotados", "2 contas pagas", "4 lançamentos anotados". */
export function tituloRecibos(recibos: Recibo[]): string {
  const tipos = [...new Set(recibos.map((r) => r.tipo ?? "gasto"))];
  const n = recibos.length;
  return n === 1 ? ROTULO_RECIBO[tipos[0]]
    : tipos.length === 1 && tipos[0] === "gasto" ? `${n} gastos anotados`
    : tipos.length === 1 && tipos[0] === "paga" ? `${n} contas pagas`
    : `${n} lançamentos anotados`;
}

const RE_FAIXA = /^(Livre no mês|Previsto para [^:\n]+|Sobrou em [^:\n]+): \*([^*\n]+)\*$/m;

/** O aviso de sempre depois de anotar pelo WhatsApp. */
export const ERROU = "Errou? Mande *desfazer*.";
const RE_ERROU = /(?:^|\n+)Errou\? Mande [*"]desfazer[*"]\.\s*$/;

/**
 * O cartão em imagem do WhatsApp: a faixa de baixo ("Livre no mês") e a legenda.
 * A legenda não repete o cartão: fica só o que ele não mostra (um aviso, uma pergunta) e o "Errou? Mande desfazer".
 * `linha` (o que foi anotado numa linha) só serve quando não sobra mais nada para a legenda.
 */
export function partesDoCartao(recibos: Recibo[], resposta: string): { faixa?: { rotulo: string; valor: string }; linha: string; resto: string; errou: string } {
  let resto = semLinhasDoRecibo(resposta);
  const m = resto.match(RE_FAIXA);
  // a faixa mostra o livre; o "A pagar · A receber" fica no app (a legenda fica curta, como no cartão do app)
  if (m) resto = resto.replace(RE_FAIXA, "").replace(/^A pagar R\$ [^\n]* · A receber R\$ [^\n]*$/m, "").replace(/\n{3,}/g, "\n\n").trim();
  const errou = RE_ERROU.test(resto) ? ERROU : "";
  if (errou) resto = resto.replace(RE_ERROU, "").trim();
  const linha = recibos.length === 1
    ? `${recibos[0].conta} · ${valorRecibo(recibos[0])}`
    : `${tituloRecibos(recibos)}: ${recibos.slice(0, 3).map((r) => r.conta).join(", ")}${recibos.length > 3 ? "…" : ""}`;
  return { ...(m ? { faixa: { rotulo: m[1], valor: m[2] } } : {}), linha, resto, errou };
}

/**
 * O cartão em texto para o WhatsApp: o título, e cada lançamento num bloco em destaque.
 * Com mais de 3 (uma lista confirmada), cada um vira uma linha só, para a mensagem não ficar enorme.
 */
export function recibosWhatsApp(recibos: Recibo[]): string {
  if (!recibos.length) return "";
  const n = recibos.length;
  const titulo = tituloRecibos(recibos);
  if (n > 3) return `✅ *${titulo}*\n${recibos.map((r) => `> ${r.conta} · ${valorRecibo(r)}`).join("\n")}`;
  const blocos = recibos.map((r) => `> *${r.conta}* · ${valorRecibo(r)}\n> ${detalheRecibo(r)}`);
  return `✅ *${titulo}*\n${blocos.join("\n>\n")}`;
}
