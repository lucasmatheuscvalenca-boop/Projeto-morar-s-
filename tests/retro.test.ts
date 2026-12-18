// A retrospectiva do ano e o card da aproximação: dados fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { avisoPng, retroPng } from "../src/lib/cartaoZap";
import { anoDaRetro, textoRetro, tituloRetro, type RetroDados } from "../src/lib/retro";

const cheio: RetroDados = { ano: 2026, meses: 7, entrou: 31850, saiu: 24310.4, guardado: 7539.6, cats: [{ cat: "Mercado", valor: 6120.35 }, { cat: "Transporte", valor: 2890 }, { cat: "Lazer", valor: 1975.5 }], melhorMes: "Outubro" };
const semGuardar: RetroDados = { ano: 2026, meses: 2, entrou: 6400, saiu: 6400, guardado: 0, cats: [], melhorMes: null };

test("retrospectiva: só de 1 a 15 de janeiro, de dia, sobre o ano que acabou", () => {
  assert.equal(anoDaRetro("2027-01-01", 9), 2026);
  assert.equal(anoDaRetro("2027-01-15", 20), 2026);
  assert.equal(anoDaRetro("2027-01-16", 12), null);
  assert.equal(anoDaRetro("2027-01-02", 8), null);
  assert.equal(anoDaRetro("2027-01-02", 21), null);
  assert.equal(anoDaRetro("2026-12-31", 12), null);
});

test("retrospectiva: o tom é gentil e não julga", () => {
  assert.equal(tituloRetro(cheio), "Você guardou R$ 7.539,60 em 2026");
  assert.equal(tituloRetro(semGuardar), "Você acompanhou o seu dinheiro por 2 meses em 2026");
  for (const r of [cheio, semGuardar]) assert.doesNotMatch(textoRetro(r), /demais|exager|cuidado|atenção|gastou muito|vermelho/i);
  assert.match(textoRetro(cheio), /Em 2027 eu sigo com você\./);
});

test("retrospectiva e aproximação: os cards saem em PNG com a altura certa", async () => {
  const fs = await import("node:fs/promises");
  const pasta = process.env.SAIDA_CARDS;
  for (const [nome, png] of [
    ["g-retro-cheio", await retroPng(cheio)],
    ["g-retro-sem-guardar", await retroPng(semGuardar)],
    ["j-aproximacao", await avisoPng({ tag: "APROXIMAÇÃO", titulo: "R$ 32,50 em Farmácia São João", corpo: "Anotei este pagamento por aproximação." })],
  ] as const) {
    const m = await sharp(png).metadata();
    assert.equal(m.width, 640);
    assert.ok((m.height ?? 0) > 150 && (m.height ?? 0) < 1100, `${nome}: altura ${m.height}`);
    if (pasta) await fs.writeFile(`${pasta}/${nome}.png`, png);
  }
});
