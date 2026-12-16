// Dica na hora: depois de anotar, uma linha ensina o próximo passo ligado ao que a pessoa acabou de fazer.
// No máximo uma por dia, cada dica uma vez só, e a pessoa desliga com "sem dicas".
import type { Intent } from "./parser";
import { fold } from "./text";

export interface EstadoDicas {
  vistas: string[];
  /** o dia da última dica (AAAA-MM-DD) */
  dia?: string;
  desligadas?: boolean;
}

export interface MomentoDaDica {
  intents: Intent[];
  texto: string;
  /** veio com foto ou PDF */
  anexo: boolean;
  /** veio por áudio */
  audio: boolean;
}

const REPETE = /\b(aluguel|condominio|internet|academia|luz|energia|agua|netflix|spotify|plano de saude|escola|faculdade|mensalidade|seguro)\b/;

const DICAS: { id: string; quando: (m: MomentoDaDica) => boolean; texto: string }[] = [
  { id: "fatura-mes", quando: (m) => m.intents.some((i) => i.kind === "faturaMes") && /^proxima fatura/.test(fold(m.texto)), texto: "da próxima vez pode mandar direto com o mês, por exemplo *fatura de janeiro 1800*." },
  { id: "parcelado", quando: (m) => m.intents.some((i) => i.kind === "gasto" && i.noCartao && !i.parcelas), texto: "se a compra foi parcelada, mande *tênis 540 em 6x no cartão* e eu divido nas faturas." },
  { id: "repete", quando: (m) => m.intents.some((i) => i.kind === "gasto" && !i.noCartao && REPETE.test(fold(i.descricao))), texto: "se essa conta se repete, mande *aluguel 1200 todo dia 5* (com o nome, o valor e o dia dela) e eu lembro você todo mês." },
  { id: "foto", quando: (m) => !m.anexo && m.intents.some((i) => i.kind === "pagar"), texto: "a foto do comprovante também serve. É só mandar que eu leio o valor." },
  { id: "previsto", quando: (m) => m.intents.some((i) => i.kind === "gasto"), texto: "vai gastar num dia que ainda vem? Mande *sexta vou gastar 200 no aniversário* e eu já separo do que dá para gastar." },
  { id: "audio", quando: (m) => !m.audio && !m.anexo && m.intents.some((i) => i.kind === "gasto"), texto: "dá para mandar um áudio falando o gasto, do seu jeito." },
  { id: "ontem", quando: (m) => m.intents.some((i) => i.kind === "gasto"), texto: "esqueceu de anotar na hora? Mande *mercado 80 ontem* ou *uber 23 dia 12*." },
  { id: "pergunta", quando: (m) => m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar"), texto: "pode perguntar quando quiser: *quanto dá para gastar hoje?* ou *quanto gastei com mercado?*" },
];

/** A dica para agora (e o estado novo), ou null: já teve dica hoje, já viu todas, desligou ou a mensagem não pede nenhuma. */
export function dicaDaVez(estado: EstadoDicas | undefined, m: MomentoDaDica, hoje: string): { linha: string; estado: EstadoDicas } | null {
  const e = estado ?? { vistas: [] };
  if (e.desligadas || e.dia === hoje) return null;
  const d = DICAS.find((x) => !e.vistas.includes(x.id) && x.quando(m));
  if (!d) return null;
  const primeira = e.vistas.length === 0;
  return { linha: `_Dica: ${d.texto}_${primeira ? "\n_(Para parar com as dicas, mande *sem dicas*.)_" : ""}`, estado: { ...e, vistas: [...e.vistas, d.id], dia: hoje } };
}

/** "sem dicas" desliga; "quero dicas" liga de novo. null: a mensagem não é sobre isso. */
export function pedidoSobreDicas(text: string): "desligar" | "ligar" | null {
  const f = fold(text).replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (/^(sem dicas?|para(r)? (com )?(as )?dicas?|chega de dicas?|desliga(r)? (as )?dicas?|nao quero (mais )?dicas?)$/.test(f)) return "desligar";
  if (/^(quero dicas?|volta(r)? (com )?(as )?dicas?|liga(r)? (as )?dicas?|com dicas?)$/.test(f)) return "ligar";
  return null;
}
