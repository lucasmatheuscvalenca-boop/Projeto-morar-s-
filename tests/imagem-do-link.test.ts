// A imagem que aparece quando alguém manda o link (WhatsApp, Instagram): a opção A, escolhida pelo Lucas em 27/12.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.join(import.meta.dirname, "..");
const ler = (arquivo: string) => fs.readFileSync(path.join(RAIZ, arquivo));

/** Largura e altura escritas dentro do JPEG. */
function medidas(b: Buffer) {
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return null;
}

test("o site e as outras telas mandam a mesma imagem, no tamanho escrito na etiqueta e leve", () => {
  for (const tela of ["src/app/conheca/page.tsx", "src/app/layout.tsx"]) {
    const m = ler(tela).toString("utf8").match(/\{ url: "(\/marca\/[^"]+)", width: (\d+), height: (\d+), alt: "([^"]+)" \}/);
    assert.ok(m, `${tela}: não achei a imagem do link`);
    assert.equal(m[1], "/marca/compartilhar-2.jpg", tela);
    assert.match(m[4], /^Antes de gastar, me pergunta\./, `${tela}: o texto alternativo diz o que está escrito na imagem`);
    const imagem = ler(`public${m[1]}`);
    assert.deepEqual(medidas(imagem), [Number(m[2]), Number(m[3])]);
    assert.ok(imagem.length < 300_000, `a imagem tem ${imagem.length} bytes: acima de 300 KB o WhatsApp pode não mostrar`);
  }
  // quem já recebeu o link antigo ainda busca a imagem antiga
  assert.ok(ler("public/marca/compartilhar.jpg").length > 0);
});
