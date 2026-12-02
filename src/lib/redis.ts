// Cliente mínimo do Upstash Redis pelo REST: um POST por ida, sem biblioteca.
// As chaves vêm da integração da Vercel (KV_REST_API_*) ou direto da Upstash (UPSTASH_REDIS_REST_*).
// Também mede o uso do mês, para o app avisar muito antes de chegar perto do limite do plano grátis.

export interface RedisConfig {
  url: string;
  token: string;
}

/** Acha a variável pelo nome exato ou, se a integração foi criada com um prefixo, pelo fim do nome. */
function variavel(nomes: string[]): string | undefined {
  for (const n of nomes) if (process.env[n]) return process.env[n];
  for (const [k, v] of Object.entries(process.env)) if (v && nomes.some((n) => k.endsWith(`_${n}`))) return v;
  return undefined;
}

export function redisConfig(): RedisConfig | null {
  const url = variavel(["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]);
  const token = variavel(["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN"]);
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

/** O plano grátis da Upstash inclui 500 mil comandos por mês. */
export function limiteDoMes(): number {
  return Number(process.env.REDIS_LIMITE_MES) || 500_000;
}

/** Conta uma ida a cada 10 (e soma 10): mede o uso gastando só um décimo a mais. */
const AMOSTRA = 10;
/** Trocável nos testes. */
export const medidor = { sorteio: Math.random as () => number };

export function chaveDoUso(d: Date = new Date()): string {
  return `mb:uso:${d.toISOString().slice(0, 7)}`;
}

export type Comando = (string | number)[];

const espera = (ms: number) => new Promise((res) => setTimeout(res, ms));

/**
 * Manda os comandos numa ida só e devolve os resultados na ordem.
 * `cobrados` é quanto a Upstash cobra por esta ida (um script conta ele mesmo mais cada comando de dentro).
 * Falha de rede ou do servidor tenta de novo: todos os comandos que o app usa podem ser repetidos sem estragar nada.
 */
export async function redis(cmds: Comando[], cobrados: number = cmds.length): Promise<unknown[]> {
  const cfg = redisConfig();
  if (!cfg) throw new Error("O banco de dados (Redis) não está configurado.");
  const conta = medidor.sorteio() < 1 / AMOSTRA;
  // tudo vai como texto (é o formato que o REST da Upstash aceita sem surpresa)
  const corpo = JSON.stringify((conta ? [...cmds, ["INCRBY", chaveDoUso(), cobrados * AMOSTRA + 1]] : cmds).map((c) => c.map(String)));
  let ultimo: unknown;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    if (tentativa) await espera(150 * tentativa * tentativa + Math.random() * 100);
    let r: Response;
    try {
      r = await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
        body: corpo,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } catch (e) {
      ultimo = e;
      continue;
    }
    if (r.status >= 500 || r.status === 429) {
      ultimo = new Error(`Redis respondeu ${r.status}`);
      continue;
    }
    const j = (await r.json().catch(() => null)) as unknown;
    if (!r.ok || !Array.isArray(j)) {
      const msg = j && typeof j === "object" && "error" in j ? String((j as { error: unknown }).error) : `resposta ${r.status}`;
      throw new Error(`Redis: ${msg}`);
    }
    const itens = (conta ? j.slice(0, cmds.length) : j) as { result?: unknown; error?: string }[];
    const erro = itens.find((x) => x && x.error);
    if (erro) throw new Error(`Redis: ${erro.error}`);
    return itens.map((x) => x?.result ?? null);
  }
  throw ultimo instanceof Error ? ultimo : new Error("Redis não respondeu");
}

export interface UsoDoBanco {
  /** comandos usados neste mês (estimativa por amostra) */
  usados: number;
  limite: number;
  /** de 0 a 1 */
  fracao: number;
  /** quanto dá no fim do mês se continuar neste ritmo, de 0 em diante (1 = o limite) */
  projecao: number;
}

/** Quanto do limite do mês o banco já usou. */
export async function usoDoBanco(agora: Date = new Date()): Promise<UsoDoBanco> {
  const [v] = await redis([["GET", chaveDoUso(agora)]]);
  return calcularUso(Number(v) || 0, agora);
}

export function calcularUso(usados: number, agora: Date = new Date()): UsoDoBanco {
  const limite = limiteDoMes();
  const inicio = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1);
  const fim = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 1);
  // nos dois primeiros dias a conta do ritmo ainda não diz nada
  const passou = Math.max((agora.getTime() - inicio) / (fim - inicio), 2 / 31);
  return { usados, limite, fracao: usados / limite, projecao: usados / passou / limite };
}

/** O aviso que cabe agora (ou nenhum): passou da metade, passou de 80%, ou o ritmo estoura antes do fim do mês. */
export function nivelDoAviso(u: UsoDoBanco): "80" | "50" | "ritmo" | null {
  if (u.fracao >= 0.8) return "80";
  if (u.fracao >= 0.5) return "50";
  if (u.projecao >= 1 && u.fracao >= 0.1) return "ritmo";
  return null;
}
