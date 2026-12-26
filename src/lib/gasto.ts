// O gasto com o Claude: reserva antes de chamar e acerta depois. Conferir o teto antes e somar só no fim deixava 40
// pedidos ao mesmo tempo passarem juntos, porque nenhum via o gasto dos outros. Os tetos ficam em config.ts.
import crypto from "node:crypto";
import { avisoDoLimite, mensagemComConversa, promptDaConversa, tipoDaFalha, type AiContext, type Anexo } from "./ai";
import { aiState, contaDoTeto, custoUsd, FOLGA_DO_LEVE, MODELO_LEVE, type QuemUsa } from "./config";
import { monthKeyOf } from "./dates";
import { LEITURAS_GUARDADAS, type RegistroLeitura } from "./revisor";
import { ADMIN, comUsuario, mutateDe, type Doc } from "./store";

/** Uma reserva esquecida (a função morreu no meio) vence sozinha: a conversa leva até 26 s, um documento até 5 minutos. */
const VENCE_CONVERSA_MS = 2 * 60_000;
const VENCE_DOCUMENTO_MS = 6 * 60_000;

/** Por que não chamou o Claude. "ocupado": cabe no teto, mas o que falta está reservado para leituras que ainda não acabaram. */
export type FaltaDeVaga = "limite atingido" | "teto da pessoa" | "ocupado";
/** O Claude nem foi chamado: não é falha dele (não conta no Saúde) e não custou nada. Quem chamou segue com a leitura do app. */
export class SemVaga extends Error {
  constructor(readonly motivo: FaltaDeVaga) { super(`sem vaga: ${motivo}`); }
}

const soma = (rs: { usd: number }[]) => rs.reduce((n, r) => n + r.usd, 0);
const mais = (a: number | undefined, b: number) => Math.round(((a ?? 0) + b) * 1e6) / 1e6;

interface Pedido {
  today: string;
  model: string;
  /** quem manda a mensagem, quando não é quem administra (que só tem o limite geral) */
  pessoa?: QuemUsa;
  /** foto, PDF ou extrato */
  documento?: boolean;
  /** quanto a leitura pode custar (as contas estão no fim deste arquivo) */
  usd: number;
}

/**
 * Chama o Claude com o gasto já reservado, na mesma gravação que confere o teto da pessoa e o limite geral. No fim, a
 * reserva vira o custo de verdade; se a chamada falhar sem custo, é devolvida. Não coube: lança SemVaga, sem chamar.
 */
export async function comReserva<T extends { costUsd: number; registro?: RegistroLeitura }>(o: Pedido, fn: () => Promise<T>): Promise<T> {
  const id = crypto.randomUUID();
  const falta = await mutateDe(ADMIN, (d) => reservar(d, o, id)).catch((e): FaltaDeVaga => {
    console.warn("[gasto] não deu para reservar:", e instanceof Error ? e.message : e);
    return "ocupado";
  });
  if (falta) throw new SemVaga(falta);
  // sem gravar o acerto, a pessoa recebe a resposta do mesmo jeito (e a reserva vence sozinha)
  const acerto = (usd: number | null, registro?: RegistroLeitura) => acertar(o, id, usd, registro).catch((e) => console.error("[gasto] não deu para somar:", e instanceof Error ? e.message : e));
  let r: T;
  try {
    r = await fn();
  } catch (e) {
    // não dá para saber quanto custou: conta o que estava reservado
    const custo = Math.max(Number((e as { costUsd?: number } | null)?.costUsd ?? 0) || 0, podeTerCobrado(e) ? o.usd : 0);
    await acerto(custo || null);
    throw e;
  }
  await acerto(r.costUsd, r.registro);
  return r;
}

/**
 * Passou do prazo (a API disse, ou o app parou de esperar: "Request was aborted"), ou a resposta chegou cortada e a
 * biblioteca não a devolveu ("Failed to parse structured output"): o trabalho foi feito, e o custo não veio junto.
 */
const podeTerCobrado = (e: unknown) => tipoDaFalha(e) === "demorou" || /abort|timeout|failed to parse/i.test(`${(e as Error | null)?.name} ${(e as Error | null)?.message}`);

function reservar(d: Doc, o: Pedido, id: string): FaltaDeVaga | null {
  const agora = Date.now();
  const quem = o.pessoa?.id ?? ADMIN, documento = Boolean(o.documento || o.pessoa?.anexo);
  const vivas = (d.aiUsage.reservas ?? []).filter((r) => r.ate > agora);
  const { gasto, limit } = aiState(d, o.today);
  // no limite geral, que não pode passar, o documento conta em dobro: quando a soma não fecha, ele é lido outra vez
  const noGeral = (usd: number, doc?: boolean) => usd * (doc ? 2 : 1);
  if (gasto + noGeral(o.usd, documento) > limit) return "limite atingido";
  if (o.pessoa) {
    const { teto, usado } = contaDoTeto(d, o.today, o.pessoa);
    const maximo = teto * (o.model === MODELO_LEVE && o.pessoa.teto == null ? FOLGA_DO_LEVE : 1);
    // a conversa só começa se couber inteira. O documento começa se ainda há saldo, como sempre foi: um extrato grande
    // não é recusado porque faltaram centavos, e o que passa do teto é no máximo o fim dele
    const cabe = (jaFoi: number) => !(teto > 0) || (documento ? jaFoi < maximo : jaFoi + o.usd <= maximo);
    if (!cabe(usado)) return "teto da pessoa";
    if (!cabe(usado + soma(vivas.filter((r) => r.quem === quem && Boolean(r.doc) === documento)))) return "ocupado";
  }
  if (vivas.reduce((n, r) => n + noGeral(r.usd, r.doc), gasto + noGeral(o.usd, documento)) > limit) return "ocupado";
  d.aiUsage.reservas = [...vivas, { id, quem, usd: mais(0, o.usd), ate: agora + (documento ? VENCE_DOCUMENTO_MS : VENCE_CONVERSA_MS), ...(documento ? { doc: true as const } : {}) }];
  return null;
}

/** Tira a reserva e soma o custo de verdade (null: não custou nada), numa gravação só. */
async function acertar(o: Pedido, id: string, usd: number | null, registro?: RegistroLeitura): Promise<void> {
  if (registro) console.log("[leitura]", JSON.stringify(registro));
  const aviso = await mutateDe(ADMIN, (d) => {
    const u = d.aiUsage, m = monthKeyOf(o.today);
    const resto = (u.reservas ?? []).filter((r) => r.id !== id && r.ate > Date.now());
    if (resto.length) u.reservas = resto;
    else delete u.reservas;
    if (usd == null) return null;
    // a mesma conta do recordUsage (ai.ts): por pessoa, os documentos à parte, e guarda os 3 últimos meses
    const naConta = (conta: Record<string, Record<string, number>>, quem: string) => {
      (conta[m] ??= {})[quem] = mais(conta[m][quem], usd);
      for (const k of Object.keys(conta).sort().slice(0, -3)) delete conta[k];
    };
    if (o.pessoa) naConta((u.porPessoa ??= {}), o.pessoa.id);
    if (o.pessoa?.anexo) naConta((u.anexosPorPessoa ??= {}), o.pessoa.id);
    u.totalUsd = mais(u.totalUsd, usd);
    u.byMonth[m] = mais(u.byMonth[m], usd);
    u.calls += 1;
    if (registro) u.leituras = [...(u.leituras ?? []), registro].slice(-LEITURAS_GUARDADAS);
    u.lastAt = new Date().toISOString();
    return avisoDoLimite(d, o.today);
  });
  if (!aviso) return;
  const { pushAll } = await import("./push");
  await comUsuario(ADMIN, () => pushAll({ ...aviso, url: "/gestao#claude", tag: "claude-limite" })).catch(() => 0);
}

// ───────── quanto uma leitura pode custar ─────────
// Na conversa é o pior caso (nada no cache e a resposta mais comprida que o pedido deixa): assim o teto nunca passa. Uma
// mensagem de verdade custa bem menos, e a diferença volta assim que a resposta chega.

const LETRAS_POR_TOKEN = 3;
/** O formato da resposta também vai no pedido (umas 3 mil letras). */
const LETRAS_DO_FORMATO = 5_000;
/** O máximo que cada pedido deixa escrever (max_tokens, em ai.ts e instaIa.ts). */
const SAIDA = { mensagem: 4_000, pergunta: 2_000, instagram: 1_500 };

export function estimarMensagem(model: string, texto: string, ctx: AiContext): number {
  const letras = promptDaConversa(ctx).reduce((n, b) => n + b.text.length, 0) + mensagemComConversa(texto, ctx.conversa).length + LETRAS_DO_FORMATO;
  return custoUsd(model, 0, SAIDA.mensagem, letras / LETRAS_POR_TOKEN);
}
/** A pergunta livre: instruções curtas e até 300 letras da pessoa. */
export const estimarPergunta = (model: string): number => custoUsd(model, 5_000, SAIDA.pergunta);
export const estimarInstagram = (model: string): number => custoUsd(model, 4_000, SAIDA.instagram);

/** O PDF que esconde as páginas (comprimido) conta como um de tamanho comum. */
const PAGINAS_ESCONDIDAS = 6;
/**
 * Documento é estimado pelo tamanho, no custo comum (US$ 0,10 a 0,30; o ano inteiro num arquivo, cerca de US$ 1), com uma
 * folga pequena: o pior caso travaria quem manda três extratos seguidos, ou as doze faturas do ano de uma vez.
 */
export function estimarDocumento(o: { anexo?: Anexo; letras?: number; nomes?: number }): number {
  if (o.nomes != null) return 0.08 + Math.min(o.nomes, 1_100) * 0.0006;
  if (o.letras != null) return 0.08 + o.letras * 0.000011;
  if (!o.anexo?.mime.includes("pdf")) return 0.12;
  // as páginas que dá para contar sem abrir o arquivo. Uma fatura de cinco custa uns US$ 0,21 (0,04 de instruções, 0,09
  // das páginas e 0,08 da lista de compras que volta) e reserva 0,26
  const pdf = Buffer.from(o.anexo.base64, "base64").toString("latin1");
  const contadas = pdf.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
  const paginas = !contadas || pdf.includes("/ObjStm") ? Math.max(contadas, PAGINAS_ESCONDIDAS) : contadas;
  return Math.min(2, 0.08 + paginas * 0.035);
}
