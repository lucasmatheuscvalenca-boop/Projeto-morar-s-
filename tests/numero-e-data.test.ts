// Dois defeitos de tela de 26/12: o menos colado no "R$" do número grande e a data partida no meio na Agenda. Dados inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "numero-e-data-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
fs.copyFileSync(new URL("../scripts/teste-local/dados-ficticios.json", import.meta.url), process.env.DATA_FILE);
const DateReal = Date;
const agora = DateReal.parse("2026-12-12T15:00:00Z");
globalThis.Date = class extends DateReal {
  constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(agora); }
  static now() { return agora; }
} as DateConstructor;
after(() => { globalThis.Date = DateReal; fs.rmSync(dir, { recursive: true, force: true }); });

test("número grande negativo: o menos tem o seu respiro, sem mudar o texto que a animação lê", async () => {
  const { Grande } = await import("../src/components/Grande");
  const { lerValor } = await import("../src/lib/movimento");
  const de = (v: number) => renderToStaticMarkup(createElement(Grande, { v })).split('<span class="v-off"')[0];
  assert.match(de(-557.4), /<span class="v-on"><span class="sinal">-<\/span><span class="cur">R\$<\/span><span class="inteiro">557<\/span>/);
  assert.equal(lerValor(de(-557.4).replace(/<[^>]+>/g, "")), -557.4);
  assert.ok(!de(44.1).includes("sinal"), "positivo fica como era");
  const css = fs.readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.valor \.sinal \{ margin-right: 0?\.\d+em; \}/);
  // o sinal, o "R$" e o número continuam na mesma linha
  assert.match(css, /\.valor \{ white-space: nowrap; \}/);
});

/** Todos os textos que a tela recebe, sem precisar do navegador. */
function textos(no: any, achados: string[] = [], vistos = new Set<unknown>()): string[] {
  if (typeof no === "string") achados.push(no);
  else if (no && typeof no === "object" && !vistos.has(no)) {
    vistos.add(no);
    for (const v of Array.isArray(no) ? no : Object.values(no.props ?? no)) textos(v, achados, vistos);
  }
  return achados;
}

test("Agenda: o dia e o mês da conta não se separam na quebra da linha", async () => {
  const m = (await import("../src/app/agenda/page")) as unknown as { default: any };
  const tela = await (m.default.default ?? m.default)({ searchParams: Promise.resolve({}) });
  const datas = textos(tela).filter((t) => /^(venceu|vence|era para|a receber) \S*(dom|seg|ter|qua|qui|sex|sáb)/.test(t));
  assert.ok(datas.length > 0, "o exemplo tem contas com data");
  for (const t of datas) assert.match(t, /(venceu|vence|era para|a receber) [a-zá]+, \d+\u00a0de\u00a0[a-z]+\.?$/, t);
});
