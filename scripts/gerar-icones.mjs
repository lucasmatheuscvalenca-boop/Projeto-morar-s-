// Gera os ícones PNG do app a partir do SVG (usa o Chromium do Playwright).
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // instale com: npm i -D playwright
import fs from "node:fs";

const html = fs.readFileSync(new URL("./icon.html", import.meta.url), "utf8");
const out = new URL("../public/icons/", import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(file, size, { r = 112, s = 1, bg = null } = {}) {
  await page.setViewportSize({ width: size, height: size });
  let h = html.replace("__R__", String(r)).replace("__S__", String(s));
  h = h.replace('width="512" height="512"', `width="${size}" height="${size}"`);
  await page.setContent(h, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#s").screenshot({ path: out + file, omitBackground: true });
}
await shot("icon-192.png", 192);
await shot("icon-512.png", 512);
await shot("icon-1024.png", 1024, { r: 0 }); // para a Meta (ícone do app no painel)
await shot("icon-maskable-512.png", 512, { r: 0, s: 0.78 });
await shot("apple-touch-icon.png", 180, { r: 0 });
await shot("badge-96.png", 96, { r: 0 });
await browser.close();
console.log("ícones gerados em", out);
