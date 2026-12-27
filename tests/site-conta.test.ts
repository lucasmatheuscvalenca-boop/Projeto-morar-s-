// O exemplo do site é uma conta só, do começo ao fim da página: entrou, contas, guardar, livre, por dia e o dia inteiro.
// Antes (26/12) o mercado de 42 entrava duas vezes: já descontado do livre e de novo no dia. Números inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-conta-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));
// a página importa o site.css, que aqui não é preciso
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

// as contas do mês nas fotos do app que aparecem no site: aluguel, luz, internet, celular e saúde
const CONTAS = [700, 160, 100, 189, 69];
const conta = { entrou: 4200, contas: CONTAS.reduce((s, v) => s + v, 0), guardar: 4200 * 0.3, dias: 20, livre: 0, porDia: 0 };
conta.livre = conta.entrou - conta.contas - conta.guardar;
conta.porDia = r2(conta.livre / conta.dias);

async function pagina() {
  const m = (await import("../src/app/conheca/page")) as unknown as { default: any };
  return renderToStaticMarkup(await (m.default.default ?? m.default)());
}

test("a conta do site fecha: contas, guardar, livre e o valor por dia", async () => {
  assert.deepEqual([conta.contas, conta.livre, conta.porDia], [1218, 1722, 86.1]);
  const html = await pagina();
  const papel = texto(html.slice(html.indexOf('class="s-papel"'), html.indexOf('id="como"')));
  assert.equal(depoisDe(papel, "Entrou no mês"), conta.entrou);
  assert.equal(depoisDe(papel, "Contas e cartão"), conta.contas);
  assert.equal(depoisDe(papel, "Para guardar (30%)"), conta.guardar);
  assert.equal(depoisDe(papel, "Livre no mês"), conta.livre);
  assert.equal(depoisDe(papel, "Dias que faltam no mês"), conta.dias);
  assert.equal(depoisDe(papel, "Dá para gastar por dia"), conta.porDia);
  // o número que conta sozinho na tela termina no mesmo valor, com os centavos
  assert.match(html, /data-conta="86\.1" data-casas="2">86,10</);
  // os mesmos números nas cenas mais abaixo
  const t = texto(html);
  assert.equal(depoisDe(t, "Guardado este mês"), conta.guardar);
  assert.equal(depoisDe(t, "Para viver livre no mês"), conta.livre);
});

test("a abertura e as perguntas usam o que sobra depois do mercado de 42", async () => {
  const sobra = r2(conta.porDia - 42);
  const t = texto(await pagina());
  assert.ok(t.includes("gastei 42 no mercado"));
  assert.equal(depoisDe(t, "Hoje ainda dá"), Math.floor(sobra));
  assert.equal(depoisDe(t, "jantar fora por 120? Hoje não cabe: ainda dá"), sobra);
  assert.equal(depoisDe(t, "uma pizza de 40 hoje? Dá. Ainda sobram"), r2(sobra - 40));
  assert.ok(t.includes("um tênis de 539,40? Cabe: pode comprar à vista hoje."));
});

test("um dia normal: cada gasto desce da mesma conta, e o amanhã divide o que sobrou", async () => {
  const { MOMENTOS } = await import("../src/app/conheca/Dia");
  const falas = MOMENTOS.map((m) => texto(m.falas.map((f) => renderToStaticMarkup(createElement(Fragment, null, f.corpo))).join(" | ")));
  assert.equal(depoisDe(falas[0], "Hoje dá"), conta.porDia);
  assert.equal(depoisDe(falas[0], "Até o fim do mês são"), conta.livre);
  assert.equal(depoisDe(falas[0], "separadas, e os"), conta.guardar);
  let gasto = 0;
  for (const [i, nome] of [[1, "Mercado ·"], [2, "Uber ·"], [3, "Farmácia ·"]] as const) {
    gasto = r2(gasto + depoisDe(falas[i], nome));
    assert.equal(depoisDe(falas[i], "Hoje ainda dá"), r2(conta.porDia - gasto), nome);
  }
  assert.equal(gasto, 79.8);
  assert.equal(depoisDe(falas[4], "Amanhã dá"), r2((conta.livre - gasto) / (conta.dias - 1)));
});

test('o título não separa "dá" de "pra gastar?" e o degradê termina na cor em que começa', async () => {
  assert.ok((await pagina()).includes("<em>dá\u00a0pra\u00a0gastar?</em>"));
  const css = fs.readFileSync(new URL("../src/app/site.css", import.meta.url), "utf8");
  const regras = [...css.matchAll(/\.s-abre h1 em \{[^}]*linear-gradient\(100deg, ((?:[^()]|\([^)]*\))*)\)/g)].map((m) => m[1].split(/,\s*(?![^(]*\))/).map((c) => c.replace(/\s+[\d.]+%$/, "").trim()));
  assert.equal(regras.length, 2);
  for (const cores of regras) assert.equal(cores.at(-1), cores[0], cores.join(" → "));
});
