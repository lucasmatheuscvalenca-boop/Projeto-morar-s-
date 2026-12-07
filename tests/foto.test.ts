import { test } from "node:test";
import assert from "node:assert/strict";
import { FOTO_MAX, fotoValida, lerFoto, versaoDaFoto } from "../src/lib/foto";

// um PNG de 1 x 1 (fictício)
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("foto do perfil: aceita PNG, JPEG e WebP pequenos", () => {
  assert.equal(fotoValida(PNG), true);
  assert.equal(fotoValida(PNG.replace("image/png", "image/jpeg")), true);
  assert.equal(fotoValida(PNG.replace("image/png", "image/webp")), true);
  const f = lerFoto(PNG);
  assert.equal(f?.tipo, "image/png");
  assert.equal(f?.bytes.subarray(1, 4).toString(), "PNG");
});

test("foto do perfil: recusa SVG, HTML, texto e imagem grande demais", () => {
  assert.equal(fotoValida("data:image/svg+xml;base64,PHN2Zy8+"), false);
  assert.equal(fotoValida("data:text/html;base64,PGgxPm9pPC9oMT4="), false);
  assert.equal(fotoValida("javascript:alert(1)"), false);
  assert.equal(fotoValida(`${PNG}"><script>`), false);
  assert.equal(fotoValida(`data:image/png;base64,${"A".repeat(FOTO_MAX)}`), false);
  assert.equal(fotoValida(123), false);
  assert.equal(lerFoto("data:image/svg+xml;base64,PHN2Zy8+"), null);
  assert.equal(lerFoto(undefined), null);
});

test("foto do perfil: o endereço muda quando a foto é trocada", () => {
  const a = versaoDaFoto("2026-12-07T12:00:00.000Z");
  const b = versaoDaFoto("2026-12-07T12:00:01.000Z");
  assert.ok(a && b && a !== b);
  assert.equal(versaoDaFoto(undefined), "");
});
