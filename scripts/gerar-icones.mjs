// Gera os ícones PNG do app a partir de scripts/icon.html (usa o Chromium do Playwright).
// Uso: node scripts/gerar-icones.mjs (depois de scripts/gerar-marca.py)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // instale com: npm i -D playwright
import fs from "node:fs";

const html = fs.readFileSync(new URL("./icon.html", import.meta.url), "utf8");
const publico = new URL("../public/", import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
/** r: canto arredondado; s: tamanho da vírgula; so: "icone" (com fundo) ou "aviso" (só a silhueta). */
async function foto(arquivo, tamanho, { r = 22.4, s = 0.76, so = "icone" } = {}) {
  await page.setViewportSize({ width: tamanho, height: tamanho });
  await page.setContent(
    html.replaceAll("__R__", String(r)).replaceAll("__S__", String(s)).replace('width="512" height="512"', `width="${tamanho}" height="${tamanho}"`) + `<style>[data-so]:not([data-so="${so}"]) { display: none }</style>`,
  );
  const jpg = arquivo?.endsWith(".jpg");
  return page.locator("#s").screenshot({ ...(arquivo ? { path: publico + arquivo } : {}), omitBackground: !jpg, ...(jpg ? { type: "jpeg", quality: 92 } : {}) });
}
await foto("icons/icon-192.png", 192);
await foto("icons/icon-512.png", 512);
await foto("icons/icon-1024.png", 1024, { r: 0 }); // para a Meta (ícone do app no painel)
await foto("icons/icon-maskable-512.png", 512, { r: 0, s: 0.6 }); // Android recorta em círculo: a vírgula fica dentro da área segura
await foto("icons/apple-touch-icon.png", 180, { r: 0 }); // o iPhone arredonda os cantos sozinho
await foto("icons/badge-96.png", 96, { s: 1.08, so: "aviso" }); // notificação: só a silhueta, em branco
await foto("marca/whatsapp-perfil.jpg", 640, { r: 0, s: 0.62 }); // o WhatsApp recorta em círculo
// a imagem que aparece quando alguém manda o link do site (1200 x 630)
const letra = (p) => `data:font/woff2;base64,${fs.readFileSync(new URL(`../node_modules/@fontsource/geist-sans/files/geist-sans-latin-${p}-normal.woff2`, import.meta.url)).toString("base64")}`;
const logo = fs.readFileSync(new URL("../public/marca/logo-escuro.svg", import.meta.url), "utf8");
const simbolo = fs.readFileSync(new URL("../public/marca/simbolo.svg", import.meta.url), "utf8");
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>
  @font-face { font-family: G; font-weight: 300; src: url(${letra(300)}) } @font-face { font-family: G; font-weight: 400; src: url(${letra(400)}) }
  body { margin: 0; width: 1200px; height: 630px; box-sizing: border-box; padding: 78px 84px; position: relative; overflow: hidden; color: #fff; font: 400 34px/1.35 G;
    background: radial-gradient(62% 105% at 0% 0%, rgba(16,128,127,.8), transparent 72%), radial-gradient(58% 105% at 100% 0%, rgba(27,108,184,.72), transparent 72%), #0A0B0D }
  h1 { margin: 0; font: 300 96px/1.06 G; letter-spacing: -.035em } p { margin: 34px 0 0; color: #B9C6CB; max-width: 640px }
  .logo { position: absolute; left: 84px; bottom: 70px } .logo svg { height: 46px; display: block } .v svg { position: absolute; right: 76px; top: 92px; height: 446px }
</style><h1>Meu banqueiro,<br>dá pra gastar?</h1><p>Ele responde no WhatsApp, com um número só.</p><div class="logo">${logo}</div><div class="v">${simbolo}</div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: publico + "marca/compartilhar.jpg", type: "jpeg", quality: 90 });

// o favicon.ico (navegadores antigos): três PNG dentro do envelope de ícone
const lados = [16, 32, 48];
const pngs = [];
for (const l of lados) pngs.push(await foto(null, l, { r: 20, s: l === 16 ? 0.86 : 0.8 }));
const cab = Buffer.alloc(6 + 16 * lados.length);
cab.writeUInt16LE(1, 2);
cab.writeUInt16LE(lados.length, 4);
let onde = cab.length;
lados.forEach((l, i) => {
  const o = 6 + 16 * i;
  cab[o] = l;
  cab[o + 1] = l;
  cab.writeUInt16LE(1, o + 4);
  cab.writeUInt16LE(32, o + 6);
  cab.writeUInt32LE(pngs[i].length, o + 8);
  cab.writeUInt32LE(onde, o + 12);
  onde += pngs[i].length;
});
fs.writeFileSync(publico + "favicon.ico", Buffer.concat([cab, ...pngs]));
await browser.close();
console.log("ícones gerados em", publico);
