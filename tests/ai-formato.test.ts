// Os formatos de resposta que o app pede ao Claude cabem no limite da API: no máximo 16 campos que podem ser null
// (ou que têm mais de um tipo) em cada formato. Em 2/12 a leitura de foto passou disso (21) e a API recusou.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

/** Conta os campos com união de tipos: anyOf/oneOf ou "type" em lista. */
function unioes(no: unknown): number {
  if (!no || typeof no !== "object") return 0;
  if (Array.isArray(no)) return no.reduce((a: number, x) => a + unioes(x), 0);
  const o = no as Record<string, unknown>;
  const aqui = Array.isArray(o.anyOf) || Array.isArray(o.oneOf) || Array.isArray(o.type) ? 1 : 0;
  return aqui + Object.values(o).reduce((a: number, v) => a + unioes(v), 0);
}

test("cada formato de resposta tem no máximo 16 campos com união de tipos", async () => {
  const { FORMATOS } = await import("../src/lib/ai");
  for (const [nome, schema] of Object.entries(FORMATOS)) {
    const f = zodOutputFormat(schema as never) as unknown as { schema: unknown };
    const n = unioes(f.schema);
    assert.ok(n <= 16, `${nome}: ${n} campos com união (limite 16)`);
  }
});
