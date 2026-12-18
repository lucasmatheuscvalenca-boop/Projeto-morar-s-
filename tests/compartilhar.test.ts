import { test } from "node:test";
import assert from "node:assert/strict";
import { contarUsoDoAtalho, tipoDoComprovante } from "../src/lib/atalho";
import { emptyDoc } from "../src/lib/store";

test("tipo do comprovante: pelo cabeçalho ou pelo nome; HEIC pede para converter", () => {
  assert.equal(tipoDoComprovante("image/png", ""), "image/png");
  assert.equal(tipoDoComprovante("image/jpg", ""), "image/jpeg");
  assert.equal(tipoDoComprovante("application/pdf; charset=binary", ""), "application/pdf");
  assert.equal(tipoDoComprovante("application/octet-stream", "Comprovante Pix.PDF"), "application/pdf");
  assert.equal(tipoDoComprovante("application/octet-stream", "IMG_0001.jpeg"), "image/jpeg");
  assert.equal(tipoDoComprovante("image/heic", "IMG_0002.HEIC"), "heic");
  assert.equal(tipoDoComprovante("", "foto.heif"), "heic");
  assert.equal(tipoDoComprovante("text/plain", "nota.txt"), null);
  assert.equal(tipoDoComprovante("application/zip", ""), null);
});

test("uso do código: conta no dia e recomeça no dia seguinte", () => {
  const d = emptyDoc();
  assert.equal(contarUsoDoAtalho(d, "2026-12-12"), 0, "sem código, não conta");
  d.atalho = { token: "mb_x_" + "a".repeat(30), criadoEm: "2026-12-01T00:00:00Z" };
  assert.equal(contarUsoDoAtalho(d, "2026-12-12"), 1);
  assert.equal(contarUsoDoAtalho(d, "2026-12-12"), 2);
  for (let i = 0; i < 59; i++) contarUsoDoAtalho(d, "2026-12-12");
  assert.equal(d.atalho.usos, 61, "a rota recusa acima de 60");
  assert.equal(contarUsoDoAtalho(d, "2026-12-13"), 1, "dia novo recomeça");
});
