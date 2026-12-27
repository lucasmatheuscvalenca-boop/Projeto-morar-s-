// Configurações que o dono preenche no próprio app (Ajustes). Variáveis de ambiente, se existirem, têm prioridade.
import crypto from "node:crypto";
import { monthKeyOf, todayISO } from "./dates";
import { decrypt } from "./secrets";
import type { Doc } from "./store";

export interface WaEffective {
  token: string | null;
  appSecret: string | null;
  phoneNumberId: string | null;
  wabaId: string | null;
  appId: string | null;
  allowedNumber: string | null;
  verifyToken: string | null;
  pin: string | null;
  apiVersion: string;
}

export function waConfig(d: Doc): WaEffective {
  const e = process.env;
  return {
    token: e.WHATSAPP_TOKEN || decrypt(d.secrets.waToken),
    appSecret: e.WHATSAPP_APP_SECRET || decrypt(d.secrets.waAppSecret),
    phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID || d.whatsapp.phoneNumberId || null,
    wabaId: d.whatsapp.wabaId || null,
    appId: d.whatsapp.appId || null,
    allowedNumber: e.WHATSAPP_ALLOWED_NUMBER || d.whatsapp.allowedNumber || null,
    verifyToken: e.WHATSAPP_VERIFY_TOKEN || d.whatsapp.verifyToken || null,
    pin: d.whatsapp.pin || null,
    apiVersion: e.WHATSAPP_API_VERSION || "v26.0",
  };
}

export function newVerifyToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

// Preço por milhão de tokens (entrada, saída) em US$
const PRECOS: Record<string, [number, number]> = {
  "claude-opus-5-6": [4, 20],
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-6": [2, 10],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

/** As estimativas contam a mensagem inteira: as instruções (em cache quando as mensagens vêm seguidas), as listas da pessoa e a resposta. */
export const MODELOS = [
  { id: "claude-opus-5-5", nome: "Claude Opus 5.5", nota: "o mais inteligente dos três · cerca de US$ 0,02 a 0,04 por mensagem" },
  { id: "claude-sonnet-5-5", nome: "Claude Sonnet 5.5", nota: "equilibrado · cerca de US$ 0,01 a 0,02 por mensagem" },
  { id: "claude-haiku-5-5", nome: "Claude Haiku 5.5", nota: "o mais econômico · menos de US$ 0,001 por mensagem" },
];

/**
 * Custo de uma chamada. O que foi guardado no cache custa 1,25x na primeira vez; o que foi lido
 * do cache custa 0,05x no Opus e no Sonnet (5.5 e 5.6) e 0,1x nos outros.
 */
export function custoUsd(model: string, input: number, output: number, cacheGravado = 0, cacheLido = 0): number {
  const [pi, po] = PRECOS[model] ?? PRECOS["claude-opus-5-5"];
  const leitura = /(opus|sonnet)-5-[56]/.test(model) ? 0.05 : 0.1;
  return (input * pi + cacheGravado * pi * 1.25 + cacheLido * pi * leitura + output * po) / 1_000_000;
}

/**
 * O gasto geral para antes de chegar no limite, porque nenhuma leitura começa se não couber inteira. Com menos que isto
 * de sobra (US$), nem a mensagem mais barata cabe: o limite acabou, e não fica "ligado" sem responder ninguém.
 */
const MENOR_LEITURA = 0.01;
export const limiteAcabou = (gasto: number, limite: number): boolean => gasto > limite - MENOR_LEITURA;

export interface AiState {
  key: string | null;
  model: string;
  limit: number;
  gasto: number;
  periodo: "total" | "mensal";
  ligado: boolean;
  motivo: string | null;
  /** a pessoa passou do teto do mês: quem responde é o modelo leve */
  leve?: boolean;
}

/**
 * Teto do Claude por pessoa, por mês, quando o administrador não escolheu outro (US$). Ele lê todas as mensagens, e não só
 * as difíceis: US$ 5 são de 100 a 160 conversas no mês. O limite geral do app (US$ 100) é outro, e vale para todos juntos.
 */
export const TETO_PESSOA_PADRAO = 5;
/**
 * Fotos, PDFs e extratos só o Claude lê, e quem chega manda tudo de uma vez (3 extratos e as faturas do cartão, uns
 * US$ 0,10 a 0,30 cada um): eles têm uma conta à parte, de US$ 4 com o teto padrão. O que eles gastam não tira as mensagens.
 */
export const FOLGA_DO_ANEXO = 0.8;
/** Quem acabou de chegar pode mandar o ano inteiro de extratos (cerca de US$ 1 por banco): nos primeiros 45 dias, a folga é maior (US$ 10 com o teto padrão). */
export const FOLGA_DE_QUEM_CHEGA = 2;
const CHEGOU_AGORA = 45;

/** O modelo que responde as mensagens quando o principal falha ou quando a pessoa passou do teto do mês. */
export const MODELO_LEVE = "claude-haiku-5-5";
export const FOLGA_DO_LEVE = 1.25;

/**
 * O atendimento do Instagram responde a desconhecidos: tem o teto dele por mês (US$), somando todos, que não sobe junto
 * com o de cada pessoa.
 */
export const TETO_DO_INSTAGRAM = 1.25;

export const tetoPorPessoa = (d: Doc): number => (typeof d.ai.tetoPessoaUsd === "number" && d.ai.tetoPessoaUsd >= 0 ? d.ai.tetoPessoaUsd : TETO_PESSOA_PADRAO);
/** Quanto a pessoa já usou do Claude no mês (lido do documento do administrador). */
export const usoDaPessoa = (d: Doc, id: string, today = todayISO()): number => d.aiUsage.porPessoa?.[monthKeyOf(today)]?.[id] ?? 0;
/** A parte disso que foi com fotos, PDFs e extratos. */
export const usoEmAnexos = (d: Doc, id: string, today = todayISO()): number => d.aiUsage.anexosPorPessoa?.[monthKeyOf(today)]?.[id] ?? 0;

/** Quem está usando o Claude, quando não é quem administra. */
export interface QuemUsa {
  id: string;
  anexo?: boolean;
  /** o dia em que a pessoa começou no app */
  chegouEm?: string | null;
  /** um teto próprio, sem a folga do modelo leve (o atendimento do Instagram) */
  teto?: number;
}
/** O teto do mês e quanto dele já foi. São duas contas: conversar muito não impede de mandar um extrato, e o extrato não tira as mensagens. */
export function contaDoTeto(d: Doc, today: string, p: QuemUsa): { teto: number; usado: number } {
  const emAnexos = usoEmAnexos(d, p.id, today);
  if (!p.anexo) return { teto: p.teto ?? tetoPorPessoa(d), usado: usoDaPessoa(d, p.id, today) - emAnexos };
  const chegouAgora = p.chegouEm && Date.parse(today) - Date.parse(p.chegouEm) <= CHEGOU_AGORA * 86_400_000;
  return { teto: p.teto ?? tetoPorPessoa(d) * (chegouAgora ? FOLGA_DE_QUEM_CHEGA : FOLGA_DO_ANEXO), usado: emAnexos };
}

/**
 * "pessoa" é quem está mandando a mensagem, quando não é o administrador: ela tem um teto por mês.
 * Passou do teto, o app segue respondendo com o leitor próprio, sem avisar nada.
 */
export function aiState(d: Doc, today = todayISO(), pessoa?: QuemUsa): AiState {
  const key = process.env.ANTHROPIC_API_KEY || decrypt(d.secrets.anthropic);
  const gasto = d.ai.periodo === "mensal" ? d.aiUsage.byMonth[monthKeyOf(today)] ?? 0 : d.aiUsage.totalUsd;
  const { teto, usado } = pessoa ? contaDoTeto(d, today, pessoa) : { teto: 0, usado: 0 };
  // passou do teto numa mensagem: quem responde é o modelo leve (dezenas de vezes mais barato), até um quarto a mais. Assim
  // ninguém volta a ser mal entendido no fim do mês, e o gasto continua com limite
  const leve = Boolean(pessoa) && !pessoa?.anexo && pessoa?.teto == null && teto > 0 && usado >= teto && usado < teto * FOLGA_DO_LEVE;
  const noTeto = Boolean(pessoa) && teto > 0 && usado >= teto && !leve;
  const motivo = !key ? "sem chave" : limiteAcabou(gasto, d.ai.limitUsd) ? "limite atingido" : noTeto ? "teto da pessoa" : null;
  return { key, ...(leve ? { leve } : {}), model: leve ? MODELO_LEVE : process.env.ANTHROPIC_MODEL || d.ai.model, limit: d.ai.limitUsd, gasto, periodo: d.ai.periodo, ligado: !motivo, motivo };
}

const LIMITE_DE_50 = "2026-12-limite-claude-50";
const LIMITE_DE_100 = "2026-12-limite-claude-100";
const LIMITE_POR_MES = "2026-12-limite-claude-por-mes";
const TETO_DE_5 = "2026-12-teto-pessoa-5";
export const faltaAcertarLimite = (d: Pick<Doc, "migracoes">): boolean => [LIMITE_DE_50, LIMITE_DE_100, LIMITE_POR_MES, TETO_DE_5].some((m) => !d.migracoes?.includes(m));
/** Uma vez só cada: o limite geral do Claude sobe para US$ 50 e passa a recomeçar todo mês (o Lucas aprovou em 24/12), e depois para US$ 100 (27/12). Nunca abaixa um maior. */
export function acertarLimite(d: Pick<Doc, "ai" | "migracoes">): void {
  const uma = (nome: string, fn: () => void) => { if (!d.migracoes?.includes(nome)) { (d.migracoes ??= []).push(nome); fn(); } };
  uma(LIMITE_DE_50, () => { if (d.ai.limitUsd > 0 && d.ai.limitUsd < 50) d.ai.limitUsd = 50; });
  uma(LIMITE_DE_100, () => { if (d.ai.limitUsd > 0 && d.ai.limitUsd < 100) d.ai.limitUsd = 100; });
  uma(LIMITE_POR_MES, () => { d.ai.periodo = "mensal"; });
  // o Claude passou a ler todas as mensagens (pedido do Lucas em 26/12): o teto de cada pessoa sobe de US$ 1 para US$ 5
  uma(TETO_DE_5, () => { if (d.ai.tetoPessoaUsd && d.ai.tetoPessoaUsd < 5) d.ai.tetoPessoaUsd = 5; });
}

/** O endereço do app (para links nas respostas): o domínio de produção na Vercel, ou o de sempre. */
export function urlDoApp(): string {
  const v = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://meubanqueiro.com");
  return v.replace(/\/+$/, "");
}
