// O "cartãozinho" do que foi anotado: no chat do app ele aparece desenhado (Lancar.tsx); no WhatsApp vira um
// bloco de texto com destaque. As linhas da resposta que o cartão já mostra saem do texto, para não repetir.
// Sem nada de servidor: roda no app e no servidor.
import { monthLabel, monthName } from "./dates";
import type { Recibo } from "./store";

// "Anotado: *Bruno* te deve R$ 50" não é do recibo: junto de um gasto, a linha sumia
const RE_LINHA = /^(Anotado(?=: R\$)|Paga|Novo ganho|Guardado|Guardado no plano .+?): |^Recebido de /;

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

/** A conta paga que não é a deste mês ("paguei a internet", com a de dezembro em aberto): o cartão diz de que mês ela é. */
export const reciboDoMes = (r: Recibo, mes: string, hoje: string): Recibo => (mes === hoje.slice(0, 7) || /^de \S+ \d{4}$/.test(r.como ?? "") ? r : { ...r, como: [`de ${monthLabel(mes).toLowerCase()}`, r.como].filter(Boolean).join(" · ") });

const valorRecibo = (r: Recibo) => (r.tipo === "recebido" ? "+" : "") + brl(r.valor);

/** O título do cartão: "Gasto anotado", "3 gastos anotados", "2 contas pagas", "4 lançamentos anotados". */
export function tituloRecibos(recibos: Recibo[]): string {
  const tipos = [...new Set(recibos.map((r) => r.tipo ?? "gasto"))];
  const n = recibos.length;
  // "paguei 500 do aluguel": a conta continua em aberto, com o que falta na linha de baixo
  return n === 1 ? (tipos[0] === "paga" && /^parte\b|\bfaltam R\$/.test(recibos[0].como ?? "") ? "Parte da conta paga" : ROTULO_RECIBO[tipos[0]])
    : tipos.length === 1 && tipos[0] === "gasto" ? `${n} gastos anotados`
    : tipos.length === 1 && tipos[0] === "paga" ? `${n} contas pagas`
    : `${n} lançamentos anotados`;
}

const RE_FAIXA = /^(Livre no mês|Previsto para [^:\n]+|(?:Sobrou|Faltou) em [^:\n]+): \*([^*\n]+)\*$/m;

/** O aviso depois de anotar pelo WhatsApp: nas primeiras vezes, na dúvida e quando mexeu em mais de uma coisa (`cabeErrou`). */
export const ERROU = "Errou? Mande *desfazer*.";
/** Até quantas anotações ele vai sempre: depois disso, a pessoa já sabe que dá para desfazer. */
export const PRIMEIRAS_ANOTACOES = 10;
export const cabeErrou = (x: { anotacoes: number; coisas: number; apagou: boolean; duvida: boolean }, resposta: string) =>
  // "…Se foi engano, mande *desfazer*." já diz
  !/\*desfazer\*/.test(resposta) && (x.anotacoes <= PRIMEIRAS_ANOTACOES || x.coisas > 1 || x.apagou || x.duvida);
const RE_ERROU = /(?:^|\n+)Errou\? Mande [*"]desfazer[*"]\.\s*$/;

/** O aviso antigo do cartão de crédito, que a linha da fatura troca pelo mês certo. */
export const NO_CARTAO = "No cartão: entra na fatura, não soma duas vezes.";

/**
 * A compra no cartão que só cai na fatura de outro mês não mexe no valor de hoje nem no livre do mês: sem dizer isso, "Hoje
 * ainda dá R$ 86,10" depois de gastar 200 parecia conta errada. `de`: quantos gastos o recibo tem.
 */
export function linhaDaFatura(compras: { valor: number; parcelas?: number | null; fatura: string }[], de: number): string {
  if (!compras.length) return "";
  const meses = [...new Set(compras.map((c) => c.fatura))].sort().map((k) => monthName(k).toLowerCase());
  const onde = `${compras.some((c) => (c.parcelas ?? 1) > 1) ? "a partir da fatura" : meses.length > 1 ? "nas faturas" : "na fatura"} de ${meses.join(" e ")}`;
  if (compras.length < de) return `Os ${brl(compras.reduce((s, c) => s + c.valor, 0))} do cartão entram só ${onde}.`;
  return `${de > 1 ? "Entram" : "Entra"} só ${onde}.`;
}

/**
 * O cartão em imagem do WhatsApp: a faixa de baixo ("Livre no mês") e a legenda.
 * A legenda não repete o cartão: fica só o que ele não mostra (um aviso, uma pergunta) e o "Errou? Mande desfazer".
 * `linha` (o que foi anotado numa linha) só serve quando não sobra mais nada para a legenda.
 * `livre`: o livre do mês para a faixa, quando o texto diz o valor do dia no lugar dele.
 */
export function partesDoCartao(recibos: Recibo[], resposta: string, livre?: { rotulo: string; valor: string }): { faixa?: { rotulo: string; valor: string }; linha: string; resto: string; errou: string } {
  let resto = semLinhasDoRecibo(resposta);
  const m = resto.match(RE_FAIXA);
  // a faixa mostra o livre. O "A pagar" só vem quando a anotação mexeu nisso, e aí fica na legenda; no texto de antes (sem
  // `livre`), ele vinha em toda resposta, e sai
  const faixa = m ? { rotulo: m[1], valor: m[2] } : livre;
  if (m) resto = resto.replace(RE_FAIXA, "");
  if (m && !livre) resto = resto.replace(/^A (?:pagar|receber) R\$ [^\n]*$/m, "");
  resto = resto.replace(/\n{3,}/g, "\n\n").trim();
  const errou = RE_ERROU.test(resto) ? ERROU : "";
  if (errou) resto = resto.replace(RE_ERROU, "").trim();
  const linha = recibos.length === 1
    ? `${recibos[0].conta} · ${valorRecibo(recibos[0])}`
    : `${tituloRecibos(recibos)}: ${recibos.slice(0, 3).map((r) => r.conta).join(", ")}${recibos.length > 3 ? "…" : ""}`;
  return { ...(faixa ? { faixa } : {}), linha, resto, errou };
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
