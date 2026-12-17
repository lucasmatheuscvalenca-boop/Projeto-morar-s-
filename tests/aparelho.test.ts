// Colocar o app na tela: cada aparelho e navegador recebe o passo a passo certo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ondeEstou, receita } from "../src/lib/aparelho";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1",
  iphoneInsta: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0.0",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  androidWv: "Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  winChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  winEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0",
  winFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
};

test("reconhece o aparelho e o navegador", () => {
  assert.deepEqual(ondeEstou(UA.iphoneSafari, 5), { aparelho: "iphone", navegador: "safari", mac: false });
  assert.deepEqual(ondeEstou(UA.iphoneChrome, 5), { aparelho: "iphone", navegador: "chrome", mac: false });
  assert.equal(ondeEstou(UA.iphoneInsta, 5).navegador, "embutido");
  assert.deepEqual(ondeEstou(UA.ipad, 5), { aparelho: "ipad", navegador: "safari", mac: false }, "iPad se apresenta como Mac, mas tem tela de toque");
  assert.deepEqual(ondeEstou(UA.ipad, 0), { aparelho: "computador", navegador: "safari", mac: true });
  assert.deepEqual(ondeEstou(UA.android, 5), { aparelho: "android", navegador: "chrome", mac: false });
  assert.equal(ondeEstou(UA.samsung, 5).navegador, "samsung");
  assert.equal(ondeEstou(UA.androidWv, 5).navegador, "embutido");
  assert.equal(ondeEstou(UA.winEdge).navegador, "edge");
  assert.equal(ondeEstou(UA.winFirefox).navegador, "firefox");
  assert.deepEqual(ondeEstou(null), { aparelho: "computador", navegador: "outro", mac: false });
});

test("cada um recebe os passos do seu aparelho", () => {
  const de = (ua: string, t = 0) => receita(ondeEstou(ua, t));
  const ip = de(UA.iphoneSafari, 5);
  assert.equal(ip.titulo, "No seu iPhone");
  assert.equal(ip.botao, false, "a Apple não deixa instalar com um toque");
  assert.match(ip.passos[0].texto, /barra de baixo/);
  assert.match(ip.passos[1].texto, /Adicionar à Tela de Início/);
  assert.match(de(UA.iphoneChrome, 5).passos[0].texto, /ao lado do endereço/);
  assert.match(de(UA.ipad, 5).passos[0].texto, /à direita/);
  assert.match(de(UA.ipad, 0).passos[1].texto, /Dock/);
  assert.match(de(UA.iphoneInsta, 5).passos[1].texto, /Safari/);
  assert.match(de(UA.androidWv, 5).passos[1].texto, /Chrome/);
  assert.equal(de(UA.android, 5).botao, true);
  assert.match(de(UA.samsung, 5).passos[0].texto, /tracinhos/);
  assert.equal(de(UA.winChrome).botao, true);
  assert.equal(de(UA.winChrome).titulo, "No seu computador");
  assert.equal(de(UA.winFirefox).botao, false);
  for (const ua of Object.values(UA)) for (const p of de(ua, 5).passos) assert.ok(p.texto.length > 10 && !/administrador/i.test(p.texto));
});
