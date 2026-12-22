// Um Upstash de mentira para os testes: responde ao REST (/pipeline) guardando tudo na memória.
// O script de gravar é imitado em JavaScript; o teste "no Redis de verdade" confere que os dois fazem o mesmo.
import { SCRIPT_GRAVAR } from "../src/lib/store";

type Valor = string | Map<string, string>;

export interface RedisFalso {
  dados: Map<string, Valor>;
  /** cada ida: os comandos que chegaram */
  idas: (string | number)[][][];
  /** quantas das próximas idas executam mas perdem a resposta (falha de rede depois de gravar) */
  perderResposta: number;
  hash(chave: string): Map<string, string> | undefined;
  desligar(): void;
}

export function ligarRedisFalso(): RedisFalso {
  const URL_FALSA = "https://redis.falso";
  const TOKEN = "segredo-de-teste";
  process.env.KV_REST_API_URL = URL_FALSA;
  process.env.KV_REST_API_TOKEN = TOKEN;
  const original = globalThis.fetch;
  const dados = new Map<string, Valor>();
  const hash = (k: string) => {
    const v = dados.get(k);
    return v instanceof Map ? v : undefined;
  };
  const exec = (c: (string | number)[]): { result?: unknown; error?: string } => {
    const [nome, ...a] = c.map(String);
    switch (nome.toUpperCase()) {
      case "GET":
        return { result: typeof dados.get(a[0]) === "string" ? dados.get(a[0]) : null };
      case "SET": {
        if (a.slice(2).map((x) => x.toUpperCase()).includes("NX") && dados.has(a[0])) return { result: null };
        dados.set(a[0], a[1]);
        return { result: "OK" };
      }
      case "DEL":
        return { result: a.filter((k) => dados.delete(k)).length };
      case "INCRBY": {
        const n = Number(dados.get(a[0]) ?? 0) + Number(a[1]);
        dados.set(a[0], String(n));
        return { result: n };
      }
      case "HGET":
        return { result: hash(a[0])?.get(a[1]) ?? null };
      case "HMGET":
        return { result: a.slice(1).map((f) => hash(a[0])?.get(f) ?? null) };
      case "EVAL": {
        if (a[0] !== SCRIPT_GRAVAR) return { error: "ERR script desconhecido" };
        const [chave, esperada, nova, texto] = a.slice(2);
        const v = hash(chave)?.get("v");
        if (v === nova) return { result: 1 };
        if ((v ?? "") !== esperada) return { result: 0 };
        dados.set(chave, new Map([["v", nova], ["t", texto]]));
        return { result: 1 };
      }
      default:
        return { error: `ERR comando não imitado: ${nome}` };
    }
  };
  const falso: RedisFalso = {
    dados,
    idas: [],
    perderResposta: 0,
    hash,
    desligar() {
      globalThis.fetch = original;
      delete process.env.KV_REST_API_URL;
      delete process.env.KV_REST_API_TOKEN;
    },
  };
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    if (!String(url).startsWith(URL_FALSA)) return original(url, init);
    if (new Headers(init?.headers).get("authorization") !== `Bearer ${TOKEN}`) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    const cmds = JSON.parse(String(init?.body)) as (string | number)[][];
    falso.idas.push(cmds);
    const respostas = cmds.map(exec);
    if (falso.perderResposta > 0) {
      falso.perderResposta -= 1;
      throw new TypeError("fetch failed");
    }
    return new Response(JSON.stringify(respostas), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return falso;
}
