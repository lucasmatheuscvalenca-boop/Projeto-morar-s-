// O exemplo do site é uma conta só, da abertura ao fim da página: entrou, contas, guardar, livre, por dia, os gastos do dia
// e o amanhã. Aqui a conta é refeita por fora, lendo o que está escrito na página. Números inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-conta-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));
// a página importa os estilos, que aqui não são precisos
createRequire(import.meta.url).extensions[".css"] = () => {};

const n = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const r2 = (v: number) => Math.round(v * 100) / 100;
const texto = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ");
/** O primeiro valor escrito depois de um trecho do texto. */
const depoisDe = (t: string, trecho: string) => {
  const i = t.indexOf(trecho);
  assert.ok(i >= 0, `não achei "${trecho}"`);
  return n(t.slice(i + trecho.length).match(/\d[\d.]*(?:,\d{2})?/)![0]);
};
/** Uma parte da página: do id dela até a próxima parte. */
const parte = (html: string, id: string) => html.slice(html.indexOf(`id="${id}"`)).split("</section>")[0];

// as contas do mês nas fotos do app que aparecem no site: aluguel, luz, internet, celular e saúde
const CONTAS = [700, 160, 100, 189, 69];
const conta = { entrou: 4200, contas: CONTAS.reduce((s, v) => s + v, 0), guardar: 4200 * 0.3, dias: 20, livre: 0, porDia: 0 };
conta.livre = conta.entrou - conta.contas - conta.guardar;
conta.porDia = r2(conta.livre / conta.dias);

async function pagina() {
  const m = (await import("../src/app/conheca/page")) as unknown as { default: any };
  return renderToStaticMarkup(await (m.default.default ?? m.default)());
}

test("a conta do mês fecha: contas, guardar, livre, dias e o valor por dia", async () => {
  assert.deepEqual([conta.contas, conta.livre, conta.porDia], [1218, 1722, 86.1]);
  const html = parte(await pagina(), "conta"), t = texto(html);
  assert.equal(depoisDe(t, "Entrou no mês"), conta.entrou);
  assert.equal(depoisDe(t, "Contas do mês"), conta.contas);
  assert.equal(depoisDe(t, "Para guardar"), conta.guardar);
  assert.equal(depoisDe(t, "Livre no mês"), conta.livre);
  assert.equal(depoisDe(t, "Dias que faltam"), conta.dias);
  // o número grande é um desenho só, lido inteiro: a vírgula da marca separa os reais dos centavos
  const grande = html.match(/<svg class="bq-numero" role="img" aria-label="([^"]+)"/)!;
  assert.equal(n(texto(grande[1]).replace("R$ ", "")), conta.porDia);
  assert.equal([...html.matchAll(/data-letra="(.)"/g)].map((m) => m[1]).join(""), "R$8610");
});

test("o dia: cada gasto desce da mesma conta, e o amanhã divide o que sobrou", async () => {
  const html = await pagina(), dia = parte(html, "como"), t = texto(dia);
  const numeros = [...dia.matchAll(/<strong[^>]*>([\d,]+)<\/strong>/g)].map((m) => n(m[1]));
  const mercado = depoisDe(t, "total");
  assert.equal(r2(depoisDe(t, "arroz") + depoisDe(t, "café")), mercado, "a nota soma o total dela");
  const pizza = depoisDe(texto(html), "pizza de");
  assert.deepEqual(numeros, [conta.porDia, r2(conta.porDia - mercado), r2(conta.porDia - mercado - pizza)]);
  // o número que desce sozinho sai do anterior e para no que está escrito
  assert.deepEqual([...dia.matchAll(/data-de="([\d.]+)" data-ate="([\d.]+)">([\d,]+)</g)].map((m) => [Number(m[1]), Number(m[2]), n(m[3])]), [[numeros[0], numeros[1], numeros[1]], [numeros[1], numeros[2], numeros[2]]]);
  assert.equal(depoisDe(t, "o que sobrou e dá"), r2((conta.livre - mercado - pizza) / (conta.dias - 1)));
  // a resposta da abertura é o fim deste mesmo dia
  assert.equal(depoisDe(texto(html), "Ainda sobram"), numeros[2]);
});

test("toda parte com valor diz que é exemplo, e nenhum R$ se separa do número", async () => {
  const html = await pagina();
  for (const p of html.split("</section>").filter((x) => /\d,\d{2}/.test(x) && !/bq-preco/.test(x))) assert.match(texto(p), /valores de exemplo|exemplos/i);
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ""), /R\$ (?=\d)/, "espaço comum entre o R$ e o número");
});

test("nada de fora do próprio site, e as imagens existem e são leves", async () => {
  const html = await pagina();
  const imagens = new Set([...html.matchAll(/(?:src|srcSet)="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((x) => x.trim().split(" ")[0])));
  const css = fs.readFileSync(new URL("../src/app/conheca/conheca.css", import.meta.url), "utf8");
  for (const m of css.matchAll(/url\(([^)]+)\)/g)) imagens.add(m[1]);
  assert.ok(imagens.size >= 5);
  let total = 0;
  for (const i of imagens) {
    assert.match(i, /^\/lp\/[\w-]+\.webp$/);
    total += fs.statSync(new URL(`../public${i}`, import.meta.url)).size;
  }
  assert.ok(total < 280_000, `${total} bytes somando as duas medidas de cada imagem`);
});

test("letra do aparelho aumentada: o que é grande pode quebrar a linha, para nunca ser cortado", () => {
  const css = fs.readFileSync(new URL("../src/app/conheca/conheca.css", import.meta.url), "utf8");
  const celular = css.slice(0, css.indexOf("@media (min-width: 600px)"));
  for (const regra of [".bq-junto", ".bq-abre h1 span", ".bq h2", ".bq-oferta .valor", ".bq-bt", ".bq-oferta button"]) {
    const corpo = celular.match(new RegExp(`^${regra.replace(/\./g, "\\.")} \\{([^}]*)\\}`, "m"));
    assert.ok(corpo, regra);
    assert.doesNotMatch(corpo[1], /white-space: nowrap/, regra);
  }
  // o app põe .valor numa linha só; aqui isso precisa ser desfeito
  assert.match(celular, /^\.bq-oferta \.valor \{[^}]*white-space: normal/m);
  // janela baixa: a abertura cresce em vez de o papel cobrir a resposta
  assert.match(celular, /^\.bq-abre \{[^}]*min-height/m);
  assert.doesNotMatch(celular.match(/^\.bq-abre \{([^}]*)\}/m)![1], /[^-]height: \d|max-height/);
});
