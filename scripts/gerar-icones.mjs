// Gera os ícones PNG do app a partir de scripts/icon.html (usa o Chromium do Playwright).
// Uso: node scripts/gerar-icones.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // instale com: npm i -D playwright
import fs from "node:fs";

const html = fs.readFileSync(new URL("./icon.html", import.meta.url), "utf8");
const out = new URL("../public/icons/", import.meta.url).pathname;
const GRAFITE = "#121216";
const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(file, size, { r = 22.4, s = 1, fundo = GRAFITE, c70 = "#FFFFFF", c30 = "#3CCFB8", brilho = 1 } = {}) {
  await page.setViewportSize({ width: size, height: size });
  const h = html
    .replaceAll("__R__", String(r)).replaceAll("__S__", String(s)).replaceAll("__FUNDO__", fundo)
    .replaceAll("__C70__", c70).replaceAll("__C30__", c30).replaceAll("__BRILHO__", String(brilho))
    .replace('width="512" height="512"', `width="${size}" height="${size}"`);
  await page.setContent(h);
  await page.locator("#s").screenshot({ path: out + file, omitBackground: true });
}
await shot("icon-192.png", 192);
await shot("icon-512.png", 512);
await shot("icon-1024.png", 1024, { r: 0 }); // para a Meta (ícone do app no painel)
await shot("icon-maskable-512.png", 512, { r: 0, s: 0.8 }); // Android recorta em círculo: o rosto fica dentro da área segura
await shot("apple-touch-icon.png", 180, { r: 0 }); // o iPhone arredonda os cantos sozinho
await shot("badge-96.png", 96, { r: 0, fundo: "none", c70: "#FFFFFF", c30: "#FFFFFF", s: 1.1, brilho: 0 }); // notificação: só a silhueta, em branco
await browser.close();
console.log("ícones gerados em", out);
