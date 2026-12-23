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

test("a seta do iPhone, iPad e Mac aponta para o lugar certo e troca quando a pessoa não acha", async () => {
  const { guiaApple, versaoSafari } = await import("../src/lib/aparelho");
  const ios26 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
  const macVelho = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15";
  const g = (ua: string, toques = 5, deitado = false) => guiaApple(ondeEstou(ua, toques), ua, deitado);
  assert.equal(versaoSafari(ios26), 26, "o iOS 26 diz 18_6 no sistema, mas o Safari diz 26");
  // iOS 26 de fábrica: barra compacta embaixo, com os três pontinhos à direita; depois, Compartilhar embaixo (barra "Embaixo" ou "No alto") e no alto
  assert.deepEqual(g(ios26)?.lugares, ["pontos-baixo", "compartilhar-baixo", "compartilhar-alto"]);
  // iOS 18 ou antes: Compartilhar fica no meio da barra de baixo, com o endereço embaixo ou no alto
  assert.deepEqual(g(UA.iphoneSafari)?.lugares, ["compartilhar-baixo", "compartilhar-alto"]);
  // deitado, os botões do Safari vão para o alto
  assert.equal(g(ios26, 5, true)?.lugares[0], "compartilhar-alto");
  assert.equal(g(UA.iphoneSafari, 5, true)?.lugares[0], "compartilhar-alto");
  assert.equal(g(UA.iphoneChrome)?.lugares[0], "compartilhar-alto", "no Chrome do iPhone, Compartilhar fica ao lado do endereço");
  assert.deepEqual(g(UA.ipad)?.lugares, ["compartilhar-alto"]);
  assert.ok((g(UA.ipad)?.direita ?? 0) > 60, "no iPad, Compartilhar não fica colado na borda");
  const m = g(mac, 0);
  assert.deepEqual(m?.lugares, ["menu-alto"]);
  assert.equal(m?.botao, "Adicionar ao Dock");
  assert.equal(g(macVelho, 0), null, "Safari do Mac antes do 17 não põe no Dock");
  for (const ua of [UA.iphoneInsta, UA.android, UA.samsung, UA.winChrome, UA.winFirefox]) assert.equal(g(ua), null);
  // cada lugar aparece uma vez só, para "Mostrar outro lugar" sempre mudar a seta
  for (const ua of [ios26, UA.iphoneSafari, UA.iphoneChrome]) for (const d of [false, true]) {
    const l = g(ua, 5, d)?.lugares ?? [];
    assert.equal(new Set(l).size, l.length);
  }
});

test("ícone antigo nos avisos: só fala com quem pôs o app na tela antes do desenho novo, e com o jeito de cada aparelho", async () => {
  const { iconePodeSerAntigo, VERSAO_ICONE } = await import("../src/lib/aparelho");
  const mac = ondeEstou("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15");
  const android = ondeEstou("Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36");
  const iphone = ondeEstou(UA.iphoneSafari);
  assert.equal(iconePodeSerAntigo(iphone, true, null), "colocar-de-novo");
  assert.equal(iconePodeSerAntigo(mac, true, null), "colocar-de-novo");
  assert.equal(iconePodeSerAntigo(android, true, null), "troca-sozinho");
  assert.equal(iconePodeSerAntigo(iphone, false, null), null, "no navegador não aparece");
  assert.equal(iconePodeSerAntigo(iphone, true, String(VERSAO_ICONE)), null, "já abriu pelo ícone novo");
  assert.equal(iconePodeSerAntigo(iphone, true, String(VERSAO_ICONE - 1)), "colocar-de-novo");
  // o número do endereço de abertura e o do app andam juntos, e o app continua o mesmo (id) para o aparelho
  const m = JSON.parse((await import("node:fs")).readFileSync("public/manifest.webmanifest", "utf8"));
  assert.equal(m.id, "/");
  assert.equal(m.start_url, `/?i=${VERSAO_ICONE}`);
});
