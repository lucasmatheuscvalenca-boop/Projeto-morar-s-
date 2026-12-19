// O rosto do Meu Banqueiro ("o anel que sorri", ideia 16, escolhida em 19/12):
// o anel vira o rosto, o pedaço dos 30% vira o sorriso e os olhos ficam de pé.
//
// Este roteiro faz tudo a partir de uma fonte só:
//   src/components/rostoGeometria.ts   os desenhos de cada expressão (usados pelo app)
//   public/favicon.svg e public/marca/{icone,simbolo-*,logo-*}.svg
//   scripts/icon.html                  o molde dos ícones PNG (depois: node scripts/gerar-icones.mjs)
// O nome em curvas continua vindo de src/components/marcaGeometria.ts (scripts/gerar-marca.py).
//
// Uso: node scripts/gerar-rosto.mjs
import fs from "node:fs";

const raiz = new URL("../", import.meta.url).pathname;
const n = (v) => String(+v.toFixed(2));

// O desenho mora numa caixa de 100 x 100, com o centro em 50,50.
const RAIO = 32;
const TRACO = 10;

/** Ponto do anel a p% do topo, no sentido do relógio. */
function ponto(p) {
  const t = (p * 3.6 * Math.PI) / 180;
  return [50 + RAIO * Math.sin(t), 50 - RAIO * Math.cos(t)];
}
/** Pedaço do anel de "de"% a "ate"% (no sentido do relógio; "ate" pode passar de 100). */
function arco(de, ate) {
  const [x1, y1] = ponto(de);
  const [x2, y2] = ponto(ate);
  return `M${n(x1)} ${n(y1)}A${RAIO} ${RAIO} 0 ${ate - de > 50 ? 1 : 0} 1 ${n(x2)} ${n(y2)}`;
}
/** Olho de pé (uma pílula), pelo centro. */
const pilula = (cx, cy, w, h, giro = 0) => ({ x: +n(cx - w / 2), y: +n(cy - h / 2), w, h, giro });

// As pontas redondas comem 2,5% de cada lado: com 8% entre os pedaços sobra uma folga visível.
const HUMORES = {
  // o de sempre
  feliz: { corpo: arco(69, 131), sorriso: arco(39, 61), olhos: [pilula(41.25, 43.5, 8.5, 17), pilula(58.75, 43.5, 8.5, 17)] },
  // esperando a resposta, ouvindo
  atento: { corpo: arco(69, 131), sorriso: arco(43, 57), olhos: [pilula(41.25, 42.5, 9, 20), pilula(58.75, 42.5, 9, 20)] },
  // algo deu errado
  preocupado: { corpo: arco(69, 131), sorriso: arco(46, 54), olhos: [pilula(41.25, 45, 8.5, 13, -14), pilula(58.75, 45, 8.5, 13, 14)] },
  // guardou dinheiro: sorriso grande e olhos fechadinhos de alegria
  comemorando: { corpo: arco(71, 129), sorriso: arco(36, 64), arcos: ["M36.5 47Q41.25 35 46 47", "M54 47Q58.75 35 63.5 47"] },
};

// ───────────── o que o app usa ─────────────
const ts =
  "// Gerado por scripts/gerar-rosto.mjs. Não edite à mão.\n" +
  "// O rosto do Meu Banqueiro numa caixa de 100 x 100: o anel (corpo), o sorriso (os 30%) e os olhos.\n" +
  "export type Olho = { x: number; y: number; w: number; h: number; giro: number };\n" +
  "export type Humor = \"feliz\" | \"atento\" | \"preocupado\" | \"comemorando\";\n" +
  "/** Olhos de pé (pílulas) ou fechadinhos de alegria (dois arcos, em traço). */\n" +
  "export type Desenho = { corpo: string; sorriso: string; olhos?: [Olho, Olho]; arcos?: [string, string] };\n" +
  `export const RAIO = ${RAIO};\n` +
  `export const TRACO = ${TRACO};\n` +
  "/** Grossura do traço dos olhos fechadinhos. */\n" +
  "export const TRACO_OLHO = 7;\n" +
  "export const ROSTO: Record<Humor, Desenho> = {\n" +
  Object.entries(HUMORES).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},\n`).join("") +
  "};\n";
fs.writeFileSync(raiz + "src/components/rostoGeometria.ts", ts);

// ───────────── os arquivos de imagem ─────────────
const feliz = HUMORES.feliz;
const olhosSvg = (cor) => feliz.olhos.map((o) => `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.w / 2}" fill="${cor}"/>`).join("");
const rosto = (c70, c30) =>
  `<g fill="none" stroke-width="${TRACO}" stroke-linecap="round"><path d="${feliz.corpo}" stroke="${c70}"/><path d="${feliz.sorriso}" stroke="${c30}"/></g>${olhosSvg(c70)}`;
const svg = (vb, corpo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Meu Banqueiro">${corpo}</svg>\n`;

const geo = fs.readFileSync(raiz + "src/components/marcaGeometria.ts", "utf8");
const pegar = (nome) => geo.match(new RegExp(`export const ${nome} = "?([^";]+)"?;`))[1];
const VB_LOGO = pegar("LOGO_VIEWBOX");
const ESCALA = pegar("LOGO_ESCALA_ANEL");
const NOME = pegar("NOME_EM_CURVAS");

// As cores de hoje (Névoa Aurora): grafite e verde-água no claro, branco e verde-água claro no escuro.
const GRAFITE = "#121216";
const AURORA = "#14A091";
const AURORA_CLARA = "#3CCFB8";
const MENTA = "#A9F0DD";
// O fundo do ícone (o da página de ideias, escolhido em 19/12): grafite com um brilho verde-água no alto à direita
// e um azul embaixo à esquerda. É o mesmo desenho do CSS de lá: radial-gradient(80% 70% at 85% 8%, ...) e (75% 70% at 8% 100%, ...).
const BRILHOS =
  `<defs>` +
  `<radialGradient id="mb-b1" gradientUnits="userSpaceOnUse" cx="85" cy="8" r="80" gradientTransform="translate(85 8) scale(1 0.875) translate(-85 -8)"><stop offset="0" stop-color="#3CCFB8" stop-opacity="0.38"/><stop offset="0.62" stop-color="#3CCFB8" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="mb-b2" gradientUnits="userSpaceOnUse" cx="8" cy="100" r="75" gradientTransform="translate(8 100) scale(1 0.9333) translate(-8 -100)"><stop offset="0" stop-color="#1F5E9C" stop-opacity="0.5"/><stop offset="0.66" stop-color="#1F5E9C" stop-opacity="0"/></radialGradient>` +
  `</defs>`;
const fundo = (r, cor) =>
  `<rect width="100" height="100" rx="${r}" fill="${cor}"/>` +
  `<rect width="100" height="100" rx="${r}" fill="url(#mb-b1)"/><rect width="100" height="100" rx="${r}" fill="url(#mb-b2)"/>`;
const icone = (r) => BRILHOS + fundo(r, GRAFITE) + rosto("#FFFFFF", AURORA_CLARA);
const logo = (c70, c30, tinta) => `<g transform="scale(${ESCALA})">${rosto(c70, c30)}</g><path d="${NOME}" fill="${tinta}"/>`;

const pasta = raiz + "public/marca/";
fs.writeFileSync(raiz + "public/favicon.svg", svg("0 0 100 100", icone(22.4)).trimEnd());
fs.writeFileSync(pasta + "icone.svg", svg("0 0 100 100", icone(22.4)));
fs.writeFileSync(pasta + "simbolo-claro.svg", svg("12 12 76 76", rosto(GRAFITE, AURORA)));
fs.writeFileSync(pasta + "simbolo-escuro.svg", svg("12 12 76 76", rosto("#FFFFFF", AURORA_CLARA)));
fs.writeFileSync(pasta + "logo-claro.svg", svg(VB_LOGO, logo(GRAFITE, AURORA, GRAFITE)));
fs.writeFileSync(pasta + "logo-escuro.svg", svg(VB_LOGO, logo("#FFFFFF", AURORA_CLARA, "#FFFFFF")));
fs.writeFileSync(pasta + "logo-branco.svg", svg(VB_LOGO, logo("#FFFFFF", MENTA, "#FFFFFF")));

// o molde dos ícones PNG: __C70__ pinta o anel e os olhos, __C30__ o sorriso; __BRILHO__ liga (1) ou desliga (0) o brilho do fundo
const molde = `<!doctype html><html><body style="margin:0;background:transparent">
<!-- Ícone do Meu Banqueiro: o anel que sorri (gerado por scripts/gerar-rosto.mjs; os PNG saem de scripts/gerar-icones.mjs). -->
<svg id="s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">
  <g opacity="__BRILHO__">${BRILHOS}</g>
  <rect width="100" height="100" rx="__R__" fill="__FUNDO__"/>
  <g opacity="__BRILHO__"><rect width="100" height="100" rx="__R__" fill="url(#mb-b1)"/><rect width="100" height="100" rx="__R__" fill="url(#mb-b2)"/></g>
  <g transform="translate(50 50) scale(__S__) translate(-50 -50)">
    <g fill="none" stroke-width="${TRACO}" stroke-linecap="round"><path d="${feliz.corpo}" stroke="__C70__"/><path d="${feliz.sorriso}" stroke="__C30__"/></g>
    ${feliz.olhos.map((o) => `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.w / 2}" fill="__C70__"/>`).join("\n    ")}
  </g>
</svg></body></html>
`;
fs.writeFileSync(raiz + "scripts/icon.html", molde);
console.log("rosto gerado:", Object.keys(HUMORES).join(", "));
